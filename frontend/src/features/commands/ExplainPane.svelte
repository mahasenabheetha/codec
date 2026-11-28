<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import Shield from '@lucide/svelte/icons/shield'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import type { Explanation, Part } from '../../lib/api/commands'
  import Button from '../../lib/components/Button.svelte'
  import Card from '../../lib/components/Card.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import { hueVar, type Hue } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'

  // What the line does: per command, a sentence and its risk, then each
  // part with its own sentence. The pointer on a part marks it in the
  // line; a click on a command picks it for the form.
  interface Props {
    ex: Explanation
    hovered: number | null
    focus: number
    onfocus: (segment: number) => void
  }

  let { ex, hovered = $bindable(), focus, onfocus }: Props = $props()

  const kindLabel: Record<string, string> = {
    tool: 'command',
    command: 'subcommand',
    flag: 'flag',
    value: 'value',
    arg: 'argument',
    end: 'end of flags',
    env: 'variable',
    wrapper: 'runs it',
    redirect: 'redirect',
    target: 'file',
    comment: 'comment',
    unknown: 'unknown',
  }
  const kindHue: Record<string, Hue> = {
    tool: 'indigo',
    command: 'violet',
    flag: 'cyan',
    value: 'teal',
    arg: 'lime',
    env: 'peach',
    wrapper: 'orchid',
    redirect: 'pink',
    target: 'pink',
  }
  // The operator after each command, shown between them.
  const after = (to: number): Part | undefined => (ex.parts[to]?.kind === 'operator' ? ex.parts[to] : undefined)
</script>

<div class="explain">
  {#each ex.segments as s, si (si)}
    {@const op = after(s.to)}
    <section class="seg" class:focus={si === focus && ex.segments.length > 1}>
      <button type="button" class="seg-head" onclick={() => onfocus(si)} title={s.use ? 'Edit this command in the form' : undefined}>
        <span class="path">{s.path.length ? s.path.join(' ') : (ex.parts[s.from]?.text ?? '')}</span>
        {#if s.summary}<span class="what">{s.summary}</span>{:else if !s.tool}<span class="what muted">Not in codec's reference: its parts are shown, without explanations.</span>{/if}
      </button>
      <ul class="parts">
        {#each ex.parts.slice(s.from, s.to) as p, k (k)}
          {@const i = s.from + k}
          {@const h = kindHue[p.kind]}
          <li
            class:hued={!!h}
            class:hover={i === hovered}
            class:unknown={p.kind === 'unknown'}
            class={p.danger ? p.danger.level : ''}
            style:--tool={h ? hueVar(h) : undefined}
            onpointerenter={() => (hovered = i)}
            onpointerleave={() => (hovered = null)}
          >
            <code class="word">{p.text || '(empty)'}</code>
            <span class="sum"><span class="kind">{kindLabel[p.kind] ?? p.kind}</span>{p.summary ?? ''}</span>
            {#if p.danger}<span class="note"><TriangleAlert size={13} />{p.danger.note}</span>{/if}
          </li>
        {/each}
      </ul>
      {#if s.danger}
        {@const said = ex.parts.slice(s.from, s.to).some((p) => p.danger?.note === s.danger?.note)}
        {#if !said}<p class="callout {s.danger.level}">
          <TriangleAlert size={14} />
          <span>{s.danger.note}</span>
        </p>{/if}
        {#if s.danger.safer}
          <Card hue status="ok">
            <div class="safer">
              <Tile icon={Shield} solid status="ok" />
              <div class="safer-text">
                <span class="title">A safer command</span>
                <code>{s.danger.safer}</code>
              </div>
              <Button variant="primary" icon={Copy} onclick={() => copyText(s.danger!.safer!, 'Safer command')}>Copy the safer command</Button>
            </div>
          </Card>
        {/if}
      {/if}
    </section>
    {#if op}
      {@const oi = s.to}
      <p class="op" class:hover={oi === hovered} onpointerenter={() => (hovered = oi)} onpointerleave={() => (hovered = null)}>
        <code>{op.text === '\n' ? '↵' : op.text}</code> {op.summary}
      </p>
    {/if}
  {/each}
</div>

<style>
  .explain {
    display: flex;
    flex-direction: column;
    gap: var(--s-3);
    padding: var(--s-3);
    overflow: auto;
    height: 100%;
  }
  .seg {
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  .seg.focus {
    padding: var(--s-2);
    border: 1px solid var(--accent);
    border-radius: var(--r-lg);
  }
  .seg-head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0;
    text-align: left;
    background: none;
    border: none;
    color: inherit;
  }
  .path {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .what {
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .muted {
    color: var(--fg-2);
  }
  .parts {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  /* Each part in its kind's colour; a risky one in its status's. */
  .parts li {
    display: grid;
    grid-template-columns: minmax(80px, 150px) minmax(0, 1fr);
    gap: var(--s-1) var(--s-3);
    align-items: center;
    padding: var(--s-2) var(--s-3);
    background: var(--bg-1);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .note {
    grid-column: 2;
    display: flex;
    align-items: flex-start;
    gap: var(--s-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .note :global(svg) {
    flex: none;
    margin-top: 2px;
  }
  .danger .note {
    color: var(--err);
  }
  .caution .note {
    color: var(--warn);
  }
  .parts li.hued {
    background: var(--tool-wash);
    border-color: var(--tool-line);
  }
  .parts li.danger {
    background: var(--err-soft);
    border-color: var(--err);
  }
  .parts li.caution {
    background: var(--warn-soft);
    border-color: var(--warn);
  }
  .parts li.hover,
  .op.hover {
    outline: 2px solid var(--accent);
    outline-offset: -1px;
  }
  .word {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
    overflow-wrap: anywhere;
  }
  .hued .word {
    color: var(--tool-accent);
  }
  .danger .word {
    color: var(--err);
  }
  .caution .word {
    color: var(--warn);
  }
  .unknown .word {
    color: var(--fg-2);
  }
  .kind {
    margin-right: var(--s-2);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .sum {
    font-size: var(--fs-sm);
    color: var(--fg-0);
  }
  .callout {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--fg-0);
  }
  .callout.danger :global(svg) {
    color: var(--err);
  }
  .callout.caution :global(svg) {
    color: var(--warn);
  }
  .safer {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--s-3);
  }
  .safer-text {
    flex: 1;
    min-width: 200px;
    display: flex;
    flex-direction: column;
    gap: var(--s-1);
  }
  .title {
    font-weight: var(--fw-semibold);
    color: var(--fg-0);
  }
  .safer code,
  .op code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .op {
    margin: 0;
    padding: 2px var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    border-radius: var(--r-sm);
  }
</style>
