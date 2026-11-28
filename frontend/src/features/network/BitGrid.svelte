<script lang="ts">
  import { hueVar } from '../../lib/tools'
  import { addressBits } from './bits'

  // An address as its bits, a group to a cell row: the network part in
  // one colour and the host part in another when a prefix is given.
  let { address, version, prefix }: { address: string; version: 4 | 6; prefix?: number } = $props()

  const groups = $derived(addressBits(address, version))
  const isHost = (i: number) => prefix !== undefined && i >= prefix
  const hue = (i: number) => hueVar(isHost(i) ? 'peach' : 'teal')
</script>

<div class="octets" class:v6={version === 6}>
  {#each groups as g, gi (gi)}
    <div class="octet">
      <div class="bits" style:--n={g.bits.length}>
        {#each g.bits as b, bi (bi)}
          <span class="bit hued" class:host={isHost(gi * g.bits.length + bi)} style:--tool={hue(gi * g.bits.length + bi)}>{b}</span>
        {/each}
      </div>
      <div class="label"><code>{g.label}</code><span>{version === 4 ? 'octet' : 'group'} {gi + 1}</span></div>
    </div>
  {/each}
</div>

<style>
  .octets {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--s-3) var(--s-4);
    padding: var(--s-4);
  }
  @media (max-width: 900px) {
    .octets {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  .bits {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: 3px;
  }
  .bit {
    height: calc(var(--control-h) + 4px);
    display: grid;
    place-items: center;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--tool-accent);
    background: var(--tool-accent-soft);
    border: 1px solid transparent;
    border-radius: var(--r-sm);
  }
  /* Outlined rather than filled, so the parts differ without colour too. */
  .bit.host {
    background: none;
    border-color: var(--tool-line);
  }
  .v6 .bit {
    height: var(--control-h-sm);
    font-size: var(--fs-xs);
  }
  .label {
    display: flex;
    align-items: baseline;
    gap: var(--s-2);
    margin-top: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  code {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
</style>
