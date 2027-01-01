package argo

import (
	"time"
)

// StepCount is how many steps a run has: groups don't count, and a loop
// is the one step it was written as. WithItems counts each loop's items
// instead. Only the last try of a group tried again counts, so a retry
// doesn't make a workflow look bigger.
type StepCount struct {
	Steps     int `json:"steps"`
	WithItems int `json:"withItems"`
}

func countSteps(kids map[string][]*FlowStep) StepCount {
	var c StepCount
	var add func(parent string, inLoop bool)
	add = func(parent string, inLoop bool) {
		for _, s := range kids[parent] {
			under := kids[s.ID]
			switch {
			case s.Kind == StepLoop:
				if !inLoop {
					c.Steps++
				}
				if len(under) == 0 { // over an empty list
					c.WithItems++
				}
				add(s.ID, true)
			case len(under) == 0:
				if !inLoop {
					c.Steps++
				}
				c.WithItems++
			default:
				add(s.ID, inLoop)
			}
		}
	}
	// The tries before the last are left out by leaving out their steps.
	last := map[string][]*FlowStep{}
	for id, ks := range kids {
		if len(ks) > 1 && isRetried(ks) {
			newest := ks[0]
			for _, k := range ks {
				if k.item > newest.item {
					newest = k
				}
			}
			ks = []*FlowStep{newest}
		}
		last[id] = ks
	}
	kids = last
	add("", false)
	return c
}

func isRetried(ks []*FlowStep) bool {
	for _, k := range ks {
		if !k.try {
			return false
		}
	}
	return true
}

// markCritical finds the steps that set how long the run took: from the
// one that ended last, back through whatever each was waiting for, and
// the same inside every group on the way. A shorter run needs one of
// these to be shorter.
func markCritical(kids map[string][]*FlowStep, links [][2]string) {
	byID := map[string]*FlowStep{}
	for _, ks := range kids {
		for _, k := range ks {
			byID[k.ID] = k
		}
	}
	before := map[string][]*FlowStep{}
	for _, l := range links {
		before[l[1]] = append(before[l[1]], byID[l[0]])
	}
	var level func(parent string)
	level = func(parent string) {
		at := endedLast(kids[parent], nil)
		for at != nil && !at.Critical { // a circle of links ends here too
			at.Critical = true
			level(at.ID)
			from := before[at.ID]
			switch {
			case at.Hook == "exit": // runs when everything else is done
				from = nil
				for _, k := range kids[parent] {
					if k.Hook != "exit" {
						from = append(from, k)
					}
				}
			case len(from) == 0 && at.item >= 0:
				// A loop's item that started late waited for a free place
				// (parallelism), which the item that ended just before gave it.
				from = nil
				for _, k := range kids[parent] {
					if k != at && !k.Finished.IsZero() && !k.Finished.After(at.Started) && k.Started.Before(at.Started) {
						from = append(from, k)
					}
				}
			}
			at = endedLast(from, at)
		}
	}
	level("")
}

// endedLast is the step that ended last: the one the next step, or the
// run, was waiting for. A step still running ends after all others,
// the longest-running first; nil when none of them ran.
func endedLast(steps []*FlowStep, next *FlowStep) *FlowStep {
	var best *FlowStep
	var bestEnd time.Time
	open := func(s *FlowStep) bool { return s.Finished.IsZero() }
	for _, s := range steps {
		if s == nil || s.Started.IsZero() || s.Phase == "Skipped" || s.Phase == "Omitted" {
			continue
		}
		end := s.Finished
		if next != nil && (s.Daemon || open(s) || end.After(next.Started)) {
			// It was still going when the next step started (a daemon), so
			// its end held nothing up; its start is all that is known.
			end = s.Started
		}
		switch {
		case best == nil:
		case next == nil && open(s) != open(best):
			if !open(s) {
				continue
			}
		case next == nil && open(s):
			if !s.Started.Before(best.Started) {
				continue
			}
		case !end.After(bestEnd):
			continue
		}
		best, bestEnd = s, end
	}
	return best
}
