<script lang="ts">
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import Copy from '@lucide/svelte/icons/copy'
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Search from '@lucide/svelte/icons/search'
  import ShieldCheck from '@lucide/svelte/icons/shield-check'
  import Badge from '../../lib/components/Badge.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { sizeLabel } from '../shared/detect'
  import { untrack } from 'svelte'
  import { isAbort } from '../../lib/api/client'
  import { sanitizeAll, sanitizeText, type SanitizeFinding, type SanitizeOptions } from '../../lib/api/text'
  import Button from '../../lib/components/Button.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { cleared, toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // Sanitize (decision 104): a text with secrets, addresses and names
  // taken out before it is shared, each value the same stand-in
  // wherever it is; what was found, each with a box to keep it.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  let input = $state('')
  let opts = $state<SanitizeOptions>(sanitizeAll())
  let wordsText = $state('')
  let output = $state('')
  let findings = $state.raw<SanitizeFinding[]>([])
  let error = $state<string | null>(null)
  let editor = $state<CodeView>()
  let again = $state(0)
  let ran = 0

  // Text handed over by Smart paste (it saw secrets in it), taken by
  // the tab on screen (the same tool can be open in two tabs).
  $effect(() => {
    void handoff.pending
    if (!active) return
    const v = handoff.take('text', 'sanitize')
    if (v !== null) untrack(() => (input = v))
  })

  $effect(() => {
    const text = input
    const o: SanitizeOptions = { ...opts, words: wordsText.split(',').map((w) => w.trim()).filter(Boolean), keep: [...opts.keep] }
    const now = again !== ran
    ran = again
    if (!text) {
      output = ''
      findings = []
      error = null
      return
    }
    const c = new AbortController()
    const t = setTimeout(
      () => {
        sanitizeText(text, o, c.signal)
          .then((r) => {
            output = r.text
            findings = r.findings
            error = null
          })
          .catch((e) => {
            if (isAbort(e)) return
            // Not the last text's result: it isn't this one's, and Copy
            // mustn't hand it over as if it were.
            output = ''
            findings = []
            error = e instanceof Error ? e.message : String(e)
          })
      },
      now ? 0 : 200,
    )
    return () => {
      clearTimeout(t)
      c.abort()
    }
  })

  const kinds: { key: keyof SanitizeOptions; finding: SanitizeFinding['kind']; label: string; title: string }[] = [
    { key: 'secrets', finding: 'secret', label: 'Secrets', title: 'password=, tokens and keys, connection strings, JWTs, private keys, passwords in URLs' },
    { key: 'emails', finding: 'email', label: 'Emails', title: 'email addresses' },
    { key: 'ips', finding: 'ip', label: 'IP addresses', title: 'IPv4 and IPv6, not loopback' },
    { key: 'hosts', finding: 'host', label: 'Hosts', title: 'host names with a domain (not github.com and the like)' },
    { key: 'uuids', finding: 'uuid', label: 'UUIDs', title: 'UUIDs, such as subscription and tenant ids' },
    { key: 'azure', finding: 'azure', label: 'Azure names', title: 'resource group and resource names in Azure ids' },
    { key: 'users', finding: 'user', label: 'User names', title: 'the user in /home/name, /Users/name and C:\\Users\\name' },
  ]
  const kindLabel: Record<SanitizeFinding['kind'], string> = { secret: 'Secret', email: 'Email', ip: 'IP address', host: 'Host name', uuid: 'UUID', azure: 'Azure name', user: 'User name', word: 'Your words' }
  // Each kind in a colour of its own: its option and what was found of it.
  const kindHue: Record<SanitizeFinding['kind'], Hue> = { secret: 'orchid', email: 'pink', ip: 'cyan', host: 'teal', uuid: 'indigo', azure: 'violet', user: 'lime', word: 'peach' }
  const kindsFound = $derived(new Set(findings.filter((f) => !f.kept).map((f) => f.kind)).size)

  async function paste() {
    try {
      input = await navigator.clipboard.readText()
    } catch {
      toast('Clipboard access was blocked — paste with Ctrl+V instead', 'warn')
    }
  }

  function setKept(f: SanitizeFinding, kept: boolean) {
    opts.keep = kept ? [...opts.keep, f.value] : opts.keep.filter((v) => v !== f.value)
  }
  const replaced = $derived(findings.filter((f) => !f.kept).reduce((n, f) => n + f.count, 0))

  function clear() {
    const was = { input, keep: opts.keep }
    if (was.input) cleared(() => input || ((input = was.input), (opts.keep = was.keep)))
    input = ''
    opts.keep = []
    editor?.focus()
  }
  const sample = `2026-11-07T10:02:11Z level=error msg="POST https://orders.contoso.internal/api/v1/pay failed" user=jane.doe@contoso.com ip=10.24.3.17 trace=3f2504e0-4f89-11d3-9a0c-0305e82c3301
db: Server=sql-prod-01.contoso.com;User Id=app;Password=Winter2026!;Encrypt=true
Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJqYW5lIn0.c2lnbmF0dXJlLXNpZw
file C:\\Users\\jdoe\\src\\orders\\appsettings.json, from 203.0.113.9 via 52.174.10.8
/subscriptions/3f2504e0-4f89-11d3-9a0c-0305e82c3301/resourceGroups/rg-orders-prod/providers/Microsoft.KeyVault/vaults/kv-orders`

  toolShortcuts(() => active, { run: () => again++, copy: () => output && copyText(output, 'Sanitized text'), clear })
  toolStatus(() => active, () => {
    if (error) return { text: error, tone: 'err' }
    if (!input) return { text: 'Paste what you will share' }
    if (!findings.length) return { text: 'Nothing found to take out; still, read it before you share it', tone: 'ok' }
    return { text: `${replaced} replaced, ${findings.length} different values`, tone: 'ok' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" icon={Copy} tone="copy" disabled={!output} onclick={() => copyText(output, 'Sanitized text')}>Copy sanitized</Button>
  {/snippet}
  {#snippet bar()}
    {#each kinds as k (k.key)}
      <span class="kind-opt hued" style:--tool={hueVar(kindHue[k.finding])}>
        <span class="sw" aria-hidden="true"></span>
        <Toggle checked={opts[k.key] as boolean} label={k.label} title={k.title} onchange={(v) => ((opts[k.key] as boolean) = v)} />
      </span>
    {/each}
    <span class="sep" aria-hidden="true"></span>
    <Toggle bind:checked={opts.keepPrivate} label="Keep private IPs" title="leave 10.x, 172.16–31.x, 192.168.x and fd00::/8 as they are" />
    <Toggle bind:checked={opts.mask} label="Mask instead of naming" title="write ••• for everything instead of stand-ins like 192.0.2.1 and user-1@example.com" />
    <span class="sep" aria-hidden="true"></span>
    <label class="words hued" style:--tool={hueVar(kindHue.word)}>
      <span class="sw" aria-hidden="true"></span>
      <span>Your own words</span>
      <input class="text" bind:value={wordsText} placeholder="contoso, orders" spellcheck="false" />
    </label>
  {/snippet}
  {#snippet body()}
    {#if error}
      <ErrorNote message={error} />
    {/if}
    <div class="room">
    <div class="grid">
      <Pane title="Your text" top={false}>
        {#snippet meta()}{#if input}<Badge>{sizeLabel(input)}</Badge>{/if}{/snippet}
        {#snippet actions()}
          <IconButton icon={ClipboardPaste} tone="open" label="Paste from clipboard" size="sm" onclick={paste} />
          <IconButton icon={Eraser} tone="clear" label="Clear" shortcut="Escape" size="sm" disabled={!input} onclick={clear} />
        {/snippet}
        <CodeView bind:this={editor} bind:value={input} label="Your text" placeholder="Paste a log, a config or an error you are about to share" wrap />
      </Pane>
      <Pane title="Sanitized">
        {#snippet meta()}{#if input && findings.length}<Badge tone="ok" icon={ShieldCheck}>{replaced} replaced</Badge>{/if}{/snippet}
        {#snippet actions()}
          <IconButton icon={Copy} tone="copy" label="Copy the sanitized text" size="sm" disabled={!output} onclick={() => copyText(output, 'Sanitized text')} />
        {/snippet}
        {#if input}
          <CodeView value={output} label="Sanitized" readonly wrap />
        {:else}
          <EmptyState icon={ShieldCheck} title="What you can share appears here" description="Secrets, emails, IP addresses, host names, UUIDs, Azure names and user names taken out, each value the same stand-in wherever it is, so the text still reads. A safety net, not a guarantee: read it before you share it.">
            <Button size="sm" onclick={() => (input = sample)}>Try a sample</Button>
          </EmptyState>
        {/if}
      </Pane>
      <Pane title="Found" top={false}>
        {#snippet lead()}<Search size={14} class="found-ic" />{/snippet}
        {#snippet meta()}{#if findings.length}<span>{replaced} in {kindsFound} {kindsFound === 1 ? 'kind' : 'kinds'}</span>{/if}{/snippet}
        {#if findings.length}
          <ul class="found">
            {#each findings as f (f.kind + f.value)}
              <li class="hued" class:kept={f.kept} style:--tool={hueVar(kindHue[f.kind])}>
                <span class="stripe" aria-hidden="true"></span>
                <span class="what">
                  <code class="was">{f.kind === 'secret' && !f.kept ? f.value.slice(0, 3) + '…' : f.value}</code>
                  <span class="how">
                    {kindLabel[f.kind]} · {f.count} {f.count === 1 ? 'time' : 'times'}
                    {#if f.kept}· kept as it is{:else}→ <code class="to">{f.replacement}</code>{/if}
                  </span>
                </span>
                <label class="replace">
                  <input type="checkbox" checked={!f.kept} aria-label="Replace {f.value}" onchange={(e) => setKept(f, !e.currentTarget.checked)} />
                  Replace
                </label>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="none">{input ? 'Nothing found to take out. Still, read it before you share it.' : 'What is found is listed here: untick one to keep it as it is.'}</p>
        {/if}
      </Pane>
    </div>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .kind-opt,
  .words {
    display: inline-flex;
    align-items: center;
    gap: var(--s-2);
  }
  .sw {
    flex: none;
    width: var(--s-2);
    height: var(--s-2);
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .sep {
    width: 1px;
    height: 20px;
    background: var(--border);
  }
  .words {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .text {
    width: 220px;
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-1);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .text:focus {
    outline: 2px solid var(--tool-accent);
    outline-offset: -1px;
  }
  /* Your text, the copy to share, and what was found, side by side;
     the list goes under the two when there is no room beside them. */
  .room {
    flex: 1;
    min-height: 420px;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(240px, 300px);
    gap: var(--s-3);
  }
  @container (max-width: 1000px) {
    .grid {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: minmax(300px, 1fr) auto;
    }
    .grid > :global(:last-child) {
      grid-column: 1 / -1;
    }
  }
  @container (max-width: 600px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: repeat(2, minmax(260px, 1fr)) auto;
    }
  }
  .grid :global(.found-ic) {
    color: var(--tool-accent);
  }
  .found {
    flex: 1;
    min-height: 0;
    overflow: auto;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .found li {
    display: grid;
    grid-template-columns: 4px minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .stripe {
    align-self: stretch;
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .kept .stripe {
    background: var(--bg-4);
  }
  .what {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  code {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .was {
    font-size: var(--fs-sm);
    color: var(--fg-0);
  }
  .kept .was {
    color: var(--fg-2);
  }
  .how {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .to {
    color: var(--tool-accent);
  }
  .replace {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-1);
  }
  .replace input {
    accent-color: var(--tool-accent);
  }
  .none {
    padding: var(--s-4) var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
</style>
