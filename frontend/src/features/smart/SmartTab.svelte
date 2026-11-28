<script lang="ts">
  import Sparkles from '@lucide/svelte/icons/sparkles'
  import WandSparkles from '@lucide/svelte/icons/wand-sparkles'
  import Dices from '@lucide/svelte/icons/dices'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import Lock from '@lucide/svelte/icons/lock'
  import Eraser from '@lucide/svelte/icons/eraser'
  import type CodeView from '../../lib/components/CodeView.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import type { Kind, TransformResponse } from '../../lib/api/transform'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { hueVar, toolById } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { formatShortcut } from '../../lib/utils/platform'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import InputPane from '../shared/InputPane.svelte'
  import OutputPane from '../shared/OutputPane.svelte'
  import { samples } from '../shared/samples'
  import { liveTransform } from '../shared/transform.svelte'
  import { untrack, type Snippet } from 'svelte'
  import type { PasteTab } from './tabs.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import JwtView from '../jwt/JwtView.svelte'
  import AnsibleView from '../ansible/AnsibleView.svelte'

  // One Smart paste tab: its own paste and result (decision 97).
  let { tab, active, strip }: { tab: PasteTab; active: boolean; strip: Snippet } = $props()

  const tool = toolById('smart')!
  const session = untrack(() => tab.session) // a tab component lives with one tab (keyed)
  let editor = $state<CodeView>()

  // What auto-detect read, what it did, and the tool that kind belongs
  // to (its icon and colour), for each kind the engine reports.
  const detected: Record<Kind, [what: string, did: string, tool: string]> = {
    json: ['JSON', 'encoded to base64', 'json'],
    base64: ['Base64', 'decoded', 'base64'],
    jwt: ['JWT', 'decoded', 'jwt'],
    ansible: ['Ansible log', 'analysed', 'ansible'],
    epoch: ['Epoch timestamp', 'read', 'time'],
    url: ['URL-encoded', 'decoded', 'encode'],
    cron: ['Cron expression', 'explained', 'time'],
    log: ['Log', 'summarised', 'logs'],
    cidr: ['CIDR range', 'described', 'network'],
    ip: ['IP address', 'converted', 'network'],
    curl: ['curl command', 'read as a fetch', 'network'],
    csv: ['CSV', 'read as a table', 'text'],
    tsv: ['TSV', 'read as a table', 'text'],
    jsonc: ['JSONC', 'written as JSON', 'json'],
    json5: ['JSON5', 'written as JSON', 'json'],
    uuid: ['UUID', 'read', 'encode'],
    ulid: ['ULID', 'read', 'encode'],
    colour: ['Hex colour', 'described', 'colour'],
    command: ['Command', 'explained', 'commands'],
    unknown: ['Not recognised', 'shown as it is', 'smart'],
  }
  const read = $derived.by(() => {
    const r = session.result
    if (!r) return null
    const [what, did, id] = detected[r.kind]
    const t = toolById(r.utility?.tool ?? id) ?? tool
    return { what, did, icon: t.icon, hue: hueVar(t.hue) }
  })
  // Where the full tool for a Utilities kind lives.
  const openLabel: Record<string, string> = {
    timestamp: 'Open in Timestamp',
    url: 'Open in URL',
    cron: 'Open in Cron',
    viewer: 'Open in Log viewer',
    cidr: 'Open in CIDR',
    ip: 'Open in IP',
    http: 'Open in HTTP',
    table: 'Open in CSV & TSV',
    format: 'Open in JSON & YAML',
    explain: 'Open in Commands',
    uuid: 'Open in UUID',
    '': 'Open in Colour',
  }
  // Secrets in what was pasted: offer Sanitize before it goes anywhere.
  const secrets = $derived(session.result?.secrets ?? (session.error?.body?.secrets as number | undefined) ?? 0)
  function openSanitize() {
    handoff.send('text', 'sanitize', session.input)
  }

  function openUtility() {
    const u = session.result?.utility
    if (u) handoff.send(u.tool, u.tab, session.input.trim())
  }

  const options = () => ({ mode: 'auto' as const })
  liveTransform(session, options)

  const run = () => session.run(options())
  const copy = () => copyText(session.output)
  function clear() {
    session.clear()
    editor?.focus()
  }
  function swap() {
    if (!session.output) return
    session.input = session.output
    editor?.focus()
  }

  const sampleOrder = [samples.json, samples.base64Decode, samples.jwt, samples.ansible]
  let sampleIndex = 0
  function sample() {
    session.input = sampleOrder[sampleIndex++ % sampleOrder.length]
  }

  toolShortcuts(() => active, { run, copy, clear, swap })
  toolStatus(() => active, () => {
    if (session.error) return { text: session.error.message, tone: 'err' }
    if (session.result) return { text: `Detected ${session.result.kind}`, tone: 'ok' }
    return { text: 'Paste anything' }
  })
