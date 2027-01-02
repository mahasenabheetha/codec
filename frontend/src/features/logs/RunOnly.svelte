<script lang="ts">
  import FilePlus from '@lucide/svelte/icons/file-plus'
  import History from '@lucide/svelte/icons/history'
  import Workflow from '@lucide/svelte/icons/workflow'
  import Button from '../../lib/components/Button.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import { toolStatus } from '../shared/tool.svelte'
  import LoadRun from '../replay/LoadRun.svelte'
  import LogReplay from './LogReplay.svelte'
  import LogSteps from './LogSteps.svelte'
  import StatusPicker from './StatusPicker.svelte'
  import { logFiles, sourceName, useViewer } from './viewer.svelte'

  // A tab with an Argo run and no log, or waiting for the run: Steps and
  // Replay, which need none. Adding the log makes it a tab like the others.
  let { active }: { active: boolean } = $props()
  const viewer = useViewer()

  const view = $derived(viewer.status && viewer.tab === 'steps' ? 'steps' : 'replay')
  let picker = $state<HTMLInputElement>()
  function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const files = [...(input.files ?? [])]
    input.value = ''
    if (files.length) viewer.open(files.map((file) => ({ kind: 'file', file })), true)
  }

  toolStatus(() => active, () => ({
    text: viewer.opening ? 'Reading the log…' : viewer.status ? `${viewer.status.run.name} · status only, no log loaded` : 'No run loaded',
  }))
</script>

<div class="run">
  <div class="tb">
    <Button size="sm" icon={FilePlus} tone="add" disabled={viewer.opening} onclick={() => picker?.click()}>Add log…</Button>
    <input bind:this={picker} type="file" multiple hidden accept={logFiles} onchange={pick} />
    {#if viewer.status}<StatusPicker />{/if}
    {#if viewer.opening}<span class="muted" role="status">Reading {viewer.sources.map(sourceName).join(', ')}…</span>{/if}
  </div>
  {#if viewer.status}
    <div class="views">
      <SegmentedControl
        label="Views"
        value={view}
        onchange={(v: 'steps' | 'replay') => (viewer.tab = v)}
        options={[
          { value: 'steps', label: 'Steps', icon: Workflow, count: viewer.status.run.flow.count.steps },
          { value: 'replay', label: 'Replay', icon: History },
        ]}
      />
    </div>
  {/if}
  <div class="main">
    {#if !viewer.status}
      <LoadRun reading={viewer.reading} problem={viewer.problem} onread={(t, name) => viewer.readStatus(t, name)}>
        {#snippet hint()}Only have the log? Add it with <b>Add log…</b> above, and Replay estimates the times from it. With both, you get exact times and each step's log.{/snippet}
      </LoadRun>
    {:else if view === 'steps'}
      <LogSteps onjump={() => {}} onshow={() => {}} />
    {:else}
      <LogReplay {active} onshow={() => {}} />
    {/if}
  </div>
</div>

<style>
  .run {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bg-1);
  }
  .tb {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .muted {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .views {
    flex: none;
    padding: var(--s-2) var(--s-4) 0;
  }
  .main {
    flex: 1;
    min-height: 0;
    padding: var(--s-3) var(--s-4) var(--s-4);
  }
</style>
