<script lang="ts">
  import { untrack } from 'svelte'
  import Code from '@lucide/svelte/icons/code'
  import Copy from '@lucide/svelte/icons/copy'
  import Info from '@lucide/svelte/icons/info'
  import TimerReset from '@lucide/svelte/icons/timer-reset'
  import Button from '../../lib/components/Button.svelte'
  import Chip from '../../lib/components/Chip.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { formatsAt, type TimeFormat, type TimePattern } from '../../lib/api/time'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import ValueRows from '../shared/ValueRows.svelte'
  import { TextJob } from '../shared/job.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import ZonePicker from './ZonePicker.svelte'
  import { formatParts, isCode, type Part } from './formatParts'
  import { zones } from './zone.svelte'

  // One moment in every standard format, and how each language writes
  // the common shapes. Shares its zone with the Timestamp tab.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const job = new TextJob<{ instant: string; formats: TimeFormat[]; patterns: TimePattern[] }>()
  let field = $state<HTMLInputElement>()
  let shape = $state('')

  const call = () => {
    const input = job.input
    const zone = zones.timestamp
    return () => formatsAt(input, zone)
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c, 150))
  })

  const langs = [
    { key: 'go', name: 'Go', api: 'time.Format' },
    { key: 'java', name: 'Java', api: 'DateTimeFormatter' },
    { key: 'python', name: 'Python', api: 'strftime' },
    { key: 'dotnet', name: '.NET', api: 'ToString' },
    { key: 'js', name: 'JavaScript', api: 'Date' },
  ] as const

  // One colour per part in every language. A fraction reads with its
  // second and AM/PM with its hour, so they share their colours.
  const partHue: Record<Part, Hue> = {
    year: 'indigo', month: 'violet', day: 'orchid', weekday: 'pink', hour: 'peach',
    ampm: 'peach', minute: 'lime', second: 'teal', fraction: 'teal', zone: 'cyan',
  }
  const partName: Record<Part, string> = {
    year: 'Year', month: 'Month', day: 'Day', weekday: 'Weekday', hour: 'Hour',
    ampm: 'AM/PM', minute: 'Minute', second: 'Second', fraction: 'Fraction', zone: 'Zone',
  }
  const partOrder = Object.keys(partHue) as Part[]

  const pattern = $derived(job.result?.patterns.find((p) => p.name === shape) ?? job.result?.patterns[0])
  const rows = $derived(pattern ? langs.map((l) => ({ ...l, value: pattern[l.key], tokens: formatParts(l.key, pattern[l.key]) })) : [])
  const used = $derived(partOrder.filter((p) => rows.some((r) => r.tokens.some((t) => t.part === p))))

  function now() {
    job.input = ''
    job.run(call())
  }
  function clear() {
    job.input = ''
    field?.focus()
  }

  toolShortcuts(() => active, { run: () => job.run(call()), copy: () => job.result && copyText(job.result.formats[0].value, 'RFC 3339'), clear })
  toolStatus(() => active, () => {
    if (job.error) return { text: job.error.message, tone: 'err' }
    if (job.result) return { text: `${job.input.trim() ? 'The time given' : 'Now'} in ${zones.timestamp}`, tone: 'ok' }
    return { text: 'Ready' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" icon={TimerReset} onclick={now} title="The current time">Now</Button>
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={job.input} bind:field label="Time" invalid={!!job.error} onclear={clear} placeholder="Empty for now, an epoch number, 14:00, or a date in any format">
      {#if !job.result}<p class="hint">Any timestamp or date the Timestamp tab reads; a bare time is today. Empty is now.</p>{/if}
    </LineInput>
    {#if job.error}
      <ErrorBanner error={job.error} />
    {/if}
    {#if job.result && pattern}
      <div class="room">
        <div class="grid">
          <Pane title="Written as">
            {#snippet meta()}{job.result!.formats.length} formats{/snippet}
            {#snippet actions()}<ZonePicker bind:value={zones.timestamp} label="Show times in" />{/snippet}
            <ValueRows rows={job.result.formats.map((f) => ({ label: f.name, value: f.value }))} />
          </Pane>
          <Pane title="Format strings">
            {#snippet meta()}{job.result!.patterns.length} shapes{/snippet}
            <div class="strings">
              <div class="shapes" role="group" aria-label="Shape">
                {#each job.result.patterns as p (p.name)}
                  <Chip selected={p.name === pattern.name} onclick={() => (shape = p.name)}>{p.name}</Chip>
                {/each}
              </div>
              <div class="example">
                <span class="cap">Writes</span>
                <code>{pattern.example}</code>
              </div>
              <div class="key" aria-label="Key">
                <span class="cap">Key</span>
                {#each used as p (p)}
                  <span class="part hued" style:--tool={hueVar(partHue[p])}><span class="sw" aria-hidden="true"></span>{partName[p]}</span>
                {/each}
              </div>
              <div class="langs">
                {#each rows as r (r.key)}
                  <div class="lang">
                    <Tile icon={Code} size="sm" />
                    <div class="who">
                      <span class="name">{r.name}</span>
                      <span class="api">{r.api}</span>
                    </div>
                    <code class="fmt" class:plain={isCode(r.key, r.value)}>
                      {#each r.tokens as t, i (i)}
                        {#if t.part}<span class="tok hued" style:--tool={hueVar(partHue[t.part])} title={partName[t.part]}>{t.text}</span>{:else}<span class="lit">{t.text}</span>{/if}
                      {/each}
                    </code>
                    <IconButton icon={Copy} tone="copy" size="sm" label="Copy the {r.name} format" onclick={() => copyText(r.value, `${r.name} format`)} />
                  </div>
                {/each}
              </div>
              {#if pattern.note}<p class="note">{pattern.note}</p>{/if}
              <p class="info"><Info size={14} aria-hidden="true" />Each part has one colour in every language, so you can see that Go's 01 is Java's MM and Python's %m.</p>
            </div>
          </Pane>
        </div>
      </div>
    {/if}
  {/snippet}
</ToolLayout>

<style>
  .hint {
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
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(300px, 420px) minmax(0, 1fr);
    gap: var(--s-3);
  }
  @container (max-width: 820px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: max-content;
    }
  }
  .strings {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
  }
  .shapes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .example {
    display: flex;
    align-items: baseline;
    gap: var(--s-2);
    min-width: 0;
  }
  .example code {
    font-size: var(--fs-lg);
    color: var(--fg-0);
    overflow-wrap: anywhere;
  }
  .key {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-3);
  }
  .part {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .sw {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .langs {
    display: grid;
    grid-template-columns: max-content max-content minmax(0, 1fr) max-content;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--bg-1);
  }
  .lang {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .lang:last-child {
    border-bottom: none;
  }
  .who {
    display: flex;
    flex-direction: column;
  }
  .name {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .api {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .fmt {
    font-size: var(--fs-md);
    line-height: var(--lh-code);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .tok {
    padding: 2px var(--s-1);
    border-radius: var(--r-sm);
    color: var(--tool-accent);
    background: var(--tool-accent-soft);
  }
  .lit {
    color: var(--fg-2);
    white-space: pre-wrap;
  }
  .plain .lit {
    color: var(--fg-1);
  }
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--warn);
  }
  .info {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
</style>
