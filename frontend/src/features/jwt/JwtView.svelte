<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Clock from '@lucide/svelte/icons/clock'
  import FileText from '@lucide/svelte/icons/file-text'
  import Info from '@lucide/svelte/icons/info'
  import Lock from '@lucide/svelte/icons/lock'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Badge from '../../lib/components/Badge.svelte'
  import Card from '../../lib/components/Card.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import Tooltip from '../../lib/components/Tooltip.svelte'
  import type { JwtParts } from '../../lib/api/transform'
  import { hueVar } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { absolute, relative, validity } from './time'

  // Rich view of a decoded token: validity at a glance with where now
  // falls between issued and expiry, claims as a readable table (the raw
  // JSON one switch away), and the header and signature in the colours
  // of their parts of the token.
  let { jwt }: { jwt: JwtParts } = $props()

  const header = $derived(parse(jwt.header))
  const payload = $derived(parse(jwt.payload))
  const validityState = $derived(validity(payload.exp, payload.nbf))

  let tab = $state<'claims' | 'json'>('claims')

  const known: Record<string, string> = {
    iss: 'Issuer: who made it',
    sub: 'Subject: who the token is about',
    aud: 'Audience: who should accept it',
    exp: 'Expires at',
    nbf: 'Not before',
    iat: 'Issued at',
    jti: 'Token ID',
  }
  const timeClaims = new Set(['exp', 'nbf', 'iat', 'auth_time'])
  // What an alg means; a family for the sizes it comes in.
  function algName(alg: string): string {
    const m = /^(HS|RS|ES|PS)(256|384|512)$/.exec(alg)
    if (m) return `${{ HS: 'HMAC', RS: 'RSA', ES: 'ECDSA', PS: 'RSA-PSS' }[m[1]]} with SHA-${m[2]}`
    if (alg === 'EdDSA') return 'Edwards-curve signature'
    if (alg === 'none') return 'no signature at all'
    return ''
  }

  function parse(s: string): Record<string, unknown> {
    try {
      const v = JSON.parse(s)
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
    } catch {
      return {}
    }
  }

  function show(v: unknown): string {
    return typeof v === 'string' ? v : JSON.stringify(v)
  }
  function means(key: string, v: unknown): string {
    if (known[key]) return known[key]
    if (Array.isArray(v)) return `Custom claim · ${v.length} ${v.length === 1 ? 'item' : 'items'}`
    if (v && typeof v === 'object') return `Custom claim · ${Object.keys(v).length} keys`
    return 'Custom claim'
  }

  // Registered claims first in RFC order, then the rest as issued.
  const claims = $derived.by(() => {
    const keys = Object.keys(payload)
    const ordered = Object.keys(known).filter((k) => k in payload)
    return [...ordered, ...keys.filter((k) => !(k in known))]
  })
  /** A value as it is copied: a string as it is, anything else as JSON. */
  const raw = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

  const verdict = $derived.by(() => {
    switch (validityState) {
      case 'valid':
        return { tone: 'ok' as const, icon: CircleCheck, text: `Valid · expires ${relative(payload.exp as number)}` }
      case 'expired':
        return { tone: 'err' as const, icon: CircleX, text: `Expired ${relative(payload.exp as number)}` }
      case 'not-yet':
        return { tone: 'warn' as const, icon: TriangleAlert, text: `Not valid until ${relative(payload.nbf as number)}` }
      default:
        return { tone: 'neutral' as const, icon: Clock, text: 'No expiry' }
    }
  })
  // Issued (or valid from) to expiry, and where now falls on it.
  const span = $derived.by(() => {
    const end = payload.exp
    const from = typeof payload.iat === 'number' ? 'iat' : typeof payload.nbf === 'number' ? 'nbf' : ''
    const start = from ? (payload[from] as number) : undefined
    if (typeof end !== 'number' || start === undefined || end <= start) return null
    const now = Date.now() / 1000
    const at = Math.min(1, Math.max(0, (now - start) / (end - start)))
    return { from, start, end, at, now }
  })
  const clock = (s: number) => new Date(s * 1000).toLocaleTimeString(undefined, { timeStyle: 'short' })
</script>

