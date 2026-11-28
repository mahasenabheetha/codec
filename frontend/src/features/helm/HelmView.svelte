<script lang="ts">
  import PanelHeader from '../../lib/components/PanelHeader.svelte'
  import { toolCommands } from '../shared/tool.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import ThreePanes from '../../lib/components/ThreePanes.svelte'
  import { onDestroy, tick, untrack } from 'svelte'
  import { EditorView } from '@codemirror/view'
  import ArrowDown from '@lucide/svelte/icons/arrow-down'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ArrowUp from '@lucide/svelte/icons/arrow-up'
  import Boxes from '@lucide/svelte/icons/boxes'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Copy from '@lucide/svelte/icons/copy'
  import FileText from '@lucide/svelte/icons/file-text'
  import Lock from '@lucide/svelte/icons/lock'
  import GitCompare from '@lucide/svelte/icons/git-compare'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import Braces from '@lucide/svelte/icons/braces'
  import Save from '@lucide/svelte/icons/save'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import StickyNote from '@lucide/svelte/icons/sticky-note'
  import Trash from '@lucide/svelte/icons/trash-2'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Workflow from '@lucide/svelte/icons/workflow'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import Skeleton from '../../lib/components/Skeleton.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Popover from '../../lib/components/Popover.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { HelmDiagnostic, HelmDoc } from '../../lib/api/helm'
  import { layout } from '../../lib/stores/layout.svelte'
  import { copyText } from '../../lib/utils/clipboard'
  import { editorNav, openSessions } from '../editor/active.svelte'
  import FileIcon from '../workspace/FileIcon.svelte'
  import { workspace as ws } from '../workspace/workspace.svelte'
  import ProblemItem from '../lint/ProblemItem.svelte'
  import ResourcesView, { kindLook } from '../kube/ResourcesView.svelte'
  import ArgoPanel from '../argo/ArgoPanel.svelte'
  import WhatIf from '../shared/WhatIf.svelte'
  import { analyzeK8s, type K8sAnalysis } from '../../lib/api/k8s'
  import { comparison, queries } from '../compare/compare.svelte'
  import { lint } from '../lint/lint.svelte'
  import { charts, helmNav, HelmSession, inChart, INLINE_LAYER } from './helm.svelte'
  import { layerColors, provenanceView } from './provenance'

  // One chart rendered like `helm template`, with the values layers,
  // --set and release options on the left and the output on the right.
  // Re-renders as layers, options, what-if edits or files on disk change.
  interface Props {
    chart: string
    active: boolean
  }

  let { chart, active }: Props = $props()
  // Ids unique to this instance: several are mounted at once (tabs stay
  // mounted), and a label must point at its own field (3.10.2).
  const uid = $props.id()
  const session = new HelmSession(untrack(() => chart))
  onDestroy(() => session.dispose())

  let tab = $state<'rendered' | 'values' | 'resources' | 'argo' | 'notes' | 'problems'>('rendered')
  let argoFocus = $state<string | undefined>()

  // The rendered objects as the Kubernetes lens sees them; fetched when
  // the Resources tab is shown, and again when the output changes.
  let resources = $state.raw<K8sAnalysis | null>(null)
  let resourcesFor = ''
  $effect(() => {
    const manifest = session.result?.manifest ?? ''
    if (tab !== 'resources' || manifest === resourcesFor) return
    resourcesFor = manifest
    analyzeK8s({ kind: 'text', text: manifest })
      .then((r) => {
        if (resourcesFor === manifest) resources = r
      })
      .catch(() => {})
  })
  let rendered = $state<CodeView>()
  let newProfile = $state('')

  if (!charts.loaded) charts.load()

  // Requests from elsewhere: start from a preset (an Argo CD app), or
  // show the Argo tab on a workflow.
  let started = false
  $effect(() => {
    const p = helmNav.preset
    if (!p || p.chart !== chart) return
    helmNav.preset = null
    started = true
    untrack(() => session.applyPreset(p.preset))
  })
  $effect(() => {
    const t = helmNav.tab
    if (!t || t.chart !== chart) return
    helmNav.tab = null
    tab = t.tab
    argoFocus = t.focus
  })

  // Start from the chart's active profile once its info is known.
  $effect(() => {
    if (started || !session.info) return
    started = true
    untrack(() => session.apply(session.info!.active ?? ''))
  })

  // Re-render on anything that changes the output.
  $effect(() => {
    if (!session.info && !charts.loaded) return
    void JSON.stringify(session.layers)
    void session.sets.join('\n')
    void [session.release, session.namespace, session.kubeVersion]
    void JSON.stringify(session.overrides)
    void lint.version // lint settings apply to the rendered output
    // Files of the chart (or its values files) changing on disk.
    let v = 0
    for (const [p, n] of ws.versions) if (inChart(chart, p) || session.layers.some((l) => l.path === p)) v += n
    void v
    untrack(() => session.scheduleRender(session.result ? 200 : 0))
  })

  const result = $derived(session.result)

  // The view's actions, in the palette while its tab is shown (3.10.2).
  toolCommands(
    () => active,
    () => [
      { id: 'helm.view.render', title: 'Helm: Render again', group: 'Helm', run: () => session.render() },
      { id: 'helm.view.copy', title: 'Helm: Copy the rendered manifests', group: 'Helm', run: () => result && copyText(result.manifest, 'Manifests') },
      { id: 'helm.view.compare', title: 'Helm: Compare two profiles of this chart', group: 'Helm', run: () => compareProfiles() },
      { id: 'helm.view.query', title: 'Helm: Query the rendered output (jq)', group: 'Helm', run: () => queries.open({ chart }) },
      ...(['rendered', 'values', 'resources', 'notes', 'problems'] as const).map((t) => ({
        id: 'helm.view.tab.' + t,
        title: 'Helm: Show ' + t[0].toUpperCase() + t.slice(1),
        group: 'Helm',
        run: () => (tab = t),
      })),
    ],
  )
  const errors = $derived(result?.diagnostics.filter((d) => d.severity === 'error') ?? [])
  const problems = $derived(result?.diagnostics.filter((d) => d.severity !== 'info') ?? [])
  const infos = $derived(result?.diagnostics.filter((d) => d.severity === 'info') ?? [])
  const whatIf = $derived(Object.keys(session.overrides).filter((p) => !p.startsWith(INLINE_LAYER)))
  const argoKinds = new Set(['Workflow', 'WorkflowTemplate', 'ClusterWorkflowTemplate', 'CronWorkflow', 'Sensor', 'Application', 'ApplicationSet'])
  const hasArgo = $derived((result?.docs ?? []).some((d) => d.kind && argoKinds.has(d.kind)))

  const candidates = $derived(
    (session.info?.candidates ?? []).filter((c) => !session.layers.some((l) => l.path === c)).map((c) => ({ value: c, label: c })),
  )
  const profileItems = $derived([
    { value: '', label: 'Unsaved' },
    ...Object.keys(session.info?.profiles ?? {}).map((p) => ({ value: p, label: p })),
  ])

  const colors = $derived(layerColors(result, session.layers.filter((l) => l.on).map((l) => l.path)))
  const valuesExt = $derived(result ? provenanceView(result, colors) : [])

  // Documents grouped by the template that produced them.
  const templateOf = (d: HelmDoc) => d.source?.slice(d.source.indexOf('/') + 1) ?? ''
  const groups = $derived.by(() => {
    const byTemplate = new Map<string, HelmDoc[]>()
    for (const d of result?.docs ?? []) {
      if (!d.source) continue
      const key = templateOf(d)
      if (!byTemplate.has(key)) byTemplate.set(key, [])
      byTemplate.get(key)!.push(d)
    }
    return [...byTemplate]
  })
  // The document last shown, named over the output; a render that moves
  // it drops the name.
  const docKey = (d: HelmDoc) => `${d.source}:${d.line}`
  let shown = $state('')
  const shownDoc = $derived(result?.docs.find((d) => docKey(d) === shown))

  function move(i: number, by: number) {
    const j = i + by
    if (j < 0 || j >= session.layers.length) return
    const next = [...session.layers]
    ;[next[i], next[j]] = [next[j], next[i]]
    session.layers = next
  }

  function showDoc(d: HelmDoc) {
    shown = docKey(d)
    const view = rendered?.getView()
    if (!view) return
    const line = view.state.doc.line(Math.min(d.line, view.state.doc.lines))
    view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start' }) })
  }

  // Defaults on the left, the current (or first saved) profile on the right.
  function compareProfiles() {
    const names = Object.keys(session.info?.profiles ?? {})
    const right = session.profile || names[0] || ''
    comparison.open({ kind: 'helm', chart, profile: '' }, { kind: 'helm', chart, profile: right })
  }

  // Back to what is on disk for the open tabs this render reads.
  function resetWhatIf() {
    for (const p of whatIf) openSessions.get(p)?.reset()
  }

  /** Show a line of the rendered output. */
  async function showManifestLine(n: number) {
    tab = 'rendered'
    await tick()
    const view = rendered?.getView()
    if (!view) return
    const line = view.state.doc.line(Math.min(Math.max(n, 1), view.state.doc.lines))
    view.dispatch({ selection: { anchor: line.from, head: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) })
  }

  // Requests from elsewhere (query results) to show a rendered line.
  $effect(() => {
    const p = helmNav.pending
    if (!p || p.chart !== chart || !session.result) return
    helmNav.pending = null
    untrack(() => showManifestLine(p.line))
  })

  // Open the file a problem points at, at its line.
  async function openProblem(d: HelmDiagnostic) {
    if (d.manifest) {
      // A finding on the rendered output: show it there.
      await showManifestLine(d.manifest)
      return
    }
    if (!d.file || d.file === '--set') return
    layout.openFile(d.file)
    if (d.line) editorNav.request(d.file, d.line, d.col ?? 1)
  }

  function openLayer(path: string) {
    if (!path.startsWith(INLINE_LAYER)) layout.openFile(path) // inline values have no file
  }

  const ms = $derived(result ? Math.round(result.durationNs / 1e6) : 0)
