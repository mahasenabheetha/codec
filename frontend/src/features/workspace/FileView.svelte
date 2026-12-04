<script lang="ts">
  import Skeleton from '../../lib/components/Skeleton.svelte'
  import type { ComponentProps } from 'svelte'
  import Menu from '../../lib/components/Menu.svelte'
  import type { MenuEntry } from '../../lib/components/ContextMenu.svelte'
  import { onDestroy, untrack } from 'svelte'
  import { EditorView } from '@codemirror/view'
  import BookOpen from '@lucide/svelte/icons/book-open'
  import Box from '@lucide/svelte/icons/box'
  import Braces from '@lucide/svelte/icons/braces'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import ChevronUp from '@lucide/svelte/icons/chevron-up'
  import Code from '@lucide/svelte/icons/code'
  import Copy from '@lucide/svelte/icons/copy'
  import Download from '@lucide/svelte/icons/download'
  import Eraser from '@lucide/svelte/icons/eraser'
  import ExternalLink from '@lucide/svelte/icons/external-link'
  import FileDiff from '@lucide/svelte/icons/file-diff'
  import FileWarning from '@lucide/svelte/icons/file-warning'
  import GitCompare from '@lucide/svelte/icons/git-compare'
  import Link from '@lucide/svelte/icons/link'
  import LocateFixed from '@lucide/svelte/icons/locate-fixed'
  import PanelBottom from '@lucide/svelte/icons/panel-bottom'
  import PanelRight from '@lucide/svelte/icons/panel-right'
  import Play from '@lucide/svelte/icons/play'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw'
  import ShieldCheck from '@lucide/svelte/icons/shield-check'
  import ShieldOff from '@lucide/svelte/icons/shield-off'
  import Trash from '@lucide/svelte/icons/trash-2'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import { hueVar, viewHue } from '../../lib/tools'
  import { completeAt, definitionAt, diffFile, hoverAt, type Diagnostic, type Pos } from '../../lib/api/yaml'
  import { commands } from '../../lib/stores/commands.svelte'
  import { layout } from '../../lib/stores/layout.svelte'
  import { narrow } from '../../lib/stores/narrow.svelte'
  import { ansibleRoute, argoRoute, ciRoute, cloneRoute, composeRoute, k8sRoute, kustomizeRoute } from '../../lib/stores/router.svelte'
  import { neat } from '../../lib/api/k8s'
  import { toast } from '../../lib/stores/toast.svelte'
  import { copyText } from '../../lib/utils/clipboard'
  import { activeEditor, editorLink, editorNames, editorNav, lensOpen, markdownView, openIn, openSessions, type ExternalEditor } from '../editor/active.svelte'
  import { charts, helmNav } from '../helm/helm.svelte'
  import { comparison, queries } from '../compare/compare.svelte'
  import { applyAnalysis, offsetOf, yamlIntel } from '../editor/intel'
  import MarkdownPreview from '../markdown/MarkdownPreview.svelte'
  import MermaidPreview from '../markdown/MermaidPreview.svelte'
  import Outline from '../editor/Outline.svelte'
  import Problems from '../editor/Problems.svelte'
  import { FileSession, type SymbolRef } from '../editor/session.svelte'
  import { finder } from '../search/search.svelte'
  import FileIcon from './FileIcon.svelte'
  import { editorLang, isSpecific, lookOf } from './filetypes'
  import { workspace as ws } from './workspace.svelte'
  import GitBranchChip from './GitBranch.svelte'

  // One workspace file in an editor. Edits are what-if only: never
  // saved, shown as a diff against disk, reset at will.
  interface Props {
    path: string
    active: boolean
  }

  let { path, active }: Props = $props()

  const session = new FileSession(untrack(() => path))
  let cv = $state<CodeView>()
  let updated = $state(false) // brief "updated from disk" hint
  let updatedTimer: ReturnType<typeof setTimeout> | undefined


  let lensTab = $state<'outline' | 'problems'>('outline')
  const found = $derived(session.analysis?.diagnostics ?? [])
  // Opened from Find in Files: step through its matches from here.
  const searchHere = $derived(finder.at >= 0 && finder.result?.matches[finder.at]?.path === path)

  const version = $derived(ws.versions.get(path) ?? 0)
  const deleted = $derived(ws.deleted.has(path))
  const segments = $derived(path.split('/'))
  const kind = $derived(session.analysis?.type ?? session.disk?.type ?? session.disk?.lang ?? '')
  // The schema the document at the cursor was checked against.
  const schema = $derived(session.analysis?.docs.find((d) => d.index === session.currentDoc)?.schema)
  // An Argo workflow or application in a raw Helm template: shown on the render.
  const argoKinds = ['Workflow', 'WorkflowTemplate', 'ClusterWorkflowTemplate', 'CronWorkflow', 'Sensor', 'Application', 'ApplicationSet']
  const argoDoc = $derived(session.analysis?.docs.find((d) => argoKinds.includes(d.name?.split('/')[0] ?? ''))?.name)
  // Markdown shows as source or rendered; the editor stays underneath,
  // so switching keeps the cursor, the scroll and any what-if edits.
  // A Mermaid file the same way (3.10.3), opening on the diagram: it is
  // what a diagram file is for.
  const markdown = $derived(session.disk?.lang === 'markdown')
  const mermaid = $derived(session.disk?.lang === 'mermaid')
  let mdView = $state<'source' | 'preview'>(untrack(() => (path.match(/\.(mmd|mermaid)$/i) ? 'preview' : markdownView.value)))
  const previewing = $derived((markdown || mermaid) && mdView === 'preview')
  let diagram = $state<MermaidPreview>()
  let diagramKind = $state('')
  const kindName = $derived(mermaid ? 'Mermaid' : 'Markdown')
  const lines = $derived(session.buffer ? session.buffer.split('\n').length - (session.buffer.endsWith('\n') ? 1 : 0) : 0)

  // Load on open, and again whenever the watcher reports a change.
  $effect(() => {
    void version
    if (untrack(() => deleted)) return
    untrack(async () => {
      const r = await session.load()
      if (r === 'updated') flashUpdated()
    })
  })

  // Re-analyze whenever the buffer changes (debounced in the session).
  $effect(() => {
    void session.buffer
    untrack(() => session.scheduleAnalyze(session.analysis ? 150 : 0))
  })

  // Show an analysis only if it describes what is in the editor now;
  // while typing, the marks already there move with the text until the
  // next analysis lands.
  $effect(() => {
    const a = session.analysis
    const view = cv?.getView()
    if (view && view.state.doc.toString() === session.analyzedText) applyAnalysis(view, a)
  })

  $effect(() => {
    if (session.dirty) ws.dirty.add(path)
    else ws.dirty.delete(path)
  })

  $effect(() => {
    if (!active) return
    activeEditor.session = session
    // Untracked: noting the file reads the recent list and writes a new
    // one, which would run this again, and again, until Svelte stopped it.
    untrack(() => ws.noteOpened(path))
    untrack(() => ws.reveal(path))
    return () => {
      if (activeEditor.session === session) activeEditor.session = null
    }
  })

  openSessions.set(untrack(() => path), session)

  // Take a "show this position" request (e.g. from a Helm problem)
  // once this tab is showing and its text is loaded.
  $effect(() => {
    const req = editorNav.pending
    if (!req || req.path !== path || !active || !session.disk) return
    queueMicrotask(() => {
      jump({ line: req.line, col: req.col, offset: 0 }, req.endCol ? { line: req.line, col: req.endCol, offset: 0 } : undefined)
      editorNav.pending = null
    })
  })

  const chart = $derived(charts.of(path))

  onDestroy(() => {
    openSessions.delete(path)
    session.dispose()
    ws.dirty.delete(path)
  })

  // The editor copies edits into session.buffer after a short pause, so
  // anything that must see the very latest text reads it from the view.
  function liveText(): string {
    return cv?.getView()?.state.doc.toString() ?? session.buffer
  }
  const at = (line: number, col: number) => {
    const text = liveText()
    return { path, content: text === session.diskText ? undefined : text, line, col, type: session.analysis?.type }
  }
  const intel = yamlIntel({
    hover: (line, col) => hoverAt(at(line, col)),
    definition: (line, col) => definitionAt(at(line, col)),
    complete: (line, col) => completeAt(at(line, col)),
    cursor: (line, col) => (session.cursor = { line, col }),
  })

  const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '.')

  async function copyNeat() {
    const text = liveText()
    try {
      const r = await neat(path, text === session.diskText ? undefined : text)
      if (r.error) toast(r.error, 'err')
      else copyText(r.text ?? '', 'Neat YAML')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
    }
  }

  // What-if edits compare with the disk; otherwise pick the other file.
  function compareThis() {
    if (session.dirty) {
      comparison.open({ kind: 'file', path }, { kind: 'file', path }, { left: false, right: true })
      return
    }
    ws.pickFile(`Compare ${segments[segments.length - 1]} with…`, (other) =>
      comparison.open({ kind: 'file', path }, { kind: 'file', path: other }),
    )
  }

  function flashUpdated() {
    updated = true
    clearTimeout(updatedTimer)
    updatedTimer = setTimeout(() => (updated = false), 2500)
  }

  /** Move the cursor to a position (selecting up to `to`) and centre it. */
  function jump(from: Pos, to?: Pos) {
    const view = cv?.getView()
    if (!view) return
    mdView = 'source'
    const a = offsetOf(view.state.doc, from)
    const b = to ? Math.max(a, offsetOf(view.state.doc, to)) : a
    view.dispatch({ selection: { anchor: a, head: b }, effects: EditorView.scrollIntoView(a, { y: 'center' }) })
    view.focus()
  }

  const jumpToSymbol = (ref: SymbolRef) => jump(ref.sym.range.start)
  const jumpToProblem = (d: Diagnostic) => jump(d.range.start, d.range.end)

  const docItems = $derived(
    (session.analysis?.docs ?? []).map((d) => ({ value: String(d.index), label: `${d.index + 1} · ${d.name || 'Document'}` })),
  )

  async function copyDiff() {
    try {
      const { diff } = await diffFile(path, liveText())
      copyText(diff, 'Diff')
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'err')
    }
  }

  function copyPath(absolute: boolean) {
    if (!ws.info?.root) return
    const sep = ws.info.sep
    copyText(absolute ? ws.info.root + sep + path.split('/').join(sep) : path, absolute ? 'Full path' : 'Path')
  }

  // The file's view, by its type: the toolbar's one main action.
  type LensAction = { label: string; title: string; icon: ComponentProps<typeof FileIcon>['file']; run: () => void }
  const lens = $derived.by<LensAction[]>(() => {
    const out: LensAction[] = []
    const yaml = (type: string) => ({ type, lang: 'yaml' })
    const c = chart
    if (c) out.push({ label: 'Render', title: `Render ${c.name} with the Helm view`, icon: 'helm-chart', run: () => layout.openHelm(c.path) })
    else if (kind === 'kustomize') out.push({ label: 'Build', title: 'Build this kustomization', icon: yaml('kustomize'), run: () => layout.open(kustomizeRoute(dirOf(path))) })
    if (kind === 'github-actions' || kind === 'gitlab-ci' || kind === 'azure-pipelines')
      out.push({ label: 'Pipeline', title: 'Jobs in execution order, with includes, extends and templates applied', icon: yaml(kind), run: () => layout.open(ciRoute(path)) })
    if (kind === 'compose')
      out.push({ label: 'Compose', title: 'Services, start order, ports and volumes, with the override merged and ${VAR} filled in', icon: yaml(kind), run: () => layout.open(composeRoute(path)) })
    if (kind === 'ansible-playbook' || kind === 'ansible-inventory')
      out.push({
        label: 'Ansible',
        title: kind === 'ansible-inventory' ? 'Groups and hosts as a tree' : 'Tasks in execution order, with roles and includes opened',
        icon: yaml(kind),
        run: () => layout.open(ansibleRoute(path)),
      })
    const doc = argoDoc
    if (kind === 'argo-workflows' || kind === 'argocd')
      out.push({ label: 'Argo', title: 'Resolve parameters and templates; see the steps as a graph', icon: yaml(kind), run: () => layout.open(argoRoute(path)) })
    else if (c && doc) out.push({ label: 'Argo', title: `Render ${c.name} and open ${doc} in its Argo tab`, icon: yaml('argo-workflows'), run: () => helmNav.showArgo(c.path, doc) })
    return out
  })

  // Everything else a file can do, under "…" (3.10.2): the toolbar used
  // to show each as an icon of its own.
  const more = $derived.by<MenuEntry[]>(() => {
    const out: MenuEntry[] = []
    if (session.isYAML) {
      out.push({ label: session.dirty ? 'Compare what-if edits with disk' : 'Compare with another file…', icon: GitCompare, run: compareThis })
      out.push({ label: 'Query this file (jq)', icon: Braces, run: () => queries.open({ path }) })
      out.push({ label: 'Clone with a new name…', icon: Copy, run: () => layout.open(cloneRoute(path)) })
    }
    if (kind === 'kubernetes') {
      out.push({ label: 'Kubernetes resources in this folder', icon: Box, run: () => layout.open(k8sRoute(dirOf(path))) })
      out.push({ label: 'Copy without cluster noise (neat)', icon: Eraser, run: () => void copyNeat() })
    }
    if (session.dirty) out.push({ label: 'Copy content (with what-if edits)', icon: Copy, run: () => copyText(liveText(), 'Content') })
    if (out.length) out.push('separator')
    out.push({
      label: 'Reveal in explorer',
      icon: LocateFixed,
      run: () => {
        layout.explorerOpen = true
        ws.reveal(path)
      },
    })
    out.push({ label: 'Copy path', icon: Link, run: () => copyPath(false) })
    out.push({ label: 'Copy full path', icon: Copy, run: () => copyPath(true) })
    return out
  })
  const editorItems = $derived<MenuEntry[]>(
    (Object.entries(editorNames) as [ExternalEditor, string][]).map(([id, name]) => ({
      label: `Open in ${name}${openIn.value === id ? ' (the default)' : ''}`,
      icon: ExternalLink,
      run: () => openExternal(id),
    })),
  )

  function openExternal(editor: ExternalEditor) {
    if (!ws.info?.root) return
    openIn.value = editor
    // An <a> click hands the custom scheme to the OS without leaving the page.
    const a = document.createElement('a')
    a.href = editorLink(editor, ws.info.root, path, session.cursor.line, session.cursor.col)
    a.click()
  }

  // The toolbar's actions, in the palette while this tab is showing.
  $effect(() => {
    if (!active) return
    const name = segments[segments.length - 1]
    const yaml = session.isYAML
    return commands.register([
      { id: 'file.open-in', title: `Open ${name} in ${editorNames[openIn.value]}`, group: 'File', icon: ExternalLink, keywords: ['vscode', 'cursor', 'editor', 'edit'], run: () => openExternal(openIn.value) },
      { id: 'file.copy-path', title: 'Copy path', group: 'File', icon: Link, run: () => copyPath(false) },
      { id: 'file.copy-full-path', title: 'Copy full path', group: 'File', icon: Copy, run: () => copyPath(true) },
      { id: 'file.reveal', title: 'Reveal in explorer', group: 'File', icon: LocateFixed, run: () => ((layout.explorerOpen = true), ws.reveal(path)) },
      ...(markdown || mermaid
        ? [
            mdView === 'source'
              ? { id: 'file.md-preview', title: `Show ${kindName} preview`, group: 'File', icon: BookOpen, keywords: ['render', 'readme', 'diagram'], run: () => (mdView = 'preview') }
              : { id: 'file.md-source', title: `Show ${kindName} source`, group: 'File', icon: Code, keywords: ['edit', 'raw'], run: () => (mdView = 'source') },
          ]
        : []),
      { id: 'file.panel', title: 'Toggle outline and problems', group: 'File', icon: PanelRight, keywords: ['lens', 'side panel'], run: () => (lensOpen.value = !lensOpen.value) },
      ...(session.dirty
        ? [
            { id: 'file.reset', title: 'Reset what-if edits', group: 'File', icon: RotateCcw, keywords: ['revert', 'discard', 'disk'], run: () => session.reset() },
            { id: 'file.diff', title: 'Copy diff (for git apply)', group: 'File', icon: FileDiff, keywords: ['patch'], run: copyDiff },
          ]
        : []),
      ...(yaml
        ? [
            { id: 'file.compare', title: session.dirty ? 'Compare what-if edits with disk' : `Compare ${name} with…`, group: 'File', icon: GitCompare, keywords: ['diff'], run: compareThis },
            { id: 'file.query', title: `Query ${name} (jq)`, group: 'File', icon: Braces, run: () => queries.open({ path }) },
            { id: 'file.clone', title: `Clone ${name} with a new name`, group: 'File', icon: Copy, keywords: ['copy', 'rename', 'duplicate'], run: () => layout.open(cloneRoute(path)) },
          ]
        : []),
    ])
  })
