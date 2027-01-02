<script lang="ts" module>
  import type { State } from './state'

  /** A run that can be shown instead. */
  export interface RunChoice {
    key: number
    name: string
    sub: string
    state: State
    on: boolean
  }
</script>

<script lang="ts">
  import { DropdownMenu } from 'bits-ui'
  import ChevronDown from '@lucide/svelte/icons/chevron-down'
  import Plus from '@lucide/svelte/icons/plus'
  import { stateLook } from './states'

  // The run's name, which opens the other runs loaded.
  interface Props {
    name: string
    /** Worked out when the menu opens. */
    choices: () => RunChoice[]
    onpick: (key: number) => void
    onother: () => void
    open?: boolean
  }

  let { name, choices, onpick, onother, open = $bindable(false) }: Props = $props()
</script>

<DropdownMenu.Root bind:open>
  <DropdownMenu.Trigger class="replay-runs" title="{name}: choose a run (R)">
    <span>{name}</span><ChevronDown size={12} />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content class="codec-menu" align="start" sideOffset={6} aria-label="Runs">
      {@const list = choices()}
      <DropdownMenu.RadioGroup value={String(list.find((r) => r.on)?.key ?? '')} onValueChange={(v) => onpick(Number(v))}>
        <DropdownMenu.GroupHeading class="replay-runs-head">{list.length === 1 ? '1 run loaded' : `${list.length} runs loaded`}</DropdownMenu.GroupHeading>
        {#each list as r (r.key)}
          {@const look = stateLook[r.state]}
          <DropdownMenu.RadioItem value={String(r.key)} class="codec-menu-item replay-run {r.on ? 'on' : ''}">
            <span class="codec-menu-icon" style:color={look.colour}><look.icon size={14} /></span>
            <span class="two"><b>{r.name}</b><span>{r.sub}</span></span>
          </DropdownMenu.RadioItem>
        {/each}
      </DropdownMenu.RadioGroup>
      <DropdownMenu.Separator class="codec-menu-sep" />
      <DropdownMenu.Item class="codec-menu-item" onSelect={onother}>
        <span class="codec-menu-icon"><Plus size={14} /></span>Another run…
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>

<style>
  :global(.replay-runs) {
    min-width: 60px;
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: none;
    border: 1px solid transparent;
    border-radius: var(--r-md);
  }
  :global(.replay-runs span) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  :global(.replay-runs svg) {
    flex: none;
    color: var(--fg-1);
  }
  :global(.replay-runs:hover),
  :global(.replay-runs[data-state='open']) {
    background: var(--bg-3);
    border-color: var(--border);
  }
  :global(.replay-runs-head) {
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  :global(.codec-menu-item.replay-run) {
    height: 44px;
  }
  :global(.codec-menu-item.replay-run.on) {
    background: var(--bg-3);
  }
  .two {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .two b,
  .two span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .two b {
    font-family: var(--font-mono);
    font-weight: var(--fw-regular);
  }
  .two span {
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
</style>
