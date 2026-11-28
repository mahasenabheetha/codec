<script lang="ts">
  import ErrorNote from '../../lib/components/ErrorNote.svelte'
  import Copy from '@lucide/svelte/icons/copy'
  import Layers from '@lucide/svelte/icons/layers'
  import Plus from '@lucide/svelte/icons/plus'
  import QuoteIcon from '@lucide/svelte/icons/quote'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import X from '@lucide/svelte/icons/x'
  import Check from '@lucide/svelte/icons/check'
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Globe from '@lucide/svelte/icons/globe'
  import SquareTerminal from '@lucide/svelte/icons/square-terminal'
  import TextCursorInput from '@lucide/svelte/icons/text-cursor-input'
  import Badge from '../../lib/components/Badge.svelte'
  import Chip from '../../lib/components/Chip.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { toast } from '../../lib/stores/toast.svelte'
  import { sizeLabel } from '../shared/detect'
  import { isAbort } from '../../lib/api/client'
  import { quoteTargets, quoteValue, unquoteValue, type QuoteForm, type QuoteLayer, type QuoteTarget } from '../../lib/api/text'
  import Button from '../../lib/components/Button.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { cleared, toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // Quote (decision 104): a value written so a shell, a data format or a
  // language reads it back exactly, every way it can be, with why; read
  // back the other way; and quoted through layers, each in turn.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  let value = $state('')
  let target = $state('bash')
  let mode = $state<'quote' | 'unquote'>('quote')
  let layers = $state<QuoteLayer[]>([])
  let targets = $state.raw<QuoteTarget[]>([])
  let forms = $state.raw<QuoteForm[]>([])
  let notes = $state.raw<string[]>([])
  let steps = $state.raw<{ target: string; value: string }[]>([])
  let readBack = $state<string | null>(null)
  let error = $state<string | null>(null)
  let editor = $state<CodeView>()
  let again = $state(0) // Run: quote again now
  let ran = 0

  $effect(() => {
    if (!active || targets.length) return
    quoteTargets()
      .then((r) => (targets = r.targets))
      .catch(() => {})
  })

  // The value quoted (or read back) a moment after anything changes.
  $effect(() => {
    const v = value
    const t = target
    const m = mode
    const ls = layers.map((l) => ({ ...l }))
    const now = again !== ran
    ran = again
    if (!v) {
      forms = notes = steps = []
      readBack = error = null
      return
    }
    const c = new AbortController()
    const timer = setTimeout(() => {
      const job =
        m === 'unquote'
          ? unquoteValue(v, t, c.signal).then((r) => {
              readBack = r.value
              forms = []
            })
          : quoteValue(v, t, ls, c.signal).then((r) => {
              forms = r.forms
              notes = r.notes
              steps = r.steps
              readBack = null
            })
      job.then(() => (error = null)).catch((e) => {
        if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
      })
    }, now ? 0 : 120)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  })

  const groupName: Record<string, string> = { shells: 'Shells', data: 'Data', build: 'Build files', code: 'Code' }
  const targetItems = $derived(targets.map((t) => ({ value: t.id, label: `${t.name} · ${groupName[t.group] ?? t.group}` })))
  const targetName = (id: string) => targets.find((t) => t.id === id)?.name ?? id

  function addLayer() {
    layers = [...layers, { target: 'bash', before: '' }]
  }
  // The usual nesting: a command for sh -c in kubectl exec, run over ssh.
  function preset() {
    target = 'sh'
    layers = [
      { target: 'sh', before: 'kubectl exec -it {pod} -- sh -c ' },
      { target: 'bash', before: 'ssh {host} ' },
    ]
    if (!value) value = 'echo "$HOME" && ls -la'
  }

  function clear() {
    const was = value
    if (was) cleared(() => value || (value = was))
    value = ''
    editor?.focus()
  }
  const best = $derived(mode === 'unquote' ? (readBack ?? '') : (steps.at(-1)?.value ?? forms[0]?.value ?? ''))
  // Outermost first, as the quoted value is read: the command each layer
  // starts with (its first word), else its target.
  const chain = $derived([...layers.map((l) => l.before.trim().split(/\s+/)[0] || targetName(l.target)).reverse(), targetName(target)].join(' → '))
  // The value, then each layer round it, a colour each.
  const layerHue: Hue[] = ['violet', 'peach', 'cyan', 'pink', 'teal', 'lime']

  async function paste() {
    try {
      value = await navigator.clipboard.readText()
    } catch {
      toast('Clipboard access was blocked — paste with Ctrl+V instead', 'warn')
    }
  }

  toolShortcuts(() => active, { run: () => again++, copy: () => best && copyText(best, mode === 'unquote' ? 'Value' : 'Quoted value'), clear })
  toolStatus(() => active, () => {
    if (error) return { text: error, tone: 'err' }
    if (!value) return { text: 'Type or paste a value' }
    if (mode === 'unquote') return { text: `Read back from ${targetName(target)}`, tone: 'ok' }
    return notes.length ? { text: `${notes.length} ${notes.length === 1 ? 'thing' : 'things'} to know for ${targetName(target)}`, tone: 'warn' } : { text: `Quoted for ${targetName(target)}`, tone: 'ok' }
  })
