<script lang="ts">
  import { radioKeys } from '../../lib/utils/radio'
  import { settingsRoute } from '../../lib/stores/router.svelte'
  import { settingsGoto } from '../settings/goto.svelte'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import Plus from '@lucide/svelte/icons/plus'
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw'
  import SkipForward from '@lucide/svelte/icons/skip-forward'
  import Coffee from '@lucide/svelte/icons/coffee'
  import Brain from '@lucide/svelte/icons/brain'
  import Target from '@lucide/svelte/icons/target'
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal'
  import Volume2 from '@lucide/svelte/icons/volume-2'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Kbd from '../../lib/components/Kbd.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { layout } from '../../lib/stores/layout.svelte'
  import { shortcut } from '../../lib/stores/shortcuts.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { toolStatus } from '../shared/tool.svelte'
  import { ambients, type Ambient } from './ambient'
  import { formatClock } from './clock.svelte'
  import FocusRing from './FocusRing.svelte'
  import { focus, limits, phaseLabel, presets, type Lengths, type Phase, type PresetId } from './focus.svelte'
  import NotifyToggle from './NotifyToggle.svelte'
  import Stepper from './Stepper.svelte'
  import { today } from './today.svelte'
  import { wellness } from './wellness.svelte'

  // Focus (Spectrum, 3.12.0): the dial on a dotted pane with the round,
  // the task and the controls under it; beside it the presets (each a
  // small dial of focus against break), the lengths, and the focus sound.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const t = focus.timer
  const isBreak = $derived(focus.phase !== 'focus')
  const color = $derived(isBreak ? 'var(--rest)' : 'var(--tool-accent)')
  const lengths = $derived(focus.lengths)
  const next = $derived(focus.nextPhase())
  const s = $derived(wellness.sound)

  function minutes(m: number): string {
    return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`
  }

  const nextText = $derived.by(() => {
    if (focus.phase === 'focus') return `then a ${minutes(lengths[next])} ${next === 'long' ? 'long break' : 'break'}`
    return `then ${minutes(lengths.focus)} of focus`
  })

  const noticeText: Record<Phase, string> = {
    focus: 'Focus session done',
    short: 'Break over',
    long: 'Long break over',
  }

  // Each preset as a small dial: the share of a round that is focus.
  const DIAL = 2 * Math.PI * 19
  const dial = (l: Lengths) => `${((DIAL * l.focus) / (l.focus + l.short)).toFixed(1)} ${DIAL.toFixed(1)}`
  const cards = $derived<{ id: PresetId; label: string; hint: string; title: string; dash?: string }[]>([
    ...presets.map((p) => ({ id: p.id, label: p.label, hint: p.hint, title: `${p.lengths.focus} min focus, ${p.lengths.short} min breaks, ${p.lengths.long} min long break after ${p.lengths.rounds}`, dash: dial(p.lengths) })),
    { id: 'custom', label: 'Custom', hint: `${focus.prefs.custom.focus} / ${focus.prefs.custom.short}`, title: 'Your own lengths' },
  ])

  // The lengths, each in its colour (the round's dots, the breaks).
  const rows: { key: keyof Lengths; label: string; hue: Hue; unit: string; step: number }[] = [
    { key: 'focus', label: 'Focus', hue: 'violet', unit: 'min', step: 5 },
    { key: 'short', label: 'Break', hue: 'teal', unit: 'min', step: 1 },
    { key: 'long', label: 'Long break', hue: 'cyan', unit: 'min', step: 5 },
    { key: 'rounds', label: 'Rounds', hue: 'pink', unit: '', step: 1 },
  ]

  const isActive = () => active
  toolStatus(isActive, () => ({
    text: focus.active
      ? `${phaseLabel[focus.phase]} · ${formatClock(focus.left)}${t.state === 'paused' ? ' · paused' : ''} · round ${focus.round} of ${lengths.rounds}`
      : `Ready · ${phaseLabel[focus.phase].toLowerCase()}, ${minutes(lengths[focus.phase])}`,
  }))
  // Space starts and pauses, but only when no control has focus: on a
  // focused button, switch or option Space is that control's, and taking
  // it would start the timer by mistake (a chime 25 minutes later from
  // nowhere).
  $effect(() =>
    shortcut(
      'Space',
      (e) => {
        const el = document.activeElement
        if (el && el !== document.body && el.closest('button, a, input, select, textarea, [role="radio"], [role="switch"], [role="tab"], [role="option"], [contenteditable]')) return
        e.preventDefault()
        focus.toggle()
      },
      { when: isActive },
    ),
  )

  const todayLine = $derived(
    today.sessions || today.focusMinutes
      ? `${today.sessions} ${today.sessions === 1 ? 'session' : 'sessions'} · ${minutes(today.focusMinutes)} focused today`
      : 'Nothing yet today',
  )
  const mainLabel = $derived(t.state === 'running' ? 'Pause' : t.state === 'paused' ? 'Resume' : `Start ${phaseLabel[focus.phase].toLowerCase()}`)

  function openSettings() {
    layout.open(settingsRoute)
    settingsGoto.to({ title: 'Wellness', section: 'wellness', keywords: [] })
  }
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    {#if t.state === 'running'}
      <Badge tone="accent" solid icon={isBreak ? Coffee : Play}>{isBreak ? 'On a break' : 'Focusing'}</Badge>
    {:else if t.state === 'paused'}
      <Badge icon={Pause}>Paused</Badge>
    {/if}
  {/snippet}
  {#snippet body()}
    <div class="room">
      <div class="grid">
        <section class="hero" aria-label="Focus timer" style:--phase={color}>
          <div class="dots" aria-hidden="true"></div>
          <FocusRing progress={t.progress} {color} running={t.state === 'running'}>
            <span class="phase">{phaseLabel[focus.phase]}</span>
            <span class="time" class:paused={t.state === 'paused'} role="timer" aria-live="off">{formatClock(focus.left)}</span>
            <span class="sub">{t.state === 'paused' ? 'Paused' : focus.active ? `of ${formatClock(t.duration)}` : `${minutes(lengths[focus.phase])} · ${nextText}`}</span>
          </FocusRing>

          <div class="round">
            <span class="pills" aria-hidden="true">
              {#each Array.from({ length: lengths.rounds }, (_, i) => i + 1) as r (r)}
                <span class="pill" class:done={r < focus.round || (r === focus.round && isBreak)} class:now={r === focus.round && !isBreak}></span>
              {/each}
            </span>
            <span>Round {focus.round} of {lengths.rounds}{focus.active ? ` · ${nextText}` : ''}</span>
          </div>

          <label class="task">
            <Target size={15} />
            <input placeholder="What are you working on?" bind:value={focus.task} maxlength="120" aria-label="What are you working on?" />
          </label>

          {#if focus.notice}
            {@const n = focus.notice}
            <div class="notice" role="status">
              {#if n.kind === 'stale'}
                <span><strong>This {phaseLabel[n.phase].toLowerCase()} ended while you were away.</strong> No alarm was rung.</span>
                <Button size="sm" variant="primary" icon={Play} onclick={() => focus.start()}>Start again</Button>
              {:else if !focus.prefs.autoStart}
                <span><strong>{noticeText[n.phase]}.</strong> {n.next === 'focus' ? 'Ready for the next round?' : `Time for a ${minutes(lengths[n.next])} ${n.next === 'long' ? 'long break' : 'break'}.`}</span>
                <Button size="sm" variant="primary" icon={n.next === 'focus' ? Brain : Coffee} onclick={() => focus.start()}>
                  {n.next === 'focus' ? 'Start focus' : 'Start break'}
                </Button>
                {#if n.next !== 'focus'}<Button size="sm" variant="ghost" onclick={() => focus.skip()}>Skip break</Button>{/if}
              {:else}
                <span><strong>{noticeText[n.phase]}.</strong> {phaseLabel[n.next]} started.</span>
              {/if}
              <IconButton icon={X} label="Dismiss" size="sm" onclick={() => (focus.notice = null)} />
            </div>
          {/if}

          <div class="controls">
            <span class="big">
              <Button variant="primary" icon={t.state === 'running' ? Pause : Play} aria-label={mainLabel} title="Space" onclick={() => focus.toggle()}>
                {mainLabel}
                <Kbd combo="Space" />
              </Button>
            </span>
            <span class="big">
              <Button icon={Plus} tone="add" disabled={!focus.active} onclick={() => focus.extend()}>5 minutes</Button>
            </span>
            <span class="big">
              <Button icon={SkipForward} onclick={() => focus.skip()}>Skip to {phaseLabel[next].toLowerCase()}</Button>
            </span>
            <IconButton icon={RotateCcw} label="Reset to round 1" box disabled={!focus.active && focus.round === 1 && focus.phase === 'focus'} onclick={() => focus.reset()} />
          </div>

          <button type="button" class="today" onclick={() => layout.setToolTab(tool.id, 'today')}>{todayLine}</button>
        </section>

        <div class="side">
          <Pane title="Presets" grow={false} top={false}>
            <div class="presets" role="radiogroup" aria-label="Lengths" tabindex="-1" onkeydown={(e) => radioKeys(e, (i) => focus.setPreset(cards[i].id))}>
              {#each cards as c (c.id)}
                <button type="button" class="preset" class:on={focus.prefs.preset === c.id} role="radio" aria-checked={focus.prefs.preset === c.id} tabindex={focus.prefs.preset === c.id ? 0 : -1} title={c.title} onclick={() => focus.setPreset(c.id)}>
                  {#if c.dash}
                    <svg width="44" height="44" viewBox="0 0 48 48" aria-hidden="true">
                      <circle class="rest" cx="24" cy="24" r="19" />
                      <circle class="work" cx="24" cy="24" r="19" stroke-dasharray={c.dash} transform="rotate(-90 24 24)" />
                    </svg>
                  {:else}
                    <span class="custom" aria-hidden="true"><SlidersHorizontal size={20} /></span>
                  {/if}
                  <strong>{c.label}</strong>
                  <span class="hint">{c.hint}</span>
                </button>
              {/each}
            </div>
          </Pane>

          <Pane title="Lengths" grow={false} top={false}>
            {#snippet meta()}{focus.prefs.preset === 'custom' ? 'minutes' : 'pick Custom to change them'}{/snippet}
            <div class="lengths">
              {#each rows as r (r.key)}
                <div class="length hued" style:--tool={hueVar(r.hue)}>
                  <span class="sw" aria-hidden="true"></span>
                  {#if focus.prefs.preset === 'custom'}
                    <Stepper label={r.label} unit={r.unit} bind:value={focus.prefs.custom[r.key]} min={limits[r.key][0]} max={limits[r.key][1]} step={r.step} />
                  {:else}
                    <span class="name">{r.label}</span>
                    <span class="value">{lengths[r.key]}{r.unit ? ` ${r.unit}` : ''}</span>
                  {/if}
                </div>
              {/each}
              <div class="toggles">
                <Toggle bind:checked={focus.prefs.autoStart} label="Start the next phase by itself" />
                <NotifyToggle />
              </div>
            </div>
          </Pane>

          <Pane title="Sound" grow={false} top={false}>
            {#snippet lead()}<span class="lead-ic"><Volume2 size={14} /></span>{/snippet}
            <div class="sound">
              <div class="line">
                <span>Focus sound</span>
                <Select items={ambients} value={s.ambient} label="Focus sound" onchange={(v) => (s.ambient = v as Ambient)} />
              </div>
              <div class="line">
                <span>Volume</span>
                <input type="range" min="0.05" max="1" step="0.05" bind:value={s.ambientVolume} disabled={s.ambient === 'none'} aria-label="Focus sound volume" />
                <span class="pct">{Math.round(s.ambientVolume * 100)}%</span>
              </div>
              <p class="note">
                It plays while a focus session runs. Chimes and notifications are in
                <button type="button" class="link" onclick={openSettings}>Settings → Wellness</button>.
              </p>
            </div>
          </Pane>
        </div>
      </div>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .room {
    min-height: 100%;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(300px, 1fr);
    gap: var(--s-4);
    align-items: start;
  }
  @container (max-width: 820px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }

  /* The dial's pane: the tool's top line, a field of faint dots. */
  .hero {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-5);
    padding: var(--s-6) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .hero > :not(.dots) {
    position: relative;
  }
  .dots {
    position: absolute;
    inset: 0;
    opacity: 0.45;
    pointer-events: none;
    background-image: radial-gradient(color-mix(in srgb, var(--tool-accent) 40%, transparent) 1px, transparent 1.5px);
    background-size: 16px 16px;
    mask-image: radial-gradient(ellipse at 50% 40%, black, transparent 75%);
  }
  .phase {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--phase);
  }
  .time {
    font-family: var(--font-mono);
    font-size: clamp(40px, 9vw, 64px);
    font-weight: var(--fw-semibold);
    letter-spacing: -0.02em;
    line-height: 1;
    color: var(--fg-0);
    font-variant-numeric: tabular-nums;
  }
  .time.paused {
    animation: blink 1.6s ease-in-out infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0.45;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .time.paused {
      animation: none;
    }
  }
  .sub {
    max-width: 180px;
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .round {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .pills {
    display: flex;
    gap: var(--s-2);
  }
  .pill {
    width: 10px;
    height: 10px;
    border-radius: var(--r-full);
    background: var(--bg-4);
    transition:
      width 300ms var(--ease),
      background 300ms var(--ease);
  }
  .pill.done {
    background: var(--tool-accent);
  }
  .pill.now {
    width: 28px;
    background: var(--tool-accent);
  }
  .task {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: min(420px, 100%);
    height: calc(var(--control-h) + 8px);
    padding: 0 var(--s-3);
    color: var(--fg-2);
    background: var(--bg-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-lg);
  }
  .task:focus-within {
    border-color: var(--tool-accent);
    box-shadow: var(--focus-ring);
  }
  .task input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    font-size: var(--fs-md);
    color: var(--fg-0);
    background: none;
    border: none;
    outline: none;
    box-shadow: none;
  }
  .task input::placeholder {
    color: var(--fg-2);
  }
  .notice {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-2) var(--s-3);
    padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
    font-size: var(--fs-md);
    color: var(--fg-1);
    background: color-mix(in srgb, var(--phase) var(--wash), var(--bg-1));
    border: 1px solid color-mix(in srgb, var(--phase) 45%, var(--border));
    border-radius: var(--r-lg);
    animation: rise 260ms var(--ease);
  }
  .notice strong {
    color: var(--fg-0);
    font-weight: var(--fw-semibold);
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  .controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-2);
  }
  /* The controls a size up from the toolbar's. */
  .big :global(.btn) {
    height: calc(var(--control-h) + 12px);
    padding: 0 var(--s-4);
    border-radius: var(--r-lg);
  }
  .controls :global(.btn.primary .kbd) {
    margin-left: var(--s-1);
    opacity: 0.85;
  }
  .today {
    padding: 2px var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-2);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .today:hover {
    color: var(--fg-0);
    text-decoration: underline;
  }

  .presets {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--s-2);
    padding: var(--s-3);
  }
  .preset {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
    padding: var(--s-3) var(--s-2);
    text-align: center;
    color: var(--fg-0);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    transition:
      border-color var(--dur) var(--ease),
      background var(--dur) var(--ease);
  }
  .preset:hover {
    border-color: var(--border-strong);
  }
  .preset.on {
    background: var(--tool-wash);
    border-color: var(--tool-line);
    box-shadow: inset 0 0 0 1px var(--tool-line);
  }
  .preset svg {
    margin-bottom: var(--s-1);
  }
  .preset circle {
    fill: none;
    stroke-width: 6;
  }
  .preset .rest {
    stroke: var(--rest);
  }
  .preset .work {
    stroke: var(--tool-accent);
  }
  .custom {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin-bottom: var(--s-1);
    color: var(--fg-1);
    border: 6px solid var(--bg-4);
    border-radius: var(--r-full);
  }
  .preset strong {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .hint {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }

  .lengths {
    display: flex;
    flex-direction: column;
    padding: var(--s-1) var(--s-3) var(--s-3);
  }
  .length {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + 8px);
    border-bottom: 1px solid var(--border);
    font-size: var(--fs-sm);
  }
  .sw {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--tool-accent);
  }
  .length :global(.stepper) {
    flex: 1;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  .name {
    flex: 1;
  }
  .value {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
  }
  .toggles {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding-top: var(--s-3);
  }

  .lead-ic {
    display: grid;
    color: var(--tool-accent);
  }
  .sound {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--s-3);
    font-size: var(--fs-sm);
  }
  .line > span:first-child {
    width: 84px;
    flex: none;
  }
  .line input[type='range'] {
    flex: 1;
    accent-color: var(--tool-accent);
  }
  .pct {
    width: 36px;
    text-align: right;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .note {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .link {
    padding: 0;
    color: var(--accent);
    background: none;
    border: none;
  }
  .link:hover {
    text-decoration: underline;
  }
</style>
