<script lang="ts">
  import { radioKeys } from '../../lib/utils/radio'
  import Working from '../../lib/components/Working.svelte'
  import { untrack } from 'svelte'
  import Copy from '@lucide/svelte/icons/copy'
  import Dices from '@lucide/svelte/icons/dices'
  import Download from '@lucide/svelte/icons/download'
  import Link from '@lucide/svelte/icons/link'
  import Lock from '@lucide/svelte/icons/lock'
  import QrCode from '@lucide/svelte/icons/qr-code'
  import Wifi from '@lucide/svelte/icons/wifi'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { makeQR, type QRCode, type QRLevel, type QRMake } from '../../lib/api/qr'
  import type { ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { Job } from '../shared/job.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // A QR code for text or a link, a Wi-Fi login a phone joins by
  // scanning, or an authenticator (TOTP) setup link; saved as PNG or SVG.
  // Made on this machine; nothing is stored.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  type Kind = 'text' | 'wifi' | 'totp'
  let kind = $state<Kind>('text')
  let text = $state('')
  const wifi = $state({ ssid: '', password: '', security: 'WPA', hidden: false })
  const totp = $state({ issuer: '', account: '', secret: '', digits: '6', period: '30', algorithm: 'SHA1' })
  let level = $state<QRLevel>('M')
  let showSecret = $state(false)
  const job = new Job<QRCode>()

  const call = () => {
    let m: QRMake
    if (kind === 'wifi') {
      if (!wifi.ssid) return null
      m = { kind, wifi: { ...wifi } }
    } else if (kind === 'totp') {
      if (!totp.account || !totp.secret) return null
      m = { kind, totp: { ...totp, digits: Number(totp.digits), period: Number(totp.period) } }
    } else {
      if (!text) return null
      m = { kind, text }
    }
    const l = level
    return () => makeQR(m, l)
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c, 200))
  })

  // A new random 160-bit secret, base32, as authenticator apps expect.
  function randomSecret() {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
    const bytes = crypto.getRandomValues(new Uint8Array(20))
    let bits = ''
    for (const b of bytes) bits += b.toString(2).padStart(8, '0')
    totp.secret = (bits.match(/.{5}/g) ?? []).map((g) => alphabet[parseInt(g, 2)]).join('')
    showSecret = true
  }

  const code = $derived(job.result)
  const fileBase = $derived(kind === 'wifi' ? `wifi-${wifi.ssid || 'network'}` : kind === 'totp' ? `totp-${totp.issuer || totp.account || 'setup'}` : 'qr-code')
  function save(ext: 'png' | 'svg') {
    if (!code) return
    const blob =
      ext === 'svg' ? new Blob([code.svg], { type: 'image/svg+xml' }) : new Blob([Uint8Array.from(atob(code.png), (ch) => ch.charCodeAt(0))], { type: 'image/png' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: `${fileBase.replace(/[^\w.-]+/g, '_')}.${ext}` })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const svgURL = $derived(code ? 'data:image/svg+xml;base64,' + btoa(code.svg) : '')
  const levels: { value: QRLevel; share: string }[] = [
    { value: 'L', share: '7%' },
    { value: 'M', share: '15%' },
    { value: 'Q', share: '25%' },
    { value: 'H', share: '30%' },
  ]
  const title = $derived(kind === 'wifi' ? wifi.ssid : kind === 'totp' ? totp.issuer || totp.account : 'Text or link')
  const lead = $derived(
    kind === 'wifi' ? `${wifi.security === 'none' ? 'Open' : wifi.security} · scan to join` : kind === 'totp' ? `${totp.digits} digits every ${totp.period} s · scan to add` : 'Scan to read',
  )
  const sample = () => ((kind = 'text'), (text = 'https://example.com/welcome'))

  toolShortcuts(() => active, { run: () => job.run(call()), copy: () => code && copyText(code.payload, 'Encoded text'), clear: () => ((text = ''), job.reset()) })
  toolStatus(() => active, () => {
    if (job.error) return { text: job.error.message, tone: 'err' }
    if (!code) return { text: 'Ready' }
    return { text: `Version ${code.version} · ${code.size}×${code.size} modules · level ${code.level} · ${new TextEncoder().encode(code.payload).length} bytes`, tone: 'ok' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet input()}
    <Pane title={kind === 'wifi' ? 'Network' : kind === 'totp' ? 'Account' : 'Text'}>
      {#snippet actions()}
        <SegmentedControl
          label="What"
          soft
          bind:value={kind}
          options={[
            { value: 'text', label: 'Text or link', icon: Link },
            { value: 'wifi', label: 'Wi-Fi', icon: Wifi, title: 'A phone joins the network by scanning' },
            { value: 'totp', label: 'Authenticator', icon: Lock, title: 'Set up a TOTP account in an authenticator app' },
          ]}
        />
      {/snippet}
      <div class="form">
        {#if kind === 'text'}
          <textarea bind:value={text} placeholder="A link, a message, anything up to 2953 bytes" spellcheck="false" aria-label="Text to encode"></textarea>
        {:else if kind === 'wifi'}
          <label>Network name (SSID)<input class="text" bind:value={wifi.ssid} spellcheck="false" /></label>
          <div class="field">
            <span class="lbl">Security</span>
            <SegmentedControl
              label="Security"
              soft
              bind:value={wifi.security}
              options={[
                { value: 'WPA', label: 'WPA / WPA2 / WPA3' },
                { value: 'WEP', label: 'WEP (old)' },
                { value: 'none', label: 'None (open)', title: 'An open network, with no password' },
              ]}
            />
          </div>
          {#if wifi.security !== 'none'}
            <label>Password<input class="text" type={showSecret ? 'text' : 'password'} bind:value={wifi.password} spellcheck="false" autocomplete="off" /></label>
            <Toggle label="Show the password" bind:checked={showSecret} />
          {/if}
          <Card class="row">
            <span class="rowtext"><strong>Hidden network</strong><span>It doesn't announce its name</span></span>
            <Toggle label="Hidden network" bind:checked={wifi.hidden} />
          </Card>
        {:else}
          <label>Issuer (the service)<input class="text" bind:value={totp.issuer} placeholder="Example Co" spellcheck="false" /></label>
          <label>Account<input class="text" bind:value={totp.account} placeholder="ann@example.com" spellcheck="false" /></label>
          <label>
            Secret (base32)
            <span class="with">
              <input class="text" type={showSecret ? 'text' : 'password'} bind:value={totp.secret} placeholder="JBSWY3DPEHPK3PXP" spellcheck="false" autocomplete="off" />
              <IconButton icon={Dices} label="A new random secret" size="sm" box onclick={randomSecret} />
            </span>
          </label>
          <Toggle label="Show the secret" bind:checked={showSecret} />
          <div class="inline">
            <Select label="Digits" bind:value={totp.digits} items={[{ value: '6', label: '6 digits' }, { value: '8', label: '8 digits' }]} />
            <Select label="Period" bind:value={totp.period} items={[{ value: '30', label: 'Every 30 s' }, { value: '60', label: 'Every 60 s' }]} />
            <Select label="Algorithm" bind:value={totp.algorithm} items={[{ value: 'SHA1', label: 'SHA-1 (what apps expect)' }, { value: 'SHA256', label: 'SHA-256' }, { value: 'SHA512', label: 'SHA-512' }]} />
          </div>
          <p class="hint">Anyone who scans this code can make the codes. Keep the secret where your service keeps it; codec doesn't store it.</p>
        {/if}

        <div class="field">
          <span class="lbl">Error correction</span>
          <div class="levels" role="radiogroup" aria-label="Error correction" tabindex="-1" onkeydown={(e) => radioKeys(e, (i) => (level = levels[i].value))}>
            {#each levels as l (l.value)}
              <button type="button" role="radio" aria-checked={level === l.value} tabindex={level === l.value ? 0 : -1} class="level" class:on={level === l.value} onclick={() => (level = l.value)}>
                <strong>{l.value}</strong>
                <span>{l.share}</span>
              </button>
            {/each}
          </div>
          <span class="note">Higher levels survive more damage or a logo on top, but make a denser code.</span>
        </div>
      </div>
    </Pane>
  {/snippet}
  {#snippet output()}
    <Pane title="QR code">
      {#snippet meta()}
        {#if code}<Badge>v{code.version} · {code.level}</Badge>{/if}
        {#if job.busy}<Working />{/if}
      {/snippet}
      {#if job.error}
        <ErrorBanner error={job.error} />
      {:else if code}
        <div class="preview">
          <div class="card"><img src={svgURL} alt="QR code" /></div>
          <strong class="name">{title}</strong>
          <span class="caption">{lead} · version {code.version} · {code.size} × {code.size}</span>
          <code class="payload" class:masked={kind !== 'text' && !showSecret}>{kind !== 'text' && !showSecret ? 'The encoded text holds a secret: show it to see it' : code.payload}</code>
          <div class="buttons">
            <Button variant="primary" icon={Download} onclick={() => save('png')}>PNG</Button>
            <Button icon={Download} onclick={() => save('svg')}>SVG</Button>
            <Button icon={Copy} tone="copy" title="Copy the encoded text (Alt+C)" onclick={() => copyText(code.payload, 'Encoded text')}>Copy text</Button>
          </div>
        </div>
      {:else}
        <EmptyState icon={QrCode} title="The code appears here" description="Scan it with a phone camera to check.">
          <Button size="sm" onclick={sample}>Try a sample</Button>
        </EmptyState>
      {/if}
    </Pane>
  {/snippet}
</ToolLayout>

<style>
  .form {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3) var(--s-4);
    overflow: auto;
  }
  label,
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .lbl {
    color: var(--fg-1);
  }
  textarea {
    flex: 1;
    min-height: 120px;
    padding: var(--s-2) var(--s-3);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    resize: none;
  }
  .text {
    height: var(--control-h);
    max-width: 420px;
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  textarea:focus,
  .text:focus {
    outline: none;
    border-color: var(--accent);
  }
  .with {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    max-width: 420px;
  }
  .with .text {
    flex: 1;
  }
  .inline {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .form :global(.row) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--s-3);
    max-width: 420px;
    padding: var(--s-2) var(--s-3);
  }
  .rowtext {
    display: flex;
    flex-direction: column;
    font-size: var(--fs-sm);
  }
  .rowtext strong {
    color: var(--fg-0);
  }
  .rowtext span {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .levels {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 96px));
    gap: var(--s-2);
  }
  .level {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: var(--s-2);
    color: var(--fg-1);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    cursor: pointer;
  }
  .level strong {
    font-size: var(--fs-lg);
    color: var(--fg-0);
  }
  .level span {
    font-size: var(--fs-xs);
  }
  .level:hover {
    border-color: var(--accent);
  }
  .level.on {
    color: var(--tool-accent);
    background: var(--tool-accent-soft);
    border-color: var(--tool-accent);
  }
  .level.on strong {
    color: var(--tool-accent);
  }
  .note {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .preview {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--s-2);
    padding: var(--s-4);
    overflow: auto;
    background: var(--tool-wash);
  }
  .card {
    display: flex;
    padding: var(--s-2);
    background: var(--bg-0);
    border: var(--s-1) solid var(--tool-line);
    border-radius: var(--r-xl);
  }
  img {
    width: min(280px, 60vw);
    aspect-ratio: 1;
    image-rendering: pixelated;
    border-radius: var(--r-md);
  }
  .name {
    margin-top: var(--s-2);
    font-size: var(--fs-xl);
    font-weight: var(--fw-bold);
    color: var(--fg-0);
    overflow-wrap: anywhere;
    text-align: center;
  }
  .caption {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .payload {
    max-width: 100%;
    font-size: var(--fs-xs);
    color: var(--fg-1);
    overflow-wrap: anywhere;
    text-align: center;
  }
  .payload.masked {
    font-family: inherit;
    color: var(--fg-2);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--s-2);
    margin-top: var(--s-2);
  }
</style>
