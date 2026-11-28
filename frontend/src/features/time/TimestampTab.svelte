<script lang="ts">
  import { untrack } from 'svelte'
  import CalendarClock from '@lucide/svelte/icons/calendar-clock'
  import Calendar from '@lucide/svelte/icons/calendar'
  import Check from '@lucide/svelte/icons/check'
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Clock from '@lucide/svelte/icons/clock'
  import Copy from '@lucide/svelte/icons/copy'
  import Moon from '@lucide/svelte/icons/moon'
  import Sun from '@lucide/svelte/icons/sun'
  import Zap from '@lucide/svelte/icons/zap'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { timestamp, type Stamp } from '../../lib/api/time'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import type { ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import { TextJob } from '../shared/job.svelte'
  import { toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import ZonePicker from './ZonePicker.svelte'
  import { zoneList, zones } from './zone.svelte'

  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const job = new TextJob<Stamp>()
  let field = $state<HTMLInputElement>()

  const call = () => {
    const input = job.input.trim()
    const zone = zones.timestamp
    return input ? () => timestamp(input, zone) : null
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c))
  })

  // Input handed over by smart paste.
  $effect(() => {
    const v = handoff.take('time', 'timestamp')
    if (v !== null) untrack(() => (job.input = v))
  })

  // "Relative" goes stale; refresh it while the tab is in view.
  $effect(() => {
    if (!active || !job.result) return
    const id = setInterval(() => job.run(call()), 30_000)
    return () => clearInterval(id)
  })

  const units: Record<Stamp['kind'], string> = {
    seconds: 'epoch seconds',
    milliseconds: 'epoch milliseconds',
    microseconds: 'epoch microseconds',
    nanoseconds: 'epoch nanoseconds',
    date: 'a date',
  }
  const kindLabel: Record<Stamp['kind'], string> = {
    seconds: 'Unix seconds',
    milliseconds: 'Unix milliseconds',
    microseconds: 'Unix microseconds',
    nanoseconds: 'Unix nanoseconds',
    date: 'Date',
  }
  const rows = $derived.by(() => {
    const s = job.result
    if (!s) return []
    return [
      { label: 'Unix seconds', value: String(s.unix) },
      { label: 'Unix milliseconds', value: String(s.unixMs) },
      { label: 'UTC', value: s.utc },
      { label: `${s.zone} (${s.offset})`, value: s.local, hide: s.zone === 'UTC' },
      { label: 'Readable', value: s.readable },
      { label: 'Relative', value: s.relative },
      { label: 'HTTP date', value: s.http },
      { label: 'ISO week', value: `${s.isoWeek} · day ${s.dayOfYear} of the year` },
    ].filter((r) => !r.hide)
  })

  // The instant's parts as a zone sees it; UTC when the browser doesn't
  // know the zone.
  function partsIn(ms: number, zone: string) {
    const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }
    let list: Intl.DateTimeFormatPart[]
    try {
      list = new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: zone }).formatToParts(ms)
    } catch {
      list = new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).formatToParts(ms)
    }
    const p = Object.fromEntries(list.map((x) => [x.type, x.value]))
    return { weekday: p.weekday, day: Number(p.day), month: p.month, year: Number(p.year), h: Number(p.hour), m: Number(p.minute), s: Number(p.second), hms: `${p.hour}:${p.minute}:${p.second}` }
  }
  const at = $derived(job.result ? partsIn(job.result.unixMs, job.result.zone) : null)
  const monthNo = $derived.by(() => {
    if (!job.result) return 0
    try {
      return Number(new Intl.DateTimeFormat('en-GB', { month: 'numeric', timeZone: job.result.zone }).format(job.result.unixMs))
    } catch {
      return new Date(job.result.unixMs).getUTCMonth() + 1
    }
  })
  const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

  // The clock face: the hands at the instant's time in its zone.
  const hand = (deg: number, len: number) => {
    const a = (deg * Math.PI) / 180
    return { x: 56 + len * Math.sin(a), y: 56 - len * Math.cos(a) }
  }
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6
    const r1 = i % 3 === 0 ? 40 : 44
    return { x1: 56 + r1 * Math.sin(a), y1: 56 - r1 * Math.cos(a), x2: 56 + 48 * Math.sin(a), y2: 56 - 48 * Math.cos(a), major: i % 3 === 0 }
  })
  const hours = $derived(at ? hand(((at.h % 12) + at.m / 60) * 30, 28) : null)
  const minutes = $derived(at ? hand((at.m + at.s / 60) * 6, 40) : null)

  // The month around it, Monday first; the arrows look at the months
  // before and after without changing the time.
  let shift = $state(0)
  $effect(() => {
    void job.result
    untrack(() => (shift = 0))
  })
  const month = $derived.by(() => {
    if (!at) return null
    const first = new Date(Date.UTC(at.year, monthNo - 1 + shift, 1))
    const y = first.getUTCFullYear()
    const m = first.getUTCMonth()
    const blanks = (first.getUTCDay() + 6) % 7
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
    return {
      title: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first),
      blanks,
      days,
      on: shift === 0 ? at.day : 0,
    }
  })
  const dow = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

  // The same instant in the zones the Zones tab keeps.
  const world = $derived.by(() => {
    const s = job.result
    if (!s) return []
    const names = [...new Set(['UTC', zoneList.value.base, ...zoneList.value.others])].slice(0, 6)
    return names.map((zone) => {
      try {
        const p = Object.fromEntries(
          new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' })
            .formatToParts(s.unixMs)
            .map((x) => [x.type, x.value]),
        )
        const off = p.timeZoneName.replace('GMT', '') || '±0'
        const h = Number(p.hour)
        return { zone, time: `${p.hour}:${p.minute}`, off, day: h >= 7 && h < 19 }
      } catch {
        return null
      }
    }).filter((z) => z !== null)
  })

  function now() {
    job.input = String(Math.floor(Date.now() / 1000))
    job.run(call())
  }
  const run = () => job.run(call())
  const copy = () => copyText(job.result ? String(job.result.unix) : '', 'Unix seconds')
  function clear() {
    job.clear()
    field?.focus()
  }

  toolShortcuts(() => active, { run, copy, clear })
  toolCommands(() => active, () => [{ id: 'timestamp.now', title: 'Timestamp: Now', group: 'Time', run: now }])
  toolStatus(() => active, () => {
    if (job.error) return { text: 'Not a timestamp or date', tone: 'err' }
    if (job.result) return { text: `Read as ${units[job.result.kind]} · ${job.result.relative}`, tone: 'ok' }
    return { text: 'Ready' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" icon={Zap} onclick={now} title="The current Unix timestamp">Now</Button>
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={job.input} bind:field label="Timestamp or date" invalid={!!job.error} onclear={clear} placeholder="1770120309, 1770120309123 or 2026-02-03T14:05:09Z">
      {#snippet actions()}
        {#if job.result}<Badge tone="accent" solid icon={Check}>{kindLabel[job.result.kind]}</Badge>{/if}
      {/snippet}
      {#if !job.result}
        <p class="hint">An epoch number in seconds, milliseconds, microseconds or nanoseconds (told by its size), or a date. A date without a zone is read in the zone of the times below.</p>
      {/if}
    </LineInput>
    {#if job.error}
      <ErrorBanner error={job.error} />
    {/if}
    {#if job.result && at && hours && minutes && month}
      {@const s = job.result}
      <div class="room">
        <div class="grid">
          <div class="main">
            <Card tag="section" hue class="hero">
              <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden="true">
                <circle cx="56" cy="56" r="52" class="face" />
                {#each ticks as k, i (i)}<line x1={k.x1} y1={k.y1} x2={k.x2} y2={k.y2} class="tick" stroke-width={k.major ? 2.5 : 1.5} />{/each}
                <line x1="56" y1="56" x2={hours.x} y2={hours.y} class="hour" />
                <line x1="56" y1="56" x2={minutes.x} y2={minutes.y} class="minute" />
                <circle cx="56" cy="56" r="4" class="pin" />
              </svg>
              <div class="said">
                <span class="cap">{at.weekday} · {s.zone}</span>
                <span class="when">{at.day} {at.month} {at.year}, {at.hms}</span>
                <div class="facts">
                  <Badge icon={Clock}>{s.relative}</Badge>
                  <Badge>ISO week {s.isoWeek}</Badge>
                  <Badge>day {s.dayOfYear} of {leap(at.year) ? 366 : 365}</Badge>
                </div>
              </div>
            </Card>
            <Pane title="Every way to write it">
              {#snippet actions()}
                <span class="lbl">Show times in</span>
                <ZonePicker bind:value={zones.timestamp} label="Show times in" />
              {/snippet}
              <dl class="rows">
                {#each rows as r (r.label)}
                  <div class="row">
                    <dt>{r.label}</dt>
                    <dd>
                      <code>{r.value}</code>
                      <IconButton icon={Copy} tone="copy" label="Copy {r.label}" size="sm" onclick={() => copyText(r.value, r.label)} />
                    </dd>
                  </div>
                {/each}
              </dl>
            </Pane>
          </div>
          <aside class="side">
            <Card tag="section">
              <div class="month-h">
                <Calendar size={14} class="tc" />
                <span class="b">{month.title}</span>
                <span class="spacer"></span>
                <IconButton icon={ChevronLeft} label="Previous month" size="sm" onclick={() => shift--} />
                <IconButton icon={ChevronRight} label="Next month" size="sm" onclick={() => shift++} />
              </div>
              <div class="days">
                {#each dow as d (d)}<span class="dow">{d}</span>{/each}
                {#each { length: month.blanks }, i (i)}<span></span>{/each}
                {#each { length: month.days }, i (i)}<span class="day" class:on={month.on === i + 1}>{i + 1}</span>{/each}
              </div>
            </Card>
            <Card tag="section">
              <span class="cap">Around the world</span>
              <ul class="world">
                {#each world as z (z.zone)}
                  <li>
                    {#if z.day}<Sun size={14} class="sun" />{:else}<Moon size={14} class="tc" />{/if}
                    <span class="zn">{z.zone}</span>
                    <code>{z.time}</code>
                    <span class="off">{z.off}</span>
                  </li>
                {/each}
              </ul>
            </Card>
          </aside>
        </div>
      </div>
    {:else if !job.error}
      <Pane title="Time" grow={false}>
        <EmptyState icon={CalendarClock} title="The time appears here" description="In UTC and your zone, as epoch seconds and milliseconds, and how long ago or how soon.">
          <Button size="sm" onclick={now}>Now</Button>
        </EmptyState>
      </Pane>
    {/if}
  {/snippet}
</ToolLayout>

<style>
  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .room {
    flex: 1;
    min-height: 0;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
    gap: var(--s-4);
  }
  @container (max-width: 760px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: max-content;
    }
  }
  .main,
  .side {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
  }
  .main :global(.hero) {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-6);
    padding: var(--s-5) var(--s-6);
  }
  svg {
    flex: none;
  }
  .face {
    fill: var(--bg-2);
    stroke: var(--tool-line);
    stroke-width: 2;
  }
  .tick {
    stroke: var(--fg-2);
    stroke-linecap: round;
  }
  .hour {
    stroke: var(--fg-0);
    stroke-width: 4;
    stroke-linecap: round;
  }
  .minute {
    stroke: var(--tool-accent);
    stroke-width: 3;
    stroke-linecap: round;
  }
  .pin {
    fill: var(--tool-accent);
  }
  .said {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .when {
    font-size: var(--fs-3xl);
    font-weight: var(--fw-bold);
    letter-spacing: -0.02em;
    line-height: 1.1;
    color: var(--fg-0);
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .lbl {
    margin-right: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .rows {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(120px, 200px) minmax(0, 1fr);
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .row:last-child {
    border-bottom: none;
  }
  dt {
    font-size: var(--fs-sm);
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  /* The Copy button right after its value, not at the row's far end. */
  dd {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: 0;
    min-width: 0;
  }
  code {
    font-size: var(--fs-md);
    color: var(--fg-0);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .month-h {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin-bottom: var(--s-3);
  }
  .side :global(.tc) {
    color: var(--tool-accent);
  }
  .side :global(.sun) {
    color: var(--warn);
  }
  .b {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .spacer {
    flex: 1;
  }
  .days {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: var(--s-1);
    text-align: center;
  }
  .dow {
    padding: var(--s-1) 0;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
  }
  .day {
    display: grid;
    place-items: center;
    height: var(--s-8);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    border-radius: var(--r-md);
  }
  .day.on {
    font-weight: var(--fw-bold);
    color: var(--accent-fg);
    background: var(--tool-accent);
  }
  .world {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    margin: var(--s-3) 0 0;
    padding: 0;
    list-style: none;
  }
  .world li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .zn {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .world code {
    user-select: auto;
  }
  .off {
    width: 52px;
    text-align: right;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
</style>
