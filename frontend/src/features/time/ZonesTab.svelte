<script lang="ts">
  import { untrack } from 'svelte'
  import Calendar from '@lucide/svelte/icons/calendar'
  import Clock from '@lucide/svelte/icons/clock'
  import Copy from '@lucide/svelte/icons/copy'
  import Earth from '@lucide/svelte/icons/earth'
  import Globe from '@lucide/svelte/icons/globe'
  import Moon from '@lucide/svelte/icons/moon'
  import Plus from '@lucide/svelte/icons/plus'
  import Sun from '@lucide/svelte/icons/sun'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { zonesAt, type ZoneTime } from '../../lib/api/time'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { TextJob } from '../shared/job.svelte'
  import { cleared, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import { onMinute } from '../shared/minute'
  import ZonePicker from './ZonePicker.svelte'
  import { canonicalZone, zoneList, zoneNames } from './zone.svelte'

  // A time in several zones at once, and a strip of where working hours
  // (9 to 17) overlap across the first zone's day.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const job = new TextJob<{ instant: string; zones: ZoneTime[] }>()
  let field = $state<HTMLInputElement>()
  let adding = $state('')

  const call = () => {
    const input = job.input
    const base = zoneList.value.base
    const others = zoneList.value.others.filter((z) => z !== base)
    return () => zonesAt(input, base, others)
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c, 150))
  })
  // "Now" moves: read it again as soon as the tab shows, as each minute
  // turns, and when the window comes back, so the times and the red line
  // are never a minute behind.
  $effect(() => {
    if (!active || job.input.trim()) return
    const c = call()
    return untrack(() => onMinute(() => job.run(c)))
  })

  const zs = $derived(job.result?.zones ?? [])
  const work = (m: number) => m >= 9 * 60 && m < 17 * 60
  const awake = (m: number) => m >= 7 * 60 && m < 22 * 60
  const hours = Array.from({ length: 24 }, (_, h) => h)
  const together = $derived(hours.map((h) => zs.length > 1 && zs.every((z) => work(z.minutes[h]))))
  const nowHour = $derived(zs[0] ? Number(zs[0].time.slice(0, 2)) : -1)
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
  const short = (zone: string) => zone.split('/').pop()?.replace(/_/g, ' ') ?? zone

  // Hovering an hour boxes its column, the same instant in every zone,
  // and spells out each zone's time under the strip.
  let strip = $state<HTMLDivElement>()
  let hover = $state(-1)
  let box = $state<{ left: number; width: number; top: number; height: number } | null>(null)
  function onover(e: PointerEvent) {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-h]')
    if (!cell || !strip) return
    const h = Number(cell.dataset.h)
    if (h === hover) return
    hover = h
    const col = [...strip.querySelectorAll<HTMLElement>(`[data-h="${h}"]`)]
    const s = strip.getBoundingClientRect()
    const first = col[0].getBoundingClientRect()
    const last = col[col.length - 1].getBoundingClientRect()
    box = { left: first.left - s.left + strip.scrollLeft, width: first.width, top: first.top - s.top, height: last.bottom - first.top }
  }
  function onleave() {
    hover = -1
    box = null
  }
  const readout = $derived(hover < 0 ? [] : zs.map((z) => ({ zone: short(z.zone), time: hhmm(z.minutes[hover]), work: work(z.minutes[hover]) })))

  // The shared working hours, in the first zone's time, as ranges.
  const overlap = $derived.by(() => {
    const runs: string[] = []
    for (let h = 0; h < 24; h++) {
      if (!together[h]) continue
      let e = h
      while (e + 1 < 24 && together[e + 1]) e++
      runs.push(`${hhmm(zs[0].minutes[h])}–${hhmm((zs[0].minutes[e] + 60) % 1440)}`)
      h = e
    }
    return runs
  })

  function add() {
    const z = canonicalZone(adding)
    if (!z) return
    const { base, others } = zoneList.value
    if (z !== base && !others.includes(z)) zoneList.value = { base, others: [...others, z] }
    adding = ''
  }
  function remove(z: string) {
    zoneList.value = { ...zoneList.value, others: zoneList.value.others.filter((x) => x !== z) }
  }
  function now() {
    job.input = ''
    job.run(call())
  }
  function clear() {
    const was = job.input
    if (was) cleared(() => job.input || (job.input = was))
    job.input = ''
    field?.focus()
  }
  const shift = (d: number) => (d > 0 ? `+${d} day` : `${d} day`)
  // A colour per zone, in the order they are listed.
  const zoneHues: Hue[] = ['teal', 'indigo', 'peach', 'pink', 'violet', 'cyan', 'orchid', 'lime']
  // Each zone's time when everyone is first at work.
  const firstTogether = $derived.by(() => {
    const h = together.indexOf(true)
    return h < 0 ? [] : zs.map((z) => ({ zone: short(z.zone), time: hhmm(z.minutes[h]) }))
  })
  const copyTimes = () => copyText(zs.map((z) => `${z.zone}: ${z.date} ${z.time} ${z.abbr}`).join('\n'), 'Times')

  toolShortcuts(() => active, { run: () => job.run(call()), copy: copyTimes, clear })
  toolStatus(() => active, () => {
    if (job.error) return { text: job.error.message, tone: 'err' }
    if (zs.length < 2) return { text: 'Add a zone to compare' }
    return overlap.length ? { text: `Working hours overlap ${overlap.join(', ')} ${zs[0].abbr}`, tone: 'ok' } : { text: 'No working hours in common', tone: 'warn' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" icon={Clock} onclick={now} title="The current time">Now</Button>
  {/snippet}
  {#snippet bar()}
    <form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
      <Globe size={14} class="tc" />
      <input bind:value={adding} list="zones-add" placeholder="Add a zone, e.g. Asia/Tokyo" aria-label="Add a time zone" spellcheck="false" autocomplete="off" class:bad={adding && !canonicalZone(adding)} />
      <datalist id="zones-add">
        {#each zoneNames as z (z)}<option value={z}></option>{/each}
      </datalist>
      <IconButton icon={Plus} tone="add" label="Add the zone" size="sm" disabled={!canonicalZone(adding)} onclick={add} />
    </form>
    <span class="lbl">Read times in</span>
    <ZonePicker bind:value={zoneList.value.base} label="Read times in" />
    <span class="keys">
      <span><span class="key work"></span>Work 9–17</span>
      <span><span class="key awake"></span>Edges 7–9, 17–22</span>
      <span><span class="key together"></span>Everyone at work</span>
    </span>
    <span class="spacer"></span>
    {#if zs[0]}<span class="meta">Times for {zs[0].date}</span>{/if}
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={job.input} bind:field label="Time to convert" invalid={!!job.error} onclear={clear} placeholder="Empty for now, 14:00 today, 2026-11-03 09:30, or an epoch number">
      <p class="hint">Read in {zoneList.value.base}; a bare time such as 14:00 is today there. Empty is now.</p>
    </LineInput>
    {#if job.error}
      <ErrorBanner error={job.error} />
    {/if}
    {#if zs.length}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="strip" bind:this={strip} role="table" aria-label="Local time in each zone at each hour of {zs[0].zone}'s day" onpointerover={onover} onpointerleave={onleave}>
        {#if box}<div class="column-box" aria-hidden="true" style:left="{box.left - 2}px" style:width="{box.width + 4}px" style:top="{box.top - 2}px" style:height="{box.height + 4}px"></div>{/if}
        <div class="zrow head" role="row">
          <span class="label" role="columnheader">{zs[0].abbr}</span>
          <div class="cells">
            {#each hours as h (h)}
              <span class="cell hour" class:together={together[h]} class:hovered={h === hover} data-h={h} role="columnheader">{String(Math.floor(zs[0].minutes[h] / 60)).padStart(2, '0')}</span>
            {/each}
          </div>
        </div>
        {#each zs as z, i (z.zone)}
          {@const night = Number(z.time.slice(0, 2)) < 7 || Number(z.time.slice(0, 2)) >= 20}
          <div class="zrow zone hued" role="row" style:--tool={hueVar(zoneHues[i % zoneHues.length])}>
            <div class="who" role="rowheader">
              <Tile icon={night ? Moon : Sun} size="lg" />
              <div class="name">
                <strong title={z.zone}>{short(z.zone)}</strong>
                <span class="meta">{z.zone} · {z.abbr === z.offset ? '' : `${z.abbr} · `}UTC{z.offset}</span>
                {#if z.next}<span class="meta">Next: {z.next.change} on {z.next.at.slice(0, 10)} ({z.next.at.slice(11, 16)})</span>{/if}
              </div>
              <div class="when">
                <span class="time">{z.time}</span>
                <span class="date">
                  {z.date}
                  {#if z.dayShift}<Badge tone="accent">{shift(z.dayShift)}</Badge>{/if}
                  {#if z.dst}<Badge>DST</Badge>{/if}
                </span>
              </div>
              {#if i === 0}
                <span class="here" title="Times are read in this zone"><Badge tone="accent">read here</Badge></span>
              {:else}
                <IconButton icon={X} label="Remove {z.zone}" size="sm" onclick={() => remove(z.zone)} />
              {/if}
            </div>
            <!-- Cells show the hour; a zone off the hour says its minutes once, in the title. -->
            <div class="cells" title={z.minutes[0] % 60 ? `Each hour shown is at :${String(z.minutes[0] % 60).padStart(2, '0')} there` : undefined}>
              {#each z.minutes as m, h (h)}
                <span class="cell" class:work={work(m)} class:awake={!work(m) && awake(m)} class:now={h === nowHour} class:together={together[h]} data-h={h} role="cell" title="{z.zone}: {hhmm(m)}">{hhmm(m).slice(0, 2)}</span>
              {/each}
            </div>
          </div>
        {/each}
      </div>
      {#if readout.length}
        <p class="legend">
          {#each readout as r, i (r.zone)}{#if i}<span class="sep">=</span>{/if}<span class="read" class:work={r.work}><strong>{r.time}</strong> {r.zone}</span>{/each}
        </p>
      {:else}
        <p class="legend">The red line is the time above; point at an hour to line the zones up.</p>
      {/if}
      {#if zs.length > 1}
        <span class="hued best-wrap" style:--tool={hueVar('lime')}>
          <Card hue status={overlap.length ? undefined : 'warn'} class="best">
            <Tile icon={Calendar} solid={!!overlap.length} status={overlap.length ? undefined : 'warn'} />
            <div class="best-t">
              {#if overlap.length}
                <strong>Everyone at work: {overlap.join(', ')} in {short(zs[0].zone)}</strong>
                <span class="meta">{firstTogether.map((r) => `${r.zone} ${r.time}`).join(' · ')}</span>
              {:else}
                <strong>No hour when everyone is at work (9–17)</strong>
                <span class="meta">Point at an hour above to see each zone's time.</span>
              {/if}
            </div>
            <Button size="sm" icon={Copy} tone="copy" onclick={copyTimes}>Copy as text</Button>
          </Card>
        </span>
      {/if}
    {:else if !job.error}
      <Pane title="Zones" grow={false}>
        <EmptyState icon={Earth} title="Times appear here" description="Add the zones your team, servers and users are in." />
      </Pane>
    {/if}
  {/snippet}
</ToolLayout>

<style>
  .hint,
  .meta {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .lbl {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .spacer {
    flex: 1;
  }
  .add {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 320px;
    height: var(--control-h);
    padding: 0 var(--s-1) 0 var(--s-3);
    background: var(--bg-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .add:focus-within {
    border-color: var(--tool-accent);
    box-shadow: var(--focus-ring);
  }
  .add:has(input.bad) {
    border-color: var(--err);
  }
  .add :global(.tc) {
    flex: none;
    color: var(--tool-accent);
  }
  .add input {
    flex: 1;
    min-width: 0;
    padding: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: transparent;
    border: none;
    box-shadow: none;
  }
  .add input:focus {
    outline: none;
  }
  .keys {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2) var(--s-4);
    margin-left: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .keys > span {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  /* The zones as cards, each a colour of its own: who and when on the
     left, their day hour by hour on the right, one column per hour of
     the first zone's day. */
  .strip {
    position: relative;
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    overflow-x: auto;
  }
  .zrow {
    display: grid;
    grid-template-columns: minmax(280px, 340px) minmax(480px, 1fr);
    align-items: center;
    gap: var(--s-4);
  }
  .zrow.head {
    padding: 0 var(--s-4);
  }
  .zone {
    padding: var(--s-3) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .who {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .name {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name strong {
    font-size: var(--fs-lg);
    color: var(--fg-0);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name .meta {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    overflow-wrap: anywhere;
  }
  .when {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .time {
    font-family: var(--font-mono);
    font-size: var(--fs-2xl);
    font-weight: var(--fw-medium);
    letter-spacing: -0.02em;
    color: var(--fg-0);
    font-variant-numeric: tabular-nums;
  }
  .date {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .here {
    display: contents;
  }
  .cells {
    display: grid;
    grid-template-columns: repeat(24, minmax(0, 1fr));
    gap: 2px;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
  }
  .label {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .cell {
    position: relative;
    display: grid;
    place-items: center;
    height: var(--control-h);
    color: var(--fg-2);
    background: var(--bg-3);
    border-radius: var(--r-sm);
  }
  .cell.awake {
    color: var(--fg-0);
    background: var(--hours-edge);
  }
  .cell.work {
    color: var(--hours-work-fg);
    background: var(--hours-work);
  }
  .cell.work.together {
    color: var(--hours-together-fg);
    font-weight: var(--fw-semibold);
    background: var(--hours-together);
  }
  .cell.hour.hovered {
    color: var(--fg-0);
    font-weight: var(--fw-semibold);
  }
  /* One box around the hovered column, over every zone's row. */
  .column-box {
    position: absolute;
    z-index: 1;
    border: 2px solid var(--fg-0);
    border-radius: var(--r-sm);
    pointer-events: none;
  }
  .cell.hour {
    height: auto;
    background: none;
  }
  .cell.hour.together {
    color: var(--fg-0);
    font-weight: var(--fw-semibold);
    box-shadow: inset 0 -3px 0 var(--hours-together);
  }
  /* The time shown: a red line through its hour, in every zone. */
  .cell.now::after {
    content: '';
    position: absolute;
    top: calc(-1 * var(--s-2));
    bottom: calc(-1 * var(--s-2));
    left: 50%;
    width: 2px;
    margin-left: -1px;
    background: var(--err);
    border-radius: 2px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .best-wrap {
    display: contents;
  }
  .best-wrap :global(.best) {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .best-t {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .best-t strong {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .key {
    display: inline-block;
    width: 12px;
    height: 12px;
    background: var(--bg-1);
    border-radius: 2px;
  }
  .key.work {
    background: var(--hours-work);
  }
  .key.awake {
    background: var(--hours-edge);
  }
  .key.together {
    background: var(--hours-together);
  }
  .read {
    font-family: var(--font-mono);
    color: var(--fg-1);
  }
  .read strong {
    color: var(--fg-0);
  }
  .read.work strong {
    padding: 0 3px;
    color: var(--hours-work-fg);
    background: var(--hours-work);
    border-radius: 2px;
  }
  .sep {
    color: var(--fg-2);
  }
</style>
