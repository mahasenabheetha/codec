<script lang="ts">
  import type { Component } from 'svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Hourglass from '@lucide/svelte/icons/hourglass'
  import Info from '@lucide/svelte/icons/info'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import { logGroups, type LogGroup, type LogSummary } from '../../lib/api/logs'
  import { count, formatSpan, formatWhen } from './format'
  import { prefs, useViewer } from './viewer.svelte'

  // The log at a glance: how much, over how long, how bad, from where;
  // its first error, the errors that repeat most and the silences.
  interface Props {
    summary: LogSummary
    onjump: (i: number) => void
  }

  let { summary: s, onjump }: Props = $props()
  const viewer = useViewer()

  let groups = $state.raw<LogGroup[]>([])
  $effect(() => {
    if (!viewer.id || !s.groups) {
      groups = []
      return
    }
    viewer
      .withLog((id) => logGroups(id, { q: '' }))
      .then((r) => (groups = r.groups.slice(0, 3)))
      .catch(() => (groups = []))
  })

  type Tone = 'neutral' | 'err' | 'warn' | 'info'
  const span = $derived(s.from && s.to ? new Date(s.to).getTime() - new Date(s.from).getTime() : 0)
  const levelChips = $derived(
    (
      [
        ['fatal', 'fatal', 'fatal', 'err', CircleX],
        ['error', 'error', 'errors', 'err', CircleX],
        ['warn', 'warning', 'warnings', 'warn', TriangleAlert],
        ['info', 'info', 'info', 'info', Info],
        ['debug', 'debug', 'debug', 'neutral', undefined],
        ['trace', 'trace', 'trace', 'neutral', undefined],
      ] as [string, string, string, Tone, Component | undefined][]
    )
      .map(([lv, one, many, tone, icon]) => ({ lv, tone, icon, n: s.levels[lv] ?? 0, label: (s.levels[lv] ?? 0) === 1 ? one : many }))
      .filter((c) => c.n > 0),
  )
  const facts = $derived(
    [
      s.lines !== s.entries ? `${count(s.lines)} lines` : '',
      s.sources?.length ? `${s.sources.length} ${s.sources.length === 1 ? 'source' : 'sources'}` : '',
      Object.entries(s.formats)
        .sort((a, b) => b[1] - a[1])
        .map(([f, n]) => `${f} ${count(n)}`)
        .join(', '),
    ]
      .filter(Boolean)
      .join(' · '),
  )
  const serious = (lv: string) => lv === 'error' || lv === 'fatal'
</script>

<div class="overview">
  <div class="line">
    <b class="big">{count(s.entries)} entries</b>
    {#if s.from && s.to}
      <span class="range">{formatWhen(s.from, prefs.time.value)} → {formatWhen(s.to, prefs.time.value).slice(s.from.slice(0, 10) === s.to.slice(0, 10) ? 11 : 0)}</span>
      <Badge>{formatSpan(span)}</Badge>
    {/if}
  </div>
  {#if levelChips.length}
    <div class="line">
      {#each levelChips as c (c.lv)}
        <button type="button" class="level" title="Show {c.label} and worse" onclick={() => viewer.setLevel(c.lv)}>
          <Badge tone={c.tone} icon={c.icon} solid={c.lv === 'fatal'}>{count(c.n)} {c.label}</Badge>
        </button>
      {/each}
    </div>
  {/if}
  {#if facts}<p class="facts" title="How the lines were read">{facts}</p>{/if}
  {#if s.firstError >= 0 || groups.length || s.gaps?.length}
    <div class="line jumps">
      {#if s.firstError >= 0}
        <span class="err first"><Button size="sm" icon={ArrowRight} onclick={() => onjump(s.firstError)}>First error</Button></span>
      {/if}
      {#each groups as g (g.text)}
        <span class={serious(g.level) ? 'err' : 'warn'}>
          <Button size="sm" icon={serious(g.level) ? CircleX : TriangleAlert} title={`${g.text}\n${count(g.count)} times`} onclick={() => onjump(g.first)}>
            <span class="text">{g.text}</span> ×{count(g.count)}
          </Button>
        </span>
      {/each}
      {#each s.gaps ?? [] as gap (gap.after)}
        <span class="quiet">
          <Button size="sm" icon={Hourglass} title="Nothing was logged for {formatSpan(gap.seconds * 1000)}" onclick={() => onjump(gap.after)}>silent {formatSpan(gap.seconds * 1000)}</Button>
        </span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .overview {
    flex: 0 1 440px;
    min-width: 280px;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1) var(--s-2);
    min-width: 0;
  }
  .big {
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }
  .range {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .facts {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  /* A level's badge filters to it and worse. */
  .level {
    display: inline-flex;
    padding: 0;
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .level:hover :global(.badge) {
    box-shadow: inset 0 0 0 1px currentColor;
  }
  .jumps > span {
    display: inline-flex;
    min-width: 0;
    max-width: 100%;
  }
  .jumps :global(.btn) {
    max-width: 100%;
  }
  .err :global(svg) {
    color: var(--err);
  }
  .first :global(.btn) {
    color: var(--err);
  }
  .warn :global(svg) {
    color: var(--warn);
  }
  .quiet :global(svg) {
    color: var(--fg-2);
  }
  .text {
    display: inline-block;
    max-width: 150px;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: bottom;
    font-family: var(--font-mono);
  }
</style>
