<script lang="ts">
  import type { Component } from 'svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import Box from '@lucide/svelte/icons/box'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Copy from '@lucide/svelte/icons/copy'
  import Info from '@lucide/svelte/icons/info'
  import Layers from '@lucide/svelte/icons/layers'
  import LoaderCircle from '@lucide/svelte/icons/loader-circle'
  import WorkflowIcon from '@lucide/svelte/icons/workflow'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { ArgoRunNode } from '../../lib/api/argo'
  import { logEntry, type LogStep, type LogTally } from '../../lib/api/logs'
  import { copyText } from '../../lib/utils/clipboard'
  import { count, formatSpan, formatTime } from './format'
  import { term } from './terms'
  import { findInLog, type Found } from './steps'
  import { prefs, useViewer } from './viewer.svelte'

  // A run's steps, in the order they started: when each ran, how long it
  // took, what it logged and how much of it went wrong. Steps come from
  // an Argo log's argo_step_name or pods' names, or a pipeline log's
  // sections, stages and groups (Azure DevOps, GitHub, GitLab, Jenkins). With the
  // run's status beside the log, the whole step tree shows: each node's
  // phase, exit code and Argo's message, steps that never logged too,
  // and why a failed step failed.
  interface Props {
    onjump: (i: number) => void
    onshow: () => void // after filtering to a step: show the entries
  }

  let { onjump, onshow }: Props = $props()
  const viewer = useViewer()

  const s = $derived(viewer.opened?.summary)
  const steps = $derived(s?.steps ?? [])
  const run = $derived(viewer.status?.run)
  const t = (iso?: string) => (iso ? new Date(iso).getTime() : 0)
  const start = $derived(t(run?.startedAt) || t(s?.from))
  const end = $derived(Math.max(t(run?.finishedAt), t(s?.to), start))
  const days = $derived(end - start > 86_400_000)
  const bar = (from?: string, to?: string) => {
    const span = end - start
    if (!from || span <= 0) return null
    const a = (t(from) - start) / span
    const b = ((to ? t(to) : end) - start) / span
    return { left: Math.max(a, 0) * 100, width: Math.max((b - a) * 100, 0.5) }
  }

  const found = (n: ArgoRunNode) => findInLog(steps, n)

  // The tree without its parallel groups ("[0]"): their steps move up.
  const rows = $derived.by(() => {
    if (!run) return []
    const stack: { depth: number; group: boolean }[] = []
    const out: { n: ArgoRunNode; depth: number; step?: Found }[] = []
    for (const n of run.nodes) {
      while (stack.length && stack[stack.length - 1].depth >= n.depth) stack.pop()
      const group = n.type === 'StepGroup' || n.type === 'TaskGroup'
      if (!group) out.push({ n, depth: n.depth - stack.filter((x) => x.group).length, step: found(n) })
      stack.push({ depth: n.depth, group })
    }
    return out
  })
  const matched = $derived(new Set(rows.map((r) => r.step?.step).filter(Boolean)))

  // Folding: a node with steps under it starts open when one of them
  // failed or is still running (or it is the workflow's own node), else
  // folded; a click flips it.
  const running = (phase = '') => phase === 'Running' || phase === 'Pending'
  let flipped = $state<Set<string>>(new Set())
  const tree = $derived.by(() => {
    const info = rows.map((r, k) => {
      let kids = 0
      let hot = failed(r.n.phase) || running(r.n.phase)
      for (let j = k + 1; j < rows.length && rows[j].depth > r.depth; j++) {
        kids++
        hot ||= failed(rows[j].n.phase) || running(rows[j].n.phase)
      }
      const opened = r.depth === 0 || hot
      return { ...r, kids, open: kids > 0 && (flipped.has(r.n.id) ? !opened : opened) }
    })
    const shown: typeof info = []
    let hideBelow = Infinity
    for (const r of info) {
      if (r.depth > hideBelow) continue
      hideBelow = r.kids && !r.open ? r.depth : Infinity
      shown.push(r)
    }
    return shown
  })
  function flip(id: string) {
    const f = new Set(flipped)
    if (f.has(id)) f.delete(id)
    else f.add(id)
    flipped = f
  }
  const logOnly = $derived(run ? steps.filter((st) => !matched.has(st)) : steps)
  // Followed without a status: the step that logged last is taken to be
  // still running, as far as the log goes.
  const lastLive = $derived(
    viewer.following && !run && steps.length ? steps.reduce((a, b) => (t(b.to) >= t(a.to) ? b : a)).name : null,
  )

  const failed = (phase = '') => phase === 'Failed' || phase === 'Error'
  const skipped = (phase = '') => phase === 'Skipped' || phase === 'Omitted'
  const tone = (phase = '') => (failed(phase) ? 'err' : phase === 'Succeeded' ? 'ok' : running(phase) ? 'info' : 'neutral')
  const took = (from?: string, to?: string) => (from && to ? formatSpan(t(to) - t(from)) : from ? 'running' : '—')
  const stepTook = (st: LogStep) => (lastLive === st.name ? 'running' : st.took ? formatSpan(st.took * 1000) : st.from && st.to ? formatSpan(t(st.to) - t(st.from)) : '—')
  // A step's colour on the timeline: its phase's, the tool's without one.
  const barTone = (phase?: string) =>
    !phase ? 'var(--tool-accent)' : failed(phase) ? 'var(--err)' : phase === 'Succeeded' ? 'var(--ok)' : running(phase) ? 'var(--info)' : 'var(--fg-2)'
  const nodeIcon = (n: ArgoRunNode): Component => (n.type === 'Pod' ? Box : n.depth === 0 ? WorkflowIcon : Layers)

  // The run in numbers, over the table: its phase (with a status) and
  // how its steps went, then the step that took longest.
  const pods = $derived(run ? run.nodes.filter((n) => n.type === 'Pod') : [])
  const longest = $derived.by(() => {
    const spans = run
      ? pods.map((n) => ({ name: n.displayName, ms: n.startedAt && n.finishedAt ? t(n.finishedAt) - t(n.startedAt) : 0 }))
      : steps.map((st) => ({ name: st.name, ms: st.took ? st.took * 1000 : st.from && st.to ? t(st.to) - t(st.from) : 0 }))
    return spans.reduce<{ name: string; ms: number } | null>((a, b) => (b.ms > (a?.ms ?? 0) ? b : a), null)
  })
  type Stat = { label: string; n: number; tone: 'ok' | 'err' | 'neutral' }
  const stats = $derived.by((): Stat[] =>
    run
      ? [
          { label: 'Pods succeeded', n: pods.filter((n) => n.phase === 'Succeeded').length, tone: 'ok' },
          { label: 'Pods failed', n: pods.filter((n) => failed(n.phase)).length, tone: 'err' },
          { label: 'Pods skipped', n: pods.filter((n) => skipped(n.phase)).length, tone: 'neutral' },
        ]
      : [
          { label: 'With errors', n: steps.filter((st) => st.errors > 0).length, tone: 'err' },
          { label: 'Clean', n: steps.filter((st) => st.errors === 0).length, tone: 'ok' },
        ],
  )
  // The run's size, as the tab and a replay count it: a loop is one step.
  const size = $derived.by(() => {
    if (!run) return ''
    const { steps: n, withItems: all } = run.flow.count
    return `${count(n)} ${n === 1 ? 'step' : 'steps'}${all > n ? `, ${count(all)} with loop items` : ''}`
  })
  const statOf = $derived(Math.max(run ? pods.length : steps.length, 1))
  const runTone = $derived(run ? (failed(run.phase) ? 'err' : run.phase === 'Succeeded' ? 'ok' : 'info') : undefined)
  const RunIcon = $derived(runTone === 'err' ? CircleX : runTone === 'ok' ? CircleCheck : runTone ? LoaderCircle : WorkflowIcon)
  // Ticks along the timeline's head: the start, two between, the end.
  const ticks = $derived(end > start ? [0, 1 / 3, 2 / 3, 1].map((k) => (k ? formatSpan(k * (end - start)) : '0s')) : [])

  // A failed step's first error from the log, fetched when shown.
  let firstErrors = $state<Record<number, { text: string; time?: string }>>({})
  $effect(() => {
    const want = [
      ...rows.filter((r) => failed(r.n.phase) && r.step && r.step.firstError >= 0).map((r) => r.step!.firstError),
      ...logOnly.filter((st) => st.errors > 0 && st.firstError >= 0).map((st) => st.firstError),
    ]
    for (const i of want) {
      if (i in firstErrors) continue
      firstErrors[i] = { text: '' }
      viewer
        .withLog((id) => logEntry(id, i, 0))
        .then((r) => {
          firstErrors[i] = { text: (r.entry.message || r.entry.error || '').split('\n')[0], time: r.entry.time }
        })
        .catch(() => {})
    }
  })

  function show(filter: string) {
    viewer.follow(filter)
    onshow()
  }
