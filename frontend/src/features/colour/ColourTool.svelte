<script lang="ts">
  import { untrack } from 'svelte'
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right'
  import CircleCheck from '@lucide/svelte/icons/circle-check'
  import CircleX from '@lucide/svelte/icons/circle-x'
  import Copy from '@lucide/svelte/icons/copy'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { toolById } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import { contrast, formats, harmony, luminance, over, parseColour, scale, toHex, toOKLCH, wcag, type RGB } from '../../lib/utils/colour'
  import LineInput from '../shared/LineInput.svelte'
  import Pane from '../shared/Pane.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import { toolShortcuts, toolStatus } from '../shared/tool.svelte'

  // Colours (3.8.0), worked out here in the browser: a colour written any
  // common way in every format, its WCAG contrast against a second one,
  // and a scale of shades. Nothing is stored or sent.
  let { active }: { active: boolean } = $props()
  const tool = toolById('colour')!

  let text = $state('#4f46e5')
  let bgText = $state('#ffffff')
  let field = $state<HTMLInputElement>()

  // A colour handed over by smart paste.
  $effect(() => {
    void handoff.pending
    const v = handoff.take('colour', '')
    if (v !== null) untrack(() => (text = v))
  })

  // The last colour that read, so a half-typed value doesn't blank the page.
  let last = $state<RGB>({ r: 79, g: 70, b: 229, a: 1 })
  let lastBg = $state<RGB>({ r: 255, g: 255, b: 255, a: 1 })
  const parsed = $derived(parseColour(text))
  const parsedBg = $derived(parseColour(bgText))
  $effect(() => {
    if (parsed) last = parsed
  })
  $effect(() => {
    if (parsedBg) lastBg = parsedBg
  })
  const c = $derived(parsed ?? last)
  const bg = $derived({ ...(parsedBg ?? lastBg), a: 1 })

  const rows = $derived(formats(c))
  const ratio = $derived(contrast(c, bg))
  const checks = $derived(wcag(ratio))
  const shades = $derived(scale(c))
  const harmonies = $derived(harmony(c))
  // The step nearest the colour itself, by lightness.
  const nearest = $derived.by(() => {
    const L = toOKLCH(c)[0]
    return shades.reduce((a, s) => (Math.abs(toOKLCH(s.colour)[0] - L) < Math.abs(toOKLCH(a.colour)[0] - L) ? s : a)).step
  })
  const copyCSS = () => copyText(shades.map((s) => `--colour-${s.step}: ${opaqueHex(s.colour)};`).join('\n'), 'Shades as CSS')
  const css = (x: RGB) => `rgb(${x.r} ${x.g} ${x.b} / ${x.a})`
  // Text drawn on a swatch: whichever of black or white reads better.
  const ink = (x: RGB) => (luminance(x) > 0.179 ? '#000' : '#fff')
  const opaqueHex = (x: RGB) => toHex({ ...x, a: 1 })
  // A translucent colour over the swatch's grey checkerboard, for its ink.
  const onChecker = (x: RGB) => (x.a < 1 ? over(x, { r: 128, g: 128, b: 128, a: 1 }) : x)
  // The colour laid over a checkerboard, which shows through when translucent.
  const swatchBg = (x: RGB) => `linear-gradient(${css(x)}, ${css(x)}), repeating-conic-gradient(#8884 0 25%, transparent 0 50%) 0 0 / 16px 16px`

  function swap() {
    ;[text, bgText] = [bgText, text]
  }

  toolShortcuts(() => active, { run: () => field?.focus(), copy: () => copyText(rows[0].value, 'HEX'), clear: () => ((text = ''), field?.focus()), swap })
  toolStatus(() => active, () => {
    if (!parsed && text.trim()) return { text: 'Not a colour: try #4f46e5, rgb(79 70 229), hsl(243 75% 59%) or a name', tone: 'err' }
    const pass = checks.filter((k) => k.pass).length
    return { text: `${rows[0].value} · ${rows[5].value} · ${ratio.toFixed(2)}:1 on ${opaqueHex(bg)} · passes ${pass} of ${checks.length}`, tone: ratio >= 4.5 ? 'ok' : 'warn' }
  })
</script>

