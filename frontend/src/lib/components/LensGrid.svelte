<script lang="ts">
  import type { Snippet } from 'svelte'
  import ThreePanes from './ThreePanes.svelte'
  import { foldSections } from '../actions/foldSections'

  // The layout of a lens view: facts and problems on the side, the
  // main view (a graph, a tree, tables), and the selected item's
  // details — three resizable framed panes (ThreePanes): three columns
  // when wide, the details under the main view when narrower. Without
  // `main` the side panel has the room. Children share the small
  // vocabulary styled below:
  //  - h3 (a section's heading; .h3row puts an action beside it), .lead
  //    (a line of badges), .note, .muted, .count, .mono, .link;
  //  - dl: label and value; in the details a row each, with lines
  //    between, edge to edge (DetailHead sits above them);
  //  - .bar: the header strip of the main pane (the view switch, counts);
  //  - .tbl: a table, its column heads in capitals; tr.sel is selected;
  //  - dl.lines: those rows in the side panel too;
  //  - .rows > .trow: a row of a side list (.on is selected), .swatch
  //    (a colour, from --tone), .tags > .tag (a small mark, .on in the
  //    tool's colour);
  //  - .params > li: a what-if input, its label, .prow with a .field
  //    and a reset, and .from (where the value comes from);
  //  - .block: code; .hcard: a card washed in the tool's colour.
  interface Props {
    side: Snippet
    main?: Snippet
    detail?: Snippet
    sideLabel: string
    detailLabel: string
    /** What remembers the folded side sections; the side label by default. */
    foldKey?: string
    /** The details' colour (ThreePanes). */
    detailTool?: string
    detailStatus?: boolean
  }

  let { side, main, detail, sideLabel, detailLabel, foldKey, detailTool, detailStatus = false }: Props = $props()
</script>

