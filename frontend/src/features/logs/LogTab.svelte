<script lang="ts">
  import { tick } from 'svelte'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import ClipboardCopy from '@lucide/svelte/icons/clipboard-copy'
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Clock from '@lucide/svelte/icons/clock'
  import Columns3 from '@lucide/svelte/icons/columns-3'
  import Eraser from '@lucide/svelte/icons/eraser'
  import FileText from '@lucide/svelte/icons/file-text'
  import PinIcon from '@lucide/svelte/icons/pin'
  import History from '@lucide/svelte/icons/history'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import Tag from '@lucide/svelte/icons/tag'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Workflow from '@lucide/svelte/icons/workflow'
  import type { Histogram } from '../../lib/api/logs'
  import Download from '@lucide/svelte/icons/download'
  import GitCompareArrows from '@lucide/svelte/icons/git-compare-arrows'
  import List from '@lucide/svelte/icons/list'
  import Search from '@lucide/svelte/icons/search'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Popover from '../../lib/components/Popover.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { hueVar, type Hue } from '../../lib/tools'
  import { statFile } from '../../lib/api/workspace'
  import { exportLog, logGroups } from '../../lib/api/logs'
  import { sanitizeAll } from '../../lib/api/text'
  import { shortcut } from '../../lib/stores/shortcuts.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { copyText } from '../../lib/utils/clipboard'
  import { toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import { count, formatTime, formatWhen } from './format'
  import LogChart from './LogChart.svelte'
  import LogCompare from './LogCompare.svelte'
  import LogLanes from './LogLanes.svelte'
  import LogDetail from './LogDetail.svelte'
  import LogFields from './LogFields.svelte'
  import LogGroups from './LogGroups.svelte'
  import LogList from './LogList.svelte'
  import HighlightRules from './HighlightRules.svelte'
  import LogOverview from './LogOverview.svelte'
  import LogPins, { copyPins } from './LogPins.svelte'
  import LogReplay from './LogReplay.svelte'
  import { replayOf } from './runs'
  import LogSteps from './LogSteps.svelte'
  import LoadRun from '../replay/LoadRun.svelte'
  import RunOnly from './RunOnly.svelte'
  import StatusPicker from './StatusPicker.svelte'
  import { maskSecrets } from './mask'
  import QueryInput from './QueryInput.svelte'
  import { logTabs, prefs, provideViewer, sourceName, type LogViewer, type RepeatMode, type TimeMode } from './viewer.svelte'

  // One open log, in a tab of the Log viewer: its files, overview,
  // search, chart and entries. Every tab keeps its own state, so going
  // back to one finds it as it was left.
  interface Props {
    viewer: LogViewer
    active: boolean // the tool is shown and this is its tab
  }

  let { viewer, active }: Props = $props()
  // The tab's components find this log through the context.
  // svelte-ignore state_referenced_locally
  provideViewer(viewer)

  let queryField = $state<HTMLInputElement>()
  let list = $state<LogList>()
  let columnFilter = $state('')

  // The whole log's histogram, kept from before a time range was
  // applied, so the chart can go on showing all of it with the range as
  // a window (3.10.2). It belongs to one query: a new query while a
  // range is on drops it, and the chart falls back to the range's own.
  let overview = $state.raw<Histogram | null>(null)
  let overviewOf = ''
  $effect(() => {
    const h = viewer.histogram
    const q = viewer.applied.q ?? ''
    const inRange = !!viewer.applied.from || !!viewer.applied.to
    if (!inRange) {
      overview = h ?? null
      overviewOf = q
    } else if (q !== overviewOf) overview = null
  })
  // What the options row holds, said in a few words when it is put away.
  const optionsSummary = $derived(viewer.view.context ? `±${viewer.view.context}` : '')
  // Each file or paste of the tab in a hue of its own, the tool's first;
  // teal is the run's status (StatusPicker).
  const chipHues: Hue[] = ['lime', 'cyan', 'peach', 'violet', 'pink', 'indigo', 'orchid']
  let comparePicker = $state(false)

  // The other tabs with a log, to compare this run with.
  const others = $derived(logTabs.list.filter((v) => v !== viewer && v.opened))
  function compareWith(o: LogViewer) {
    comparePicker = false
    viewer.tab = 'compare'
    viewer.compareWith(o)
  }
  $effect(() => {
    if (viewer.tab === 'compare' && !viewer.compare) viewer.tab = 'entries'
    if (viewer.opened && viewer.tab === 'replay' && !replayOffered) viewer.tab = s?.steps?.length ? 'steps' : 'entries'
    if (viewer.opened && viewer.tab === 'steps' && !s?.steps?.length && !viewer.status) viewer.tab = 'entries'
  })
  // Live follow: once a second, ask whether the followed folder files
  // changed (size or time, at any size, so a log past what the Explorer
  // lists still follows); read them again when they did, and stay at the
  // end if the list was there, like tail -f.
  $effect(() => {
    if (!viewer.following) return
    const paths = viewer.sources.flatMap((src) => (src.kind === 'path' ? [src.path] : []))
    const c = new AbortController()
    let seen = ''
    let busy = false
    const tickFollow = async () => {
      if (busy) return
      busy = true
      try {
        const now = (await Promise.all(paths.map((p) => statFile(p, c.signal)))).map((st) => `${st.size}:${st.modTime}`).join(',')
        if (seen && now !== seen) {
          const tail = !list || list.atEnd()
          await viewer.refresh()
          if (tail && viewer.rowCount) {
            await tick()
            list?.reveal(viewer.rowCount - 1)
          }
        }
        seen = now
      } catch {
        // gone or unreadable for now: try again next time
      } finally {
        busy = false
      }
    }
    tickFollow()
    const timer = setInterval(tickFollow, 1000)
    return () => {
      clearInterval(timer)
      c.abort()
    }
  })

  // An entry another tab asked to show (from a comparison).
  $effect(() => {
    const i = viewer.want
    if (!active || i === null || !viewer.opened) return
    viewer.want = null
    jump(i)
  })

  // Search as you type, after a pause. A term still being written (a
  // field with no value yet, an open quote or bracket, a trailing OR)
  // waits for Enter, so it doesn't flash an error mid-word.
  const unfinished = (q: string) =>
    /[:<>=(\-]$/.test(q) || /\b(OR|AND|NOT)$/.test(q) || (q.match(/(?<!\\)"/g)?.length ?? 0) % 2 === 1 ||
    (q.match(/\(/g)?.length ?? 0) > (q.match(/\)/g)?.length ?? 0)
  $effect(() => {
    const q = viewer.input.trim()
    if (!viewer.opened || q === viewer.requested || unfinished(q)) return
    const t = setTimeout(() => {
      if (viewer.input.trim() === q && q !== viewer.requested) viewer.run()
    }, 350)
    return () => clearTimeout(t)
  })

  /** Select entry i and bring it into view in the entries. */
  async function jump(i: number) {
    viewer.tab = 'entries'
    const pos = await viewer.locate(i)
    if (pos < 0) return
    viewer.select(i, pos)
    await tick() // the list moves into the split view
    list?.reveal(pos)
  }

  /** Select the entry at a position in the matches (keyboard). */
  async function selectAt(pos: number, dir: 1 | -1 = 1) {
    if (!viewer.rowCount) return
    pos = Math.max(0, Math.min(viewer.rowCount - 1, pos))
    let r = await viewer.rowAsync(pos)
    // A gap holds no entry: step over it.
    while (r?.kind === 'gap' && pos + dir >= 0 && pos + dir < viewer.rowCount) {
      pos += dir
      r = await viewer.rowAsync(pos)
    }
    if (!r || r.kind === 'gap') return
    viewer.select(r.i, pos, r.lastI ?? r.i)
    await tick()
    list?.reveal(pos)
  }

  // Opening or closing the entry panel moves the list into or out of the
  // split view, where it is drawn anew from the top: bring the row back.
  async function selectRow(i: number, pos: number, last?: number) {
    const moving = viewer.selected === null
    viewer.select(i, pos, last)
    if (!moving) return
    await tick()
    list?.reveal(pos)
  }
  async function closeEntry() {
    const pos = viewer.selectedPos
    viewer.select(null)
    if (pos === null) return
    await tick()
    list?.reveal(pos)
  }

  /** Pin or unpin the selected entry. */
  function pinSelected() {
    const i = viewer.selected
    if (i === null) return
    const r = viewer.selectedPos === null ? undefined : viewer.rowAt(viewer.selectedPos)
    viewer.togglePin(i, r?.i === i ? r : undefined)
  }

  /** Go to the next or previous pin. */
  function toPin(dir: 1 | -1) {
    const p = viewer.pinNear(viewer.selected, dir)
    if (p) jump(p.i)
  }

  /** Open the selected fold, or fold back the lines it opened. */
  function toggleSelectedFold() {
    const r = viewer.selectedPos === null ? undefined : viewer.rowAt(viewer.selectedPos)
    if (r && (r.kind === 'output' || r.kind === 'repeat' || viewer.expanded.has(r.i))) viewer.toggleFold(r.i)
  }

  async function nextError(dir: 1 | -1) {
    const pos = await viewer.nextError(dir)
    if (pos === null) toast(dir > 0 ? 'No more errors below' : 'No errors above')
    else await selectAt(pos)
  }

  // Export sanitized (decision 104): secrets, addresses and names taken
  // out where the file is made, the same stand-in throughout.
  let sanitizeExport = $state(false)

  async function exportAs(format: 'text' | 'ndjson' | 'csv') {
    try {
      const sanitize = sanitizeExport ? sanitizeAll() : undefined
      const blob = await viewer.withLog((id) => exportLog(id, { ...viewer.applied, format, columns: viewer.columns, sanitize }))
      const name = (viewer.sources.length === 1 ? sourceName(viewer.sources[0]).replace(/\.[^.]+$/, '') : 'log') + (sanitize ? '-sanitized' : '-filtered')
      const url = URL.createObjectURL(blob)
      Object.assign(document.createElement('a'), { href: url, download: `${name}.${format === 'text' ? 'log' : format}` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
    }
  }

  // The log in a few lines, for a ticket or a chat (secrets masked).
  async function copySummary() {
    const sm = viewer.opened?.summary
    if (!sm) return
    const { groups } = await viewer.withLog((id) => logGroups(id, { q: '' }))
    const lv = (k: string) => sm.levels[k] ?? 0
    const out = [
      `${viewer.sources.map(sourceName).join(', ')}: ${count(sm.entries)} entries${sm.from && sm.to ? `, ${sm.from} → ${sm.to}` : ''}`,
      `fatal ${lv('fatal')} · errors ${lv('error')} · warnings ${lv('warn')} · info ${lv('info')}`,
    ]
    if (viewer.applied.q) out.push(`Query: ${viewer.applied.q} → ${count(viewer.total)} entries`)
    if (groups.length) {
      out.push('', 'Most repeated:')
      for (const g of groups.slice(0, 5)) out.push(`  ${g.count}× [${g.level}] ${g.text}`)
    }
    const m = maskSecrets(out.join('\n'))
    copyText(m.text, 'Summary')
  }

  // j/k or the arrows move through the entries, e and Shift+E to the
  // next and previous error, / to the query.
  $effect(() => {
    const when = () => active && !!viewer.opened && viewer.tab === 'entries'
    const step = (d: number) => () =>
      selectAt(viewer.selectedPos === null ? (d > 0 ? 0 : viewer.rowCount - 1) : viewer.selectedPos + d, d > 0 ? 1 : -1)
    const offs = [
      shortcut('ArrowDown', step(1), { when }),
      shortcut('J', step(1), { when }),
      shortcut('ArrowUp', step(-1), { when }),
      shortcut('K', step(-1), { when }),
      shortcut('PageDown', step(20), { when }),
      shortcut('PageUp', step(-20), { when }),
      shortcut('Home', () => selectAt(0), { when }),
      shortcut('End', () => selectAt(viewer.rowCount - 1, -1), { when }),
      shortcut('E', () => nextError(1), { when }),
      shortcut('Shift+E', () => nextError(-1), { when }),
      shortcut('O', toggleSelectedFold, { when }),
      shortcut('P', pinSelected, { when }),
      shortcut('[', () => toPin(-1), { when: () => active && !!viewer.opened }),
      shortcut(']', () => toPin(1), { when: () => active && !!viewer.opened }),
      shortcut('/', toSearch, { when: () => active && !!viewer.opened }),
    ]
    return () => offs.forEach((off) => off())
  })

  const s = $derived(viewer.opened?.summary)
  // An Argo log's run can be replayed: without its status as an estimate,
  // or Replay says how to get it.
  const replayOffered = $derived(!!viewer.status || viewer.asking || !!s?.workflows?.length)
  const played = $derived(viewer.tab === 'replay' && !!replayOf(viewer))
  const start = $derived(s?.from ? new Date(s.from).getTime() : 0)
  const days = $derived(!!s?.from && !!s?.to && new Date(s.to).getTime() - start > 86_400_000)
  const ranged = $derived(!!viewer.applied.from || !!viewer.applied.to)
  // Lanes need several steps or sources to tell apart.
  const lanesOffered = $derived((s?.steps?.length ?? 0) > 1 || (s?.sources?.length ?? 0) > 1)
  const lanesShown = $derived(lanesOffered && prefs.chart.value === 'lanes' && (s?.timed ?? 0) > 0)
  // With a range applied, the chart shows the whole log and the range over it (LogChart).
  const windowed = $derived(ranged && !!overview?.buckets.length)
  const laneBy = $derived(s?.steps?.length ? 'Steps' : 'Sources')
  // The overview and chart belong to the entries; the search goes on
  // showing in the views it filters (errors, fields), so a filter on
  // them is never out of sight. Elsewhere the strip of files says the
  // log's size, span and trouble in a line.
  const glance = $derived(viewer.tab === 'entries')
  const searched = $derived(viewer.tab === 'entries' || viewer.tab === 'errors' || viewer.tab === 'fields')
  // The search shows only in the views it filters: from another, go to
  // the entries first.
  async function toSearch() {
    if (!searched) {
      viewer.tab = 'entries'
      await tick()
    }
    queryField?.focus()
  }
  const bad = $derived((s?.levels.error ?? 0) + (s?.levels.fatal ?? 0))
  const fieldsShown = $derived((viewer.fieldKeys ?? []).filter((k) => k.toLowerCase().includes(columnFilter.toLowerCase())))

  // The viewer's actions, in the palette while a log is open (3.10.2).
  toolCommands(
    () => active && !!viewer.opened,
    () => [
      { id: 'logs.view.query', title: 'Log viewer: Go to the search box', group: 'Log viewer', shortcut: '/', run: toSearch },
      { id: 'logs.view.nextError', title: 'Log viewer: Next error', group: 'Log viewer', shortcut: 'E', run: () => nextError(1) },
      { id: 'logs.view.prevError', title: 'Log viewer: Previous error', group: 'Log viewer', shortcut: 'Shift+E', run: () => nextError(-1) },
      { id: 'logs.view.summary', title: 'Log viewer: Copy the summary', group: 'Log viewer', shortcut: 'Alt+C', run: () => copySummary() },
      { id: 'logs.view.unpin', title: 'Log viewer: Unpin all', group: 'Log viewer', run: () => viewer.clearPins() },
      ...(['entries', 'steps', 'replay', 'errors', 'fields', 'pins'] as const).map((t) => ({
        id: 'logs.view.tab.' + t,
        title: 'Log viewer: Show ' + t[0].toUpperCase() + t.slice(1),
        group: 'Log viewer',
        run: () => {
          if (t === 'replay' && !replayOffered) logTabs.openRun()
          else viewer.tab = t
        },
      })),
    ],
  )

  toolShortcuts(() => active, {
    run: () => viewer.run(),
    copy: () => copySummary(),
    clear: () => {
      if (viewer.selected !== null) closeEntry()
      else if (viewer.input) viewer.input = ''
    },
  })
  toolStatus(() => active && !viewer.runOnly, () => {
    if (viewer.error) return { text: viewer.error, tone: 'err' }
    if (viewer.opening) return { text: 'Reading the log…' }
    if (!s) return { text: 'Ready' }
    if (played && !viewer.status) return { text: `${s.workflows![0]} · times estimated from the log` }
    const bad = (s.levels.error ?? 0) + (s.levels.fatal ?? 0)
    const text = `${count(s.entries)} entries · ${bad ? `${count(bad)} errors` : 'no errors'}`
    return { text: viewer.applied.q || ranged ? `${count(viewer.total)} of ${text}` : text, tone: bad ? 'err' : 'ok' }
  })
</script>

{#if viewer.runOnly}
  <RunOnly {active} />
{:else if !viewer.opened || !s}
  <div class="empty">
    {#if viewer.opening}
      <EmptyState icon={List} title="Reading the log…" description={viewer.sources.map(sourceName).join(', ')} />
    {:else}
      <EmptyState icon={List} title="Can't read this log" description={viewer.error ?? ''}>
        <Button onclick={() => logTabs.close(viewer)}>Close this tab</Button>
      </EmptyState>
    {/if}
  </div>
{:else}
  <div class="viewer">
    <div class="tb files">
      {#each viewer.sources as src, i (i)}
        {@const info = viewer.opened.files[i]}
        {@const Icon = src.kind === 'text' ? ClipboardPaste : FileText}
        <span
          class="chip hued"
          style:--tool={hueVar(chipHues[i % chipHues.length])}
          title={info ? `${count(info.entries)} entries · ${count(info.lines)} lines${info.encoding ? ' · ' + info.encoding.join(', ') : ''}` : ''}
        >
          <Icon size={12} />
          <span class="chip-name">{sourceName(src)}</span>
          {#if info}<span class="muted">{count(info.entries)}</span>{/if}
          <button type="button" class="chip-x" aria-label="Remove {sourceName(src)}" onclick={() => viewer.remove(i)}><X size={12} /></button>
        </span>
      {/each}
      {#if s.workflows?.length || viewer.status}<StatusPicker />{/if}
      <span class="spacer"></span>
      {#if !glance}
        <span class="sum">
          <b>{count(s.entries)} {s.entries === 1 ? 'entry' : 'entries'}</b>
          {#if s.from}<span class="span">{formatTime(s.from, prefs.time.value, start, days)} → {formatTime(s.to, prefs.time.value, start, days)}</span>{/if}
        </span>
        {#if bad}<span title="{count(bad)} errors"><Badge tone="err" icon={CircleX}>{count(bad)}</Badge></span>{/if}
        {#if s.levels.warn}<span title="{count(s.levels.warn)} warnings"><Badge tone="warn" icon={TriangleAlert}>{count(s.levels.warn)}</Badge></span>{/if}
      {/if}
      {#if viewer.followable}
        <Toggle
          checked={viewer.following}
          label="Follow"
          title="Read the file again as it grows (argo logs --follow > run.log), staying at the end if you are there"
          onchange={(on) => {
            viewer.following = on
            if (on) viewer.refresh()
          }}
        />
        {#if viewer.following && viewer.updatedAt}<span class="muted live">{`updated ${viewer.updatedAt.toLocaleTimeString()}`}</span>{/if}
      {/if}
      <Popover side="bottom" align="end" bind:open={comparePicker}>
        {#snippet trigger(props)}
          <Button {...props} size="sm" tone="swap" icon={GitCompareArrows}>Compare with…</Button>
        {/snippet}
        <div class="menu">
          {#if others.length}
            <p class="muted">Compare this run with the log in</p>
            {#each others as o (o.key)}
              {@const os = o.opened!.summary}
              <button type="button" onclick={() => compareWith(o)}>
                {o.title}
                <span class="muted">{count(os.entries)} entries{os.from ? ` · ${formatWhen(os.from, prefs.time.value === 'utc' ? 'utc' : 'local')}` : ''}</span>
              </button>
            {/each}
          {:else}
            <p class="hint">Open the other run (the one that passed, say) in a tab of its own with <strong>+</strong> beside the tabs, then compare: what is new, what is missing, what is logged more or less often, and which sources took longer.</p>
          {/if}
        </div>
      </Popover>
      <Popover side="bottom" align="end">
        {#snippet trigger(props)}
          <Button {...props} size="sm" icon={Download} tone="save">Export</Button>
        {/snippet}
        <div class="menu">
          <p class="muted">The {count(viewer.total)} matching entries as</p>
          <button type="button" onclick={() => exportAs('text')}>Lines as read <span class="muted">.log</span></button>
          <button type="button" onclick={() => exportAs('ndjson')}>One JSON object each <span class="muted">.ndjson</span></button>
          <button type="button" onclick={() => exportAs('csv')}>A table <span class="muted">.csv, with your columns</span></button>
          <div class="sanitize"><Toggle bind:checked={sanitizeExport} label="Sanitize" title="Take secrets, emails, IP addresses, host names, UUIDs and user names out, each the same stand-in throughout" /></div>
        </div>
      </Popover>
    </div>

    {#if glance}
    <section class="band" aria-label="The log at a glance">
      <LogOverview summary={s} onjump={jump} />
      <div class="over-time">
        {#if s.timed === 0}
          <p class="notime">No times were found in this log, so there is no chart over time; the entries are in the order they were written. If its lines do start with a time, send the shape of one so codec learns it.</p>
        {:else}
          <div class="chart-head">
            <span class="cap">{lanesShown ? laneBy : 'Levels'} over time</span>
            {#if !lanesShown}<span class="hint">{windowed ? 'The whole log, with the range you picked: drag for another, × for all of it' : 'Drag to pick a time range'}</span>{/if}
            <span class="spacer"></span>
            {#if lanesOffered}
              <SegmentedControl
                soft
                label="Chart"
                options={[
                  { value: 'levels', label: 'Levels', title: 'Entries over time by level' },
                  { value: 'lanes', label: laneBy, title: `A lane per ${laneBy === 'Steps' ? 'step' : 'source'}` },
                ]}
                value={prefs.chart.value}
                onchange={(v: 'levels' | 'lanes') => (prefs.chart.value = v)}
              />
            {/if}
          </div>
          {#if lanesShown}
            <LogLanes {start} onjump={jump} />
          {:else if viewer.histogram?.buckets.length}
            <LogChart
              histogram={viewer.histogram}
              {overview}
              range={{ from: viewer.applied.from, to: viewer.applied.to }}
              mode={prefs.time.value}
              {start}
              onrange={(a, b) => viewer.setRange(a, b)}
              onclear={() => viewer.setRange()}
            />
          {/if}
        {/if}
      </div>
    </section>
    {/if}

    {#if searched}
    <div class="tb query">
      <div class="q">
      <QueryInput
        bind:value={viewer.input}
        bind:field={queryField}
        invalid={!!viewer.queryError}
        fieldKeys={viewer.fieldKeys ?? []}
        fieldValues={viewer.fieldValues}
        sources={(s.sources ?? []).map((x) => x.value)}
        steps={(s.steps ?? []).map((x) => x.name)}
        history={logTabs.history}
        onsubmit={() => viewer.run()}
        onclear={() => {
          viewer.input = ''
          viewer.run()
          queryField?.focus()
        }}
      />
      </div>
      {#if ranged}
        <span class="chip range">
          <Clock size={12} />
          {formatTime(viewer.applied.from, prefs.time.value, start, days) || 'start'} – {formatTime(viewer.applied.to, prefs.time.value, start, days) || 'end'}
          <button type="button" class="chip-x" aria-label="Clear the time range" onclick={() => viewer.setRange()}><X size={12} /></button>
        </span>
      {/if}
      <span class="total" aria-live="polite">
        {viewer.loading ? 'Searching…' : viewer.applied.q || ranged ? `${count(viewer.total)} of ${count(s.entries)} entries` : `${count(viewer.total)} entries`}{#if viewer.view.context && (viewer.applied.q || ranged)}<span class="muted">{` · with ${viewer.view.context} around each`}</span>{/if}
      </span>
      <span class="spacer"></span>
      <span class="opt">
        <span class="label">Level</span>
        <SegmentedControl
          soft
          label="Minimum level"
          options={[
            { value: '', label: 'All' },
            { value: 'info', label: 'Info+' },
            { value: 'warn', label: 'Warn+' },
            { value: 'error', label: 'Errors' },
          ]}
          value={viewer.minLevel}
          onchange={(v) => viewer.setLevel(v)}
        />
      </span>
      <span class="opt">
        <span class="label" title="Fold lines repeated one after another">Fold</span>
        <SegmentedControl
          soft
          label="Fold repeated lines"
          options={[
            { value: 'off', label: 'No repeats' },
            { value: 'exact', label: 'Repeats' },
            { value: 'similar', label: 'Similar' },
          ]}
          value={viewer.view.repeats}
          onchange={(v: RepeatMode) => viewer.setView({ repeats: v })}
        />
      </span>
      <HighlightRules />
      <Popover side="bottom" align="end">
        {#snippet trigger(props)}
          <IconButton {...props} icon={Columns3} box active={viewer.columns.length > 0} label={viewer.columns.length ? `Columns (${viewer.columns.length})` : 'Columns'} />
        {/snippet}
        <div class="columns">
          <input class="col-filter" bind:value={columnFilter} placeholder="Find a field" aria-label="Find a field" />
          {#if !viewer.fieldKeys}
            <p class="muted">Reading fields…</p>
          {:else if !viewer.fieldKeys.length}
            <p class="muted">This log has no fields, only text.</p>
          {/if}
          <div class="col-list">
            {#each fieldsShown as k (k)}
              <label><input type="checkbox" checked={prefs.columns.value.includes(k)} onchange={() => viewer.toggleColumn(k)} /> <span>{k}</span></label>
            {/each}
          </div>
        </div>
      </Popover>
      <IconButton
        icon={SlidersHorizontal}
        box
        active={prefs.options.value}
        aria-expanded={prefs.options.value}
        label={prefs.options.value ? 'Put the options away' : `Options: around, output, times and lines${optionsSummary ? ` (${optionsSummary})` : ''}`}
        onclick={() => (prefs.options.value = !prefs.options.value)}
      />
    </div>
    {#if prefs.options.value}
    <div class="tb optionbar">
      <span class="label" title="Entries shown around each match, whatever the query (dimmed)">Around</span>
      <SegmentedControl
        soft
        label="Entries around each match"
        options={[
          { value: '0', label: 'Off' },
          { value: '3', label: '±3' },
          { value: '10', label: '±10' },
        ]}
        value={String(viewer.view.context)}
        onchange={(v) => viewer.setView({ context: Number(v) })}
      />
      <Toggle
        checked={viewer.view.output}
        label="Fold output"
        title="Fold runs of plain output lines (text without a level) into one row each"
        onchange={(on) => viewer.setView({ output: on })}
      />
      {#if s.timed > 0}
        <span class="label">Time</span>
        <SegmentedControl
          soft
          label="Times"
          options={[
            { value: 'local', label: 'Local' },
            { value: 'utc', label: 'UTC' },
            { value: 'relative', label: 'Since start' },
          ]}
          value={prefs.time.value}
          onchange={(v: TimeMode) => (prefs.time.value = v)}
        />
      {/if}
      <span class="label">Lines</span>
      <SegmentedControl
        soft
        label="Long lines"
        options={[
          { value: 'wrap', label: 'Wrap' },
          { value: 'scroll', label: 'One line' },
        ]}
        value={prefs.lines.value}
        onchange={(v: 'wrap' | 'scroll') => (prefs.lines.value = v)}
      />
    </div>
    {/if}
    {#if viewer.queryError}
      <p class="qerror">
        {viewer.queryError.message}
        {#if viewer.queryError.pos >= 0}<span class="muted">· at “{viewer.input.slice(viewer.queryError.pos, viewer.queryError.pos + 12)}”</span>{/if}
      </p>
    {:else if viewer.warnings.length}
      <p class="qwarn">{viewer.warnings.join(' · ')} — the term matches nothing</p>
    {/if}
    {/if}

    <div class="views">
      <SegmentedControl
        bind:value={viewer.tab}
        label="Views"
        options={[
          { value: 'entries', label: 'Entries', icon: List, count: viewer.total },
          ...(s.steps?.length || viewer.status ? [{ value: 'steps' as const, label: 'Steps', icon: Workflow, count: viewer.status ? viewer.status.run.flow.count.steps : s.steps!.length }] : []),
          ...(replayOffered ? [{ value: 'replay' as const, label: 'Replay', icon: History }] : []),
          { value: 'errors', label: 'Errors', icon: CircleX, count: s.groups },
          { value: 'fields', label: 'Fields', icon: Tag },
          { value: 'pins', label: 'Pins', icon: PinIcon, count: viewer.pins.length },
          ...(viewer.compare ? [{ value: 'compare' as const, label: 'Compare', icon: GitCompareArrows }] : []),
        ]}
      />
      {#if viewer.tab === 'pins' && viewer.pins.length}
        <span class="spacer"></span>
        <Button size="sm" tone="copy" icon={ClipboardCopy} onclick={() => copyPins(viewer, false)}>Copy pins as text</Button>
        <Button size="sm" tone="copy" icon={ClipboardCopy} onclick={() => copyPins(viewer, true)}>Copy as Markdown</Button>
        <Button size="sm" variant="ghost" tone="clear" icon={Eraser} onclick={() => viewer.clearPins()}>Unpin all</Button>
      {/if}
    </div>
    <div class="main">
      {#if viewer.tab === 'steps'}
        <LogSteps onjump={jump} onshow={() => (viewer.tab = 'entries')} />
      {:else if played}
        <LogReplay {active} onshow={() => (viewer.tab = 'entries')} />
      {:else if viewer.tab === 'replay'}
        <LoadRun workflow={s.workflows?.length === 1 ? s.workflows[0] : undefined} reading={viewer.reading} problem={viewer.problem} onread={(t, name) => viewer.readStatus(t, name)}>
          {#snippet hint()}
            {#if (s.workflows?.length ?? 0) > 1}
              This log has entries of {s.workflows!.length} runs, so none can be replayed from it alone.
            {:else if s.workflows?.length && !s.from}
              This log's entries have no times, so the run can't be replayed from it alone: <b>argo logs --timestamps</b> adds them.
            {/if}
            Your log stays: the status says when each step ran and how it ended, and the log what it printed.
          {/snippet}
        </LoadRun>
      {:else if viewer.tab === 'errors'}
        <LogGroups onjump={jump} onshow={() => (viewer.tab = 'entries')} />
      {:else if viewer.tab === 'fields'}
        <LogFields onshow={() => (viewer.tab = 'entries')} />
      {:else if viewer.tab === 'pins'}
        <LogPins onjump={jump} histogram={overview ?? viewer.histogram} />
      {:else if viewer.tab === 'compare' && viewer.compare}
        <LogCompare onjump={jump} />
      {:else if viewer.total === 0 && !viewer.loading}
        <EmptyState icon={Search} title="Nothing matches" description="Change the query or the time range." />
      {:else if viewer.selected !== null}
        <SplitPane id="logs" initial={0.62} min={260}>
          {#snippet first()}<LogList bind:this={list} onselect={selectRow} />{/snippet}
          {#snippet second()}<LogDetail index={viewer.selected!} onclose={closeEntry} onpick={(i) => jump(i)} />{/snippet}
        </SplitPane>
      {:else}
        <LogList bind:this={list} onselect={selectRow} />
      {/if}
    </div>
  </div>
{/if}

<style>
  .empty {
    height: 100%;
    display: grid;
    place-items: center;
  }
  .viewer {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bg-1);
  }
  /* Strips edge to edge: the files, the query, the options. */
  .tb {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .label {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .optionbar .label:not(:first-child) {
    margin-left: var(--s-2);
  }
  /* A choice and its name wrap together. */
  .opt {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .spacer {
    flex: 1;
  }
  /* The log at a glance, on the tool's wash: the facts on the left, how
     it went over time on the right. */
  .band {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3) var(--s-4);
    padding: var(--s-3) var(--s-4);
    background: var(--tool-wash);
    border-bottom: 1px solid var(--border);
  }
  .over-time {
    flex: 1 1 320px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .chart-head {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--control-h);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .hint {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .notime {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .q {
    flex: 0 1 420px;
    min-width: 260px;
    display: flex;
  }
  .total {
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
    color: var(--fg-1);
  }
  .qerror,
  .qwarn {
    flex: none;
    margin: 0;
    padding: var(--s-1) var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .qerror {
    color: var(--err);
  }
  .qwarn {
    color: var(--warn);
  }
  /* A file of the tab: on, in its own hue. */
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    max-width: 260px;
    height: var(--control-h-sm);
    padding: 0 2px 0 var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--tool-accent-soft);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-full);
  }
  .chip > :global(svg) {
    flex: none;
    color: var(--tool-accent);
  }
  .chip-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chip.range {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    background: var(--tool-accent-soft, var(--accent-soft));
    border-color: var(--tool-line, var(--accent));
  }
  .chip.range > :global(svg) {
    color: var(--tool-accent, var(--accent));
  }
  .views {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4) 0;
  }
  .sum {
    display: inline-flex;
    align-items: baseline;
    gap: var(--s-2);
    font-size: var(--fs-sm);
  }
  .sum b {
    font-weight: var(--fw-semibold);
  }
  .span {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .chip-x {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
    border-radius: var(--r-full);
  }
  .chip-x:hover {
    color: var(--fg-0);
    background: var(--bg-4);
  }
  .muted {
    color: var(--fg-2);
  }
  .live {
    font-size: var(--fs-xs);
  }
  .main {
    flex: 1;
    min-height: 0;
    padding: var(--s-3) var(--s-4) var(--s-4);
  }
  .menu {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 260px;
    padding: var(--s-2);
  }
  .menu p {
    margin: 0 0 var(--s-1);
    font-size: var(--fs-xs);
  }
  .menu .hint {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .menu button .muted {
    display: block;
    font-size: var(--fs-xs);
  }
  .menu button {
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .menu button:hover {
    background: var(--bg-3);
  }
  .columns {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    width: 280px;
    padding: var(--s-2);
  }
  .col-filter {
    height: var(--control-h);
    padding: 0 var(--s-2);
  }
  .col-list {
    max-height: 320px;
    overflow: auto;
  }
  .col-list label {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: 2px 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .col-list span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .columns p {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .sanitize {
    margin-top: var(--s-1);
    padding-top: var(--s-2);
    border-top: 1px solid var(--border);
  }
</style>
