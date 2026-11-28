<script lang="ts">
  import Eraser from '@lucide/svelte/icons/eraser'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'

  // The what-if edits a lens view is drawn from, and the way back to
  // what is on disk: one badge and one button at the start of every lens
  // view's actions (3.10.2: every lens says it the same way).
  interface Props {
    files: string[]
    onreset: () => void
  }

  let { files, onreset }: Props = $props()
</script>

{#if files.length}
  <span title={'What-if edits in open tabs, never saved:\n' + files.join('\n')}><Badge tone="warn" solid>What-if · {files.length}</Badge></span>
  <Button size="sm" tone="clear" icon={Eraser} title="Reset the what-if edits ({files.length} {files.length === 1 ? 'file' : 'files'})" onclick={onreset}>Reset</Button>
{/if}
