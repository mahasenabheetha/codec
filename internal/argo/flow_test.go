package argo

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strings"
	"testing"
)

// flowText draws a flow: steps indented under their parent with their
// kind, phase and tries, then the links.
func flowText(f Flow) string {
	var b strings.Builder
	depth, name := map[string]int{"": -1}, map[string]string{}
	for _, s := range f.Steps {
		depth[s.ID], name[s.ID] = depth[s.Parent]+1, s.Name
		fmt.Fprintf(&b, "%s%s %s", strings.Repeat("  ", depth[s.ID]), s.Name, s.Kind)
		if s.Phase != "" {
			b.WriteString(" " + s.Phase)
		}
		if s.Hook != "" {
			b.WriteString(" hook=" + s.Hook)
		}
		if s.Cached {
			b.WriteString(" cached")
		}
		if s.Daemon {
			b.WriteString(" daemon")
		}
		for _, t := range s.Tries {
			b.WriteString(" /" + t.Phase)
		}
		b.WriteString("\n")
	}
	for _, l := range f.Links {
		fmt.Fprintf(&b, "%s > %s\n", name[l[0]], name[l[1]])
	}
	return b.String()
}

func TestFlow(t *testing.T) {
	nested, err := os.ReadFile("testdata/status-nested.yaml")
	if err != nil {
		t.Fatal(err)
	}
	retried, err := os.ReadFile("testdata/status.yaml")
	if err != nil {
		t.Fatal(err)
	}
	wantNested := `checkout step Succeeded /Succeeded
build loop Succeeded
  build(0:api) step Succeeded /Succeeded
  build(1:web.v2) step Succeeded /Succeeded
tests group Succeeded
  lint loop Succeeded
    lint(0:go) step Succeeded /Succeeded
    lint(1:ui) step Succeeded /Succeeded
  unit step Succeeded /Succeeded
  e2e group Succeeded
    seed step Succeeded /Succeeded
    browser step Succeeded /Succeeded
deploy step Succeeded /Failed /Succeeded
approve suspend Failed /Failed
promote step Omitted
shop-abc12.onExit step Succeeded hook=exit /Succeeded
checkout > build
checkout > tests
build > deploy
deploy > approve
approve > promote
tests > deploy
unit > e2e
seed > browser
lint > e2e
`
	tests := map[string]struct{ in, want string }{
		"nested": {string(nested), wantNested},
		// Names alone say what is inside what.
		"no boundaryID": {regexp.MustCompile(`boundaryID: \w+, `).ReplaceAllString(string(nested), ""), wantNested},
		"retry, omitted": {string(retried), `fetch step Succeeded /Succeeded
migrate step Succeeded /Succeeded
deploy step Failed /Failed /Failed
notify step Omitted
fetch > migrate
migrate > deploy
deploy > notify
`},
		"one pod": {`nodes: {w: {id: w, name: w, type: Pod, phase: Running, startedAt: "2026-12-01T10:00:00Z"}}`, "w step Running /Running\n"},
		// A template of steps with a retryStrategy: each try has its own.
		"a group tried again": {`nodes:
  w: {id: w, name: w, type: DAG, children: [r]}
  r: {id: r, boundaryID: w, name: w.rel, displayName: rel, type: Retry, children: [r0, r1]}
  r0: {id: r0, boundaryID: w, name: w.rel(0), displayName: rel(0), type: Steps, phase: Failed, children: [g0]}
  g0: {id: g0, boundaryID: r0, name: "w.rel(0)[0]", displayName: "[0]", type: StepGroup, children: [p0]}
  p0: {id: p0, boundaryID: r0, name: "w.rel(0)[0].up", displayName: up, type: Pod, phase: Failed, startedAt: "2026-12-01T10:00:00Z"}
  r1: {id: r1, boundaryID: w, name: w.rel(1), displayName: rel(1), type: Steps, phase: Succeeded, children: [g1]}
  g1: {id: g1, boundaryID: r1, name: "w.rel(1)[0]", displayName: "[0]", type: StepGroup, children: [p1]}
  p1: {id: p1, boundaryID: r1, name: "w.rel(1)[0].up", displayName: up, type: Pod, phase: Succeeded, startedAt: "2026-12-01T10:01:00Z", children: [n]}
  n: {id: n, boundaryID: w, name: w.next, displayName: next, type: Pod, phase: Succeeded, startedAt: "2026-12-01T10:02:00Z"}
`, `next step Succeeded /Succeeded
rel retry
  rel(0) group Failed
    up step Failed /Failed
  rel(1) group Succeeded
    up step Succeeded /Succeeded
rel > next
rel(0) > rel(1)
`},
		// A loop item that is itself retried is one step with its tries.
		"a retried item": {`nodes:
  w: {id: w, name: w, type: Steps, children: [g]}
  g: {id: g, boundaryID: w, name: "w[0]", displayName: "[0]", type: StepGroup, children: [i]}
  i: {id: i, boundaryID: w, name: "w[0].t(0:a)", displayName: "t(0:a)", type: Retry, phase: Running, children: [i0, i1]}
  i0: {id: i0, boundaryID: w, name: "w[0].t(0:a)(0)", displayName: "t(0:a)(0)", type: Pod, phase: Failed, startedAt: "2026-12-01T10:00:00Z", finishedAt: "2026-12-01T10:00:05Z"}
  i1: {id: i1, boundaryID: w, name: "w[0].t(0:a)(1)", displayName: "t(0:a)(1)", type: Pod, phase: Running, startedAt: "2026-12-01T10:00:06Z"}
`, "t loop Running\n  t(0:a) step Running /Failed /Running\n"},
		// A cached step ran no pod. A daemon is up before the next step starts.
		"cached and daemon": {`nodes:
  w: {id: w, name: w, type: DAG, phase: Running, children: [c, d]}
  c: {id: c, boundaryID: w, name: w.deps, displayName: deps, type: Pod, phase: Succeeded, memoizationStatus: {hit: true, key: k}, startedAt: "2026-12-01T10:00:00Z", finishedAt: "2026-12-01T10:00:00Z"}
  d: {id: d, boundaryID: w, name: w.db, displayName: db, type: Pod, phase: Running, daemoned: true, startedAt: "2026-12-01T10:00:01Z", children: [t]}
  t: {id: t, boundaryID: w, name: w.test, displayName: test, type: Pod, phase: Running, startedAt: "2026-12-01T10:00:09Z"}
`, "deps step Succeeded cached\ndb step Running daemon /Running\ntest step Running /Running\ndb > test\n"},
		// Argo never writes a loop of parents; a pasted text may.
		"parents in a circle": {`nodes:
  w: {id: w, name: w, type: DAG}
  a: {id: a, boundaryID: b, name: a, type: DAG}
  b: {id: b, boundaryID: a, name: b, type: DAG}
`, "b group\n  a group\n"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			r, err := ReadStatus([]byte(tt.in))
			if err != nil {
				t.Fatal(err)
			}
			if got := flowText(r.Flow); got != tt.want {
				t.Errorf("got:\n%s\nwant:\n%s", got, tt.want)
			}
		})
	}
}

