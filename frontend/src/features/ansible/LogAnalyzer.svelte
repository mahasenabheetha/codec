<script lang="ts">
  import { tick } from 'svelte'
  import CircleAlert from '@lucide/svelte/icons/circle-alert'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleDashed from '@lucide/svelte/icons/circle-dashed'
  import CircleDot from '@lucide/svelte/icons/circle-dot'
  import CircleMinus from '@lucide/svelte/icons/circle-minus'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import LifeBuoy from '@lucide/svelte/icons/life-buoy'
  import ScrollText from '@lucide/svelte/icons/scroll-text'
  import SquareTerminal from '@lucide/svelte/icons/square-terminal'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Badge from '../../lib/components/Badge.svelte'
  import Card from '../../lib/components/Card.svelte'
  import SearchInput from '../../lib/components/SearchInput.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { LogAnalysis, LogRecap } from '../../lib/api/ansiblelog'
  import LogDetail from './LogDetail.svelte'
  import { duration, taskShown, type LogFilter, type LogSelection, type LogState } from './log.svelte'

  // A whole log: the summary on top, an outline (runs, plays, tasks
  // and the output between them) beside or above the selection. The
  // outline is windowed: only rows in view are drawn.
  let { analysis, logs }: { analysis: LogAnalysis; logs: LogState } = $props()

  const s = $derived(analysis.summary)
  const bad = $derived(s.failed + s.unreachable > 0 || analysis.blocks.some((b) => b.run && (b.run.status === 'failed' || b.run.status === 'unfinished')))
  const verdictTone = $derived(bad ? 'err' : s.verdict ? 'warn' : s.runs ? 'ok' : 'neutral')
  const headline = $derived(
    !s.runs ? 'No Ansible run found' : bad ? (s.failed + s.unreachable ? 'Failed' : 'Stopped early') : s.verdict ? 'Ansible succeeded' : 'Succeeded',
  )

  type Row =
    | { type: 'other'; block: number }
    | { type: 'run'; block: number; n: number }
    | { type: 'play'; block: number; play: number }
    | { type: 'task'; block: number; play: number; task: number }

  // The outline, filtered: a play or run shows when any task in it does.
  const rows = $derived.by(() => {
    const out: Row[] = []
    const { filter, host, query } = logs
    const narrowed = filter !== 'all' || !!host || !!query.trim()
    let n = 0
    analysis.blocks.forEach((b, bi) => {
      if (!b.run) {
        if (!narrowed || (filter === 'failed' && (b.errors ?? 0) > 0 && !host && !query.trim())) out.push({ type: 'other', block: bi })
        return
      }
      n++
      const runAt = out.length
      out.push({ type: 'run', block: bi, n })
      let any = false
      b.run.plays.forEach((p, pi) => {
        const playAt = out.length
        let shown = 0
        if (b.run!.plays.length > 1 || p.name) out.push({ type: 'play', block: bi, play: pi })
        p.tasks.forEach((t, ti) => {
          if (taskShown(t, filter, host, query)) {
            out.push({ type: 'task', block: bi, play: pi, task: ti })
            shown++
          }
        })
        if (!shown && narrowed) out.length = playAt
        any ||= shown > 0
      })
      if (!any && narrowed) out.length = runAt
    })
    return out
  })

  // --- windowing ---
  const ROW = 36
  let list = $state<HTMLDivElement>()
  let scrollTop = $state(0)
  let height = $state(400)
  const first = $derived(Math.max(0, Math.floor(scrollTop / ROW) - 8))
  const last = $derived(Math.min(rows.length, Math.ceil((scrollTop + height) / ROW) + 8))

  const isSel = (r: Row, sel: LogSelection) =>
    !!sel &&
    r.block === sel.block &&
    ((r.type === 'task' && sel.kind === 'task' && r.play === sel.play && r.task === sel.task) ||
      (r.type === 'run' && sel.kind === 'run') ||
      (r.type === 'other' && sel.kind === 'other'))
  const selIndex = $derived(rows.findIndex((r) => isSel(r, logs.sel)))

  function choose(r: Row) {
    if (r.type === 'task') {
      const t = analysis.blocks[r.block].run!.plays[r.play].tasks[r.task]
      // A host picked in the toolbar picks its result too.
      const ri = Math.max(0, logs.host ? t.results.findIndex((x) => x.host === logs.host) : t.results.findIndex((x) => x.status === 'failed' || x.status === 'unreachable'))
      logs.sel = { kind: 'task', block: r.block, play: r.play, task: r.task, result: ri }
    } else if (r.type === 'run' || r.type === 'play') logs.sel = { kind: 'run', block: r.block }
    else logs.sel = { kind: 'other', block: r.block }
  }

  // Rows never take focus (mousedown is held back): the list keeps it,
  // so arrow keys work even when the row scrolls out of the window.

  // Keep the selection in view (first failure on open, arrow keys).
  async function reveal(i: number) {
    await tick()
    if (!list || i < 0) return
    const top = i * ROW
    if (top < list.scrollTop || top + ROW > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 3
  }
  let shownFor: LogAnalysis | null = null
  $effect(() => {
    if (analysis !== shownFor) {
      shownFor = analysis
      reveal(selIndex)
    }
  })

  function onkeydown(e: KeyboardEvent) {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step || !rows.length) return
    e.preventDefault()
    let i = selIndex < 0 ? 0 : selIndex + step
    while (rows[i] && rows[i].type === 'play') i += step
    if (!rows[i]) return
    choose(rows[i])
    reveal(i)
  }

  const icons: Record<string, typeof CircleCheck> = {
    ok: CircleCheck,
    changed: CircleDot,
    failed: CircleX,
    unreachable: CircleAlert,
    unfinished: CircleDashed,
    rescued: LifeBuoy,
    skipping: CircleMinus,
  }
  // The run in numbers: a card for each outcome, its bar split by host
  // (from the recaps). Unreachable and ignored only when there are some.
  type Key = 'ok' | 'changed' | 'failed' | 'unreachable' | 'skipped' | 'rescued' | 'ignored'
  const perHost = $derived.by(() => {
    const m = new Map<string, LogRecap>()
    for (const b of analysis.blocks) {
      for (const r of b.run?.recap ?? []) {
        const h = m.get(r.host) ?? { host: r.host, ok: 0, changed: 0, unreachable: 0, failed: 0, skipped: 0, rescued: 0, ignored: 0 }
        for (const k of ['ok', 'changed', 'unreachable', 'failed', 'skipped', 'rescued', 'ignored'] as Key[]) h[k] += r[k]
        m.set(r.host, h)
      }
    }
    return [...m.values()]
  })
  const stats = $derived(
    (
      [
        { key: 'ok', tone: 'ok', icon: CircleCheck },
        { key: 'changed', tone: 'warn', icon: CircleDot },
        { key: 'failed', tone: 'err', icon: CircleX },
        { key: 'unreachable', tone: 'err', icon: CircleAlert },
        { key: 'skipped', tone: 'info', icon: CircleMinus },
        { key: 'rescued', tone: 'accent', icon: LifeBuoy },
        { key: 'ignored', tone: 'neutral', icon: CircleDashed },
      ] as { key: Key; tone: 'ok' | 'warn' | 'err' | 'info' | 'accent' | 'neutral'; icon: typeof CircleCheck }[]
    ).filter((c) => s[c.key] > 0 || !['unreachable', 'ignored'].includes(c.key)),
  )
  const hostNames = $derived(perHost.length > 3 ? `${perHost.slice(0, 3).map((h) => h.host).join(' · ')} +${perHost.length - 3}` : perHost.map((h) => h.host).join(' · '))
  const VerdictIcon = $derived(verdictTone === 'err' ? CircleX : verdictTone === 'warn' ? TriangleAlert : verdictTone === 'ok' ? CircleCheck : ScrollText)
  const status = $derived(verdictTone === 'neutral' ? undefined : verdictTone)

  // The filter's counts, and the longest task for the duration bars.
  const allTasks = $derived(analysis.blocks.flatMap((b) => b.run?.plays.flatMap((p) => p.tasks) ?? []))
  const shownBy = (f: LogFilter) => allTasks.filter((t) => taskShown(t, f, '', '')).length
  const longest = $derived(Math.max(1, ...allTasks.map((t) => t.durationMs ?? 0)))
  const hosts = $derived([{ value: '', label: 'All hosts' }, ...s.hosts.map((h) => ({ value: h, label: h }))])
