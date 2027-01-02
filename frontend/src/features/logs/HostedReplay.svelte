<script lang="ts">
  import type { ComponentProps } from 'svelte'
  import LogReplay from './LogReplay.svelte'
  import { provideViewer, type LogViewer } from './viewer.svelte'

  // A Log viewer tab's replay, shown by another view.
  let { viewer, ...rest }: { viewer: LogViewer } & ComponentProps<typeof LogReplay> = $props()
  // svelte-ignore state_referenced_locally
  provideViewer(viewer) // keyed by its host: another tab is another instance
</script>

<LogReplay {...rest} />