func TestFlowLoopTimes(t *testing.T) {
	data, _ := os.ReadFile("testdata/status-nested.yaml")
	r, err := ReadStatus(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range r.Flow.Steps {
		if s.Name == "lint" { // no node of its own: from its items
			if s.Finished.Sub(s.Started).Seconds() != 15 {
				t.Errorf("lint %v to %v", s.Started, s.Finished)
			}
			return
		}
	}
	t.Error("no lint loop")
}

func TestReadStatusProblems(t *testing.T) {
	whole, err := os.ReadFile("testdata/status-nested.yaml")
	if err != nil {
		t.Fatal(err)
	}
	half := string(whole[:bytes.Index(whole, []byte("    de:"))])
	pack := func(s string) string {
		var b bytes.Buffer
		zw := gzip.NewWriter(&b)
		zw.Write([]byte(s))
		zw.Close()
		return base64.StdEncoding.EncodeToString(b.Bytes())
	}
	head := "apiVersion: argoproj.io/v1alpha1\nkind: Workflow\nmetadata: {name: w}\n"
	tests := map[string]struct{ in, says string }{
		"another kind":          {"apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: x}\n", "this is a Deployment, not an Argo"},
		"a template":            {"apiVersion: argoproj.io/v1alpha1\nkind: WorkflowTemplate\nspec: {}\n", "this is a WorkflowTemplate, not a run"},
		"not run yet":           {head + "spec: {entrypoint: main}\n", "no run status"},
		"yaml cut at a line":    {half, "cut off"},
		"yaml cut in a line":    {half + "    de: {id: de, na", "cut off"},
		"json cut":              {`{"kind": "Workflow", "status": {"phase": "Failed", "nodes": {"w": {"id": "w"`, "cut off"},
		"kept in a database":    {head + "status: {phase: Failed, offloadNodeStatusVersion: \"fnv:1\"}\n", "Argo's database"},
		"compressed, damaged":   {head + "status: {phase: Failed, compressedNodes: aGVsbG8=}\n", "compressed"},
		"compressed, truncated": {head + "status: {phase: Failed, compressedNodes: " + pack(`{"w":{"id":"w","name":"w"}}`)[:20] + "}\n", "compressed"},
	}
	for name, tt := range tests {
		t.Run(name, func(t *testing.T) {
			_, err := ReadStatus([]byte(tt.in))
			if !errors.Is(err, ErrNoStatus) || !strings.Contains(err.Error(), tt.says) {
				t.Errorf("got %v, want %q", err, tt.says)
			}
		})
	}

	// What kubectl prints for a big run reads like any other.
	r, err := ReadStatus([]byte(head + "status: {phase: Succeeded, compressedNodes: " + pack(`{"w":{"id":"w","name":"w","type":"DAG","children":["a"]},"a":{"id":"a","boundaryID":"w","name":"w.a","displayName":"a","type":"Pod","phase":"Succeeded"}}`) + "}\n"))
	if err != nil || len(r.Nodes) != 2 || len(r.Flow.Steps) != 1 {
		t.Errorf("compressed: %v %+v", err, r)
	}
}
