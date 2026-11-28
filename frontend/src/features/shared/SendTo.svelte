<script lang="ts">
  import Chip from '../../lib/components/Chip.svelte'
  import Menu from '../../lib/components/Menu.svelte'
  import { hueVar } from '../../lib/tools'
  import { sendTargets } from './sendto'

  // A row of the tools a result can go on to, each a chip in its tool's
  // colour; the likeliest few as chips, the rest in the menu at the end.
  let { text, max = 4 }: { text: () => string; max?: number } = $props()

  const all = $derived(sendTargets(text))
</script>

{#if all.length}
  <div class="send">
    <span class="cap">Send to</span>
    {#each all.slice(0, max) as t (t.label)}
      {@const Icon = t.icon}
      <span class="hued" style:--tool={hueVar(t.hue)}>
        <Chip title="Send to {t.label}" onclick={t.run}><Icon size={12} class="ic" />{t.short}</Chip>
      </span>
    {/each}
    {#if all.length > max}
      <Menu label="Send to another tool" items={all.slice(max).map(({ label, icon, run }) => ({ label, icon, run }))} />
    {/if}
  </div>
{/if}

<style>
  .send {
    flex: none;
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    border-top: 1px solid var(--border);
  }
  .cap {
    margin-right: var(--s-1);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .hued {
    display: contents;
  }
  .send :global(.ic) {
    color: var(--tool-accent);
  }
</style>