<ToolLayout {tool}>
  {#snippet actions()}
    <IconButton icon={Eraser} tone="clear" label="Clear" shortcut="Escape" disabled={!text} onclick={() => ((text = ''), field?.focus())} />
  {/snippet}
  {#snippet body()}
    <LineInput bind:value={text} bind:field label="Colour" placeholder="#4f46e5, rgb(79 70 229), hsl(…), oklch(…) or a name" invalid={!parsed && !!text.trim()}>
      {#snippet actions()}
        <span class="dot" style:background={swatchBg(c)}>
          <input type="color" value={opaqueHex(c)} oninput={(e) => (text = (e.currentTarget as HTMLInputElement).value)} aria-label="Pick a colour" title="Pick a colour" />
        </span>
      {/snippet}
    </LineInput>
    <div class="grid">
      <div class="pair">
        <Pane title="Colour" grow={false}>
          {#snippet meta()}<Badge>{rows[5].value}</Badge>{/snippet}
          <div class="colour">
            <div class="swatch" style:background={swatchBg(c)} style:color={ink(onChecker(c))}>
              <span class="aa">Aa</span>
              <span class="hex">{rows[0].value.toUpperCase()}</span>
              <input type="color" value={opaqueHex(c)} oninput={(e) => (text = (e.currentTarget as HTMLInputElement).value)} aria-label="Pick a colour" title="Pick a colour" />
            </div>
            <dl class="formats">
              {#each rows.slice(0, 5) as r (r.label)}
                <div class="fmt">
                  <dt>{r.label}</dt>
                  <dd><code>{r.value}</code></dd>
                  <IconButton icon={Copy} tone="copy" label="Copy {r.label}" size="sm" onclick={() => copyText(r.value.replace(/^≈ /, ''), r.label)} />
                </div>
              {/each}
            </dl>
          </div>
        </Pane>

        <Pane title="Contrast" grow={false}>
          {#snippet meta()}<span>WCAG 2</span>{/snippet}
          {#snippet actions()}
            <span class="label">On background</span>
            <span class="bgbox" class:bad={!!bgText.trim() && !parsedBg}>
              <span class="dot small" style:background={css(bg)}>
                <input type="color" value={opaqueHex(bg)} oninput={(e) => (bgText = (e.currentTarget as HTMLInputElement).value)} aria-label="Pick the background" />
              </span>
              <input class="text" bind:value={bgText} aria-label="Background colour" spellcheck="false" />
            </span>
            <IconButton icon={ArrowLeftRight} tone="swap" label="Swap text and background" shortcut="Alt+S" size="sm" onclick={swap} />
          {/snippet}
          <div class="contrast">
            <div class="sample" style:background={css(bg)} style:color={css(c)}>
              <p class="large">Large text 24 px</p>
              <p>Body text at 15 px, as people read most of a page.</p>
              <span class="ui" style:border-color={css(c)}>A button outline</span>
            </div>
            <strong class="ratio">{ratio.toFixed(2)}<span>:1</span></strong>
            <ul class="checks">
              {#each checks as k (k.name)}
                <li class:pass={k.pass} title={k.title}>
                  {#if k.pass}<CircleCheck size={14} />{:else}<CircleX size={14} />{/if}
                  <span class="name">{k.name}</span>
                  <span class="need">{k.need}:1</span>
                  <span class="res">{k.pass ? 'Pass' : 'Fail'}</span>
                </li>
              {/each}
            </ul>
          </div>
        </Pane>
      </div>

      <Pane title="Shades" grow={false}>
        {#snippet meta()}<span>OKLCH steps, same hue</span>{/snippet}
        {#snippet actions()}
          <Button size="sm" icon={Copy} tone="copy" onclick={copyCSS}>Copy as CSS</Button>
        {/snippet}
        <div class="shades">
          {#each shades as s (s.step)}
            <button type="button" class="shade" class:near={s.step === nearest} title="Copy {opaqueHex(s.colour)} · double-click to use it" onclick={() => copyText(opaqueHex(s.colour), `${s.step}`)} ondblclick={() => (text = opaqueHex(s.colour))}>
              <span class="chipcol" style:background={css(s.colour)}></span>
              <span class="step">{s.step}</span>
              <span class="hex">{opaqueHex(s.colour)}</span>
            </button>
          {/each}
        </div>
        <div class="harmony">
          <span class="dimlbl">Harmony</span>
          {#each harmonies as h, i (i)}
            <button type="button" class="hchip" title="Copy {opaqueHex(h.colour)} · double-click to use it" onclick={() => copyText(opaqueHex(h.colour), h.name)} ondblclick={() => (text = opaqueHex(h.colour))}>
              <span class="dot tiny" style:background={css(h.colour)}></span>
              <code>{opaqueHex(h.colour)}</code>
              <span class="hname">{h.name}</span>
            </button>
          {/each}
        </div>
      </Pane>
    </div>
  {/snippet}
</ToolLayout>

<style>
  .grid {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(380px, 100%), 1fr));
    gap: var(--s-3);
    align-items: start;
  }
  .dot {
    position: relative;
    flex: none;
    width: 22px;
    height: 22px;
    border: 1px solid var(--border-strong);
    border-radius: var(--r-sm);
    overflow: hidden;
  }
  .dot.small {
    width: 16px;
    height: 16px;
  }
  .dot.tiny {
    width: 12px;
    height: 12px;
  }
  .dot input,
  .swatch input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .colour {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-4);
    padding: var(--s-3);
  }
  .swatch {
    position: relative;
    flex: none;
    width: 190px;
    min-height: 220px;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    padding: var(--s-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-xl);
  }
  .aa {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-bold);
  }
  .hex {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .formats {
    flex: 1;
    min-width: 220px;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .fmt {
    display: grid;
    grid-template-columns: 64px minmax(0, max-content) auto;
    justify-content: start;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-1) var(--s-2);
    border-bottom: 1px solid var(--border);
  }
  .fmt:last-child {
    border-bottom: none;
  }
  dt {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--fg-2);
  }
  dd {
    margin: 0;
    min-width: 0;
  }
  code {
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
    user-select: all;
  }
  .label {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .bgbox {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    height: var(--control-h-sm);
    padding: 0 var(--s-1);
    background: var(--bg-0);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
  }
  .bgbox:focus-within {
    border-color: var(--accent);
  }
  .bgbox.bad {
    border-color: var(--err);
  }
  .text {
    width: 96px;
    padding: 0;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--fg-0);
    background: none;
    border: none;
  }
  .text:focus {
    outline: none;
  }
  .contrast {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
  }
  .sample {
    padding: var(--s-4);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-lg);
  }
  .sample p {
    margin: 0 0 var(--s-2);
    font-size: 15px;
  }
  .sample .large {
    font-size: 24px;
    font-weight: var(--fw-bold);
  }
  .ui {
    display: inline-block;
    padding: 2px var(--s-3);
    font-size: 13px;
    font-weight: var(--fw-semibold);
    border: 2px solid;
    border-radius: var(--r-md);
  }
  .ratio {
    font-size: var(--fs-3xl);
    font-weight: var(--fw-bold);
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    color: var(--fg-0);
  }
  .ratio span {
    font-size: var(--fs-lg);
    color: var(--fg-2);
  }
  .checks {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
    gap: var(--s-1);
  }
  .checks li {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2);
    font-size: var(--fs-sm);
    color: var(--err);
    background: var(--err-soft);
    border-radius: var(--r-md);
  }
  .checks li.pass {
    color: var(--ok);
    background: var(--ok-soft);
  }
  .checks .name {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .need {
    flex: 1;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .res {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .shades {
    display: grid;
    grid-template-columns: repeat(11, minmax(56px, 1fr));
    gap: var(--s-2);
    padding: var(--s-3);
    overflow-x: auto;
  }
  .shade {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--s-1);
    padding: 0;
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    cursor: pointer;
  }
  .chipcol {
    width: 100%;
    height: 64px;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .shade.near .chipcol {
    border: 3px solid var(--tool-accent);
  }
  .shade:hover .chipcol {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .step {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .shade .hex {
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .harmony {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1);
    padding: 0 var(--s-3) var(--s-3);
  }
  .dimlbl {
    margin-right: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .hchip {
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    height: var(--control-h-sm);
    padding: 0 var(--s-2);
    font-size: var(--fs-xs);
    color: var(--fg-0);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-full);
  }
  .hchip:hover {
    border-color: var(--accent);
  }
  .hchip code {
    font-size: var(--fs-xs);
  }
  .hname {
    color: var(--fg-2);
  }
</style>
