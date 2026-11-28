<script lang="ts">
  import Button from '../../lib/components/Button.svelte'
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import { untrack, type Component } from 'svelte'
  import Bell from '@lucide/svelte/icons/bell'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleDot from '@lucide/svelte/icons/circle-dot'
  import FileText from '@lucide/svelte/icons/file-text'
  import ListChecks from '@lucide/svelte/icons/list-checks'
  import Package from '@lucide/svelte/icons/package'
  import Play from '@lucide/svelte/icons/play'
  import ScrollText from '@lucide/svelte/icons/scroll-text'
  import Server from '@lucide/svelte/icons/server'
  import Users from '@lucide/svelte/icons/users'
  import Variable from '@lucide/svelte/icons/variable'
  import Workflow from '@lucide/svelte/icons/workflow'
  import Skeleton from '../../lib/components/Skeleton.svelte'
  import Badge from '../../lib/components/Badge.svelte'
  import DetailHead from '../../lib/components/DetailHead.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import LensGrid from '../../lib/components/LensGrid.svelte'
  import SearchInput from '../../lib/components/SearchInput.svelte'
  import Graph, { graphTool, statusIcon, statusTool, type GraphNode } from '../../lib/components/Graph.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { PlaybookNode } from '../../lib/api/ansible'
  import { ansibleTabs } from './tabs.svelte'
  import { runColours } from './runColours'
  import { isAbort } from '../../lib/api/client'
  import { analyzeAnsible, type AnsibleAnalysis, type AnsibleSource, type AnsibleTask } from '../../lib/api/ansible'
  import ProblemItem from '../lint/ProblemItem.svelte'

  // A playbook the way ansible-playbook runs it: plays in order, and in
  // each fact gathering, pre_tasks, roles (dependencies first), tasks
  // and post_tasks, with handler flushes; roles and includes opened in
  // place. Variables show where they are defined, highest precedence
  // first. An inventory shows as groups and hosts.
  interface Props {
    path: string
    overrides?: Record<string, string>
    reload?: number
    onopen: (s: { file: string; line: number }) => void
    onstatus?: (text: string) => void
  }

  let { path, overrides = {}, reload = 0, onopen, onstatus }: Props = $props()

  let data = $state.raw<AnsibleAnalysis | null>(null)
  let error = $state<string | null>(null)
  let ctrl: AbortController | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  async function load() {
    ctrl?.abort()
    const c = new AbortController()
    ctrl = c
    try {
      const r = await analyzeAnsible({ path, overrides }, c.signal)
      if (c.signal.aborted) return
      data = r
      error = null
    } catch (e) {
      if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
    }
  }

  $effect(() => {
    void [path, reload]
    void JSON.stringify(overrides)
    untrack(() => {
      clearTimeout(timer)
      timer = setTimeout(load, data ? 250 : 0)
    })
  })

  const pb = $derived(data?.kind === 'playbook' ? data.playbook : null)
  const inv = $derived(data?.kind === 'inventory' ? data.inventory : null)
  const problems = $derived(pb?.problems ?? inv?.problems ?? [])
  const bad = $derived(problems.filter((p) => p.severity !== 'info').length)

  // What the detail pane shows.
  type Selection =
    | { kind: 'task'; task: AnsibleTask }
    | { kind: 'var'; name: string }
    | { kind: 'group'; name: string }
    | { kind: 'host'; name: string }
    | { kind: 'node'; node: PlaybookNode }
    | null
  let sel = $state.raw<Selection>(null)

  function count(ts: AnsibleTask[]): number {
    return ts.reduce((n, t) => n + (t.kind === 'section' || t.kind === 'facts' || t.kind === 'flush' ? 0 : 1) + count(t.children), 0)
  }
  $effect(() => {
    if (!data) return onstatus?.('')
    if (inv) return onstatus?.(`inventory · ${inv.groups.length} groups · ${inv.hosts.reduce((n, h) => n + h.count, 0)} hosts`)
    if (pb) {
      const steps = pb.kind === 'tasks' ? count(pb.tasks) : pb.plays.reduce((n, p) => n + count(p.steps), 0)
      onstatus?.(`${pb.kind === 'tasks' ? 'task file' : pb.plays.length + ' plays'} · ${steps} steps · ${pb.roles.length} roles · ${bad ? bad + ' problems' : 'no problems'}`)
    }
  })

  // --- the tree ---
  let collapsed = $state<Record<string, boolean>>({})
  let filter = $state('')
  const needle = $derived(filter.trim().toLowerCase())

  function matches(t: AnsibleTask): boolean {
    if (!needle) return true
    return (t.name + ' ' + (t.module ?? '') + ' ' + (t.detail ?? '')).toLowerCase().includes(needle) || t.children.some(matches)
  }

  function jump(s: AnsibleSource | undefined, fallback = path) {
    if (s) onopen({ file: s.file || fallback, line: s.line })
  }

  const kindLabel: Record<string, string> = { include: 'include', import: 'import', role: 'role', block: 'block', handler: 'handler' }

  // Variables, grouped by name (the list is highest precedence first).
  let varFilter = $state('')
  const varNames = $derived.by(() => {
    const m = new Map<string, number>()
    for (const v of pb?.variables ?? []) m.set(v.name, (m.get(v.name) ?? 0) + 1)
    const f = varFilter.trim().toLowerCase()
    return [...m.entries()].filter(([n]) => !f || n.toLowerCase().includes(f))
  })

  const allHandlers = $derived([...(pb?.handlers ?? []), ...(pb?.plays ?? []).flatMap((p) => p.handlers)])
  function selectHandler(name: string) {
    const h = allHandlers.find((x) => x.name === name || x.listen.includes(name))
    if (h) sel = { kind: 'task', task: h }
  }

  const role = $derived.by(() => {
    const s = sel
    return s?.kind === 'task' && s.task.kind === 'role' ? pb?.roles.find((r) => r.name === s.task.role) : undefined
  })
  const base = (f: string | undefined) => (f ? f.split('/').pop()! : '')
  const where = (s: AnsibleSource | undefined) => (s ? (s.file && s.file !== path ? `${base(s.file)}:${s.line}` : `line ${s.line}`) : '')

  // --- the map: plays → roles → task files, handlers off their
  // notifiers; dashed edges are includes decided while running ---
  let view = $state<'steps' | 'map'>('steps')
  const pgraph = $derived(data?.kind === 'playbook' ? data.graph : null)

  // A log loaded in the Ansible log tool (its current tab) colours the
  // map. The run of this playbook is picked when the log names it
  // (PLAYBOOK: with -v).
  const runs = $derived(ansibleTabs.current?.log.runs ?? [])
  let colourBy = $state('none') // a run's block index, or "none"
  const runItems = $derived([
    { value: 'none', label: 'No run colours' },
    ...runs.map((r, i) => ({ value: String(r.block), label: `Run ${i + 1}${r.run.playbook ? ' · ' + r.run.playbook : ''} (log line ${r.from})` })),
  ])
  // Picked again when another log loads or another playbook opens.
  $effect(() => {
    const loaded = runs
    const name = base(path)
    untrack(() => {
      colourBy = String(loaded.find((r) => r.run.playbook && r.run.playbook === name)?.block ?? 'none')
    })
  })
  const colours = $derived.by(() => {
    const r = runs.find((x) => String(x.block) === colourBy)
    return pgraph && r ? runColours(pgraph, r.run) : null
  })
  const graphNodes = $derived<GraphNode[]>(
    (pgraph?.nodes ?? []).map((n) => ({
      id: n.id,
      label: n.label,
      sub: (n.sub ?? n.kind) + (n.tasks ? ` · ${n.tasks} ${n.tasks === 1 ? 'task' : 'tasks'}` : ''),
      group: n.kind,
      icon: kindIcon[n.kind],
      missing: n.missing && !n.external,
      status: colours?.get(n.id),
    })),
  )
  const kindIcon: Record<string, Component> = { play: Play, role: Package, tasks: ListChecks, handler: Bell }
  const taskIcon: Record<string, Component> = { role: Package, handler: Bell, include: ListChecks, import: ListChecks, block: ListChecks }
  /** A step's hue: the one the map gives a role, a task file or a
   *  handler; none for a plain task. */
  function taskTool(kind: string): string | undefined {
    const g = kind === 'role' ? 'role' : kind === 'handler' ? 'handler' : kind === 'include' || kind === 'import' ? 'tasks' : ''
    return g ? graphTool(g) : undefined
  }
  // The details take the colour of what is selected: a run's status, or
  // the hue of a map node or a step.
  const detailTool = $derived.by(() => {
    const s = sel
    if (s?.kind === 'node') {
      const c = colours?.get(s.node.id)
      return c ? statusTool[c] : graphTool(s.node.kind)
    }
    return s?.kind === 'task' ? taskTool(s.task.kind) : undefined
  })
  const detailStatus = $derived(sel?.kind === 'node' && !!colours?.get(sel.node.id))
  // Ansible's variable precedence has 22 levels; 1 is the lowest.
  const TOP_RANK = 22
  const graphEdges = $derived((pgraph?.edges ?? []).map((e) => ({ from: e.from, to: e.to, label: e.kind, dashed: e.dynamic })))
  const legend = $derived(
    colours
      ? [
          { group: 's-failed', label: 'failed' },
          { group: 's-changed', label: 'changed' },
          { group: 's-ok', label: 'ok' },
          { group: 's-rescued', label: 'rescued' },
          { group: 's-never', label: 'never ran' },
        ]
      : [
          { group: 'play', label: 'play', icon: Play },
          { group: 'role', label: 'role', icon: Package },
          { group: 'tasks', label: 'task file', icon: ListChecks },
          { group: 'handler', label: 'handler', icon: Bell },
        ],
  )
  function selectNode(id: string) {
    const n = pgraph?.nodes.find((x) => x.id === id)
    if (n) sel = { kind: 'node', node: n }
  }
  // Where a node is written: a role opens at its tasks/main.yml.
  function openNode(n: PlaybookNode) {
    if (!n.file) return
    onopen({ file: n.kind === 'role' ? `${n.file}/tasks/main.yml` : n.file, line: n.line ?? 1 })
  }

  // --- inventory ---
  const groupBy = $derived(new Map((inv?.groups ?? []).map((g) => [g.name, g])))
  const hostBy = $derived(new Map((inv?.hosts ?? []).map((h) => [h.name, h])))
  const roots = $derived((inv?.groups ?? []).filter((g) => g.name === 'all' || !(inv?.groups ?? []).some((p) => p.children.includes(g.name))))
