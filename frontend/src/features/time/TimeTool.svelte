<script lang="ts">
  import { toolById } from '../../lib/tools'
  import TabbedTool from '../shared/TabbedTool.svelte'
  import CronTab from './CronTab.svelte'
  import DurationsTab from './DurationsTab.svelte'
  import FormatsTab from './FormatsTab.svelte'
  import ZonesTab from './ZonesTab.svelte'
  import TimestampTab from './TimestampTab.svelte'

  let { active }: { active: boolean } = $props()
</script>

<TabbedTool tool={toolById('time')!} {active} tabs={{ timestamp: TimestampTab, durations: DurationsTab, zones: ZonesTab, formats: FormatsTab, cron: CronTab }} />
