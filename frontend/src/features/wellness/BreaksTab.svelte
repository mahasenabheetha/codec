<script lang="ts">
  import { radioKeys } from '../../lib/utils/radio'
  import { layout } from '../../lib/stores/layout.svelte'
  import { settingsRoute } from '../../lib/stores/router.svelte'
  import { settingsGoto } from '../settings/goto.svelte'
  import Coffee from '@lucide/svelte/icons/coffee'
  import Plus from '@lucide/svelte/icons/plus'
  import BellOff from '@lucide/svelte/icons/bell-off'
  import Bell from '@lucide/svelte/icons/bell'
  import Moon from '@lucide/svelte/icons/moon'
  import Pause from '@lucide/svelte/icons/pause'
  import Play from '@lucide/svelte/icons/play'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import Chip from '../../lib/components/Chip.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { hueVar, type ToolDef } from '../../lib/tools'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { toolStatus } from '../shared/tool.svelte'
  import { clock, formatClock } from './clock.svelte'
  import { hourText, nextStart, startLabel } from './hours'
  import ReminderCard from './ReminderCard.svelte'
  import { reminders, rhythms } from './reminders.svelte'
  import NotifyToggle from './NotifyToggle.svelte'
  import Stepper from './Stepper.svelte'

  // Breaks (Spectrum, 3.12.0): three cards on top (whether reminders run
  // and pausing them, when to remind, the breathing rhythm), then a card
  // per reminder in its kind's colour.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const p = $derived(reminders.prefs)
  const up = $derived(reminders.upcoming)
  const paused = $derived(reminders.pausedUntil > clock.now)
  const count = $derived(reminders.enabled.length)
  const time = (t: number) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const sameDay = (t: number) => new Date(t).toDateString() === new Date().toDateString()
  // Outside active hours, or nothing more due before they end: when the
  // breaks start again.
  const resumes = $derived(count && (reminders.resting || (p.hours.on && !up)) ? (reminders.resting?.until ?? nextStart(p.hours, clock.now)) : null)
  const hoursText = $derived(p.hours.on ? `${hourText(p.hours.from)}–${hourText(p.hours.to)}${p.hours.weekdays ? ', weekdays' : ''}` : '')
  const quiet = $derived(!count || paused || !!resumes)

  // The rhythm drawn as one breath: bars rising while breathing in,
  // level while holding, falling while breathing out.
  const rhythm = $derived(rhythms.find((x) => x.value === p.rhythm) ?? rhythms[0])
  const bars = $derived.by(() => {
    const total = rhythm.steps.reduce((n, s) => n + s.s, 0)
    const N = 24
    return Array.from({ length: N }, (_, i) => {
      let at = ((i + 0.5) / N) * total
      let prev = rhythm.steps[rhythm.steps.length - 1].scale
      for (const s of rhythm.steps) {
        if (at <= s.s) {
          const v = prev + (s.scale - prev) * (at / s.s)
          return Math.round(20 + ((v - 0.55) / 0.45) * 80)
        }
        at -= s.s
        prev = s.scale
      }
      return 20
    })
  })
  const rhythmText = $derived(rhythm.steps.map((s, i) => `${i ? s.label.replace('Breathe ', '').toLowerCase() : s.label.replace('Breathe ', '').replace(/^./, (c) => c.toUpperCase())} ${s.s} s`).join(', '))

  const isActive = () => active
  toolStatus(isActive, () => ({
    text: !count
      ? 'No reminders on'
      : paused
        ? `Reminders paused until ${time(reminders.pausedUntil)}`
        : resumes
          ? `Breaks resume ${startLabel(resumes, clock.now, time)}`
          : up
            ? `Next: ${up.reminder.name} in ${formatClock(up.at - clock.now)}`
            : 'Reminders on',
  }))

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
    <Button variant="primary" icon={Coffee} onclick={() => reminders.breakNow()}>Take a break now</Button>
  {/snippet}
  {#snippet body()}
    <div class="room">
      <div class="top">
        <Card class="box">
          <div class="head">
            {#if quiet}<Tile icon={BellOff} size="sm" />{:else}<Tile icon={Bell} size="sm" status="ok" />{/if}
            <strong>
              {#if !count}No reminders on
              {:else if paused}Paused until {sameDay(reminders.pausedUntil) ? time(reminders.pausedUntil) : `tomorrow ${time(reminders.pausedUntil)}`}
              {:else if resumes}Breaks resume {startLabel(resumes, clock.now, time)}
              {:else}Reminders are on{/if}
            </strong>
            <span class="grow"></span>
            {#if count && !quiet}<Badge tone="ok">active</Badge>{:else if paused}<Badge tone="warn">paused</Badge>{/if}
          </div>
          <span class="small">
            {#if !count}Switch on the ones you want below. Each has its own interval, sound and look.
            {:else if paused}{count} {count === 1 ? 'reminder' : 'reminders'} waiting.
            {:else if resumes}{reminders.resting ? 'Outside your active hours' : 'Nothing more is due before your active hours end'} ({hoursText}): each reminder starts a fresh interval when they begin.
            {:else if up}Next: {up.reminder.name} in <span class="mono">{formatClock(up.at - clock.now)}</span> · {count} on{hoursText ? ` · ${hoursText}` : ''}
            {/if}
          </span>
          {#if count}
            <div class="buttons" role="group" aria-label="Pause reminders">
              <Button size="sm" icon={Pause} disabled={paused} onclick={() => reminders.pause(30 * 60_000)}>Pause 30 min</Button>
              <Button size="sm" icon={Pause} disabled={paused} onclick={() => reminders.pause(3_600_000)}>1 hour</Button>
              <Button size="sm" icon={Moon} disabled={paused} onclick={() => reminders.pause('tomorrow')}>Until tomorrow</Button>
              <Button size="sm" icon={Play} disabled={!paused} onclick={() => reminders.resume()}>Resume</Button>
            </div>
          {/if}
        </Card>

        <Card class="box">
          <strong>When to remind</strong>
          <Toggle bind:checked={p.hours.on} label="Only during active hours" />
          {#if p.hours.on}
            <div class="hours">
              <Stepper label="From" unit=":00" bind:value={p.hours.from} min={0} max={23} />
              <Stepper label="To" unit=":00" bind:value={p.hours.to} min={1} max={24} />
            </div>
            <Toggle bind:checked={p.hours.weekdays} label="Weekdays only" />
          {/if}
          <Toggle bind:checked={p.holdDuringFocus} label="Wait until a focus session ends" />
          <NotifyToggle />
        </Card>

        <Card class="box hued" style="--tool: {hueVar('teal')}">
          <strong>Breathing rhythm</strong>
          <div class="chips" role="radiogroup" aria-label="Breathing rhythm" tabindex="-1" onkeydown={(e) => radioKeys(e, (i) => (p.rhythm = rhythms[i].value))}>
            {#each rhythms as x (x.value)}
              <Chip selected={p.rhythm === x.value} role="radio" aria-checked={p.rhythm === x.value} tabindex={p.rhythm === x.value ? 0 : -1} onclick={() => (p.rhythm = x.value)}>{x.label}</Chip>
            {/each}
          </div>
          <div class="breath" aria-hidden="true">
            {#each bars as h, i (i)}<span style:height="{h}%" style:opacity={0.35 + ((h - 20) / 80) * 0.65}></span>{/each}
          </div>
          <span class="small">{rhythmText}; shown during a break with breathing</span>
        </Card>
      </div>

      <div class="title">
        <h2>Reminders</h2>
        <span class="count">{p.list.length}</span>
        <span class="grow"></span>
        <Button size="sm" icon={Plus} tone="add" onclick={() => reminders.add()}>Add a reminder</Button>
      </div>

      <div class="grid">
        {#each p.list as r (r.id)}
          <ReminderCard reminder={r} />
        {/each}
      </div>

      <p class="note">
        During a focus timer break no reminder is shown: you are already resting. A break you take covers any shorter one that comes due meanwhile. Chimes and notifications are in
        <button type="button" class="link" onclick={openSettings}>Settings → Wellness</button>.
      </p>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .room {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    container-type: inline-size;
  }
  .top {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 1fr);
    gap: var(--s-3);
  }
  @container (max-width: 700px) {
    .top {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .top :global(.box) {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-3);
  }
  .top strong {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    width: 100%;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .mono {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }
  .buttons,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .hours {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-3) var(--s-5);
    padding-left: var(--s-6);
  }
  .breath {
    display: flex;
    align-items: flex-end;
    gap: 3px;
    width: 100%;
    height: 28px;
  }
  .breath span {
    flex: 1;
    border-radius: 3px;
    background: var(--tool-accent);
  }
  .title {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin-top: var(--s-2);
  }
  h2 {
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
  }
  .count {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--s-3);
    align-items: start;
  }
  @container (max-width: 860px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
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
