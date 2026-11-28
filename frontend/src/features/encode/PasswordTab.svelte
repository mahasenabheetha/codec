<script lang="ts">
  import Chip from '../../lib/components/Chip.svelte'
  import { untrack } from 'svelte'
  import Copy from '@lucide/svelte/icons/copy'
  import Eye from '@lucide/svelte/icons/eye'
  import EyeOff from '@lucide/svelte/icons/eye-off'
  import SquareAsterisk from '@lucide/svelte/icons/square-asterisk'
  import RefreshCw from '@lucide/svelte/icons/refresh-cw'
  import Shield from '@lucide/svelte/icons/shield'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import Select from '../../lib/components/Select.svelte'
  import Toggle from '../../lib/components/Toggle.svelte'
  import { passphrases, passwords, type PassphraseRules, type Password } from '../../lib/api/encode'
  import { hueVar, type Hue, type ToolDef } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { formatShortcut } from '../../lib/utils/platform'
  import ErrorBanner from '../shared/ErrorBanner.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import ToolTabs from '../shared/ToolTabs.svelte'
  import { Job } from '../shared/job.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // Passwords for people: by the rules a site asks for, or a passphrase
  // of random words. Made on this machine from the secure random source;
  // shown here once and never stored, not even the options' last values.
  let { tool, active }: { tool: ToolDef; active: boolean } = $props()

  type Mode = 'password' | 'passphrase'
  let mode = $state<Mode>('password')
  let length = $state(20)
  // Each class: used or not, and its minimum.
  const classes = $state([
    { key: 'lower', label: 'a–z', on: true, min: 1 },
    { key: 'upper', label: 'A–Z', on: true, min: 1 },
    { key: 'digits', label: '0–9', on: true, min: 1 },
    { key: 'symbols', label: 'Symbols', on: true, min: 1, title: '!#$%&()*+,-./:;<=>?@[]^_{|}~ — no quotes, backslash, backtick or space' },
  ])
  let noAmbiguous = $state(false)
  let exclude = $state('')
  const phrase = $state<PassphraseRules>({ words: 6, separator: '-', capitalize: false, number: false })
  let count = $state(1)
  let hidden = $state(false)
  const job = new Job<Password[]>()

  // Presets: common rules in one click.
  const presets: { label: string; run: () => void }[] = [
    { label: 'Strong · 20, every kind', run: () => setPassword(20, [1, 1, 1, 1]) },
    { label: 'Policy · 14, four kinds', run: () => setPassword(14, [1, 1, 1, 1]) },
    { label: 'No symbols · 16', run: () => setPassword(16, [1, 1, 1, -1]) },
    { label: 'PIN · 6 digits', run: () => setPassword(6, [-1, -1, 6, -1]) },
    { label: 'Passphrase · 6 words', run: () => setPhrase(6, false, false) },
    { label: 'Passphrase · 5, capitals and a digit', run: () => setPhrase(5, true, true) },
  ]
  function setPassword(n: number, mins: number[]) {
    mode = 'password'
    length = n
    classes.forEach((c, i) => ((c.on = mins[i] >= 0), (c.min = Math.max(mins[i], c.on ? 0 : 1))))
  }
  function setPhrase(words: number, capitalize: boolean, number: boolean) {
    mode = 'passphrase'
    Object.assign(phrase, { words, capitalize, number })
  }

  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(Number(n) || lo)))
  const call = () => {
    const n = clamp(count, 1, 20)
    if (mode === 'passphrase') {
      const p = { ...phrase, words: clamp(phrase.words, 1, 20) }
      return () => passphrases(p, n).then((r) => r.passwords)
    }
    const min = (i: number) => (classes[i].on ? clamp(classes[i].min, 0, 256) : -1)
    const rules = { length: clamp(length, 1, 256), minLower: min(0), minUpper: min(1), minDigits: min(2), minSymbols: min(3), noAmbiguous, exclude }
    return () => passwords(rules, n).then((r) => r.passwords)
  }
  $effect(() => {
    const c = call()
    untrack(() => job.schedule(c, 120))
  })
  const generate = () => job.run(call())

  const values = $derived(job.result ?? [])
  const bits = $derived(values[0]?.bits ?? 0)
  const copy = () => copyText(values.map((v) => v.value).join('\n'), values.length > 1 ? 'Passwords' : 'Password')

  // Strength for a password a person keeps; an offline attack on a fast
  // hash tries about ten billion guesses a second.
  function strength(b: number) {
    if (b >= 80) return { label: 'strong', tone: 'ok' }
    if (b >= 60) return { label: 'good', tone: 'ok' }
    if (b >= 40) return { label: 'fair', tone: 'warn' }
    return { label: 'weak', tone: 'err' }
  }
  function crackTime(b: number): string {
    const seconds = 2 ** (b - 1) / 1e10 // half the space, on average
    const units: [number, string][] = [[3.15e7 * 1e9, 'billion years'], [3.15e7 * 1e6, 'million years'], [3.15e7 * 1000, 'thousand years'], [3.15e7, 'years'], [86400, 'days'], [3600, 'hours'], [60, 'minutes'], [1, 'seconds']]
    if (seconds > 3.15e7 * 1e12) return 'longer than the age of the universe many times over'
    for (const [s, name] of units) if (seconds >= s) return `about ${Math.round(seconds / s).toLocaleString()} ${name}`
    return 'under a second'
  }
  const s = $derived(strength(bits))
  const filled = $derived(Math.min(10, Math.ceil(bits / 12.8)))
  const mask = (v: string) => '•'.repeat(Math.min(v.length, 40))
  const kind = (ch: string) => (/[0-9]/.test(ch) ? 'hued digit' : /[A-Za-z]/.test(ch) ? '' : 'hued symbol')
  // A passphrase as its words and separators; with no separator it is one run.
  const wordHues: Hue[] = ['teal', 'cyan', 'lime', 'violet', 'indigo']
  function words(v: string) {
    const sep = phrase.separator
    if (!sep) return [{ text: v, sep: false, n: 0 }]
    return v.split(sep).flatMap((text, n) => [...(n ? [{ text: sep, sep: true, n }] : []), { text, sep: false, n }])
  }

  toolShortcuts(() => active, { run: generate, copy, clear: () => job.reset() })
  toolStatus(() => active, () => {
    if (job.error) return { text: job.error.message, tone: 'err' }
    if (!values.length) return { text: 'Ready' }
    return { text: `${bits} bits · ${s.label} · ${mode === 'passphrase' ? `${phrase.words} words` : `${length} characters`}`, tone: s.tone as 'ok' | 'warn' | 'err' }
  })
