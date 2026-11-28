<script lang="ts">
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import ChartColumn from '@lucide/svelte/icons/chart-column'
  import Columns3 from '@lucide/svelte/icons/columns-3'
  import FunnelX from '@lucide/svelte/icons/funnel-x'
  import Tag from '@lucide/svelte/icons/tag'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import SearchInput from '../../lib/components/SearchInput.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { isAbort } from '../../lib/api/client'
  import { logFields, type FieldStat } from '../../lib/api/logs'
  import { hueVar, type Hue } from '../../lib/tools'
  import { fieldKind, type FieldKind } from './fieldkind'
  import { count } from './format'
  import { nameable, term } from './terms'
  import { prefs, useViewer } from './viewer.svelte'

  // Every field of the matching entries, with how often it is there and
  // how many values it takes; the one picked shows its most common
  // values (a click filters to one) and for numbers the range, mean,
  // median and 95th percentile.
  interface Props {
    onshow: () => void
  }

  let { onshow }: Props = $props()
  const viewer = useViewer()

  let fields = $state.raw<FieldStat[] | null>(null)
  let total = $state(0)
  let error = $state<string | null>(null)
  let filter = $state('')
  let which = $state<'all' | 'shown'>('all')
  let picked = $state<string | null>(null)
  $effect(() => {
    const q = { ...viewer.applied }
    void viewer.id
    const c = new AbortController()
    error = null
    viewer
      .withLog((id) => logFields(id, { ...q, top: 8 }, c.signal))
      .then((r) => {
        fields = r.fields
        total = r.total
      })
      .catch((e) => {
        if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
      })
    return () => c.abort()
  })

  const shown = $derived(
    (fields ?? []).filter(
      (f) => f.key.toLowerCase().includes(filter.trim().toLowerCase()) && (which === 'all' || prefs.columns.value.includes(f.key)),
    ),
  )
  // The picked field while the list still has it, else the list's first.
  const field = $derived((fields ?? []).find((f) => f.key === picked) ?? shown[0] ?? null)
  const num = (n: number) => (Number.isInteger(n) ? count(n) : n.toPrecision(4).replace(/\.?0+$/, ''))
  const filled = (f: FieldStat) => Math.round((f.count / Math.max(total, 1)) * 100)
  const kindHue: Record<FieldKind, Hue | null> = { string: 'indigo', number: 'peach', time: 'cyan', id: 'orchid', bool: 'pink', text: null }

  function only(key: string, value: string, hide = false) {
    viewer.addTerm(term(key, value, hide))
    if (!hide) onshow()
  }
</script>

