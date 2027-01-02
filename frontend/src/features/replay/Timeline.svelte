<script lang="ts">
  import { tick, untrack } from 'svelte'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import Minus from '@lucide/svelte/icons/minus'
  import Plus from '@lucide/svelte/icons/plus'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import List from '@lucide/svelte/icons/list'
  import { maxZoom, type Player } from './player.svelte'
  import type { ReplayRun, ReplayStep } from './run'
  import type { Now, Timeline } from './state'
  import { stateLook } from './states'
  import { barsOf, clock, label, nearest, rowsOf, type Row, stateText, ticksOf } from './view'

  // Every step on one axis, which is the scrubber too: names stay at the
  // left, the axis at the top, and time scrolls when zoomed in.
  interface Props {
    run: ReplayRun
    player: Player
    tl: Timeline
    states: Map<string, Now>
    shown?: string // the step in the panel
    critical?: Set<string> // the others go quiet
    only?: boolean // just that step's row (the log is enlarged)
    onseek: (t: number) => void
  }

  let { run, player, tl, states, shown, critical, only = false, onseek }: Props = $props()

  let box = $state<HTMLDivElement>()
  let laneWidth = $state(0)

  const all = $derived(rowsOf(run, player.foldOf))
  const by = $derived(new Map(run.steps.map((s) => [s.id, s])))
  // A step in a folded group has no row: its group's stands for it.
  const inView = $derived(new Set(all.map((r) => r.step.id)))
  const rowFor = (id: string | null | undefined) => nearest(by, (x) => inView.has(x), id)
  const shownRow = $derived(only ? shown : rowFor(shown))
  const pickedRow = $derived(rowFor(player.picked))
  const hoveredRow = $derived(rowFor(player.hovered))
  const isOpen = (s: ReplayStep) => player.foldOf(s) !== 'shut'
  const rows = $derived<Row[]>(only ? run.steps.filter((s) => s.id === shown).map((step) => ({ step, depth: 0 })) : all)

  // Only the rows in view are drawn: a loop can have hundreds of items,
  // and each row is worked out again in every frame while playing.
  const rowHeight = 26
  const headHeight = 34
  const spare = 6 // rows drawn past each edge
  let top = $state(0)
  let height = $state(0)
  const first = $derived(Math.max(0, Math.min(rows.length, Math.floor((top - headHeight) / rowHeight) - spare)))
  const last = $derived(Math.min(rows.length, Math.ceil((top + height) / rowHeight) + spare))
  const drawn = $derived(rows.slice(first, last))

  const ticks = $derived(ticksOf(run.end, laneWidth))
  const pc = (s: number) => (run.end ? (s / run.end) * 100 : 0)
  const failures = $derived.by(() => {
    const out = new Map<string, number[]>()
    const up = new Map(run.steps.map((s) => [s.id, s.parent]))
    for (const f of tl.failures) for (let p = up.get(f.step); p; p = up.get(p)) out.set(p, [...(out.get(p) ?? []), f.time])
    return out
  })

  // The step in the panel is kept in view, by scrolling this box only.
  $effect(() => {
    const i = all.findIndex((r) => r.step.id === shownRow)
    if (!box || i < 0 || only) return
    const y = headHeight + i * rowHeight
    const end = y + 2 * rowHeight // a row more, so what is next shows too
    if (y - headHeight < box.scrollTop) box.scrollTop = y - headHeight
    else if (end > box.scrollTop + box.clientHeight) box.scrollTop = end - box.clientHeight
    top = box.scrollTop // the rows there are drawn now, not a frame later
  })

  // Zoomed in, the playhead stays in view: in the middle while playing
  // and after zooming, else only when it has left.
  let zoomed = 1
  $effect(() => {
    const at = run.end ? player.t / run.end : 0
    const z = player.zoom
    const w = laneWidth
    if (!box || z === 1 || !w) {
      zoomed = z
      return
    }
    const b = box
    untrack(() => {
      const x = at * w
      const view = b.clientWidth - names - edge
      const out = x < b.scrollLeft || x > b.scrollLeft + view
      if (player.playing || z !== zoomed || (out && !dragging)) b.scrollLeft = x - view / 2
      zoomed = z
    })
  })

  const names = 196
  const edge = 16
  let dragging = false
  function seek(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    onseek(((e.clientX - r.left) / r.width) * run.end)
  }
  // One Tab stop for all the rows, and the arrow keys from there, as in a
  // tree: a run can have hundreds. It is the row last moved to, else the
  // step in the panel's, of those that are drawn.
  const keyOf = (r: Row) => (r.others ? r.step.id + '\n' : r.step.id)
  let at = $state<string | null>(null)
  const stop = $derived.by(() => {
    const keys = drawn.map(keyOf)
    return [at, shownRow].find((k) => k && keys.includes(k)) ?? keys[0]
  })
  async function goTo(i: number) {
    const r = rows[i]
    if (!r || !box) return
    at = keyOf(r)
    const y = headHeight + i * rowHeight
    if (y - headHeight < box.scrollTop) box.scrollTop = y - headHeight
    else if (y + rowHeight > box.scrollTop + box.clientHeight) box.scrollTop = y + rowHeight - box.clientHeight
    top = box.scrollTop
    await tick()
    box.querySelector<HTMLElement>('.pick[tabindex="0"]')?.focus({ preventScroll: true })
  }
  function onrowkey(e: KeyboardEvent) {
    if (only || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    if (!(e.target as HTMLElement).closest('.pick')) return
    const i = rows.findIndex((r) => keyOf(r) === stop)
    const { step: s, others, depth } = rows[i]
    const group = !others && s.kids.length > 0
    if (e.key === 'ArrowDown') goTo(i + 1)
    else if (e.key === 'ArrowUp') goTo(i - 1)
    else if (e.key === 'Home') goTo(0)
    else if (e.key === 'End') goTo(rows.length - 1)
    else if (e.key === 'ArrowRight') {
      if (group && !isOpen(s)) player.fold(s)
      else if (group) goTo(i + 1)
    } else if (e.key === 'ArrowLeft') {
      if (group && isOpen(s)) player.fold(s)
      else if (depth) goTo(rows.findLastIndex((r, j) => j < i && r.depth < depth))
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  const zoom = (z: number) => (player.zoom = Math.max(1, Math.min(maxZoom, z)))

  function onscrubkey(e: KeyboardEvent) {
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -30, PageUp: 30 }[e.key]
    if (d === undefined) return
    e.preventDefault()
    onseek(player.t + d)
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="tl" class:only bind:this={box} bind:clientHeight={height} onscroll={() => (top = box!.scrollTop)} role="group" aria-label="Timeline. Up and down arrows move between steps, left and right fold and open a group." onkeydown={onrowkey} onfocusout={(e) => box?.contains(e.relatedTarget as Node | null) || (at = null)} style:--names="{names}px" style:--edge="{edge}px">
  <div class="in" class:live={run.live} style:width="calc(var(--names) + var(--edge) + (100% - var(--names) - var(--edge)) * {player.zoom})">
    <div class="axis">
      <div class="name tools">
        <IconButton size="sm" icon={Minus} label="Zoom out" shortcut="-" disabled={player.zoom <= 1} onclick={() => zoom(player.zoom / 2)} />
        <IconButton size="sm" icon={Plus} label="Zoom in" shortcut="+" disabled={player.zoom >= maxZoom} onclick={() => zoom(player.zoom * 2)} />
        <Button size="sm" variant="ghost" title="Fit the whole run (0)" disabled={player.zoom <= 1} onclick={() => zoom(1)}>Fit</Button>
        {#if player.zoom > 1}<span class="muted">{player.zoom}×</span>{/if}
      </div>
      <div class="lane" bind:clientWidth={laneWidth}>
        {#each ticks as k (k)}<span class="tick" class:first={k === 0} style:left="{pc(k)}%">{clock(k)}</span>{/each}
        <div class="track">
          <i style:width="{pc(player.t)}%"></i>
          {#each tl.failures as f, j (j)}<b style:left="{pc(f.time)}%"></b>{/each}
        </div>
        <input
          class="scrub"
          type="range"
          min="0"
          max={run.end}
          step="any"
          value={player.t}
          aria-label="Time in the {run.estimated ? 'log' : 'run'}"
          aria-valuetext={player.playing ? 'Playing' : `${clock(player.t)} of ${clock(run.end)}`}
          oninput={(e) => onseek(e.currentTarget.valueAsNumber)}
          onkeydown={onscrubkey}
        />
      </div>
    </div>

    <div style:height="{first * rowHeight}px"></div>
    {#each drawn as { step: s, depth, others } (others ? s.id + '\n' : s.id)}
      {#if others}
        <div class="row">
          <div class="name" style:padding-left="{6 + depth * 16}px">
            <span class="fold"></span>
            <button type="button" class="pick" tabindex={stop === s.id + '\n' ? 0 : -1} onfocus={() => (at = s.id + '\n')} title="Show all {s.kids.length} of {s.name}" onclick={() => player.showAll(s)}><List size={13} /><span>{others} others, show all</span></button>
          </div>
        </div>
      {:else}
      {@const now = states.get(s.id)!}
      {@const look = stateLook[now.state]}
      {@const text = stateText(s, now)}
      <div class="row" class:sel={pickedRow === s.id} class:shown={shownRow === s.id} class:hov={hoveredRow === s.id} class:off={critical && !critical.has(s.id)} data-step={s.id} style:--st={look.colour} role="presentation" onpointerenter={() => (player.hovered = s.id)} onpointerleave={() => (player.hovered = null)}>
        <div class="name" style:padding-left="{6 + depth * 16}px">
          {#if s.kids.length && !only}
            {@const open = isOpen(s)}
            <button type="button" class="fold" tabindex="-1" aria-expanded={open} aria-label="{open ? 'Fold' : 'Open'} {s.name}" onclick={() => player.fold(s)}>
              {#if open}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
            </button>
          {:else}<span class="fold"></span>{/if}
          <button
            type="button"
            class="pick"
            tabindex={stop === s.id ? 0 : -1}
            onfocus={() => (at = s.id)}
            aria-expanded={s.kids.length && !only ? isOpen(s) : undefined}
            aria-pressed={player.picked === s.id}
            aria-label="{label(s)}: {text}"
            title="{label(s)}: {text}"
            onclick={() => (player.picked = player.picked === s.id ? null : s.id)}
          >
            <look.icon size={13} /><span>{label(s)}</span>
          </button>
        </div>
        <!-- A pointer's way to move the playhead; the keyboard has the scrubber. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="lane"
          onpointerdown={(e) => {
            if (e.button) return
            dragging = true
            e.currentTarget.setPointerCapture(e.pointerId)
            seek(e)
          }}
          onpointermove={(e) => dragging && seek(e)}
          onpointerup={() => (dragging = false)}
          onpointercancel={() => (dragging = false)}
        >
          {#each barsOf(run, s, now, player.t) as b, j (j)}
            <span
              class="bar {b.kind}"
              class:open={b.open}
              class:thin={s.kids.length > 0 && !only && isOpen(s)}
              style:left="{pc(b.from)}%"
              style:width="{pc(b.to - b.from)}%"
              title={b.title}>{b.text ?? ''}</span>
          {/each}
          {#if s.kids.length}
            {#each failures.get(s.id) ?? [] as at, j (j)}{#if at <= player.t}<span class="fail-at" class:over={only || !isOpen(s)} style:left="{pc(at)}%" title={run.estimated ? `A pod logged errors, its last entry at ${clock(at)}` : `A step failed at ${clock(at)}`}></span>{/if}{/each}
          {/if}
        </div>
      </div>
      {/if}
    {/each}

    <div style:height="{(rows.length - last) * rowHeight}px"></div>

    <div class="head" aria-hidden="true"><i style:left="{pc(player.t)}%"></i></div>
    {#if run.live && !only}
      <div class="saved"><span><LoaderCircle size={13} />Last update at {clock(run.end)}, still running</span></div>
    {/if}
  </div>
</div>

<style>
  .tl {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    position: relative;
  }
  .tl.only {
    flex: none;
    overflow-y: hidden;
    border-bottom: 1px solid var(--border);
  }
  .in {
    position: relative;
    min-height: 100%;
  }
  .in.live {
    padding-bottom: 30px;
  }
  .axis,
  .row {
    display: flex;
  }
  .axis {
    position: sticky;
    top: 0;
    z-index: 4;
    height: 34px;
    background: var(--bg-2);
  }
  .row {
    height: 26px;
  }
  .name {
    position: sticky;
    left: 0;
    z-index: 3;
    flex: none;
    display: flex;
    align-items: center;
    width: var(--names);
    background: var(--bg-2);
  }
  .tools {
    gap: 2px;
    padding-left: var(--s-2);
    font-size: var(--fs-sm);
  }
  .muted {
    color: var(--fg-1);
  }
  .lane {
    position: relative;
    flex: 1;
    min-width: 0;
    margin-right: var(--edge);
  }
  .row .lane {
    touch-action: pan-y;
  }
  .row.shown,
  .row.shown .name,
  .row.hov,
  .row.hov .name {
    background: var(--bg-3);
  }
  /* Off the critical path all goes quiet but a failure. */
  .row.off .bar:not(.fail):not(.error) {
    opacity: 0.35;
  }
  .row.sel,
  .row.sel .name {
    background: color-mix(in srgb, var(--tool-accent) var(--soft), var(--bg-2));
  }
  .row.sel {
    box-shadow:
      inset 0 1px 0 var(--fg-0),
      inset 0 -1px 0 var(--fg-0);
  }
  .fold {
    flex: none;
    display: grid;
    place-items: center;
    width: 20px;
    height: 22px;
    padding: 0;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  button.fold:hover {
    color: var(--fg-0);
    background: var(--bg-4);
  }
  .pick {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    height: 24px;
    padding: 0 var(--s-1);
    font-size: var(--fs-sm);
    text-align: left;
    white-space: nowrap;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .pick :global(svg) {
    flex: none;
    color: var(--st);
  }
  .pick span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .shown .pick,
  .sel .pick {
    color: var(--fg-0);
    font-weight: var(--fw-semibold);
  }
  .tick {
    position: absolute;
    top: 2px;
    transform: translateX(-50%);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    line-height: 1.2;
    white-space: nowrap;
    color: var(--fg-2);
  }
  .tick.first {
    transform: none;
  }
  .track {
    position: absolute;
    top: 24px;
    left: 0;
    right: 0;
    height: 4px;
    background: var(--bg-4);
    border-radius: var(--r-full);
  }
  .track i {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--tool-accent);
    border-radius: var(--r-full);
  }
  .track b {
    position: absolute;
    top: -3px;
    width: 3px;
    height: 10px;
    margin-left: -1px;
    background: var(--err);
    border-radius: 1px;
  }
  /* A native range, so its keys and its words come with it. The thumb's
     middle is on the time: the box reaches half a thumb past each end. */
  .scrub {
    appearance: none;
    position: absolute;
    top: 18px;
    left: -8px;
    width: calc(100% + 16px);
    height: 16px;
    margin: 0;
    background: transparent;
    cursor: ew-resize;
  }
  .scrub::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    background: var(--fg-0);
    border: 3px solid var(--bg-2);
    border-radius: 50%;
  }
  .scrub::-moz-range-thumb {
    box-sizing: border-box;
    width: 16px;
    height: 16px;
    background: var(--fg-0);
    border: 3px solid var(--bg-2);
    border-radius: 50%;
  }
  .scrub:focus-visible {
    outline: none;
  }
  .scrub:focus-visible::-webkit-slider-thumb {
    border-color: var(--tool-accent);
  }
  .scrub:focus-visible::-moz-range-thumb {
    border-color: var(--tool-accent);
  }
  .bar {
    position: absolute;
    top: 5px;
    height: 16px;
    min-width: 3px;
    padding: 0 var(--s-1);
    overflow: hidden;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    line-height: 16px;
    color: var(--accent-fg);
    border-radius: var(--r-sm);
    box-sizing: border-box;
  }
  .bar.wait {
    padding: 0;
    background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--fg-2) 55%, transparent) 0 2px, transparent 2px 6px);
    border: 1px solid var(--fg-2);
  }
  .bar.run {
    background: var(--info);
  }
  .bar.ok {
    background: var(--ok);
  }
  .bar.fail,
  .bar.error {
    background: var(--err);
  }
  .bar.retry {
    background: var(--warn);
  }
  .bar.hold {
    background: var(--replay-hold);
  }
  .bar.est {
    line-height: 14px;
    color: var(--fg-0);
    background: color-mix(in srgb, var(--accent) 30%, var(--bg-2));
    border: 1px dashed var(--accent);
  }
  .bar.next {
    background: transparent;
    border: 1px dashed color-mix(in srgb, var(--fg-2) 60%, transparent);
  }
  /* A failed bar says so without its colour. */
  .bar.fail:not(.thin)::after,
  .bar.error:not(.thin)::after {
    content: '×';
    position: absolute;
    right: 4px;
    top: 0;
  }
  .bar.error:not(.thin)::after {
    content: '!';
  }
  .bar.open {
    border-right: 3px dotted var(--bg-2);
    border-radius: var(--r-sm) 0 0 var(--r-sm);
  }
  .bar.thin {
    top: 10px;
    height: 6px;
    font-size: 0;
  }
  .fail-at {
    position: absolute;
    top: 2px;
    width: 3px;
    height: 22px;
    margin-left: -1px;
    background: var(--err);
    border-radius: 1px;
    box-shadow: 0 0 0 1px var(--bg-2);
  }
  /* Above a folded group's bar, so its count stays readable. */
  .fail-at.over {
    top: 0;
    height: 7px;
  }
  .head,
  .saved {
    position: absolute;
    top: 28px;
    bottom: 0;
    left: var(--names);
    right: var(--edge);
    z-index: 2;
    pointer-events: none;
  }
  .head i {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--fg-0);
  }
  .saved {
    border-right: 2px dashed var(--info);
  }
  .saved span {
    position: absolute;
    right: var(--s-2);
    bottom: 5px;
    display: flex;
    align-items: center;
    gap: var(--s-1);
    padding: 0 var(--s-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
    background: var(--bg-2);
  }
  .saved :global(svg) {
    color: var(--info);
  }
</style>
