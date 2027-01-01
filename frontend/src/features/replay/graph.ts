// The run as a graph: what is drawn for the folds as they are, and what
// each node says at a moment. The first changes only when a group is
// folded; the second in every frame.

import { clock, label, rowsOf, stateName } from './view.ts'
import type { ReplayRun, ReplayStep } from './run.ts'
import type { Now } from './state.ts'

export interface RunGraph {
  nodes: { id: string; label: string; room: string; box?: string; folded?: boolean }[]
  boxes: { id: string; label: string; room: string; box?: string }[]
  edges: { from: string; to: string; hidden?: boolean }[]
}

/** An open group is a box round its steps, a folded one a node. A loop
 *  is always a node: its items have rows on the timeline. */
export function graphOf(run: ReplayRun, open: (s: ReplayStep) => boolean): RunGraph {
  const boxed = (s: ReplayStep) => s.kids.length > 0 && s.kind !== 'loop' && open(s)
  const nodes: RunGraph['nodes'] = []
  const boxes: RunGraph['boxes'] = []
  const levels = new Map<string, ReplayStep[]>()
  for (const { step: s } of rowsOf(run, boxed)) {
    const box = s.parent || undefined
    levels.set(s.parent, [...(levels.get(s.parent) ?? []), s])
    if (boxed(s)) boxes.push({ id: s.id, label: s.name, room: room(run, s), box })
    else nodes.push({ id: s.id, label: label(s), room: room(run, s), box, folded: (s.kids.length > 0 && s.kind !== 'loop') || undefined })
  }
  const drawn = new Set([...nodes, ...boxes].map((n) => n.id))
  const edges: RunGraph['edges'] = run.links.filter(([a, b]) => drawn.has(a) && drawn.has(b)).map(([from, to]) => ({ from, to }))

  // Nothing in a status links a hook to what it came after, and without
  // a link it would stand first: an exit handler goes after everything,
  // another hook after the step that had last started.
  const from = new Set(edges.map((e) => e.from))
  const to = new Set(edges.map((e) => e.to))
  for (const level of levels.values())
    for (const h of level) {
      if (!h.hook || to.has(h.id)) continue
      const others = level.filter((s) => !s.hook)
      const after =
        h.hook === 'exit'
          ? others.filter((s) => !from.has(s.id))
          : others.filter((s) => s.start !== undefined && s.start <= (h.start ?? Infinity)).sort((a, b) => b.start! - a.start!).slice(0, 1)
      for (const s of after) edges.push({ from: s.id, to: h.id, hidden: true })
    }
  return { nodes, boxes, edges }
}

/** The step's own node, or that of the group or loop it is folded in. */
export function drawnFor(run: ReplayRun, g: RunGraph, id: string | null | undefined): string | null {
  const drawn = new Set([...g.nodes, ...g.boxes].map((n) => n.id))
  const by = new Map(run.steps.map((s) => [s.id, s]))
  for (let s = id ? by.get(id) : undefined; s; s = by.get(s.parent)) if (drawn.has(s.id)) return s.id
  return null
}

/** The longest a node's second line gets. */
function room(run: ReplayRun, s: ReplayStep): string {
  if (s.kids.length) return `${s.kids.length} of ${s.kids.length}, ${s.kids.length} failed`
  const n = s.tries.length
  return `${n > 1 ? `Retry ${n} of ${n},` : 'Succeeded'} ${clock(run.end)}`
}

/** A node's second line: shorter than stateText, which its tooltip has. */
export function nodeText(s: ReplayStep, now: Now): { text: string; bad?: string } {
  if (now.total !== undefined) {
    if (now.state === 'idle') return { text: stateName.idle }
    return { text: `${now.done} of ${now.total}`, bad: now.failed ? `${now.failed} failed` : undefined }
  }
  const n = s.tries.length
  if (now.state === 'retry') return { text: now.between ? 'Retrying soon' : `Retry ${(now.try ?? 0) + 1} of ${n}, ${clock(now.took ?? 0)}` }
  if (now.state === 'ok' && s.cached) return { text: 'From the cache' }
  if (now.state === 'ok' && n > 1) return { text: `Passed on try ${n}` }
  return { text: stateName[now.state] + (now.took === undefined ? '' : ` ${clock(now.took)}`) }
}

/** What set how long the run took: its steps and groups, and the links
 *  it went along. Of a step's links only the one it really waited for:
 *  the step on the path that ended last. */
export function criticalOf(run: ReplayRun): { steps: Set<string>; links: Set<string>; list: ReplayStep[] } {
  const by = new Map(run.steps.filter((s) => s.critical).map((s) => [s.id, s]))
  const last = new Map<string, ReplayStep>()
  for (const [a, b] of run.links) {
    const s = by.get(a)
    if (s && by.has(b) && (s.end ?? 0) >= (last.get(b)?.end ?? -1)) last.set(b, s)
  }
  // Listed by its top steps; a run that is all one group, by what is in it.
  let list: ReplayStep[] = []
  for (let up = ''; ; up = list[0].id) {
    const inside = [...by.values()].filter((s) => s.parent === up)
    if (!inside.length) break
    list = inside
    if (inside.length > 1) break
  }
  list = [...list].sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
  return { steps: new Set(by.keys()), links: new Set([...last].map(([b, a]) => linkKey(a.id, b))), list }
}
export const linkKey = (from: string, to: string) => from + '\n' + to
