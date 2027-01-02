<script lang="ts">
  import { tick, untrack } from 'svelte'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Copy from '@lucide/svelte/icons/copy'
  import Info from '@lucide/svelte/icons/info'
  import Maximize2 from '@lucide/svelte/icons/maximize-2'
  import Minimize2 from '@lucide/svelte/icons/minimize-2'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import VirtualList from '../../lib/components/VirtualList.svelte'
  import { copyText } from '../../lib/utils/clipboard'
  import type { Player } from './player.svelte'
  import type { ReplayStep, ReplayTry } from './run'
  import { stateLook } from './states'
  import { clock, logRows, stateName, type TryLog } from './view'

  // What a step had logged by the playhead, try by try, kept at its
  // newest entry unless it is scrolled back.
  interface Props {
    step: ReplayStep
    player: Player
    read: (t: ReplayTry) => Promise<TryLog>
    onshow: (tries: ReplayTry[]) => void
    /** From the log alone: pods, with nothing said of how they ended. */
    estimated: boolean
  }

  let { step, player, read, onshow, estimated }: Props = $props()

  const sources = $derived([...new Set(step.tries.flatMap((t) => t.sources))])
  const key = $derived(JSON.stringify([step.id, ...sources]))
  const inLog = $derived(step.tries.some((t) => t.sources.length || t.logStep))

  let loaded = $state.raw<{ key: string; logs: TryLog[] } | null>(null)
  let error = $state('')
  $effect(() => {
    const k = key
    const tries = step.tries
    const get = read
    let gone = false
    error = ''
    // While playing, steps can come and go faster than they are read.
    const timer = setTimeout(
      () =>
        Promise.all(tries.map(get)).then(
          (logs) => !gone && (loaded = { key: k, logs }),
          (e) => !gone && (error = e instanceof Error ? e.message : String(e)),
        ),
      untrack(() => player.playing) ? 120 : 0,
    )
    return () => {
      gone = true
      clearTimeout(timer)
    }
  })

  const ready = $derived(loaded?.key === key ? loaded.logs : null)
  const all = $derived(ready ? logRows(step, ready) : [])
  // The rows change only when one comes or goes, not with every frame.
  const n = $derived(all.reduce((c, r) => c + (r.at <= player.t ? 1 : 0), 0))
  const rows = $derived.by(() => {
    void n
    const t = untrack(() => player.t)
    return all.filter((r) => r.at <= t)
  })
  const entries = $derived(rows.reduce((c, r) => c + (r.kind === 'line' ? 1 : r.kind === 'cut' ? r.n : 0), 0))

  let box = $state<HTMLDivElement>()
  let list = $state<VirtualList>()
  let stick = true
  $effect(() => {
    void key
    stick = true
  })
  $effect(() => {
    const last = rows.length - 1
    if (!stick || last < 0) return
    tick().then(() => list?.scrollToIndex(last))
  })

  const tryState = (t: ReplayTry) =>
    estimated ? (player.t < t.end! ? 'logging' : t.errors ? 'logerr' : 'logged') : t.end !== undefined && player.t >= t.end ? (t.ok ? 'ok' : t.phase === 'Error' ? 'error' : 'fail') : t.phase === 'Pending' || (t.first !== undefined && player.t < t.first) ? 'wait' : 'run'
  const levelIcon = (l: string) => (l === 'error' || l === 'fatal' ? CircleX : l === 'warn' ? TriangleAlert : Info)
</script>

