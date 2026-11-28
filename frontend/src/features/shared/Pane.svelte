<script lang="ts">
  import type { Snippet } from 'svelte'

  // A titled panel: header (title, meta, actions) over a flexible body,
  // with a line in the tool's colour along the top.
  interface Props {
    title: string
    /** Before the title: a tile that says which side or what kind. */
    lead?: Snippet
    meta?: Snippet
    actions?: Snippet
    children: Snippet
    /** false: as tall as its content, for one-column tools. */
    grow?: boolean
    /** false: no line along the top, for a pane beside the main ones. */
    top?: boolean
  }

  let { title, lead, meta, actions, children, grow = true, top = true }: Props = $props()
</script>

<section class="pane" class:fit={!grow} class:top aria-label={title}>
  <header>
    {#if lead}{@render lead()}{/if}
    <h2>{title}</h2>
    {#if meta}<div class="meta">{@render meta()}</div>{/if}
    <div class="spacer"></div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </header>
  <div class="body">{@render children()}</div>
</section>

<style>
  .pane {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .pane.fit {
    flex: none;
  }
  /* The accent outside a tool and with tool colours off. */
  .pane.top {
    border-top: 3px solid var(--tool-accent, var(--accent));
  }
  header {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    height: 40px;
    padding: 0 var(--s-2) 0 var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  h2 {
    min-width: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* The meta gives way before the title does. */
  .meta {
    flex: 0 100 auto;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
    white-space: nowrap;
    overflow: hidden;
  }
  .spacer {
    flex: 1;
  }
  /* A search box among the actions narrows before the title does. */
  .actions {
    flex: 0 1000 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px;
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
  }
</style>
