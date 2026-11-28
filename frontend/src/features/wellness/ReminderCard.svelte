<script lang="ts">
  import { untrack } from 'svelte'
  import Play from '@lucide/svelte/icons/play'
  import Trash from '@lucide/svelte/icons/trash'
  import Button from '../../lib/components/Button.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { hueVar } from '../../lib/tools'
  import { clock, formatClock } from './clock.svelte'
  import { nextStart, startLabel } from './hours'
  import { kindHue, kindIcon } from './kinds'
  import { reminders, screenLength, type Guide, type Reminder, type Style } from './reminders.svelte'
  import { chimes } from './sound'
  import { unlockAudio } from './sound'
  import Stepper from './Stepper.svelte'

  // One reminder (Spectrum, 3.12.0): a card in its kind's colour, the
  // time to the next one on a ring, and its settings laid out under the
  // name: how often, how long, how it shows and how it sounds.
  let { reminder: r }: { reminder: Reminder } = $props()

  const Icon = $derived(kindIcon[r.kind])
  const at = $derived(reminders.next[r.id])
  const left = $derived(at ? Math.max(0, at - clock.now) : 0)
  const done = $derived(at ? Math.min(1, Math.max(0, 1 - left / (r.every * 60_000))) : 0)
  // Outside the hours, or due after they end: it waits for the next start.
  const waits = $derived(r.enabled && (!!reminders.resting || (!!at && !reminders.dueInHours(at))))
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const resumes = $derived(waits ? startLabel(reminders.resting?.until ?? nextStart(reminders.prefs.hours, clock.now), clock.now, time) : '')
  const paused = $derived(reminders.pausedUntil > clock.now)
  const counting = $derived(r.enabled && !paused && !waits && !!at)

  const R = 38
  const C = 2 * Math.PI * R
  const ringText = $derived(!r.enabled ? 'Off' : paused ? 'Paused' : waits ? 'Waits' : at ? formatClock(left) : '')
  const ringSub = $derived(counting ? 'until next' : '')
  const ringLabel = $derived(!r.enabled ? `${r.name} is off` : paused ? `${r.name} is paused` : waits ? `${r.name} resumes ${resumes}` : `${r.name} in ${formatClock(left)}`)

  const styles: { value: Style; label: string }[] = [
    { value: 'window', label: 'Full window' },
    { value: 'card', label: 'Card' },
    { value: 'toast', label: 'Toast' },
  ]
  const guides: { value: Guide; label: string }[] = [
    { value: 'breathe', label: 'Breathing' },
    { value: 'look', label: 'Look far' },
    { value: 'stretch', label: 'Stretches' },
    { value: 'water', label: 'Water' },
    { value: 'posture', label: 'Posture' },
    { value: 'none', label: 'None' },
  ]
  const chimeItems = [{ value: 'default', label: 'As under Sound', selectedLabel: 'Default' }, ...chimes, { value: 'none', label: 'Silent' }]

  function every(m: number): string {
    return m >= 60 && m % 60 === 0 ? `${m / 60} h` : `${m} min`
  }
  const summary = $derived(
    r.style === 'toast' || r.length === 0 ? `every ${every(r.every)} · a nudge` : `every ${every(r.every)} · ${r.length >= 60 && r.length % 60 === 0 ? `${r.length / 60} min` : `${r.length} s`}`,
  )
  // A nudge turned into a break on screen needs a length, or it stays a
  // toast (length 0 means a nudge).
  $effect(() => {
    if (r.style !== 'toast' && r.length === 0) r.length = screenLength[r.kind]
  })

  // Restart the interval when it changes, so the next one follows it.
  let lastEvery = untrack(() => r.every)
  $effect(() => {
    if (r.every !== lastEvery) {
      lastEvery = r.every
      reminders.restart(r)
    }
  })
</script>