</script>

<div class="helm" class:inactive={!active}>
  <PanelHeader title={session.info?.name ?? chart}>
    {#snippet lead()}<FileIcon file="helm-chart" size={16} />{/snippet}
    {#snippet meta()}
      {#if result?.chart.version}<Badge tone="accent">Chart {result.chart.version}</Badge>{/if}
      {#if result?.chart.appVersion}<Badge>app {result.chart.appVersion}</Badge>{/if}
      <span class="mono">{chart} · rendered like helm template</span>
    {/snippet}
    {#snippet actions()}
      <div class="profile">
        <span>Profile</span>
        <Select items={profileItems} value={session.profile} label="Profile" onchange={(v) => session.apply(v)} />
        <Popover side="bottom" align="start">
          {#snippet trigger(props)}
            <button {...props} type="button" class="icon" aria-label="Save as profile" title="Save as profile">
              <Save size={14} />
            </button>
          {/snippet}
          <form
            class="save"
            onsubmit={(e) => {
              e.preventDefault()
              if (newProfile.trim()) session.saveAs(newProfile.trim())
            }}
          >
            <label for="{uid}-profile">Save these layers and options as</label>
            <input id="{uid}-profile" bind:value={newProfile} placeholder={session.profile || 'e.g. prod'} />
            <Button type="submit" size="sm" variant="primary" disabled={!newProfile.trim()}>Save profile</Button>
            <p>Profiles are kept in your settings, not in the repository.</p>
          </form>
        </Popover>
        {#if session.profile}
          <IconButton icon={Trash} tone="clear" label="Delete profile {session.profile}" size="sm" onclick={() => session.deleteProfile(session.profile)} />
        {/if}
      </div>
      <WhatIf files={whatIf} onreset={resetWhatIf} />
      <IconButton icon={GitCompare} box tone="swap" label="Compare two profiles of this chart" onclick={compareProfiles} />
      <IconButton icon={Braces} box tone="open" label="Query the rendered output (jq)" onclick={() => queries.open({ chart })} />
      <Button variant="primary" icon={RefreshCw} onclick={() => session.render()}>Render again</Button>
    {/snippet}
  </PanelHeader>

  {#snippet sidePane()}
    <aside class="side" aria-label="Render options">
      <section>
        <h3>Values</h3>
        <p class="note">Later layers win. Edits in open tabs apply as what-if.</p>
        <ul class="layers">
          <li class="layer" style:--tone="var(--fg-2)" title="The chart's own defaults always apply first">
            <span class="lock"><Lock size={12} /></span>
            <span class="swatch"></span>
            <span class="lname">
              <span class="name">values.yaml</span>
              <span class="sub">chart defaults</span>
            </span>
          </li>
          {#each session.layers as l, i (l.path)}
            {@const inline = l.path.startsWith(INLINE_LAYER)}
            <li class="layer" class:off={!l.on} style:--tone={colors.get(l.path) ?? 'var(--fg-2)'}>
              <input type="checkbox" bind:checked={l.on} aria-label="Use {l.path}" />
              <span class="swatch"></span>
              <span class="lname">
                {#if inline}
                  <span class="name">{l.path.slice(INLINE_LAYER.length)}</span>
                {:else}
                  <button type="button" class="name link" title="Open {l.path}" onclick={() => openLayer(l.path)}>{l.path.split('/').pop()}</button>
                {/if}
                <span class="sub">{!l.on ? 'off' : inline ? 'inline' : l.path.includes('/') ? l.path.slice(0, l.path.lastIndexOf('/')) : ''}</span>
              </span>
              <span class="row-actions">
                <IconButton icon={ArrowUp} label="Lower precedence" size="sm" disabled={i === 0} onclick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label="Higher precedence" size="sm" disabled={i === session.layers.length - 1} onclick={() => move(i, 1)} />
                <IconButton icon={X} label="Remove" size="sm" onclick={() => (session.layers = session.layers.filter((x) => x !== l))} />
              </span>
            </li>
          {/each}
        </ul>
        {#if candidates.length}
          <Select
            items={candidates}
            value=""
            label="Add values file…"
            onchange={(v) => v && (session.layers = [...session.layers, { path: v, on: true }])}
          />
        {:else if !session.layers.length}
          <p class="note">No other values files found in this folder.</p>
        {/if}
      </section>

      <section>
        <h3><label for="{uid}-set">--set</label></h3>
        <textarea id="{uid}-set" class="set" bind:value={session.setText} rows="4" spellcheck="false" placeholder={'image.tag=1.27\nreplicaCount=3'}></textarea>
      </section>

      <section class="opts">
        <h3>Release</h3>
        <label><span>Name</span><input bind:value={session.release} placeholder="release-name" spellcheck="false" /></label>
        <label><span>Namespace</span><input bind:value={session.namespace} placeholder="default" spellcheck="false" /></label>
        <label><span>Kubernetes</span><input bind:value={session.kubeVersion} placeholder="Helm default" spellcheck="false" /></label>
      </section>
    </aside>
  {/snippet}
  {#snippet mainPane()}
    <main class="main">
      <div class="bar">
        <SegmentedControl
          soft
          bind:value={tab}
          label="Helm output"
          options={[
            { value: 'rendered', label: 'Rendered', icon: FileText, count: result?.docs.length ?? 0 },
            { value: 'values', label: 'Values', icon: SlidersHorizontal },
            { value: 'resources', label: 'Resources', icon: Boxes },
            ...(hasArgo || tab === 'argo' ? [{ value: 'argo' as const, label: 'Argo', icon: Workflow }] : []),
            { value: 'notes', label: 'Notes', icon: StickyNote },
            { value: 'problems', label: 'Problems', icon: TriangleAlert, count: problems.length, countTone: errors.length ? 'err' : problems.length ? 'warn' : 'neutral' },
          ]}
        />
        <span class="end status" role="status">
          {#if session.rendering && !result}
            Rendering…
          {:else if errors.length}
            <span class="err"><CircleX size={12} /> Render failed</span>
          {:else if result}
            {ms} ms
          {/if}
        </span>
        {#if tab === 'rendered' && result?.manifest}
          <Button size="sm" tone="copy" icon={Copy} onclick={() => copyText(result!.manifest, 'Manifests')}>Copy all</Button>
        {:else if tab === 'values' && result}
          <Button size="sm" tone="copy" icon={Copy} onclick={() => copyText(result!.valuesYAML, 'Values')}>Copy values</Button>
        {/if}
      </div>

      {#if session.error && !result}
        <EmptyState icon={CircleX} title="Can't render this chart" description={session.error} />
      {:else if !result}
        <div class="loading" aria-busy="true" aria-label="Rendering the chart"><Skeleton lines={12} /></div>
      {:else if tab === 'rendered'}
        {#if errors.length}
          <div class="banner err" role="alert">
            <CircleX size={14} />
            <button type="button" class="link" onclick={() => openProblem(errors[0])}>
              {errors[0].file ? `${errors[0].file}${errors[0].line ? ':' + errors[0].line : ''}: ` : ''}{errors[0].message}
            </button>
          </div>
        {/if}
        {#snippet docsPane()}
          <nav class="docs" aria-label="Rendered documents">
            {#each groups as [template, docs] (template)}
              <div class="group" title={template}>{template}</div>
              {#each docs as d (d.line)}
                {@const look = kindLook(d.kind ?? '')}
                <button
                  type="button"
                  class="doc hued"
                  class:on={docKey(d) === shown}
                  aria-current={docKey(d) === shown ? 'true' : undefined}
                  style:--tool={look.tool}
                  onclick={() => showDoc(d)}
                >
                  <Tile icon={look.icon} size="sm" />
                  <span class="dtext">
                    <span class="kind">{d.kind ?? '?'}</span>
                    <span class="dname">{d.name ?? ''}</span>
                  </span>
                  {#if d.hook}<Badge>hook</Badge>{/if}
                </button>
              {/each}
            {:else}
              <p class="note">No documents rendered.</p>
            {/each}
          </nav>
        {/snippet}
        {#snippet manifestPane()}
          <div class="code">
            {#if shownDoc}
              <div class="strip">
                <span class="mono muted">{templateOf(shownDoc)}</span>
                <ArrowRight size={12} />
                <b>{shownDoc.kind ?? ''} {shownDoc.name ?? ''}</b>
              </div>
            {/if}
            <CodeView bind:this={rendered} value={result!.manifest} label="Rendered manifests" language="yaml" readonly />
          </div>
        {/snippet}
        <div class="split">
          <SplitPane id="helm-docs" initial={0.3} px={280} min={160} stackBelow={520} flush first={docsPane} second={manifestPane} />
        </div>
      {:else if tab === 'values'}
        <div class="legend">
          {#each [...colors] as [layer, color] (layer)}
            <span><span class="swatch" style:--tone={color}></span>{layer}</span>
          {/each}
          <span class="muted">Hover a line to see where it came from.</span>
        </div>
        <div class="code">
          <CodeView value={result.valuesYAML} label="Merged values" language="yaml" readonly extensions={valuesExt} />
        </div>
      {:else if tab === 'notes'}
        <pre class="notes">{result.notes || 'This chart has no NOTES.txt.'}</pre>
      {:else if tab === 'argo'}
        <div class="code">
          <ArgoPanel source={{ kind: 'text', text: result.manifest }} focus={argoFocus} onopen={(s) => showManifestLine(s.line)} />
        </div>
      {:else if tab === 'resources'}
        <div class="code">
          {#if resources}
            <ResourcesView data={resources} onopen={(s) => showManifestLine(s.line)} />
          {:else}
            <div class="loading">Reading the rendered objects…</div>
          {/if}
        </div>
      {:else}
        <ul class="problems">
          {#each [...problems, ...infos] as d, i (i)}
            <ProblemItem
              severity={d.severity}
              message={d.message}
              hint={d.hint}
              why={d.why}
              code={d.source ? d.code : undefined}
              where={d.manifest
                ? `${d.file?.split('/').pop() ?? 'output'} · rendered:${d.manifest}`
                : d.file
                  ? `${d.file}${d.line ? ':' + d.line : ''}`
                  : undefined}
              onjump={() => openProblem(d)}
            />
          {:else}
            <li class="note ok"><CircleCheck size={14} /> No problems found.</li>
          {/each}
        </ul>
      {/if}
    </main>
  {/snippet}
  <div class="body">
    <ThreePanes id="helm" side={sidePane} main={mainPane} sidePx={300} />
  </div>
</div>

<style>
  .helm {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .mono {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
  }
  .profile {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }
  .profile > span {
    margin-right: var(--s-1);
  }
  .icon {
    display: grid;
    place-items: center;
    width: var(--control-h-sm);
    height: var(--control-h-sm);
    padding: 0;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .icon:hover {
    color: var(--fg-0);
    background: var(--bg-3);
  }
  .save {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    width: 240px;
    font-size: var(--fs-sm);
  }
  .save p {
    color: var(--fg-2);
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    white-space: nowrap;
    color: var(--fg-2);
  }
  .err {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    color: var(--err);
  }
  .body {
    flex: 1;
    min-height: 0;
  }
  .side {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--s-3);
  }
  section + section {
    margin-top: var(--s-5);
  }
  h3 {
    margin-bottom: var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.07em;
  }
  .note {
    margin-bottom: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  /* A values layer: a row washed in the colour its values have in the
     Values tab, so a row and its lines read as one. */
  .layers {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    margin: 0 0 var(--s-2);
    padding: 0;
    list-style: none;
  }
  .layer {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--control-h);
    padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    background: color-mix(in srgb, var(--tone) var(--soft), transparent);
    border-radius: var(--r-md);
  }
  .lock {
    display: grid;
    place-items: center;
    width: var(--s-4);
    color: var(--fg-2);
  }
  .swatch {
    flex: none;
    display: inline-block;
    width: var(--s-2);
    height: var(--s-2);
    border-radius: 2px;
    background: var(--tone);
  }
  .lname {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-family: var(--font-mono);
    color: var(--fg-0);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .layer.off .name {
    color: var(--fg-2);
    text-decoration: line-through;
  }
  .muted {
    color: var(--fg-2);
  }
  .row-actions {
    display: flex;
    opacity: 0;
  }
  .layer:hover .row-actions,
  .layer:focus-within .row-actions {
    opacity: 1;
  }
  .link {
    padding: 0;
    text-align: left;
    background: none;
    border: none;
    cursor: pointer;
  }
  .link:hover {
    text-decoration: underline;
  }
  .set {
    width: 100%;
    padding: var(--s-2) var(--s-3);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    line-height: var(--lh-code);
    resize: vertical;
  }
  .opts label {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    margin-bottom: var(--s-3);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .opts input {
    width: 100%;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .main {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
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
  .end {
    margin-left: auto;
  }
  .banner {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    font-size: var(--fs-sm);
  }
  .banner.err {
    color: var(--err);
    background: var(--err-soft);
  }
  .banner .link {
    color: inherit;
  }
  .split {
    flex: 1;
    min-height: 0;
  }
  .docs {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--s-2);
    border-right: 1px solid var(--border);
  }
  .group {
    margin: var(--s-3) 0 var(--s-1);
    padding: 0 var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .group:first-child {
    margin-top: var(--s-1);
  }
  .doc {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
    min-height: var(--control-h);
    padding: 2px var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .doc:hover {
    background: var(--bg-3);
  }
  .doc.on {
    background: var(--tool-accent-soft);
  }
  .dtext {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .kind {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .dname {
    color: var(--fg-0);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .code {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  /* The document shown, named over the output. */
  .strip {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-2);
    border-bottom: 1px solid var(--border);
  }
  .strip b {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-4);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .legend > span {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .notes {
    flex: 1;
    margin: 0;
    padding: var(--s-4);
    overflow: auto;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    white-space: pre-wrap;
  }
  .loading {
    padding: var(--s-4);
  }
  .problems {
    flex: 1;
    margin: 0;
    padding: var(--s-2);
    overflow: auto;
    list-style: none;
  }
  .note.ok {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-3);
  }
  .note.ok :global(svg) {
    color: var(--ok);
  }
</style>
