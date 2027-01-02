<script lang="ts">
  import List from '@lucide/svelte/icons/list'
  import { cell, row, type Items } from './graph'
  import type { ReplayStep } from './run'
  import type { Now, State } from './state'
  import { stateLook } from './states'
  import { stateName } from './view'

  // A loop's items in its box: a grid of cells, or its failures by name.
  // One Tab stop; the arrow keys go from item to item.
  interface Props {
    step: ReplayStep
    list: Items
    by: Map<string, ReplayStep>
    states: Map<string, Now>
    picked: string | null
    hovered: string | null
    path?: Set<string>
    onhover: (id: string | null) => void
    onselect: (id: string) => void
    onall: () => void
  }

  let { step, list, by, states, picked, hovered, path, onhover, onselect, onall }: Props = $props()

  // Drawn again when an item's state changes, not in every frame: as one
  // string it is the same value until then.
  const key = $derived(list.ids.map((id) => states.get(id)!.state).join(' '))
  // An item that stays the same keeps its object, so only the others redraw.
  interface Item {
    id: string
    name: string
    state: State
  }
  let last = new Map<string, Item>()
  const drawn = $derived.by(() => {
    const at = key.split(' ') as State[]
    const all = list.ids.map((id, i) => {
      const was = last.get(id)
      return was?.state === at[i] ? was : { id, name: by.get(id)!.name, state: at[i] }
    })
    last = new Map(all.map((it) => [it.id, it]))
    return all
  })
  const bad = (s: State) => s === 'fail' || s === 'error'

  let box = $state<HTMLDivElement>()
  const stop = $derived(Math.max(0, picked === null ? 0 : list.ids.indexOf(picked)))
  function onkeydown(e: KeyboardEvent) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -list.cols, ArrowDown: list.cols }[e.key]
    if (by === undefined || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
    const all = [...box!.querySelectorAll('button')]
    all[all.indexOf(e.target as HTMLButtonElement) + by]?.focus({ preventScroll: true })
    e.preventDefault()
    e.stopPropagation()
  }
</script>

<div
  class="items {list.as}"
  role="toolbar"
  tabindex="-1"
  aria-label="{list.as === 'rows' ? 'Failed steps' : 'Steps'} of {step.name}"
  bind:this={box}
  style:grid-template-columns="repeat({list.cols}, {(list.as === 'cells' ? cell : row.w) - (list.as === 'cells' ? 2 : 4)}px)"
  {onkeydown}
>
  {#each drawn as { id, name, state }, i (id)}
    {@const look = stateLook[state]}
    <button
      type="button"
      class="item {state}"
      class:solid={bad(state)}
      class:sel={id === picked}
      class:hov={id === hovered}
      class:off={path && !path.has(id) && !bad(state)}
      style:--st={look.colour}
      tabindex={i === stop ? 0 : -1}
      aria-pressed={id === picked}
      aria-label="{name}: {stateName[state]}"
      title="{name}: {stateName[state]}"
      onpointerenter={() => onhover(id)}
      onpointerleave={() => onhover(null)}
      onclick={() => onselect(id)}
    >
      <look.icon size={12} />{#if list.as === 'rows'}<span>{name}</span>{/if}
    </button>
  {/each}
  {#if list.others}
    <button type="button" class="item idle" tabindex="-1" title="Show all {step.kids.length} of {step.name}" onclick={onall}><List size={12} /><span>{list.others} others, show all</span></button>
  {/if}
</div>

<style>
  .items {
    display: grid;
    justify-content: center;
    gap: 2px;
  }
  .rows {
    gap: 4px;
  }
  .item {
    display: grid;
    place-items: center;
    height: 22px;
    padding: 0;
    color: var(--st);
    background: color-mix(in srgb, var(--st) 16%, transparent);
    border: 1px solid color-mix(in srgb, var(--st) 60%, var(--border));
    border-radius: var(--r-sm);
    cursor: pointer;
  }
  .item.solid {
    color: var(--accent-fg);
    background: var(--st);
  }
  .item.idle {
    background: transparent;
    border-style: dashed;
  }
  .rows .item {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    height: 26px;
    padding: 0 var(--s-2);
    overflow: hidden;
    font-size: var(--fs-xs);
    white-space: nowrap;
    background: var(--bg-2);
    color: var(--st);
  }
  .rows .item :global(svg) {
    flex: none;
  }
  .rows span {
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--fg-0);
  }
  .item.hov {
    border-color: var(--fg-1);
  }
  .item.sel {
    border: 2px solid var(--fg-0);
  }
  .item.off {
    opacity: 0.35;
  }
</style>
