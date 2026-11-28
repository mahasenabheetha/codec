<script lang="ts">
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import { isAbort } from '../../lib/api/client'
  import { logGroups, type LogGroup } from '../../lib/api/logs'
  import { count, formatSpan, formatTime } from './format'
  import { prefs, useViewer } from './viewer.svelte'

  // The warnings and errors of the matching entries, grouped: messages
  // that differ only in numbers, IDs and quoted values are one group.
  interface Props {
    onjump: (i: number) => void
    onshow: () => void // after filtering to a group: show the entries
  }

  let { onjump, onshow }: Props = $props()
  const viewer = useViewer()

  let groups = $state.raw<LogGroup[] | null>(null)
  let error = $state<string | null>(null)
  $effect(() => {
    const q = { ...viewer.applied }
    void viewer.id
    const c = new AbortController()
    error = null
    viewer
      .withLog((id) => logGroups(id, q, c.signal))
      .then((r) => (groups = r.groups))
      .catch((e) => {
        if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
      })
    return () => c.abort()
  })

  const s = $derived(viewer.opened?.summary)
  const start = $derived(s?.from ? new Date(s.from).getTime() : 0)
  const peak = $derived(Math.max(1, ...(groups ?? []).map((g) => g.count)))
  const tone = (level: string) => (level === 'warn' ? 'warn' : 'err')
</script>

<div class="groups">
  {#if error}
    <ErrorNote message={error} />
  {:else if groups && !groups.length}
    <EmptyState icon={CircleCheck} title="No warnings or errors" description="Among the entries the query matches." />
  {:else if groups}
    <div class="head row"><span>Count</span><span>Level</span><span>Message</span><span>First – last</span><span></span></div>
    <div class="list">
      {#each groups as g (g.id)}
        <div class="row lv-{g.level}">
          <span class="n">
            <span class="num">{count(g.count)}</span>
            <span class="meter"><i style:width="{(g.count / peak) * 100}%"></i></span>
          </span>
          <span><Badge tone={tone(g.level)} solid={g.level === 'fatal'}>{g.level.toUpperCase()}</Badge></span>
          <button type="button" class="text" title="Go to the first one" onclick={() => onjump(g.first)}>{g.text}</button>
          <span class="when">
            {#if g.from}
              {formatTime(g.from, prefs.time.value, start, false)}{#if g.to && g.to !== g.from} – {formatTime(g.to, prefs.time.value, start, false)}
                <span class="muted">({formatSpan(new Date(g.to).getTime() - new Date(g.from).getTime())})</span>{/if}
            {/if}
            {#if g.sources > 1}<span class="muted"> · {g.sources} sources</span>{/if}
          </span>
          <Button
            size="sm"
            variant="ghost"
            tone="open"
            icon={ArrowRight}
            title="Show only this group's entries"
            onclick={() => {
              viewer.addTerm(`group:${g.id}`)
              onshow()
            }}>Show</Button
          >
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .groups {
    height: 100%;
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .row {
    display: grid;
    grid-template-columns: 96px 64px minmax(0, 1fr) minmax(120px, auto) auto;
    gap: var(--s-3);
    align-items: center;
    min-height: calc(var(--control-h) + var(--s-1));
    padding: 0 var(--s-4);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .row:not(.head):hover {
    background: var(--bg-3);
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
  .n {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .num {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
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
    background: var(--lv);
  }
  .lv-error,
  .lv-fatal {
    --lv: var(--err);
  }
  .lv-warn {
    --lv: var(--warn);
  }
  .text {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
  }
  .text:hover {
    text-decoration: underline;
  }
  .when {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-1);
    white-space: nowrap;
  }
  .muted {
    color: var(--fg-2);
  }
</style>
