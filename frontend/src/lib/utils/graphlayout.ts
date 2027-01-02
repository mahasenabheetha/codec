// Where a graph's nodes and edges go: left to right with dagre, lanes as
// bands, and boxes laid out on their own first, then placed as if each
// were one big node. Pure, so a change can be compared with what was.

import { Graph as DagreGraph, layout } from '@dagrejs/dagre'

export interface LayoutNode {
  id: string
  label: string
  sub?: string
  /** The longest line under the label, when that line changes: the node
   *  is as wide as it needs, and never moves. */
  room?: string
  lane?: string
  box?: string // the box it is in
}
/** A frame round some nodes, and other boxes, with its name above them. */
export interface LayoutBox {
  id: string
  label: string
  room?: string // the longest text beside its name
  box?: string
  /** The size of what its owner draws inside it, in place of nodes. */
  size?: { w: number; h: number }
}
/** Both ends are in the same box, or in none; any other edge isn't drawn. */
export interface LayoutEdge {
  from: string
  to: string
  hidden?: boolean // only places its ends, one after the other
}

interface Point {
  x: number
  y: number
}
/** A node or a box: its middle and its size. */
export interface Placed extends Point {
  w: number
  h: number
}
export interface GraphLayout<E> {
  pos: Map<string, Placed>
  boxes: Map<string, Placed>
  paths: { e: E; d: string; mid?: Point }[]
  bands: { name: string; x: number; y: number; w: number; h: number }[]
  w: number
  h: number
}

// Sizes in graph units (1 = a pixel at 100%). The text is measured
// roughly; what doesn't fit is cut, and the tooltip has the whole of it.
export const nodeHeight = 48
export const boxHead = 28 // a box's name, inside its top edge
const MAX_W = 300
const CHAR = 7.2 // a 12px name's letter
const SUB_CHAR = 6.2 // an 11px line's
const CHROME = 58 // padding, the tile and the gap beside the text
const nodeWidth = (n: LayoutNode) => Math.min(MAX_W, Math.max(140, Math.max(n.label.length * CHAR, (n.room ?? n.sub ?? '').length * SUB_CHAR) + CHROME))
const headWidth = (b: LayoutBox) => b.label.length * CHAR + (b.room ?? '').length * SUB_CHAR + 48

const laneId = (l: string) => '__lane__:' + l // not a node id any lens uses

export function layoutGraph<E extends LayoutEdge>(nodes: LayoutNode[], edges: E[], boxes: LayoutBox[] = []): GraphLayout<E> {
  const pos = new Map<string, Placed>()
  const placed = new Map<string, Placed>()
  const points: Point[][] = edges.map(() => [])
  const bands: GraphLayout<E>['bands'] = []
  const inside = new Map<string, { nodes: LayoutNode[]; boxes: LayoutBox[] }>()
  const at = (id = '') => {
    let v = inside.get(id)
    if (!v) inside.set(id, (v = { nodes: [], boxes: [] }))
    return v
  }
  for (const n of nodes) at(n.box).nodes.push(n)
  for (const b of boxes) at(b.box).boxes.push(b)

  /** Lays out what is in one box ('' for the whole graph) from 0,0, and
   *  returns its size and how to move it to where it belongs. */
  function level(id: string): { w: number; h: number; move: (dx: number, dy: number) => void } {
    const here = at(id)
    if (!here.nodes.length && !here.boxes.length) return { w: 0, h: 0, move() {} } // dagre says -Infinity
    const lanes = [...new Set(here.nodes.map((n) => n.lane).filter((l): l is string => !!l))]
    const g = new DagreGraph({ multigraph: true, compound: lanes.length > 0 })
    if (id) g.setGraph({ rankdir: 'LR', nodesep: 10, ranksep: 40, marginx: 10, marginy: 10 })
    else g.setGraph({ rankdir: 'LR', nodesep: 18, ranksep: lanes.length ? 44 : 70, marginx: 20, marginy: lanes.length ? 30 : 20 })
    g.setDefaultEdgeLabel(() => ({}))
    for (const l of lanes) g.setNode(laneId(l), {})
    for (const n of here.nodes) {
      g.setNode(n.id, { width: nodeWidth(n), height: nodeHeight })
      if (n.lane) g.setParent(n.id, laneId(n.lane))
    }
    const inner = here.boxes.map((b) => {
      const l = b.size ? { ...b.size, move() {} } : level(b.id)
      g.setNode(b.id, { width: Math.max(l.w, headWidth(b)), height: l.h + boxHead })
      return { b, l }
    })
    edges.forEach((e, i) => {
      if (g.hasNode(e.from) && g.hasNode(e.to)) g.setEdge(e.from, e.to, {}, String(i))
    })
    layout(g)

    const mine: Point[] = [] // everything of this level, to be moved as one
    for (const n of here.nodes) {
      const p = g.node(n.id)
      const v = { x: p.x, y: p.y, w: p.width, h: p.height }
      pos.set(n.id, v)
      mine.push(v)
    }
    const moves = inner.map(({ b, l }) => {
      const p = g.node(b.id)
      const v = { x: p.x, y: p.y, w: p.width, h: p.height }
      placed.set(b.id, v)
      mine.push(v)
      return () => l.move(v.x - l.w / 2, v.y - v.h / 2 + boxHead)
    })
    edges.forEach((e, i) => {
      if (e.hidden || !g.hasNode(e.from) || !g.hasNode(e.to)) return
      points[i] = (g.edge({ v: e.from, w: e.to, name: String(i) })?.points ?? []).map(({ x, y }: Point) => ({ x, y }))
      mine.push(...points[i])
    })
    for (const l of lanes) {
      const b = g.node(laneId(l))
      if (b && Number.isFinite(b.x)) bands.push({ name: l, x: b.x - b.width / 2, y: b.y - b.height / 2, w: b.width, h: b.height })
    }
    return {
      w: g.graph().width ?? 0,
      h: g.graph().height ?? 0,
      move(dx, dy) {
        for (const p of mine) {
          p.x += dx
          p.y += dy
        }
        for (const m of moves) m()
      },
    }
  }

  const all = level('')
  all.move(0, 0)
  return { pos, boxes: placed, paths: edges.map((e, i) => ({ e, d: smooth(points[i]), mid: points[i][Math.floor(points[i].length / 2)] })), bands, w: all.w, h: all.h }
}

/** A curve through dagre's points (quadratic segments via midpoints). */
function smooth(pts: Point[]): string {
  if (pts.length < 2) return ''
  let d = `M${pts[0].x},${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2
    const my = (pts[i].y + pts[i + 1].y) / 2
    d += ` Q${pts[i].x},${pts[i].y} ${mx},${my}`
  }
  const last = pts[pts.length - 1]
  return d + ` L${last.x},${last.y}`
}