</script>

<ToolLayout {tool}>
  {#snippet controls()}
    <ToolTabs {tool} />
  {/snippet}
  {#snippet actions()}
    <Button variant="primary" icon={RefreshCw} onclick={generate} title={formatShortcut('Mod+Enter')}>Generate</Button>
  {/snippet}
  {#snippet body()}
    <div class="room">
      <div class="grid">
        <Pane title={values.length > 1 ? `${values.length} ${mode === 'passphrase' ? 'passphrases' : 'passwords'}` : mode === 'passphrase' ? 'Passphrase' : 'Password'} grow={false}>
          {#snippet meta()}
            {#if mode === 'password'}
              <span class="legend">
                <span class="k"><span class="sw letter"></span>letters</span>
                <span class="k hued digit"><span class="sw"></span>digits</span>
                <span class="k hued symbol"><span class="sw"></span>symbols</span>
              </span>
            {/if}
          {/snippet}
          {#snippet actions()}
            <SegmentedControl
              label="Kind"
              soft
              bind:value={mode}
              options={[
                { value: 'password', label: 'Password' },
                { value: 'passphrase', label: 'Passphrase', title: 'Random words: easier to type and remember for the same strength' },
              ]}
            />
            <IconButton icon={hidden ? Eye : EyeOff} label={hidden ? 'Show' : 'Hide (for screen sharing)'} size="sm" active={hidden} onclick={() => (hidden = !hidden)} />
          {/snippet}
          {#if job.error}<ErrorBanner error={job.error} />{/if}
          {#if values.length}
            <ul class="values" class:one={values.length === 1}>
              {#each values as v, i (i)}
                <li>
                  <code class="value">
                    {#if hidden}{mask(v.value)}
                    {:else if mode === 'passphrase'}
                      {#each words(v.value) as w, j (j)}
                        {#if w.sep}<span class="sep">{w.text}</span>{:else}<span class="word hued" style:--tool={hueVar(wordHues[w.n % wordHues.length])}>{w.text}</span>{/if}
                      {/each}
                    {:else}
                      {#each v.value as ch, j (j)}<span class={kind(ch)}>{ch}</span>{/each}
                    {/if}
                  </code>
                  {#if values.length === 1}
                    <Button icon={Copy} tone="copy" onclick={copy} title="Copy (Alt+C)">Copy</Button>
                    <IconButton icon={RefreshCw} tone="run" box label="Generate again" onclick={generate} />
                  {:else}
                    <IconButton icon={Copy} tone="copy" label="Copy" size="sm" onclick={() => copyText(v.value, mode === 'passphrase' ? 'Passphrase' : 'Password')} />
                  {/if}
                </li>
              {/each}
            </ul>
            <div class="strength">
              <div class="gauge" aria-hidden="true">
                {#each { length: 10 }, i (i)}
                  <span class:on={i < filled} class={i < 3 ? 'err' : i < 6 ? 'warn' : 'ok'}></span>
                {/each}
              </div>
              <div class="facts">
                <Badge tone={s.tone as 'ok' | 'warn' | 'err'} icon={Shield}>{s.label[0].toUpperCase() + s.label.slice(1)}</Badge>
                <span><b class="mono">{bits}</b> <span class="dim">bits of entropy</span></span>
                <span><span class="dim">At ten billion guesses a second:</span> <b>{crackTime(bits)}</b></span>
              </div>
              <p class="hint">Made on this machine from the operating system's secure random source; shown once, never stored. The guess time assumes the attacker knows these rules.</p>
            </div>
          {:else if !job.error}
            <EmptyState icon={SquareAsterisk} title={job.busy ? 'Generating…' : 'Choose the rules'} />
          {/if}
        </Pane>

        <Pane title="Options" grow={false}>
          <div class="form">
            <div class="group wide">
              <span class="lbl">Start from</span>
              <div class="chips">
                {#each presets as p (p.label)}
                  <Chip onclick={p.run}>{p.label}</Chip>
                {/each}
              </div>
            </div>
            {#if mode === 'password'}
              <div class="group">
                <div class="head"><label class="lbl" for="pw-length">Length</label><input id="pw-length" class="num" type="number" min="1" max="256" bind:value={length} /></div>
                <input type="range" min="4" max="64" bind:value={length} aria-label="Length" />
                <div class="scale" aria-hidden="true"><span>4</span><span>32</span><span>64</span></div>
              </div>
              <div class="group">
                <span class="lbl">Characters</span>
                <div class="chips">
                  {#each classes as c (c.key)}
                    <Chip pressed={c.on} title={c.title} onclick={() => (c.on = !c.on)}>{c.label}</Chip>
                  {/each}
                </div>
                <div class="mins">
                  {#each classes as c (c.key)}
                    {#if c.on}
                      <label class="min">at least <input class="num small" type="number" min="0" max="256" bind:value={c.min} aria-label="At least this many {c.label}" /> {c.label}</label>
                    {/if}
                  {/each}
                </div>
              </div>
              <div class="group">
                <Toggle label="No look-alikes" bind:checked={noAmbiguous} title="Leave out I l 1 O 0 o" />
                <span class="dim">Leaves out I, l, 1, O, 0 and o</span>
              </div>
              <div class="group">
                <label class="lbl" for="pw-exclude">Leave out</label>
                <input id="pw-exclude" class="text" bind:value={exclude} placeholder="characters a site refuses, e.g. <>&" spellcheck="false" />
              </div>
            {:else}
              <div class="group">
                <div class="head"><label class="lbl" for="pp-words">Words</label><input id="pp-words" class="num" type="number" min="1" max="20" bind:value={phrase.words} /></div>
                <input type="range" min="3" max="12" bind:value={phrase.words} aria-label="Words" />
                <div class="scale" aria-hidden="true"><span>3</span><span>12</span></div>
              </div>
              <div class="group">
                <span class="lbl">Between words</span>
                <Select
                  label="Separator"
                  bind:value={phrase.separator}
                  items={[
                    { value: '-', label: 'Hyphen -' },
                    { value: ' ', label: 'Space' },
                    { value: '.', label: 'Dot .' },
                    { value: '_', label: 'Underscore _' },
                    { value: '', label: 'Nothing' },
                  ]}
                />
              </div>
              <div class="group">
                <Toggle label="Capitals" bind:checked={phrase.capitalize} title="Start each word with a capital" />
                <Toggle label="A digit" bind:checked={phrase.number} title="A digit after one random word, for sites that ask for one" />
              </div>
              <p class="dim wide">Words from the EFF large word list (7,776 words, 12.9 bits each), CC BY 3.0 US, Electronic Frontier Foundation.</p>
            {/if}
            <div class="group">
              <label class="lbl" for="pw-count">How many</label>
              <input id="pw-count" class="num" type="number" min="1" max="20" bind:value={count} />
            </div>
          </div>
        </Pane>
      </div>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .room {
    flex: 1;
    min-height: 0;
    display: flex;
    container-type: inline-size;
  }
  .grid {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(320px, 1fr);
    align-items: start;
    gap: var(--s-3);
  }
  @container (max-width: 860px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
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
    color: var(--fg-2);
  }
  .sw {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--tool-accent);
  }
  .sw.letter {
    background: var(--fg-0);
  }
  /* Each kind of character keeps one colour, here and in the legend. */
  .digit {
    --tool: var(--hue-cyan);
  }
  .symbol {
    --tool: var(--hue-peach);
  }
  .values {
    margin: 0;
    padding: var(--s-3) var(--s-4);
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .values.one {
    padding: var(--s-6) var(--s-5);
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--s-3);
  }
  .values:not(.one) li {
    padding-bottom: var(--s-2);
    border-bottom: 1px solid var(--border);
  }
  .value {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-md);
    color: var(--fg-0);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .one .value {
    font-size: var(--fs-3xl);
    letter-spacing: 0.06em;
  }
  .value .digit,
  .value .symbol {
    color: var(--tool-accent);
  }
  .value .symbol {
    font-weight: var(--fw-semibold);
  }
  .word {
    padding: 2px var(--s-2);
    border-radius: var(--r-md);
    color: var(--tool-accent);
    background: var(--tool-accent-soft);
  }
  .one .word {
    letter-spacing: 0;
  }
  .sep {
    color: var(--fg-2);
    white-space: pre;
  }
  .strength {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: 0 var(--s-5) var(--s-5);
  }
  .gauge {
    display: grid;
    grid-template-columns: repeat(10, minmax(0, 1fr));
    gap: 4px;
  }
  .gauge span {
    height: 8px;
    border-radius: var(--r-full);
    background: var(--bg-3);
  }
  .gauge .on.err {
    background: var(--err);
  }
  .gauge .on.warn {
    background: var(--warn);
  }
  .gauge .on.ok {
    background: var(--ok);
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-2) var(--s-5);
    font-size: var(--fs-sm);
    color: var(--fg-0);
  }
  b {
    font-weight: var(--fw-semibold);
  }
  .mono {
    font-family: var(--font-mono);
  }
  .dim {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .facts .dim {
    font-size: var(--fs-sm);
  }
  .hint {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .form {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: var(--s-5) var(--s-6);
    padding: var(--s-4);
  }
  .wide {
    grid-column: 1 / -1;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
    min-width: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .lbl {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
  }
  .mins {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1) var(--s-3);
  }
  .min {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--tool-accent);
  }
  .scale {
    display: flex;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .num,
  .text {
    height: var(--control-h);
    padding: 0 var(--s-2);
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .num {
    width: 72px;
  }
  .num.small {
    width: 56px;
    height: var(--control-h-sm);
  }
  .text {
    width: 100%;
  }
  .num:focus,
  .text:focus {
    outline: none;
    border-color: var(--accent);
  }
</style>
