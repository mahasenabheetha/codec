<script lang="ts" module>
  import type { Component } from 'svelte'
  import Box from '@lucide/svelte/icons/box'
  import Clock from '@lucide/svelte/icons/clock'
  import FileText from '@lucide/svelte/icons/file-text'
  import Gauge from '@lucide/svelte/icons/gauge'
  import Globe from '@lucide/svelte/icons/globe'
  import HardDrive from '@lucide/svelte/icons/hard-drive'
  import KeyRound from '@lucide/svelte/icons/key-round'
  import Lock from '@lucide/svelte/icons/lock'
  import Network from '@lucide/svelte/icons/network'
  import Puzzle from '@lucide/svelte/icons/puzzle'
  import Shield from '@lucide/svelte/icons/shield'
  import { graphTool } from '../../lib/components/Graph.svelte'
  import type { Hue } from '../../lib/tools'

  // Colour groups for kinds in the graph and on cards.
  const groups: Record<string, string> = {
    Deployment: 'workload', StatefulSet: 'workload', DaemonSet: 'workload', ReplicaSet: 'workload', Job: 'workload',
    CronJob: 'workload', Pod: 'workload', Rollout: 'workload', ReplicationController: 'workload',
    Service: 'network', Ingress: 'network', NetworkPolicy: 'network', Gateway: 'network', HTTPRoute: 'network',
    ConfigMap: 'config', Secret: 'config',
    PersistentVolumeClaim: 'storage', PersistentVolume: 'storage', StorageClass: 'storage',
    ServiceAccount: 'rbac', Role: 'rbac', ClusterRole: 'rbac', RoleBinding: 'rbac', ClusterRoleBinding: 'rbac',
    HorizontalPodAutoscaler: 'scaling', PodDisruptionBudget: 'scaling',
  }
  export const kindGroup = (kind: string) => groups[kind] ?? 'other'

  // Each kind's hue and icon in the graph (3.12.0): kinds of one group
  // differ, as a Service and an Ingress do. Another kind takes its group's.
  const workload = { hue: 'indigo', icon: Box } as const
  const job = { hue: 'orchid', icon: Clock } as const
  const route = { hue: 'teal', icon: Globe } as const
  const volume = { hue: 'peach', icon: HardDrive } as const
  const access = { hue: 'pink', icon: KeyRound } as const
  const scale = { hue: 'violet', icon: Gauge } as const
  const looks: Record<string, { hue: Hue; icon: Component }> = {
    Deployment: workload, StatefulSet: workload, DaemonSet: workload, ReplicaSet: workload, Pod: workload, Rollout: workload, ReplicationController: workload,
    Job: job, CronJob: job,
    Service: { hue: 'cyan', icon: Network }, Ingress: route, Gateway: route, HTTPRoute: route, NetworkPolicy: { hue: 'cyan', icon: Shield },
    ConfigMap: { hue: 'lime', icon: FileText }, Secret: { hue: 'pink', icon: Lock },
    PersistentVolumeClaim: volume, PersistentVolume: volume, StorageClass: volume,
    ServiceAccount: access, Role: access, ClusterRole: access, RoleBinding: access, ClusterRoleBinding: access,
    HorizontalPodAutoscaler: scale, PodDisruptionBudget: scale,
  }

  /** A kind on a tile, as the graph draws it (cards, document lists):
   *  its icon, and its hue as a --tool; a kind codec doesn't know is a
   *  grey puzzle piece. */
  export function kindLook(kind: string): { icon: Component; tool: string } {
    const l = looks[kind]
    return { icon: l?.icon ?? Puzzle, tool: graphTool(kindGroup(kind), l?.hue) }
  }
</script>

