package argo

import (
	"cmp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// A run as its author thinks of it, for replaying it: steps inside
// groups and loops, each with its tries, and which step waited for
// which. The status itself is a graph of nodes where a group's first
// node is the group's child but the next step hangs off the group's
// last pods, so neither containment nor order can be read from
// `children` alone: containment comes from a node's boundaryID (the
// Steps or DAG node it was made in), order from the children edges
// lifted to the level where both ends are siblings.

// The kinds of step.
const (
	StepOne     = "step"    // one pod, or none when it never ran
	StepGroup   = "group"   // a template's own steps (Steps or DAG)
	StepLoop    = "loop"    // one step over many items
	StepRetry   = "retry"   // a group tried again: its tries are groups
	StepSuspend = "suspend" // waits for approval or a time; no pod
)

// FlowStep is a step, a group of steps, or a loop.
type FlowStep struct {
	ID       string    `json:"id"`
	Name     string    `json:"name"`             // as Argo displays it: "deploy", "test(0:api)"
	Parent   string    `json:"parent,omitempty"` // the group or loop it is in; "" at the top
	Kind     string    `json:"kind"`
	Hook     string    `json:"hook,omitempty"` // "exit" for the workflow's exit handler, "hook" for a step's or any other
	Template string    `json:"template,omitempty"`
	Phase    string    `json:"phase,omitempty"`
	Message  string    `json:"message,omitempty"`
	Started  time.Time `json:"startedAt,omitzero"`
	Finished time.Time `json:"finishedAt,omitzero"`
	Cached   bool      `json:"cached,omitempty"` // its result came from the cache; no pod ran
	Daemon   bool      `json:"daemon,omitempty"` // it kept running while later steps used it
	Tries    []Try     `json:"tries,omitempty"`  // in order; none when it has no pod or never ran

	// Critical: one of the steps that set how long the run took.
	Critical bool `json:"critical,omitempty"`

	item  int  // a loop item's index or a try's number, -1 otherwise
	try   bool // one try of a group tried again
	order int  // place in the status's own tree
}

// Try is one pod of a step: a step without retries has one.
type Try struct {
	ID       string    `json:"id"`
	Phase    string    `json:"phase,omitempty"`
	Started  time.Time `json:"startedAt,omitzero"` // when Argo made the pod, so its wait to be scheduled is inside
	Finished time.Time `json:"finishedAt,omitzero"`
	ExitCode string    `json:"exitCode,omitempty"`
	Message  string    `json:"message,omitempty"`
	Pod      string    `json:"pod,omitempty"`
}

// Flow is a run's steps, each after its parent, and its links.
type Flow struct {
	Steps []FlowStep `json:"steps"`
	// Links are pairs of sibling steps: the second waited for the first.
	Links [][2]string `json:"links"`
	Count StepCount   `json:"count"`
}

func holdsSteps(n *RunNode) bool { return n != nil && (n.Type == "Steps" || n.Type == "DAG") }

// flowBuilder holds what the passes share.
type flowBuilder struct {
	run    *Run
	nodes  map[string]*RunNode
	byName map[string]*RunNode // the groups, by full name
	root   *RunNode
	tryOf  map[string]*RunNode // a try → its Retry node
	deep   map[string]bool     // Retry nodes whose tries are groups
	loops  map[string]string   // a loop's full name → its step
	steps  map[string]*FlowStep
	owner  map[string]string // node → the step it belongs to; "" is the top
}

// flow works the steps and links out of the run's nodes.
func flow(run *Run) Flow {
	b := &flowBuilder{
		run: run, nodes: map[string]*RunNode{}, byName: map[string]*RunNode{}, tryOf: map[string]*RunNode{},
		deep: map[string]bool{}, loops: map[string]string{}, steps: map[string]*FlowStep{}, owner: map[string]string{},
	}
	for i := range run.Nodes {
		n := &run.Nodes[i]
		b.nodes[n.ID] = n
		if holdsSteps(n) {
			b.byName[n.Name] = n
		}
	}
	if len(run.Nodes) > 0 && run.Nodes[0].Name == run.Name {
		b.root = &run.Nodes[0]
	}
	b.tries()
	for i := range run.Nodes {
		if n := &run.Nodes[i]; n.Type == "TaskGroup" {
			b.loops[n.Name] = n.ID
		}
	}
	for i := range run.Nodes {
		b.place(&run.Nodes[i], i)
	}
	b.cutCycles()
	b.sumUp()
	links, kids := b.links(), b.kids()
	markCritical(kids, links)
	return Flow{Steps: b.ordered(), Links: links, Count: countSteps(kids)}
}

// tries finds each Retry node's tries: its children named after it,
// "deploy(0)", "deploy(1)".
func (b *flowBuilder) tries() {
	for i := range b.run.Nodes {
		r := &b.run.Nodes[i]
		if r.Type != "Retry" {
			continue
		}
		for _, id := range r.children {
			n := b.nodes[id]
			if n == nil {
				continue
			}
			if _, ok := tryNumber(r, n); ok {
				b.tryOf[id] = r
				b.deep[r.ID] = b.deep[r.ID] || holdsSteps(n)
			}
		}
	}
}

func tryNumber(retry, n *RunNode) (int, bool) {
	s, ok := strings.CutPrefix(n.Name, retry.Name+"(")
	if !ok {
		return 0, false
	}
	s, ok = strings.CutSuffix(s, ")")
	k, err := strconv.Atoi(s)
	return k, ok && err == nil
}

// loopItem reads an item's name, "test(3:api)": the loop's full name
// and the item's index. A try's "(3)" has no colon.
func loopItem(n *RunNode) (loop string, index int, ok bool) {
	d := n.DisplayName
	i := strings.IndexByte(d, '(')
	if i <= 0 || !strings.HasSuffix(d, ")") {
		return "", 0, false
	}
	num, _, colon := strings.Cut(d[i+1:], ":")
	k, err := strconv.Atoi(num)
	prefix, whole := strings.CutSuffix(n.Name, d)
	if !colon || err != nil || k < 0 || !whole {
		return "", 0, false
	}
	return prefix + d[:i], k, true
}

// around is the group node n was made in; nil at the top.
func (b *flowBuilder) around(n *RunNode) *RunNode {
	if g := b.nodes[n.boundary]; g != nil && g != n {
		return g
	}
	// No boundaryID (an old or trimmed status): names nest as well,
	// "wf[0].build.compile" was made in "wf[0].build".
	for i := len(n.Name) - 1; i > 0; i-- {
		if n.Name[i] == '.' || n.Name[i] == '[' {
			if g := b.byName[n.Name[:i]]; g != nil && g != n {
				return g
			}
		}
	}
	return nil
}

// place gives node n its step, or the step it is part of.
func (b *flowBuilder) place(n *RunNode, order int) {
	if n == b.root && (holdsSteps(n) || b.deep[n.ID]) {
		b.owner[n.ID] = "" // the workflow itself: its steps are the top
		return
	}
	switch n.Type {
	case "StepGroup": // "[0]", steps that run together: an order, not a step
		return
	case "Container": // one of a container set's: part of its pod
		if g := b.nodes[n.boundary]; g != nil {
			b.owner[n.ID] = b.stepID(g)
		}
		return
	}
	retry := b.tryOf[n.ID]
	if retry != nil && !b.deep[retry.ID] {
		b.owner[n.ID] = b.stepID(retry)
		return
	}

	s := &FlowStep{
		ID: n.ID, Name: n.DisplayName, Kind: StepOne, Template: n.Template, Phase: n.Phase, Message: n.Message,
		Started: n.StartedAt, Finished: n.FinishedAt, Cached: n.cached, Daemon: n.daemon, item: -1, order: order,
	}
	switch {
	case n.Type == "TaskGroup":
		s.Kind = StepLoop
	case holdsSteps(n):
		s.Kind = StepGroup
	case b.deep[n.ID]:
		s.Kind = StepRetry
	case n.Type == "Suspend":
		s.Kind = StepSuspend
	}
	switch {
	case n.Name == b.run.Name+".onExit":
		s.Hook = "exit"
	case strings.HasSuffix(n.Name, ".onExit") || strings.Contains(n.Name, ".hooks."):
		s.Hook = "hook"
	}
	if (s.Kind == StepOne || s.Kind == StepSuspend) && !s.Cached {
		s.Tries = b.triesOf(n)
	}

	if g := b.around(n); g != nil {
		s.Parent = b.stepID(g)
	}
	if retry != nil {
		s.Parent = b.stepID(retry)
		s.item, _ = tryNumber(retry, n)
		s.try = true
	} else if loop, k, ok := loopItem(n); ok {
		id := b.loops[loop]
		if id == "" { // a Steps template's loop has no node of its own
			id = "loop:" + loop
			b.loops[loop] = id
			name := loop
			if i := strings.LastIndex(n.Name, n.DisplayName); i >= 0 {
				name = loop[i:]
			}
			b.steps[id] = &FlowStep{ID: id, Name: name, Parent: s.Parent, Kind: StepLoop, Template: n.Template, item: -1, order: order}
		}
		s.Parent, s.item = id, k
	}
	b.steps[n.ID], b.owner[n.ID] = s, n.ID
}

// stepID is the step a group or Retry node is; "" for the workflow's own.
func (b *flowBuilder) stepID(n *RunNode) string {
	if n == b.root && (holdsSteps(n) || b.deep[n.ID]) {
		return ""
	}
	if r := b.tryOf[n.ID]; r != nil && !b.deep[r.ID] {
		return b.stepID(r)
	}
	return n.ID
}

func (b *flowBuilder) triesOf(n *RunNode) []Try {
	from := []*RunNode{n}
	if n.Type == "Retry" {
		from = from[:0]
		for _, id := range n.children {
			if b.tryOf[id] == n {
				from = append(from, b.nodes[id])
			}
		}
		slices.SortStableFunc(from, func(x, y *RunNode) int {
			i, _ := tryNumber(n, x)
			k, _ := tryNumber(n, y)
			return cmp.Compare(i, k)
		})
	}
	var out []Try
	for _, t := range from {
		if t.StartedAt.IsZero() || t.Phase == "Skipped" || t.Phase == "Omitted" {
			continue
		}
		out = append(out, Try{ID: t.ID, Phase: t.Phase, Started: t.StartedAt, Finished: t.FinishedAt, ExitCode: t.ExitCode, Message: t.Message, Pod: t.Pod})
	}
	return out
}

// cutCycles puts a step whose parents lead back to it, or to nothing,
// at the top, so everything after can climb safely. Argo never writes
// one; a pasted text may.
func (b *flowBuilder) cutCycles() {
	done := map[string]bool{"": true}
	for _, s := range b.inOrder() {
		path := map[string]bool{}
		for at := s; !done[at.ID]; {
			path[at.ID] = true
			if b.steps[at.Parent] == nil || path[at.Parent] {
				at.Parent = ""
				break
			}
			at = b.steps[at.Parent]
		}
		for id := range path {
			done[id] = true
		}
	}
}

// inOrder is every step in the status's order; map order would differ
// from one reading to the next.
func (b *flowBuilder) inOrder() []*FlowStep {
	all := make([]*FlowStep, 0, len(b.steps))
	for _, s := range b.steps {
		all = append(all, s)
	}
	slices.SortFunc(all, func(x, y *FlowStep) int {
		return cmp.Or(cmp.Compare(x.order, y.order), cmp.Compare(x.ID, y.ID))
	})
	return all
}

func (b *flowBuilder) kids() map[string][]*FlowStep {
	kids := map[string][]*FlowStep{}
	for _, s := range b.inOrder() {
		kids[s.Parent] = append(kids[s.Parent], s)
	}
	return kids
}

// sumUp gives the loops codec made up their times and phase.
func (b *flowBuilder) sumUp() {
	kids := b.kids()
	for id, s := range b.steps {
		if b.nodes[id] != nil {
			continue
		}
		rank := map[string]int{"Succeeded": 1, "Failed": 2, "Error": 3, "Pending": 4, "Running": 5}
		open := false
		for _, k := range kids[id] {
			if !k.Started.IsZero() && (s.Started.IsZero() || k.Started.Before(s.Started)) {
				s.Started = k.Started
			}
			if k.Finished.After(s.Finished) {
				s.Finished = k.Finished
			}
			open = open || k.Finished.IsZero() && rank[k.Phase] > 3
			if s.Phase == "" || rank[k.Phase] > rank[s.Phase] {
				s.Phase = k.Phase
			}
		}
		if open {
			s.Finished = time.Time{}
		}
	}
}

// ordered lists the steps as a timeline reads: each after its parent,
// siblings by when they started, a loop's items by number, hooks last.
func (b *flowBuilder) ordered() []FlowStep {
	kids := b.kids()
	out := make([]FlowStep, 0, len(b.steps))
	var add func(parent string)
	add = func(parent string) {
		ks := kids[parent]
		slices.SortStableFunc(ks, func(x, y *FlowStep) int {
			if x.item >= 0 && y.item >= 0 {
				return cmp.Compare(x.item, y.item)
			}
			if c := boolCmp(x.Hook == "exit", y.Hook == "exit"); c != 0 {
				return c
			}
			if c := boolCmp(x.Started.IsZero(), y.Started.IsZero()); c != 0 {
				return c
			}
			return x.Started.Compare(y.Started)
		})
		for _, s := range ks {
			out = append(out, *s)
			add(s.ID)
		}
	}
	add("")
	return out
}

// links lifts the nodes' edges to steps. An edge from a pod deep in one
// group to a step outside it means the group came before that step.
func (b *flowBuilder) links() [][2]string {
	depth := map[string]int{}
	var depthOf func(id string) int
	depthOf = func(id string) int {
		if id == "" {
			return 0
		}
		if d, ok := depth[id]; ok {
			return d
		}
		d := depthOf(b.steps[id].Parent) + 1
		depth[id] = d
		return d
	}
	out := [][2]string{}
	seen := map[[2]string]bool{}
	link := func(x, y string) {
		for depthOf(x) > depthOf(y) {
			x = b.steps[x].Parent
		}
		for depthOf(y) > depthOf(x) {
			y = b.steps[y].Parent
		}
		for x != y && b.steps[x].Parent != b.steps[y].Parent {
			x, y = b.steps[x].Parent, b.steps[y].Parent
		}
		if l := [2]string{x, y}; x != y && !seen[l] {
			seen[l] = true
			out = append(out, l)
		}
	}

	// Steps that run together are one "[1]" node: what points at it came
	// before each step it points at. Both sides are lifted to its level
	// first, so a loop of 100 after another is one link, not 10,000.
	before := map[string][]string{}
	for i := range b.run.Nodes {
		n := &b.run.Nodes[i]
		from, isStep := b.owner[n.ID]
		for _, c := range n.children {
			m := b.nodes[c]
			switch {
			case m == nil || !isStep:
			case m.Type == "StepGroup":
				before[c] = append(before[c], from)
			default:
				if to, ok := b.owner[c]; ok {
					link(from, to)
				}
			}
		}
	}
	for i := range b.run.Nodes {
		g := &b.run.Nodes[i]
		if g.Type != "StepGroup" || len(before[g.ID]) == 0 {
			continue
		}
		level := ""
		if a := b.around(g); a != nil {
			level = b.stepID(a)
		}
		lift := func(ids []string) []string {
			var up []string
			had := map[string]bool{}
			for _, id := range ids {
				for id != "" && b.steps[id].Parent != level {
					id = b.steps[id].Parent
				}
				if id != "" && !had[id] { // "": the group itself, or a step outside it
					had[id] = true
					up = append(up, id)
				}
			}
			return up
		}
		var after []string
		for _, c := range b.stepsUnder(g) {
			after = append(after, b.owner[c])
		}
		to := lift(after)
		for _, x := range lift(before[g.ID]) {
			for _, y := range to {
				link(x, y)
			}
		}
	}
	// Tries of a group follow each other; nothing in the status says so.
	for id, kids := range b.kids() {
		if id == "" && (b.root == nil || !b.deep[b.root.ID]) || id != "" && b.steps[id].Kind != StepRetry {
			continue
		}
		var tries []*FlowStep
		for _, k := range kids {
			if b.tryOf[k.ID] != nil {
				tries = append(tries, k)
			}
		}
		slices.SortStableFunc(tries, func(x, y *FlowStep) int { return cmp.Compare(x.item, y.item) })
		for i := 1; i < len(tries); i++ {
			link(tries[i-1].ID, tries[i].ID)
		}
	}
	slices.SortFunc(out, func(x, y [2]string) int {
		return cmp.Or(cmp.Compare(b.steps[x[0]].order, b.steps[y[0]].order), cmp.Compare(b.steps[x[1]].order, b.steps[y[1]].order),
			cmp.Compare(x[0], y[0]), cmp.Compare(x[1], y[1]))
	})
	return out
}

// stepsUnder are the nodes a StepGroup points at, through any empty
// StepGroup between (all of its steps skipped away).
func (b *flowBuilder) stepsUnder(g *RunNode) []string {
	var out []string
	seen := map[string]bool{g.ID: true}
	queue := []*RunNode{g}
	for len(queue) > 0 {
		at := queue[0]
		queue = queue[1:]
		for _, c := range at.children {
			n := b.nodes[c]
			if n == nil || seen[c] {
				continue
			}
			seen[c] = true
			if n.Type == "StepGroup" {
				queue = append(queue, n)
			} else if _, ok := b.owner[c]; ok {
				out = append(out, c)
			}
		}
	}
	return out
}
