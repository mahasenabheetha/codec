<script lang="ts">
  import X from '@lucide/svelte/icons/x'
  import Graph, { type GraphNow } from '../../lib/components/Graph.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { drawnFor, graphOf, linkKey, nodeText, type criticalOf } from './graph'
  import type { Player } from './player.svelte'
  import type { ReplayRun } from './run'
  import type { Now } from './state'
  import { stateLook } from './states'
  import { stateText } from './view'

  // The run's steps in the shared Graph, at the playhead. Folds, the pick
  // and the step under the pointer are the timeline's too.
  interface Props {
    run: ReplayRun
    player: Player
    states: Map<string, Now>
    shown?: string // the step in the panel
    critical: ReturnType<typeof criticalOf> | null
  }

  let { run, player, states, shown, critical }: Props = $props()

  // Worked out again when something is folded, never while playing.
  const graph = $derived(graphOf(run, player.isOpen))
  const by = $derived(new Map(run.steps.map((s) => [s.id, s])))

  const now = $derived.by(() => {
    const out = new Map<string, GraphNow>()
    for (const { id } of [...graph.nodes, ...graph.boxes]) {
      const s = by.get(id)!
      const at = states.get(id)!
      const failed = at.state === 'fail' || at.state === 'error'
      out.set(id, {
        ...stateLook[at.state],
        ...nodeText(s, at),
        title: stateText(s, at),
        progress: at.state === 'run' || at.state === 'retry' ? at.progress : undefined,
        look: failed || at.state === 'ok' ? 'over' : at.state === 'idle' || at.state === 'skip' || at.state === 'omit' ? 'quiet' : undefined,
        dashed: at.state === 'wait' || at.state === 'omit' || at.state === 'skip',
        failed: failed || !!at.failed,
      })
    }
    return out
  })
  // A link is gone along once the step it leads to has begun.
  const begun = (id: string) => by.get(id)!.start !== undefined && states.get(id)!.state !== 'idle'
</script>

<div class="pane">
  <Graph
    label="Graph of {run.name}"
    nodes={graph.nodes}
    boxes={graph.boxes}
    edges={graph.edges}
    {now}
    passed={(e) => begun(e.to)}
    path={critical && { node: (id) => critical.steps.has(id), edge: (e) => critical.links.has(linkKey(e.from, e.to)) }}
    selected={drawnFor(run, graph, player.picked)}
    hovered={drawnFor(run, graph, player.hovered)}
    follow={drawnFor(run, graph, shown)}
    onhover={(id) => (player.hovered = id)}
    onselect={(id) => (player.picked = player.picked === id ? null : id)}
    onfold={(id) => player.fold(by.get(id)!)}
  />
  <span class="close"><IconButton box icon={X} label="Hide the graph" shortcut="G" onclick={() => (player.graph = false)} /></span>
</div>

<style>
  .pane {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  .close {
    position: absolute;
    top: var(--s-2);
    right: var(--s-2);
  }
</style>
