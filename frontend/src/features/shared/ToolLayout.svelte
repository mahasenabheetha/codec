<script lang="ts" module>
  /** Context key for a work-tab strip that sub-tab pages show. */
  export const workTabsStripKey = Symbol('work-tabs-strip')
</script>

<script lang="ts">
  import { getContext, type Snippet } from 'svelte'
  import Columns2 from '@lucide/svelte/icons/columns-2'
  import Rows2 from '@lucide/svelte/icons/rows-2'
  import { hueVar, type ToolDef } from '../../lib/tools'
  import IconButton from '../../lib/components/IconButton.svelte'
  import PanelHeader from '../../lib/components/PanelHeader.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import { narrow } from '../../lib/stores/narrow.svelte'
  import { paneLayout } from './panes.svelte'

  // Standard tool page: the view's header (its tile, name, choices and
  // actions), then input and output panes, resizable, side by side or
  // one over the other (the button at the end of the header; remembered
  // per tool), or one column (body) for tools whose input is a line or a
  // small form. In a narrow window the panes stack and the controls take
  // a row of their own under the header, with the choice.
  interface Props {
    tool: ToolDef
    /** Under the name: what the tool does, or what is open in it. */
    meta?: Snippet
    controls?: Snippet
    actions?: Snippet
    input?: Snippet
    output?: Snippet
    body?: Snippet
    /** Work tabs (decision 97): the strip, between the header and the panes. */
    tabs?: Snippet
    /** A strip of options edge to edge under the tabs, when the header
     *  has no room for them. */
    bar?: Snippet
    /** What the tool read, at a glance, on the tool's wash, over the panes. */
    band?: Snippet
    /** The body edge to edge, for a tool that draws strips of its own. */
    flush?: boolean
  }

  let { tool, meta, controls, actions: own_actions, input, output, body, tabs: own, bar, band, flush = false }: Props = $props()
  // A tool whose sub-tabs sit inside work tabs (JSON & YAML) gives the
  // strip through context, so every sub-tab's page shows it.
  const tabs = $derived(own ?? getContext<Snippet | undefined>(workTabsStripKey))

  // Side by side needs this much room (SplitPane's own default).
  const ROOM = 760
  let width = $state(0)
  const split = $derived(!body && !!input && !!output)
  const choice = $derived(paneLayout.of(tool.id))
  const autoStacked = $derived(narrow.current || (width > 0 && width < ROOM))
  const stacked = $derived(choice === 'column' || (choice === 'auto' && autoStacked))
  // Stored as auto when auto already gives that layout, so it follows
  // the window again later.
  const choose = (s: boolean) => paneLayout.set(tool.id, s === autoStacked ? 'auto' : s ? 'column' : 'row')
</script>

{#snippet actions()}
  {#if own_actions}{@render own_actions()}{/if}
  {#if split && !narrow.current}
    <IconButton
      icon={stacked ? Columns2 : Rows2}
      label={stacked ? 'Input beside output' : 'Input over output'}
      box
      onclick={() => choose(!stacked)}
    />
  {/if}
{/snippet}

<div class="tool hued" style:--tool={hueVar(tool.hue)}>
  <PanelHeader
    icon={tool.icon}
    title={tool.title}
    {meta}
    controls={controls && !narrow.current ? controls : undefined}
    actions={own_actions || (split && !narrow.current) ? actions : undefined}
  />
  {#if narrow.current && (controls || split)}
    <div class="second">
      {#if controls}<div class="controls">{@render controls()}</div>{/if}
      {#if split}
        <span class="layout">
          <SegmentedControl
            soft
            label="Layout"
            value={stacked ? 'column' : 'row'}
            options={[
              { value: 'row', label: 'Beside', icon: Columns2, title: 'Input beside output' },
              { value: 'column', label: 'Stacked', icon: Rows2, title: 'Input over output' },
            ]}
            onchange={(v) => choose(v === 'column')}
          />
        </span>
      {/if}
    </div>
  {/if}
  {#if tabs}<div class="tabs">{@render tabs()}</div>{/if}
  {#if bar}<div class="bar">{@render bar()}</div>{/if}
  {#if band}<div class="band">{@render band()}</div>{/if}
  {#if body}
    <div class="body single" class:flush>{@render body()}</div>
  {:else if input && output}
    <div class="body" class:flush bind:clientWidth={width}>
      <SplitPane id={tool.id} direction={stacked ? 'column' : 'row'} first={input} second={output} />
    </div>
  {/if}
</div>

<style>
  .tool {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  /* Narrow: the controls and the layout choice on a row of their own,
     under the header. */
  .second {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2) var(--s-4);
    min-width: 0;
    padding: var(--s-2) var(--s-4);
    background: var(--bg-1);
    border-bottom: 1px solid var(--border);
  }
  .layout {
    margin-left: auto;
  }
  /* The work tabs edge to edge, the current one raised from the strip. */
  .tabs {
    flex: none;
    padding: var(--s-1) var(--s-4) 0;
    background: var(--bg-1);
    box-shadow: inset 0 -1px 0 var(--border);
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
    min-width: 0;
    padding: var(--s-2) var(--s-4);
    background: var(--bg-1);
    border-bottom: 1px solid var(--border);
  }
  .band {
    flex: none;
    min-width: 0;
    container-type: inline-size;
    padding: var(--s-3) var(--s-4);
    background: var(--tool-wash);
    border-bottom: 1px solid var(--border);
  }
  .body {
    flex: 1;
    min-height: 0;
    padding: var(--s-3) var(--s-4) var(--s-4);
  }
  /* One column: the page scrolls; content keeps a readable width. */
  .body.single {
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  .body.flush {
    padding: 0;
    overflow: hidden;
  }
</style>