<article class="reminder hued" class:on={r.enabled} style:--tool={hueVar(kindHue[r.kind])}>
  <div class="inner">
  <div class="dial">
    <svg width="92" height="92" viewBox="0 0 92 92" role="img" aria-label={ringLabel}>
      <circle class="track" cx="46" cy="46" r={R} />
      {#if counting && done > 0}
        <circle class="arc" cx="46" cy="46" r={R} stroke-dasharray={C} stroke-dashoffset={C * (1 - done)} transform="rotate(-90 46 46)" />
      {/if}
      <text class="big" x="46" y={ringSub ? 46 : 50} text-anchor="middle">{ringText}</text>
      {#if ringSub}<text class="small" x="46" y="61" text-anchor="middle">{ringSub}</text>{/if}
    </svg>
    {#if waits}<span class="resumes">resumes {resumes}</span>{/if}
  </div>

  <div class="main">
    <div class="head">
      <Tile icon={Icon} solid={r.enabled} />
      <div class="what">
        {#if r.kind === 'custom'}
          <input class="name" bind:value={r.name} aria-label="Reminder name" maxlength="40" />
        {:else}
          <strong>{r.name}</strong>
        {/if}
        <span class="summary">{summary}</span>
      </div>
      <Toggle bind:checked={r.enabled} label={r.enabled ? 'On' : 'Off'} name="{r.name} on" onchange={(v) => v && unlockAudio()} />
    </div>

    <div class="fields">
      <Stepper label="Every" unit="min" bind:value={r.every} min={1} max={240} step={5} />
      {#if r.style !== 'toast'}
        <Stepper label="Lasts" unit="s" bind:value={r.length} min={5} max={900} step={r.length >= 60 ? 30 : 5} stepDown={r.length > 60 ? 30 : 5} />
      {/if}
      <div class="field">
        <span>Show as</span>
        <Select items={styles} bind:value={r.style} label="Show as" />
      </div>
      <div class="field">
        <span>Sound</span>
        <Select items={chimeItems} bind:value={r.chime} label="Sound" />
      </div>
      {#if r.style !== 'toast' && r.kind === 'custom'}
        <div class="field">
          <span>Guide</span>
          <Select items={guides} bind:value={r.guide} label="Guide" />
        </div>
      {/if}
    </div>

    <input class="message" bind:value={r.text} maxlength="160" aria-label="{r.name} message" />

    <div class="row">
      <Button size="sm" icon={Play} tone="run" onclick={() => (unlockAudio(), reminders.show(r, true))}>Try it</Button>
      {#if r.kind === 'custom'}
        <Button size="sm" variant="ghost" icon={Trash} tone="clear" onclick={() => reminders.remove(r.id)}>Remove</Button>
      {/if}
    </div>
  </div>
  </div>
</article>

<style>
  .reminder {
    min-width: 0;
    container-type: inline-size;
    padding: var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--border-strong);
    border-radius: var(--r-lg);
    transition: border-color var(--dur) var(--ease);
  }
  .inner {
    display: flex;
    gap: var(--s-4);
  }
  /* Narrow: the ring over the settings, beside what it is waiting for. */
  @container (max-width: 440px) {
    .inner {
      flex-direction: column;
    }
    .dial {
      flex-direction: row;
      width: auto;
      gap: var(--s-3);
    }
  }
  .reminder.on {
    border-top-color: var(--tool-accent);
  }
  .dial {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--s-1);
    width: 92px;
  }
  .track {
    fill: none;
    stroke: var(--bg-4);
    stroke-width: 8;
  }
  .arc {
    fill: none;
    stroke: var(--tool-accent);
    stroke-width: 8;
    stroke-linecap: round;
    transition: stroke-dashoffset 1s linear;
  }
  .big {
    font-family: var(--font-mono);
    font-size: 15px;
    font-weight: var(--fw-semibold);
    fill: var(--fg-0);
  }
  .small {
    font-size: 10px;
    fill: var(--fg-2);
  }
  .resumes {
    font-size: var(--fs-xs);
    text-align: center;
    color: var(--fg-2);
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .what strong,
  .name {
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }
  .name {
    height: auto;
    padding: 0;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: 0;
    box-shadow: none;
    border-bottom: 1px dashed var(--border-strong);
  }
  .name:focus {
    outline: none;
    border-bottom-color: var(--tool-accent);
  }
  .summary {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
    gap: var(--s-2) var(--s-3);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    min-width: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .fields :global(.stepper .label) {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .message {
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    background: var(--bg-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .message:focus {
    outline: none;
    color: var(--fg-0);
    border-color: var(--tool-accent);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  @media (prefers-reduced-motion: reduce) {
    .arc {
      transition: none;
    }
  }
</style>
