<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Eraser from '@lucide/svelte/icons/eraser'
  import FileUp from '@lucide/svelte/icons/file-up'
  import History from '@lucide/svelte/icons/history'
  import Info from '@lucide/svelte/icons/info'
  import Button from '../../lib/components/Button.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { readText } from '../../lib/utils/readtext'
  import Command from './Command.svelte'
  import StatusProblem from './StatusProblem.svelte'

  // Replay with no run: how to get a run's status, and where to give it.
  // It is read as soon as it is pasted; one that isn't a run says what it
  // is and what to do. Dropped files come through the host.
  interface Props {
    /** The run to get, when a log beside it names it. */
    workflow?: string
    /** A log is open already: the status joins it. */
    withLog: boolean
    reading: boolean
    problem: { title: string; detail: string; name: string } | null
    /** '' takes the last one's problem away. */
    onread: (text: string, name?: string) => void
  }

  let { workflow, withLog, reading, problem, onread }: Props = $props()

  let text = $state('')
  let picker = $state<HTMLInputElement>()
  let timer: ReturnType<typeof setTimeout> | undefined
  $effect(() => () => clearTimeout(timer))

  // A file's problem is not the pasted text's.
  $effect(() => {
    if (problem?.name) text = ''
  })

  function take(t: string, name?: string) {
    clearTimeout(timer)
    onread(t, name)
  }
  function oninput(e: Event) {
    clearTimeout(timer)
    // Pasted text is whole; typed text is read after a pause.
    timer = setTimeout(() => onread(text), (e as InputEvent).inputType === 'insertFromPaste' ? 0 : 500)
  }
  async function paste() {
    try {
      text = await navigator.clipboard.readText()
    } catch {
      toast('The clipboard can\'t be read here: paste into the box with Ctrl+V', 'warn')
      return
    }
    if (text.trim()) take(text)
    else toast('There is no text on the clipboard', 'warn')
  }
  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (!f) return
    text = ''
    take(await readText(f), f.name)
  }
  function clear() {
    text = ''
    take('')
  }
</script>

<section class="load" aria-label="Replay an Argo Workflows run">
  <div class="in">
    <header>
      <Tile icon={History} size="xl" />
      <div>
        <h2>Replay an Argo Workflows run</h2>
        <p>See what ran when, what ran side by side, and where it failed or slowed down.</p>
      </div>
    </header>
    <div class="card">
      <h3>1. Get the run's status</h3>
      <p>Run this where you can reach the cluster; codec itself never connects. For a long run, add <code>&gt; run.yaml</code> and choose that file.</p>
      <Command text="argo get {workflow ?? '<workflow>'} -n <namespace> -o yaml" />
    </div>
    <div class="card">
      <h3><label for="replay-status">2. Give it to codec</label></h3>
      <textarea
        id="replay-status"
        rows="6"
        spellcheck="false"
        placeholder="Paste the result here, or drop the file"
        aria-invalid={!!problem}
        aria-describedby={problem ? 'replay-problem' : undefined}
        bind:value={text}
        {oninput}
      ></textarea>
      {#if problem}<StatusProblem id="replay-problem" {...problem} />{/if}
      <div class="row">
        <Button variant="primary" icon={ClipboardPaste} onclick={paste} disabled={reading}>Paste</Button>
        <Button icon={FileUp} tone="open" onclick={() => picker?.click()} disabled={reading}>Choose file…</Button>
        {#if text || problem}<Button variant="ghost" icon={Eraser} tone="clear" onclick={clear}>Clear</Button>{/if}
        <span class="note" role="status">{reading ? 'Reading the run…' : 'YAML or JSON. Kept in this tab only.'}</span>
      </div>
      <input bind:this={picker} type="file" accept=".yaml,.yml,.json,.txt" hidden onchange={pick} />
    </div>
    <p class="hint">
      <Info size={14} />
      {#if withLog}<span>Your log stays: the status says when each step ran and how it ended, and the log what it printed.</span>
      {:else}<span>Have the log too? Add it with <b>Add log…</b> above, before or after, and each step shows what it printed.</span>{/if}
    </p>
  </div>
</section>

<style>
  .load {
    height: 100%;
    overflow: auto;
    padding: var(--s-6) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
  }
  .in {
    display: flex;
    flex-direction: column;
    gap: var(--s-4);
    max-width: 860px;
    margin: 0 auto;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--s-4);
  }
  h2,
  h3,
  p {
    margin: 0;
  }
  h2 {
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
  }
  h3 {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  p {
    color: var(--fg-1);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-4);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .card p {
    font-size: var(--fs-sm);
  }
  .card > :global(.cmd) {
    background: var(--bg-2);
  }
  code {
    font-family: var(--font-mono);
  }
  textarea {
    width: 100%;
    padding: var(--s-2) var(--s-3);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    resize: vertical;
  }
  textarea:placeholder-shown {
    border-style: dashed;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
  }
  .note {
    margin-left: auto;
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .hint {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
    font-size: var(--fs-sm);
  }
  .hint > :global(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--info);
  }
  b {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
</style>