{#snippet sidePane()}<aside class="side" aria-label={sideLabel} use:foldSections={foldKey ?? sideLabel}>{@render side()}</aside>{/snippet}
{#snippet mainPane()}<main class="main">{@render main?.()}</main>{/snippet}
{#snippet detailPane()}<aside class="detail" aria-label={detailLabel}>{@render detail?.()}</aside>{/snippet}

<div class="lens">
  <ThreePanes id="lens" side={sidePane} main={main ? mainPane : undefined} detail={main && detail ? detailPane : undefined} {detailTool} {detailStatus} />
</div>

<style>
  .lens {
    height: 100%;
    min-height: 0;
  }
  .side,
  .detail {
    min-height: 0;
    overflow: auto;
    padding: var(--s-3);
  }
  .main {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  /* The shared vocabulary of lens views. */
  .lens :global(section) {
    margin-bottom: var(--s-4);
  }
  .lens :global(h3) {
    margin: 0 0 var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .detail :global(h3) {
    margin-top: var(--s-4);
  }
  .lens :global(.h3row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-2);
    margin-bottom: var(--s-2);
  }
  .lens :global(.h3row h3) {
    margin: 0;
  }
  .lens :global(.lead) {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
    margin: 0;
  }
  .lens :global(.count) {
    margin-left: var(--s-1);
    color: var(--fg-1);
  }
  .lens :global(.note) {
    margin: var(--s-1) 0 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  .lens :global(.note.ok) {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    color: var(--ok);
    list-style: none;
  }
  .lens :global(.mono),
  .lens :global(code) {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
  }
  .lens :global(.muted) {
    color: var(--fg-2);
    font-size: var(--fs-xs);
  }
  .lens :global(.link) {
    padding: 0;
    color: var(--accent);
    background: none;
    border: none;
    text-align: left;
    font-size: inherit;
    overflow-wrap: anywhere;
  }
  .lens :global(.link:hover) {
    text-decoration: underline;
  }
  .lens :global(dl) {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 3px var(--s-3);
    margin: 0;
    font-size: var(--fs-sm);
  }
  .lens :global(dt) {
    color: var(--fg-2);
    white-space: nowrap;
  }
  .lens :global(dd) {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .detail :global(dl),
  .lens :global(dl.lines) {
    gap: 0;
    margin: 0 calc(-1 * var(--s-3));
  }
  .detail :global(.dhead + dl) {
    margin-top: calc(-1 * var(--s-3));
  }
  .detail :global(dl > dt),
  .detail :global(dl > dd),
  .lens :global(dl.lines > dt),
  .lens :global(dl.lines > dd) {
    padding: var(--s-2) 0;
    border-bottom: 1px solid var(--border);
  }
  .detail :global(dl > dt),
  .lens :global(dl.lines > dt) {
    padding-left: var(--s-3);
    padding-right: var(--s-3);
  }
  .detail :global(dl > dd),
  .lens :global(dl.lines > dd) {
    padding-right: var(--s-3);
  }
  .lens :global(.bar) {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2) var(--s-3);
    min-height: calc(var(--control-h) + var(--s-2));
    padding: var(--s-1) var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .lens :global(.bar .end) {
    margin-left: auto;
  }
  .lens :global(.tbl) {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  .lens :global(.tbl th),
  .lens :global(.tbl td) {
    padding: var(--s-2);
    text-align: left;
    vertical-align: top;
    border-bottom: 1px solid var(--border);
    overflow-wrap: anywhere;
  }
  .lens :global(.tbl tbody th) {
    font-weight: var(--fw-medium);
    white-space: nowrap;
  }
  .lens :global(.tbl thead th) {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
    white-space: nowrap;
  }
  .lens :global(.tbl tr.sel td) {
    background: var(--tool-accent-soft, var(--accent-soft));
  }
  .lens :global(.plain) {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lens :global(.problems) {
    margin: 0;
    padding: 0;
  }
  .lens :global(.rows) {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .lens :global(.trow) {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
    min-height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-1);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .lens :global(button.trow:hover) {
    color: var(--fg-0);
    background: var(--bg-3);
  }
  .lens :global(.trow.on),
  .lens :global(button.trow.on:hover) {
    color: var(--fg-0);
    background: var(--tool-accent-soft, var(--accent-soft));
  }
  .lens :global(.trow .end) {
    margin-left: auto;
  }
  .lens :global(.swatch) {
    flex: none;
    width: var(--s-3);
    height: var(--s-3);
    border-radius: var(--r-sm);
    background: var(--tone, var(--fg-2));
  }
  .lens :global(.tags) {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
    margin: 0;
  }
  .lens :global(.tag) {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    max-width: 100%;
    min-height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-size: var(--fs-xs);
    overflow-wrap: anywhere;
    color: var(--fg-1);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-full);
  }
  .lens :global(.tag.on) {
    color: var(--fg-0);
    background: var(--tool-accent-soft, var(--accent-soft));
    border-color: var(--tool-line, var(--border-strong));
  }
  .lens :global(.tag.on svg) {
    color: var(--tool-accent, var(--accent));
  }
  .lens :global(.params) {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    margin: var(--s-2) 0 0;
    padding: 0;
    list-style: none;
  }
  .lens :global(.params li) {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .lens :global(.params label) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .lens :global(.prow) {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }
  /* The look of a field is global (global.css); here only its size. */
  .lens :global(.field),
  .lens :global(.prow input),
  .lens :global(.prow select) {
    flex: 1;
    min-width: 0;
    height: var(--control-h-sm);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .lens :global(.from) {
    font-size: var(--fs-xs);
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  .lens :global(.block) {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    max-height: 60vh;
    overflow: auto;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    line-height: var(--lh-code);
    white-space: pre;
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .lens :global(.hcard) {
    padding: var(--s-2) var(--s-3);
    background: var(--tool-wash, var(--bg-1));
    border: 1px solid var(--tool-line, var(--border));
    border-radius: var(--r-md);
  }
</style>
