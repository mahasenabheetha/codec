<script module lang="ts">
  import { copyText } from '../../lib/utils/clipboard'
  import { count, formatStamp } from './format'
  import { maskSecrets } from './mask'
  import { prefs, sourceName, type LogViewer, type Pin as PinT } from './viewer.svelte'

  const fileOf = (v: LogViewer, p: PinT) => {
    const files = v.opened?.files ?? []
    return files.length > 1 ? files[p.row.file]?.name : undefined
  }

  // The pins as a short report for a ticket or a chat, in log order,
  // each with its note.
  function report(v: LogViewer, md: boolean): string {
    const mode = prefs.time.value === 'utc' ? 'utc' : 'local'
    const head = `Pins from ${v.sources.map(sourceName).join(', ')} (${count(v.opened?.summary.entries ?? 0)} entries)`
    const out = [md ? `### ${head}` : head, '']
    v.pins.forEach((p, k) => {
      const r = p.row
      const where = [r.source, fileOf(v, p) && `${fileOf(v, p)}:${r.line}`].filter(Boolean).join(' · ')
      const msg = r.message || r.error || ''
      if (md) {
        out.push(`${k + 1}. **${formatStamp(r.time, mode) || 'no time'}** \`${(r.level || '-').toUpperCase()}\`${where ? ` *${where}*` : ''}`)
        out.push(...msg.split('\n').map((l) => `   ${l ? '> ' + l : '>'}`))
        if (p.note.trim()) out.push(`   - Note: ${p.note.trim()}`)
      } else {
        out.push(`${k + 1}. ${formatStamp(r.time, mode) || 'no time'}  ${(r.level || '-').toUpperCase()}${where ? `  ${where}` : ''}`)
        out.push(...msg.split('\n').map((l) => `   ${l}`))
        if (p.note.trim()) out.push(`   Note: ${p.note.trim()}`)
      }
      out.push('')
    })
    return out.join('\n').trimEnd() + '\n'
  }

  /** Copies the pins as text or Markdown, secrets masked. */
  export function copyPins(v: LogViewer, md: boolean) {
    const m = maskSecrets(report(v, md))
    copyText(m.text, `Pins${md ? ' as Markdown' : ''}${m.masked ? ` (${m.masked} secret${m.masked === 1 ? '' : 's'} masked)` : ''}`)
  }
</script>

