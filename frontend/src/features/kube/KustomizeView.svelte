<script lang="ts">
  import { toolCommands } from '../shared/tool.svelte'
  import PanelHeader from '../../lib/components/PanelHeader.svelte'
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import { tick, untrack, type Component } from 'svelte'
  import { EditorView } from '@codemirror/view'
  import Box from '@lucide/svelte/icons/box'
  import Boxes from '@lucide/svelte/icons/boxes'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Container from '@lucide/svelte/icons/container'
  import Copy from '@lucide/svelte/icons/copy'
  import FileText from '@lucide/svelte/icons/file-text'
  import Folder from '@lucide/svelte/icons/folder'
  import Layers from '@lucide/svelte/icons/layers'
  import Package from '@lucide/svelte/icons/package'
  import Puzzle from '@lucide/svelte/icons/puzzle'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import Tag from '@lucide/svelte/icons/tag'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Button from '../../lib/components/Button.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import ThreePanes from '../../lib/components/ThreePanes.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { isAbort } from '../../lib/api/client'
  import { fromYAML } from '../../lib/api/json'
  import { analyzeK8s, type K8sAnalysis, type K8sCard, type K8sSource } from '../../lib/api/k8s'
  import { getContent } from '../../lib/api/workspace'
  import { layout } from '../../lib/stores/layout.svelte'
  import { hueVar, type Hue } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { openSessions } from '../editor/active.svelte'
  import ProblemItem from '../lint/ProblemItem.svelte'
  import { lint } from '../lint/lint.svelte'
  import WhatIf from '../shared/WhatIf.svelte'
  import { workspace as ws } from '../workspace/workspace.svelte'
  import { readLayers, type ChipKind, type KustomizeLayer } from './kustomization'
  import ResourcesView, { kindLook } from './ResourcesView.svelte'

  // A kustomization built in-process, like `kubectl kustomize`: the
  // layers it is built from, the output, its objects, and lint/schema
  // problems. What-if edits in open tabs are part of the build; files on
  // disk changing rebuild it.
  interface Props {
    dir: string
    active: boolean
  }

  let { dir, active }: Props = $props()

  let tab = $state<'rendered' | 'resources' | 'problems'>('rendered')

  // The view's actions, in the palette while its tab is shown (3.10.2).
  toolCommands(
    () => active,
    () => [
      { id: 'kustomize.view.build', title: 'Kustomize: Build again', group: 'Kustomize', run: () => build() },
      { id: 'kustomize.view.copy', title: 'Kustomize: Copy the built manifests', group: 'Kustomize', run: () => data?.manifest && copyText(data.manifest, 'Manifests') },
      ...(['rendered', 'resources', 'problems'] as const).map((t) => ({
        id: 'kustomize.view.tab.' + t,
        title: 'Kustomize: Show ' + t[0].toUpperCase() + t.slice(1),
        group: 'Kustomize',
        run: () => (tab = t),
      })),
    ],
  )
  let data = $state.raw<K8sAnalysis | null>(null)
  let layers = $state.raw<KustomizeLayer[]>([])
  let error = $state<string | null>(null)
  let building = $state(false)
  let ms = $state(0)
  let rendered = $state<CodeView>()
  let ctrl: AbortController | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const overrides = $derived.by(() => {
    const out: Record<string, string> = {}
    for (const [p, s] of openSessions) if (s.dirty) out[p] = s.buffer
    return out
  })
  const whatIf = $derived(Object.keys(overrides))
  function resetWhatIf() {
    for (const [, s] of openSessions) if (s.dirty) s.reset()
  }

  // A kustomization file as the build reads it: the what-if buffer of an
  // open tab, else the file on disk. A cut-short file list may not name
  // it, so then it is asked for.
  async function loadKustomization(path: string) {
    const s = openSessions.get(path)
    let text: string
    if (s?.dirty) text = s.buffer
    else if (ws.byPath.has(path)) text = (await getContent(path)).text
    else if (!ws.truncated) return undefined
    else {
      try {
        text = (await getContent(path)).text
      } catch {
        return undefined
      }
    }
    const parsed: unknown = JSON.parse((await fromYAML(text)).output)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  }

  async function build() {
    ctrl?.abort()
    const c = new AbortController()
    ctrl = c
    building = true
    const t0 = performance.now()
    readLayers(dir, loadKustomization)
      .then((l) => {
        if (ctrl === c) layers = l
      })
      .catch(() => {})
    try {
      data = await analyzeK8s({ kind: 'kustomize', path: dir, overrides }, c.signal)
      ms = Math.round(performance.now() - t0)
      error = null
    } catch (e) {
      if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
    } finally {
      if (ctrl === c) building = false
    }
  }

  $effect(() => {
    void JSON.stringify(overrides)
    void lint.version
    let v = 0
    for (const [, n] of ws.versions) v += n // bases can live anywhere in the folder
    void v
    void ws.files // the layers are looked up in it
    untrack(() => {
      clearTimeout(timer)
      timer = setTimeout(build, data ? 250 : 0)
    })
  })

  async function showLine(n: number) {
    tab = 'rendered'
    await tick()
    const view = rendered?.getView()
    if (!view) return
    const line = view.state.doc.line(Math.min(Math.max(n, 1), view.state.doc.lines))
    view.dispatch({ selection: { anchor: line.from, head: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) })
  }

  const open = (s: K8sSource) => showLine(s.line)
  const problems = $derived((data?.problems ?? []).filter((d) => d.severity !== 'info'))
  const errors = $derived(problems.filter((d) => d.severity === 'error').length)

  // Each layer in a hue of its own, and its patches in the same one.
  const layerHues: Hue[] = ['indigo', 'teal', 'peach', 'pink', 'lime', 'violet', 'cyan', 'orchid']
  const layerTool = (i: number) => hueVar(layerHues[i % layerHues.length])
  const chipIcon: Record<ChipKind, Component> = {
    file: FileText,
    name: Tag,
    namespace: Folder,
    image: Container,
    label: Tag,
    generator: Package,
    replicas: Boxes,
    patches: Layers,
  }
  const patches = $derived(layers.flatMap((l, i) => l.patches.map((p) => ({ ...p, layer: i, open: p.file ?? l.file }))))
  function layerCount(l: KustomizeLayer) {
    const n = l.resources ? `${l.resources} ${l.resources === 1 ? 'resource' : 'resources'}` : ''
    return [l.component ? 'component' : '', n].filter(Boolean).join(' · ')
  }

  // The built documents in output order, and the one last shown.
  const docs = $derived([...(data?.cards ?? [])].sort((a, b) => a.source.line - b.source.line))
  let shown = $state('')
  const shownDoc = $derived(docs.find((d) => d.id === shown))
  function showDoc(d: K8sCard) {
    shown = d.id
    const view = rendered?.getView()
    if (!view) return
    const line = view.state.doc.line(Math.min(d.source.line, view.state.doc.lines))
    view.dispatch({ selection: { anchor: line.from }, effects: EditorView.scrollIntoView(line.from, { y: 'start' }) })
  }
