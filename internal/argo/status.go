package argo

import (
	"compress/gzip"
	"encoding/base64"
	"errors"
	"fmt"
	"hash/fnv"
	"io"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/mahasenabheetha/codec/v2/internal/yamlkit"
)

// A workflow's status, as `argo get <wf> -o yaml|json` or `kubectl get
// wf <wf> -o yaml` prints it: the run's step tree with each node's
// phase, times, exit code and message, for reading beside its logs
// (decision 87). Steps that failed before they logged still show.

// Run is a workflow run's status.
type Run struct {
	Name       string    `json:"name"`
	Namespace  string    `json:"namespace,omitempty"`
	Phase      string    `json:"phase,omitempty"` // Running, Succeeded, Failed, Error
	StartedAt  time.Time `json:"startedAt,omitzero"`
	FinishedAt time.Time `json:"finishedAt,omitzero"`
	Message    string    `json:"message,omitempty"`
	// Nodes in tree order, each after its parent; Depth says how deep.
	Nodes []RunNode `json:"nodes"`
	// Flow is the same run as steps, groups and links, for replaying it.
	Flow Flow `json:"flow"`
}

// RunNode is one node of the step tree.
type RunNode struct {
	ID          string    `json:"id"`
	Name        string    `json:"name"`        // full: "wf.deploy(0:eu)"
	DisplayName string    `json:"displayName"` // "deploy(0:eu)"
	Type        string    `json:"type"`        // Pod, Steps, StepGroup, DAG, TaskGroup, Retry, Skipped, Suspend
	Template    string    `json:"template,omitempty"`
	Phase       string    `json:"phase,omitempty"` // Pending, Running, Succeeded, Failed, Error, Skipped, Omitted
	StartedAt   time.Time `json:"startedAt,omitzero"`
	FinishedAt  time.Time `json:"finishedAt,omitzero"`
	Message     string    `json:"message,omitempty"`
	ExitCode    string    `json:"exitCode,omitempty"`
	Pod         string    `json:"pod,omitempty"` // for a Pod node: its pod's name
	Depth       int       `json:"depth"`

	children []string // the nodes that came next, or inside
	boundary string   // the Steps or DAG node it was made in
	cached   bool     // its result came from the cache; no pod ran
	daemon   bool     // it kept running while later steps used it
}

// ErrNoStatus means the text holds no workflow status. What ReadStatus
// returns is a *StatusError that says which way; errors.Is holds for
// all of them.
var ErrNoStatus = errors.New("no workflow status")

// StatusError is why a text can't be read as a run: what it is, and what
// to do about it.
type StatusError struct {
	Title  string
	Detail string
}

func (e *StatusError) Error() string        { return e.Title + ". " + e.Detail }
func (e *StatusError) Is(target error) bool { return target == ErrNoStatus }

var (
	errOther     = &StatusError{"There is no workflow run in this", "It reads as YAML or JSON, but holds no run. Give the output of `argo get <workflow> -o yaml`."}
	errText      = &StatusError{"This is not YAML or JSON", "Give the output of `argo get <workflow> -o yaml`, or the file it was saved to."}
	errSummary   = &StatusError{"This is not YAML or JSON", "It looks like the short summary `argo get` prints on its own. Add `-o yaml` at the end of the command."}
	errList      = &StatusError{"This is a list, not one run", "Run `argo get <workflow> -o yaml` with a name from it."}
	errLog       = &StatusError{"This is a log, not a run's status", "Add it as a log. The status comes from `argo get <workflow> -o yaml`."}
	errCut       = &StatusError{"This run is cut off partway", "Save the whole output of `argo get <workflow> -o yaml` again."}
	errNotRun    = &StatusError{"This workflow has no run status", "It holds the steps to run, but not what happened when they ran. `argo get <workflow> -o yaml` reads a run with its status."}
	errOffloaded = &StatusError{"This run's step details are missing", "The cluster keeps them in Argo's database. `argo get <workflow> -o yaml` can fetch them when it goes through the Argo server; `kubectl get` can't."}
	errPacked    = &StatusError{"The steps in this file are compressed", "They can't be unpacked here. Use `argo get <workflow> -o yaml` instead of `kubectl get`."}
)

var (
	summaryText = regexp.MustCompile(`(?m)\A\s*Name:\s+\S+\s*$[\s\S]*^(Namespace|Status|ServiceAccount):\s`)
	listText    = regexp.MustCompile(`\A\s*NAME\s+STATUS\s+AGE\b`)
	failedText  = regexp.MustCompile(`\A\s*(Error from server|[Ee]rror: |FATA\[|time=\S+ level=fatal)`)
	logText     = regexp.MustCompile(`\A\s*(\{".*\}\s*\n|time=|\d{4}-\d\d-\d\d[T ]|[a-z0-9.-]+-\d{6,}: )`)
)

