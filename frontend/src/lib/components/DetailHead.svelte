<script lang="ts">
  import type { Component, Snippet } from 'svelte'
  import Tile from './Tile.svelte'

  // The strip at the top of a lens view's detail pane: what is selected,
  // its icon on a solid tile in the pane's colour, its name (a button
  // to where it is written, when it is written somewhere), and badges
  // after it. It reaches the pane's edges over the pane's padding, which
  // is --s-3 in every lens.
  interface Props {
    icon: Component
    title: string
    mono?: boolean
    /** Opens where it is written. */
    onopen?: () => void
    openTitle?: string
    children?: Snippet
  }

  let { icon, title, mono = false, onopen, openTitle = 'Open where it is written', children }: Props = $props()
</script>

<header class="dhead">
  <Tile {icon} size="sm" solid />
  {#if onopen}
    <button type="button" class="name" class:mono title={openTitle} onclick={onopen}>{title}</button>
  {:else}
    <span class="name" class:mono>{title}</span>
  {/if}
  {@render children?.()}
</header>

<style>
  .dhead {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + var(--s-2));
    margin: calc(-1 * var(--s-3)) calc(-1 * var(--s-3)) var(--s-3);
    padding: var(--s-1) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .name {
    min-width: 0;
    padding: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    overflow-wrap: anywhere;
  }
  button.name:hover {
    color: var(--tool-accent, var(--accent));
    text-decoration: underline;
  }
  .mono {
    font-family: var(--font-mono);
  }
</style>
