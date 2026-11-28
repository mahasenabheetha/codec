<script lang="ts">
  import Binary from '@lucide/svelte/icons/binary'
  import Play from '@lucide/svelte/icons/play'
  import Dices from '@lucide/svelte/icons/dices'
  import ArrowRight from '@lucide/svelte/icons/arrow-right'
  import ChartColumn from '@lucide/svelte/icons/chart-column'
  import type CodeView from '../../lib/components/CodeView.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { displayLanguage } from '../shared/detect'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { toolById } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { formatShortcut } from '../../lib/utils/platform'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import InputPane from '../shared/InputPane.svelte'
  import OutputPane from '../shared/OutputPane.svelte'
  import { samples } from '../shared/samples'
  import { liveTransform } from '../shared/transform.svelte'
  import { untrack, type Snippet } from 'svelte'
  import type { Base64Tab } from './tabs.svelte'
  import { toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // One Base64 tab: its own input, direction and options (decision 97).
  let { tab, active, strip }: { tab: Base64Tab; active: boolean; strip: Snippet } = $props()

  const tool = toolById('base64')!
  const t = untrack(() => tab) // a tab component lives with one tab (keyed)
  const session = t.session
  let editor = $state<CodeView>()

  const encoding = $derived(t.mode === 'b64-encode')
  const options = () => ({ mode: t.mode, urlSafe: t.urlSafe, prettyJSON: t.mode === 'b64-decode' && t.prettyJSON })
  liveTransform(session, options)

  const run = () => session.run(options())
  const copy = () => copyText(session.output)
  function clear() {
    session.clear()
    editor?.focus()
  }
  // Swapping also flips direction: encode → swap → decode round-trips.
  function swap() {
    if (!session.output) return
    session.input = session.output
    t.mode = encoding ? 'b64-decode' : 'b64-encode'
    editor?.focus()
  }
  function sample() {
    session.input = encoding ? samples.base64Encode : samples.base64Decode
  }

  // The band: both sides as rows of cells, as long as each other (the
  // longer one full), each cell shaded by the text it stands for, and
  // what the size did. Bytes come from the base64 itself, so pretty JSON
  // doesn't change them.
  const CELLS = 64
  const size = (n: number) => (n < 1024 ? `${n} B` : n < 1 << 20 ? `${(n / 1024).toFixed(1)} KB` : `${(n / (1 << 20)).toFixed(1)} MB`)
  const facts = $derived.by(() => {
    if (!session.result) return null
    const out = session.output
    if (encoding) {
      const bytes = new TextEncoder().encode(session.input).length
      return { b64: out, text: session.input, chars: out.length, bytes, padded: out.endsWith('=') }
    }
    const b64 = session.input.replace(/\s+/g, '')
    const pad = b64.match(/=*$/)?.[0].length ?? 0
    return { b64, text: out, chars: b64.length, bytes: Math.floor(((b64.length - pad) * 3) / 4), padded: pad > 0 }
  })
  function cells(text: string, n: number, of: number) {
    const filled = Math.max(1, Math.round((CELLS * n) / Math.max(of, 1)))
    return Array.from({ length: CELLS }, (_, i) => (i < filled && text ? 0.35 + (text.charCodeAt(Math.floor((i * text.length) / filled)) % 11) / 18 : 0))
  }
  const sides = $derived.by(() => {
    if (!facts) return []
    const big = Math.max(facts.chars, facts.bytes)
    const b64 = { label: 'base64', n: facts.chars, size: `${facts.chars.toLocaleString()} chars`, cells: cells(facts.b64, facts.chars, big) }
    const text = { label: displayLanguage(facts.text) === 'json' ? 'UTF-8 JSON' : 'text', n: facts.bytes, size: size(facts.bytes), cells: cells(facts.text, facts.bytes, big) }
    return encoding ? [text, b64] : [b64, text]
  })
  const change = $derived.by(() => {
    if (!facts?.chars || !facts.bytes) return ''
    return encoding ? `${Math.round((facts.chars / facts.bytes - 1) * 100)}% larger encoded` : `${Math.round((1 - facts.bytes / facts.chars) * 100)}% smaller decoded`
  })

  toolShortcuts(() => active, { run, copy, clear, swap })
  toolCommands(() => active, () => [
    { id: 'base64.encode', title: 'Base64: Encode', group: 'Base64', run: () => (t.mode = 'b64-encode') },
    { id: 'base64.decode', title: 'Base64: Decode', group: 'Base64', run: () => (t.mode = 'b64-decode') },
    { id: 'base64.urlsafe', title: 'Base64: Toggle URL-safe alphabet', group: 'Base64', run: () => (t.urlSafe = !t.urlSafe) },
    { id: 'base64.pretty', title: 'Base64: Toggle pretty JSON when decoding', group: 'Base64', run: () => (t.prettyJSON = !t.prettyJSON) },
    { id: 'base64.swap', title: 'Base64: Use output as input', group: 'Base64', shortcut: 'Alt+S', run: swap },
  ])
  toolStatus(() => active, () => {
    if (session.error) return { text: encoding ? 'Encoding failed' : 'Not valid base64', tone: 'err' }
    if (session.result) return { text: `${encoding ? 'Encoded' : 'Decoded'}${t.urlSafe ? ' · URL-safe' : ''}`, tone: 'ok' }
    return { text: encoding ? 'Ready to encode' : 'Ready to decode' }
  })
</script>

{#snippet band()}
  {#if facts}
    <div class="sizes">
      {#each sides as s, i (i)}
        {#if i}<Tile icon={ArrowRight} solid />{/if}
        <div class="side">
          <div class="side-h"><span class="cap">{i ? 'Output' : 'Input'} · {s.label}</span><span class="n">{s.size}</span></div>
          <div class="cells" aria-hidden="true">
            {#each s.cells as o, j (j)}<span class:empty={!o} style:opacity={o || undefined}></span>{/each}
          </div>
        </div>
      {/each}
      <Card class="ratio">
        <Tile icon={ChartColumn} />
        <div class="ratio-t">
          {#if change}<p class="head">{change}</p>{/if}
          <p class="sub">{facts.chars.toLocaleString()} chars, {facts.bytes.toLocaleString()} bytes · {facts.padded ? 'padded' : 'no padding'} · {t.urlSafe ? 'URL-safe' : 'standard'} alphabet</p>
        </div>
      </Card>
    </div>
  {/if}
{/snippet}

<ToolLayout {tool} band={facts ? band : undefined}>
  {#snippet tabs()}{@render strip()}{/snippet}
  {#snippet controls()}
    <SegmentedControl
      label="Direction"
      bind:value={t.mode}
      options={[
        { value: 'b64-encode', label: 'Encode' },
        { value: 'b64-decode', label: 'Decode' },
      ]}
    />
    <Toggle label="URL-safe" bind:checked={t.urlSafe} title="Use - and _ instead of + and / (JWTs, URLs)" />
    {#if !encoding}
      <Toggle label="Pretty JSON" bind:checked={t.prettyJSON} title="Indent decoded JSON; off shows the bytes exactly as decoded" />
    {/if}
  {/snippet}
  {#snippet actions()}
    <Button variant="ghost" icon={Dices} tone="run" onclick={sample}>Try a sample</Button>
    <Button variant="primary" icon={Play} tone="run" onclick={run} title={formatShortcut('Mod+Enter')}>
      {encoding ? 'Encode' : 'Decode'}
    </Button>
  {/snippet}
  {#snippet input()}
    <InputPane
      {session}
      bind:editor
      onclear={clear}
      placeholder={encoding ? 'Text to encode…' : 'Base64 to decode — whitespace and missing padding are fine'}
      onpaste={run}
    />
  {/snippet}
  {#snippet output()}
    <OutputPane
      {session}
      emptyIcon={Binary}
      emptyTitle={encoding ? 'Encoded text appears here' : 'Decoded text appears here'}
      emptyDescription="Type or paste on the left. Decoded JSON is pretty-printed automatically."
      onsample={sample}
      onswap={swap}
    />
  {/snippet}
</ToolLayout>

<style>
  .sizes {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) minmax(220px, 320px);
    align-items: center;
    gap: var(--s-4);
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-width: 0;
  }
  .side-h {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--s-2);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .n {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .cells {
    display: grid;
    grid-template-columns: repeat(32, minmax(0, 1fr));
    gap: 2px;
  }
  .cells span {
    height: var(--s-2);
    border-radius: var(--r-sm);
    background: var(--tool-accent);
  }
  .cells span.empty {
    background: none;
    border: 1px dashed var(--border-strong);
  }
  .sizes > :global(.ratio) {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .ratio-t {
    min-width: 0;
  }
  .head {
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .sub {
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  @container (max-width: 900px) {
    .sizes {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    }
    .sizes > :global(.ratio) {
      grid-column: 1 / -1;
    }
  }
</style>
