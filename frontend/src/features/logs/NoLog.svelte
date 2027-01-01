<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import FilePlus from '@lucide/svelte/icons/file-plus'
  import FileX from '@lucide/svelte/icons/file-x'
  import Button from '../../lib/components/Button.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import Command from '../replay/Command.svelte'
  import { logFiles, logTabs, useViewer } from './viewer.svelte'

  // In place of a step's log when the run's isn't here: what it would
  // add, how to get it, and where to give it.
  const viewer = useViewer()
  const run = $derived(viewer.status!.run)
  const other = $derived(viewer.opened?.summary.workflows ?? [])

  let picker = $state<HTMLInputElement>()
  function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    if (files.length) viewer.open(files.map((file) => ({ kind: 'file', file })), true)
  }
  async function paste() {
    let text = ''
    try {
      text = await navigator.clipboard.readText()
    } catch {
      toast('The clipboard can\'t be read here: save the log to a file and add that', 'warn')
      return
    }
    if (text.trim()) {
      logTabs.select(viewer) // the Argo view may show a run of another tab
      logTabs.paste(text, true)
    }
    else toast('There is no text on the clipboard', 'warn')
  }
</script>

<div class="nolog">
  {#if viewer.opening}
    <p role="status">Reading the log…</p>
  {:else}
    <h3><FileX size={14} />{viewer.opened ? 'The log has no entries of this run' : 'No log loaded for this run'}</h3>
    <p>
      {#if other.length && !other.includes(run.name)}It is from {other.slice(0, 3).join(', ')}{other.length > 3 ? ` and ${other.length - 3} more` : ''}.{/if}
      Add {viewer.opened ? "this run's log" : 'it'} to see what this step printed and about how long its pod waited. The times above are exact without it.
    </p>
    <Command text="argo logs {run.name} -n {run.namespace ?? '<namespace>'} --timestamps" />
    <div class="row">
      <Button size="sm" variant="primary" icon={FilePlus} onclick={() => picker?.click()}>Add log file…</Button>
      <Button size="sm" icon={ClipboardPaste} tone="open" onclick={paste}>Paste log</Button>
    </div>
    <input bind:this={picker} type="file" multiple hidden accept={logFiles} onchange={pick} />
  {/if}
</div>

<style>
  .nolog {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
    font-size: var(--fs-sm);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  h3 > :global(svg) {
    flex: none;
    color: var(--fg-2);
  }
  p {
    margin: 0;
    color: var(--fg-1);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
</style>