</script>

{#snippet box(i: number)}
  {#if i < 0}
    <div class="box inner hued" style:--tool={hueVar(layerHue[0])}>
      <div class="box-h">
        <Tile icon={TextCursorInput} size="sm" solid />
        <span class="box-t">Your value</span>
        <span class="spacer"></span>
        <Badge tone="accent">{targetName(target)}{layers.length ? ' · layer 1' : ''}</Badge>
      </div>
      {#if value}<p class="peek">{value.length > 80 ? value.slice(0, 80) + '…' : value}</p>{/if}
    </div>
  {:else}
    {@const l = layers[i]}
    <div class="box hued" style:--tool={hueVar(layerHue[(i + 1) % layerHue.length])}>
      <div class="box-h">
        <Tile icon={i === layers.length - 1 ? Globe : SquareTerminal} size="sm" solid />
        <input class="text" bind:value={l.before} placeholder="what comes before, such as ssh host " aria-label="Layer {i + 2}: what comes before" spellcheck="false" />
        <span class="for">then quoted for</span>
        <Select label="Layer {i + 2} target" value={l.target} items={targetItems} onchange={(v) => (l.target = v)} />
        <Badge tone="accent">layer {i + 2}</Badge>
        <IconButton icon={X} label="Remove layer {i + 2}" size="sm" onclick={() => (layers = layers.filter((_, k) => k !== i))} />
      </div>
      {@render box(i - 1)}
      {#if steps[i]}
        <div class="line step"><pre>{steps[i].value}</pre><IconButton icon={Copy} tone="copy" label="Copy layer {i + 2}" size="sm" onclick={() => copyText(steps[i].value, `Layer ${i + 2}`)} /></div>
      {/if}
    </div>
  {/if}
{/snippet}

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <SegmentedControl
      soft
      label="Quote or read back"
      bind:value={mode}
      options={[
        { value: 'quote', label: 'Quote' },
        { value: 'unquote', label: 'Read back' },
      ]}
    />
  {/snippet}
  {#snippet bar()}
    <span class="lbl">{mode === 'quote' ? 'Target' : 'As written for'}</span>
    {#each targets as t (t.id)}
      <Chip selected={target === t.id} title="{t.name} · {groupName[t.group] ?? t.group}" onclick={() => (target = t.id)}>{t.name}</Chip>
    {/each}
  {/snippet}
  {#snippet body()}
    {#if error}
      <ErrorNote message={error} />
    {/if}
    <div class="room">
      <div class="grid">
        <div class="left">
          <Pane title={mode === 'quote' ? 'Your value' : 'The quoted value'} top={false} grow={false}>
            {#snippet meta()}{#if value}<span>{sizeLabel(value)}</span>{/if}{/snippet}
            {#snippet actions()}
              <IconButton icon={ClipboardPaste} tone="open" label="Paste from clipboard" size="sm" onclick={paste} />
              <IconButton icon={Eraser} tone="clear" label="Clear" shortcut="Escape" size="sm" disabled={!value} onclick={clear} />
            {/snippet}
            <div class="value">
              <CodeView bind:this={editor} bind:value label={mode === 'quote' ? 'The value as it should arrive' : 'The quoted value'} placeholder={mode === 'quote' ? "The value as it should arrive: it's $5 & \"done\"" : "A value as written for the target: 'it'\\''s'"} wrap />
            </div>
          </Pane>
          {#if mode === 'quote'}
            <Pane title="Layers">
              {#snippet lead()}<Layers size={14} class="lead-ic" />{/snippet}
              {#snippet meta()}<span>inside out</span>{/snippet}
              {#snippet actions()}
                {#if !layers.length}<Button size="sm" variant="ghost" onclick={preset}>sh -c in kubectl exec in ssh</Button>{/if}
                <Button size="sm" icon={Plus} tone="add" onclick={addLayer}>Add a layer</Button>
              {/snippet}
              <div class="layers">
                {@render box(layers.length - 1)}
                {#if !layers.length}
                  <p class="hint">A value inside a command inside another, such as a command for sh -c, run with kubectl exec, over ssh: each layer quotes the whole of the one inside it. Add a layer, or start from the usual one.</p>
                {/if}
              </div>
            </Pane>
          {/if}
        </div>

        {#if mode === 'unquote' && readBack !== null}
          {@const back = readBack}
          <Pane title="Read back">
            {#snippet meta()}<Badge tone="ok" icon={Check}>{back.length} characters</Badge>{/snippet}
            {#snippet actions()}<IconButton icon={Copy} tone="copy" label="Copy the value" size="sm" onclick={() => copyText(back, 'Value')} />{/snippet}
            <div class="out"><pre>{back}</pre></div>
            <p class="why pad">What {targetName(target)} reads from it: {back.length} characters{back.includes('\n') ? `, ${back.split('\n').length} lines` : ''}.</p>
          </Pane>
        {:else if mode === 'unquote'}
          <Pane title="Read back">
            <p class="hint">Paste a value as it is written for {targetName(target)}: what it reads from it shows here.</p>
          </Pane>
        {:else if forms.length}
          <Pane title="Quoted for {chain}">
            {#snippet meta()}{#if !notes.length}<Badge tone="ok" icon={Check}>Arrives as it is</Badge>{:else}<Badge tone="warn" icon={TriangleAlert}>{notes.length} to know</Badge>{/if}{/snippet}
            {#snippet actions()}<IconButton icon={Copy} tone="copy" label="Copy the quoted value" size="sm" onclick={() => copyText(best, 'Quoted value')} />{/snippet}
            <div class="scroll">
              {#if steps.length}
                <div class="out"><pre>{best}</pre></div>
                <p class="cap">{targetName(target)}, the ways it can be written</p>
              {/if}
              {#each forms as f, i (f.label)}
                <div class="form" class:best={i === 0 && !steps.length}>
                  <span class="label">{f.label}{#if i === 0 && forms.length > 1}<Badge tone="accent">best</Badge>{/if}</span>
                  <div class="line"><pre>{f.value}</pre><IconButton icon={Copy} tone="copy" label="Copy {f.label}" size="sm" onclick={() => copyText(f.value, f.label)} /></div>
                  <p class="why">{f.why}</p>
                </div>
              {/each}
              {#if notes.length}
                <ul class="notes">
                  {#each notes as n (n)}<li><TriangleAlert size={13} /> <span>{n}</span></li>{/each}
                </ul>
              {/if}
            </div>
          </Pane>
        {:else}
          <Pane title="Quoted">
            <EmptyState icon={QuoteIcon} title="A value, written so it arrives as it is" description="For bash, sh, PowerShell and cmd; JSON, YAML, .env and Helm --set; Makefiles and Dockerfiles; SQL, regular expressions, Go, XML and HTML. Each way it can be written, with why, and what the target would otherwise make of it.">
              <div class="tries">
                <Button size="sm" onclick={() => ((value = "it's $5 & \"done\""), (target = 'bash'))}>A shell value</Button>
                <Button size="sm" onclick={() => ((value = 'no'), (target = 'yaml'))}>no in YAML</Button>
                <Button size="sm" onclick={preset}>Through sh -c and ssh</Button>
              </div>
            </EmptyState>
          </Pane>
        {/if}
      </div>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .lbl {
    margin-right: var(--s-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .for {
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .room {
    flex: 1;
    min-height: 440px;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    gap: var(--s-3);
  }
  @container (max-width: 760px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
      grid-auto-rows: max-content;
    }
    .left > :global(*) {
      flex: none;
    }
  }
  .left {
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  .value {
    height: 120px;
    display: flex;
  }
  .value > :global(*) {
    flex: 1;
    min-width: 0;
  }
  .left :global(.lead-ic) {
    color: var(--tool-accent);
  }
  /* The layers inside out: each a box in its colour round the one
     inside it, the value at the heart. */
  .layers {
    flex: 1;
    min-height: 200px;
    overflow: auto;
    padding: var(--s-3);
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    padding: var(--s-3);
    background: var(--tool-accent-soft);
    border: 2px solid var(--tool-accent);
    border-radius: var(--r-xl);
  }
  .box.inner {
    background: var(--bg-2);
    border-radius: var(--r-lg);
  }
  .box-h {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-2);
  }
  .box-t {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .spacer {
    flex: 1;
  }
  .peek {
    margin: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    overflow-wrap: anywhere;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .out {
    padding: var(--s-3) var(--s-4);
    border-bottom: 1px solid var(--border);
  }
  .out pre {
    font-size: var(--fs-lg);
    line-height: var(--lh-code);
  }
  .cap {
    margin: 0;
    padding: var(--s-3) var(--s-3) 0;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .pad {
    padding: var(--s-2) var(--s-4);
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--s-2) var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .form:last-of-type {
    border-bottom: none;
  }
  .label {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .line {
    display: flex;
    align-items: flex-start;
    gap: var(--s-1);
  }
  pre {
    margin: 0;
    padding: 2px 0;
    font-family: var(--font-mono);
    font-size: var(--fs-md);
    color: var(--fg-0);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .best pre {
    font-weight: var(--fw-semibold);
  }
  .why,
  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-2);
  }
  .hint {
    padding: var(--s-2) var(--s-3);
  }
  .notes {
    margin: 0;
    padding: var(--s-2) var(--s-3);
    list-style: none;
    border-top: 1px solid var(--border);
  }
  .notes li {
    display: flex;
    align-items: flex-start;
    gap: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .notes :global(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--warn);
  }
  .tries {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-2);
    justify-content: center;
  }
  .text {
    flex: 1;
    min-width: 160px;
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
  .step {
    padding: var(--s-1) var(--s-2);
    background: var(--bg-1);
    border-radius: var(--r-md);
  }
  .step pre {
    font-size: var(--fs-sm);
  }
</style>