// notRead says what a text is that doesn't read as YAML or JSON, or
// reads as some by chance: what the other commands print.
func notRead(content []byte) *StatusError {
	switch {
	case summaryText.Match(content):
		return errSummary
	case listText.Match(content):
		return errList
	case failedText.Match(content):
		line, _, _ := strings.Cut(strings.TrimSpace(string(content)), "\n")
		if r := []rune(line); len(r) > 200 {
			line = string(r[:200]) + "…"
		}
		return &StatusError{"The command failed, so there is no run here", "Put this right and run it again: " + strings.TrimSpace(line)}
	}
	return nil
}

// ReadStatus reads a workflow's status from YAML or JSON: a whole
// Workflow, a List of them (the first with a status), or just its
// status. Nodes are linked into a tree from the workflow's own node.
func ReadStatus(content []byte) (*Run, error) {
	f := yamlkit.Parse(content)
	var problem error
	for _, d := range f.Docs {
		if d == nil || d.Root == nil {
			continue
		}
		for _, wf := range candidates(d.Root) {
			run, err := readRun(wf)
			if run != nil {
				return run, nil
			}
			if problem == nil {
				problem = err
			}
		}
	}
	if e := notRead(content); e != nil {
		return nil, e
	}
	if f.HasErrors() {
		switch {
		case workflowText.Match(content):
			return nil, errCut
		case logText.Match(content):
			return nil, errLog
		}
		return nil, errText
	}
	if problem != nil {
		return nil, problem
	}
	return nil, errOther
}

// workflowText finds a Workflow's kind in a text too broken to parse.
var workflowText = regexp.MustCompile(`(?m)^\s*"?kind"?:\s*"?Workflow"?\s*,?\s*$|"kind":\s*"Workflow"`)

// candidates are the mappings that may hold a status: the document, a
// List's items, or the document as a bare status.
func candidates(root *yamlkit.Node) []*yamlkit.Node {
	if items := root.Get("items"); items != nil && items.Kind == yamlkit.KindSeq {
		return items.Items
	}
	return []*yamlkit.Node{root}
}

// maxUnpacked bounds a compressed status once unpacked. Kubernetes
// stores at most about 1.5 MB, which unpacks to some tens of MB.
const maxUnpacked = 64 << 20

// unpackNodes reads status.compressedNodes, which Argo writes when a
// run's nodes are too big to store as they are: gzipped JSON in base64.
// `argo get` unpacks it, `kubectl get` doesn't.
func unpackNodes(packed string) *yamlkit.Node {
	zr, err := gzip.NewReader(base64.NewDecoder(base64.StdEncoding, strings.NewReader(packed)))
	if err != nil {
		return nil
	}
	data, err := io.ReadAll(io.LimitReader(zr, maxUnpacked+1))
	if err != nil || len(data) > maxUnpacked {
		return nil
	}
	f := yamlkit.Parse(data)
	if f.HasErrors() || len(f.Docs) == 0 || f.Docs[0] == nil {
		return nil
	}
	return f.Docs[0].Root
}

