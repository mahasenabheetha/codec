<script lang="ts" module>
  import type { ReplayStep } from './run'

  /** Where a step's template is written, to open it there. */
  export type TemplateOf = (s: ReplayStep) => { text: string; open: () => void } | undefined
</script>

<script lang="ts">
  import { untrack, type Snippet } from 'svelte'
  import Activity from '@lucide/svelte/icons/activity'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Info from '@lucide/svelte/icons/info'
  import Keyboard from '@lucide/svelte/icons/keyboard'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import StepBack from '@lucide/svelte/icons/step-back'
  import StepForward from '@lucide/svelte/icons/step-forward'
  import Workflow from '@lucide/svelte/icons/workflow'
  import Zap from '@lucide/svelte/icons/zap'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Select from '../../lib/components/Select.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import { layout } from '../../lib/stores/layout.svelte'
  import { shortcut, type ShortcutOptions } from '../../lib/stores/shortcuts.svelte'
  import { criticalOf, outOf } from './graph'
  import { maxZoom, speed, speeds, type Player } from './player.svelte'
  import type { ReplayRun, ReplayTry } from './run'
  import { advance, nextEvent, nextFailure, previousEvent, statesAt, timeline } from './state'
  import { stateLook } from './states'
  import RunGraph from './RunGraph.svelte'
  import RunPicker, { type RunChoice } from './RunPicker.svelte'
  import StepPanel from './StepPanel.svelte'
  import Timeline from './Timeline.svelte'
  import { clock, followed, heard, type TryLog } from './view'

  // An Argo run played back: its steps as a graph, the controls, every
  // step on a timeline, and the step picked (or running) with its log,
  // all at the playhead. It knows nothing of where the run and its log come from.
  interface Props {
    run: ReplayRun
    player: Player
    active: boolean
    read: (t: ReplayTry) => Promise<TryLog>
    onshow: (tries: ReplayTry[]) => void
    /** In place of a step's log when the run's isn't loaded. */
    nolog: Snippet
    /** In place of the graph when the run is estimated from its log. */
    note: Snippet
    /** The runs loaded, this one among them. */
    choices: () => RunChoice[]
    onchoose: (key: number) => void
    onother: () => void
    /** Where the workflow is open beside it. */
    template?: TemplateOf
  }

  let { run, player, active, read, onshow, nolog, note, choices, onchoose, onother, template }: Props = $props()
  let choosing = $state(false)

  const tl = $derived(timeline(run))
  const states = $derived(statesAt(run, player.t))
  const step = $derived((player.picked !== null && run.steps.find((s) => s.id === player.picked)) || followed(run, states, player.t))
  const failure = $derived(nextFailure(tl, player.t, player.failure))
  const critical = $derived(criticalOf(run))
  const hasPath = $derived(critical.steps.size > 0)
  const onPath = $derived(player.critical && hasPath ? critical : null)
  const path = $derived(onPath && player.picked === null && !player.big ? onPath.list : undefined)
  // A log alone doesn't say what waited for what: a note says so where
  // the graph would be.
  const showGraph = $derived(player.graph && !player.big)
  const above = $derived(run.estimated ? 'note' : 'graph')
  const atEnd = $derived(player.t >= run.end)

  // Motion only while it plays. A run that plays to its end lets the last
  // step's finish; anything else stops them where they are.
  let ended = $state(false)
  const moves = $derived(active && (player.playing || ended))

  function seek(t: number) {
    player.playing = ended = false
    player.t = Math.max(0, Math.min(run.end, t))
  }
  // What a jump or a pause comes to, for a screen reader. Playing itself
  // is silent: it would never stop talking.
  let said = $state('')
  function jump(t: number) {
    seek(t)
    said = heard(run, states, player.t)
  }
  function toggle() {
    if (!player.playing && atEnd) player.t = 0
    player.playing = !player.playing
    ended = false
    said = player.playing ? '' : `Paused at ${clock(player.t)}`
  }
  function toFailure() {
    const f = failure
    if (!f) return
    seek(f.time)
    player.failure = f
    player.openTo(run, f.step)
    player.picked = f.step
    said = heard(run, states, player.t, f.step)
  }
  const zoom = (z: number) => (player.zoom = Math.max(1, Math.min(maxZoom, z)))
  const parentOf = (id: string) => run.steps.find((s) => s.id === id)?.parent ?? ''
  function back() {
    if (player.big) player.big = false
    else if (player.picked !== null) player.picked = parentOf(player.picked) || null
    else if (player.critical) player.critical = false
    else player.inside = outOf(run, player.inside)
  }

  function togglePath() {
    if (!hasPath) return
    player.critical = !player.critical
    player.picked = null
  }
  function toggleGraph() {
    player.graph = player.big || !player.graph
    player.big = false
  }

  // A frame at a time while playing. A long frame (the window was away)
  // counts as a tenth of a second, so nothing is missed.
  $effect(() => {
    if (!player.playing || !active) return
    let last = performance.now()
    let id = requestAnimationFrame(function frame(now) {
      const t = advance(tl, player.t, Math.min(0.1, Math.max(0, now - last) / 1000), speed.value, player.quiet)
      last = now
      player.t = t
      if (t >= run.end) {
        ended = true
        said = `The end, ${clock(run.end)}: ${result.text}`
        player.playing = false
      } else id = requestAnimationFrame(frame)
    })
    return () => cancelAnimationFrame(id)
  })
  // A log being followed grows: at its end, the playhead stays there.
  let end = untrack(() => run.end)
  let of = untrack(() => player)
  $effect(() => {
    const now = run.end
    const p = player
    untrack(() => {
      if (p === of && (p.t > now || (p.t === end && !p.playing))) p.t = now
      end = now
      of = p
    })
  })
  // The log taken away while it was enlarged.
  $effect(() => {
    if (!run.hasLog) player.big = false
  })
  // Leaving the tab pauses it.
  $effect(() => () => untrack(() => (player.playing = false)))

  // The scrubber is a field, but not one that is typed in.
  const typing = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement
    return !!el.closest?.('textarea, select, [contenteditable="true"], .cm-editor, input:not([type="range"])')
  }
  const onButton = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.('button, a, [role="button"]')
  $effect(() => {
    const opts: ShortcutOptions = { when: () => active, inInputs: true, skip: typing }
    const offs = [
      shortcut('Space', toggle, { ...opts, skip: (e) => typing(e) || onButton(e) }),
      shortcut('Shift+ArrowLeft', () => jump(previousEvent(tl, player.t)), opts),
      shortcut('Shift+ArrowRight', () => jump(nextEvent(tl, player.t)), opts),
      shortcut('N', toFailure, opts),
      shortcut('C', togglePath, opts),
      shortcut('F', () => player.follow(), opts),
      shortcut('G', toggleGraph, opts),
      shortcut('L', () => (player.big = run.hasLog && !player.big), opts),
      shortcut('R', () => (choosing = true), opts),
      shortcut('Q', () => (player.quiet = !player.quiet), opts),
      shortcut('+', () => zoom(player.zoom * 2), opts),
      shortcut('=', () => zoom(player.zoom * 2), opts), // the same key without Shift
      shortcut('-', () => zoom(player.zoom / 2), opts),
      shortcut('0', () => zoom(1), opts),
      shortcut('Escape', back, { ...opts, when: () => active && (player.big || player.picked !== null || player.critical || player.inside !== '') }),
    ]
    return () => offs.forEach((off) => off())
  })

  const result = $derived(
    run.estimated
      ? { state: 'logged' as const, text: 'Estimated', title: "Times come from each pod's first and last log entry. Add the run's status for exact ones." }
      : run.live
        ? { state: 'run' as const, text: 'Running', title: `Last update at ${clock(run.end)}, still running. Get its status again to see more.` }
        : run.phase === 'Succeeded'
          ? { state: 'ok' as const, text: 'Succeeded', title: run.message }
          : { state: run.phase === 'Error' ? ('error' as const) : ('fail' as const), text: run.phase || 'Failed', title: run.message },
  )
  const look = $derived(stateLook[result.state])
