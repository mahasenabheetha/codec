<script lang="ts">
  import AlarmClockOff from '@lucide/svelte/icons/alarm-clock-off'
  import Badge from '../../lib/components/Badge.svelte'
  import { hueVar } from '../../lib/tools'
  import SkipForward from '@lucide/svelte/icons/skip-forward'
  import X from '@lucide/svelte/icons/x'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Breathing from './Breathing.svelte'
  import { formatClock } from './clock.svelte'
  import { kindHue, kindIcon } from './kinds'
  import LookFar from './LookFar.svelte'
  import { guideOf, reminders } from './reminders.svelte'
  import StretchGuide from './StretchGuide.svelte'
  import WaterGuide from './WaterGuide.svelte'
  import PostureGuide from './PostureGuide.svelte'
  import './ambient-driver.svelte'
  import { ringMoment, wellness } from './wellness.svelte'

  // The break on screen, over whatever tool is open: the whole window
  // (dimmed and blurred behind, the guide in the middle) or a card in
  // the corner. Mounted once in the app shell, which also starts the
  // reminder scheduler.
  const c = $derived(reminders.current)
  const r = $derived(c?.reminder)
  const t = $derived(c?.timer)
  const Icon = $derived(r ? kindIcon[r.kind] : null)
  const guide = $derived(r ? guideOf(r) : 'none')
  // Spectrum (3.12.0): the break in its kind's colour, with a title for
  // what to do.
  const hue = $derived(r ? hueVar(kindHue[r.kind]) : undefined)
  const titles = { breathe: 'Breathe slowly', look: 'Look far away', stretch: 'Stretch', water: 'Drink some water', posture: 'Sit up straight', none: '' }
  // The stretches name each move themselves.
  const title = $derived(r && guide !== 'stretch' ? titles[guide] || r.name : '')
  const secs = (ms: number) => `${Math.ceil(ms / 1000)} s`

  // The last three seconds of a break on screen: its sound once a second
  // (a tick in the Studio pack; none in most).
  let lastSecond = -1
  $effect(() => {
    const left = t ? Math.ceil(t.left / 1000) : -1
    if (left >= 1 && left <= 3 && left !== lastSecond && c && !c.test && wellness.sound.moments.lastSeconds !== 'none') ringMoment('lastSeconds', `${r?.name} ending`)
    lastSecond = left
  })

  // A full-window break is a modal: focus goes into it, Tab stays in it,
  // and it goes back to where it was when the break ends (3.10.2).
  let panel = $state<HTMLDivElement>()
  const modal = $derived(!!c && r?.style === 'window')
  $effect(() => {
    if (!modal || !panel) return
    const before = document.activeElement as HTMLElement | null
    panel.querySelector<HTMLElement>('button')?.focus()
    return () => before?.focus?.({ preventScroll: true })
  })
  function trap(e: KeyboardEvent) {
    if (e.key !== 'Tab' || !panel) return
    const els = [...panel.querySelectorAll<HTMLElement>('button, [href], input, select, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.hasAttribute('disabled'))
    if (!els.length) return
    const first = els[0]
    const last = els[els.length - 1]
    const inside = panel.contains(document.activeElement)
    if (e.shiftKey && (!inside || document.activeElement === first)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
      e.preventDefault()
      first.focus()
    }
  }

  // Escape twice skips a full-window break: a single one is too easily
  // a reflex meant for something else (3.10.2).
  let escAt = $state(0)
  function onkeydown(e: KeyboardEvent) {
    if (modal) trap(e)
    if (c && r?.style === 'window' && e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      const now = Date.now()
      if (now - escAt < 2000) {
        escAt = 0
        reminders.finish(false)
      } else escAt = now
    }
  }
  // The hint goes back to its usual words after the two seconds.
  $effect(() => {
    if (!escAt) return
    const timer = setTimeout(() => (escAt = 0), 2000)
    return () => clearTimeout(timer)
  })
</script>

<svelte:window onkeydowncapture={onkeydown} />

{#if c && r && t}
  {#if r.style === 'window'}
    <div class="backdrop" role="dialog" aria-modal="true" aria-label={r.name}>
      <div class="panel hued" style:--tool={hue} bind:this={panel}>
        <Badge tone="accent" solid icon={Icon ?? undefined}>{r.name}{#if c.test}&nbsp;· test{/if}</Badge>
        <div class="guide">
          {#if guide === 'breathe'}
            <Breathing rhythm={reminders.prefs.rhythm} />
          {:else if guide === 'look'}
            <LookFar />
          {:else if guide === 'stretch'}
            <StretchGuide length={t.duration} left={t.left} />
          {:else if guide === 'water'}
            <WaterGuide progress={t.progress} />
          {:else if guide === 'posture'}
            <PostureGuide length={t.duration} left={t.left} />
          {/if}
        </div>
        <div class="words">
          {#if title}<h2>{title}</h2>{/if}
          {#if guide !== 'stretch'}<p class="text">{r.text}</p>{/if}
        </div>
        <div class="count" role="timer" aria-label="{secs(t.left)} left">
          <div class="progress" aria-hidden="true"><span style:width="{t.progress * 100}%"></span></div>
          <div class="marks" aria-hidden="true">
            <span>{secs(t.duration - t.left)}</span>
            <span class="left">{t.left >= 60_000 ? formatClock(t.left) : secs(t.left)} left</span>
            <span>{t.duration >= 60_000 ? formatClock(t.duration) : secs(t.duration)}</span>
          </div>
        </div>
        <div class="actions">
          <Button icon={AlarmClockOff} onclick={() => reminders.snooze()}>Snooze 5 min</Button>
          <Button variant="ghost" icon={SkipForward} onclick={() => reminders.finish(false)}>Skip</Button>
        </div>
        <span class="hint" aria-live="polite">{escAt ? 'Press Esc again to skip' : 'Esc twice skips'}</span>
      </div>
    </div>
  {:else}
    <aside class="card hued" style:--tool={hue} aria-label={r.name}>
      <header>
        <span class="icon">{#if Icon}<Icon size={18} />{/if}</span>
        <strong role="status">{r.name}</strong>
        <span class="small-time" role="timer">{formatClock(t.left)}</span>
        <IconButton icon={X} label="Skip" size="sm" onclick={() => reminders.finish(false)} />
      </header>
      {#if guide !== 'none' && guide !== 'stretch'}
        <div class="mini">
          {#if guide === 'look'}
            <LookFar />
          {:else if guide === 'breathe'}
            <Breathing rhythm={reminders.prefs.rhythm} />
          {:else if guide === 'water'}
            <WaterGuide progress={t.progress} />
          {:else}
            <PostureGuide length={t.duration} left={t.left} compact />
          {/if}
        </div>
      {/if}
      <p class="text">{r.text}</p>
      <div class="progress" aria-hidden="true"><span style:width="{(1 - t.progress) * 100}%"></span></div>
      <footer>
        <Button size="sm" variant="ghost" icon={AlarmClockOff} onclick={() => reminders.snooze()}>Snooze 5 min</Button>
      </footer>
    </aside>
  {/if}
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: var(--z-dialog);
    display: grid;
    place-items: center;
    padding: var(--s-6);
    background: color-mix(in oklab, var(--bg-0) 78%, transparent);
    backdrop-filter: blur(10px);
    animation: fade 400ms var(--ease);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  /* The guides draw in --rest: here it is the kind's colour. */
  .panel,
  .card {
    --rest: var(--tool-accent);
    --rest-soft: var(--tool-accent-soft);
  }
  .panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-4);
    width: min(560px, 100%);
    padding: var(--s-6) var(--s-6) var(--s-4);
    text-align: center;
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-top: 4px solid var(--tool-accent);
    border-radius: var(--r-xl);
    box-shadow: var(--shadow-pop);
    animation: lift 450ms var(--ease);
  }
  @keyframes lift {
    from {
      transform: translateY(12px) scale(0.98);
    }
  }
  .guide {
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 230px;
    background: var(--tool-wash);
    border-radius: var(--r-xl);
    overflow: hidden;
  }
  .words {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
  }
  h2 {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-bold);
    color: var(--fg-0);
  }
  .text {
    max-width: 440px;
    text-align: center;
    font-size: var(--fs-lg);
    line-height: 1.5;
    color: var(--fg-1);
  }
  .count {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    width: 100%;
  }
  .progress {
    width: 100%;
    height: 8px;
    background: var(--bg-3);
    border-radius: var(--r-full);
    overflow: hidden;
  }
  .progress span {
    display: block;
    height: 100%;
    background: var(--tool-accent);
    border-radius: inherit;
    transition: width 300ms linear;
  }
  .marks {
    display: flex;
    justify-content: space-between;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .marks .left {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    color: var(--tool-ink);
  }
  .actions {
    display: flex;
    gap: var(--s-2);
  }
  .hint {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }

  .card {
    position: fixed;
    right: var(--s-4);
    bottom: calc(var(--statusbar-h) + var(--s-4));
    z-index: var(--z-toast);
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    width: 320px;
    padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-pop);
    animation: slide 350ms var(--ease);
  }
  @keyframes slide {
    from {
      opacity: 0;
      transform: translateY(16px);
    }
  }
  .card header {
    display: flex;
    align-items: center;
    gap: var(--s-2);
  }
  .card header strong {
    flex: 1;
    font-size: var(--fs-md);
  }
  .icon {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    color: var(--rest);
    background: var(--rest-soft);
    border-radius: var(--r-md);
  }
  .small-time {
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    color: var(--tool-ink);
  }
  .mini {
    display: grid;
    place-items: center;
    height: 130px;
    overflow: hidden;
  }
  .mini :global(> *) {
    transform: scale(0.62);
  }
  /* The guide is drawn smaller in the card; its words are not (they
     were scaled with it, to 8 px). */
  .mini :global(.words) {
    transform: scale(1.5);
  }
  .card .text {
    font-size: var(--fs-md);
    text-align: left;
    color: var(--fg-1);
  }
  .card footer {
    display: flex;
    justify-content: flex-end;
  }
</style>