</script>

<div class="fileview hued" style:--tool={hueVar(viewHue.explorer)}>
  <header class="dotted">
    {#if session.disk}<span class="mark"><FileIcon file={{ type: kind, lang: session.disk.lang, path: session.disk.path }} size={16} /></span>{/if}
    <div class="heading">
      <nav class="crumbs" aria-label="File path">
        {#each segments as seg, i (i)}
          {#if i > 0}<ChevronRight size={12} />{/if}
          <span class={i === segments.length - 1 ? 'file' : 'dir'}>{seg}</span>
        {/each}
      </nav>
      {#if ws.git.branch || ws.git.commit || isSpecific(kind) || schema || session.dirty || updated}
        <div class="badges">
          <GitBranchChip max="220px" />
          {#if isSpecific(kind)}<Badge tone="accent">{lookOf(kind).title}{mermaid && previewing && diagramKind ? ` · ${diagramKind}` : ''}</Badge>{/if}
          {#if schema}
            <span class="schema" title={schema.state === 'ok' ? `Checked against ${schema.url}` : schema.message}>
              {#if schema.state === 'ok'}
                <Badge tone="ok" icon={ShieldCheck}>{schema.title}</Badge>
              {:else if schema.state === 'pending'}
                <Badge>Loading schema…</Badge>
              {:else}
                <Badge tone="warn" icon={ShieldOff}>{schema.title}</Badge>
              {/if}
            </span>
          {/if}
          {#if session.dirty}<span title="Edits here are never saved to disk"><Badge tone="warn" solid>What-if</Badge></span>{/if}
          {#if updated}<span class="updated" role="status"><RefreshCw size={12} /> Updated from disk</span>{/if}
        </div>
      {/if}
    </div>
    <div class="spacer"></div>
    {#if searchHere}
      <span class="match" role="status">Match {finder.at + 1} of {finder.result?.matches.length}</span>
      <IconButton icon={ChevronUp} label="Previous match" size="sm" box onclick={() => finder.go(finder.at - 1)} />
      <IconButton icon={ChevronDown} label="Next match" size="sm" box onclick={() => finder.go(finder.at + 1)} />
    {/if}
    {#if markdown || mermaid}
      <SegmentedControl
        label="{kindName} view"
        bind:value={mdView}
        options={[
          { value: 'source', label: 'Source', icon: Code, title: `The ${kindName} text, editable` },
          { value: 'preview', label: 'Preview', icon: BookOpen, title: mermaid ? 'The diagram; shows what-if edits too' : 'Rendered; shows what-if edits too' },
        ]}
      />
    {/if}
    {#if previewing && mermaid}
      <Button size="sm" icon={Copy} tone="copy" onclick={() => diagram?.copySVG()}>Copy SVG</Button>
      <Button size="sm" icon={Download} tone="save" title="Save the diagram as a PNG (a download)" onclick={() => diagram?.savePNG()}>PNG</Button>
    {/if}
    {#if docItems.length > 1}
      <div class="docs">
        <Select
          items={docItems}
          value={String(session.currentDoc)}
          label="Document"
          onchange={(v) => {
            const d = session.analysis?.docs.find((x) => String(x.index) === v)
            if (d) jump(d.range.start)
          }}
        />
      </div>
    {/if}
    {#if session.dirty}
      <Button size="sm" variant="ghost" icon={RotateCcw} tone="clear" onclick={() => session.reset()}>Reset to disk</Button>
      <Button size="sm" icon={FileDiff} tone="copy" title="Copy diff (for git apply)" onclick={copyDiff}>Copy diff</Button>
    {/if}
    <!-- One main action for the file's type: its view. A second one
         (a chart's Argo document) stays quiet beside it. -->
    {#each lens as l, i (l.label)}
      {#if i === 0}
        <Button variant="primary" icon={Play} onclick={l.run} title={l.title}>{l.label}</Button>
      {:else}
        <Button size="sm" variant="ghost" onclick={l.run} title={l.title}>
          <span class="render"><FileIcon file={l.icon} /> {l.label}</span>
        </Button>
      {/if}
    {/each}
    <div class="actions">
      <span class="open-in">
        <IconButton
          icon={ExternalLink} tone="open"
          label="Open in {editorNames[openIn.value]} at line {session.cursor.line}"
          size="sm"
          onclick={() => openExternal(openIn.value)}
        />
        <Menu label="Choose editor" icon={ChevronDown} slim items={editorItems} />
      </span>
      <IconButton icon={narrow.current ? PanelBottom : PanelRight} label="Outline and problems" size="sm" active={lensOpen.value} onclick={() => (lensOpen.value = !lensOpen.value)} />
      <Menu label="More actions for this file" items={more} />
    </div>
  </header>

  {#if session.pendingDisk}
    <div class="banner warn" role="alert">
      <RefreshCw size={14} />
      <span>The file changed on disk while you were editing.</span>
      <Button size="sm" onclick={() => session.reloadFromDisk()}>Reload from disk</Button>
      <Button size="sm" variant="ghost" onclick={() => session.keepEdits()}>Keep my edits</Button>
    </div>
  {:else if deleted}
    <div class="banner warn" role="alert"><Trash size={14} /> This file was deleted on disk. What you see is the last version codec read.</div>
  {/if}

  <div class="body">
    {#if session.error && !session.disk}
      <EmptyState icon={FileWarning} title="Can't show this file" description={session.error.message}>
        <Button size="sm" icon={RefreshCw} onclick={() => session.load()}>Try again</Button>
      </EmptyState>
    {:else if session.disk}
      {#snippet editor()}
        <div class="editor">
          <div class="source" class:hidden={previewing}>
            <CodeView
              bind:this={cv}
              bind:value={session.buffer}
              syncDelay={100}
              label={path}
              language={editorLang(session.disk!.lang, kind, session.disk!.path)}
              extensions={session.isYAML ? intel : []}
            />
          </div>
          {#if previewing && mermaid}<MermaidPreview bind:this={diagram} bind:kind={diagramKind} text={session.buffer} name={segments[segments.length - 1]} />{:else if previewing}<MarkdownPreview text={session.buffer} {path} {active} />{/if}
          <div class="foot">
            <span>{lines} {lines === 1 ? 'line' : 'lines'} · {session.disk!.crlf ? 'CRLF' : 'LF'} · UTF-8{session.disk!.bom ? ' with BOM' : ''}</span>
            {#if session.isYAML && session.crumbs.length && !previewing}<span class="at">{session.crumbs.join('.')}</span>{/if}
          </div>
        </div>
      {/snippet}
      {#if lensOpen.value}
        <SplitPane id="file-lens" initial={0.74} initialStacked={0.66} min={220} direction={narrow.current ? 'column' : 'auto'}>
          {#snippet first()}{@render editor()}{/snippet}
          {#snippet second()}
            <aside class="lens hued" aria-label="Outline and problems" style:--tool={hueVar(lensTab === 'problems' ? viewHue.problems : viewHue.explorer)}>
              <div class="lens-head">
                <SegmentedControl
                  soft
                  bind:value={lensTab}
                  label="File panels"
                  options={[
                    { value: 'outline', label: 'Outline' },
                    {
                      value: 'problems',
                      label: 'Problems',
                      count: found.length,
                      countTone: found.some((d) => d.severity === 'error') ? 'err' : found.length ? 'warn' : 'neutral',
                    },
                  ]}
                />
                <IconButton icon={X} label="Close panel" size="sm" onclick={() => (lensOpen.value = false)} />
              </div>
              <div class="lens-body">
                {#if lensTab === 'outline'}
                  <Outline {session} onjump={jumpToSymbol} />
                {:else}
                  <Problems {session} onjump={jumpToProblem} />
                {/if}
              </div>
            </aside>
          {/snippet}
        </SplitPane>
      {:else}
        {@render editor()}
      {/if}
    {:else}
      <!-- First load: the page keeps its shape (it used to be blank). -->
      <div class="loading" aria-busy="true" aria-label="Reading {path}"><Skeleton lines={14} /></div>
    {/if}
  </div>
</div>

<style>
  .loading {
    padding: var(--s-4) var(--s-6);
    max-width: 720px;
  }
  .fileview {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  /* A view header (PanelHeader's wash and dots) a little lower: the
     file's mark, its path, and what is known about it under the path. */
  header {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + var(--s-6));
    padding: var(--s-2) var(--s-3) var(--s-2) var(--s-4);
    border-bottom: 1px solid var(--border);
    background: var(--tool-wash);
    flex: 0 0 auto;
    min-width: 0;
  }
  .mark {
    flex: none;
    display: grid;
    place-items: center;
    width: calc(var(--control-h) - 4px);
    height: calc(var(--control-h) - 4px);
    margin-right: var(--s-1);
    background: var(--bg-2);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-md);
  }
  .heading {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .crumbs {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .dir {
    color: var(--fg-1);
  }
  .file {
    color: var(--fg-0);
    font-weight: var(--fw-semibold);
  }
  .badges {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
    overflow: hidden;
  }
  .updated {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--info);
    white-space: nowrap;
  }
  .schema {
    display: inline-flex;
    min-width: 0;
    overflow: hidden;
  }
  .spacer {
    flex: 1;
  }
  .match {
    font-size: var(--fs-xs);
    color: var(--fg-1);
    white-space: nowrap;
  }
  .docs :global(.codec-select-trigger) {
    max-width: 220px;
  }
  .render {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
  }
  .actions,
  .open-in {
    display: flex;
    align-items: center;
  }
  .banner {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .banner.warn {
    color: var(--warn);
    background: var(--warn-soft);
  }
  .banner span {
    margin-right: var(--s-2);
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .editor {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .source {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .source.hidden {
    display: none;
  }
  /* Under the editor: what the file is, and where the cursor is. */
  .foot {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-3);
    height: var(--statusbar-h);
    padding: 0 var(--s-4);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    background: var(--bg-2);
    border-top: 1px solid var(--border);
    white-space: nowrap;
  }
  .at {
    margin-left: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--font-mono);
  }
  .lens {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-width: 0;
    background: var(--bg-1);
    border-left: 1px solid var(--border);
  }
  /* Under the editor (narrow, or a narrow view). */
  :global(.split.stacked) .lens {
    border-left: none;
    border-top: 1px solid var(--border);
  }
  .lens-head {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: calc(var(--control-h) + var(--s-3));
    padding: 0 var(--s-1) 0 var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .lens-body {
    flex: 1;
    min-height: 0;
  }
</style>
