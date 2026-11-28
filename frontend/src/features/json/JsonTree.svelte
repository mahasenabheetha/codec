<script lang="ts" module>
  import type { Hue } from '../../lib/tools'

  // Each type in a colour of its own, as in the tree's badges.
  export const typeHue: Record<string, Hue | null> = { object: 'indigo', array: 'violet', string: 'lime', number: 'peach', boolean: 'orchid', null: null }
</script>

<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right'
  import Copy from '@lucide/svelte/icons/copy'
  import Badge from '../../lib/components/Badge.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { hueVar } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { untrack } from 'svelte'
  import JsonTree from './JsonTree.svelte'

  // One node of the JSON tree, and its children when open: the key, its
  // type, a preview or count; a click picks it, and the picked one shows
  // its path (jq style) to copy. Big arrays and objects show their first
  // PAGE children, then "more".
  interface Props {
    value: unknown
    name?: string
    path?: string
    depth?: number
    /** Open every level (Open everything); else only the top one. */
    all?: boolean
    /** The path of the node picked in the whole tree. */
    picked: string
    onpick: (path: string) => void
  }

  let { value, name, path = '.', depth = 0, all = false, picked, onpick }: Props = $props()
  let expanded = $state(untrack(() => all || depth < 1))
  const PAGE = 200
  let shown = $state(PAGE)

  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
  const kids = $derived<[string, unknown, string][]>(
    Array.isArray(value)
      ? value.map((v, i) => [String(i), v, `${path === '.' ? '' : path}[${i}]`])
      : isObj(value)
        ? Object.entries(value).map(([k, v]) => [k, v, `${path === '.' ? '' : path}${/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? '.' + k : `[${JSON.stringify(k)}]`}`])
        : [],
  )
  const container = $derived(Array.isArray(value) || isObj(value))
  const kind = $derived(value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)
  const hue = $derived(typeHue[kind] ?? null)
  const preview = $derived.by(() => {
    if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? 'item' : 'items'}`
    if (isObj(value)) {
      const n = Object.keys(value).length
      return `${n} ${n === 1 ? 'key' : 'keys'}`
    }
    return JSON.stringify(value)
  })
  const on = $derived(picked === path)
</script>

<div class="node">
  <div class="row" class:on style:padding-left="{depth * 18 + 4}px">
    {#if container}
      <button type="button" class="twist" class:open={expanded} aria-expanded={expanded} aria-label={expanded ? 'Fold' : 'Unfold'} onclick={() => (expanded = !expanded)}>
        <ChevronRight size={14} />
      </button>
    {:else}
      <span class="twist-space"></span>
    {/if}
    <button type="button" class="pick" aria-pressed={on} title="Pick {path}" onclick={() => onpick(path)}>
      <span class="key">{name ?? '(root)'}</span>
      <span class="type hued" style:--tool={hue ? hueVar(hue) : undefined}><Badge tone={hue ? 'accent' : 'neutral'}>{kind === 'boolean' ? 'bool' : kind}</Badge></span>
      <span class="val {kind}" class:count={container}>{preview}</span>
    </button>
    {#if on}
      <span class="path">{path}</span>
      <IconButton icon={Copy} tone="copy" label="Copy the path {path}" size="sm" onclick={() => copyText(path, 'Path')} />
    {/if}
  </div>
  {#if container && expanded}
    {#each kids.slice(0, shown) as [k, v, p] (p)}
      <JsonTree value={v} name={k} path={p} depth={depth + 1} {all} {picked} {onpick} />
    {/each}
    {#if kids.length > shown}
      <button type="button" class="more" style:margin-left="{(depth + 1) * 18 + 26}px" onclick={() => (shown += PAGE)}>
        Show {Math.min(PAGE, kids.length - shown)} more of {kids.length - shown}
      </button>
    {/if}
  {/if}
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-height: var(--control-h-sm);
    margin-bottom: 1px;
    padding-right: var(--s-1);
    border-radius: var(--r-md);
  }
  .row:hover {
    background: var(--bg-3);
  }
  .row.on {
    background: var(--tool-accent-soft);
    box-shadow: inset 0 0 0 1px var(--tool-line);
  }
  .twist,
  .twist-space {
    display: grid;
    place-items: center;
    flex: none;
    width: 18px;
    height: 18px;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
  }
  .twist :global(svg) {
    transition: transform var(--dur) var(--ease);
  }
  .twist.open :global(svg) {
    transform: rotate(90deg);
  }
  .pick {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: var(--control-h-sm);
    padding: 0 var(--s-1);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    text-align: left;
    background: none;
    border: none;
  }
  .key {
    flex: none;
    color: var(--syn-key);
  }
  .type {
    display: contents;
  }
  .val {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .val.string {
    color: var(--syn-string);
  }
  .val.number {
    color: var(--syn-number);
  }
  .val.boolean,
  .val.null {
    color: var(--syn-bool);
  }
  .val.count {
    color: var(--fg-2);
  }
  .path {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .more {
    padding: 2px var(--s-2);
    font-size: var(--fs-sm);
    color: var(--tool-accent, var(--accent));
    background: none;
    border: none;
  }
</style>
