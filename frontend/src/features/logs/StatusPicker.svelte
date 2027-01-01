<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw'
  import Workflow from '@lucide/svelte/icons/workflow'
  import X from '@lucide/svelte/icons/x'
  import Button from '../../lib/components/Button.svelte'
  import Popover from '../../lib/components/Popover.svelte'
  import { hueVar } from '../../lib/tools'
  import { readText } from '../../lib/utils/readtext'
  import Command from '../replay/Command.svelte'
  import StatusProblem from '../replay/StatusProblem.svelte'
  import { useViewer } from './viewer.svelte'

  // An Argo run's status beside its log: `argo get <wf> -o yaml` (or
  // -o json, or kubectl get wf), opened or pasted. The Steps tab then
  // shows the whole step tree, steps that never logged too. Kept in the
  // tab's memory only. A run that was still going can be read again.
  const viewer = useViewer()

  let open = $state(false)
  let text = $state('')
  let picker = $state<HTMLInputElement>()
  const run = $derived(viewer.status?.run)
  const going = $derived(!!run && !run.finishedAt && !/^(Succeeded|Failed|Error)$/.test(run.phase ?? ''))
  const workflows = $derived(viewer.opened?.summary.workflows ?? [])
  const name = $derived(run?.name || (workflows.length === 1 ? workflows[0] : '<workflow>'))

  async function use(t: string, name = '') {
    if (!(await viewer.readStatus(t, name))) return
    text = ''
    open = false
    if (viewer.tab !== 'replay') viewer.tab = 'steps'
  }

  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const f = input.files?.[0]
    input.value = ''
    if (f) await use(await readText(f), f.name)
  }

  const tone = (phase = '') => (/^(Failed|Error)$/.test(phase) ? 'err' : phase === 'Succeeded' ? 'ok' : 'muted')
</script>

{#snippet give()}
  <div class="panel">
    <p>{going ? 'This run was still going when its status was saved. Run the command again and give the new result.' : "The run's status beside its log: when each step ran and how it ended, its exit code and Argo's message, the ones that never logged too."}</p>
    <Command text="argo get {name} -n {run?.namespace ?? '<namespace>'} -o yaml" />
    <Button size="sm" onclick={() => picker?.click()} disabled={viewer.reading}>Open a file…</Button>
    <input bind:this={picker} type="file" accept=".yaml,.yml,.json,.txt" hidden onchange={pick} />
    <textarea bind:value={text} rows="6" placeholder="…or paste it here" aria-label="Workflow status"></textarea>
    {#if open && viewer.problem}<StatusProblem {...viewer.problem} />{/if}
    <div class="actions"><Button size="sm" variant="primary" disabled={!text.trim() || viewer.reading} onclick={() => use(text)}>Use</Button></div>
  </div>
{/snippet}

{#if viewer.status && run}
  <span class="chip hued" style:--tool={hueVar('teal')} title="The run's status, from {viewer.status.name}">
    <Workflow size={12} />
    <span class="chip-name">{run.name || viewer.status.name}</span>
    {#if run.phase}<span class="phase {tone(run.phase)}">{run.phase}</span>{/if}
    <button type="button" class="chip-x" aria-label="Remove the workflow status" onclick={() => viewer.clearStatus()}><X size={12} /></button>
  </span>
  {#if going}
    <Popover side="bottom" align="start" bind:open>
      {#snippet trigger(props)}
        <Button {...props} size="sm" variant="ghost" tone="open" icon={RotateCw}>Update status…</Button>
      {/snippet}
      {@render give()}
    </Popover>
  {/if}
{:else}
  <Popover side="bottom" align="end" bind:open>
    {#snippet trigger(props)}
      <Button {...props} size="sm" variant="ghost" tone="open" icon={Workflow}>Workflow status…</Button>
    {/snippet}
    {@render give()}
  </Popover>
{/if}

<style>
  .panel {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-2);
    width: 360px;
  }
  .panel p {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  textarea {
    width: 100%;
    padding: var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    resize: vertical;
  }
  .actions {
    align-self: flex-end;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    max-width: 320px;
    height: var(--control-h-sm);
    padding: 0 2px 0 var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--tool-accent-soft);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-full);
  }
  .chip > :global(svg) {
    flex: none;
    color: var(--tool-accent);
  }
  .chip-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .phase {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .phase.err {
    color: var(--err);
  }
  .phase.ok {
    color: var(--ok);
  }
  .phase.muted {
    color: var(--fg-2);
  }
  .chip-x {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
    border-radius: var(--r-full);
  }
  .chip-x:hover {
    color: var(--fg-0);
    background: var(--bg-4);
  }
</style>
