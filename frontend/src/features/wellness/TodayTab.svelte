<script lang="ts">
  import { clock } from './clock.svelte'
  import CalendarCheck from '@lucide/svelte/icons/calendar-check'
  import Coffee from '@lucide/svelte/icons/coffee'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Target from '@lucide/svelte/icons/target'
  import Timer from '@lucide/svelte/icons/timer'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { layout } from '../../lib/stores/layout.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { focus } from './focus.svelte'
  import { today, type Block } from './today.svelte'

  // Today (Spectrum, 3.12.0): three numbers, each with how it grew
  // through the day; the day as a strip of sessions and breaks with a
  // marker for now; the sessions listed; and the breaks taken against
  // the breaks due (one after each full session).
  let { tool }: { tool: ToolDef; active: boolean } = $props()

  const blocks = $derived(today.blocks)
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const mins = (b: Block) => Math.max(1, Math.round((b.end - b.start) / 60_000))
  const dateLine = new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })

  function duration(m: number): string {
    return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
  }
  const short = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`)

  const kindOf = (b: Block): 'focus' | 'break' | 'cut' => (b.kind === 'break' ? 'break' : b.complete ? 'focus' : 'cut')
  const hueOf: Record<'focus' | 'break', Hue> = { focus: 'violet', break: 'teal' }

  // The timeline spans the working day, widened to fit what happened.
  const span = $derived.by(() => {
    const d = new Date()
    d.setHours(8, 0, 0, 0)
    let from = d.getTime()
    d.setHours(18, 0, 0, 0)
    let to = d.getTime()
    for (const b of blocks) {
      from = Math.min(from, b.start)
      to = Math.max(to, b.end)
    }
    // Whole local hours (not epoch hours: those are half an hour off in
    // a +5:30 zone).
    const f = new Date(from)
    f.setMinutes(0, 0, 0)
    const e = new Date(to)
    if (e.getMinutes() || e.getSeconds()) e.setHours(e.getHours() + 1)
    e.setMinutes(0, 0, 0)
    return { from: f.getTime(), to: e.getTime() }
  })
  const hours = $derived.by(() => {
    const out: number[] = []
    for (let t = span.from; t <= span.to; t += 3_600_000) out.push(t)
    return out
  })
  const pos = (t: number) => ((t - span.from) / (span.to - span.from)) * 100
  const nowAt = $derived(Math.min(100, Math.max(0, pos(clock.now))))

  // How each number grew: its running total at each block's end, from
  // the start of the strip to now, drawn as a line 96 by 36.
  function spark(value: (b: Block) => number): string {
    const end = Math.max(span.from + 1, Math.min(span.to, clock.now))
    const pts: [number, number][] = [[span.from, 0]]
    let n = 0
    for (const b of [...blocks].sort((a, c) => a.end - c.end)) {
      const v = value(b)
      if (!v) continue
      n += v
      pts.push([b.end, n])
    }
    pts.push([end, n])
    const top = Math.max(1, n)
    return pts.map(([t, v]) => `${(4 + ((t - span.from) / (end - span.from)) * 88).toFixed(1)},${(32 - (v / top) * 26).toFixed(1)}`).join(' ')
  }
  const stats = $derived([
    { v: String(today.sessions), k: today.sessions === 1 ? 'focus session' : 'focus sessions', hue: 'violet' as Hue, icon: Target, pts: spark((b) => (b.kind === 'focus' && b.complete ? 1 : 0)) },
    { v: short(today.focusMinutes), k: 'focused', hue: 'indigo' as Hue, icon: Timer, pts: spark((b) => (b.kind === 'focus' ? b.end - b.start : 0)) },
    { v: String(today.breaks), k: today.breaks === 1 ? 'break taken' : 'breaks taken', hue: 'teal' as Hue, icon: Coffee, pts: spark((b) => (b.kind === 'break' ? 1 : 0)) },
  ])

  // A break is due after each full session; the ring shows how many of
  // them were taken. The break after the latest session isn't missed
  // while the timer is on that break (running or waiting to start).
  const pending = $derived.by(() => {
    const last = blocks.reduce<Block | null>((a, b) => (!a || b.end > a.end ? b : a), null)
    return last?.kind === 'focus' && last.complete && focus.phase !== 'focus' ? 1 : 0
  })
  const due = $derived(Math.max(today.sessions - pending, today.breaks))
  const breakMinutes = $derived(blocks.filter((b) => b.kind === 'break').reduce((n, b) => n + mins(b), 0))
  const RING = 2 * Math.PI * 56
  const taken = $derived(due ? today.breaks / due : 0)
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet meta()}{dateLine} · kept on this machine only{/snippet}
  {#snippet actions()}
    {#if blocks.length}<Button size="sm" icon={Eraser} tone="clear" onclick={() => today.clear()}>Clear today</Button>{/if}
  {/snippet}
  {#snippet body()}
    <div class="room">
      <div class="stats">
        {#each stats as s (s.k)}
          <Card hue class="stat hued" style="--tool: {hueVar(s.hue)}">
            <Tile icon={s.icon} size="lg" solid />
            <div class="num-col">
              <span class="num">{s.v}</span>
              <span class="what">{s.k}</span>
            </div>
            {#if blocks.length}
              <svg width="96" height="36" viewBox="0 0 96 36" aria-hidden="true"><polyline points={s.pts} /></svg>
            {/if}
          </Card>
        {/each}
      </div>

      {#if blocks.length}
        <Pane title="Your day" grow={false}>
          {#snippet actions()}
            <span class="legend">
              <span class="key hued" style="--tool: {hueVar(hueOf.focus)}"><span class="sw"></span>Focus</span>
              <span class="key hued" style="--tool: {hueVar(hueOf.break)}"><span class="sw"></span>Break</span>
              <span class="key"><span class="sw cut"></span>Cut short</span>
            </span>
          {/snippet}
          <div class="timeline" role="img" aria-label="Today's focus sessions and breaks on a timeline">
            <div class="bar">
              {#each blocks as b, i (i)}
                {@const k = kindOf(b)}
                <span
                  class="block {k}"
                  class:hued={k !== 'cut'}
                  style:--tool={k === 'cut' ? undefined : hueVar(hueOf[k])}
                  style:left="{pos(b.start)}%"
                  style:width="max(3px, {pos(b.end) - pos(b.start)}%)"
                  title="{b.kind === 'focus' ? (b.complete ? 'Focus' : 'Focus, cut short') : 'Break'} {time(b.start)}–{time(b.end)}"
                ></span>
              {/each}
              {#if clock.now <= span.to}
                <span class="now" style:left="{nowAt}%"></span>
                <span class="now-tag" style:left="{nowAt}%"><Badge tone="err">now {time(clock.now)}</Badge></span>
              {/if}
            </div>
            <div class="hours">
              {#each hours as h, i (h)}
                {#if i % 2 === 0}<span style:left="{pos(h)}%">{String(new Date(h).getHours()).padStart(2, '0')}:00</span>{/if}
              {/each}
            </div>
          </div>
        </Pane>

        <div class="lower">
          <Pane title="Sessions" grow={false} top={false}>
            {#snippet meta()}{blocks.length} {blocks.length === 1 ? 'entry' : 'entries'}{/snippet}
            <ol class="list">
              {#each [...blocks].reverse() as b, i (i)}
                {@const k = kindOf(b)}
                <li class:hued={k !== 'cut'} class:cut={k === 'cut'} style:--tool={k === 'cut' ? undefined : hueVar(hueOf[k])}>
                  {#if k === 'cut'}<Tile icon={Target} size="sm" status="warn" />{:else}<Tile icon={b.kind === 'focus' ? Target : Coffee} size="sm" />{/if}
                  <span class="when">{time(b.start)} – {time(b.end)}</span>
                  <span class="kind">{k === 'focus' ? 'Focus session' : k === 'cut' ? 'Focus, cut short' : 'Break'}</span>
                  <span class="len">{duration(mins(b))}</span>
                </li>
              {/each}
            </ol>
          </Pane>

          <Pane title="Breaks taken" grow={false} top={false}>
            <div class="taken hued" style="--tool: {hueVar(hueOf.break)}">
              <div class="donut">
                <svg width="150" height="150" viewBox="0 0 150 150" aria-hidden="true">
                  <circle class="track" cx="75" cy="75" r="56" />
                  {#if taken > 0}
                    <circle class="arc" cx="75" cy="75" r="56" stroke-dasharray="{RING * taken} {RING}" transform="rotate(-90 75 75)" />
                  {/if}
                </svg>
                <div class="mid">
                  <span class="num">{today.breaks}</span>
                  <span class="what">{due ? `of ${due} due` : 'none due yet'}</span>
                </div>
              </div>
              <dl class="facts">
                <div><dt>Taken</dt><dd>{today.breaks}</dd></div>
                <div><dt>Skipped</dt><dd>{Math.max(0, due - today.breaks)}</dd></div>
                <div><dt>Time resting</dt><dd>{duration(breakMinutes)}</dd></div>
              </dl>
            </div>
          </Pane>
        </div>
      {:else}
        <div class="empty">
          <EmptyState icon={CalendarCheck} title="Nothing yet today" description="Focus sessions and breaks you finish show up here, on a timeline of your day. They are kept only until midnight.">
            <Button variant="primary" icon={Timer} onclick={() => layout.setToolTab(tool.id, 'focus')}>Start a focus session</Button>
          </EmptyState>
        </div>
      {/if}
    </div>
  {/snippet}
</ToolLayout>

<style>
  .room {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    container-type: inline-size;
  }
  .stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--s-3);
  }
  @container (max-width: 760px) {
    .stats {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .stats :global(.stat) {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .num-col {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .num {
    white-space: nowrap;
    font-size: var(--fs-2xl);
    font-weight: var(--fw-bold);
    font-variant-numeric: tabular-nums;
    line-height: 1.1;
  }
  .what {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  polyline {
    fill: none;
    stroke: var(--tool-accent);
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .legend {
    display: flex;
    gap: var(--s-3);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .key {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .sw {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--tool-accent);
  }
  .sw.cut {
    background: var(--warn);
  }
  .timeline {
    padding: var(--s-6) var(--s-4) var(--s-2);
  }
  .bar {
    position: relative;
    height: 56px;
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .block {
    position: absolute;
    top: 8px;
    bottom: 8px;
    border-radius: var(--r-md);
    background: var(--tool-accent);
  }
  .block.cut {
    background: var(--warn);
  }
  .now {
    position: absolute;
    top: -8px;
    bottom: -8px;
    width: 2px;
    margin-left: -1px;
    background: var(--err);
    border-radius: 2px;
  }
  .now-tag {
    position: absolute;
    top: -30px;
    transform: translateX(-50%);
  }
  .hours {
    position: relative;
    height: 20px;
    margin-top: var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .hours span {
    position: absolute;
    transform: translateX(-50%);
  }
  .hours span:first-child {
    transform: none;
  }

  .lower {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    gap: var(--s-3);
    align-items: start;
  }
  @container (max-width: 760px) {
    .lower {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .list li {
    display: grid;
    grid-template-columns: auto auto 1fr auto;
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .list li:last-child {
    border-bottom: none;
  }
  .when {
    white-space: nowrap;
    font-family: var(--font-mono);
    color: var(--fg-1);
  }
  .len {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }

  .taken {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-5);
    padding: var(--s-4);
  }
  .donut {
    position: relative;
    width: 150px;
    height: 150px;
    flex: none;
  }
  .donut .track {
    fill: none;
    stroke: var(--bg-4);
    stroke-width: 20;
  }
  .donut .arc {
    fill: none;
    stroke: var(--tool-accent);
    stroke-width: 20;
  }
  .mid {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .mid .what {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .facts {
    flex: 1;
    min-width: 140px;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    margin: 0;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-sm);
  }
  .facts dt {
    color: var(--fg-1);
  }
  .facts dd {
    margin: 0;
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
  }
  .empty {
    min-height: 280px;
  }
</style>
