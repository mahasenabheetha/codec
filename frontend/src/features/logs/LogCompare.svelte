<script lang="ts">
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import ClipboardCopy from '@lucide/svelte/icons/clipboard-copy'
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import FileText from '@lucide/svelte/icons/file-text'
  import GitCompareArrows from '@lucide/svelte/icons/git-compare-arrows'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { LogDiffItem, LogRow, LogSourceDiff } from '../../lib/api/logs'
  import { hueVar, type Hue } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { count, formatSpan, formatStamp, formatTime } from './format'
  import { maskSecrets } from './mask'
  import { logTabs, prefs, useViewer, type LogViewer } from './viewer.svelte'

  // This run beside another tab's: the first entry where they part, the
  // messages only one of them logged, the ones logged much more or less
  // often, and each source's time. Messages are matched with their
  // numbers, IDs and times masked (decision 88). Any item opens its
  // entry in either tab. This run is drawn in the tool's colour, the
  // other in cyan.
  interface Props {
    onjump: (i: number) => void // in this tab
  }

  let { onjump }: Props = $props()
  const viewer = useViewer()

  const c = $derived(viewer.compare!)
  const d = $derived(c.diff)
  const other = $derived(c.other)
  const open = $derived(logTabs.list.includes(other) && !!other.opened)
  const name = $derived(open ? other.title : c.name)
  const otherHue = hueVar('cyan')
  const sourceHues: Hue[] = ['indigo', 'cyan', 'teal', 'violet', 'pink', 'peach', 'orchid']
  const levelBadge: Record<string, 'err' | 'warn' | 'info' | 'neutral'> = { fatal: 'err', error: 'err', warn: 'warn', info: 'info' }

  type List = 'new' | 'missing' | 'changed' | 'sources'
  let list = $state<List | null>(null)
  const lists = $derived(
    d
      ? ([
          { value: 'new', label: 'New here', count: (d.new?.length ?? 0) + d.more[0], title: 'Messages only this run logged' },
          { value: 'missing', label: 'Missing here', count: (d.missing?.length ?? 0) + d.more[1], title: 'Messages only the other run logged: a step that didn’t happen' },
          { value: 'changed', label: 'More or less often', count: (d.changed?.length ?? 0) + d.more[2], title: 'In both runs, logged at least half as often again, or a third less' },
          ...(d.sources?.length ? [{ value: 'sources', label: 'Sources', count: d.sources.length, title: 'Each pod, container or file in both runs' }] : []),
        ] as { value: List; label: string; count: number; title: string }[])
      : [],
  )
  // The first list with something in it, until one is picked.
  const shown = $derived.by<List>(() => {
    if (list) return list
    if (!d) return 'new'
    if (d.new?.length) return 'new'
    if (d.missing?.length) return 'missing'
    if (d.changed?.length) return 'changed'
    return d.sources?.length ? 'sources' : 'new'
  })
  const items = $derived<LogDiffItem[]>((shown === 'new' ? d?.new : shown === 'missing' ? d?.missing : shown === 'changed' ? d?.changed : null) ?? [])
  const left = $derived(d ? (shown === 'new' ? d.more[0] : shown === 'missing' ? d.more[1] : shown === 'changed' ? d.more[2] : 0) : 0)
  const same = $derived(!!d && !d.new?.length && !d.missing?.length && !d.changed?.length && d.first[0] < 0 && d.first[1] < 0)

  const startOf = (v: LogViewer) => {
    const f = v.opened?.summary.from
    return f ? new Date(f).getTime() : 0
  }
  const when = (r: LogRow, v: LogViewer) => formatTime(r.time, prefs.time.value, startOf(v), false)
  const took = (s: number) => (s > 0 ? formatSpan(s * 1000) : '—')

  /** Show entry i of the other run, in its tab. */
  function there(i: number) {
    if (!open || i < 0) return
    other.want = i
    logTabs.select(other)
  }

  /** A source that took much longer here: half as long again, and 2 s more. */
  const slower = (s: LogSourceDiff) => s.first[0] >= 0 && s.first[1] >= 0 && s.seconds[0] >= s.seconds[1] * 1.5 && s.seconds[0] - s.seconds[1] >= 2
  const faster = (s: LogSourceDiff) => s.first[0] >= 0 && s.first[1] >= 0 && s.seconds[1] >= s.seconds[0] * 1.5 && s.seconds[1] - s.seconds[0] >= 2
  const longestSource = $derived(Math.max(1, ...(d?.sources ?? []).flatMap((s) => s.seconds)))

  const plural = (n: number, one: string, many = one + 's') => `${count(n)} ${n === 1 ? one : many}`

  // The runs side by side, each number with its difference: errors and
  // warnings in their colours when this run has more, ok when fewer.
  type Metric = { label: string; a: number; b: number; show: (n: number) => string; delta: string; tone: 'ok' | 'warn' | 'err' | 'neutral'; title?: string }
  const metrics = $derived.by((): Metric[] => {
    if (!d) return []
    const [x, y] = d.runs
    const m = (label: string, a: number, b: number, worse: 'warn' | 'err' | 'neutral', show = count, title?: string): Metric => ({
      label,
      a,
      b,
      show,
      title,
      delta: a === b ? '' : a > b ? `+${show(a - b)}` : `−${show(b - a)}`,
      tone: a === b || worse === 'neutral' ? 'neutral' : a > b ? worse : 'ok',
    })
    // A run with no times took an unknown while, not none: no difference.
    const unknown = (x: Metric): Metric => ({ ...x, delta: '', tone: 'neutral' })
    return [
      m('Entries', x.entries, y.entries, 'neutral'),
      m('Errors', x.errors, y.errors, 'err'),
      m('Warnings', x.warnings, y.warnings, 'warn'),
      m('Messages', x.messages, y.messages, 'neutral', count, 'Different messages, with numbers, IDs and times masked'),
      ...(x.seconds > 0 || y.seconds > 0 ? [x.seconds > 0 && y.seconds > 0 ? m('Took', x.seconds, y.seconds, 'warn', (s: number) => took(s)) : unknown(m('Took', x.seconds, y.seconds, 'warn', (s: number) => took(s)))] : []),
    ]
  })

  // The comparison in a few lines, for a ticket or a chat (secrets masked).
  function report(): string {
    if (!d) return ''
    const mode = prefs.time.value === 'utc' ? 'utc' : 'local'
    const run = (k: 0 | 1) => {
      const r = d.runs[k]
      return `${plural(r.entries, 'entry', 'entries')}, ${plural(r.errors, 'error')}, ${plural(r.warnings, 'warning')}${r.seconds > 0 ? `, took ${took(r.seconds)}` : ''}`
    }
    const out = [`Compared ${viewer.title} with ${name}`, `This run: ${run(0)}`, `Other run: ${run(1)}`, '']
    const f = d.firstRows[0]
    if (f) out.push(`First difference: ${[formatStamp(f.time, mode), (f.level ?? '').toUpperCase(), (f.message || f.error || '').split('\n')[0]].filter(Boolean).join('  ')}`, '')
    const section = (title: string, xs: LogDiffItem[] | null, more: number, both = false) => {
      if (!xs?.length) return
      out.push(`${title} (${count(xs.length + more)}):`)
      for (const x of xs.slice(0, 20)) {
        const n = both ? `${count(x.count[0])}× here, ${count(x.count[1])}× there` : `${count(Math.max(x.count[0], x.count[1]))}×`
        out.push(`  ${n}  [${x.level || '-'}] ${x.sample}`)
      }
      if (xs.length + more > 20) out.push(`  … and ${count(xs.length + more - 20)} more`)
      out.push('')
    }
    section('New in this run', d.new, d.more[0])
    section('Missing from this run', d.missing, d.more[1])
    section('Logged more or less often', d.changed, d.more[2], true)
    const notable = (d.sources ?? []).filter((s) => slower(s) || s.first[0] < 0 || s.first[1] < 0)
    if (notable.length) {
      out.push('Sources:')
      for (const s of notable) {
        if (s.first[0] < 0) out.push(`  ${s.name[1]}: only in the other run`)
        else if (s.first[1] < 0) out.push(`  ${s.name[0]}: only in this run`)
        else out.push(`  ${s.name[0]}: took ${took(s.seconds[0])}, ${took(s.seconds[1])} in the other`)
      }
    }
    return out.join('\n').trimEnd() + '\n'
  }

  function copy() {
    const m = maskSecrets(report())
    copyText(m.text, `Comparison${m.masked ? ` (${m.masked} secret${m.masked === 1 ? '' : 's'} masked)` : ''}`)
  }
