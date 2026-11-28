<script lang="ts">
  import { untrack } from 'svelte'
  import Check from '@lucide/svelte/icons/check'
  import Copy from '@lucide/svelte/icons/copy'
  import Search from '@lucide/svelte/icons/search'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Waypoints from '@lucide/svelte/icons/waypoints'
  import X from '@lucide/svelte/icons/x'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { cidrContains, cidrDetails, cidrSplit, groupDigits, overlaps, type Listed, type Overlap, type Range, type Subnets } from '../../lib/api/net'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { Job, TextJob } from '../shared/job.svelte'
  import { toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import BitGrid from './BitGrid.svelte'

  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  let mode = $state<'range' | 'list'>('range')
  let field = $state<HTMLInputElement>()

  // One range: details, then subnets and an address check on demand.
  const job = new TextJob<{ range: Range }>()
  const split = new Job<Subnets>()
  const check = new Job<{ contains: boolean }>()
  let splitTo = $state<number | null>(null)
  let address = $state('')

  $effect(() => {
    const input = job.input.trim()
    untrack(() => job.schedule(input ? () => cidrDetails(input) : null))
  })
  // A range handed over by smart paste.
  $effect(() => {
    const v = handoff.take('network', 'cidr')
    if (v !== null)
      untrack(() => {
        mode = 'range'
        job.input = v
      })
  })
  const range = $derived(job.result?.range)
  const maxBits = $derived(range?.version === 6 ? 128 : 32)
  // A new range starts the splitter two bits down (four subnets).
  $effect(() => {
    const r = range
    untrack(() => {
      if (r && (splitTo === null || splitTo < r.prefix || splitTo > maxBits)) splitTo = Math.min(r.prefix + 2, maxBits)
    })
  })
  $effect(() => {
    const r = range
    const to = splitTo
    untrack(() => split.schedule(r && to !== null && to >= r.prefix && to <= maxBits ? () => cidrSplit(r.cidr, to) : null, 120))
  })
  $effect(() => {
    const r = range
    const a = address.trim()
    untrack(() => check.schedule(r && a ? () => cidrContains(r.cidr, a) : null))
  })

  const kindTone = (k: string) => (k === 'public' ? 'neutral' : k === 'mixed' ? 'warn' : 'accent')
  const rows = $derived(
    range
      ? [
          { label: 'Range', value: range.cidr, hue: 'cyan' as Hue },
          { label: 'Network', value: range.network, hue: 'teal' as Hue },
          { label: 'Broadcast', value: range.broadcast, hue: 'peach' as Hue },
          { label: 'First host', value: range.first, hue: 'lime' as Hue },
          { label: 'Last host', value: range.last, hue: 'lime' as Hue },
          { label: 'Netmask', value: range.mask, hue: 'indigo' as Hue },
          { label: 'Wildcard', value: range.wildcard, hue: 'violet' as Hue },
          { label: 'Addresses', value: groupDigits(range.addresses), copy: range.addresses, hue: 'orchid' as Hue },
          { label: 'Usable hosts', value: groupDigits(range.hosts), copy: range.hosts, hue: 'pink' as Hue },
        ]
      : [],
  )
  const facts = $derived(rows.filter((r): r is typeof r & { value: string } => !!r.value))
  // The usual splits: one, two, four and eight bits down.
  const splitChoices = $derived(range ? [1, 2, 4, 8].map((d) => range.prefix + d).filter((p) => p <= maxBits) : [])
  const subnetHues: Hue[] = ['teal', 'cyan', 'indigo', 'violet']
  const copyAll = () => copyText(facts.map((f) => `${f.label}: ${f.copy ?? f.value}`).join('\n'), 'Range')

  // A list: which ranges overlap which.
  let listText = $state('')
  const list = new Job<{ ranges: Listed[]; overlaps: Overlap[] }>()
  $effect(() => {
    const lines = listText.split('\n')
    const any = lines.some((l) => l.replace(/#.*/, '').trim())
    untrack(() => list.schedule(any ? () => overlaps(lines) : null, 200))
  })
  const ranges = $derived(list.result?.ranges ?? [])
  const pairs = $derived(list.result?.overlaps ?? [])
  const clashes = $derived.by(() => {
    const m = new Map<number, string[]>()
    const note = (i: number, s: string) => m.set(i, [...(m.get(i) ?? []), s])
    for (const p of pairs) {
      const a = ranges[p.a].cidr!
      const b = ranges[p.b].cidr!
      // Numbers are the list's own (blank and comment lines aren't counted).
      if (p.relation === 'same') {
        note(p.a, `same as #${p.b + 1}`)
        note(p.b, `same as #${p.a + 1}`)
      } else {
        note(p.a, `contains #${p.b + 1} ${b}`)
        note(p.b, `inside #${p.a + 1} ${a}`)
      }
    }
    return m
  })

  function sample() {
    if (mode === 'range') job.input = '10.20.0.0/16'
    else listText = '10.0.0.0/16      # hub VNet\n10.1.0.0/16      # spoke: shop\n10.1.8.0/21      # spoke: shop AKS nodes\n10.2.0.0/16      # spoke: data\n172.16.0.0/16    # AKS pod CIDR\n10.0.0.0/16      # spoke: legacy\n'
  }
  function clear() {
    if (mode === 'range') {
      job.clear()
      address = ''
      field?.focus()
    } else {
      listText = ''
      list.reset()
    }
  }
  const copy = () => (mode === 'range' ? range && copyText(range.cidr, 'Range') : split.result && copyText(split.result.subnets.join('\n'), 'Subnets'))

  function run() {
    const input = job.input.trim()
    if (mode === 'range') job.run(input ? () => cidrDetails(input) : null)
    else {
      const lines = listText.split('\n')
      list.run(() => overlaps(lines))
    }
  }

  toolShortcuts(() => active, { run, copy, clear })
  toolCommands(() => active, () => [
    { id: 'cidr.range', title: 'CIDR: One range in detail', group: 'Network', run: () => (mode = 'range') },
    { id: 'cidr.list', title: 'CIDR: Check a list for overlaps', group: 'Network', run: () => (mode = 'list') },
  ])
  toolStatus(() => active, () => {
    if (mode === 'list') {
      if (list.error) return { text: list.error.message, tone: 'err' }
      if (!list.result) return { text: 'Ready' }
      const bad = ranges.filter((r) => r.error).length
      const text = `${ranges.length} ranges · ${pairs.length ? `${pairs.length} overlap${pairs.length === 1 ? '' : 's'}` : 'no overlaps'}${bad ? ` · ${bad} skipped` : ''}`
      return { text, tone: pairs.length ? 'warn' : 'ok' }
    }
    if (job.error) return { text: 'Not a CIDR range', tone: 'err' }
    if (range) return { text: `${range.cidr} · IPv${range.version} · ${groupDigits(range.hosts)} hosts · ${range.kind}`, tone: 'ok' }
    return { text: 'Ready' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <SegmentedControl
      label="CIDR mode"
      soft
      bind:value={mode}
      options={[
        { value: 'range', label: 'Range', title: 'One range in detail, split into subnets' },
        { value: 'list', label: 'Overlaps', title: 'A list of ranges checked for overlaps' },
      ]}
    />
  {/snippet}
  {#snippet body()}
    {#if mode === 'range'}
      <LineInput bind:value={job.input} bind:field label="CIDR range" invalid={!!job.error} onclear={clear} placeholder="10.0.0.0/16, 2001:db8::/48, 10.0.0.0 255.255.0.0 or one address">
        {#snippet actions()}
          {#if range}<Badge tone="ok" icon={Check}>IPv{range.version}</Badge>{/if}
          <Button size="sm" icon={Copy} tone="copy" disabled={!range} onclick={copyAll}>Copy all</Button>
        {/snippet}
        {#if !range}<p class="hint">IPv4 or IPv6, as address/length, an address and netmask, or one address. An address inside a range (10.0.0.5/24) shows the range it belongs to.</p>{/if}
      </LineInput>
      {#if job.error}
        <ErrorBanner error={job.error} />
      {/if}
      {#if range}
        <div class="facts">
          {#each facts as f (f.label)}
            <div class="fact hued" style:--tool={hueVar(f.hue)}>
              <span class="cap">{f.label}</span>
              <span class="fv"><code>{f.value}</code><IconButton icon={Copy} tone="copy" size="sm" label="Copy {f.label}" onclick={() => copyText(f.copy ?? f.value, f.label)} /></span>
            </div>
          {/each}
        </div>

        <Pane title="The {maxBits} bits" grow={false}>
          {#snippet meta()}
            <Badge tone={kindTone(range.kind)}>{range.kind}</Badge>
            {#if range.host}<span class="meta">of the network; {range.host} was given</span>{/if}
          {/snippet}
          {#snippet actions()}
            <span class="legend">
              <span class="k hued" style:--tool={hueVar('teal')}><span class="sw"></span>network · {range.prefix}</span>
              <span class="k hued" style:--tool={hueVar('peach')}><span class="sw"></span>host · {maxBits - range.prefix}</span>
            </span>
          {/snippet}
          <BitGrid address={range.network} version={range.version} prefix={range.prefix} />
        </Pane>

        <div class="pair">
          <Pane title="Subnets" grow={false}>
            {#snippet meta()}
              {#if split.result}<span class="meta">{groupDigits(split.result.count)} × /{splitTo}, {groupDigits(split.result.each.hosts)} hosts each</span>{/if}
            {/snippet}
            {#snippet actions()}
              {#if splitChoices.length}
                <span class="lbl">Prefix</span>
                <SegmentedControl label="Subnet prefix length" soft bind:value={() => String(splitTo), (v) => (splitTo = Number(v))} options={splitChoices.map((p) => ({ value: String(p), label: '/' + p }))} />
              {/if}
              <input class="num" type="number" min={range.prefix} max={maxBits} bind:value={splitTo} aria-label="Subnet prefix length" title="Any prefix length" />
              <IconButton icon={Copy} tone="copy" label="Copy the subnets" size="sm" disabled={!split.result} onclick={() => split.result && copyText(split.result.subnets.join('\n'), 'Subnets')} />
            {/snippet}
            {#if split.error}<ErrorBanner error={split.error} />{/if}
            {#if split.result}
              {@const subs = split.result.subnets}
              <div class="strip-wrap">
                <div class="strip" aria-hidden="true">
                  {#each subs.slice(0, 64) as s, i (s)}<span class="hued" style:--tool={hueVar(subnetHues[i % subnetHues.length])}></span>{/each}
                </div>
                <div class="ends"><code>{range.network}</code><code>{range.broadcast ?? range.last}</code></div>
              </div>
              <div class="scroll">
              <table class="subnets">
                <thead><tr><th>Subnet</th><th class="n">Hosts</th><th><span class="sr">Copy</span></th></tr></thead>
                <tbody>
                  {#each subs as s, i (s)}
                    <tr>
                      <td><span class="sub hued" style:--tool={hueVar(subnetHues[i % subnetHues.length])}><span class="sw"></span><code>{s}</code></span></td>
                      <td class="n"><code>{groupDigits(split.result.each.hosts)}</code></td>
                      <td class="n"><IconButton icon={Copy} tone="copy" size="sm" label="Copy {s}" onclick={() => copyText(s, 'Subnet')} /></td>
                    </tr>
                  {/each}
                </tbody>
              </table>
              </div>
              {#if split.result.truncated}<p class="hint pad">The first {subs.length} of {groupDigits(split.result.count)}.</p>{/if}
            {/if}
          </Pane>
          <Pane title="Is an address inside?" grow={false}>
            <div class="check">
              <span class="box">
                <Search size={14} aria-hidden="true" />
                <input bind:value={address} placeholder="e.g. {range.first}" aria-label="Address to check" spellcheck="false" autocomplete="off" />
              </span>
              {#if check.error}
                <ErrorBanner error={check.error} />
              {:else if check.result}
                {@const yes = check.result.contains}
                <Card hue status={yes ? 'ok' : 'err'}>
                  <div class="said">
                    <Tile icon={yes ? Check : X} solid status={yes ? 'ok' : 'err'} />
                    <div class="who">
                      <span class="strong">{yes ? 'Inside' : 'Outside'} {range.cidr}</span>
                      <code class="meta">{address.trim()}</code>
                    </div>
                  </div>
                </Card>
              {/if}
            </div>
          </Pane>
        </div>
      {:else if !job.error}
        <Pane title="Range" grow={false}>
          <EmptyState icon={Waypoints} title="The range in detail appears here" description="Network, broadcast, first and last host, netmask, wildcard and how many hosts it holds; then split it into subnets.">
            <Button size="sm" onclick={sample}>Try a sample</Button>
          </EmptyState>
        </Pane>
      {/if}
    {:else}
      <Pane title="Ranges" grow={false}>
        {#snippet meta()}<span class="meta">one per line · # starts a comment</span>{/snippet}
        <textarea bind:value={listText} rows="8" placeholder={'10.0.0.0/16   # hub\n10.1.0.0/16   # spoke\n172.16.0.0/16 # pod CIDR'} aria-label="Ranges, one per line" spellcheck="false"></textarea>
      </Pane>
      {#if list.error}
        <ErrorBanner error={list.error} />
      {/if}
      {#if ranges.length}
        <Pane title="Result" grow={false}>
          {#snippet meta()}
            {#if pairs.length}<Badge tone="warn">{pairs.length} overlap{pairs.length === 1 ? '' : 's'}</Badge>{:else}<Badge tone="ok">no overlaps</Badge>{/if}
          {/snippet}
          <ol class="list">
            {#each ranges as r, i (i)}
              {@const notes = clashes.get(i)}
              <li class:bad={!!r.error} class:clash={!!notes}>
                <span class="no">{i + 1}</span>
                <Tile icon={r.error ? X : notes ? TriangleAlert : Check} size="sm" status={r.error ? 'err' : notes ? 'warn' : 'ok'} />
                <span class="what"><code>{r.cidr ?? r.input}</code>{#if r.note}<span class="name">{r.note}</span>{/if}</span>
                {#if r.error}
                  <span class="note err">{r.error}</span>
                {:else if notes}
                  <span class="note warn">{notes.join('; ')}</span>
                {:else}
                  <span class="note ok">no overlap</span>
                {/if}
              </li>
            {/each}
          </ol>
        </Pane>
      {:else if !list.error}
        <Pane title="Result" grow={false}>
          <EmptyState icon={Waypoints} title="Overlaps appear here" description="Paste your VNets, VPCs, subnets, pod and service ranges; ranges that share addresses are marked.">
            <Button size="sm" onclick={sample}>Try a sample</Button>
          </EmptyState>
        </Pane>
      {/if}
    {/if}
  {/snippet}
</ToolLayout>

<style>
  .hint,
  .meta {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .hint.pad {
    padding: 0 var(--s-4) var(--s-3);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .lbl {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  /* The range's numbers as cards, each with a line in its own colour. */
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: var(--s-3);
  }
  .fact {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    padding: var(--s-3) var(--s-3) var(--s-2) var(--s-4);
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-accent);
    border-radius: var(--r-lg);
    min-width: 0;
  }
  .fv {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-width: 0;
  }
  .fv code {
    flex: 0 1 auto;
    min-width: 0;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .legend {
    display: inline-flex;
    gap: var(--s-3);
  }
  .k {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .sw {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .pair {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr);
    gap: var(--s-3);
    align-items: start;
  }
  @media (max-width: 900px) {
    .pair {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .strip-wrap {
    padding: var(--s-3) var(--s-4) var(--s-1);
  }
  .strip {
    display: flex;
    gap: 2px;
    height: 12px;
    border-radius: var(--r-full);
    overflow: hidden;
  }
  .strip span {
    flex: 1;
    background: var(--tool-accent);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    margin-top: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .scroll {
    max-height: 320px;
    overflow: auto;
  }
  .subnets {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  .subnets th {
    padding: var(--s-2) var(--s-4);
    text-align: left;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid var(--border);
  }
  .subnets td {
    padding: var(--s-1) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .subnets tr:last-child td {
    border-bottom: none;
  }
  .subnets .n {
    text-align: right;
  }
  .sub {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .subnets code {
    color: var(--fg-0);
    user-select: all;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .num {
    width: 64px;
    height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .num:focus {
    outline: none;
    border-color: var(--accent);
  }
  .check {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-4);
  }
  .box {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    height: var(--control-h);
    padding: 0 var(--s-2);
    color: var(--fg-2);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .box:focus-within {
    border-color: var(--accent);
  }
  .box input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    color: var(--fg-0);
    background: none;
    border: none;
  }
  .box input:focus {
    outline: none;
  }
  .said {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .strong {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  textarea {
    display: block;
    width: calc(100% - 2 * var(--s-3));
    margin: var(--s-3);
    padding: var(--s-2);
    resize: vertical;
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    line-height: var(--lh-code);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  textarea:focus {
    outline: none;
    border-color: var(--accent);
  }
  .list {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    list-style: none;
  }
  .list li {
    display: grid;
    grid-template-columns: 2em auto minmax(160px, auto) 1fr;
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-1);
    border-bottom: 1px solid var(--border);
  }
  .list li:last-child {
    border-bottom: none;
  }
  .list li.clash {
    background: var(--warn-soft);
  }
  .no {
    font-size: var(--fs-sm);
    color: var(--fg-2);
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .what {
    display: flex;
    flex-direction: column;
  }
  .list code {
    font-size: var(--fs-md);
    color: var(--fg-0);
  }
  .name {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .note {
    font-size: var(--fs-sm);
  }
  .note.ok {
    color: var(--fg-2);
  }
  .note.warn {
    color: var(--warn);
  }
  .note.err {
    color: var(--err);
  }
  .list li.bad code {
    color: var(--fg-2);
    text-decoration: line-through;
  }
</style>
