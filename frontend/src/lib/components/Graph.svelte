<script lang="ts" module>
  import type { Component } from 'svelte'
  import Check from '@lucide/svelte/icons/check'
  import Minus from '@lucide/svelte/icons/minus'
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw'
  import Triangle from '@lucide/svelte/icons/triangle'
  import X from '@lucide/svelte/icons/x'
  import { hueVar, type Hue } from '../tools'

  export interface GraphNode {
    id: string
    label: string
    sub?: string // a line under the label, e.g. the kind
    group?: string // colour group: its hue, see groupHue
    /** The icon on the node's tile, and a hue of its own over its group's. */
    icon?: Component
    hue?: Hue
    missing?: boolean // referenced but absent: drawn dashed
    status?: 'failed' | 'changed' | 'ok' | 'rescued' | 'never' // from a loaded run
    /** A band the node sits in, with the others of the same lane: a
     *  pipeline's stage. Lanes are drawn in the order first seen. */
    lane?: string
  }
  export interface GraphEdge {
    from: string
    to: string
    label?: string
    dashed?: boolean // decided at run time
  }
  export type GraphStatus = NonNullable<GraphNode['status']>

  // Each colour group's hue; a group without one is grey.
  const groupHue: Record<string, Hue> = {
    workload: 'indigo',
    network: 'cyan',
    config: 'lime',
    storage: 'peach',
    rbac: 'pink',
    scaling: 'violet',
    play: 'violet',
    role: 'cyan',
    tasks: 'teal',
    handler: 'orchid',
  }
  /** The --tool of a node, a legend entry, or the details of the
   *  selected node in a lens: its own hue, else its group's. */
  export function graphTool(group: string | undefined, hue?: Hue): string {
    const h = hue ?? groupHue[group ?? '']
    return h ? hueVar(h) : 'var(--fg-2)'
  }
  /** A run's status takes the place of the hue (kept with tool colours
   *  off) and of the icon. */
  export const statusTool: Record<GraphStatus, string> = { failed: 'var(--err)', changed: 'var(--warn)', ok: 'var(--ok)', rescued: 'var(--accent)', never: 'var(--fg-2)' }
  export const statusIcon: Record<GraphStatus, Component> = { failed: X, changed: Triangle, ok: Check, rescued: RotateCcw, never: Minus }

  // Several graphs are mounted at once (tabs stay mounted), and an id
  // in a hidden one would win: each graph numbers its own arrowheads.
  let graphs = 0
</script>