<div class="log">
  <div class="top">
    <b>Log</b>
    <span class="muted">{ready ? `${entries.toLocaleString('en-US')} ${entries === 1 ? 'entry' : 'entries'} up to ${clock(player.t)}` : ''}</span>
    <span class="spacer"></span>
    {#if inLog}<Button size="sm" variant="ghost" tone="open" icon={ArrowRight} title="Show this step's entries in the log" onclick={() => onshow(step.tries)}>Show in log</Button>{/if}
    <IconButton size="sm" icon={player.big ? Minimize2 : Maximize2} label={player.big ? 'Back to normal size' : 'Enlarge the log'} shortcut="L" aria-pressed={player.big} onclick={() => (player.big = !player.big)} />
  </div>
  <!-- A scrolling box takes the focus, so it scrolls by keyboard. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    class="lines"
    tabindex="0"
    role="log"
    aria-live="off"
    aria-label="Log of {step.name}, up to the playhead"
    bind:this={box}
    onscroll={() => box && (stick = box.scrollHeight - box.scrollTop - box.clientHeight < 24)}
  >
    {#if error}
      <p class="none">Couldn't read the log: {error}</p>
    {:else if !ready}
      <p class="none">Reading the log…</p>
    {:else if !all.some((r) => r.kind === 'line')}
      <p class="none">The log has no entries of this step.</p>
    {:else if !entries}
      <p class="none">Nothing logged yet.</p>
    {/if}
    {#if rows.length}
      <VirtualList bind:this={list} count={rows.length} estimate={22}>
        {#snippet row(i)}
          {@const r = rows[i]}
          {#if r?.kind === 'line'}
            {@const Icon = levelIcon(r.line.level)}
            <div class="line {r.line.level}" class:now={i === rows.length - 1}>
              <span class="at">{clock(r.at)}</span><Icon size={12} /><span class="text" title={r.line.text}>{r.line.text}</span>
            </div>
          {:else if r?.kind === 'try'}
            {@const t = step.tries[r.try]}
            {@const st = tryState(t)}
            {@const look = stateLook[st]}
            <div class="try" style:--st={look.colour}>
              <look.icon size={13} /><b>{estimated ? `Pod ${r.try + 1}:` : `Try ${r.try + 1}`} {stateName[st].toLowerCase()}{(st === 'fail' || st === 'error') && t.exitCode ? `, exit code ${t.exitCode}` : ''}</b>
              <span class="muted">{clock(t.start)} to {t.end !== undefined && player.t >= t.end ? clock(t.end) : 'now'}</span>
            </div>
          {:else if r?.kind === 'message'}
            {@const text = step.tries[r.try].message ?? ''}
            <div class="try message">
              <span class="text" title={text}>{text}</span>
              <IconButton size="sm" icon={Copy} label="Copy this try's message" tone="copy" onclick={() => copyText(text, 'The message')} />
            </div>
          {:else if r?.kind === 'cut'}
            <div class="line"><span></span><span></span><span class="muted">{r.n.toLocaleString('en-US')} earlier entries: Show in log has them</span></div>
          {/if}
        {/snippet}
      </VirtualList>
    {/if}
  </div>
</div>

<style>
  .log {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .top {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: 36px;
    padding: 0 var(--s-2) 0 var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .top > * {
    flex: none;
  }
  .top .muted {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .spacer {
    flex: 1;
  }
  .muted {
    color: var(--fg-1);
  }
  .lines {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: var(--s-1) 0;
    font-size: var(--fs-sm);
    background: var(--bg-1);
  }
  .lines:focus-visible {
    outline: none;
    box-shadow: inset var(--focus-ring);
  }
  .none {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    color: var(--fg-1);
  }
  .line {
    display: grid;
    grid-template-columns: minmax(36px, auto) 14px minmax(0, 1fr);
    align-items: center;
    gap: var(--s-2);
    height: 22px;
    padding: 0 var(--s-3);
    font-family: var(--font-mono);
    color: var(--fg-0);
  }
  .line :global(svg) {
    color: var(--info);
  }
  .line.now {
    background: color-mix(in srgb, var(--fg-0) 8%, transparent);
  }
  .line.warn :global(svg) {
    color: var(--warn);
  }
  .line.error,
  .line.fatal,
  .line.error :global(svg),
  .line.fatal :global(svg) {
    color: var(--err);
  }
  .at {
    color: var(--fg-2);
  }
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .try {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: 28px;
    padding: 0 var(--s-3);
    background: var(--bg-3);
  }
  .try :global(svg) {
    flex: none;
  }
  .try > :global(svg) {
    color: var(--st);
  }
  .message {
    gap: var(--s-1);
    font-family: var(--font-mono);
  }
</style>