</script>

{#snippet pair(a: number, b: number, max: number)}
  <span class="pair">
    <span class="bar"><i style:width="{Math.max((a / Math.max(max, 1)) * 100, a ? 3 : 0)}%"></i></span>
    <span class="bar other"><i style:width="{Math.max((b / Math.max(max, 1)) * 100, b ? 3 : 0)}%"></i></span>
  </span>
{/snippet}

{#snippet first(r: LogRow | null, v: LogViewer, mine: boolean)}
  <Card hue class="first {mine ? '' : 'hued'}" style={mine ? undefined : `--tool: ${otherHue}`}>
    <div class="first-h">
      <Badge tone="accent" solid>{mine ? 'This run' : 'Other run'}</Badge>
      {#if r}
        <span class="at">{when(r, v)} · entry {count(r.i + 1)}</span>
        {#if r.level}<Badge tone={levelBadge[r.level] ?? 'neutral'}>{r.level.toUpperCase()}</Badge>{/if}
      {/if}
    </div>
    {#if r}
      <p class="m">{(r.message || r.error || '').split('\n')[0]}</p>
      <div class="first-f">
        <span class="muted">{mine ? 'Not in the other run.' : 'Not in this run.'}</span>
        <span class="spacer"></span>
        {#if mine}
          <Button size="sm" tone="open" icon={ArrowRight} onclick={() => onjump(r.i)}>Show in Entries</Button>
        {:else}
          <Button size="sm" tone="open" icon={ExternalLink} disabled={!open} onclick={() => there(r.i)}>Open that tab</Button>
        {/if}
      </div>
    {:else}
      <p class="muted">{mine ? 'Logs nothing the other run doesn’t.' : 'Logs nothing this run doesn’t.'}</p>
    {/if}
  </Card>
{/snippet}

<div class="compare" style:--other={otherHue}>
  <div class="bar-h">
    <Tile icon={GitCompareArrows} solid />
    <div class="title">
      <span>This run compared with
        <button type="button" class="tablink hued" style:--tool={otherHue} disabled={!open} title="Go to its tab" onclick={() => open && logTabs.select(other)}>{name}</button></span>
      <span class="muted">Matched by message, with numbers, IDs and times masked</span>
    </div>
    <span class="spacer"></span>
    {#if d}<Button size="sm" icon={ClipboardCopy} tone="copy" onclick={copy}>Copy as text</Button>{/if}
    {#if open}<Button size="sm" icon={RefreshCw} tone="run" disabled={c.loading} onclick={() => viewer.compareWith(other)}>Compare again</Button>{/if}
    <Button size="sm" variant="ghost" icon={X} tone="clear" onclick={() => (viewer.compare = null)}>Stop comparing</Button>
  </div>

  {#if !open}
    <p class="note">The other tab was closed, so its entries can’t be shown.</p>
  {:else if viewer.compareStale}
    <p class="note">A log changed since this comparison (files added or removed): compare again for what it says now.</p>
  {/if}

  {#if c.loading}
    <p class="muted pad">Comparing…</p>
  {:else if c.error}
    <ErrorNote message={c.error} />
  {:else if d}
    <div class="metrics">
      {#each metrics as m (m.label)}
        <Card>
          <div class="metric-h">
            <span class="cap" title={m.title}>{m.label}</span>
            <span class="spacer"></span>
            {#if m.delta}<Badge tone={m.tone}>{m.delta}</Badge>{/if}
          </div>
          <div class="vs">
            <span class="who">This run</span>
            <span class="bar"><i style:width="{Math.max((m.a / Math.max(m.a, m.b, 1)) * 100, m.a ? 3 : 0)}%"></i></span>
            <span class="v">{m.show(m.a)}</span>
            <span class="who">Other run</span>
            <span class="bar other"><i style:width="{Math.max((m.b / Math.max(m.a, m.b, 1)) * 100, m.b ? 3 : 0)}%"></i></span>
            <span class="v">{m.show(m.b)}</span>
          </div>
        </Card>
      {/each}
    </div>

    {#if same}
      <EmptyState icon={CircleCheck} title="These runs log the same messages" description="With numbers, IDs and times masked, each message is in both, about as often." />
    {:else}
      <div class="split">
        <section class="firsts">
          <span class="cap">First difference</span>
          {@render first(d.firstRows[0], viewer, true)}
          {@render first(d.firstRows[1], other, false)}
        </section>

        <section class="pane">
          <div class="pane-h">
            <span class="cap">Differences</span>
            <SegmentedControl soft label="Differences" options={lists} value={shown} onchange={(v) => (list = v)} />
          </div>
          <div class="list">
            {#if shown === 'sources'}
              <div class="row src head"><span>Source</span><span>Entries</span><span>Errors</span><span>Took</span><span></span></div>
              {#each d.sources ?? [] as s, k (k)}
                {@const here = s.first[0] >= 0}
                <div class="row src">
                  <span class="who-src hued" style:--tool={hueVar(sourceHues[k % sourceHues.length])}>
                    <Tile icon={FileText} size="sm" />
                    <button type="button" class="text" disabled={!here && !open} title={here ? 'Its first entry, in this tab' : 'Its first entry, in the other tab'} onclick={() => (here ? onjump(s.first[0]) : there(s.first[1]))}>{s.name[0] || s.name[1]}</button>
                  </span>
                  <span class="num">{count(s.entries[0])} <span class="muted">/ {count(s.entries[1])}</span></span>
                  <span class="num" class:bad={s.errors[0] > s.errors[1]}>{count(s.errors[0])} <span class="muted">/ {count(s.errors[1])}</span></span>
                  <span class="took">
                    {@render pair(s.seconds[0], s.seconds[1], longestSource)}
                    <span class="num">{took(s.seconds[0])} <span class="muted">vs {took(s.seconds[1])}</span></span>
                  </span>
                  <span class="tag">
                    {#if !here}<Badge tone="info">Only in the other run</Badge>
                    {:else if s.first[1] < 0}<Badge>Only here</Badge>
                    {:else if slower(s)}<Badge tone="warn">Slower</Badge>
                    {:else if faster(s)}<Badge tone="ok">Faster</Badge>{/if}
                  </span>
                </div>
              {/each}
            {:else if !items.length}
              <p class="muted pad">
                {shown === 'new' ? 'Every message of this run is in the other too.' : shown === 'missing' ? 'Every message of the other run is in this one too.' : 'No message is logged much more or less often.'}
              </p>
            {:else}
              <div class="row head"><span>Level</span><span>Message</span><span>{shown === 'changed' ? 'Here / there' : 'Count'}</span><span></span></div>
              {#each items as x, k (k)}
                {@const mine = x.first[0] >= 0}
                <div class="row">
                  <span>{#if x.level}<Badge tone={levelBadge[x.level] ?? 'neutral'}>{x.level.toUpperCase()}</Badge>{/if}</span>
                  <button type="button" class="text" disabled={!mine && !open} title="Matched as: {x.text}" onclick={() => (mine ? onjump(x.first[0]) : there(x.first[1]))}>{x.sample}</button>
                  <span class="num">
                    {#if shown === 'changed'}{count(x.count[0])} <span class="muted">/ {count(x.count[1])}</span>{:else}{count(x.count[0] || x.count[1])}{/if}
                  </span>
                  <span class="go">
                    {#if x.first[0] >= 0}<Button size="sm" variant="ghost" tone="open" title="Its first entry, in this tab" onclick={() => onjump(x.first[0])}>Here</Button>{/if}
                    {#if x.first[1] >= 0}<Button size="sm" variant="ghost" tone="open" icon={ArrowRight} disabled={!open} title="Its first entry, in the other tab" onclick={() => there(x.first[1])}>There</Button>{/if}
                  </span>
                </div>
              {/each}
              {#if left}<p class="muted pad">… and {count(left)} more; errors and warnings come first.</p>{/if}
            {/if}
          </div>
          <div class="legend">
            <span class="sw"></span>This run
            <span class="sw other"></span>Other run
          </div>
        </section>
      </div>
    {/if}
  {/if}
</div>

<style>
  .compare {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-height: 0;
    overflow: auto;
  }
  .bar-h {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2) var(--s-3);
  }
  .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  .title .muted {
    font-size: var(--fs-xs);
    font-weight: var(--fw-regular);
  }
  .tablink {
    padding: 0;
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    color: var(--tool-ink);
    background: none;
    border: none;
  }
  .tablink:hover:not(:disabled) {
    text-decoration: underline;
  }
  .tablink:disabled {
    color: var(--fg-1);
  }
  .spacer {
    flex: 1;
  }
  .note {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    color: var(--warn);
    background: var(--warn-soft);
    border-radius: var(--r-md);
  }
  .pad {
    margin: 0;
    padding: var(--s-3) var(--s-4);
    font-size: var(--fs-sm);
  }
  .muted {
    color: var(--fg-2);
  }
  .bad {
    color: var(--err);
    font-weight: var(--fw-semibold);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--s-3);
  }
  .metrics :global(.card) {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3) var(--s-4);
  }
  .metric-h {
    display: flex;
    align-items: center;
  }
  .vs {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr) max-content;
    gap: var(--s-1) var(--s-2);
    align-items: center;
  }
  .who {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .v {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .bar {
    display: block;
    height: var(--s-2);
    overflow: hidden;
    background: var(--bg-3);
    border-radius: var(--r-full);
  }
  .bar i,
  .sw {
    display: block;
    height: 100%;
    background: var(--tool-accent);
    border-radius: var(--r-full);
  }
  /* The other run in its own colour; with tool colours off, grey beside
     this run's accent, so the two still tell apart. */
  .bar.other i,
  .sw.other {
    background: color-mix(in oklab, var(--other) var(--tint-tool), var(--fg-2));
  }

  .split {
    flex: 1 0 auto;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3);
    min-height: 0;
  }
  .firsts {
    flex: 0 1 400px;
    min-width: 300px;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .firsts :global(.card) {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3) var(--s-4);
  }
  .first-h,
  .first-f {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
  }
  .at {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .m {
    margin: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .first-f .muted,
  .firsts p.muted {
    margin: 0;
    font-size: var(--fs-xs);
  }

  .pane {
    flex: 1 1 520px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 240px;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .pane-h {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2) var(--s-3);
    padding: var(--s-2) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .row {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) 100px auto;
    gap: var(--s-3);
    align-items: center;
    min-height: calc(var(--control-h) + var(--s-1));
    padding: 0 var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .row.src {
    grid-template-columns: minmax(0, 1fr) 100px 80px minmax(160px, 220px) 150px;
  }
  .row:not(.head):hover {
    background: var(--bg-3);
  }
  .head {
    min-height: 0;
    padding-block: var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .who-src {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }
  .text {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
  }
  .text:hover:not(:disabled) {
    text-decoration: underline;
  }
  .num {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .took {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .pair {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .pair .bar {
    height: var(--s-1);
  }
  .go {
    display: flex;
    gap: var(--s-1);
  }
  .tag {
    text-align: right;
  }
  .legend {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    border-top: 1px solid var(--border);
  }
  .sw {
    width: var(--s-2);
    height: var(--s-2);
    margin-left: var(--s-2);
    border-radius: var(--r-full);
  }
  .sw:first-child {
    margin-left: 0;
  }
</style>