<script lang="ts">
  import { Graph as DagreGraph, layout } from '@dagrejs/dagre'
  import Circle from '@lucide/svelte/icons/circle'
  import Maximize from '@lucide/svelte/icons/maximize'
  import Plus from '@lucide/svelte/icons/plus'
  import IconButton from './IconButton.svelte'
  import Tile from './Tile.svelte'

  // A directed graph laid out left to right with dagre: edges in SVG,
  // nodes as buttons over them, panned and zoomed together.
  // Shared by the Kubernetes, Argo, CI, Compose and Ansible lenses.
  //  - Drag to pan, wheel to zoom; hovering a node lights its edges, and
  //    the selected node's edges stay lit.
  //  - Keyboard (3.10.2): Tab reaches the graph and then each node;
  //    arrows move between nodes (or pan, with the graph itself
  //    focused), + and − zoom, 0 fits, Enter or Space selects.
  //  - A minimap appears when the graph is bigger than its box.
  //  - The view survives a change of the same graph (a what-if value);
  //    a different graph is fitted afresh.
  //  - Spectrum (3.12.0): a node is its icon on a tile in its hue, its
  //    name and a line under it; a run's status takes the place of the
  //    hue and the icon, so a run reads without its colours.
  interface Props {
    nodes: GraphNode[]
    edges: GraphEdge[]
    label: string
    /** The lens's colour groups; an entry's icon is the one on its nodes' tiles. */
    legend?: { group: string; label: string; icon?: Component }[]
    /** The node whose details are showing, drawn with a firm outline. */
    selected?: string | null
    /** What a solid edge, a dashed edge and a dashed node mean here, for the legend. */
    solidEdge?: string
    dashedEdge?: string
    missingNode?: string
    onselect?: (id: string) => void
  }

  let { nodes, edges, label, legend = [], selected = null, solidEdge, dashedEdge = 'decided at run time', missingNode = 'not found', onselect }: Props = $props()
  const arrow = `graph-arrow-${++graphs}`

  // Layout sizes, in graph units (1 = a pixel at 100%). The text is
  // measured roughly; what doesn't fit is cut, and the button's tooltip
  // has the whole of it.
  const NODE_H = 48
  const MAX_W = 300
  const CHAR = 7.2 // a 12px name's letter
  const SUB_CHAR = 6.2 // an 11px line's
  const CHROME = 58 // padding, the tile and the gap beside the text
  const LANE_NAME = 20 // a lane's name, above its band
  const width = (n: GraphNode) => Math.min(MAX_W, Math.max(140, Math.max(n.label.length * CHAR, (n.sub ?? '').length * SUB_CHAR) + CHROME))

  const lanes = $derived([...new Set(nodes.map((n) => n.lane).filter((l): l is string => !!l))])
  const laneId = (l: string) => '__lane__:' + l // not a node id any lens uses

  const laid = $derived.by(() => {
    const g = new DagreGraph({ multigraph: true, compound: lanes.length > 0 })
    g.setGraph({ rankdir: 'LR', nodesep: 18, ranksep: lanes.length ? 44 : 70, marginx: 20, marginy: lanes.length ? 30 : 20 })
    g.setDefaultEdgeLabel(() => ({}))
    for (const l of lanes) g.setNode(laneId(l), {})
    for (const n of nodes) {
      g.setNode(n.id, { width: width(n), height: NODE_H })
      if (n.lane) g.setParent(n.id, laneId(n.lane))
    }
    edges.forEach((e, i) => {
      if (g.hasNode(e.from) && g.hasNode(e.to)) g.setEdge(e.from, e.to, {}, String(i))
    })
    layout(g)
    const pos = new Map<string, { x: number; y: number; w: number }>()
    for (const n of nodes) {
      const p = g.node(n.id)
      if (p) pos.set(n.id, { x: p.x, y: p.y, w: width(n) })
    }
    const paths = edges.map((e, i) => {
      const pts = g.hasNode(e.from) && g.hasNode(e.to) ? (g.edge({ v: e.from, w: e.to, name: String(i) })?.points ?? []) : []
      return { e, d: smooth(pts), mid: pts[Math.floor(pts.length / 2)] }
    })
    const bands = lanes
      .map((l) => ({ name: l, box: g.node(laneId(l)) }))
      .filter((b) => b.box && Number.isFinite(b.box.x))
      .map((b) => ({ name: b.name, x: b.box.x - b.box.width / 2, y: b.box.y - b.box.height / 2, w: b.box.width, h: b.box.height }))
    const gw = g.graph().width ?? 0
    const gh = g.graph().height ?? 0
    return { pos, paths, bands, w: gw, h: gh }
  })

  // A curve through dagre's points (quadratic segments via midpoints).
  function smooth(pts: { x: number; y: number }[]): string {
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

  // --- pan and zoom ---
  let host = $state<HTMLDivElement>()
  let box = $state({ w: 0, h: 0 })
  let view = $state({ x: 0, y: 0, k: 1 })
  let drag: { x: number; y: number; vx: number; vy: number } | null = null

  // Fit the graph, but never below a zoom where labels stay readable:
  // a big graph then starts at its top, and the rest is a drag away.
  const READABLE = 0.8 // 12px names stay near 10px
  // Whether the user has panned or zoomed since the last fit: a resize
  // refits only a view nobody has arranged.
  let moved = false
  let legendEl = $state<HTMLDivElement>()
  /** The graph fitted into the box from (ax, ay) to its far corner. */
  function place(ax: number, ay: number, bw: number, bh: number) {
    const w = bw - ax
    const h = bh - ay
    const k = Math.min(1.2, Math.max(READABLE, Math.min(w / laid.w, h / laid.h) * 0.95))
    return { k, x: ax + (laid.w * k < w ? (w - laid.w * k) / 2 : 8), y: ay + (laid.h * k < h ? (h - laid.h * k) / 2 : 8) }
  }
  /** Whether, in view v, a node or a lane's name reaches into the top left corner up to (right, bottom). */
  function covers(v: { x: number; y: number; k: number }, right: number, bottom: number) {
    const into = (x: number, y: number) => x * v.k + v.x < right && y * v.k + v.y < bottom
    for (const p of laid.pos.values()) if (into(p.x - p.w / 2, p.y - NODE_H / 2)) return true
    return laid.bands.some((b) => into(b.x, b.y - LANE_NAME))
  }
  function fit() {
    if (!host || !laid.w) return
    const r = host.getBoundingClientRect()
    if (!r.width || !r.height) return // hidden: fitted when it shows
    moved = false
    const whole = place(0, 0, r.width, r.height)
    // The legend card sits over the top left corner: a graph it would
    // cover goes beside it or under it, whichever leaves it bigger, the
    // legend's inset apart.
    const l = legendEl
    const right = l ? l.offsetLeft * 2 + l.offsetWidth : 0
    const bottom = l ? l.offsetTop * 2 + l.offsetHeight : 0
    if (!l || !covers(whole, right, bottom)) {
      view = whole
      return
    }
    const beside = place(right, 0, r.width, r.height)
    const under = place(0, bottom, r.width, r.height)
    view = beside.k >= under.k ? beside : under
  }
  // A new layout: fit it, unless it is the same graph changed a little
  // (a what-if value typed, a file saved) and the user has arranged the
  // view: then the view stays where it was (3.10.2).
  let before = new Set<string>()
  $effect(() => {
    void laid
    const now = new Set(nodes.map((n) => n.id))
    let kept = 0
    for (const idOf of now) if (before.has(idOf)) kept++
    const same = before.size > 0 && kept >= Math.max(before.size, now.size) / 2
    before = now
    if (!(same && moved)) queueMicrotask(fit)
  })
  // The box changes size (a pane dragged, the window, a hidden tab
  // shown): fit again, unless the user has moved the view.
  $effect(() => {
    if (!host) return
    let seen = false
    const ro = new ResizeObserver(() => {
      const r = host!.getBoundingClientRect()
      box = { w: r.width, h: r.height }
      const shown = r.width > 0 && r.height > 0
      if (shown && (!moved || !seen)) fit()
      seen = seen || shown
    })
    ro.observe(host)
    return () => ro.disconnect()
  })

  function zoom(by: number, cx?: number, cy?: number) {
    const r = host?.getBoundingClientRect()
    const x = cx ?? (r ? r.width / 2 : 0)
    const y = cy ?? (r ? r.height / 2 : 0)
    const k = Math.min(3, Math.max(0.15, view.k * by))
    moved = true
    view = { k, x: x - ((x - view.x) * k) / view.k, y: y - ((y - view.y) * k) / view.k }
  }
  function pan(dx: number, dy: number) {
    moved = true
    view = { ...view, x: view.x + dx, y: view.y + dy }
  }
  function onwheel(e: WheelEvent) {
    e.preventDefault()
    const r = host!.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top)
  }
  function onpointerdown(e: PointerEvent) {
    if ((e.target as Element).closest('.node, .corner, .legend')) return
    drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y }
    ;(e.currentTarget as Element).setPointerCapture(e.pointerId)
  }
  function onpointermove(e: PointerEvent) {
    if (!drag) return
    moved = true
    view = { ...view, x: drag.vx + e.clientX - drag.x, y: drag.vy + e.clientY - drag.y }
  }

  // --- keyboard ---
  /** The node nearest to `from` in a direction, by the layout. */
  function towards(from: string, dx: number, dy: number): string | null {
    const a = laid.pos.get(from)
    if (!a) return null
    let best: string | null = null
    let score = Infinity
    for (const [idOf, p] of laid.pos) {
      if (idOf === from) continue
      const along = (p.x - a.x) * dx + (p.y - a.y) * dy
      if (along <= 1) continue
      const across = Math.abs((p.x - a.x) * dy) + Math.abs((p.y - a.y) * dx)
      const s = along + across * 2.5
      if (s < score) [best, score] = [idOf, s]
    }
    return best
  }
  /** Bring a node into view, moving the view no more than needed. */
  function reveal(idOf: string) {
    const p = laid.pos.get(idOf)
    if (!p || !box.w) return
    const m = 24
    const left = (p.x - p.w / 2) * view.k + view.x
    const right = (p.x + p.w / 2) * view.k + view.x
    const top = (p.y - NODE_H / 2) * view.k + view.y
    const bottom = (p.y + NODE_H / 2) * view.k + view.y
    let dx = 0
    let dy = 0
    if (left < m) dx = m - left
    else if (right > box.w - m) dx = box.w - m - right
    if (top < m) dy = m - top
    else if (bottom > box.h - m) dy = box.h - m - bottom
    if (dx || dy) pan(dx, dy)
  }
  const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
  // Enter and Space on a node are the button's own: they select it.
  function onkeydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const node = (e.target as Element).closest<HTMLElement>('.node')
    const dir = arrows[e.key]
    if (dir && node) {
      const next = towards(node.dataset.id!, dir[0], dir[1])
      if (next) {
        const el = host?.querySelector<HTMLElement>(`.node[data-id="${CSS.escape(next)}"]`)
        el?.focus({ preventScroll: true })
        reveal(next)
      }
    } else if (dir) pan(-dir[0] * 60, -dir[1] * 60)
    else if (e.key === '+' || e.key === '=') zoom(1.25)
    else if (e.key === '-' || e.key === '_') zoom(0.8)
    else if (e.key === '0') fit()
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  // --- lit edges: the hovered node's, and the selected node's ---
  let hover = $state<string | null>(null)
  const near = $derived.by(() => {
    if (!hover) return null
    const s = new Set([hover])
    for (const e of edges) {
      if (e.from === hover) s.add(e.to)
      if (e.to === hover) s.add(e.from)
    }
    return s
  })
  const touches = (e: GraphEdge, idOf: string | null) => idOf !== null && (e.from === idOf || e.to === idOf)

  // --- minimap: the whole graph, with the part in view marked ---
  const MINI_W = 148
  const mini = $derived.by(() => {
    if (!laid.w || !box.w) return null
    const overflows = laid.w * view.k > box.w + 1 || laid.h * view.k > box.h + 1
    if (!overflows) return null
    const s = Math.min(MINI_W / laid.w, 90 / laid.h)
    return {
      s,
      w: laid.w * s,
      h: laid.h * s,
      // The box's part of the graph, in graph coordinates.
      vx: -view.x / view.k,
      vy: -view.y / view.k,
      vw: box.w / view.k,
      vh: box.h / view.k,
    }
  })
  function miniTo(e: PointerEvent) {
    if (!mini || !(e.buttons & 1)) return
    const r = (e.currentTarget as Element).getBoundingClientRect()
    const gx = (e.clientX - r.left) / mini.s
    const gy = (e.clientY - r.top) / mini.s
    moved = true
    view = { ...view, x: box.w / 2 - gx * view.k, y: box.h / 2 - gy * view.k }
  }

  // --- what the drawing uses, for the legend ---
  type Status = GraphStatus
  const statusWords: Record<Status, string> = { failed: 'failed', changed: 'changed', ok: 'ok', rescued: 'rescued', never: 'never ran' }
  const statuses = $derived([...new Set(nodes.map((n) => n.status).filter((s): s is Status => !!s))])
  const anyDashed = $derived(edges.some((e) => e.dashed))
  const anyMissing = $derived(nodes.some((n) => n.missing))
  const showSolid = $derived(!!solidEdge && edges.some((e) => !e.dashed))
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="graph"
  bind:this={host}
  role="group"
  aria-label="{label}. Arrow keys move between nodes, plus and minus zoom, 0 fits."
  tabindex="0"
  {onwheel}
  {onpointerdown}
  {onpointermove}
  {onkeydown}
  onpointerup={() => (drag = null)}
  onpointercancel={() => (drag = null)}
