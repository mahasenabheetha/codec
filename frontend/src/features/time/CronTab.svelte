<script lang="ts">
  import { untrack } from 'svelte'
  import Calendar from '@lucide/svelte/icons/calendar'
  import Check from '@lucide/svelte/icons/check'
  import Copy from '@lucide/svelte/icons/copy'
  import Eraser from '@lucide/svelte/icons/eraser'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Wand from '@lucide/svelte/icons/wand-sparkles'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import Chip from '../../lib/components/Chip.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { buildCron, cron, type CronForm, type CronResult } from '../../lib/api/time'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import Pane from '../shared/Pane.svelte'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import { Job } from '../shared/job.svelte'
  import { cleared, toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import ZonePicker from './ZonePicker.svelte'
  import { cronWeek } from './cronWeek'
  import { formatRun, relative, zones } from './zone.svelte'

  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const job = new Job<CronResult>()
  let expr = $state('')
  let field = $state<HTMLInputElement>()

  // The form. Typing an expression fills it when it fits; changing it
  // writes a new expression.
  const f = $state({ kind: 'daily' as CronForm['kind'], minutes: '15', hours: '1', minute: 0, time: '09:00', days: [1, 2, 3, 4, 5], day: 1, months: [] as number[] })
  let fits = $state(true)

  const call = () => {
    const e = expr.trim()
    const zone = zones.cron
    return e ? () => cron(e, zone) : null
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c, 150))
  })
  // An expression handed over by smart paste.
  $effect(() => {
    const v = handoff.take('time', 'cron')
    if (v !== null) untrack(() => (expr = v))
  })
  // A schedule that fits the form fills it in, unless the form just wrote
  // it (the user may still be typing in a field).
  let built = ''
  let buildSeq = 0
  $effect(() => {
    const r = job.result
    if (!r) return
    untrack(() => {
      fits = !!r.form
      if (!r.form || expr.trim() === built) return
      const g = r.form
      f.kind = g.kind
      if (g.kind === 'minutes') f.minutes = String(g.every ?? 1)
      if (g.kind === 'hourly') {
        f.hours = String(g.every ?? 1)
        f.minute = g.minute
      }
      if (g.time) f.time = g.time
      if (g.days) f.days = g.days
      if (g.day) f.day = g.day
      f.months = g.months ?? []
    })
  })

  // "Next run in 3 minutes" goes stale, and so does the first run: refresh.
  $effect(() => {
    if (!active || !job.result) return
    const id = setInterval(() => job.run(call()), 30_000)
    return () => clearInterval(id)
  })

  const inRange = (n: unknown, lo: number, hi: number) => n !== null && n !== '' && Number.isInteger(Number(n)) && Number(n) >= lo && Number(n) <= hi

  async function build() {
    // A number field being retyped is empty or out of range for a moment:
    // wait for it rather than writing a clamped value.
    if (f.kind === 'hourly' && !inRange(f.minute, 0, 59)) return
    if (f.kind === 'monthly' && !inRange(f.day, 1, 31)) return
    const form: CronForm = { kind: f.kind, minute: clamp(f.minute, 0, 59) }
    if (f.kind === 'minutes') form.every = Number(f.minutes)
    if (f.kind === 'hourly') form.every = Number(f.hours)
    if (f.kind === 'daily' || f.kind === 'weekly' || f.kind === 'monthly') form.time = f.time || '00:00'
    if (f.kind === 'weekly') form.days = f.days
    if (f.kind === 'monthly') form.day = clamp(f.day, 1, 31)
    if (f.months.length) form.months = f.months
    if (f.kind === 'weekly' && !f.days.length) return
    const seq = ++buildSeq
    try {
      const e = (await buildCron(form)).expr
      if (seq !== buildSeq) return // a newer choice is on its way
      built = expr = e
    } catch {
      /* the form only offers valid choices */
    }
  }
  function clamp(n: number, lo: number, hi: number) {
    return Math.min(hi, Math.max(lo, Math.round(Number(n) || 0)))
  }
  // The usual steps, plus the one a typed expression uses (*/7).
  const steps = (base: string[], current: string) => (base.includes(current) ? base : [...base, current].sort((a, b) => Number(a) - Number(b)))
  function toggleDay(d: number) {
    f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort()
    build()
  }

  const presets = [
    { label: 'Every 5 minutes', expr: '*/5 * * * *' },
    { label: 'Hourly', expr: '@hourly' },
    { label: 'Daily at midnight', expr: '@daily' },
    { label: 'Weekdays at 09:00', expr: '0 9 * * 1-5' },
    { label: 'Weekly', expr: '@weekly' },
    { label: 'Monthly', expr: '@monthly' },
  ]
  function toggleMonth(m: number) {
    setMonths(f.months.includes(m) ? f.months.filter((x) => x !== m) : [...f.months, m].sort((a, b) => a - b))
  }
  function setMonths(ms: number[]) {
    f.months = ms.length === 12 ? [] : ms // all twelve is every month
    build()
  }
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  // The five fields under the expression: as typed (where, to select
  // them), and what each means once read. A shortcut shows its fields.
  const fieldNames = ['minute', 'hour', 'day of month', 'month', 'day of week']
  const fieldHues: Hue[] = ['indigo', 'violet', 'pink', 'peach', 'teal']
  const tokens = $derived.by(() => {
    const lead = expr.match(/^\s*(?:(?:CRON_)?TZ=\S+\s+)?/)?.[0].length ?? 0
    const out: { text: string; start: number; end: number }[] = []
    for (const m of expr.slice(lead).matchAll(/\S+/g)) out.push({ text: m[0], start: lead + m.index, end: lead + m.index + m[0].length })
    return out[0]?.text.startsWith('@') ? [] : out
  })
  const cells = $derived(
    fieldNames.map((name, i) => {
      const fl = job.result?.fields[i]
      return { name, tok: tokens[i], text: fl?.text ?? tokens[i]?.text ?? '', meaning: fl?.meaning ?? '', bad: job.error?.body?.field === name }
    }),
  )
  function pick(t: { start: number; end: number } | undefined) {
    if (!t || !field) return
    field.focus()
    field.setSelectionRange(t.start, t.end)
  }

  const week = [
    [1, 'Mon'],
    [2, 'Tue'],
    [3, 'Wed'],
    [4, 'Thu'],
    [5, 'Fri'],
    [6, 'Sat'],
    [0, 'Sun'],
  ] as const

  const dialect = $derived(job.error?.body?.dialect as string | undefined)
  const runs = $derived((job.result?.runs ?? []).map((r) => ({ iso: r, ...formatRun(r, job.result!.zone) })))
  const fires = $derived(job.result?.runs.length ? cronWeek(job.result.fields, job.result.runs[0]) : null)
  const hourLabels = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))

  const copy = () => copyText(expr.trim(), 'Expression')
  const copyRuns = () => copyText(runs.map((r) => `${r.day} ${r.time}`).join('\n'), 'Next runs')
  function clear() {
    const was = expr
    if (was) cleared(() => expr || (expr = was))
    expr = ''
    job.reset()
    field?.focus()
  }

  toolShortcuts(() => active, { run: () => job.run(call()), copy, clear })
  toolCommands(() => active, () => presets.map((p) => ({ id: 'cron.' + p.expr, title: `Cron: ${p.label}`, group: 'Cron', run: () => (expr = p.expr) })))
  toolStatus(() => active, () => {
    if (dialect) return { text: `${dialect} cron is not supported`, tone: 'warn' }
    if (job.error) return { text: 'Not a valid cron expression', tone: 'err' }
    if (job.result && !job.result.runs.length) return { text: 'Never runs: no date matches', tone: 'warn' }
    if (job.result) return { text: `Next run ${relative(job.result.runs[0])} · ${job.result.zone}`, tone: 'ok' }
    return { text: 'Type or build a cron expression' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button icon={Copy} tone="copy" disabled={!expr.trim()} onclick={copy} title="Copy the expression (Alt+C)">Copy</Button>
    <IconButton icon={Eraser} tone="clear" box label="Clear" disabled={!expr} onclick={clear} />
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={expr} bind:field label="Cron expression" invalid={!!job.error} placeholder="*/15 2-6 * * 1-5">
      <div class="presets">
        {#each presets as p (p.expr)}
          <Chip selected={expr.trim() === p.expr} onclick={() => (expr = p.expr)}>{p.label}</Chip>
        {/each}
      </div>
    </LineInput>

    <div class="room">
      <div class="grid">
        <div class="col">
          <Pane title="Expression" grow={false}>
            {#snippet meta()}
              {#if dialect}<Badge tone="warn">{dialect}</Badge>
              {:else if job.error}<Badge tone="err">Not valid</Badge>
              {:else if job.result}<Badge tone="ok" icon={Check}>{tokens.length ? 'Valid · 5 fields' : 'Valid'}</Badge>{/if}
            {/snippet}
            <div class="expr">
              <ol class="cells" aria-label="The five fields">
                {#each cells as c, i (c.name)}
                  <li class="hued" style:--tool={hueVar(fieldHues[i])}>
                    <button type="button" class="cell" class:bad={c.bad} class:empty={!c.text} disabled={!c.tok} onclick={() => pick(c.tok)} title={c.tok ? 'Select it in the expression' : undefined}>
                      <code>{c.text || '·'}</code>
                    </button>
                    <span class="name">{c.name}</span>
                    <span class="meaning">{c.meaning}</span>
                  </li>
                {/each}
              </ol>
              {#if job.error}
                <ErrorBanner error={job.error} />
              {/if}
              {#if job.result}
                {@const r = job.result}
                <Card hue class="said">
                  <Tile icon={Calendar} solid />
                  <p class="desc">{r.description}</p>
                </Card>
                {#if r.standard}<p class="std">{expr.trim()} is <code>{r.standard}</code></p>{/if}
                {#each r.notes ?? [] as n (n)}
                  <p class="warnline"><TriangleAlert size={14} /> {n}</p>
                {/each}
                {#each r.skipped as s (s.wall)}
                  <p class="warnline"><TriangleAlert size={14} /> {s.wall} doesn't happen in {r.zone}: the clocks jump over it, so that run is skipped.</p>
                {/each}
              {:else if !job.error}
                <p class="std">Type an expression, pick a preset or build one. Standard 5-field cron and @daily-style shortcuts; a CRON_TZ= prefix sets the zone.</p>
              {/if}
            </div>
          </Pane>

          <Pane title="When it fires in a week">
            {#snippet meta()}{#if fires}{fires.runs} {fires.runs === 1 ? 'run' : 'runs'} · each cell is one hour{/if}{/snippet}
            {#snippet actions()}{#if job.result}<span class="dim">Times in {job.result.zone}</span>{/if}{/snippet}
            {#if fires}
              <div class="week" role="table" aria-label="Hours it runs in, the week of the next run">
                <div class="wrow head" role="row">
                  <span role="columnheader"></span>
                  {#each hourLabels as h (h)}<span class="hr" role="columnheader">{h}</span>{/each}
                </div>
                {#each fires.days as d (d.label)}
                  <div class="wrow" role="row">
                    <span class="wday" role="rowheader">{d.label}</span>
                    {#each d.hours as on, h (h)}
                      <span class="wcell" class:on role="cell" title="{d.label}, {hourLabels[h]}:00{on ? ': runs' : ''}" aria-label={on ? 'runs' : 'no runs'}></span>
                    {/each}
                  </div>
                {/each}
              </div>
            {:else}
              <p class="note pad">{job.result ? 'Never: no date matches this schedule (such as 30 February).' : 'The hours it runs in, the week of its next run, appear here.'}</p>
            {/if}
          </Pane>
        </div>

        <div class="col side">
          <Pane title="Next runs" grow={false}>
            {#snippet actions()}
              <IconButton icon={Copy} tone="copy" size="sm" label="Copy next runs" disabled={!runs.length} onclick={copyRuns} />
            {/snippet}
            {#if !job.result}
              <p class="note pad">The next 10 runs appear here.</p>
            {:else if !runs.length}
              <p class="note pad">Never: no date matches this schedule.</p>
            {:else}
              <ol class="runs">
                {#each runs as run, i (run.iso)}
                  <li class:first={i === 0}>
                    <span class="pip" aria-hidden="true"></span>
                    <span class="at">{run.day} · {run.time}</span>
                    <span class="rel">{relative(run.iso)}</span>
                  </li>
                {/each}
              </ol>
            {/if}
          </Pane>

          <Pane title="Build">
            {#snippet lead()}<Tile icon={Wand} size="sm" />{/snippet}
            <section class="build" aria-label="Build an expression">
              <div class="group">
                <span class="lbl">Repeat</span>
                <SegmentedControl
                  label="Repeat"
                  soft
                  bind:value={f.kind}
                  onchange={build}
                  options={[
                    { value: 'minutes', label: 'Minutes' },
                    { value: 'hourly', label: 'Hourly' },
                    { value: 'daily', label: 'Daily' },
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'monthly', label: 'Monthly' },
                  ]}
                />
              </div>
              {#if f.kind === 'weekly'}
                <div class="group">
                  <span class="lbl">On these days</span>
                  <div class="toggles" role="group" aria-label="Days of the week">
                    {#each week as [d, name] (d)}
                      <Chip pressed={f.days.includes(d)} onclick={() => toggleDay(d)}>{name}</Chip>
                    {/each}
                  </div>
                  {#if !f.days.length}<p class="note">Choose at least one day.</p>{/if}
                </div>
              {/if}
              <div class="group">
                <span class="lbl">{f.kind === 'minutes' || f.kind === 'hourly' ? 'Every' : 'When'}</span>
                <div class="line">
                  {#if f.kind === 'minutes'}
                    <Select label="Minutes" bind:value={f.minutes} onchange={build} items={steps(['1', '2', '5', '10', '15', '20', '30'], f.minutes).map((v) => ({ value: v, label: v }))} />
                    <span>minutes</span>
                  {:else if f.kind === 'hourly'}
                    <Select label="Hours" bind:value={f.hours} onchange={build} items={steps(['1', '2', '3', '4', '6', '8', '12'], f.hours).map((v) => ({ value: v, label: v === '1' ? 'hour' : v + ' hours' }))} />
                    <span>at minute</span>
                    <input class="num" type="number" min="0" max="59" bind:value={f.minute} oninput={build} aria-label="Minute" />
                  {:else}
                    {#if f.kind === 'monthly'}
                      <span>On day</span>
                      <input class="num" type="number" min="1" max="31" bind:value={f.day} oninput={build} aria-label="Day of month" />
                    {/if}
                    <span>at</span>
                    <input class="time" type="time" bind:value={f.time} oninput={build} aria-label="Time" />
                  {/if}
                </div>
                {#if f.kind === 'monthly' && f.day > 28}<p class="note">Months without day {f.day} are skipped.</p>{/if}
              </div>
              <div class="group">
                <span class="lbl">Months</span>
                <div class="toggles" role="group" aria-label="Months">
                  <Chip pressed={!f.months.length} onclick={() => setMonths([])}>Every month</Chip>
                  {#each monthNames as name, i (name)}
                    <Chip pressed={f.months.includes(i + 1)} onclick={() => toggleMonth(i + 1)}>{name}</Chip>
                  {/each}
                </div>
              </div>
              <div class="group">
                <span class="lbl">Runs in time zone</span>
                <ZonePicker bind:value={zones.cron} label="Runs in time zone" />
              </div>
              {#if job.result && !fits}
                <p class="note">This expression says more than the form can; edit it above, or pick a choice here to start over.</p>
              {/if}
            </section>
          </Pane>
        </div>
      </div>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .room {
    flex: 1;
    min-height: 0;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(300px, 380px);
    gap: var(--s-3);
  }
  .col {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  @container (max-width: 860px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: max-content;
    }
    .col > :global(*) {
      flex: none;
    }
  }
  .expr {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-4);
  }
  /* The five fields, one cell each, so it is clear which number is which
     however wide each one is. Each field keeps its colour. */
  .cells {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: var(--s-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cells li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
    text-align: center;
    min-width: 0;
  }
  .cell {
    width: 100%;
    min-height: calc(var(--control-h) * 2);
    display: grid;
    place-items: center;
    padding: var(--s-2) var(--s-1);
    background: var(--tool-accent-soft);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-lg);
  }
  .cell:not(:disabled):hover {
    border-color: var(--tool-accent);
  }
  .cell:disabled {
    cursor: default;
  }
  .cell.bad {
    border-color: var(--err);
    background: var(--err-soft);
  }
  .cell code {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-medium);
    color: var(--tool-accent);
    overflow-wrap: anywhere;
  }
  .cell.bad code {
    color: var(--err);
  }
  .cell.empty code {
    color: var(--fg-2);
  }
  .name {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .meaning {
    font-size: var(--fs-sm);
    color: var(--fg-1);
    overflow-wrap: anywhere;
  }
  .expr :global(.said) {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .desc {
    margin: 0;
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .std {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .warnline {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--warn);
  }
  .warnline :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .dim {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  /* A week of hours: a filled cell is an hour with at least one run. */
  .week {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: var(--s-3) var(--s-4);
  }
  .wrow {
    display: grid;
    grid-template-columns: 52px repeat(24, minmax(0, 1fr));
    gap: 3px;
    align-items: center;
  }
  .hr {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    text-align: center;
  }
  .wday {
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
    white-space: nowrap;
  }
  .wcell {
    height: var(--s-5);
    border-radius: var(--r-sm);
    background: var(--bg-3);
  }
  .wcell.on {
    background: var(--tool-accent);
  }
  @container (max-width: 560px) {
    .hr:nth-child(odd) {
      visibility: hidden;
    }
  }
  .runs {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .runs li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .runs li:last-child {
    border-bottom: none;
  }
  .runs li.first {
    background: var(--tool-accent-soft);
  }
  .pip {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: var(--r-full);
    background: var(--tool-accent);
  }
  .at {
    font-family: var(--font-mono);
    color: var(--fg-0);
  }
  .rel {
    margin-left: auto;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .build {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    padding: var(--s-3) var(--s-4) var(--s-4);
  }
  .group {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-2);
  }
  .lbl {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    font-size: var(--fs-md);
    color: var(--fg-1);
  }
  input {
    font-family: var(--font-mono);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-sm);
  }
  input:focus {
    outline: none;
    border-color: var(--accent);
  }
  .num,
  .time {
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
  }
  .num {
    width: 64px;
  }
  .time {
    color-scheme: dark light;
  }
  .toggles {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .note.pad {
    padding: var(--s-3) var(--s-4);
  }
  @container (max-width: 560px) {
    .cells {
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    }
  }
</style>