</script>

{#snippet tree(list: AnsibleTask[], id: string, depth: number)}
  <ul class="tree" class:nested={depth > 0}>
    {#each list as t, i (i)}
      {@const key = `${id}/${i}`}
      {#if matches(t)}
        <li>
          <div class="row" class:sel={sel?.kind === 'task' && sel.task === t} class:section={t.kind === 'section'} class:meta={t.kind === 'facts' || t.kind === 'flush'}>
            {#if t.children.length}
              <button type="button" class="twist" onclick={() => (collapsed = { ...collapsed, [key]: !collapsed[key] })} aria-label={collapsed[key] ? 'Expand' : 'Collapse'} aria-expanded={!collapsed[key]}>
                {#if collapsed[key]}<ChevronRight size={12} />{:else}<ChevronDown size={12} />{/if}
              </button>
            {:else}
              <span class="twist"></span>
            {/if}
            <button type="button" class="tname" onclick={() => (sel = { kind: 'task', task: t })} ondblclick={() => jump(t.source)} title="Select; double-click opens where it is written">
              {#if kindLabel[t.kind]}<span class="tkind" class:hued={!!taskTool(t.kind)} style:--tool={taskTool(t.kind)}>{kindLabel[t.kind]}</span>{/if}
              <span>{t.name}</span>
              {#if t.module && t.kind === 'task' && !t.name.startsWith(t.module)}<span class="tmod">{t.module.replace(/^ansible\.(builtin|legacy)\./, '')}</span>{/if}
              {#if t.notify.length}<span class="tkind hued" style:--tool={graphTool('handler')} title="Notifies"><Bell size={10} />{t.notify.join(', ')}</span>{/if}
              {#if t.dynamic}<span class="tflag">dynamic</span>{/if}
              {#if t.missing}<span class="tflag err">not found</span>{/if}
              {#if t.when}<span class="twhen">when {t.when}</span>{/if}
            </button>
          </div>
          {#if t.children.length && !collapsed[key]}{@render tree(t.children, key, depth + 1)}{/if}
        </li>
      {/if}
    {/each}
  </ul>
{/snippet}

{#snippet group(name: string, depth: number, seen: string[])}
  {@const g = groupBy.get(name)}
  <li>
    <button type="button" class="row gname" class:sel={sel?.kind === 'group' && sel.name === name} onclick={() => (sel = { kind: 'group', name })}>
      <span class="tkind hued" style:--tool={graphTool('role')}>group</span> {name}
      {#if g?.vars.length}<span class="muted">{g.vars.length} vars</span>{/if}
    </button>
    {#if g && !seen.includes(name)}
      <ul class="tree nested">
        {#each g.hosts as h (h)}
          <li>
            <button type="button" class="row" class:sel={sel?.kind === 'host' && sel.name === h} onclick={() => (sel = { kind: 'host', name: h })}>
              <span class="tkind">host</span> <span class="mono">{h}</span>
              {#if (hostBy.get(h)?.count ?? 1) > 1}<span class="muted">{hostBy.get(h)!.count} hosts</span>{/if}
            </button>
          </li>
        {/each}
        {#each g.children as c (c)}{@render group(c, depth + 1, [...seen, name])}{/each}
      </ul>
    {/if}
  </li>
{/snippet}

<div class="ansible">
  {#if error && !data}
    <EmptyState icon={ScrollText} title="Can't read this Ansible file" description={error}>
      <Button size="sm" onclick={load}>Try again</Button>
    </EmptyState>
  {:else if !data}
    <div class="loading" aria-busy="true" aria-label="Reading the files"><Skeleton lines={8} /></div>
  {:else}
    <LensGrid sideLabel="Ansible file" detailLabel="Selected item" {detailTool} {detailStatus}>
      {#snippet side()}
        {#if error}<ErrorNote inline message={`Showing the last result; reading again failed: ${error}`} retry={load} />{/if}
        <section>
          <p class="lead">
            <Badge tone="accent">{inv ? 'Inventory' : pb?.kind === 'tasks' ? 'Task file' : 'Playbook'}</Badge>
            {#if pb?.role}<Badge>role {pb.role}</Badge>{/if}
          </p>
          {#if pb && pb.kind === 'playbook'}<p class="note">Steps are in the order Ansible runs them, whatever their order in the file.</p>{/if}
        </section>

        {#if pb?.roles.length}
          <section>
            <h3>Roles <span class="count">{pb.roles.length}</span></h3>
            <ul class="rows">
              {#each pb.roles as r (r.name)}
                <li class="role hued" style:--tool={graphTool('role')}>
                  <span class="trow">
                    <Tile icon={Package} size="sm" status={!r.found && !r.external ? 'warn' : undefined} />
                    <span class="rname">{r.name}</span>
                    <span class="end muted rwhere">
                      {#if r.external}external{:else if !r.found}not in the folder{:else}{r.path}{r.elsewhere ? ' (another repository)' : ''}{/if}
                    </span>
                  </span>
                  {#if r.external}<p class="note">Installed when the playbook runs.</p>{/if}
                  {#if r.dependencies.length}<p class="note">depends on {r.dependencies.join(', ')}</p>{/if}
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if pb?.variables.length}
          <section>
            <h3>Variables <span class="count">{varNames.length}</span></h3>
            <SearchInput bind:value={varFilter} placeholder="Filter variables" label="Filter variables" />
            <ul class="rows vlist">
              {#each varNames as [name, n] (name)}
                <li>
                  <button type="button" class="trow" class:on={sel?.kind === 'var' && sel.name === name} onclick={() => (sel = { kind: 'var', name })}>
                    <span class="mono vname">{name}</span>
                    {#if n > 1}<span class="end muted">{n} places</span>{/if}
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if pb?.files.length}
          <section>
            <h3>Files read <span class="count">{pb.files.length}</span></h3>
            <ul class="rows">
              {#each pb.files as f (f.path)}
                <li class="trow">
                  <FileText size={14} />
                  <button type="button" class="link mono fpath" onclick={() => onopen({ file: f.path, line: 1 })} title={f.path}>{f.path}</button>
                  <span class="end muted">{f.role}{f.read ? '' : ' · not read'}</span>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        <section>
          <h3>Problems {#if problems.length}<span class="count">{problems.length}</span>{/if}</h3>
          <ul class="problems">
            {#each problems as p, i (i)}
              <ProblemItem severity={p.severity} message={p.message} hint={p.hint} where={where(p.source)} onjump={() => jump(p.source)} />
            {:else}
              <li class="note ok"><CircleCheck size={14} /> No problems found.</li>
            {/each}
          </ul>
        </section>
      {/snippet}

      {#snippet main()}
        {#if pb}
          <nav class="bar">
            <SegmentedControl
              soft
              label="View"
              options={[
                { value: 'steps', label: 'Steps', icon: ListChecks, title: 'Every step in the order Ansible runs it' },
                { value: 'map', label: 'Map', icon: Workflow, title: 'Plays, roles, task files and handlers, and how they pull each other in' },
              ]}
              bind:value={view}
            />
            {#if view === 'steps'}
              <SearchInput bind:value={filter} placeholder="Filter tasks" label="Filter tasks" />
              <span class="end"><Button size="sm" variant="ghost" onclick={() => (collapsed = {})}>Expand all</Button></span>
            {:else if runs.length}
              <span class="end"><Select items={runItems} bind:value={colourBy} label="Colour by a run of the loaded log" /></span>
            {:else}
              <span class="end muted">Load a log in Ansible log to colour the map by a run</span>
            {/if}
          </nav>
          {#if view === 'map'}
            <div class="map">
              {#if graphNodes.length}
                <Graph nodes={graphNodes} edges={graphEdges} label="Map of {base(path)}: plays, roles, task files and handlers" {legend} selected={sel?.kind === 'node' ? sel.node.id : null} solidEdge="decided when read" dashedEdge="include, decided while running" missingNode="not in this folder" onselect={selectNode} />
              {:else}
                <EmptyState icon={ScrollText} title="Nothing to draw" description="This file pulls in no roles, task files or handlers." />
              {/if}
            </div>
          {:else}
          <div class="scroll">
            {#if pb.kind === 'tasks'}
              {@render tree(pb.tasks, 't', 0)}
              {#if pb.handlers.length}
                <h4 class="hhead">Handlers of role {pb.role}</h4>
                {@render tree(pb.handlers, 'h', 0)}
              {/if}
            {:else}
              {#each pb.plays as pl, pi (pi)}
                <section class="play">
                  <h4 class="phead hued" style:--tool={graphTool('play')}>
                    <Tile icon={Play} size="sm" solid />
                    <button type="button" class="link" onclick={() => jump(pl.source)}>Play {pl.name}</button>
                    {#if pl.hosts && pl.hosts !== pl.name}<span class="muted">hosts {pl.hosts}</span>{/if}
                    {#if pl.imported}<Badge>from {base(pl.imported)}</Badge>{/if}
                  </h4>
                  {@render tree(pl.steps, `p${pi}`, 0)}
                  {#if pl.handlers.length}
                    <p class="hhead">Handlers (run when notified)</p>
                    {@render tree(pl.handlers, `p${pi}h`, 0)}
                  {/if}
                </section>
              {:else}
                <EmptyState icon={ScrollText} title="No plays" description="This playbook has no plays." />
              {/each}
            {/if}
          </div>
          {/if}
        {:else if inv}
          <div class="scroll">
            <ul class="tree">
              {#each roots as g (g.name)}{@render group(g.name, 0, [])}{/each}
            </ul>
          </div>
        {/if}
      {/snippet}

      {#snippet detail()}
        {#if sel?.kind === 'node'}
          {@const n = sel.node}
          {@const c = colours?.get(n.id)}
          <DetailHead icon={c ? statusIcon[c] : (kindIcon[n.kind] ?? ListChecks)} title={n.label} onopen={n.file ? () => openNode(n) : undefined}>
            <Badge tone="accent">{n.kind === 'tasks' ? 'task file' : n.kind}</Badge>
            {#if n.external}<Badge>external</Badge>{/if}
            {#if n.missing && !n.external}<Badge tone="err">not found</Badge>{/if}
            {#if n.assumed}<Badge tone="warn">assumed</Badge>{/if}
            {#if c}<Badge tone={c === 'failed' ? 'err' : c === 'changed' ? 'warn' : c === 'ok' ? 'ok' : c === 'rescued' ? 'accent' : 'neutral'}>{c === 'never' ? 'never ran' : c}</Badge>{/if}
          </DetailHead>
          <dl>
            {#if n.file}<dt>Where</dt><dd class="mono">{n.file}{n.line ? `:${n.line}` : ''}</dd>{/if}
            {#if n.tasks}<dt>Tasks</dt><dd>{n.tasks} directly inside</dd>{/if}
            {#if n.assumed}<dt>Resolved</dt><dd>The file name holds a variable with one definition, so codec assumes this file.</dd>{/if}
            {#if n.candidates?.length}
              <dt>One of</dt>
              <dd><ul class="plain">{#each n.candidates as c (c)}<li class="mono">{c}</li>{/each}</ul><span class="muted">The variable has several definitions; the first wins by precedence.</span></dd>
            {/if}
            {#if n.sub?.includes('decided while running')}<dt>Target</dt><dd class="muted">Decided while running: the variable isn't defined where codec can see it.</dd>{/if}
          </dl>
        {:else if sel?.kind === 'task'}
          {@const t = sel.task}
          <DetailHead icon={taskIcon[t.kind] ?? CircleDot} title={t.name} onopen={() => jump(t.source)}>
            {#if t.kind !== 'task'}<Badge tone="accent">{t.kind}</Badge>{/if}
            {#if t.dynamic}<Badge>dynamic</Badge>{/if}
            {#if t.missing}<Badge tone="err">not found</Badge>{/if}
          </DetailHead>
          <dl>
            {#if t.module}<dt>Module</dt><dd class="mono">{t.module}</dd>{/if}
            {#if t.detail}<dt>{t.kind === 'include' || t.kind === 'import' || t.kind === 'role' ? 'Target' : 'Arguments'}</dt><dd class="mono">{t.detail}</dd>{/if}
            {#if t.role}<dt>Role</dt><dd>{t.role}</dd>{/if}
            {#if t.when}<dt>When</dt><dd class="mono">{t.when}</dd>{/if}
            {#if t.loop}<dt>Loop</dt><dd class="mono">{t.loop}</dd>{/if}
            {#if t.register}<dt>Registers</dt><dd class="mono">{t.register}</dd>{/if}
            {#if t.notify.length}<dt>Notifies</dt><dd>{#each t.notify as n, i (n)}{i ? ', ' : ''}<button type="button" class="link" onclick={() => selectHandler(n)}>{n}</button>{/each}</dd>{/if}
            {#if t.listen.length}<dt>Listens to</dt><dd>{t.listen.join(', ')}</dd>{/if}
            {#if t.tags.length}<dt>Tags</dt><dd>{t.tags.join(', ')}</dd>{/if}
            {#if t.source}<dt>Written at</dt><dd><button type="button" class="link" onclick={() => jump(t.source)}>{t.source.file || path}:{t.source.line}</button></dd>{/if}
            {#if t.children.length}<dt>Contains</dt><dd>{count(t.children)} steps</dd>{/if}
          </dl>
          {#if role}
            <h3>Role {role.name}</h3>
            <dl>
              <dt>Folder</dt><dd class="mono">{role.path || 'not found'}</dd>
              {#if role.parts.length}<dt>Has</dt><dd>{role.parts.join(', ')}</dd>{/if}
              {#if role.dependencies.length}<dt>Depends on</dt><dd>{role.dependencies.join(', ')} (run first)</dd>{/if}
            </dl>
          {/if}
          {#if t.kind === 'flush'}<p class="note">Handlers notified so far run here, once each.</p>{/if}
        {:else if sel?.kind === 'var'}
          {@const name = sel.name}
          {@const defs = (pb?.variables ?? []).filter((v) => v.name === name)}
          <DetailHead icon={Variable} title={name} mono>
            {#if defs.length}<Badge tone="ok" solid mono>{defs[0].value}</Badge>{/if}
          </DetailHead>
          <p class="note">Where it is defined, highest precedence first (Ansible's variable precedence). group_vars and host_vars apply only to hosts of that group or host.</p>
          <h3>Precedence · higher wins</h3>
          <ol class="ladder">
            {#each defs as d, i (i)}
              <li class:wins={i === 0}>
                <span class="lv">{d.kind}{d.scope ? ` (${d.scope})` : ''}</span>
                <span class="meter" title="Level {d.rank} of {TOP_RANK}"><i style:width="{(d.rank / TOP_RANK) * 100}%"></i></span>
              </li>
            {/each}
          </ol>
          <table class="tbl defs">
            <thead><tr><th>Level</th><th>Value</th><th>Where</th></tr></thead>
            <tbody>
              {#each defs as d, i (i)}
                <tr class:wins={i === 0 && defs.length > 1}>
                  <td>{d.kind}{d.scope ? ` (${d.scope})` : ''}{#if i === 0 && defs.length > 1} <Badge tone="ok">wins</Badge>{/if}</td>
                  <td class="mono">{d.value}</td>
                  <td><button type="button" class="link" onclick={() => jump(d.source)}>{where(d.source)}</button></td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else if sel?.kind === 'group'}
          {@const g = groupBy.get(sel.name)}
          <DetailHead icon={Users} title="Group {sel.name}" onopen={g?.source ? () => jump(g.source) : undefined} />
          <dl>
            <dt>Hosts</dt><dd>{g?.hosts.length ? g.hosts.join(', ') : 'none directly'}</dd>
            {#if g?.children.length}<dt>Child groups</dt><dd>{g.children.join(', ')}</dd>{/if}
          </dl>
          {#if g?.vars.length}
            <h3>Variables</h3>
            <table class="tbl"><tbody>{#each g.vars as v, i (i)}<tr><th scope="row" class="mono">{v.name}</th><td class="mono">{v.value}</td></tr>{/each}</tbody></table>
          {/if}
        {:else if sel?.kind === 'host'}
          {@const h = hostBy.get(sel.name)}
          <DetailHead icon={Server} title={sel.name} mono onopen={h?.source ? () => jump(h.source) : undefined}>
            {#if (h?.count ?? 1) > 1}<Badge>{h!.count} hosts</Badge>{/if}
          </DetailHead>
          <dl><dt>Groups</dt><dd>{h?.groups.join(', ')}</dd></dl>
          {#if h?.vars.length}
            <h3>Host variables</h3>
            <table class="tbl"><tbody>{#each h.vars as v, i (i)}<tr><th scope="row" class="mono">{v.name}</th><td class="mono">{v.value}</td></tr>{/each}</tbody></table>
          {/if}
        {:else}
          <p class="note">{inv ? 'Select a group or host.' : 'Select a task, or a variable to see where it is defined.'}</p>
        {/if}
      {/snippet}
    </LensGrid>
  {/if}
</div>

<style>
  .ansible {
    height: 100%;
    min-height: 0;
  }
  .loading {
    padding: var(--s-4);
    color: var(--fg-2);
  }
  .role .trow {
    padding: 0;
  }
  .rname {
    font-weight: var(--fw-medium);
    color: var(--fg-0);
  }
  .rwhere,
  .fpath,
  .vname {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .role .note {
    margin: 0 0 var(--s-1) var(--control-h-sm);
  }
  .vlist {
    max-height: 40vh;
    overflow: auto;
    margin-top: var(--s-2);
  }
  .map {
    flex: 1;
    min-height: 0;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: var(--s-3);
  }
  .play {
    margin-bottom: var(--s-4);
  }
  .phead {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: 0 0 var(--s-1);
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    background: var(--tool-accent-soft);
    border-radius: var(--r-md);
  }
  .phead .link {
    color: var(--fg-0);
  }
  .hhead {
    margin: var(--s-3) 0 var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .tree {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tree.nested {
    margin-left: 10px;
    padding-left: var(--s-2);
    border-left: 1px solid var(--border);
  }
  .row {
    display: flex;
    align-items: baseline;
    gap: 2px;
    width: 100%;
    min-height: var(--control-h-sm);
    padding: var(--s-1);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: var(--r-sm);
    font-size: var(--fs-sm);
  }
  .row:hover {
    background: var(--bg-3);
  }
  .row.sel {
    background: var(--tool-accent-soft, var(--accent-soft));
  }
  .row.section .tname {
    font-weight: var(--fw-semibold);
    color: var(--fg-1);
  }
  .row.meta .tname {
    font-style: italic;
    color: var(--fg-2);
  }
  .twist {
    flex: 0 0 16px;
    display: inline-flex;
    justify-content: center;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
  }
  .tname {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--s-2);
    flex: 1;
    min-width: 0;
    padding: 0;
    text-align: left;
    color: inherit;
    background: none;
    border: none;
    font-size: inherit;
  }
  .gname {
    font-weight: var(--fw-medium);
  }
  /* A step's kind and what it notifies: a small mark in the hue the map
     gives the same thing (role, task file, handler). */
  .tkind {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 0 var(--s-1);
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
    color: var(--fg-2);
    background: var(--bg-3);
    border-radius: var(--r-sm);
  }
  .tkind.hued {
    color: var(--tool-ink);
    background: var(--tool-accent-soft);
  }
  .tmod {
    padding: 0 var(--s-1);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-1);
    background: var(--bg-3);
    border-radius: var(--r-sm);
  }
  .tflag {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .tflag.err {
    color: var(--err);
  }
  .twhen {
    flex-basis: 100%;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--syn-expr-tpl);
    overflow-wrap: anywhere;
  }
  .ladder {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    margin: 0 0 var(--s-3);
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
  }
  .ladder li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
    align-items: center;
    gap: var(--s-3);
    color: var(--fg-1);
  }
  .ladder li.wins {
    color: var(--fg-0);
    font-weight: var(--fw-medium);
  }
  .lv {
    overflow-wrap: anywhere;
  }
  .meter {
    height: calc(var(--s-1) * 1.5);
    overflow: hidden;
    background: var(--bg-4);
    border-radius: var(--r-full);
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--fg-2);
    border-radius: var(--r-full);
  }
  .wins .meter i {
    background: var(--ok);
  }
  tr.wins td {
    background: var(--ok-soft);
  }
</style>