{#snippet kind(f: FieldStat)}
  {@const k = fieldKind(f)}
  {@const h = kindHue[k]}
  <span class="kind" class:hued={!!h} style:--tool={h ? hueVar(h) : null}><Badge tone={h ? 'accent' : 'neutral'}>{k}</Badge></span>
{/snippet}

<div class="fields">
  <section class="pane list-pane">
    <div class="pane-h">
      <div class="search"><SearchInput bind:value={filter} placeholder="Find a field" /></div>
      <SegmentedControl
        soft
        label="Which fields"
        options={[
          { value: 'all', label: 'All' },
          { value: 'shown', label: 'Shown', title: 'The fields shown as columns' },
        ]}
        bind:value={which}
      />
    </div>
    <div class="row head"><span>Field</span><span>Type</span><span>Filled</span><span class="r">Distinct</span></div>
    {#if error}
      <ErrorNote message={error} />
    {:else if !fields}
      <p class="muted pad">Reading fields…</p>
    {:else if !fields.length}
      <p class="muted pad">These entries have no fields, only text.</p>
    {:else if !shown.length}
      <p class="muted pad">{which === 'shown' ? 'No field is shown as a column.' : 'No field has that in its name.'}</p>
    {:else}
      <div class="list">
        {#each shown as f (f.key)}
          <button type="button" class="row" class:on={field?.key === f.key} aria-pressed={field?.key === f.key} onclick={() => (picked = f.key)}>
            <span class="key">{f.key}</span>
            {@render kind(f)}
            <span class="filled"><span class="meter"><i style:width="{filled(f)}%"></i></span><span class="pct">{filled(f)}%</span></span>
            <span class="r num">{count(f.distinct)}{f.more ? '+' : ''}</span>
          </button>
        {/each}
      </div>
    {/if}
  </section>

  <div class="detail">
    {#if field}
      <section class="pane top">
        <div class="pane-h tall">
          <Tile icon={Tag} />
          <div class="title">
            <span class="name">{field.key}</span>
            <span class="facts">{fieldKind(field)} · in {count(field.count)} of {count(total)} entries · {count(field.distinct)}{field.more ? '+' : ''} {field.distinct === 1 ? 'value' : 'values'}</span>
          </div>
          <span class="spacer"></span>
          {#if field.key !== 'source' && nameable(field.key)}
            {@const on = prefs.columns.value.includes(field.key)}
            <Button size="sm" tone="add" icon={Columns3} aria-pressed={on} onclick={() => viewer.toggleColumn(field!.key)}>{on ? 'Remove the column' : 'Add as column'}</Button>
          {/if}
        </div>
        <div class="pane-b">
          <span class="cap">Values</span>
          {#if field.long}
            <p class="muted">Long text (stack traces, statements): values aren't counted.</p>
          {:else}
            {#each field.top ?? [] as v (v.value)}
              <div class="value">
                <button type="button" class="val" title="Only entries with this value" onclick={() => only(field!.key, v.value)}>{v.value === '' ? '(empty)' : v.value}</button>
                <span class="bar"><i style:width="{(v.count / Math.max(field.count, 1)) * 100}%"></i></span>
                <span class="num r">{count(v.count)}</span>
                <span class="pct">{Math.round((v.count / Math.max(field.count, 1)) * 100)}%</span>
                <button type="button" class="hide" title="Hide entries with this value" aria-label="Hide this" onclick={() => only(field!.key, v.value, true)}><FunnelX size={12} /></button>
              </div>
            {/each}
            {#if field.more || field.distinct > (field.top?.length ?? 0)}
              <p class="muted">The most common {field.top?.length ?? 0} of {count(field.distinct)}{field.more ? '+' : ''}.</p>
            {/if}
            <p class="hint">Click a value to filter the entries to it</p>
          {/if}
        </div>
      </section>
      {#if field.num}
        <section class="pane hued" style:--tool={hueVar('cyan')}>
          <div class="pane-h">
            <Tile icon={ChartColumn} size="sm" />
            <span class="name">{field.key}</span>
            <span class="facts">numbers · {count(field.count)} values</span>
            <span class="spacer"></span>
            <span class="stats">
              <Badge>min {num(field.num.min)}</Badge>
              <Badge>p50 {num(field.num.median)}</Badge>
              <Badge>p95 {num(field.num.p95)}</Badge>
              <Badge>max {num(field.num.max)}</Badge>
              <Badge>mean {num(field.num.mean)}</Badge>
            </span>
          </div>
        </section>
      {/if}
    {/if}
  </div>
</div>

<style>
  .fields {
    height: 100%;
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3);
    min-height: 0;
    overflow: auto;
  }
  .pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .pane.top {
    border-top: 3px solid var(--tool-accent);
  }
  .list-pane {
    flex: 0 1 470px;
    min-width: 320px;
    max-height: 100%;
  }
  .detail {
    flex: 1 1 360px;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-width: 0;
  }
  .pane-h {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + var(--s-2));
    padding: 0 var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .pane-h.tall {
    min-height: calc(var(--control-h) + var(--s-5));
    gap: var(--s-3);
  }
  .search {
    flex: 1;
    min-width: 0;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 70px 96px 64px;
    gap: var(--s-2);
    align-items: center;
    width: 100%;
    min-height: var(--control-h);
    padding: 0 var(--s-3);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    border-bottom: 1px solid var(--border);
    border-radius: 0;
  }
  button.row:hover {
    background: var(--bg-3);
  }
  .row.on {
    background: var(--tool-accent-soft);
    box-shadow: inset 2px 0 0 var(--tool-accent);
  }
  .head {
    min-height: 0;
    padding-block: var(--s-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .r {
    text-align: right;
  }
  .key,
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
  }
  .kind {
    display: inline-flex;
  }
  .filled {
    display: flex;
    align-items: center;
    gap: var(--s-1);
  }
  .meter {
    flex: 1;
    height: var(--s-1);
    border-radius: var(--r-full);
    background: var(--bg-4);
    overflow: hidden;
  }
  .meter i {
    display: block;
    height: 100%;
    border-radius: var(--r-full);
    background: var(--tool-accent);
  }
  .pct {
    min-width: 3.5ch;
    font-size: var(--fs-xs);
    text-align: right;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
  .num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }
  .title {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  .facts {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .spacer {
    flex: 1;
  }
  .pane-b {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .value {
    display: grid;
    grid-template-columns: minmax(64px, 30%) minmax(48px, 1fr) auto 4ch 24px;
    gap: var(--s-2) var(--s-3);
    align-items: center;
  }
  .val {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    text-align: left;
    color: var(--tool-ink);
    background: none;
    border: none;
  }
  .val:hover {
    text-decoration: underline;
  }
  .bar {
    height: calc(var(--control-h-sm) - 6px);
    background: var(--bg-3);
    border-radius: var(--r-sm);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--tool-accent);
    border-radius: var(--r-sm);
  }
  .hide {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    color: var(--fg-2);
    background: none;
    border: none;
    border-radius: var(--r-sm);
    opacity: 0;
  }
  .value:hover .hide,
  .hide:focus-visible {
    opacity: 1;
  }
  .hide:hover {
    color: var(--fg-0);
    background: var(--bg-4);
  }
  .stats {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .muted,
  .hint {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .hint {
    text-align: right;
  }
  .pad {
    padding: var(--s-3);
  }
</style>