<script lang="ts">
  import Boxes from '@lucide/svelte/icons/boxes'
  import ChartPie from '@lucide/svelte/icons/chart-pie'
  import Container from '@lucide/svelte/icons/container'
  import Cpu from '@lucide/svelte/icons/cpu'
  import Eye from '@lucide/svelte/icons/eye'
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import Link2 from '@lucide/svelte/icons/link-2'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Workflow from '@lucide/svelte/icons/workflow'
  import { SvelteSet } from 'svelte/reactivity'
  import Badge from '../../lib/components/Badge.svelte'
  import Graph from '../../lib/components/Graph.svelte'
  import SearchInput from '../../lib/components/SearchInput.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import VirtualList from '../../lib/components/VirtualList.svelte'
  import { hueVar } from '../../lib/tools'
  import type { K8sAnalysis, K8sSource } from '../../lib/api/k8s'
  import ProblemItem from '../lint/ProblemItem.svelte'
  import { shares } from './quantity'

  // What a set of manifests contains and how it connects: cards per
  // object, a relationship graph, an inventory and reference problems.
  interface Props {
    data: K8sAnalysis
    onopen: (s: K8sSource) => void
  }

  let { data, onopen }: Props = $props()

  let tab = $state<'cards' | 'graph' | 'inventory' | 'refs'>('cards')
  let filter = $state('')
  const revealed = new SvelteSet<string>()

  const findings = $derived(data.graph.findings)
  const warnings = $derived(findings.filter((f) => f.severity === 'warning').length)
  // Workloads first, then what exposes, configures, stores and guards them.
  const groupOrder = ['workload', 'network', 'config', 'storage', 'rbac', 'scaling', 'other']
  const sorted = $derived(
    [...data.cards].sort(
      (a, b) =>
        groupOrder.indexOf(kindGroup(a.kind)) - groupOrder.indexOf(kindGroup(b.kind)) ||
        a.kind.localeCompare(b.kind) ||
        a.name.localeCompare(b.name),
    ),
  )
  const cards = $derived.by(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return sorted
    return sorted.filter((c) => `${c.kind} ${c.name} ${c.namespace ?? ''}`.toLowerCase().includes(q))
  })
  // Cards are windowed a row at a time (a big folder has thousands of
  // objects); as many fit a row as the old auto-fill grid put there.
  const minCard = 300
  let cardsEl = $state<HTMLDivElement>()
  let columns = $state(1)
  $effect(() => {
    const el = cardsEl
    if (!el) return
    const ro = new ResizeObserver(() => {
      const cs = getComputedStyle(el)
      const width = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      const gap = parseFloat(cs.rowGap) || 12
      columns = Math.max(1, Math.floor((width + gap) / (minCard + gap)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  })
  const cardRows = $derived.by(() => {
    const out: (typeof cards)[] = []
    for (let i = 0; i < cards.length; i += columns) out.push(cards.slice(i, i + columns))
    return out
  })
  const graphNodes = $derived(
    data.graph.nodes.map((n) => ({ id: n.id, label: n.name, sub: n.kind + (n.missing ? ' · not here' : ''), group: kindGroup(n.kind), missing: n.missing, ...looks[n.kind] })),
  )
  const graphEdges = $derived(data.graph.edges.map((e) => ({ from: e.from, to: e.to, label: e.label ? `${e.kind} · ${e.label}` : e.kind })))
  const sources = $derived(new Map(data.graph.nodes.filter((n) => n.source).map((n) => [n.id, n.source!])))
  const inv = $derived(data.inventory)
  const kindOf = (id: string) => id.split('/')[0]
  const shortID = (id: string) => {
    const [kind, ns, name] = id.split('/')
    return `${kind} ${ns ? ns + '/' : ''}${name}`
  }
  const nameOf = (id: string) => {
    const [, ns, name] = id.split('/')
    return `${ns ? ns + '/' : ''}${name}`
  }

  // The kinds as a ring: an arc each, in its hue, in the list's order.
  // Geometry in the SVG's own units; a gap between arcs when there are
  // several.
  const RING_R = 52
  const RING = 2 * Math.PI * RING_R
  const arcs = $derived.by(() => {
    const total = inv.kinds.reduce((n, k) => n + k.count, 0)
    const gap = inv.kinds.length > 1 ? 3 : 0
    let at = 0
    return inv.kinds.map((k) => {
      const len = total ? (RING * k.count) / total : 0
      const arc = { kind: k.kind, dash: `${Math.max(0, len - gap)} ${RING}`, offset: -at }
      at += len
      return arc
    })
  })
  const unpinned = $derived(inv.images.filter((im) => !im.pinned).length)
  // Requests drawn as bars, each a share of the largest in its column.
  const cpuShare = $derived(shares(inv.resources.rows.map((r) => r.requestsCpu)))
  const memShare = $derived(shares(inv.resources.rows.map((r) => r.requestsMemory)))
</script>

{#snippet paneHead(Icon: Component, title: string, count?: number)}
  <div class="pane-h">
    <Icon size={14} />
    <h3>{title}</h3>
    {#if count !== undefined}<Badge>{count}</Badge>{/if}
  </div>
{/snippet}

<div class="resources">
  <div class="bar">
    <SegmentedControl
      soft
      bind:value={tab}
      label="Resources"
      options={[
        { value: 'cards', label: 'Objects', icon: Boxes, count: data.cards.length },
        { value: 'graph', label: 'Graph', icon: Workflow },
        { value: 'inventory', label: 'Inventory', icon: ChartPie },
        { value: 'refs', label: 'References', icon: Link2, count: warnings, countTone: warnings ? 'warn' : 'neutral' },
      ]}
    />
    {#if tab === 'cards'}<div class="search"><SearchInput bind:value={filter} placeholder="Filter by kind or name" /></div>{/if}
  </div>

  {#if data.cards.length === 0}
    <p class="muted pad">No Kubernetes objects here.</p>
  {:else if tab === 'cards'}
    <div class="cards" bind:this={cardsEl}>
      <VirtualList count={cardRows.length} key={(i) => `${columns}:${cardRows[i][0].id}`} estimate={160}>
        {#snippet row(i)}
          <div class="card-row" style:--cols={columns}>
            {#each cardRows[i] as c (c.id)}
              {@const look = kindLook(c.kind)}
              <article class="card">
                <button type="button" class="head hued" style:--tool={look.tool} title="Open where it is written" onclick={() => onopen(c.source)}>
                  <Tile icon={look.icon} size="md" />
                  <span class="hname">
                    <span class="kind">{c.kind}</span>
                    <span class="name">{c.name}</span>
                  </span>
                  {#if c.namespace}<span class="ns">{c.namespace}</span>{/if}
                </button>
                {#if c.facts.length}
                  <dl>
                    {#each c.facts as f, i (i)}<dt>{f.label}</dt><dd>{f.value}</dd>{/each}
                  </dl>
                {/if}
                {#if c.containers?.length}
                  <ul class="ctrs">
                    {#each c.containers as ct (ct.name)}
                      <li>
                        <span class="cname">{ct.init ? 'init · ' : ''}{ct.name}</span>
                        <span class="img">{ct.image}</span>
                        {#if ct.ports?.length}<span class="ports">{ct.ports.join(', ')}</span>{/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
                {#if c.secret?.length}
                  <div class="secret">
                    <button type="button" class="reveal" onclick={() => (revealed.has(c.id) ? revealed.delete(c.id) : revealed.add(c.id))}>
                      {#if revealed.has(c.id)}<EyeOff size={12} /> Hide values{:else}<Eye size={12} /> Reveal values{/if}
                    </button>
                    <dl>
                      {#each c.secret as s (s.key)}
                        <dt>{s.key}</dt>
                        <dd class="val">
                          {#if s.error}<span class="muted">{s.error}</span>
                          {:else if s.binary}<span class="muted">binary, {s.size} bytes</span>
                          {:else if revealed.has(c.id)}{s.value}
                          {:else}<span class="mask">{'•'.repeat(Math.min(12, Math.max(4, s.size)))}</span>{/if}
                        </dd>
                      {/each}
                    </dl>
                  </div>
                {/if}
              </article>
            {/each}
          </div>
        {/snippet}
      </VirtualList>
    </div>
  {:else if tab === 'graph'}
    <div class="graph">
      <Graph
        nodes={graphNodes}
        edges={graphEdges}
        label="Relationships between objects"
        solidEdge="references"
        missingNode="referenced, not in these files"
        onselect={(id) => {
          const s = sources.get(id)
          if (s) onopen(s)
        }}
      />
    </div>
  {:else if tab === 'inventory'}
    <div class="inventory">
      <div class="first">
        <section class="kinds">
          <svg class="ring" viewBox="0 0 132 132" role="img" aria-label="{inv.objects} objects by kind">
            <circle class="track" cx="66" cy="66" r={RING_R} />
            {#each arcs as a (a.kind)}
              <circle class="arc hued" style:--tool={kindLook(a.kind).tool} cx="66" cy="66" r={RING_R} stroke-dasharray={a.dash} stroke-dashoffset={a.offset} transform="rotate(-90 66 66)" />
            {/each}
            <text class="total" x="66" y="64" text-anchor="middle">{inv.objects}</text>
            <text class="unit" x="66" y="82" text-anchor="middle">{inv.objects === 1 ? 'object' : 'objects'}</text>
          </svg>
          <div class="klist">
            <h3>Kinds</h3>
            <ul>
              {#each inv.kinds as k (k.kind)}
                <li class="hued" style:--tool={kindLook(k.kind).tool}><span class="swatch"></span><span class="kname">{k.kind}</span><b>{k.count}</b></li>
              {/each}
            </ul>
          </div>
        </section>
        <section class="pane hued" style:--tool={hueVar('peach')}>
          <div class="pane-h">
            <Container size={14} />
            <h3>Images</h3>
            <Badge>{inv.images.length}</Badge>
            {#if unpinned}<span class="end"><Badge tone="warn" icon={TriangleAlert}>{unpinned} unpinned {unpinned === 1 ? 'tag' : 'tags'}</Badge></span>{/if}
          </div>
          <table class="tbl">
            <thead><tr><th>Image</th><th>Tag</th><th>Used by</th></tr></thead>
            <tbody>
              {#each inv.images as im (im.ref)}
                <tr class:warnrow={!im.pinned}>
                  <td class="mono">{im.repo}</td>
                  <td><Badge mono tone={im.pinned ? 'neutral' : 'warn'}>{im.tag || 'latest (none)'}</Badge></td>
                  <td class="muted">{im.usedBy.join(', ')}</td>
                </tr>
              {:else}<tr><td colspan="3" class="muted">None</td></tr>{/each}
            </tbody>
          </table>
        </section>
      </div>
      <section class="pane hued" style:--tool={hueVar('violet')}>
        <div class="pane-h">
          <Cpu size={14} />
          <h3>Requests and limits</h3>
          <span class="end muted">Bars scale to the largest value</span>
        </div>
        <table class="tbl">
          <thead><tr><th>Workload</th><th>Replicas</th><th class="barcol">CPU req</th><th class="barcol">Mem req</th><th>CPU limit</th><th>Mem limit</th></tr></thead>
          <tbody>
            {#each inv.resources.rows as r, i (i)}
              {@const look = kindLook(kindOf(r.object))}
              <tr class:warnrow={r.missing}>
                <td>
                  <span class="wl hued" style:--tool={look.tool} title={shortID(r.object)}>
                    <Tile icon={look.icon} size="sm" />
                    <span>{nameOf(r.object)}</span>
                  </span>
                </td>
                <td class="mono">{r.replicas}</td>
                <td>
                  <span class="metered"><span class="mono qty">{r.requestsCpu || '—'}</span><span class="meter hued" style:--tool={hueVar('cyan')}><i style:width="{cpuShare[i] * 100}%"></i></span></span>
                </td>
                <td>
                  <span class="metered"><span class="mono qty">{r.requestsMemory || '—'}</span><span class="meter hued" style:--tool={hueVar('pink')}><i style:width="{memShare[i] * 100}%"></i></span></span>
                </td>
                <td class="mono">{r.limitsCpu || '—'}</td>
                <td class="mono">{r.limitsMemory || '—'}</td>
              </tr>
            {/each}
            <tr class="total">
              <td>Total (× replicas)</td><td class="mono">{inv.resources.total.replicas}</td>
              <td class="mono">{inv.resources.total.requestsCpu || '—'}</td><td class="mono">{inv.resources.total.requestsMemory || '—'}</td>
              <td class="mono">{inv.resources.total.limitsCpu || '—'}</td><td class="mono">{inv.resources.total.limitsMemory || '—'}</td>
            </tr>
          </tbody>
        </table>
        {#if inv.resources.total.missing}<p class="muted note">Some containers set no value for a column (shown as —); totals only count what is set.</p>{/if}
      </section>
      <section class="pane hued" style:--tool={hueVar('teal')}>
        {@render paneHead(Network, 'Ports', inv.ports.length)}
        <table class="tbl">
          <thead><tr><th>Object</th><th>Kind</th><th>Name</th><th>Port</th><th>Target</th></tr></thead>
          <tbody>
            {#each inv.ports as p, i (i)}
              <tr>
                <td>{shortID(p.object)}</td>
                <td><Badge tone={p.kind === 'service' ? 'info' : 'neutral'}>{p.kind}</Badge></td>
                <td class="mono">{p.name ?? ''}</td>
                <td class="mono">{p.port}/{p.protocol}{p.nodePort ? ' node ' + p.nodePort : ''}</td>
                <td class="mono">{p.target ?? ''}</td>
              </tr>
            {:else}<tr><td colspan="5" class="muted">None</td></tr>{/each}
          </tbody>
        </table>
      </section>
      <section class="pane hued" style:--tool={hueVar('lime')}>
        {@render paneHead(FileText, 'ConfigMaps and Secrets used', inv.config.length)}
        <table class="tbl">
          <thead><tr><th>Object</th><th>In scope</th><th>Used by</th></tr></thead>
          <tbody>
            {#each inv.config as c, i (i)}
              <tr class:warnrow={!c.found}>
                <td>{c.kind} <span class="mono">{c.name}</span></td>
                <td>{#if c.found}yes{:else}<Badge tone="warn">no</Badge>{/if}</td>
                <td class="muted">{c.usedBy.join(', ')}</td>
              </tr>
            {:else}<tr><td colspan="3" class="muted">None</td></tr>{/each}
          </tbody>
        </table>
      </section>
    </div>
  {:else}
    <ul class="refs">
      {#each findings as f, i (i)}
        <ProblemItem
          severity={f.severity}
          message={f.message}
          hint={f.hint}
          where={`${f.source.file ?? 'rendered'}:${f.source.line}`}
          onjump={() => onopen(f.source)}
        />
      {:else}
        <li class="muted pad">All references resolve within this scope.</li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .resources {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .bar {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-3);
    min-height: calc(var(--control-h) + var(--s-2));
    padding: var(--s-1) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .search {
    margin-left: auto;
    width: 240px;
  }
  /* Cards and inventory panes stand on the view's ground, inside a lens
     pane as on their own. */
  .cards,
  .inventory {
    background: var(--bg-1);
  }
  .cards {
    flex: 1;
    overflow: auto;
    /* row-gap is read by the script as the gap between cards. */
    row-gap: var(--s-3);
    padding: var(--s-3) var(--s-3) 0;
  }
  .card-row {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: var(--s-3);
    padding-bottom: var(--s-3);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: 0;
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    min-width: 0;
  }
  .head:hover .name {
    text-decoration: underline;
  }
  .hname {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .kind {
    font-size: var(--fs-xs);
    color: var(--fg-2);
    white-space: nowrap;
  }
  .name {
    font-weight: var(--fw-semibold);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ns {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px var(--s-3);
    margin: 0;
    font-size: var(--fs-sm);
  }
  dt {
    color: var(--fg-2);
    white-space: nowrap;
  }
  dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .ctrs {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .ctrs li {
    display: flex;
    flex-direction: column;
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-sm);
    background: var(--bg-1);
    border-radius: var(--r-md);
  }
  .cname {
    font-weight: var(--fw-medium);
  }
  .img,
  .ports,
  .mono,
  .val {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
  }
  .img {
    color: var(--syn-string);
    overflow-wrap: anywhere;
  }
  .ports {
    color: var(--fg-2);
  }
  .secret {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .reveal {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    align-self: flex-start;
    padding: 0;
    font-size: var(--fs-xs);
    color: var(--accent);
    background: none;
    border: none;
  }
  .mask {
    letter-spacing: 1px;
    color: var(--fg-2);
  }
  .graph {
    flex: 1;
    min-height: 0;
  }
  /* The inventory: the kinds and the images side by side, then a pane
     for each table; each pane has a line in its own hue along the top. */
  .inventory {
    flex: 1;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
  }
  .inventory > * {
    flex: none;
  }
  .first {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3);
  }
  .first > .kinds {
    flex: 0 1 340px;
  }
  .first > .pane {
    flex: 1 1 420px;
  }
  .kinds,
  .pane {
    min-width: 0;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .kinds {
    display: flex;
    align-items: center;
    gap: var(--s-4);
    padding: var(--s-3) var(--s-4);
  }
  .pane {
    overflow: hidden;
    border-top: 3px solid var(--tool-accent);
  }
  .pane-h {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + var(--s-2));
    padding: var(--s-1) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .pane-h > :global(svg) {
    flex: none;
    color: var(--tool-accent);
  }
  .end {
    margin-left: auto;
  }
  h3 {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .klist h3 {
    margin-bottom: var(--s-2);
    font-size: var(--fs-xs);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .ring {
    flex: none;
    width: calc(var(--control-h) * 4);
    height: calc(var(--control-h) * 4);
  }
  .ring circle {
    fill: none;
    stroke-width: 18;
  }
  .ring .track {
    stroke: var(--bg-3);
  }
  .ring .arc {
    stroke: var(--tool-accent);
  }
  .ring text {
    fill: var(--fg-1);
    font-size: 11px;
  }
  .ring .total {
    fill: var(--fg-0);
    font-size: 26px;
    font-weight: var(--fw-bold);
  }
  .klist {
    flex: 1;
    min-width: 0;
  }
  .klist ul {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--fs-sm);
  }
  .klist li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .swatch {
    flex: none;
    width: var(--s-3);
    height: var(--s-3);
    border-radius: var(--r-sm);
    background: var(--tool-accent);
  }
  .kname {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .tbl {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  .tbl th {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    text-align: left;
    white-space: nowrap;
    color: var(--fg-2);
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .tbl td {
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
    overflow-wrap: anywhere;
  }
  .tbl tbody tr:last-child td {
    border-bottom: none;
  }
  .warnrow td {
    background: var(--warn-soft);
  }
  .total td {
    font-weight: var(--fw-semibold);
  }
  .barcol {
    width: 22%;
  }
  .wl {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .metered {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .qty {
    flex: 0 0 auto;
    min-width: 5ch;
  }
  .meter {
    flex: 1;
    min-width: var(--s-8);
    height: calc(var(--s-1) * 1.5);
    overflow: hidden;
    background: var(--bg-4);
    border-radius: var(--r-full);
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--tool-accent);
    border-radius: var(--r-full);
  }
  .note {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-xs);
  }
  .refs {
    flex: 1;
    overflow: auto;
    margin: 0;
    padding: var(--s-2);
  }
  .muted {
    color: var(--fg-2);
  }
  .pad {
    padding: var(--s-4);
    font-size: var(--fs-sm);
  }
</style>