</script>

<div class="kz" class:inactive={!active}>
  <PanelHeader icon={Layers} title="Kustomize · {dir}">
    {#snippet meta()}
      <span>Built like kustomize build, no cluster</span>
    {/snippet}
    {#snippet actions()}
      <WhatIf files={whatIf} onreset={resetWhatIf} />
      <span class="status" role="status">
        {#if building && !data}Building…
        {:else if data?.error}<span class="err"><CircleX size={12} /> Build failed</span>
        {:else if data}<span class="ok"><CircleCheck size={12} /></span> {data.cards.length} objects · {ms} ms{/if}
      </span>
      <Button variant="primary" icon={RefreshCw} onclick={build}>Build again</Button>
    {/snippet}
  </PanelHeader>

  {#snippet sidePane()}
    <aside class="side" aria-label="Layers and patches">
      <section>
        <h3>Layers, applied in order</h3>
        {#if !layers.length}<p class="note">Reading the kustomization files…</p>{/if}
        <ol class="layers">
          {#each layers as l, i (l.dir)}
            <li class="layer hued" style:--tool={layerTool(i)}>
              <span class="rail">
                <Tile icon={l.component ? Puzzle : l.base ? Box : Layers} size="sm" solid />
                {#if i < layers.length - 1}<span class="stem"></span>{/if}
              </span>
              <div class="card">
                <div class="chead">
                  {#if l.file}
                    <button type="button" class="lpath link" title="Open {l.file}" onclick={() => layout.openFile(l.file!)}>{l.dir || '.'}</button>
                  {:else}
                    <span class="lpath">{l.dir || '.'}</span>
                  {/if}
                  <span class="lcount">{layerCount(l)}</span>
                </div>
                {#if l.error}
                  <p class="lnote err">{l.error}</p>
                {:else if !l.file}
                  <p class="lnote">No kustomization file in this folder.</p>
                {/if}
                {#if l.chips.length}
                  <div class="chips">
                    {#each l.chips as c, j (j)}
                      {@const Icon = chipIcon[c.kind]}
                      <span class="chip"><Icon size={12} />{c.text}</span>
                    {/each}
                  </div>
                {/if}
              </div>
            </li>
          {/each}
        </ol>
      </section>
      {#if patches.length}
        <section>
          <h3>Patches</h3>
          <ul class="patches">
            {#each patches as p, i (i)}
              <li>
                <button
                  type="button"
                  class="trow hued"
                  style:--tool={layerTool(p.layer)}
                  title={p.open ? `Open ${p.open}` : undefined}
                  disabled={!p.open}
                  onclick={() => p.open && layout.openFile(p.open)}
                >
                  <span class="swatch"></span>
                  <span class="pname">{p.text}</span>
                  {#if p.target}<span class="ptarget">{p.target}</span>{/if}
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    </aside>
  {/snippet}

  {#snippet mainPane()}
    <main class="main">
      <div class="bar">
        <SegmentedControl
          soft
          bind:value={tab}
          label="Kustomize output"
          options={[
            { value: 'rendered', label: 'Rendered', icon: FileText, count: data?.cards.length ?? 0 },
            { value: 'resources', label: 'Resources', icon: Boxes },
            { value: 'problems', label: 'Problems', icon: TriangleAlert, count: problems.length, countTone: errors ? 'err' : problems.length ? 'warn' : 'neutral' },
          ]}
        />
        {#if tab === 'rendered' && data?.manifest}
          <span class="end"><Button size="sm" tone="copy" icon={Copy} onclick={() => copyText(data!.manifest ?? '', 'Manifests')}>Copy all</Button></span>
        {/if}
      </div>
      {#if error}
        <ErrorNote message={error} retry={build} />
      {:else if data?.error}
        <EmptyState icon={CircleX} title="Can't build this kustomization" description={data.error} />
      {:else if data}
        {#if tab === 'rendered'}
          {#snippet docsPane()}
            <nav class="docs" aria-label="Built documents">
              <div class="group">Documents · {docs.length}</div>
              {#each docs as d (d.id)}
                {@const look = kindLook(d.kind)}
                <button
                  type="button"
                  class="doc hued"
                  class:on={d.id === shown}
                  aria-current={d.id === shown ? 'true' : undefined}
                  style:--tool={look.tool}
                  onclick={() => showDoc(d)}
                >
                  <Tile icon={look.icon} size="sm" />
                  <span class="kind">{d.kind}</span>
                  <span class="dname">{d.name}</span>
                </button>
              {:else}
                <p class="note pad">No documents built.</p>
              {/each}
            </nav>
          {/snippet}
          {#snippet manifestPane()}
            <div class="code">
              {#if shownDoc}
                {@const look = kindLook(shownDoc.kind)}
                <div class="strip hued" style:--tool={look.tool}>
                  <Tile icon={look.icon} size="sm" solid />
                  <b>{shownDoc.kind} · {shownDoc.name}</b>
                  {#if shownDoc.namespace}<span>namespace {shownDoc.namespace}</span>{/if}
                </div>
              {/if}
              <CodeView bind:this={rendered} value={data!.manifest ?? ''} label="Kustomize output" language="yaml" readonly />
            </div>
          {/snippet}
          <div class="code">
            <SplitPane id="kustomize-docs" initial={0.3} px={280} min={160} stackBelow={520} flush first={docsPane} second={manifestPane} />
          </div>
        {:else if tab === 'resources'}
          <div class="code"><ResourcesView {data} onopen={open} /></div>
        {:else}
          <ul class="problems">
            {#each data.problems as d, i (i)}
              <ProblemItem severity={d.severity} message={d.message} hint={d.hint} why={d.why} code={d.code} where="rendered:{d.range.start.line}" onjump={() => showLine(d.range.start.line)} />
            {:else}
              <li class="muted pad"><CircleCheck size={14} /> No problems found.</li>
            {/each}
          </ul>
        {/if}
      {:else}
        <p class="muted pad">Building…</p>
      {/if}
    </main>
  {/snippet}

  <div class="body">
    <ThreePanes id="kustomize" side={sidePane} main={mainPane} sidePx={300} />
  </div>
</div>

<style>
  .kz {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .status {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .ok {
    display: inline-flex;
    color: var(--ok);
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
    margin-bottom: var(--s-3);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.07em;
  }
  .note {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  /* Layers as a timeline: a tile per layer on a stem, and a card washed
     in the layer's hue with what it changes as chips. */
  .layers {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .layer {
    display: flex;
    gap: var(--s-3);
  }
  .rail {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .stem {
    flex: 1;
    width: 2px;
    margin: var(--s-1) 0;
    background: var(--border-strong);
  }
  .card {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    margin-bottom: var(--s-3);
    padding: var(--s-3);
    background: var(--tool-wash);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-md);
  }
  .chead {
    display: flex;
    align-items: baseline;
    gap: var(--s-2);
  }
  .lpath {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .lcount {
    flex: none;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .lnote {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .lnote.err {
    color: var(--err);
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
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-size: var(--fs-xs);
    color: var(--fg-0);
    background: var(--tool-accent-soft);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-full);
    overflow-wrap: anywhere;
  }
  .chip :global(svg) {
    flex: none;
    color: var(--tool-icon);
  }
  .patches {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .trow {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
    min-height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .trow:not(:disabled):hover {
    background: var(--bg-3);
  }
  .swatch {
    flex: none;
    width: var(--s-2);
    height: var(--s-2);
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .pname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-0);
  }
  .ptarget {
    flex: none;
    font-size: var(--fs-xs);
    color: var(--fg-2);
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
  .docs {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--s-2);
    border-right: 1px solid var(--border);
  }
  .group {
    margin: var(--s-1) 0;
    padding: 0 var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .doc {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
    min-height: var(--control-h);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-2);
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
  .kind {
    flex: none;
    font-weight: var(--fw-medium);
    color: var(--fg-0);
  }
  .dname {
    flex: 1;
    min-width: 0;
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
  .code > :global(*) {
    flex: 1;
    min-height: 0;
  }
  .code > .strip {
    flex: none;
  }
  /* The document shown, named over the output. */
  .strip {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    border-bottom: 1px solid var(--border);
  }
  .strip b {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .problems {
    flex: 1;
    overflow: auto;
    margin: 0;
    padding: var(--s-2);
  }
  .muted {
    color: var(--fg-2);
  }
  .pad {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-4);
    font-size: var(--fs-sm);
  }
</style>
