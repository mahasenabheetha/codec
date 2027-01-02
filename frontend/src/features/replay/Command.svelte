<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { copyText } from '../../lib/utils/clipboard'

  // A command to run elsewhere, with its copy button right after it.
  let { text }: { text: string } = $props()
</script>

<div class="cmd">
  <code>{text}</code>
  <IconButton size="sm" icon={Copy} label="Copy the command" tone="copy" onclick={() => copyText(text, 'The command')} />
</div>

<style>
  .cmd {
    align-self: flex-start;
    display: inline-flex;
    align-items: flex-start;
    gap: var(--s-2);
    max-width: 100%;
    padding: var(--s-1) var(--s-1) var(--s-1) var(--s-3);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  code {
    min-width: 0;
    line-height: 24px;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
    color: var(--fg-0);
  }
</style>