>
  <div class="layer" style:transform="translate({view.x}px, {view.y}px) scale({view.k})">
    {#each laid.bands as b (b.name)}
      <div class="lane" style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{b.h}px">
        <span class="lane-name" title={b.name}>{b.name}</span>
      </div>
    {/each}
    <svg class="edges" width={laid.w} height={laid.h} aria-hidden="true">
      <defs>
        <marker id={arrow} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" class="arrowhead" />
        </marker>
        <marker id="{arrow}-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" class="arrowhead hot" />
        </marker>
      </defs>
      {#each laid.paths as p, i (i)}
        {@const lit = touches(p.e, hover)}
        {@const hot = lit || touches(p.e, selected)}
        <path d={p.d} class="edge" class:hot class:dashed={p.e.dashed} class:dim={hover && !lit} marker-end="url(#{arrow}{hot ? '-hot' : ''})" />
        {#if lit && p.e.label && p.mid}
          <text x={p.mid.x} y={p.mid.y - 5} class="edge-label">{p.e.label}</text>
        {/if}
      {/each}
    </svg>
    {#each nodes as n (n.id)}
      {@const p = laid.pos.get(n.id)}
      {#if p}
        <button
          type="button"
          class="node hued {n.status ? 'status s-' + n.status : ''}"
          class:missing={n.missing}
          class:selected={n.id === selected}
          class:dim={near && !near.has(n.id)}
          style:--tool={n.status ? undefined : graphTool(n.group, n.hue)}
          style:left="{p.x - p.w / 2}px"
          style:top="{p.y - NODE_H / 2}px"
          style:width="{p.w}px"
          style:height="{NODE_H}px"
          data-id={n.id}
          aria-pressed={selected === null ? undefined : n.id === selected}
          aria-label="{n.label}{n.sub ? ', ' + n.sub : ''}{n.status ? ', ' + statusWords[n.status] : ''}{n.missing ? ', ' + missingNode : ''}"
          title="{n.label}{n.sub ? '\n' + n.sub : ''}{n.status ? '\n' + statusWords[n.status] : ''}"
          onpointerenter={() => (hover = n.id)}
          onpointerleave={() => (hover = null)}
          onfocus={() => (hover = n.id)}
          onblur={() => (hover = null)}
          onclick={() => onselect?.(n.id)}
        >
          <Tile icon={n.status ? statusIcon[n.status] : (n.icon ?? Circle)} size="sm" solid={!!n.status} />
          <span class="text">
            <span class="name">{n.label}</span>
            {#if n.sub}<span class="sub">{n.sub}</span>{/if}
          </span>
        </button>
      {/if}
    {/each}
  </div>

  {#if legend.length || statuses.length || showSolid || anyDashed || anyMissing}
    <div class="legend" bind:this={legendEl}>
      <span class="cap">Legend</span>
      {#each legend as l (l.group)}
        {@const st = l.group.startsWith('s-') ? (l.group.slice(2) as Status) : null}
        {@const Icon = st ? statusIcon[st] : l.icon}
        <span class="hued {st ? 'status ' + l.group : ''}" style:--tool={st ? undefined : graphTool(l.group)}>
          {#if Icon}<i class="glyph"><Icon size={12} /></i>{:else}<i class="swatch"></i>{/if}{l.label}
        </span>
      {/each}
      {#each statuses.filter((s) => !legend.some((l) => l.group === 's-' + s)) as s (s)}
        {@const Icon = statusIcon[s]}
        <span class="hued status s-{s}"><i class="glyph"><Icon size={12} /></i>{statusWords[s]}</span>
      {/each}
      {#if showSolid}<span><i class="line"></i>{solidEdge}</span>{/if}
      {#if anyDashed}<span><i class="line dashed"></i>{dashedEdge}</span>{/if}
      {#if anyMissing}<span><i class="box"></i>{missingNode}</span>{/if}
    </div>
  {/if}

  <div class="corner">
    {#if mini}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="minimap" style:width="{mini.w}px" style:height="{mini.h}px" onpointerdown={miniTo} onpointermove={miniTo} aria-hidden="true">
        <svg width={mini.w} height={mini.h} viewBox="0 0 {laid.w} {laid.h}">
          {#each nodes as n (n.id)}
            {@const p = laid.pos.get(n.id)}
            {#if p}
              <rect
                class="mnode hued {n.status ? 'status s-' + n.status : ''}"
                class:missing={n.missing}
                class:on={n.id === selected}
                style:--tool={n.status ? undefined : graphTool(n.group, n.hue)}
                x={p.x - p.w / 2}
                y={p.y - NODE_H / 2}
                width={p.w}
                height={NODE_H}
                rx={3 / mini.s}
              />
            {/if}
          {/each}
          <rect class="mview" x={mini.vx} y={mini.vy} width={mini.vw} height={mini.vh} rx={4 / mini.s} />
        </svg>
      </div>
    {/if}
    <div class="controls">
      <IconButton icon={Plus} label="Zoom in" shortcut="+" size="sm" side="left" onclick={() => zoom(1.25)} />
      <IconButton icon={Minus} label="Zoom out" shortcut="-" size="sm" side="left" onclick={() => zoom(0.8)} />
      <IconButton icon={Maximize} label="Fit to view" shortcut="0" size="sm" side="left" onclick={fit} />
    </div>
  </div>
</div>

<style>
  .graph {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    user-select: none;
    /* A faint grid behind the graph, as behind a Mermaid diagram. */
    background-color: var(--bg-1);
    background-image:
      linear-gradient(color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px),
      linear-gradient(90deg, color-mix(in srgb, var(--border) 70%, transparent) 1px, transparent 1px);
    background-size: var(--s-6) var(--s-6);
    background-position: -1px -1px;
  }
  .graph:active {
    cursor: grabbing;
  }
  .graph:focus-visible {
    outline: 2px solid var(--tool-accent, var(--accent));
    outline-offset: -2px;
    border-radius: 0;
  }
  .layer {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
  }

  /* A lane: a stage's band, washed with the view's colour, named above. */
  .lane {
    position: absolute;
    background: var(--tool-wash, var(--bg-2));
    border: 1px solid var(--tool-line, var(--border));
    border-radius: var(--r-lg);
  }
  .lane-name {
    position: absolute;
    left: var(--s-2);
    bottom: 100%;
    max-width: calc(100% - var(--s-4));
    margin-bottom: var(--s-1);
    overflow: hidden;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-1);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* Edges: quiet lines; the lit ones (the hovered node's, the selected
     node's) in the view's colour, a run-time link dashed. */
  .edges {
    position: absolute;
    left: 0;
    top: 0;
    overflow: visible;
    pointer-events: none;
  }
  .edge {
    fill: none;
    stroke: var(--border-strong);
    stroke-width: 1.5;
    transition: opacity 0.12s;
  }
  .edge.hot {
    stroke: var(--tool-accent, var(--accent));
    stroke-width: 2;
  }
  .edge.dashed {
    stroke-dasharray: 5 4;
  }
  .edge.dim {
    opacity: 0.2;
  }
  .arrowhead {
    fill: var(--fg-2);
  }
  .arrowhead.hot {
    fill: var(--tool-accent, var(--accent));
  }
  .edge-label {
    font-size: var(--fs-xs);
    fill: var(--fg-1);
    text-anchor: middle;
    paint-order: stroke;
    stroke: var(--bg-1);
    stroke-width: 3px;
  }

  /* A node: its icon on a tile in its hue, its name and a line under it,
     on a card edged in its hue. */
  .node {
    position: absolute;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: 0 var(--s-3) 0 var(--s-2);
    font: inherit;
    text-align: left;
    color: var(--fg-0);
    background: var(--bg-2);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-md);
    box-shadow: var(--shadow-raise);
    cursor: pointer;
    transition:
      opacity 0.12s,
      border-color 0.12s;
  }
  .node:hover {
    border-color: var(--tool-accent);
  }
  /* The node whose details are showing: its hue's border and a soft ring. */
  .node.selected {
    border-color: var(--tool-accent);
    box-shadow:
      0 0 0 var(--s-1) var(--tool-accent-soft),
      var(--shadow-raise);
  }
  .node.missing {
    background: transparent;
    border-style: dashed;
    box-shadow: none;
  }
  .node.s-never {
    opacity: 0.55;
    border-style: dotted;
  }
  .node.dim {
    opacity: 0.3;
  }
  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }
  .name,
  .sub {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .name {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .sub {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .missing .name {
    color: var(--fg-1);
  }

  /* A run's colours: what a loaded log did on each node. A status keeps
     its colour with tool colours off. */
  .status {
    --tint-tool: 100%;
  }
  .s-failed {
    --tool: var(--err);
  }
  .s-changed {
    --tool: var(--warn);
  }
  .s-ok {
    --tool: var(--ok);
  }
  .s-rescued {
    --tool: var(--accent);
  }
  .s-never {
    --tool: var(--fg-2);
  }

  .legend,
  .controls,
  .minimap {
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    cursor: auto;
  }
  .legend {
    position: absolute;
    left: var(--s-4);
    top: var(--s-4);
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    max-height: calc(100% - 2 * var(--s-4));
    overflow: auto;
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .legend .cap {
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .legend i {
    flex: none;
    width: var(--s-6);
  }
  .legend .glyph {
    display: flex;
    color: var(--tool-accent);
  }
  .legend .swatch {
    width: var(--s-3);
    height: var(--s-3);
    margin: 0 var(--s-3) 0 0;
    border-radius: var(--r-sm);
    background: var(--tool-accent);
  }
  .legend .line {
    border-top: 2px solid var(--fg-2);
  }
  .legend .line.dashed {
    border-top-style: dashed;
  }
  .legend .box {
    height: var(--s-3);
    border: 1px dashed var(--fg-2);
    border-radius: var(--r-sm);
  }

  /* The zoom buttons, and the minimap beside them when the graph is
     bigger than its box. */
  .corner {
    position: absolute;
    right: var(--s-4);
    bottom: var(--s-4);
    display: flex;
    align-items: flex-end;
    gap: var(--s-2);
  }
  .controls {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--s-1);
  }
  .minimap {
    overflow: hidden;
    cursor: pointer;
  }
  .minimap svg {
    display: block;
  }
  .mnode {
    fill: var(--tool-accent);
    opacity: 0.75;
  }
  .mnode.on {
    opacity: 1;
  }
  .mnode.missing {
    fill: none;
    stroke: var(--tool-accent);
    stroke-dasharray: 3 2;
    vector-effect: non-scaling-stroke;
  }
  .mview {
    fill: none;
    stroke: var(--tool-accent, var(--accent));
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
  }
</style>
