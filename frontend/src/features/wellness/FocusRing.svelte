<script lang="ts">
  import type { Snippet } from 'svelte'

  // The focus timer's dial (Spectrum, 3.12.0): a faint dashed ring
  // outside, a thick track, an arc that fills clockwise in the phase's
  // colour with round ends, and a soft disc of that colour under the
  // time.
  interface Props {
    /** 0 to 1. */
    progress: number
    /** A CSS colour, e.g. var(--rest). */
    color: string
    running?: boolean
    children?: Snippet
  }

  let { progress, color, running = false, children }: Props = $props()

  const R = 130
  const C = 2 * Math.PI * R
  const p = $derived(Math.min(1, Math.max(0, progress)))
</script>

<div class="ring" class:running style:--ring={color}>
  <svg viewBox="0 0 320 320" aria-hidden="true">
    <circle class="outer" cx="160" cy="160" r="150" />
    <circle class="track" cx="160" cy="160" r={R} />
    {#if p > 0}
      <circle class="arc" cx="160" cy="160" r={R} stroke-dasharray={C} stroke-dashoffset={C * (1 - p)} transform="rotate(-90 160 160)" />
    {/if}
    <circle class="disc" cx="160" cy="160" r="104" />
  </svg>
  <div class="center">{@render children?.()}</div>
</div>

<style>
  .ring {
    position: relative;
    width: min(320px, 72vw);
    aspect-ratio: 1;
  }
  svg {
    width: 100%;
    height: 100%;
  }
  .outer {
    fill: none;
    stroke: var(--border-strong);
    stroke-width: 1;
    stroke-dasharray: 2 8;
  }
  .track {
    fill: none;
    stroke: var(--bg-4);
    stroke-width: 18;
  }
  .arc {
    fill: none;
    stroke: var(--ring);
    stroke-width: 18;
    stroke-linecap: round;
    transition:
      stroke-dashoffset 300ms linear,
      stroke 300ms var(--ease);
  }
  .disc {
    fill: color-mix(in srgb, var(--ring) var(--soft), transparent);
    transition: fill 300ms var(--ease);
  }
  .center {
    position: absolute;
    inset: 18%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-1);
    text-align: center;
  }
  @media (prefers-reduced-motion: reduce) {
    .arc,
    .disc {
      transition: none;
    }
  }
</style>
