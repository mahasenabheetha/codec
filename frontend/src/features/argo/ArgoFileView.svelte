<script lang="ts">
  import GitBranch from '@lucide/svelte/icons/git-branch'
  import History from '@lucide/svelte/icons/history'
  import FileText from '@lucide/svelte/icons/file-text'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import { toolCommands } from '../shared/tool.svelte'
  import PanelHeader from '../../lib/components/PanelHeader.svelte'
  import WhatIf from '../shared/WhatIf.svelte'
  import Workflow from '@lucide/svelte/icons/workflow'
  import type { ArgoSource } from '../../lib/api/argo'
  import { hueVar, viewHue } from '../../lib/tools'
  import { layout } from '../../lib/stores/layout.svelte'
  import { editorNav, openSessions } from '../editor/active.svelte'
  import { workspace as ws } from '../workspace/workspace.svelte'
  import ArgoPanel from './ArgoPanel.svelte'
  import ArgoReplay from './ArgoReplay.svelte'
  import { WorkflowRuns } from './runs.svelte'

  // The Argo view of one file: its workflows (templateRefs resolved
  // across the folder) and applications. Edits in open tabs apply as
  // what-if; files changing on disk re-analyze. Replay plays a run of
  // the workflow in view.
  interface Props {
    path: string
    active: boolean
  }

  let { path, active }: Props = $props()

  const overrides = $derived.by(() => {
    const out: Record<string, string> = {}
    for (const [p, s] of openSessions) if (s.dirty) out[p] = s.buffer
    return out
  })
  const reload = $derived.by(() => {
    let v = 0
    for (const [, n] of ws.versions) v += n
    return v
  })
  let status = $state('')

  const runs = new WorkflowRuns()
  let choice = $state<'workflow' | 'replay'>('workflow')
  // A file of applications only has nothing to replay.
  const view = $derived(runs.result ? choice : 'workflow')

  $effect(() => {
    if (!active || view !== 'replay') return
    layout.lensNote = runs.played ? `run read from the Log viewer: ${runs.played.status?.run.name ?? `${runs.played.opened?.summary.workflows?.[0]}, estimated from its log`}` : 'no run of this workflow loaded'
    return () => (layout.lensNote = '')
  })

  // The files with what-if edits this view is drawn from, and the way
  // back to what is on disk (3.10.2: every lens says it the same way).
  const edited = $derived(Object.keys(overrides))
  function resetEdits() {
    for (const [, s] of openSessions) if (s.dirty) s.reset()
  }
  toolCommands(
    () => active,
    () => [
      { id: 'lens.open', title: 'Open this view\'s file in the editor', group: 'View', run: () => layout.openFile(path) },
      { id: 'lens.reset', title: 'Reset the what-if edits', group: 'View', run: resetEdits },
      { id: 'argo.replay', title: 'Argo: Replay a run of this workflow', group: 'View', run: () => (choice = 'replay') },
      { id: 'argo.workflow', title: 'Argo: Show the workflow', group: 'View', run: () => (choice = 'workflow') },
    ],
  )

  function open(s: ArgoSource) {
    const file = s.file ?? path
    layout.openFile(file)
    editorNav.request(file, s.line, 1)
  }
</script>

<div class="view hued" class:inactive={!active} style:--tool={hueVar(viewHue.argo)}>
  <PanelHeader icon={Workflow} title="Argo · {path.split('/').pop()}">
    {#snippet meta()}
      <span role="status">{status}</span>
    {/snippet}
    {#snippet actions()}
      {#if runs.result}
        <SegmentedControl
          soft
          label="View"
          bind:value={choice}
          options={[
            { value: 'workflow', label: 'Workflow', icon: GitBranch },
            { value: 'replay', label: 'Replay', icon: History, title: 'Play back a run of this workflow' },
          ]}
        />
      {/if}
      <WhatIf files={edited} onreset={resetEdits} />
      <IconButton icon={FileText} box tone="open" label="Open the YAML in the editor" onclick={() => layout.openFile(path)} />
    {/snippet}
  </PanelHeader>
  <!-- Kept while a run plays: its parameters and place stay. -->
  <div class="body" hidden={view === 'replay'}>
    <ArgoPanel source={{ kind: 'file', path, overrides }} {reload} onopen={open} onstatus={(t) => (status = t)} {runs} />
  </div>
  {#if view === 'replay'}
    <div class="body"><ArgoReplay {runs} {active} {path} onopen={open} /></div>
  {/if}
</div>

<style>
  .view {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .body {
    flex: 1;
    min-height: 0;
  }
  .body[hidden] {
    display: none;
  }
</style>