<div class="jwt" style:--part-a={hueVar('pink')} style:--part-c={hueVar('cyan')}>
  <Card class="validity">
    <div class="verdict">
      <Badge tone={verdict.tone} icon={verdict.icon} solid={verdict.tone !== 'neutral'}>{verdict.text}</Badge>
      <div class="tags">
        {#if header.alg}<Badge tone={header.alg === 'none' ? 'err' : 'accent'} mono>{show(header.alg)}</Badge>{/if}
        {#if header.typ}<Badge>{show(header.typ)}</Badge>{/if}
        <Tooltip text="codec decodes tokens; it never verifies signatures (that needs the signing key).">
          {#snippet children(props)}
            <button {...props} type="button" class="unverified"><Badge tone="warn" icon={TriangleAlert}>unverified</Badge></button>
          {/snippet}
        </Tooltip>
      </div>
    </div>
    {#if span}
      <div class="span {verdict.tone}">
        <div class="track" aria-hidden="true">
          <i style:width="{span.at * 100}%"></i>
          <span class="dot a"></span>
          <span class="now" style:left="{span.at * 100}%"></span>
          <span class="dot c"></span>
        </div>
        <div class="ends">
          <span><strong class="a">{span.from} · {span.from === 'iat' ? 'issued' : 'valid from'}</strong><span class="t">{absolute(span.start)}</span></span>
          <span class="mid"><strong>now</strong><span class="t">{clock(span.now)}</span></span>
          <span class="end"><strong class="c">exp · expires</strong><span class="t">{absolute(span.end)}</span></span>
        </div>
      </div>
    {/if}
  </Card>

  <div class="grid">
    <section class="box top" aria-label="Payload">
      <header>
        <SegmentedControl soft label="Token view" bind:value={tab} options={[{ value: 'claims', label: 'Claims', count: claims.length }, { value: 'json', label: 'JSON' }]} />
        <span class="spacer"></span>
        <IconButton icon={Copy} tone="copy" label="Copy the payload" size="sm" onclick={() => copyText(JSON.stringify(payload, null, 2), 'Payload')} />
      </header>
      {#if tab === 'claims'}
        <table>
          <thead><tr><th>Claim</th><th>Value</th><th>Means</th></tr></thead>
          <tbody>
            {#each claims as key (key)}
              {@const value = payload[key]}
              <tr>
                <td><code class="key">{key}</code></td>
                <td>
                  {#if timeClaims.has(key) && typeof value === 'number'}
                    <span class="val"><span class="mono num" title="The claim as written: seconds since 1970">{value}</span><IconButton icon={Copy} tone="copy" label="Copy {key}" size="sm" onclick={() => copyText(raw(value), key)} /></span>
                    <span class="when">{absolute(value)} · {relative(value)}</span>
                  {:else}
                    <span class="val"><span class="mono" class:str={typeof value === 'string'}>{show(value)}</span><IconButton icon={Copy} tone="copy" label="Copy {key}" size="sm" onclick={() => copyText(raw(value), key)} /></span>
                  {/if}
                </td>
                <td class="means">{means(key, value)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="code"><CodeView value={JSON.stringify({ header, payload }, null, 2)} label="Token JSON" language="json" readonly /></div>
      {/if}
    </section>

    <div class="side">
      <section class="box top hued" style:--tool="var(--part-a)" aria-label="Header">
        <header><Tile icon={FileText} size="sm" solid /><h3>Header</h3></header>
        {#each Object.entries(header) as [key, value] (key)}
          {@const named = key === 'alg' && typeof value === 'string' ? algName(value) : ''}
          <div class="vr">
            <code class="key">{key}</code>
            <span class="v">{show(value)}{#if named}<span class="dim"> · {named}</span>{/if}</span>
            <IconButton icon={Copy} tone="copy" label="Copy {key}" size="sm" onclick={() => copyText(raw(value), key)} />
          </div>
        {/each}
      </section>
      <section class="box top hued" style:--tool="var(--part-c)" aria-label="Signature">
        <header>
          <Tile icon={Lock} size="sm" solid /><h3>Signature</h3>
          <span class="spacer"></span>
          <IconButton icon={Copy} tone="copy" label="Copy the signature" size="sm" onclick={() => copyText(jwt.signature, 'Signature')} />
        </header>
        <div class="sig">
          <p class="mono">{jwt.signature || '(empty)'}</p>
          <p class="note"><Info size={14} /> Not checked: codec has no key for this token, and asks for none.</p>
        </div>
      </section>
    </div>
  </div>
</div>

<style>
  .jwt {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
    container-type: inline-size;
  }
  .jwt > :global(.validity) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-3) var(--s-5);
  }
  .verdict {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-2);
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .unverified {
    display: inline-flex;
    padding: 0;
    background: none;
    border: none;
    cursor: help;
  }
  /* Issued to expiry: the part gone filled in the verdict's colour, now
     a mark across it, the two ends in the colours of the token's parts. */
  .span {
    --st: var(--fg-2);
    flex: 1 1 280px;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .span.ok {
    --st: var(--ok);
  }
  .span.err {
    --st: var(--err);
  }
  .span.warn {
    --st: var(--warn);
  }
  .track {
    position: relative;
    height: var(--s-6);
  }
  .track::before,
  .track i {
    content: '';
    position: absolute;
    left: 0;
    top: calc(50% - var(--s-1));
    height: var(--s-2);
    border-radius: var(--r-full);
  }
  .track::before {
    right: 0;
    background: color-mix(in oklab, var(--st) 22%, var(--bg-4));
  }
  .track i {
    display: block;
    background: var(--st);
  }
  .dot {
    position: absolute;
    top: calc(50% - var(--s-2));
    width: var(--s-4);
    height: var(--s-4);
    border-radius: var(--r-full);
    border: 3px solid var(--bg-2);
  }
  .dot.a {
    left: 0;
    background: color-mix(in oklab, var(--part-a) var(--tint-tool), var(--accent));
  }
  .dot.c {
    right: 0;
    background: color-mix(in oklab, var(--part-c) var(--tint-tool), var(--fg-2));
  }
  .now {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 4px;
    margin-left: -2px;
    border-radius: 2px;
    background: var(--st);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    gap: var(--s-3);
    font-size: var(--fs-sm);
  }
  .ends > span {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .ends .mid {
    align-items: center;
  }
  .ends .end {
    align-items: flex-end;
  }
  .ends strong {
    font-weight: var(--fw-semibold);
    color: var(--st);
  }
  .ends strong.a {
    color: color-mix(in oklab, var(--part-a) var(--tint-tool), var(--accent));
  }
  .ends strong.c {
    color: color-mix(in oklab, var(--part-c) var(--tint-tool), var(--fg-1));
  }
  .t {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }

  .grid {
    display: grid;
    gap: var(--s-3);
  }
  @container (min-width: 760px) {
    .grid {
      grid-template-columns: minmax(0, 62fr) minmax(0, 38fr);
      align-items: start;
    }
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    min-width: 0;
  }
  .box {
    min-width: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-2);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  .box.top {
    border-top: 3px solid var(--tool-accent);
  }
  .box header {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: 40px;
    padding: var(--s-1) var(--s-2) var(--s-1) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  h3 {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .spacer {
    flex: 1;
  }
  .code {
    height: 320px;
    display: flex;
  }
  .code > :global(*) {
    flex: 1;
    min-width: 0;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th {
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    text-align: left;
    color: var(--fg-2);
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: var(--s-2) var(--s-3);
    vertical-align: top;
    border-bottom: 1px solid var(--border);
    word-break: break-word;
  }
  tr:last-child td {
    border-bottom: none;
  }
  /* A value and its Copy button side by side (Copy right after it). */
  .val {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    max-width: 100%;
  }
  .val > span {
    min-width: 0;
  }
  .key {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    color: var(--syn-key);
  }
  .mono {
    font-family: var(--font-mono);
    color: var(--fg-0);
  }
  .str {
    color: var(--syn-string);
  }
  .num {
    font-weight: var(--fw-semibold);
  }
  .when {
    display: block;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .means {
    color: var(--fg-1);
  }

  .vr {
    display: grid;
    grid-template-columns: 64px minmax(0, max-content) auto;
    justify-content: start;
    align-items: center;
    gap: var(--s-2);
    min-height: calc(var(--control-h) + var(--s-1));
    padding: var(--s-1) var(--s-2) var(--s-1) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .vr:last-child {
    border-bottom: none;
  }
  .v {
    min-width: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    overflow-wrap: anywhere;
  }
  .dim {
    font-family: var(--font-ui);
    color: var(--fg-2);
  }
  .sig {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
  }
  .sig .mono {
    font-size: var(--fs-xs);
    word-break: break-all;
    color: var(--tool-accent);
  }
  .note {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-xs);
    color: var(--fg-0);
    background: var(--warn-soft);
    border-radius: var(--r-md);
  }
  .note :global(svg) {
    flex: none;
    color: var(--warn);
  }
</style>
