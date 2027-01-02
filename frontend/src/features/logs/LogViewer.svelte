<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import FilePlus from '@lucide/svelte/icons/file-plus'
  import FileUp from '@lucide/svelte/icons/file-up'
  import History from '@lucide/svelte/icons/history'
  import List from '@lucide/svelte/icons/list'
  import Button from '../../lib/components/Button.svelte'
  import Dialog from '../../lib/components/Dialog.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { toolById } from '../../lib/tools'
  import { samples } from '../shared/samples'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import { toolCommands, toolStatus } from '../shared/tool.svelte'
  import WorkTabStrip from '../shared/WorkTabStrip.svelte'
  import { workTabShortcuts } from '../shared/worktabs.svelte'
  import { count } from './format'
  import LogTab from './LogTab.svelte'
  import { readText } from '../../lib/utils/readtext'
  import { headSize, isArgoText } from './runtext'
  import { logFiles, logTabs, sourceName, type LogViewer } from './viewer.svelte'

  // Structured logs of any common format, read on the server and held
  // there in memory (decision 86). Each log opened is a tab of its own
  // (one or more files merged by time); "Add" merges into the current
  // tab instead. Nothing is stored.
  let { active }: { active: boolean } = $props()

  const tool = toolById('logs')!
  let picker = $state<HTMLInputElement>()
  let adding = false // the picker adds to the current tab
  let pasteOpen = $state(false)
  let pasteText = $state('')

  // Text handed over by another tool (smart paste). Explorer → Open in
  // Log viewer opens its tab itself.
  $effect(() => {
    void handoff.pending
    const text = handoff.take('logs', 'viewer')
    if (text !== null) openPasted(text)
  })

  const cur = $derived(logTabs.current)

  function pick(add: boolean) {
    adding = add
    picker?.click()
  }
  // The tab takes a log or a run's status: it has neither, or just the run.
  const waiting = $derived(!!cur?.runOnly)

  // A run's status among the files is known by how it begins. It joins
  // the log it came with, or the tab it is added to; else it is a run of
  // its own. Where a status is asked for, any YAML is taken as one, so a
  // wrong file says what it is.
  async function openFiles(files: FileList | File[] | null | undefined, add = false) {
    const list = [...(files ?? [])]
    if (!list.length) return
    const at = cur
    const asking = !!at?.wantsStatus
    const isRun = await Promise.all(
      list.map(async (f) => (asking && /\.ya?ml$/i.test(f.name)) || (!/\.(gz|zip)$/i.test(f.name) && isArgoText(await readText(f.slice(0, headSize))))),
    )
    const logs = list.filter((_, i) => !isRun[i])
    const runs = list.filter((_, i) => isRun[i])
    let to = add || asking ? at : undefined
    if (logs.length) to = logTabs.open(logs.map((file) => ({ kind: 'file', file })), add || !!at?.runOnly)
    for (const f of runs) {
      const text = await readText(f)
      if (to) to.replay(text, f.name)
      else logTabs.openRun(text, f.name)
      to = undefined
    }
  }
  function openPasted(text: string, add = false, name?: string) {
    if (!isArgoText(text.slice(0, headSize))) logTabs.paste(text, add, name)
    else if (add && cur) cur.replay(text)
    else logTabs.openRun(text)
  }

  // Files dropped anywhere on the tool (Shift adds them to the current
  // tab); Ctrl+V outside a text box opens what was copied in a tab.
  let dropping = $state(false)
  let shift = $state(false)
  const hasFile = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
  function ondragover(e: DragEvent) {
    if (!hasFile(e)) return
    e.preventDefault()
    e.stopPropagation() // see AnsibleTool: the desktop runtime listens at the root
    e.dataTransfer!.dropEffect = 'copy'
    dropping = true
    shift = e.shiftKey
  }
  function ondrop(e: DragEvent) {
    dropping = false
    if (!hasFile(e)) return
    e.preventDefault()
    e.stopPropagation()
    openFiles(e.dataTransfer?.files, e.shiftKey)
  }
  $effect(() => {
    if (!active) return
    const onpaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null
      if (pasteOpen || t?.closest('input, textarea, [contenteditable="true"], .cm-editor')) return
      const text = e.clipboardData?.getData('text/plain') ?? ''
      if (text.trim()) {
        e.preventDefault()
        // Where a run's status is asked for, that is what was copied.
        if (cur?.wantsStatus) cur.replay(text)
        else openPasted(text, !!cur?.runOnly)
      }
    }
    window.addEventListener('paste', onpaste)
    return () => window.removeEventListener('paste', onpaste)
  })

  const mb = (n: number) => (n < 1 << 20 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / (1 << 20)).toFixed(n < 10 << 20 ? 1 : 0)} MB`)
  function tip(v: LogViewer): string {
    const o = v.opened
    const names = v.sources.map(sourceName).join('\n')
    return o ? `${names}\n${count(o.summary.entries)} entries · ${mb(o.size)} held in memory` : names
  }

  toolStatus(() => active && !logTabs.list.length, () => ({ text: 'Ready' }))
  toolCommands(
    () => active,
    () => [{ id: 'logs.replay', title: 'Log viewer: Replay an Argo run…', group: 'Log viewer', run: () => logTabs.openRun() }],
  )
  workTabShortcuts(() => active, logTabs, () => pick(false))
  const bad = (v: LogViewer) => (v.opened?.summary.levels.error ?? 0) + (v.opened?.summary.levels.fatal ?? 0)
</script>

{#snippet strip()}
  <WorkTabStrip
    tabs={logTabs}
    title={(v) => (v.opening && !v.opened ? 'Reading…' : v.title)}
    label="Open logs"
    addLabel="Open logs in a new tab"
    onadd={() => pick(false)}
    {tip}
    bad={(v) => !!v.error && !v.opened && !v.runOnly}
  >
    {#snippet badge(v)}
      {#if v.opened}
        <span class="n">
          {#if bad(v)}<i class="pip" aria-hidden="true"></i>{/if}{count(v.opened.summary.entries)}{#if bad(v)}<span class="sr-only">, {bad(v)} errors</span>{/if}
        </span>
      {/if}
    {/snippet}
  </WorkTabStrip>
{/snippet}

<input
  bind:this={picker}
  type="file"
  multiple
  hidden
  accept="{logFiles},.yaml,.yml"
  onchange={(e) => {
    const input = e.currentTarget as HTMLInputElement
    openFiles(input.files, adding)
    input.value = ''
  }}
/>

<div
  class="tool-wrap"
  class:dropping
  role="region"
  aria-label="Log viewer"
  ondragovercapture={ondragover}
  ondragleave={(e) => {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) dropping = false
  }}
  ondropcapture={ondrop}
>
  <ToolLayout {tool} flush tabs={logTabs.list.length ? strip : undefined}>
    {#snippet meta()}Structured logs, read and folded on this machine{/snippet}
    {#snippet actions()}
      {#if cur?.opened || waiting}
        <Button icon={FilePlus} tone="add" onclick={() => pick(true)} title="Add logs to this tab; they are merged by time">Add to this tab…</Button>
      {/if}
      <Button icon={ClipboardPaste} tone="open" onclick={() => (pasteOpen = true)}>Paste…</Button>
      <Button variant="primary" icon={FileUp} tone="open" onclick={() => pick(false)} title="Each opening is a tab of its own; several files at once are merged by time">Open logs…</Button>
    {/snippet}
    {#snippet body()}
      {#if !logTabs.list.length}
        <div class="empty">
          <EmptyState
            icon={List}
            title="Read structured logs"
            description="ECS and other JSON (slog, zap, logrus, zerolog…), logfmt, klog and plain text with stack traces, as argo logs, kubectl logs, containers or CI print them. Open or drop one or more files (merged by time), or paste with Ctrl+V; each log you open gets a tab. Nothing is stored."
          >
            <Button variant="primary" icon={FileUp} tone="open" onclick={() => pick(false)}>Open logs…</Button>
            <Button icon={ClipboardPaste} onclick={() => (pasteOpen = true)}>Paste a log…</Button>
            <Button icon={History} onclick={() => logTabs.openRun()}>Replay an Argo run…</Button>
            <Button variant="ghost" onclick={() => openPasted(samples.logs, false, 'Sample')}>Try a sample</Button>
          </EmptyState>
        </div>
      {:else}
        {#each logTabs.list as v (v.key)}
          <div class="tab-body" class:hidden={v !== cur}>
            <LogTab viewer={v} active={active && v === cur} />
          </div>
        {/each}
      {/if}
    {/snippet}
  </ToolLayout>
  {#if dropping}
    <div class="drop" aria-hidden="true">
      {waiting ? (cur?.status ? 'Drop the log of this run' : "Drop the run's status, or its log") : cur?.wantsStatus ? "Drop the run's status" : cur?.opened && shift ? 'Drop to add to this tab' : 'Drop to open in a new tab (hold Shift to add to this one)'}
    </div>
  {/if}
</div>

<Dialog bind:open={pasteOpen} title="Paste a log" description="Any format; prefixes from argo logs, kubectl or CI are fine. It stays in memory only." width="720px">
  <textarea class="paste" bind:value={pasteText} spellcheck="false" placeholder="Paste here (Ctrl+V)"></textarea>
  <div class="paste-actions">
    {#if cur?.opened || waiting}
      <Button
        disabled={!pasteText.trim()}
        onclick={() => {
          openPasted(pasteText, true)
          pasteText = ''
          pasteOpen = false
        }}>Add to this tab</Button
      >
    {/if}
    <Button
      variant="primary"
      disabled={!pasteText.trim()}
      onclick={() => {
        openPasted(pasteText)
        pasteText = ''
        pasteOpen = false
      }}>Open in a new tab</Button
    >
  </div>
</Dialog>

<style>
  .tool-wrap {
    position: relative;
    height: 100%;
  }
  .empty {
    height: 100%;
    display: grid;
    place-items: center;
  }
  .n {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    font-weight: var(--fw-regular);
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  /* A log with errors: a dot in their colour before its count. */
  .pip {
    width: 6px;
    height: 6px;
    border-radius: var(--r-full);
    background: var(--err);
  }
  .tab-body {
    flex: 1;
    min-height: 0;
  }
  .tab-body.hidden {
    display: none;
  }
  .paste {
    width: 100%;
    height: 320px;
    padding: var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    resize: vertical;
  }
  .paste-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--s-2);
    margin-top: var(--s-3);
  }
  .drop {
    position: absolute;
    inset: var(--s-2);
    display: grid;
    place-items: center;
    font-size: var(--fs-lg);
    color: var(--accent);
    background: color-mix(in srgb, var(--bg-0) 85%, transparent);
    border: 2px dashed var(--accent);
    border-radius: var(--r-lg);
    pointer-events: none;
  }
</style>
