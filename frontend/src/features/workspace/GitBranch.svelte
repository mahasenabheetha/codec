<script lang="ts">
  import GitBranchIcon from '@lucide/svelte/icons/git-branch'
  import GitCommit from '@lucide/svelte/icons/git-commit-horizontal'
  import { workspace as ws } from './workspace.svelte'

  // The open folder's Git branch (3.13.0), in the Explorer header and
  // the bar above an open file. Read from .git/HEAD, again whenever the
  // window gets the focus; nothing shows outside a repository.
  // plain: no chip, a line of small text (under the Explorer's folder name).
  let { max = '160px', plain = false }: { max?: string; plain?: boolean } = $props()

  const label = $derived(ws.git.branch ?? (ws.git.commit ? `detached · ${ws.git.commit}` : ''))
  const title = $derived(ws.git.branch ? `On branch ${ws.git.branch}` : `HEAD is detached at ${ws.git.commit}`)
</script>

{#if label}
  <span class="branch" class:plain {title} style:--max={max}>
    {#if ws.git.branch}<GitBranchIcon size={12} aria-hidden="true" />{:else}<GitCommit size={12} aria-hidden="true" />{/if}
    <span class="text"><span class="sr-only">Git branch: </span>{label}</span>
  </span>
{/if}

<style>
  .branch {
    flex: 0 1 auto;
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    min-width: 0;
    max-width: var(--max);
    height: 20px;
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-1);
    background: var(--bg-3);
    border-radius: var(--r-sm);
  }
  .plain {
    max-width: 100%;
    height: auto;
    padding: 0;
    color: var(--fg-2);
    background: none;
  }
  .branch :global(svg) {
    flex: none;
    color: var(--tool-accent, var(--accent));
  }
  .text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
