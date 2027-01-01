<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Eraser from '@lucide/svelte/icons/eraser'
  import FileUp from '@lucide/svelte/icons/file-up'
  import History from '@lucide/svelte/icons/history'
  import Info from '@lucide/svelte/icons/info'
  import type { Snippet } from 'svelte'
  import Button from '../../lib/components/Button.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { readText } from '../../lib/utils/readtext'
  import Command from './Command.svelte'
  import type { RunChoice } from './RunPicker.svelte'
  import { stateLook } from './states'
  import StatusProblem from './StatusProblem.svelte'

  // Replay with no run: how to get a run's status, and where to give it.
  // It is read as soon as it is pasted; one that isn't a run says what it
  // is and what to do. Dropped files come through the host.
  interface Props {
    /** The run to get, when a log beside it names it. */
    workflow?: string
    /** What becomes of the log, which depends on the host. */
    hint: Snippet
    /** Runs already loaded that can be played instead. */
    loaded?: RunChoice[]
    onpick?: (key: number) => void
    reading: boolean
    problem: { title: string; detail: string; name: string } | null
    /** '' takes the last one's problem away. */
    onread: (text: string, name?: string) => void
  }

  let { workflow, hint, loaded = [], onpick, reading, problem, onread }: Props = $props()
  const uid = $props.id() // several can be mounted, each in its tab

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
    {#if loaded.length}
      <div class="card">
        <h3>Loaded in the Log viewer</h3>
        <div class="runs">
          {#each loaded as r (r.key)}
            {@const look = stateLook[r.state]}
            <button type="button" class="run" style:--st={look.colour} onclick={() => onpick?.(r.key)}>
              <look.icon size={14} /><span class="name">{r.name}</span><span class="sub">{r.sub}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
    <div class="card">
      <h3>1. Get the run's status</h3>
      <p>Run this where you can reach the cluster; codec itself never connects. For a long run, add <code>&gt; run.yaml</code> and choose that file.</p>
      <Command text="argo get {workflow ?? '<workflow>'} -n <namespace> -o yaml" />
    </div>
    <div class="card">
      <h3><label for="{uid}-status">2. Give it to codec</label></h3>
      <textarea
        id="{uid}-status"
        rows="6"
        spellcheck="false"
        placeholder="Paste the result here, or drop the file"
        aria-invalid={!!problem}
        aria-describedby={problem ? `${uid}-problem` : undefined}
        bind:value={text}
        {oninput}
      ></textarea>
      {#if problem}<StatusProblem id="{uid}-problem" {...problem} />{/if}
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
      <span>{@render hint()}</span>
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
  .runs {
    display: flex;
    flex-direction: column;
    max-height: 200px;
    overflow: auto;
  }
  .run {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--control-h);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: var(--r-md);
  }
  .run:hover {
    background: var(--bg-3);
  }
  .run > :global(svg) {
    flex: none;
    color: var(--st);
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
  }
  .sub {
    color: var(--fg-1);
  }
  .hint :global(b) {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
</style>