</script>

{#snippet counts(st: LogTally | undefined, filter = '')}
  {#if st}
    <span class="num muted">{count(st.entries)}</span>
    <span class="errs">
      {#if st.errors}<Badge tone="err">{count(st.errors)}</Badge>{:else}<span class="num dim">0</span>{/if}
      {#if st.warnings}<span title="{count(st.warnings)} warnings"><Badge tone="warn">{count(st.warnings)}</Badge></span>{/if}
    </span>
    <Button size="sm" variant="ghost" tone="open" icon={ArrowRight} title="Show only these entries ({filter})" onclick={() => show(filter)}>Show</Button>
  {:else}
    <span class="num dim">—</span><span class="num dim">—</span><span></span>
  {/if}
{/snippet}

{#snippet why(head: string, first: number, note?: string)}
  {@const e = first >= 0 ? firstErrors[first] : undefined}
  {@const at = e?.time ? formatTime(e.time, prefs.time.value, start, days) : ''}
  <div class="why">
    <CircleX size={14} />
    <div class="what">
      <b>{[head, at && `first error at ${at}`].filter(Boolean).join(' · ')}</b>
      {#if e?.text}<span class="msg">{e.text}</span>{/if}
      {#if note}<span class="note">{note}</span>{/if}
    </div>
    {#if first >= 0}<Button size="sm" tone="open" icon={ArrowRight} onclick={() => onjump(first)}>First error</Button>{/if}
    {#if e?.text || note}<IconButton icon={Copy} label="Copy" tone="copy" onclick={() => copyText([e?.text, note].filter(Boolean).join('\n'), 'The error')} />{/if}
  </div>
{/snippet}

<div class="steps">
  <div class="cards">
    <Card hue status={runTone} class="run">
      <Tile icon={RunIcon} size="xl" solid status={runTone} />
      <div class="stack">
        {#if run}
          <span class="cap">Run phase</span>
          <span class="big {runTone}">{run.phase ?? 'Unknown'}</span>
          <span class="sub" title={run.message}>{run.name}{run.startedAt ? ` · took ${took(run.startedAt, run.finishedAt)}` : ''}</span>
          <span class="sub">{size}</span>
        {:else}
          <span class="cap">{s?.workflows?.length ? 'Workflow' : 'Steps'}</span>
          <span class="big">{count(steps.length)} {steps.length === 1 ? 'step' : 'steps'}</span>
          <span class="sub">{s?.workflows?.length ? `${s.workflows.join(', ')} · ` : ''}add the run's status for its whole step tree</span>
        {/if}
      </div>
    </Card>
    {#each stats as st (st.label)}
      <Card>
        <span class="cap">{st.label}</span>
        <span class="big {st.tone}">{count(st.n)}</span>
        <div class="meter {st.tone}"><i style:width="{(st.n / statOf) * 100}%"></i></div>
      </Card>
    {/each}
    {#if longest?.ms}
      <Card>
        <span class="cap">Longest step</span>
        <span class="big tool">{formatSpan(longest.ms)}</span>
        <span class="sub">{longest.name}</span>
      </Card>
    {/if}
  </div>

  <div class="pane">
    <div class="list">
      <div class="head row" class:tree={!!run}>
        <span>Step</span>{#if run}<span>Phase</span>{/if}
        <span class="ticks">{#each ticks as k, j (j)}<span>{k}</span>{/each}</span>
        <span>Took</span>{#if run}<span>Exit</span>{/if}<span>Entries</span><span>Errors</span><span></span>
      </div>
      {#each tree as { n, depth, step, kids, open } (n.id)}
        {@const b = bar(n.startedAt, n.finishedAt)}
        {@const Icon = nodeIcon(n)}
        <div class="row tree" class:failed={failed(n.phase)} class:quiet={n.type !== 'Pod'} class:top={depth === 0} class:running={running(n.phase)}>
          <span class="name" style:padding-left="{depth * 14}px">
            {#if kids}
              <button type="button" class="fold" aria-expanded={open} aria-label="{open ? 'Fold' : 'Open'} {n.displayName}" onclick={() => flip(n.id)}>
                {#if open}<ChevronDown size={12} />{:else}<ChevronRight size={12} />{/if}
              </button>
            {:else}<span class="fold-space"></span>{/if}
            <Icon size={14} />
            {#if step}
              <button type="button" class="label" title="Go to its first entry{n.pod ? ` · pod ${n.pod}` : ''}" onclick={() => onjump(step.first)}>{n.displayName}</button>
            {:else}
              <span class="label" title={n.type === 'Pod' ? 'Nothing in the log for this step' : n.type}>{n.displayName}</span>
            {/if}
            {#if n.type !== 'Pod' && depth > 0}<span class="type">{n.type}{kids && !open ? ` · ${kids} inside` : ''}</span>{/if}
          </span>
          <span>{#if n.phase}<Badge tone={tone(n.phase)}>{n.phase}</Badge>{/if}</span>
          <span class="track" title={n.startedAt ? formatTime(n.startedAt, prefs.time.value, start, days) : undefined}>
            {#if b}<i style:left="{b.left}%" style:width="{b.width}%" style:background={running(n.phase) ? null : barTone(n.phase)}></i>{/if}
          </span>
          <span class="num">{took(n.startedAt, n.finishedAt)}</span>
          <span class="num dim" class:err={!!n.exitCode && n.exitCode !== '0'}>{n.exitCode ?? ''}</span>
          {@render counts(step, step?.filter)}
        </div>
        {#if failed(n.phase) && (n.type === 'Pod' || n.type === 'Retry')}
          <div class="why-row" style:padding-left="calc({depth * 14}px + var(--s-8) + var(--s-3))">
            {@render why(n.exitCode ? `exit code ${n.exitCode}` : 'Failed', step?.firstError ?? -1, n.message)}
          </div>
        {/if}
      {/each}
      {#if !run}
        {#each logOnly as st (st.name)}
          {@const b = bar(st.from, st.to)}
          <div class="row" class:failed={st.errors > 0} class:running={lastLive === st.name}>
            <span class="name">
              <Box size={14} />
              <button type="button" class="label" title="Go to its first entry{st.pods > 1 ? ` · ${st.pods} pods` : ''}" onclick={() => onjump(st.first)}>{st.name}</button>
            </span>
            <span class="track" title={st.from ? formatTime(st.from, prefs.time.value, start, days) : undefined}>
              {#if b}<i style:left="{b.left}%" style:width="{b.width}%" style:background={lastLive === st.name ? null : st.errors > 0 ? 'var(--err)' : barTone()}></i>{/if}
            </span>
            <span class="num" class:live={lastLive === st.name}>{stepTook(st)}</span>
            {@render counts(st, term('step', st.name))}
          </div>
          {#if st.errors > 0 && st.firstError >= 0}
            <div class="why-row">{@render why(`${count(st.errors)} ${st.errors === 1 ? 'error' : 'errors'}`, st.firstError)}</div>
          {/if}
        {/each}
      {/if}
    </div>
    {#if run && logOnly.length}
      <div class="extra">
        <Info size={14} />
        <span class="muted">In the log, not in the status:</span>
        {#each logOnly as st (st.name)}
          <button type="button" class="chip" title="Go to its first entry" onclick={() => onjump(st.first)}>
            {st.name} · {count(st.entries)} {st.entries === 1 ? 'entry' : 'entries'}{#if st.errors}<span class="err"> · {count(st.errors)} {st.errors === 1 ? 'error' : 'errors'}</span>{/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .steps {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-height: 0;
    overflow: auto;
  }
  .cards {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3);
  }
  .cards > :global(.card) {
    flex: 1 1 140px;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    padding: var(--s-3) var(--s-4);
  }
  .cards > :global(.card.run) {
    flex: 1.6 1 280px;
    flex-direction: row;
    align-items: center;
    gap: var(--s-4);
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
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
    color: var(--fg-1);
  }
  .big.ok {
    color: var(--ok);
  }
  .big.err {
    color: var(--err);
  }
  .big.info {
    color: var(--info);
  }
  .big.tool {
    color: var(--tool-ink);
  }
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .meter {
    height: var(--s-2);
    margin-top: var(--s-1);
    border-radius: var(--r-full);
    background: var(--bg-4);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    border-radius: var(--r-full);
    background: var(--fg-2);
  }
  .meter.ok i {
    background: var(--ok);
  }
  .meter.err i {
    background: var(--err);
  }

  .pane {
    flex: 1 0 240px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  /* Every row is a grid of its own, so each column has a set width: one
     sized by what is in it would put the rows out of line. */
  .row {
    --tail: 80px 70px 96px 76px;
    display: grid;
    grid-template-columns: minmax(160px, 260px) minmax(120px, 1fr) var(--tail);
    gap: var(--s-3);
    align-items: center;
    min-height: calc(var(--control-h) + var(--s-2));
    padding: 0 var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .row.tree {
    grid-template-columns: minmax(160px, 260px) 96px minmax(120px, 1fr) 80px 40px 70px 96px 76px;
  }
  /* In the list, so a scroll bar narrows it with the rows. */
  .head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--bg-2);
    min-height: 0;
    padding-block: var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .ticks {
    container-type: inline-size;
    display: flex;
    justify-content: space-between;
    gap: var(--s-2);
    font-family: var(--font-mono);
    font-weight: var(--fw-regular);
    letter-spacing: 0;
    text-transform: none;
    white-space: nowrap;
  }
  /* A narrow timeline keeps its start and end only. */
  @container (max-width: 240px) {
    .ticks span:not(:first-child, :last-child) {
      display: none;
    }
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }
  .name > :global(svg) {
    flex: none;
    color: var(--tool-accent);
  }
  .label {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
  }
  button.label:hover {
    text-decoration: underline;
  }
  .top .label {
    font-weight: var(--fw-semibold);
  }
  .quiet:not(.top) span.label {
    color: var(--fg-1);
  }
  .failed .label {
    color: var(--err);
  }
  /* Its name comes first when there isn't room for both. */
  .type {
    flex: 0 1000 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .track {
    position: relative;
    height: 14px;
    background: var(--bg-1);
    border-radius: var(--r-sm);
  }
  .track i {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: var(--r-sm);
  }
  /* The workflow's own bar spans the run: quieter than its steps'. */
  .top .track i {
    opacity: 0.35;
  }
  /* Still running: the bar runs on to the log's end. */
  .running .track i {
    background: repeating-linear-gradient(-45deg, var(--info) 0 4px, transparent 4px 7px);
  }
  .fold {
    display: grid;
    place-items: center;
    flex: none;
    width: 16px;
    height: 16px;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .fold:hover {
    color: var(--fg-0);
    background: var(--bg-3);
  }
  .fold-space {
    flex: none;
    width: 16px;
  }
  .num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .errs {
    display: inline-flex;
    gap: var(--s-1);
  }
  .muted {
    color: var(--fg-1);
  }
  .dim {
    color: var(--fg-2);
  }
  .err {
    color: var(--err);
    font-weight: var(--fw-semibold);
  }
  .live {
    color: var(--info);
  }
  .why-row {
    padding: var(--s-2) var(--s-4) var(--s-3) calc(var(--s-8) + var(--s-3));
    border-bottom: 1px solid var(--border);
  }
  .why {
    display: flex;
    align-items: flex-start;
    gap: var(--s-3);
    padding: var(--s-3) var(--s-4);
    background: var(--err-soft);
    border-radius: var(--r-md);
  }
  .why > :global(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--err);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .what b {
    font-weight: var(--fw-semibold);
  }
  .msg,
  .note {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .note {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .extra {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-3) var(--s-4);
    font-size: var(--fs-sm);
  }
  .extra > :global(svg) {
    color: var(--info);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    height: var(--control-h-sm);
    padding: 0 var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-full);
  }
  .chip:hover {
    color: var(--fg-0);
    border-color: var(--border-strong);
  }
</style>
