<script lang="ts">
  import Check from '@lucide/svelte/icons/check'
  import Copy from '@lucide/svelte/icons/copy'
  import Flag from '@lucide/svelte/icons/flag'
  import Hourglass from '@lucide/svelte/icons/hourglass'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Select from '../../lib/components/Select.svelte'
  import type { ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import { clock, compact, endsAt, fromParts, goDuration, inUnits, iso, parseDuration, split, timeSpan, words, type Duration, type DurationKind, type DurationUnit } from './duration'

  // Durations (3.13.0): a length of time written any common way, shown
  // in every unit and format, and when it ends if it starts now. All in
  // the browser; nothing is kept.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  let input = $state('')
  let unit = $state<DurationUnit>('s')
  let field = $state<HTMLInputElement>()

  const units: { value: DurationUnit; label: string; selectedLabel: string }[] = [
    { value: 'ms', label: 'Milliseconds', selectedLabel: 'ms' },
    { value: 's', label: 'Seconds', selectedLabel: 'seconds' },
    { value: 'min', label: 'Minutes', selectedLabel: 'minutes' },
    { value: 'h', label: 'Hours', selectedLabel: 'hours' },
    { value: 'd', label: 'Days', selectedLabel: 'days' },
  ]
  const unitWord: Record<DurationUnit, string> = { ms: 'milliseconds', s: 'seconds', min: 'minutes', h: 'hours', d: 'days' }

  const read = $derived.by((): { d: Duration | null; error: string } => {
    try {
      return { d: parseDuration(input, unit), error: '' }
    } catch (e) {
      return { d: null, error: e instanceof Error ? e.message : String(e) }
    }
  })
  const d = $derived(read.d)

  const kindLabel = $derived<Record<DurationKind, string>>({
    number: `In ${unitWord[unit]}`,
    clock: 'Clock time',
    iso: 'ISO 8601',
    units: 'With units',
  })

  // "Ends at" moves with the clock while the tab is in view.
  let now = $state(Date.now())
  $effect(() => {
    if (!active) return
    now = Date.now()
    const id = setInterval(() => (now = Date.now()), 15_000)
    return () => clearInterval(id)
  })

  const parts = $derived(d ? split(d.ms) : null)
  const formats = $derived(
    d
      ? [
          { label: 'In words', value: words(d.ms) },
          { label: 'Short', value: compact(d.ms) },
          { label: 'Clock', value: clock(d.ms) },
          { label: 'Go, Kubernetes', value: goDuration(d.ms) },
          { label: 'ISO 8601', value: iso(d.ms) },
          { label: '.NET TimeSpan', value: timeSpan(d.ms) },
        ]
      : [],
  )
  const rows = $derived(d ? inUnits(d.ms) : [])
  const ends = $derived(d ? endsAt(d.ms, now) : '')

  // The parts fields write the input, so the two never disagree.
  const fields = [
    { key: 'd', label: 'Days' },
    { key: 'h', label: 'Hours' },
    { key: 'm', label: 'Minutes' },
    { key: 's', label: 'Seconds' },
  ] as const
  function setPart(key: 'd' | 'h' | 'm' | 's', v: number) {
    const p = parts ?? { d: 0, h: 0, m: 0, s: 0 }
    input = fromParts({ ...p, [key]: Number.isFinite(v) && v > 0 ? v : 0 })
  }

  const examples = ['5400', '90m', '1h30m', '1:30:00', 'PT1H30M', '2d 4h']
  function example(t: string) {
    input = t
    field?.focus()
  }
  function clear() {
    input = ''
    field?.focus()
  }
  const copy = () => copyText(d ? rows[1].value : '', 'Seconds')

  // Run: work out "ends at" again from this moment.
  toolShortcuts(() => active, { run: () => (now = Date.now()), copy, clear })
  toolStatus(() => active, () => {
    if (read.error) return { text: 'Not a duration', tone: 'err' }
    if (d) return { text: `${words(d.ms)} · ends ${ends}`, tone: 'ok' }
    return { text: 'Ready' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={input} bind:field label="Duration" invalid={!!read.error} onclear={clear} placeholder="5400, 90m, 1h30m, 1:30:00, PT1H30M or 2d 4h">
      {#snippet actions()}
        {#if d}<Badge tone="accent" solid icon={Check}>{kindLabel[d.kind]}</Badge>{/if}
      {/snippet}
      <div class="under">
        <span class="lbl">A number alone is in</span>
        <div class="unit"><Select items={units} bind:value={unit} label="A number alone is in" /></div>
        <span class="sep" aria-hidden="true"></span>
        <span class="lbl">or by parts</span>
        <div class="parts">
          {#each fields as f (f.key)}
            <label class="part">
              <input
                type="number"
                min="0"
                step={f.key === 's' ? 'any' : '1'}
                value={parts ? parts[f.key] : ''}
                placeholder="0"
                aria-label={f.label}
                oninput={(e) => setPart(f.key, e.currentTarget.valueAsNumber)}
              />
              <span>{f.label}</span>
            </label>
          {/each}
        </div>
      </div>
    </LineInput>
    {#if read.error}
      <ErrorBanner error={{ message: read.error }} />
    {/if}
    {#if d}
      <div class="room">
        <div class="grid">
          <div class="main">
            <Card tag="section" hue class="hero">
              <span class="cap">Duration</span>
              <span class="said">{words(d.ms)}</span>
              <div class="facts">
                {#if ends}<Badge icon={Flag}>Ends {ends} if started now</Badge>{/if}
                <Badge>{rows[1].value} s</Badge>
              </div>
            </Card>
            <Pane title="As a format">
              <dl class="rows">
                {#each formats as r (r.label)}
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
            <Pane title="In every unit">
              <dl class="rows">
                {#each rows as r (r.unit)}
                  <div class="row">
                    <dt>{r.label}</dt>
                    <dd>
                      <code>{r.value}</code>
                      <IconButton icon={Copy} tone="copy" label="Copy {r.label.toLowerCase()}" size="sm" onclick={() => copyText(r.value, r.label)} />
                    </dd>
                  </div>
                {/each}
              </dl>
            </Pane>
          </aside>
        </div>
      </div>
    {:else if !read.error}
      <Pane title="Duration" grow={false}>
        <EmptyState icon={Hourglass} title="The duration appears here" description="In seconds, minutes, hours, days and weeks; as a clock, Go, ISO 8601 and .NET; and when it ends if it starts now. 1:30 reads as 1 hour 30 minutes.">
          <div class="examples">
            {#each examples as t (t)}<Button size="sm" onclick={() => example(t)}>{t}</Button>{/each}
          </div>
        </EmptyState>
      </Pane>
    {/if}
  {/snippet}
</ToolLayout>

<style>
  .under {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2) var(--s-3);
  }
  .lbl {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .unit {
    width: 130px;
  }
  .sep {
    width: 1px;
    height: 20px;
    background: var(--border);
  }
  .parts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .part {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .part input {
    width: 72px;
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .part input:focus {
    outline: none;
    border-color: var(--tool-accent);
  }
  .examples {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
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
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 380px);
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
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-5) var(--s-6);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .said {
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
  .rows {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(110px, 160px) minmax(0, 1fr);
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
</style>
