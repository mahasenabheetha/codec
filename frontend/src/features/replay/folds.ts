// How much of each group is open. One answer for the graph and the
// timeline, so both always show the same steps. Pure.

import type { ReplayRun, ReplayStep } from './run.ts'

/** bad: open to the steps that failed, the others behind one row. */
export type Fold = 'all' | 'bad' | 'shut'
export type Folds = Record<string, Fold>

/** A group of more steps than this opens to its failures first. */
const few = 12
/** With more steps than this only what failed starts open. */
const big = 100
export const isBig = (run: ReplayRun) => run.steps.length > big

/** What opening it shows. */
const opened = (s: ReplayStep): Fold => (s.kids.length > few && s.bad?.length ? 'bad' : 'all')

/** As folded by hand, or as it starts. In a big run what failed is open
 *  and the rest folded; else groups are open, unless they hold many
 *  steps, and loops folded. */
export function foldOf(s: ReplayStep, inBig: boolean, folds: Folds): Fold {
  const set = folds[s.id]
  if (set) return set
  if (!inBig && s.kind !== 'loop' && s.kids.length <= few) return 'all'
  return (inBig || s.kind !== 'loop') && s.bad?.length ? opened(s) : 'shut'
}

export const toggled = (s: ReplayStep, now: Fold): Fold => (now === 'shut' ? opened(s) : 'shut')

/** The folds that bring a step into view: each group it is in open, as
 *  little as shows it. */
export function foldsTo(run: ReplayRun, id: string, folds: Folds): Folds {
  const by = new Map(run.steps.map((s) => [s.id, s]))
  const out = { ...folds }
  for (let s = by.get(id), up = s && by.get(s.parent); s && up; s = up, up = by.get(s.parent)) {
    let f = foldOf(up, isBig(run), out)
    if (f === 'shut') f = opened(up)
    if (f === 'bad' && !up.bad!.includes(s.id)) f = 'all'
    out[up.id] = f
  }
  return out
}
