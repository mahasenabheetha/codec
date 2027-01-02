<script lang="ts">
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import FileUp from '@lucide/svelte/icons/file-up'
  import Info from '@lucide/svelte/icons/info'
  import Minus from '@lucide/svelte/icons/minus'
  import X from '@lucide/svelte/icons/x'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { pastedText } from '../../lib/utils/clipboard'
  import { readText } from '../../lib/utils/readtext'
  import Command from './Command.svelte'
  import StatusProblem from './StatusProblem.svelte'

  // In place of the graph when the log is all there is of a run: where
  // its times come from, what they don't say, and how to get the rest.
  interface Props {
    workflow: string
    reading: boolean
    problem: { title: string; detail: string; name: string } | null
    onread: (text: string, name?: string) => void
    onclose: () => void
  }

  let { workflow, reading, problem, onread, onclose }: Props = $props()

  const unknown = [
    'How steps depend on each other, so there is no graph',
    'Steps that were skipped, never ran or logged nothing',
    'Results and exit codes',
    'How long each pod waited to start',
    'Which steps belong to a group',
  ]

  let picker = $state<HTMLInputElement>()
  async function paste() {
    const t = await pastedText('save the status to a file and choose that')
    if (t) onread(t)
  }
  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (f) onread(await readText(f), f.name)
  }
</script>

<section class="note" aria-label="Estimated from the log">
  <div class="cols">
    <div class="col">
      <h2><Tile icon={Info} />Estimated from the log</h2>
      <p>This run's status isn't loaded, so its times come from each pod's first and last log entry, and count from the first one in the log. A pod may have run for longer than it logged.</p>
      <p>Steps are in the order they first logged. Pods of the same template share a row, whether they were items of a loop, retries or steps of their own.</p>
    </div>
    <div class="col">
      <h3>Not known</h3>
      <ul>
        {#each unknown as u (u)}<li><Minus size={13} />{u}</li>{/each}
      </ul>
    </div>
    <div class="col">
      <h3>To see everything, add the run's status</h3>
      <p>Run this where you can reach the cluster, then paste the result here. codec itself never connects.</p>
      <Command text="argo get {workflow} -n <namespace> -o yaml" />
      {#if problem}<StatusProblem {...problem} />{/if}
      <div class="row">
        <Button size="sm" variant="primary" icon={ClipboardPaste} disabled={reading} onclick={paste}>Paste status</Button>
        <Button size="sm" icon={FileUp} tone="open" disabled={reading} onclick={() => picker?.click()}>Choose file…</Button>
        <span role="status">{reading ? 'Reading the run…' : ''}</span>
      </div>
      <input bind:this={picker} type="file" accept=".yaml,.yml,.json,.txt" hidden onchange={pick} />
    </div>
  </div>
  <span class="close"><IconButton size="sm" icon={X} label="Hide this note" shortcut="G" onclick={onclose} /></span>
</section>

<style>
  .note {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    font-size: var(--fs-sm);
  }
  .cols {
    flex: 1;
    min-width: 0;
    overflow: auto;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
    align-content: start;
    gap: var(--s-4) var(--s-6);
    padding: var(--s-4) 44px var(--s-4) var(--s-4);
  }
  .col {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  h2,
  h3,
  p,
  ul {
    margin: 0;
  }
  h2 {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }
  h3 {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  p,
  li {
    color: var(--fg-1);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
  }
  li > :global(svg) {
    flex: none;
    margin-top: 3px;
    color: var(--fg-2);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
  }
  .close {
    position: absolute;
    top: var(--s-2);
    right: var(--s-2);
  }
</style>
