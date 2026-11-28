<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy'
  import Ellipsis from '@lucide/svelte/icons/ellipsis'
  import Eraser from '@lucide/svelte/icons/eraser'
  import Info from '@lucide/svelte/icons/info'
  import List from '@lucide/svelte/icons/list'
  import Terminal from '@lucide/svelte/icons/terminal'
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert'
  import Wand from '@lucide/svelte/icons/wand-sparkles'
  import { tick, untrack } from 'svelte'
  import { isAbort } from '../../lib/api/client'
  import { commandSuggestions, commandTool, commandTools, explainCommand, type Explanation, type Suggestions, type Tool, type ToolInfo } from '../../lib/api/commands'
  import Badge from '../../lib/components/Badge.svelte'
  import Button from '../../lib/components/Button.svelte'
  import Chip from '../../lib/components/Chip.svelte'
  import CodeView from '../../lib/components/CodeView.svelte'
  import EmptyState from '../../lib/components/EmptyState.svelte'
  import IconButton from '../../lib/components/IconButton.svelte'
  import Popover from '../../lib/components/Popover.svelte'
  import SegmentedControl from '../../lib/components/SegmentedControl.svelte'
  import SplitPane from '../../lib/components/SplitPane.svelte'
  import Tile from '../../lib/components/Tile.svelte'
  import ToolLayout from '../shared/ToolLayout.svelte'
  import { handoff } from '../../lib/stores/handoff.svelte'
  import { hueVar, toolById, type Hue } from '../../lib/tools'
  import { copyText } from '../../lib/utils/clipboard'
  import Pane from '../shared/Pane.svelte'
  import { cleared, toolCommands, toolShortcuts, toolStatus } from '../shared/tool.svelte'
  import { workspace as ws } from '../workspace/workspace.svelte'
  import BuildForm from './BuildForm.svelte'
  import CheatSheet from './CheatSheet.svelte'
  import ExplainPane from './ExplainPane.svelte'
  import { sections } from './groups'
  import { lineMarks, placeholderKeys, placeholders, selectPlaceholder } from './marks'
  import { forPowerShell, rewrite, type Built } from './render'

  // Commands (decision 104): one command line, explained part by part
  // and built with a form, each following the other. Nothing is run or
  // stored; the reference is codec's own, embedded.
  let { active }: { active: boolean } = $props()

  const tool = toolById('commands')!
  let line = $state('')
  let ex = $state.raw<Explanation>({ parts: [], segments: [] })
  let error = $state<string | null>(null)
  let hovered = $state<number | null>(null)
  let focus = $state(0)
  let editor = $state<CodeView>()
  // The left pane: the form, or the cheat sheet to find a command in.
  let view = $state<'build' | 'sheet'>('sheet')
  let sheetQuery = $state('')
  let more = $state(false) // the toolbar's … menu
  let sheetTool = $state('')
  let left = $state<HTMLElement>()

  // A command handed over by Smart paste.
  $effect(() => {
    void handoff.pending
    if (!active) return // the tab on screen takes it
    const v = handoff.take('commands', 'explain')
    if (v !== null) untrack(() => pick(v))
  })

  // A line typed into an empty one is something to build on.
  let wasEmpty = true
  $effect(() => {
    const empty = !line.trim()
    if (wasEmpty && !empty) view = 'build'
    wasEmpty = empty
  })

  // The line explained a moment after it changes.
  $effect(() => {
    const l = line
    if (!l.trim()) {
      ex = { parts: [], segments: [] }
      error = null
      return
    }
    const c = new AbortController()
    const t = setTimeout(() => {
      explainCommand(l, c.signal)
        .then((r) => {
          ex = r
          error = null
          if (focus >= r.segments.length) focus = Math.max(0, r.segments.findIndex((s) => s.use))
        })
        .catch((e) => {
          if (!isAbort(e)) error = e instanceof Error ? e.message : String(e)
        })
    }, 120)
    return () => {
      clearTimeout(t)
      c.abort()
    }
  })

  // The command the form edits, and its tool's reference.
  const seg = $derived(ex.segments[focus])
  let refs = $state<Record<string, Tool>>({})
  $effect(() => {
    const name = seg?.tool
    if (!name || refs[name]) return
    const c = new AbortController()
    commandTool(name, c.signal)
      .then((t) => (refs = { ...refs, [name]: t }))
      .catch(() => {})
    return () => c.abort()
  })
  const ref = $derived(seg?.tool ? refs[seg.tool] : undefined)
  const built = $derived.by((): Built | null => {
    if (!seg?.use || !seg.tool) return null
    const toolPart = ex.parts.slice(seg.from, seg.to).find((p) => p.kind === 'tool')
    return { tool: toolPart?.text ?? seg.tool, path: seg.path.slice(1), flags: seg.use.flags, args: seg.use.args }
  })

  function change(b: Built) {
    if (seg && ref) line = rewrite(line, seg, b, ref)
  }

  // The tools, for starting a command from the form.
  let tools = $state.raw<ToolInfo[]>([])
  $effect(() => {
    if (!active || tools.length) return
    commandTools()
      .then((r) => (tools = r.tools))
      .catch(() => {})
  })

  // Values from the open folder, again when another is opened.
  let suggest = $state.raw<Suggestions | null>(null)
  $effect(() => {
    void ws.info?.root
    if (!active) return
    const c = new AbortController()
    commandSuggestions(c.signal)
      .then((s) => (suggest = s))
      .catch(() => {})
    return () => c.abort()
  })

  function start(name: string) {
    line = name + ' '
    focus = 0
    view = 'build'
    editor?.focus()
  }

  // A command from the cheat sheet goes on the line with its first
  // placeholder selected, so typing fills it in; Tab goes to the next.
  // The sheet stays open beside its explanation; `build` opens the form.
  async function pick(command: string, build = false) {
    wasEmpty = false // picked, not typed: the effect above leaves the view
    line = command
    focus = 0
    if (build) view = 'build'
    await tick()
    const v = editor?.getView()
    if (!v) return
    if (!selectPlaceholder(v, 0)) v.dispatch({ selection: { anchor: v.state.doc.length } })
    v.focus()
  }

  async function openSheet() {
    view = 'sheet'
    await tick()
    left?.querySelector<HTMLInputElement>('input[type=search]')?.focus()
  }

  function clear() {
    const was = line
    if (was) cleared(() => line || (line = was))
    line = ''
    editor?.focus()
  }

  function copy(shell: 'bash' | 'powershell') {
    const text = shell === 'bash' ? line : forPowerShell(line, ex.parts)
    copyText(text, shell === 'bash' ? 'Command' : 'Command for PowerShell')
  }

  const examples = ['git log --oneline --graph -20', 'kubectl get pods -n shop -o wide', 'git push --force origin main', 'kubectl logs deploy/web -f --tail=100 | grep -i error']

  const marks = $derived([lineMarks(ex.parts, hovered), placeholderKeys])
  const holes = $derived([...new Set(placeholders(line))])
  const groups = $derived(sections(tools))
  const groupHue: Record<string, Hue> = { git: 'orchid', kubernetes: 'indigo', containers: 'cyan', linux: 'lime' }
  const risk = $derived(ex.segments.some((s) => s.danger?.level === 'danger' || ex.parts.slice(s.from, s.to).some((p) => p.danger?.level === 'danger')) ? 'danger' : ex.segments.some((s) => s.danger || ex.parts.slice(s.from, s.to).some((p) => p.danger)) ? 'caution' : null)
  const partCount = $derived(ex.parts.filter((p) => p.kind !== 'operator').length)
  const toLook = $derived(ex.parts.filter((p) => p.danger).length)

  toolCommands(() => active, () => [
    { id: 'commands.copy', title: 'Commands: Copy the command', group: 'Commands', run: () => copy('bash') },
    { id: 'commands.copy-ps', title: 'Commands: Copy for PowerShell', group: 'Commands', run: () => copy('powershell') },
    { id: 'commands.clear', title: 'Commands: Clear', group: 'Commands', run: clear },
    { id: 'commands.search', title: 'Commands: Search the cheat sheet', group: 'Commands', run: openSheet },
  ])
  // Esc clears the line (a menu or the cheat sheet's search box that
  // uses Esc itself keeps it); Alt+C copies; Mod+Enter goes to the line.
  toolShortcuts(() => active, { run: () => editor?.focus(), copy: () => line.trim() && copy('bash'), clear })
  toolStatus(() => active, () => {
    if (!line.trim()) return { text: 'Type, paste or build a command' }
    if (error) return { text: error, tone: 'err' }
    if (holes.length) return { text: `Fill in ${holes.join(', ')}${holes.length > 1 ? '; Tab moves to the next' : ''}`, tone: 'warn' }
    const known = ex.segments.filter((s) => s.tool).length
    const risky = ex.segments.find((s) => s.danger?.level === 'danger')
    if (risky) return { text: `${risky.path.join(' ')}: ${risky.danger!.note}`, tone: 'err' }
    return { text: `${ex.segments.length} ${ex.segments.length === 1 ? 'command' : 'commands'}${known < ex.segments.length ? ` · ${ex.segments.length - known} not in codec's reference` : ''}`, tone: 'ok' }
  })
</script>

<ToolLayout {tool}>
  {#snippet actions()}
      <IconButton icon={Copy} tone="copy" box label="Copy the command" shortcut="Alt+C" disabled={!line.trim()} onclick={() => copy('bash')} />
      <IconButton icon={Eraser} tone="clear" box label="Clear the line" shortcut="Escape" disabled={!line} onclick={clear} />
      <Popover side="bottom" align="end" bind:open={more}>
        {#snippet trigger(props)}
          <IconButton {...props} icon={Ellipsis} label="More" size="sm" />
        {/snippet}
        <div class="menu">
          <button type="button" disabled={!line.trim()} onclick={() => ((more = false), copy('powershell'))}>
            <Copy size={14} /> Copy for PowerShell <span class="muted">PowerShell 7: quoted its way, NAME=value as $env:</span>
          </button>
        </div>
      </Popover>
  {/snippet}
  {#snippet body()}

  <div class="top">
    <section class="line" aria-label="Command">
      <Tile icon={Terminal} size="sm" solid />
      <div class="editor">
        <CodeView bind:this={editor} bind:value={line} label="Command" language="shell" extensions={marks} placeholder="Type or paste a command — git log --oneline -10, kubectl get pods -n shop …" wrap />
      </div>
      {#if risk}<Badge tone={risk === 'danger' ? 'err' : 'warn'} icon={TriangleAlert}>{risk === 'danger' ? 'Risky' : 'Careful'}</Badge>{/if}
      <Button size="sm" tone="copy" icon={Copy} disabled={!line.trim()} onclick={() => copy('bash')}>Copy</Button>
      <Button size="sm" variant="ghost" disabled={!line.trim()} onclick={() => copy('powershell')} title="PowerShell 7: quoted its way, NAME=value as $env:">Copy for PowerShell</Button>
    </section>
    <div class="try">
      <span class="dim">Try</span>
      {#each examples as e (e)}
        <Chip mono selected={line.trim() === e} onclick={() => (line = e)}>{e}</Chip>
      {/each}
    </div>
  </div>

  <div class="body">
    <SplitPane id="commands">
      {#snippet first()}
        <div class="left" bind:this={left}>
        <Pane title={view === 'build' ? 'Build' : 'Cheat sheet'}>
          {#snippet actions()}
            <SegmentedControl
              label="Build or find a command"
              bind:value={view}
              options={[
                { value: 'build', label: 'Build', icon: Wand },
                { value: 'sheet', label: 'Cheat sheet', icon: List },
              ]}
            />
          {/snippet}
          {#if view === 'sheet'}
            <CheatSheet {tools} bind:query={sheetQuery} bind:tool={sheetTool} onpick={(c) => pick(c)} onbuild={(c) => pick(c, true)} onstart={start} />
          {:else if ref && built}
            <BuildForm tool={ref} {built} {suggest} onchange={change} />
          {:else if seg && !seg.tool && line.trim()}
            <EmptyState icon={Terminal} title="Not in codec's reference" description="codec can build git, kubectl, helm, docker and the common Linux commands; the explanation still shows this one's parts." />
          {:else}
            <div class="start">
              <p class="hint">Start from a tool, type a command above, or <button type="button" class="link" onclick={openSheet}>find one by what it does</button>.</p>
              {#each groups as g (g.group)}
                <div class="group hued" style:--tool={hueVar(groupHue[g.group] ?? 'indigo')}>
                  <h3><span class="sw" aria-hidden="true"></span>{g.label}<Badge>{g.categories.reduce((n, c) => n + c.tools.length, 0)}</Badge></h3>
                  {#each g.categories as c (c.category)}
                    {#if c.label}<h4>{c.label}</h4>{/if}
                    <div class="tools">
                      {#each c.tools as t (t.name)}
                        <button type="button" class="tool-card" onclick={() => start(t.name)}>
                          <code>{t.name}</code>
                          <span>{t.summary}</span>
                        </button>
                      {/each}
                    </div>
                  {/each}
                </div>
              {/each}
            </div>
          {/if}
        </Pane>
        </div>
      {/snippet}
      {#snippet second()}
        <Pane title="Explanation">
          {#snippet lead()}<Tile icon={Info} size="sm" />{/snippet}
          {#snippet meta()}
            {#if ex.segments.length}{partCount} {partCount === 1 ? 'part' : 'parts'}{#if toLook}&nbsp;· {toLook} to look at{/if}{/if}
          {/snippet}
          {#if ex.segments.length}
            <ExplainPane {ex} bind:hovered {focus} onfocus={(i) => (focus = i)} />
          {:else}
            <EmptyState icon={Terminal} title="What a command does" description="Each part of the line gets a sentence: the command, its flags and values, pipes and redirections. Risky ones are marked, with a safer way." />
          {/if}
        </Pane>
      {/snippet}
    </SplitPane>
  </div>
  {/snippet}
</ToolLayout>

<style>
  .menu {
    display: flex;
    flex-direction: column;
    width: 260px;
  }
  .menu button {
    display: grid;
    grid-template-columns: 14px 1fr;
    column-gap: var(--s-2);
    align-items: center;
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .menu button:hover:not(:disabled) {
    background: var(--bg-3);
  }
  .menu button:disabled {
    color: var(--fg-2);
  }
  .menu .muted {
    grid-column: 2;
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .top {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: var(--s-2);
  }
  /* The line itself, on the darkest ground, with the tool's line on top. */
  .line {
    display: flex;
    align-items: center;
    gap: var(--s-3);
    padding: var(--s-2) var(--s-3);
    background: var(--bg-0);
    border: 1px solid var(--border);
    border-top: 3px solid var(--tool-line);
    border-radius: var(--r-lg);
  }
  .editor {
    flex: 1;
    min-width: 0;
    height: 64px;
    display: flex;
    flex-direction: column;
  }
  .try {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--s-1);
  }
  .dim {
    margin-right: var(--s-1);
    font-size: var(--fs-xs);
    color: var(--fg-2);
  }
  .body {
    flex: 1;
    min-height: 0;
  }
  .left {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .link {
    padding: 0;
    color: var(--accent);
    background: none;
    border: none;
  }
  .link:hover {
    text-decoration: underline;
  }
  .start {
    padding: var(--s-3);
    overflow: auto;
    height: 100%;
  }
  .hint {
    margin: 0 0 var(--s-2);
    color: var(--fg-1);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: var(--s-2);
    margin: var(--s-4) 0 var(--s-1);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--fg-1);
  }
  .sw {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--tool-accent);
  }
  h4 {
    margin: var(--s-2) 0 var(--s-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--fg-1);
  }
  .tools {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: var(--s-2);
  }
  .tool-card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: var(--s-2) var(--s-3);
    text-align: left;
    color: var(--fg-1);
    background: var(--tool-wash);
    border: 1px solid var(--tool-line);
    border-radius: var(--r-md);
  }
  .tool-card:hover {
    border-color: var(--tool-accent);
  }
  .tool-card code {
    font-family: var(--font-mono);
    font-weight: var(--fw-semibold);
    color: var(--tool-accent);
  }
  .tool-card span {
    font-size: var(--fs-sm);
  }
</style>