</script>

{#snippet lanes(only: boolean)}
  <Timeline {run} {player} {tl} {states} shown={path ? undefined : step?.id} critical={onPath?.steps} {only} onseek={seek} />
{/snippet}
{#snippet panel()}
  {#if step}<StepPanel {run} {player} {step} {path} {states} {read} {onshow} {nolog} {template} />{/if}
{/snippet}

{#snippet deck()}
  <div class="bar">
    <IconButton box icon={StepBack} label="Previous event" shortcut="Shift+ArrowLeft" disabled={player.t <= 0} onclick={() => jump(previousEvent(tl, player.t))} />
    <span class="play">
      <Button variant="primary" icon={player.playing ? Pause : Play} title="{player.playing ? 'Pause' : 'Play'} (Space)" onclick={toggle}>{player.playing ? 'Pause' : atEnd ? 'Replay' : 'Play'}</Button>
    </span>
    <IconButton box icon={StepForward} label="Next event" shortcut="Shift+ArrowRight" disabled={atEnd} onclick={() => jump(nextEvent(tl, player.t))} />
    <span class="clock">{clock(player.t)}</span>
    <span class="muted">of {clock(run.end)}</span>
    <span class="rule" aria-hidden="true"></span>
    <RunPicker name={run.name} {choices} onpick={onchoose} {onother} bind:open={choosing} />
    <span class="state" style:--st={look.colour} title={result.title}>{#if run.estimated}<Info size={12} />{:else}<look.icon size={12} />{/if}{result.text}</span>
    <span class="spacer"></span>
    <span class="muted wide">Speed</span>
    <Select label="Speed" items={speeds.map((v) => ({ value: String(v), label: `${v}×` }))} value={String(speed.value)} onchange={(v) => (speed.value = Number(v))} />
    <IconButton
      box
      icon={Zap}
      active={player.quiet}
      aria-pressed={player.quiet}
      label="Skip quiet time: hurry past long stretches where nothing starts or ends"
      shortcut="Q"
      onclick={() => (player.quiet = !player.quiet)}
    />
    <span class="named">
      <Button icon={CircleX} aria-label={run.estimated ? 'Next error' : 'Next failure'} title={run.estimated ? (failure ? 'Go to the last entry of the next pod that logged errors (N)' : 'No errors in the log') : failure ? 'Go to the next failure, failed tries too (N)' : 'Nothing failed'} disabled={!failure} onclick={toFailure}>{run.estimated ? 'Next error' : 'Next failure'}</Button>
    </span>
    <span class="named toggle" class:on={!!onPath}>
      <Button icon={Activity} aria-label="Critical path" aria-pressed={!!onPath} title={hasPath ? 'Critical path: the steps that set how long the run took (C)' : run.estimated ? "The critical path needs the run's status" : 'The critical path is not known for this run'} disabled={!hasPath} onclick={togglePath}>Critical path</Button>
    </span>
    <IconButton box icon={run.estimated ? Info : Workflow} active={showGraph} aria-pressed={showGraph} label="{showGraph ? 'Hide' : 'Show'} the {above}" shortcut="G" onclick={toggleGraph} />
    <IconButton box icon={Keyboard} label="Keyboard shortcuts" shortcut="?" onclick={() => (layout.shortcutsOpen = true)} />
  </div>
  <div class="body">
    {#if player.big}
      {@render lanes(true)}
      {@render panel()}
    {:else}
      <SplitPane id="replay" initial={0.66} initialStacked={0.5} min={280} stackBelow={820} flush>
        {#snippet first()}{@render lanes(false)}{/snippet}
        {#snippet second()}{@render panel()}{/snippet}
      </SplitPane>
    {/if}
  </div>
{/snippet}

<section class="replay" aria-label="Replay of {run.name}">
  <p class="sr-only" aria-live="polite">{said}</p>
  <div class="fill">
  <SplitPane id="replay-graph" initial={0.36} min={150} direction="column" flush alone={!showGraph}>
    {#snippet first()}{#if run.estimated}{@render note()}{:else}<RunGraph {run} {player} {states} {moves} shown={path ? undefined : step?.id} critical={onPath} />{/if}{/snippet}
    {#snippet second()}{@render deck()}{/snippet}
  </SplitPane>
  </div>
</section>

<style>
  .replay {
    --replay-hold: var(--hue-violet);
    container: replay / inline-size;
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden auto;
  }
  .fill {
    flex: 1;
    min-height: 0;
  }
  /* A suspended step keeps its icon and word with tool colours off. */
  :global([data-colour='plain']) .replay {
    --replay-hold: var(--fg-1);
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  /* As wide as its longest word, so nothing beside it moves. */
  .play > :global(.btn) {
    min-width: 92px;
  }
  .toggle.on > :global(.btn) {
    color: var(--tool-ink);
    background: var(--tool-accent-soft);
    border-color: var(--tool-line);
  }
  .clock {
    min-width: 2.6em;
    margin-left: var(--s-1);
    text-align: right;
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
  }
  .muted {
    white-space: nowrap;
    color: var(--fg-1);
  }
  .rule {
    width: 1px;
    height: 22px;
    margin: 0 var(--s-1);
    background: var(--border);
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    height: 20px;
    padding: 0 var(--s-2);
    font-weight: var(--fw-semibold);
    color: color-mix(in srgb, var(--st) 75%, var(--fg-0));
    background: color-mix(in srgb, var(--st) var(--soft), transparent);
    border-radius: var(--r-sm);
  }
  .spacer {
    flex: 1;
  }
  /* One line for as long as it can be: words that an icon or a value can
     stand for go first, then the run's name gives way. */
  .bar > :global(*) {
    flex-shrink: 0;
  }
  .bar > :global(.replay-runs) {
    flex-shrink: 1;
  }
  .bar > .spacer {
    flex-shrink: 1;
  }
  @container replay (max-width: 1140px) {
    .wide {
      display: none;
    }
  }
  @container replay (max-width: 1060px) {
    .named > :global(.btn > span) {
      display: none;
    }
  }
  @container replay (max-width: 800px) {
    .bar {
      flex-wrap: wrap;
    }
  }
  /* The step under the timeline (stackBelow) takes height that a low
     window hasn't: it scrolls rather than squeeze all three. */
  @container replay (max-width: 821px) {
    .fill {
      flex: none;
      height: max(100%, 800px);
    }
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
</style>