<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import Pin from '@lucide/svelte/icons/pin'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { Histogram } from '../../lib/api/logs'
  import { hueVar, type Hue } from '../../lib/tools'
  import { formatTime } from './format'
  import { useViewer } from './viewer.svelte'

  // The entries pinned while investigating, in log order, each with a
  // note; copied as a short report for a ticket or a chat, secrets
  // masked. Kept in the tab's memory only. Over them, where they sit in
  // the run: the log's volume over time, its errors and warnings
  // marked, with a mark for each pin.
  interface Props {
    onjump: (i: number) => void
    histogram?: Histogram | null // the whole log's, before any time range
  }

  let { onjump, histogram }: Props = $props()
  const viewer = useViewer()

  const s = $derived(viewer.opened?.summary)
  const start = $derived(s?.from ? new Date(s.from).getTime() : 0)
  const first = (m: string) => m.split('\n').slice(0, 4).join('\n')
  const pinHues: Hue[] = ['indigo', 'peach', 'pink', 'violet', 'cyan', 'orchid']
  const levelBadge: Record<string, 'err' | 'warn' | 'info' | 'neutral'> = { fatal: 'err', error: 'err', warn: 'warn', info: 'info' }

  // The run's span on the track: the histogram's buckets end to end.
  const from = $derived(histogram?.from ? new Date(histogram.from).getTime() : 0)
  const span = $derived(histogram && from ? histogram.buckets.length * histogram.stepMs : 0)
  const days = $derived(span > 86_400_000)
  const density = $derived.by(() => {
    if (!histogram || !span) return []
    const sums = histogram.buckets.map((b) => b.reduce((a, n) => a + n, 0))
    const peak = Math.max(1, ...sums)
    return histogram.buckets.map((b, k) => ({
      tone: b[5] + b[6] > 0 ? 'var(--err)' : b[4] > 0 ? 'var(--warn)' : 'var(--tool-accent)',
      opacity: sums[k] ? 0.25 + (0.75 * sums[k]) / peak : 0,
    }))
  })
  const ticks = $derived(span ? [0, 0.25, 0.5, 0.75, 1].map((k) => formatTime(new Date(from + k * span).toISOString(), prefs.time.value, start, days)) : [])
  const at = (time?: string) => {
    if (!time || !span) return null
    const k = (new Date(time).getTime() - from) / span
    return k >= 0 && k <= 1 ? k * 100 : null
  }
  // What the pin carries beside its message: its step, its place in a
  // file of several, and the columns shown.
  const facts = (p: PinT) => [
    ...(p.row.step ? [`step: ${p.row.step}`] : []),
    ...(fileOf(viewer, p) ? [`${fileOf(viewer, p)}:${p.row.line}`] : []),
    ...Object.entries(p.row.cols ?? {})
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`),
  ]
</script>

<div class="pins">
  {#if !viewer.pins.length}
    <EmptyState
      icon={Pin}
      title="No pins yet"
      description="Pin the entries that matter while you investigate — P on the selected row, the pin on a row, or Pin in the entry — then add a note to each and copy them as a report. [ and ] go from pin to pin."
    />
  {:else}
    {#if density.length}
      <section class="where">
        <div class="where-h"><span class="cap">Where the pins sit in the run</span><span class="spacer"></span><span class="hint">Click a pin to jump to it</span></div>
        <div class="track-box">
          <div class="track">
            {#each density as d, k (k)}<span style:background={d.tone} style:opacity={d.opacity}></span>{/each}
          </div>
          {#each viewer.pins as p, k (p.i)}
            {@const x = at(p.row.time)}
            {#if x !== null}
              <button
                type="button"
                class="mark hued"
                style:--tool={hueVar(pinHues[k % pinHues.length])}
                style:left="{x}%"
                title="{formatTime(p.row.time, prefs.time.value, start, days)} · {first(p.row.message || p.row.error || '').split('\n')[0]}"
                aria-label="Pin at {formatTime(p.row.time, prefs.time.value, start, days)}"
                onclick={() => onjump(p.i)}
              >
                <Tile icon={Pin} size="sm" solid />
                <i></i>
              </button>
            {/if}
          {/each}
        </div>
        <div class="axis">{#each ticks as t, k (k)}<span>{t}</span>{/each}</div>
      </section>
    {/if}
    <ol class="list">
      {#each viewer.pins as p, k (p.i)}
        <li class="hued" style:--tool={hueVar(pinHues[k % pinHues.length])}>
          <div class="line">
            <Tile icon={Pin} size="sm" />
            {#if p.row.level}<Badge tone={levelBadge[p.row.level] ?? 'neutral'} solid>{p.row.level.toUpperCase()}</Badge>{/if}
            <span class="time">{formatTime(p.row.time, prefs.time.value, start, days)}</span>
            {#if p.row.source}<span class="src">· {p.row.source}</span>{/if}
            <span class="spacer"></span>
            <Button size="sm" icon={ArrowRight} title="Show it in the entries" onclick={() => onjump(p.i)}>Jump to it</Button>
            <IconButton icon={X} label="Unpin" onclick={() => viewer.togglePin(p.i)} />
          </div>
          <p class="msg">{first(p.row.message || p.row.error || '')}</p>
          {#if facts(p).length}
            <div class="facts">{#each facts(p) as f, i (i)}<Badge mono>{f}</Badge>{/each}</div>
          {/if}
          <label class="note">
            <span>Note</span>
            <input
              value={p.note}
              placeholder="Add a note…"
              oninput={(e) => viewer.setNote(p.i, (e.currentTarget as HTMLInputElement).value)}
            />
          </label>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .pins {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-height: 0;
    overflow: auto;
  }
  .where {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .where-h {
    display: flex;
    align-items: center;
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .hint {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .spacer {
    flex: 1;
  }
  .track-box {
    position: relative;
    height: calc(var(--control-h) + var(--s-6));
  }
  .track {
    position: absolute;
    inset: auto 0 var(--s-4) 0;
    display: flex;
    height: var(--s-2);
    overflow: hidden;
    background: var(--bg-3);
    border-radius: var(--r-full);
  }
  .track span {
    flex: 1;
  }
  .mark {
    position: absolute;
    top: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0;
    background: none;
    border: none;
    transform: translateX(-50%);
  }
  .mark :global(.tile) {
    border-radius: var(--r-full);
  }
  .mark i {
    display: block;
    width: 2px;
    height: var(--s-3);
    background: var(--tool-accent);
  }
  .mark:hover :global(.tile),
  .mark:focus-visible :global(.tile) {
    box-shadow: 0 0 0 2px var(--bg-2), 0 0 0 4px var(--tool-accent);
  }
  .axis {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
    gap: var(--s-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-width: 0;
    padding: var(--s-3) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-width: 0;
  }
  .time {
    flex: none;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .src {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .msg {
    margin: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    line-height: var(--lh-code);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .note {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .note span {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .note input {
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
  }
</style>
