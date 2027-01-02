<script lang="ts">
  import { untrack } from 'svelte'
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import X from '@lucide/svelte/icons/x'
  import Graph, { type GraphNow } from '../../lib/components/Graph.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { beatOf, graphOf, linkKey, nodeText, pathTo, type criticalOf } from './graph'
  import GraphItems from './GraphItems.svelte'
  import type { Player } from './player.svelte'
  import type { ReplayRun } from './run'
  import type { Now } from './state'
  import { stateLook } from './states'
  import { nearest, stateText } from './view'

  // The run's steps in the shared Graph, at the playhead: the whole run,
  // or one group on its own with the path to it above. Folds, the pick
  // and the step under the pointer are the timeline's too.
  interface Props {
    run: ReplayRun
    player: Player
    states: Map<string, Now>
    shown?: string // the step in the panel
    critical: ReturnType<typeof criticalOf> | null
    /** It is playing, so what happens may be seen to happen. */
    moves: boolean
  }

  let { run, player, states, shown, critical, moves }: Props = $props()

  // Worked out again when something is folded, never while playing.
  const graph = $derived(graphOf(run, player.foldOf, player.inside))
  const by = $derived(new Map(run.steps.map((s) => [s.id, s])))
  const drawn = $derived(new Set([...graph.nodes.map((n) => n.id), ...graph.boxes.map((b) => b.id), ...graph.itemIn.keys()]))
  const inner = $derived(new Set(graph.nodes.filter((n) => n.inner).map((n) => n.id)))
  const items = $derived(new Map(graph.boxes.map((b) => [b.id, b.items])))
  const path = $derived(pathTo(run, player.inside))

  const at = (id: string | null | undefined) => nearest(by, (x) => drawn.has(x), id)
  const picked = $derived(at(player.picked))
  const hovered = $derived(at(player.hovered))
  const following = $derived(at(shown))

  // A step picked elsewhere that isn't in the group shown on its own:
  // back to the whole run, which has it.
  $effect(() => {
    const id = player.picked
    untrack(() => {
      if (id && player.inside && id !== player.inside && !at(id)) player.inside = ''
    })
  })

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
        beat: beatOf(at),
      })
    }
    return out
  })
  // A link is gone along once the step it leads to has begun.
  const begun = (id: string) => by.get(id)!.start !== undefined && states.get(id)!.state !== 'idle'
  const pick = (id: string) => (player.picked = player.picked === id ? null : id)
</script>

<div class="pane">
  {#if path.length}
    <nav aria-label="Group shown in the graph">
      <button type="button" title="Back to the whole run" onclick={() => (player.inside = '')}>{run.name}</button>
      {#each path as s, i (s.id)}
        <ChevronRight size={12} />
        {#if i < path.length - 1}<button type="button" onclick={() => (player.inside = s.id)}>{s.name}</button>{:else}<b aria-current="true">{s.name}</b>{/if}
      {/each}
    </nav>
  {/if}
  <div class="graph">
    <Graph
      label="Graph of {path.at(-1)?.name ?? run.name}"
      nodes={graph.nodes}
      boxes={graph.boxes}
      edges={graph.edges}
      {now}
      {moves}
      passed={(e) => begun(e.to)}
      path={critical && { node: (id) => critical.steps.has(id), edge: (e) => critical.links.has(linkKey(e.from, e.to)) }}
      selected={picked}
      {hovered}
      follow={following && (graph.itemIn.get(following) ?? following)}
      onhover={(id) => (player.hovered = id)}
      onselect={pick}
      onfold={(id) => (inner.has(id) ? player.enter(id) : player.fold(by.get(id)!))}
    >
      {#snippet inside(id, keep)}
        {@const list = items.get(id)}
        {#if list}
          <GraphItems step={by.get(id)!} {list} {by} {states} {picked} {hovered} path={critical?.steps} onhover={(x) => (player.hovered = x)} onselect={pick} onall={() => {
            keep()
            player.showAll(by.get(id)!)
          }} />
        {/if}
      {/snippet}
    </Graph>
  </div>
  <span class="close"><IconButton box icon={X} label="Hide the graph" shortcut="G" onclick={() => (player.graph = false)} /></span>
</div>

<style>
  .pane {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .graph {
    flex: 1;
    min-height: 0;
  }
  .close {
    position: absolute;
    top: var(--s-2);
    right: var(--s-2);
  }
  nav {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-height: 44px;
    padding: 0 48px 0 var(--s-3);
    overflow: hidden;
    font-size: var(--fs-sm);
    white-space: nowrap;
    color: var(--fg-1);
    border-bottom: 1px solid var(--border);
  }
  nav :global(svg) {
    flex: none;
  }
  nav button,
  nav b {
    min-width: 24px;
    padding: 2px var(--s-1);
    overflow: hidden;
    text-overflow: ellipsis;
    font: inherit;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  nav b {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  nav button:hover {
    color: var(--fg-0);
    background: var(--bg-3);
  }
</style>
