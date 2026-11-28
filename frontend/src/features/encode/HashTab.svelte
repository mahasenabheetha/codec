<script lang="ts">
  import { persisted } from '../../lib/stores/persist.svelte'
  import { untrack } from 'svelte'
  import Copy from '@lucide/svelte/icons/copy'
  import Eye from '@lucide/svelte/icons/eye'
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import Check from '@lucide/svelte/icons/check'
  import FingerprintPattern from '@lucide/svelte/icons/fingerprint-pattern'
  import Hash from '@lucide/svelte/icons/hash'
  import KeyRound from '@lucide/svelte/icons/key-round'
  import type CodeView from '../../lib/components/CodeView.svelte'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { hash, type Digest } from '../../lib/api/encode'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import InputPane from '../shared/InputPane.svelte'
  import Pane from '../shared/Pane.svelte'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import { TextJob } from '../shared/job.svelte'
  import { samples } from '../shared/samples'
  import { toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'

  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  const job = new TextJob<{ digests: Digest[]; hmac: boolean }>()
  let hmac = $state(false)
  let key = $state('')
  let showKey = $state(false)
  // How digests are written is a display choice, remembered (3.10.2).
  const formatPref = persisted<'hex' | 'base64'>('hash.format', 'hex')
  let format = $state(formatPref.value)
  $effect(() => {
    formatPref.value = format
  })
  let expected = $state('')
  let editor = $state<CodeView>()

  // The exact text is hashed: spaces and line breaks count.
  const call = () => {
    const input = job.input
    const k = hmac ? key : null
    if (!input) return null
    return () => hash(input, k)
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c))
  })

  const digests = $derived(job.result?.digests ?? [])
  const value = (d: Digest) => (format === 'hex' ? d.hex : d.base64)
  // A pasted digest is matched in either form, ignoring case and spaces in hex.
  const want = $derived(expected.trim().replace(/\s+/g, ''))
  const matchOf = (d: Digest) => !!want && (d.hex === want.toLowerCase() || d.base64 === want)
  const matched = $derived(digests.find(matchOf))
  const prefix = $derived(job.result?.hmac ? 'HMAC-' : '')

  const algHue: Record<string, Hue> = { 'SHA-256': 'violet', 'SHA-384': 'orchid', 'SHA-512': 'indigo', 'SHA-1': 'peach', MD5: 'pink' }
  const hues: Hue[] = ['indigo', 'violet', 'orchid', 'pink', 'peach', 'lime', 'teal', 'cyan']
  const print = $derived.by(() => {
    const d = digests[0]
    if (!d) return null
    const bytes = Array.from({ length: d.hex.length / 2 }, (_, i) => parseInt(d.hex.slice(i * 2, i * 2 + 2), 16))
    return { algorithm: d.algorithm, bytes }
  })

  const run = () => job.run(call())
  const copy = () => digests[0] && copyText(value(digests[0]), prefix + digests[0].algorithm)
  const copyAll = () => copyText(digests.map((d) => `${prefix}${d.algorithm}  ${value(d)}`).join('\n'), 'All digests')
  function clear() {
    job.clear()
    editor?.focus()
  }
  const sample = () => (job.input = samples.hash)

  toolShortcuts(() => active, { run, copy, clear })
  toolCommands(() => active, () => [
    { id: 'hash.hmac', title: 'Hash: Toggle HMAC', group: 'Hash', run: () => (hmac = !hmac) },
    { id: 'hash.format', title: 'Hash: Switch hex / base64', group: 'Hash', run: () => (format = format === 'hex' ? 'base64' : 'hex') },
  ])
  toolStatus(() => active, () => {
    if (job.error) return { text: 'Hashing failed', tone: 'err' }
    if (!job.result) return { text: hmac ? 'Ready · HMAC' : 'Ready to hash' }
    if (want) return matched ? { text: `Matches ${prefix}${matched.algorithm}`, tone: 'ok' } : { text: 'No digest matches the expected value', tone: 'warn' }
    return { text: job.result.hmac ? 'HMACs computed' : 'Hashed', tone: 'ok' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet input()}
    <InputPane session={job} bind:editor onclear={clear} placeholder="Text to hash — exactly as typed, spaces and line breaks included" onpaste={run}>
      {#snippet footer()}
        <div class="opt">
          <span class="lbl">Written as</span>
          <SegmentedControl
            label="Format"
            soft
            bind:value={format}
            options={[
              { value: 'hex', label: 'Hex' },
              { value: 'base64', label: 'Base64' },
            ]}
          />
        </div>
        <Card>
          <div class="hmac">
          <div class="opt">
            <Toggle label="HMAC" bind:checked={hmac} title="Keyed hashes (HMAC) instead of plain digests" />
            <span class="dim">keyed hash</span>
          </div>
          {#if hmac}
            <label class="field">
              <span class="lbl">Key</span>
              <span class="box">
                <KeyRound size={14} aria-hidden="true" />
                <input type={showKey ? 'text' : 'password'} bind:value={key} placeholder="Key" autocomplete="off" spellcheck="false" />
                <IconButton icon={showKey ? EyeOff : Eye} label={showKey ? 'Hide key' : 'Show key'} size="sm" onclick={() => (showKey = !showKey)} />
              </span>
            </label>
          {/if}
          </div>
        </Card>
        <label class="field">
          <span class="lbl">Expected</span>
          <span class="box" class:ok={!!matched} class:warn={!!want && !!job.result && !matched}>
            <input bind:value={expected} placeholder="Paste a digest to compare (hex or base64)" spellcheck="false" autocomplete="off" />
            {#if matched}<Badge tone="ok" icon={Check}>Matches {prefix}{matched.algorithm}</Badge>
            {:else if want && job.result}<Badge tone="warn">No match</Badge>{/if}
          </span>
        </label>
      {/snippet}
    </InputPane>
  {/snippet}
  {#snippet output()}
    <Pane title={job.result?.hmac ? 'HMAC' : 'Digests'}>
      {#snippet meta()}{#if digests.length}<Badge>{digests.length} algorithms</Badge>{/if}{/snippet}
      {#snippet actions()}
        <Button size="sm" icon={Copy} tone="copy" disabled={!digests.length} onclick={copyAll}>Copy all</Button>
      {/snippet}
      {#if job.error}
        <ErrorBanner error={job.error} />
      {/if}
      {#if job.result}
        <div class="list">
          {#each digests as d (d.algorithm)}
            {@const hit = matchOf(d)}
            <div class="row hued" class:hit style:--tool={hueVar(algHue[d.algorithm] ?? 'teal')}>
              <div class="name">
                <Tile icon={Hash} size="sm" solid status={hit ? 'ok' : undefined} />
                <span>{prefix}{d.algorithm}</span>
              </div>
              <div class="val">
                <code>{value(d)}</code>
                <span class="bits">
                  {d.hex.length * 4} bits · {value(d).length} {format === 'hex' ? 'hex' : 'base64'} characters{#if d.weak}&nbsp;· not for security, fine for checksums{/if}
                </span>
              </div>
              <IconButton icon={Copy} tone="copy" label="Copy {prefix}{d.algorithm}" size="sm" onclick={() => copyText(value(d), prefix + d.algorithm)} />
            </div>
          {/each}
          {#if print}
            <div class="print">
              <div class="cells" role="img" aria-label="Fingerprint of the {prefix}{print.algorithm} value">
                {#each print.bytes as b, i (i)}
                  <span class="hued" style:--tool={hueVar(hues[b % 8])} style:--mix="{40 + Math.round((b / 255) * 60)}%"></span>
                {/each}
              </div>
              <div class="about">
                <span class="title">Fingerprint</span>
                <span class="dim">The {print.bytes.length} bytes of {prefix}{print.algorithm} as colours. If two pictures differ, the digests differ; to check a match, paste the expected digest into Expected.</span>
                <div class="strip" aria-hidden="true">
                  {#each print.bytes as b, i (i)}<span class="hued" style:--tool={hueVar(hues[(b >> 3) % 8])}></span>{/each}
                </div>
              </div>
            </div>
          {/if}
        </div>
      {:else if !job.error}
        <EmptyState
          icon={FingerprintPattern}
          title="Digests appear here"
          description="SHA-256, SHA-384, SHA-512, SHA-1 and MD5 of the text. MD5 and SHA-1 are for checksums, not security."
        >
          <Button size="sm" onclick={sample}>Try a sample</Button>
        </EmptyState>
      {/if}
    </Pane>
  {/snippet}
</ToolLayout>

<style>
  .opt {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .lbl {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .dim {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .hmac {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .box {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    height: var(--control-h);
    padding: 0 var(--s-1) 0 var(--s-2);
    color: var(--fg-2);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .box:focus-within {
    border-color: var(--accent);
  }
  .box.ok {
    border-color: var(--ok);
  }
  .box.warn {
    border-color: var(--warn);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: none;
    border: none;
  }
  input:focus {
    outline: none;
  }
  .list {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
  }
  .row {
    display: grid;
    grid-template-columns: 120px minmax(0, max-content) auto;
    justify-content: start;
    align-items: start;
    gap: var(--s-3);
    padding: var(--s-3) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .row.hit {
    background: var(--ok-soft);
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .val {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    min-width: 0;
  }
  code {
    font-size: var(--fs-md);
    line-height: var(--lh-code);
    color: var(--fg-0);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .bits {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  /* The first digest's bytes as colours: a picture to compare at a glance. */
  .print {
    display: flex;
    align-items: center;
    gap: var(--s-5);
    padding: var(--s-4);
  }
  .cells {
    flex: none;
    display: grid;
    grid-template-columns: repeat(8, 18px);
    gap: 3px;
    padding: var(--s-2);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .cells span {
    height: 18px;
    border-radius: var(--r-sm);
    background: color-mix(in srgb, var(--tool-accent) var(--mix), var(--bg-2));
  }
  .about {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .title {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .about .dim {
    font-size: var(--fs-sm);
  }
  .strip {
    display: flex;
    height: 10px;
    margin-top: var(--s-1);
    border-radius: var(--r-full);
    overflow: hidden;
  }
  .strip span {
    flex: 1;
    background: var(--tool-accent);
  }
</style>
