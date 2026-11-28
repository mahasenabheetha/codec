<script lang="ts">
  import Badge from '../../lib/components/Badge.svelte'
  import type { TableColumn } from '../../lib/api/table'

  // A card per column: its type, the shape of its values (numbers and
  // dates in ten bins from the lowest to the highest, anything else its
  // commonest values, most first), and how much of it is filled. The
  // shape is drawn from the rows read, which may be the first part of a
  // long table; the counts are the whole table's.
  interface Props {
    columns: TableColumn[]
    rows: string[][]
    /** Each column's colour, as in the table's header. */
    hues: string[]
  }

  let { columns, rows, hues }: Props = $props()

  const BARS = 10

  function shape(c: number, col: TableColumn): number[] {
    const vals = rows.map((r) => (r[c] ?? '').trim()).filter((v) => v !== '')
    if (!vals.length) return []
    const scalar = col.type === 'integer' || col.type === 'number' ? Number : col.type === 'date' ? Date.parse : null
    if (scalar) {
      const xs = vals.map((v) => scalar(v)).filter((x) => Number.isFinite(x))
      if (xs.length) {
        let lo = xs[0]
        let hi = xs[0]
        for (const x of xs) [lo, hi] = [Math.min(lo, x), Math.max(hi, x)]
        const bins = new Array<number>(hi > lo ? BARS : 1).fill(0)
        for (const x of xs) bins[hi > lo ? Math.min(BARS - 1, Math.floor(((x - lo) / (hi - lo)) * BARS)) : 0]++
        return bins
      }
    }
    const n = new Map<string, number>()
    for (const v of vals) n.set(v, (n.get(v) ?? 0) + 1)
    return [...n.values()].sort((a, b) => b - a).slice(0, BARS)
  }

  const cards = $derived(
    columns.map((col, c) => {
      const bars = shape(c, col)
      const peak = bars.reduce((m, b) => Math.max(m, b), 1)
      const total = col.filled + col.empty
      return { col, hue: hues[c], bars: bars.map((b) => b / peak), filled: total ? col.filled / total : 0 }
    }),
  )
</script>

<div class="profile" role="list" aria-label="Columns">
  {#each cards as k, i (i)}
    <div class="card hued" role="listitem" style:--tool={k.hue}>
      <div class="head">
        <span class="name" title={k.col.name}>{k.col.name}</span>
        <Badge tone={k.col.type === 'empty' ? 'neutral' : 'accent'}>{k.col.type === 'empty' ? 'no values' : k.col.type}</Badge>
      </div>
      <div class="bars" aria-hidden="true">
        {#each k.bars as b, j (j)}<span style:height="{Math.max(6, b * 100)}%" style:opacity={0.45 + b * 0.55}></span>{/each}
      </div>
      <div class="meter" aria-hidden="true"><i style:width="{k.filled * 100}%"></i></div>
      <div class="facts">
        <span>{k.col.filled.toLocaleString()} filled</span>
        <span>{k.col.distinct.toLocaleString()}{k.col.distinctMore ? '+' : ''} distinct</span>
      </div>
    </div>
  {/each}
</div>

<style>
  .profile {
    flex: none;
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(150px, 1fr);
    gap: var(--s-2);
    padding: var(--s-3);
    overflow-x: auto;
    border-bottom: 1px solid var(--border);
  }
  .card {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .bars {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: var(--s-8);
  }
  .bars span {
    flex: 1;
    border-radius: var(--r-sm) var(--r-sm) 0 0;
    background: var(--tool-accent);
  }
  .meter {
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
  .facts {
    display: flex;
    justify-content: space-between;
    gap: var(--s-2);
    font-size: var(--fs-xs);
    color: var(--fg-2);
    white-space: nowrap;
  }
</style>
