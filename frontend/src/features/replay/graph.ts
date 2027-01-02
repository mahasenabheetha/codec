// The run as a graph: what is drawn for the folds as they are, and what
// each node says at a moment. The first changes only when a group is
// folded; the second in every frame.

import { clock, label, stateName } from './view.ts'
import type { Fold } from './folds.ts'
import type { ReplayRun, ReplayStep } from './run.ts'
import type { Now } from './state.ts'

/** Steps drawn small inside their box: a loop's items as a grid of
 *  cells, a few failures as rows of names. */
export interface Items {
  as: 'cells' | 'rows'
  ids: string[]
  others: number // left out, behind a row of their own
  cols: number
}
export interface RunGraph {
  /** inner: a group inside a box, which opens on its own. */
  nodes: { id: string; label: string; room: string; box?: string; folded?: boolean; inner?: boolean }[]
  boxes: { id: string; label: string; room: string; box?: string; size?: { w: number; h: number }; items?: Items }[]
  edges: { from: string; to: string; hidden?: boolean }[]
  /** The box each small item is in. */
  itemIn: Map<string, string>
}

export const cell = 24 // a cell and its gap
export const row = { w: 188, h: 30 }
const pad = 8

/** More failures than this are found faster as cells. */
const mostRows = 20
function itemsOf(s: ReplayStep, fold: Fold): Items {
  const bad = s.bad ?? []
  // Wide rather than high: so is the graph's pane.
  if (fold === 'bad' && bad.length <= mostRows) return { as: 'rows', ids: bad, others: s.kids.length - bad.length, cols: Math.ceil((bad.length + 1) / 5) }
  return { as: 'cells', ids: s.kids, others: 0, cols: Math.ceil(Math.sqrt(s.kids.length * 3)) }
}
function sizeOf(i: Items) {
  const n = i.ids.length + (i.others ? 1 : 0)
  const [w, h] = i.as === 'cells' ? [cell, cell] : [row.w, row.h]
  return { w: i.cols * w + 2 * pad, h: Math.ceil(n / i.cols) * h + pad }
}

/** The steps of one level: of the whole run, or of the group `root` on
 *  its own. An open group is a box round its steps, an open loop a box of
 *  its items, a folded one a node. A group inside a box stays a node
 *  whatever its fold, or a run nested five deep would be boxes only. */
export function graphOf(run: ReplayRun, fold: (s: ReplayStep) => Fold, root = ''): RunGraph {
  const nodes: RunGraph['nodes'] = []
  const boxes: RunGraph['boxes'] = []
  const itemIn = new Map<string, string>()
  const levels: ReplayStep[][] = []
  const under = new Map<string, ReplayStep[]>()
  for (const s of run.steps) {
    const have = under.get(s.parent)
    if (have) have.push(s)
    else under.set(s.parent, [s])
  }
  const level = (parent: string, box?: string) => {
    const here = under.get(parent) ?? []
    levels.push(here)
    for (const s of here) {
      const f = s.kids.length ? fold(s) : 'shut'
      const inner = !!box && s.kids.length > 0 && s.kind !== 'loop'
      if (f === 'shut' || inner) {
        nodes.push({ id: s.id, label: label(s), room: room(run, s), box, folded: s.kids.length > 0 || undefined, inner: inner || undefined })
      } else if (s.kind === 'loop' || f === 'bad') {
        const items = itemsOf(s, f)
        for (const id of items.ids) itemIn.set(id, s.id)
        boxes.push({ id: s.id, label: label(s), room: room(run, s), box, items, size: sizeOf(items) })
      } else {
        boxes.push({ id: s.id, label: s.name, room: room(run, s), box })
        level(s.id, s.id)
      }
    }
  }
  level(root)
  const drawn = new Set([...nodes, ...boxes].map((n) => n.id))
  const edges: RunGraph['edges'] = run.links.filter(([a, b]) => drawn.has(a) && drawn.has(b)).map(([from, to]) => ({ from, to }))

  // Nothing in a status links a hook to what it came after, and without
  // a link it would stand first: an exit handler goes after everything,
  // another hook after the step that had last started.
  const from = new Set(edges.map((e) => e.from))
  const to = new Set(edges.map((e) => e.to))
  for (const level of levels)
    for (const h of level) {
      if (!h.hook || to.has(h.id)) continue
      const others = level.filter((s) => !s.hook)
      const after =
        h.hook === 'exit'
          ? others.filter((s) => !from.has(s.id))
          : others.filter((s) => s.start !== undefined && s.start <= (h.start ?? Infinity)).sort((a, b) => b.start! - a.start!).slice(0, 1)
      for (const s of after) edges.push({ from: s.id, to: h.id, hidden: true })
    }
  return { nodes, boxes, edges, itemIn }
}

/** The group to show after leaving the one shown on its own. */
export function outOf(run: ReplayRun, inside: string): string {
  return pathTo(run, inside).at(-2)?.id ?? ''
}
/** The groups opened one in another to get to it, outermost first. */
export function pathTo(run: ReplayRun, inside: string): ReplayStep[] {
  const by = new Map(run.steps.map((s) => [s.id, s]))
  const out: ReplayStep[] = []
  for (let s = by.get(inside); s; s = by.get(s.parent)) if (s.kind !== 'loop') out.unshift(s)
  return out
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

/** What a node last did that is worth a small motion while it plays:
 *  the graph shows one when this changes. A step that starts has none,
 *  nor one that was passed over; a new try counts from the failure that
 *  led to it, so its wait for a pod isn't a second one. */
export function beatOf(now: Now): GraphBeat | undefined {
  if (now.state === 'ok') return 'ok'
  if (now.state === 'fail' || now.state === 'error') return 'bad'
  if (now.state === 'retry') return `turn ${(now.try ?? 0) + (now.between ? 1 : 0)}`
}
export type GraphBeat = 'ok' | 'bad' | `turn ${number}`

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
