<script lang="ts">
  import CircleX from '@lucide/svelte/icons/circle-x'

  // Why a text isn't a run: what it is, then what to do. Commands come
  // in backticks.
  let { id, title, detail, name = '' }: { id?: string; title: string; detail: string; name?: string } = $props()
</script>

<div class="problem" {id} role="alert">
  <CircleX size={15} />
  <div>
    <b>{title}</b>
    <p>{#each detail.split('`') as part, i (i)}{#if i % 2}<code>{part}</code>{:else}{part}{/if}{/each}</p>
    {#if name}<p class="name">{name}</p>{/if}
  </div>
</div>

<style>
  .problem {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
    padding: var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--err-soft);
    border: 1px solid var(--err-border);
    border-radius: var(--r-md);
  }
  .problem > :global(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--err);
  }
  div > div {
    min-width: 0;
  }
  b {
    font-weight: var(--fw-semibold);
  }
  p {
    margin: 2px 0 0;
    overflow-wrap: anywhere;
  }
  code {
    font-family: var(--font-mono);
  }
  .name {
    color: var(--fg-1);
  }
</style>