</script>

{#snippet outline()}
  <div class="side">
    <div class="tools">
      <SegmentedControl
        soft
        label="Show"
        options={[
          { value: 'failed', label: 'Failed', count: shownBy('failed'), countTone: 'err', title: 'Failed, unreachable, rescued or ignored tasks, and output with errors' },
          { value: 'changed', label: 'Changed', count: shownBy('changed') },
          { value: 'skipped', label: 'Skipped', count: shownBy('skipped') },
          { value: 'all', label: 'All', count: allTasks.length },
        ]}
        bind:value={logs.filter}
        onchange={(v: LogFilter) => (logs.filter = v)}
      />
      <div class="row2">
        {#if s.hosts.length > 1}<Select items={hosts} bind:value={logs.host} label="Host" />{/if}
        <SearchInput bind:value={logs.query} placeholder="Search tasks and messages" label="Search tasks" />
      </div>
    </div>
    <div
      class="list"
      bind:this={list}
      bind:clientHeight={height}
      onscroll={() => (scrollTop = list!.scrollTop)}
      role="listbox"
      aria-label="Runs, tasks and other output"
      aria-activedescendant={selIndex >= first && selIndex < last ? `logrow-${selIndex}` : undefined}
      tabindex="0"
      {onkeydown}
    >
      <div class="spacer" style:height="{rows.length * ROW}px">
        {#each rows.slice(first, last) as r, k (first + k)}
          {@const i = first + k}
          {@const b = analysis.blocks[r.block]}
          {@const on = isSel(r, logs.sel)}
          <div
            id="logrow-{i}"
            class="item {r.type}"
            class:on
            style:top="{i * ROW}px"
            role="option"
            aria-selected={on}
            tabindex="-1"
            onmousedown={(e) => e.preventDefault()}
            onclick={() => (choose(r), list?.focus())}
            onkeydown={(e) => e.key === 'Enter' && choose(r)}
          >
            {#if r.type === 'other'}
              <SquareTerminal size={14} />
              <span class="name muted">Other output{b.title ? ` · ${b.title}` : ''}</span>
              <span class="meta">{b.to - b.from + 1} lines</span>
              {#if b.errors}<Badge tone="err">{b.errors}</Badge>{/if}
            {:else if r.type === 'run'}
              {@const run = b.run!}
              <span class="dot {run.status}" title={run.status}></span>
              <span class="name">Run {r.n}{run.playbook ? ` · ${run.playbook}` : ''}</span>
              <span class="meta mono">{duration(run.durationMs)}</span>
            {:else if r.type === 'play'}
              <span class="name play">Play · {b.run!.plays[r.play].name || '(no name)'}</span>
            {:else}
              {@const t = b.run!.plays[r.play].tasks[r.task]}
              {@const Icon = icons[t.status] ?? CircleCheck}
              <span class="ic {t.status}"><Icon size={14} /></span>
              <span class="name">{#if t.role}<span class="role">{t.role} :&nbsp;</span>{/if}{t.name}</span>
              {#if t.handler}<Badge>handler</Badge>{/if}
              {#if t.results.length > 1}<span class="meta" title="{t.results.length} results">×{t.results.length}</span>{/if}
              {#if t.durationMs}<span class="took {t.status}"><i style:width="{(t.durationMs / longest) * 100}%"></i></span>{/if}
              <span class="meta mono dur">{duration(t.durationMs)}</span>
            {/if}
          </div>
        {/each}
      </div>
      {#if !rows.length}
        <p class="empty">Nothing matches. <button type="button" class="link" onclick={() => ((logs.filter = 'all'), (logs.host = ''), (logs.query = ''))}>Show all</button></p>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet detail()}
  <LogDetail {analysis} {logs} />
{/snippet}

<div class="analyzer">
  <div class="summary" role="status">
    <Card hue {status} class="verdict-card">
      <Tile icon={VerdictIcon} size="xl" solid {status} />
      <div class="stack">
        <span class="head"><Badge tone={verdictTone} solid>{headline}</Badge></span>
        <span class="facts">
          {s.runs}
          {s.runs === 1 ? 'run' : 'runs'} · {s.hosts.length}
          {s.hosts.length === 1 ? 'host' : 'hosts'} · {s.tasks} tasks{#if s.durationMs}&nbsp;· {duration(s.durationMs)}{/if}
        </span>
        {#if s.otherErrors}
          <button type="button" class="link" onclick={() => (logs.filter = 'failed')}>{s.otherErrors} error {s.otherErrors === 1 ? 'line' : 'lines'} outside Ansible</button>
        {/if}
        {#if s.verdict}<span class="verdict {verdictTone}">{s.verdict}</span>{/if}
      </div>
    </Card>
    {#each stats as c (c.key)}
      <Card class="stat {c.tone}">
        <span class="stat-h"><Tile icon={c.icon} size="sm" status={c.tone === 'accent' || c.tone === 'neutral' ? undefined : c.tone} /><span class="cap">{c.key}</span></span>
        <span class="big">{s[c.key]}</span>
        {#if perHost.length}
          <span class="split">
            {#each perHost as h, k (h.host)}<i title="{h.host}: {h[c.key]}" style:flex={Math.max(h[c.key], 0.2)} style:opacity={h[c.key] ? (k % 2 ? 0.55 : 1) : 0.2}></i>{/each}
          </span>
          <span class="hosts">{hostNames}</span>
        {/if}
      </Card>
    {/each}
  </div>
  <div class="body">
    {@render outline()}
    <div class="detail-pane">{@render detail()}</div>
  </div>
</div>

<style>
  .analyzer {
    height: 100%;
    min-height: 0;
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  .summary {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
    font-size: var(--fs-sm);
  }
  .summary > :global(.card) {
    flex: 1 1 104px;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    padding: var(--s-3);
  }
  .summary > :global(.verdict-card) {
    flex: 1.6 1 280px;
    flex-direction: row;
    align-items: center;
    gap: var(--s-4);
  }
  .stack {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    min-width: 0;
  }
  .head {
    display: inline-flex;
  }
  .facts {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .verdict {
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .stat-h {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .big {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-semibold);
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
    color: var(--st, var(--fg-1));
  }
  :global(.stat.accent) .big {
    color: var(--tool-ink);
  }
  .split {
    display: flex;
    gap: 2px;
  }
  .split i {
    height: var(--s-1);
    background: var(--st, var(--fg-2));
    border-radius: var(--r-full);
  }
  :global(.stat.accent) .split i {
    background: var(--tool-accent);
  }
  .hosts {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  /* Beside the input the numbers fit on one line under the verdict,
     leaving the height to the tasks. */
  @container (max-width: 720px) {
    .summary > :global(.card:not(.verdict-card)) {
      flex: 1 1 64px;
      padding: var(--s-2);
    }
    .summary > :global(.verdict-card) {
      flex-basis: 100%;
      padding: var(--s-3);
    }
    .big {
      font-size: var(--fs-xl);
    }
    .split,
    .hosts,
    .stat-h > :global(.tile) {
      display: none;
    }
    .stat-h .cap {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  .verdict.warn {
    color: var(--warn);
  }
  .verdict.err {
    color: var(--err);
  }
  /* Outline beside the detail when there is room, above it when not. */
  .body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(240px, 55fr) minmax(0, 45fr);
    gap: var(--s-3);
  }
  @container (max-width: 720px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(140px, 42%) minmax(0, 1fr);
    }
  }
  .detail-pane {
    min-height: 0;
    min-width: 0;
  }
  .side {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .tools {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .row2 {
    display: flex;
    gap: var(--s-2);
  }
  .row2 > :global(:last-child) {
    flex: 1;
    min-width: 0;
  }
  .list {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: auto;
    outline: none;
  }
  .list:focus-visible {
    box-shadow: inset 0 0 0 1px var(--accent);
  }
  .spacer {
    position: relative;
  }
  .item {
    position: absolute;
    left: 0;
    right: 0;
    height: 36px;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: 0 var(--s-3) 0 var(--s-5);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    white-space: nowrap;
    border-bottom: 1px solid var(--border);
    cursor: pointer;
  }
  .item:hover {
    background: var(--bg-3);
  }
  .item.on {
    color: var(--fg-0);
    background: var(--tool-accent-soft);
  }
  .item.run,
  .item.other {
    padding-left: var(--s-3);
  }
  .item.run {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
    background: var(--bg-1);
  }
  .item.run.on {
    background: var(--tool-accent-soft);
  }
  .item.play {
    padding-left: var(--s-3);
    border-bottom: none;
    cursor: default;
  }
  .item.play:hover {
    background: none;
  }
  .play {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .took {
    position: relative;
    flex: none;
    width: 96px;
    height: var(--s-1);
    overflow: hidden;
    background: var(--bg-4);
    border-radius: var(--r-full);
  }
  .took i {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--ok);
    border-radius: var(--r-full);
  }
  .took.changed i {
    background: var(--warn);
  }
  .took.failed i,
  .took.unreachable i,
  .took.unfinished i {
    background: var(--err);
  }
  .took.rescued i {
    background: var(--tool-accent);
  }
  .took.skipping i {
    background: var(--fg-2);
  }
  .dur {
    min-width: 44px;
    text-align: right;
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .role {
    color: var(--fg-2);
  }
  .meta {
    flex: none;
    font-size: var(--fs-xs);
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .mono {
    font-family: var(--font-mono);
  }
  .muted {
    color: var(--fg-2);
  }
  .ic {
    display: grid;
    flex: none;
    color: var(--ok);
  }
  .ic.changed {
    color: var(--warn);
  }
  .ic.failed,
  .ic.unreachable,
  .ic.unfinished {
    color: var(--err);
  }
  .ic.rescued {
    color: var(--tool-accent);
  }
  .ic.skipping {
    color: var(--fg-2);
  }
  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
  }
  .dot.changed {
    background: var(--warn);
  }
  .dot.failed,
  .dot.unreachable,
  .dot.unfinished {
    background: var(--err);
  }
  .empty {
    padding: var(--s-4);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .link {
    padding: 0;
    font: inherit;
    color: var(--accent);
    background: none;
    border: none;
  }
  .link:hover {
    text-decoration: underline;
  }
</style>
