<script lang="ts">
  import type { Snippet } from 'svelte'
  import SplitPane from './SplitPane.svelte'

  // A side panel, a main view and a detail panel, each resizable: the
  // frame of the lens views (Helm, Kustomize, Argo, pipelines, Compose,
  // Ansible). Wide: three columns. Narrower: the details go under the
  // main view. Narrow: all three stacked. Sizes persist per `id`, so
  // every lens that shares an id opens the way the last one was left.
  // Without `main` the side panel has the whole room.
  //  - Spectrum (3.12.0): each is a framed pane on the view's ground,
  //    with a gap between them that is also the handle. The main and
  //    detail panes have a line in the view's colour along the top;
  //    `detailTool` gives the details the colour of what is selected (a
  //    failed step's red, a job's hue), and `detailStatus` keeps a
  //    status colour with tool colours off.
  interface Props {
    id: string
    side: Snippet
    main?: Snippet
    detail?: Snippet
    /** The side panel's starting width, in pixels. */
    sidePx?: number
    detailTool?: string
    detailStatus?: boolean
  }

  let { id, side, main, detail, sidePx = 270, detailTool, detailStatus = false }: Props = $props()
</script>

{#snippet sideCell()}<div class="cell">{@render side()}</div>{/snippet}
{#snippet mainCell()}<div class="cell top">{@render main?.()}</div>{/snippet}
{#snippet detailCell()}
  <div class="cell top" class:hued={!!detailTool} class:status={!!detailTool && detailStatus} style:--tool={detailTool}>{@render detail?.()}</div>
{/snippet}
{#snippet rest()}
  {#if detail}
    <SplitPane id="{id}-detail" initial={0.6} min={240} stackBelow={860} first={mainCell} second={detailCell} />
  {:else}
    {@render mainCell()}
  {/if}
{/snippet}

<div class="three">
  {#if main}
    <SplitPane id="{id}-side" initial={0.3} px={sidePx} min={200} stackBelow={560} first={sideCell} second={rest} />
  {:else}
    {@render sideCell()}
  {/if}
</div>

<style>
  .three {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: var(--s-2);
    background: var(--bg-1);
  }
  .cell {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  /* The accent outside a tool and with tool colours off. */
  .cell.top {
    border-top: 3px solid var(--tool-accent, var(--accent));
  }
  .status {
    --tint-tool: 100%;
  }
  .cell > :global(*) {
    flex: 1;
    min-height: 0;
  }
</style>