// readRun reads one workflow's run, or says why it has none.
func readRun(wf *yamlkit.Node) (*Run, error) {
	kind := wf.Get("kind").Str()
	if kind != "" && kind != "Workflow" {
		if strings.HasPrefix(wf.Get("apiVersion").Str(), "argoproj.io/") {
			return nil, &StatusError{"This is a " + kind + ", not a run of one", "It says what to run, not what happened. `argo get <workflow> -o yaml` reads a run with its status."}
		}
		return nil, &StatusError{"This is a " + kind + ", not a workflow run", "Give the output of `argo get <workflow> -o yaml`, with the name of the run."}
	}
	status := wf.Get("status")
	if status == nil {
		status = wf // a bare status
	}
	nodes := status.Get("nodes")
	if packed := status.Get("compressedNodes").Str(); nodes == nil && packed != "" {
		nodes = unpackNodes(packed)
	}
	if nodes == nil || nodes.Kind != yamlkit.KindMap || len(nodes.Pairs) == 0 {
		switch {
		case kind == "":
			return nil, errOther
		case status.Get("offloadNodeStatusVersion").Str() != "":
			return nil, errOffloaded
		case status.Get("compressedNodes").Str() != "":
			return nil, errPacked
		}
		// Argo sets a phase before the first step, and may end there.
		switch phase := status.Get("phase").Str(); phase {
		case "Pending", "Running":
			return nil, &StatusError{"No step of this run had begun", "It was saved too early to replay. Get its status again in a moment, with `argo get <workflow> -o yaml`."}
		case "Failed", "Error":
			why := strings.TrimSpace(status.Get("message").Str())
			if why == "" {
				why = "`argo get <workflow>` may say more."
			} else {
				why = "Argo says: " + why
			}
			return nil, &StatusError{"This run ended before any step began", why}
		}
		return nil, errNotRun
	}
	// The phase comes after the nodes in YAML, whose keys Argo sorts, and
	// a text cut between two lines still parses: no phase, not all there.
	if kind != "" && status.Get("phase").Str() == "" {
		return nil, errCut
	}
	run := &Run{
		Name:       wf.Get("metadata").Get("name").Str(),
		Namespace:  wf.Get("metadata").Get("namespace").Str(),
		Phase:      status.Get("phase").Str(),
		StartedAt:  when(status.Get("startedAt")),
		FinishedAt: when(status.Get("finishedAt")),
		Message:    status.Get("message").Str(),
	}
	v2 := wf.Get("metadata").Get("annotations").Get("workflows.argoproj.io/pod-name-format").Str() != "v1"

	byID := map[string]*RunNode{}
	var order []string
	for _, p := range nodes.Pairs {
		n := p.Value
		if n == nil || n.Kind != yamlkit.KindMap {
			continue
		}
		id := n.Get("id").Str()
		if id == "" {
			id = p.Key.Value
		}
		r := &RunNode{
			ID: id, Name: n.Get("name").Str(), DisplayName: n.Get("displayName").Str(), Type: n.Get("type").Str(),
			Template: n.Get("templateName").Str(), Phase: n.Get("phase").Str(), Message: n.Get("message").Str(),
			StartedAt: when(n.Get("startedAt")), FinishedAt: when(n.Get("finishedAt")),
			ExitCode: n.Get("outputs").Get("exitCode").Str(), boundary: n.Get("boundaryID").Str(),
			cached: n.Get("memoizationStatus").Get("hit").Str() == "true", daemon: n.Get("daemoned").Str() == "true",
		}
		if r.Template == "" {
			r.Template = n.Get("templateRef").Get("template").Str()
		}
		if r.DisplayName == "" {
			r.DisplayName = r.Name
		}
		if c := n.Get("children"); c != nil {
			for _, it := range c.Items {
				r.children = append(r.children, it.Str())
			}
		}
		byID[id] = r
		order = append(order, id)
	}
	if run.Name == "" {
		// A bare status: the workflow's own node is the one nobody
		// points at; its name is the workflow's.
		pointed := map[string]bool{}
		for _, r := range byID {
			for _, c := range r.children {
				pointed[c] = true
			}
		}
		for _, id := range order {
			if !pointed[id] {
				run.Name = byID[id].Name
				break
			}
		}
	}
	for _, r := range byID {
		if r.Type == "Pod" {
			r.Pod = podName(run.Name, *r, v2)
		}
	}

	// Depth first from the roots (the workflow's node, then any node
	// nothing points at), children in the order listed, each node once.
	pointed := map[string]bool{}
	for _, r := range byID {
		for _, c := range r.children {
			pointed[c] = true
		}
	}
	seen := map[string]bool{}
	var walk func(id string, depth int)
	walk = func(id string, depth int) {
		r := byID[id]
		if r == nil || seen[id] {
			return
		}
		seen[id] = true
		r.Depth = depth
		run.Nodes = append(run.Nodes, *r)
		for _, c := range r.children {
			walk(c, depth+1)
		}
	}
	roots := slices.DeleteFunc(slices.Clone(order), func(id string) bool { return pointed[id] })
	slices.SortStableFunc(roots, func(a, b string) int { // the workflow's own node first
		return boolCmp(byID[b].Name == run.Name, byID[a].Name == run.Name)
	})
	for _, id := range roots {
		walk(id, 0)
	}
	for _, id := range order { // nodes only reachable through a cycle
		walk(id, 0)
	}
	run.Flow = flow(run)
	return run, nil
}

func boolCmp(a, b bool) int {
	switch {
	case a == b:
		return 0
	case a:
		return 1
	}
	return -1
}

func when(n *yamlkit.Node) time.Time {
	t, _ := time.Parse(time.RFC3339, n.Str())
	return t
}

// podName is the pod Argo made for a Pod node. Pod names "v2" (the
// default since Argo 3.4): "<workflow>-<template>-<fnv32a of the node's
// name>"; "v1": the node's ID.
func podName(workflow string, n RunNode, v2 bool) string {
	if !v2 || workflow == "" {
		return n.ID
	}
	if workflow == n.Name {
		return workflow
	}
	prefix := workflow
	if n.Template != "" {
		prefix += "-" + n.Template
	}
	if len(prefix) > 242 { // 253, less the hash and its dash
		prefix = prefix[:242]
	}
	h := fnv.New32a()
	h.Write([]byte(n.Name))
	return fmt.Sprintf("%s-%d", strings.TrimRight(prefix, "-"), h.Sum32())
}