</script>

<ToolLayout {tool}>
  {#snippet tabs()}{@render strip()}{/snippet}
  {#snippet actions()}
    <Button variant="ghost" icon={Dices} tone="run" onclick={sample}>Try a sample</Button>
    <Button variant="primary" icon={WandSparkles} tone="run" onclick={run} title={formatShortcut('Mod+Enter')}>Transform</Button>
  {/snippet}
  {#snippet band()}
    <div class="detected">
      <span class="cap">Detected</span>
      {#if read}
        <div class="read hued" style:--tool={read.hue}>
          <Tile icon={read.icon} size="sm" solid />
          <span class="what">{read.what}</span>
          <span class="did"><ArrowRight size={12} /> {read.did}</span>
        </div>
        {#if session.result?.utility}
          <Button size="sm" tone="open" icon={ArrowRight} onclick={openUtility}>{openLabel[session.result.utility.tab]}</Button>
        {/if}
      {:else}
        <span class="none">{session.busy ? 'Reading…' : 'Paste anything: what codec reads it as shows here'}</span>
      {/if}
    </div>
    {#if secrets}
      <div class="secrets">
        <Lock size={14} />
        <span><strong>It has {secrets === 1 ? 'a secret' : `${secrets} secrets`}:</strong> take {secrets === 1 ? 'it' : 'them'} out before you share it.</span>
        <Button size="sm" icon={Eraser} tone="clear" onclick={openSanitize}>Sanitize a copy</Button>
      </div>
    {/if}
  {/snippet}
  {#snippet input()}
    <InputPane
      {session}
      bind:editor
      onclear={clear}
      language="auto"
      placeholder="Paste JSON, base64, a JWT, an Ansible task log, an epoch timestamp, URL-encoded text, a cron expression or a command line — codec figures out which"
      onpaste={run}
    />
  {/snippet}
  {#snippet output()}
    <OutputPane
      {session}
      emptyIcon={Sparkles}
      emptyTitle="The obvious transformation appears here"
      emptyDescription="JSON is encoded, base64 decoded (JSON inside is pretty-printed), JWTs expanded, Ansible logs analysed; epoch timestamps, URL-encoded text and cron expressions are read and open in their tools; a log — an app's, a pipeline's or a build's, an access log, syslog, Kubernetes events — opens in the Log viewer; a command line (git, kubectl, docker, Linux…) is explained part by part."
      onsample={sample}
      onswap={swap}
      view={session.result?.jwt || session.result?.task ? rich : undefined}
    />
  {/snippet}
</ToolLayout>

{#snippet rich(res: TransformResponse)}
  {#if res.jwt}
    <JwtView jwt={res.jwt} />
  {:else if res.task}
    <AnsibleView task={res.task} />
  {/if}
{/snippet}

<style>
  .detected {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-3);
    min-height: calc(var(--control-h) + var(--s-3));
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .read {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3) var(--s-2) var(--s-2);
    background: var(--tool-accent-soft);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-lg);
  }
  .what {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .did {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .none {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .secrets {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2) var(--s-3);
    margin-top: var(--s-3);
    padding: var(--s-2) var(--s-2) var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--warn-soft);
    border-radius: var(--r-md);
  }
  .secrets > :global(svg) {
    color: var(--warn);
  }
  .secrets > span {
    flex: 1;
    min-width: 0;
  }
  .secrets strong {
    font-weight: var(--fw-semibold);
  }
</style>
