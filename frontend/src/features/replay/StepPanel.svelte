<script lang="ts">
  import type { Snippet } from 'svelte'
  import Activity from '@lucide/svelte/icons/activity'
  import ChevronLeft from '@lucide/svelte/icons/chevron-left'
  import Copy from '@lucide/svelte/icons/copy'
  import Workflow from '@lucide/svelte/icons/workflow'
  import IconButton from '../../lib/components/IconButton.svelte'
  import VirtualList from '../../lib/components/VirtualList.svelte'
  import { copyText } from '../../lib/utils/clipboard'
  import type { TemplateOf } from './Replay.svelte'
  import type { Player } from './player.svelte'
  import type { ReplayRun, ReplayStep, ReplayTry } from './run'
  import type { Now } from './state'
  import { stateLook } from './states'
  import StepLog from './StepLog.svelte'
  import { clock, countsOf, label, rank, stateName, words, type TryLog } from './view'

  // One step at the playhead: how it is doing, why it failed and what it
  // had logged; or a group's steps, those that failed first; or the
  // critical path, in the order it ran.
  interface Props {
    run: ReplayRun
    player: Player
    step: ReplayStep
    /** The critical path's steps, shown instead of the step. */
    path?: ReplayStep[]
    states: Map<string, Now>
    read: (t: ReplayTry) => Promise<TryLog>
    onshow: (tries: ReplayTry[]) => void
    nolog: Snippet
    template?: TemplateOf
  }

  let { run, player, step, path, states, read, onshow, nolog, template }: Props = $props()

  const t = $derived(player.t)
  const now = $derived(states.get(step.id)!)
  const look = $derived(stateLook[now.state])
  const up = $derived(step.parent && !path ? run.steps.find((s) => s.id === step.parent) : undefined)

  interface Fact {
    k: string
    v: string
    title?: string
    copy?: boolean // Argo's own words: mono, with a copy button after
  }
  const written = $derived(path ? undefined : template?.(step))
  const facts = $derived.by((): Fact[] => {
    const out: Fact[] = []
    const add = (k: string, v: string, title?: string) => out.push({ k, v, title })
    if (path) {
      const longest = path.reduce((a, s) => (length(s) > length(a) ? s : a))
      add(run.live ? 'So far' : 'Run took', words(run.end))
      add('Longest', `${longest.name}, ${words(length(longest))}`)
      return out
    }
    const message = (v?: string) => v && out.push({ k: 'Message', v, title: v, copy: true })
    if (step.passed !== undefined) {
      add('Started', 'Never')
      if (t < step.passed) add('Why', 'Not known yet')
      else if (step.message) message(step.message)
      else add('Why', step.phase === 'Skipped' ? 'Its condition was false' : 'A step it needs did not succeed')
      return out
    }
    if (run.estimated) {
      const seen = step.start !== undefined && t >= step.start
      const i = now.try ?? 0
      const at = step.tries[i] as ReplayTry | undefined
      const [from, to] = at ? [at.start, at.end!] : [step.start!, step.end!]
      const ended = seen && t >= to
      if (seen && step.tries.length > 1) add('Pod', `${i + 1} of ${step.tries.length}, one after another`)
      if (step.kids.length) add('Pods', `${now.done} of ${now.total} past their last entry`)
      add('First entry', seen ? clock(from) : 'None yet')
      add('Last entry', ended ? clock(to) : seen ? 'Still logging' : 'None yet')
      if (seen) add('Logged for', `about ${words(Math.min(t, to) - from)}`, 'From its first entry to its last: it ran for at least this long')
      if (step.left) add('Left out', `${step.left.toLocaleString('en-US')} more pods: the log counts the first 1,000 of a step apart`)
      add('Result', 'Not known from the log')
      if (!step.kids.length) add('Exit code', 'Not known from the log')
      return out
    }
    if (step.start === undefined || t < step.start) {
      add('Started', 'Not yet')
      return out
    }
    if (step.kids.length) {
      add('Started', `${clock(step.start)} into the run`)
      add('Took', words(now.took ?? 0) + (step.end === undefined || t < step.end ? ' so far' : ''))
      add('Done', `${now.done} of ${now.total} ${step.kind === 'loop' ? 'items' : 'steps'}`)
      const slow = kids.reduce<ReplayStep | undefined>((a, s) => (soFar(s) > (a ? soFar(a) : 0) ? s : a), undefined)
      add('Slowest', slow ? `${slow.name}, ${words(soFar(slow))}${slow.end === undefined || t < slow.end ? ' so far' : ''}` : 'None yet')
      if (step.end !== undefined && t >= step.end && now.state !== 'ok') message(step.message)
      return out
    }
    const many = step.tries.length > 1
    const at = now.try === undefined ? undefined : step.tries[now.try]
    const end = at ? at.end : step.end
    const over = end !== undefined && t >= end
    add('Started', `${clock(at?.start ?? step.start)} into the run${many ? `, try ${(now.try ?? 0) + 1} of ${step.tries.length}` : ''}`)
    add('Took', step.cached ? 'Nothing: its result came from the cache' : over ? words(now.took ?? 0) : `${words(now.took ?? 0)} so far${end === undefined ? '' : `, of ${words(end - (at?.start ?? step.start))}`}`)
    if (end === undefined) add('Ended', 'Not yet, at the last update')
    if (at?.first !== undefined && step.kind !== 'suspend')
      add('Waited', `about ${words(Math.min(t, at.first) - at.start)}`, "An estimate: from when its pod was made to the step's first log entry")
    if (step.daemon) add('Kept on', 'It ran on while later steps used it')
    if (over && at?.exitCode && (run.hasLog || !many) && (at.exitCode !== '0' || !at.ok)) add('Exit code', at.exitCode)
    // With several tries each one's message is in the log, under its
    // heading; without a log, here.
    if (many && !run.hasLog)
      step.tries.forEach((x, i) => {
        if (t < x.start) return
        const ended = x.end !== undefined && t >= x.end
        add(`Try ${i + 1}`, ended ? `${x.ok ? 'Succeeded' : x.phase === 'Error' ? 'Error' : 'Failed'} after ${words(x.end! - x.start)}${!x.ok && x.exitCode ? `, exit code ${x.exitCode}` : ''}` : 'On now')
        if (ended && !x.ok) message(x.message)
      })
    if (over ? now.state !== 'ok' && !many : at?.phase === 'Pending') message(at?.message || step.message)
    if (step.kind === 'suspend') add('Log', 'None: an approval or a pause runs no pod')
    return out
  })

  const length = (s: ReplayStep) => (s.end ?? run.end) - (s.start ?? run.end)
  const share = (s: ReplayStep) => `${Math.round(run.end ? (length(s) / run.end) * 100 : 0)}% of the run`

  const soFar = (s: ReplayStep) => (s.start === undefined || t < s.start ? 0 : Math.min(t, s.end ?? t) - s.start)

  // A group's steps: what went wrong, then what is on, then the longest.
  const kids = $derived.by(() => {
    const inside = new Set(step.kids)
    return run.steps.filter((s) => inside.has(s.id))
  })
  const counts = $derived(path ? [] : countsOf(kids.map((s) => states.get(s.id)!)))
  const order = $derived(
    path ? 'The steps that set how long the run took, in order' : run.estimated ? `${now.failed ? 'Errors first, then' : 'First'} still logging, then logged for longest` : now.failed ? 'Failed first, then running, then slowest' : 'Running first, then slowest',
  )
  const items = $derived.by(() => {
    if (path) return path.map((s) => ({ s, now: states.get(s.id)!, word: share(s), took: clock(length(s)) }))
    return kids
      .map((s) => ({ s, now: states.get(s.id)!, word: stateName[states.get(s.id)!.state], secs: soFar(s) }))
      .sort((a, b) => rank[a.now.state] - rank[b.now.state] || b.secs - a.secs)
      .map(({ s, now, word, secs }) => ({ s, now, word, took: s.start === undefined || t < s.start ? '' : clock(secs) }))
  })
</script>

<section class="panel" class:big={player.big} aria-label={path ? 'Critical path' : step.name}>
  <div class="top">
    {#if up}<IconButton size="sm" icon={ChevronLeft} label="Back to {up.name}" onclick={() => (player.picked = up.id)} />{/if}
    {#if path}
      <span class="state" style:--st="var(--fg-1)"><Activity size={12} />Whole run</span>
      <h2>Critical path</h2>
    {:else}
      <span class="state" style:--st={look.colour}><look.icon size={12} />{stateName[now.state]}</span>
      <h2 title={step.name}>{label(step)}</h2>
    {/if}
    <span class="spacer"></span>
    {#if !path && step.kids.length && step.kind !== 'loop' && !run.estimated && player.inside !== step.id}
      <IconButton size="sm" icon={Workflow} label="Show only this group in the graph" onclick={() => player.enter(step.id)} />
    {/if}
    <button type="button" class="follow" aria-pressed={player.picked === null && !path} title="Show the step that is {run.estimated ? 'logging' : 'running'} now (F)" onclick={() => player.follow()}>Follow</button>
  </div>
  <div class="mid">
    <dl>
      {#each facts as f, i (i)}
        <dt>{f.k}</dt>
        <dd title={f.title}>
          <span class:mono={f.copy}>{f.v}</span>
          {#if f.copy}<IconButton size="sm" icon={Copy} label="Copy the message" tone="copy" onclick={() => copyText(f.v, 'The message')} />{/if}
        </dd>
      {/each}
      {#if written}
        <dt>Template</dt>
        <dd><button type="button" class="link" title="Open where it is written" onclick={written.open}>{written.text}</button></dd>
      {/if}
    </dl>
    {#if path || step.kids.length}
      <div class="items" role="group" aria-label={path ? 'Critical path' : `${run.estimated ? 'Pods' : 'Steps'} of ${step.name}`}>
        {#if counts.length}
          <div class="counts">
            {#each counts as [st, n] (st)}
              {@const l = stateLook[st]}
              <span class="state" style:--st={l.colour}><l.icon size={12} />{n} {st === 'logerr' ? 'with errors' : stateName[st].toLowerCase()}</span>
            {/each}
          </div>
        {/if}
        <p>{order}</p>
        <VirtualList count={items.length} estimate={26} windowFrom={40} overscan={150}>
          {#snippet row(i)}
            {@const r = items[i]}
            {#if r}
            {@const { s, now, word, took } = r}
            {@const l = stateLook[now.state]}
            <button class="item" type="button" style:--st={l.colour} title="{label(s)}: {stateName[now.state]}" onpointerenter={() => (player.hovered = s.id)} onpointerleave={() => (player.hovered = null)} onclick={() => (player.picked = s.id)}>
              <l.icon size={13} /><span class="name">{label(s)}</span><span class="word">{word}</span><span class="took">{took}</span>
            </button>
            {/if}
          {/snippet}
        </VirtualList>
      </div>
    {:else if step.tries.length && step.kind !== 'suspend' && !run.hasLog}
      {@render nolog()}
    {:else if step.tries.length && step.kind !== 'suspend'}
      <StepLog {step} {player} {read} {onshow} estimated={run.estimated} />
    {/if}
  </div>
</section>

<style>
  .panel {
    container: step / size;
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .top {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    min-height: 38px;
    padding: 0 var(--s-2) 0 var(--s-3);
    border-bottom: 1px solid var(--border);
  }
  .top > :global(.icon-btn) {
    flex: none;
    margin-left: calc(-1 * var(--s-2));
  }
  .state {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--s-1);
    height: 20px;
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: color-mix(in srgb, var(--st) 75%, var(--fg-0));
    background: color-mix(in srgb, var(--st) var(--soft), transparent);
    border-radius: var(--r-sm);
  }
  h2 {
    flex: 0 1 auto;
    min-width: 40px;
    margin: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-md);
    font-weight: var(--fw-semibold);
  }
  .spacer {
    flex: 1;
  }
  .follow {
    flex: none;
    height: 24px;
    padding: 0 var(--s-3);
    font-size: var(--fs-sm);
    color: var(--fg-1);
    background: none;
    border: 1px solid var(--border-strong);
    border-radius: var(--r-full);
  }
  .follow:hover {
    color: var(--fg-0);
    background: var(--bg-3);
  }
  .follow[aria-pressed='true'] {
    color: var(--tool-ink);
    background: var(--tool-accent-soft);
    border-color: var(--tool-line);
  }
  .mid {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .big .mid {
    flex-direction: row;
  }
  dl {
    flex: none;
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr);
    align-content: start;
    gap: 0 var(--s-2);
    margin: 0;
    padding: var(--s-2) var(--s-3);
    font-size: var(--fs-sm);
    border-bottom: 1px solid var(--border);
  }
  .big dl {
    width: 320px;
    overflow: auto;
    border-right: 1px solid var(--border);
    border-bottom: none;
  }
  /* Under the timeline it is wide and low: the facts beside the log, as
     when the log is enlarged. */
  @container step (min-width: 620px) and (max-height: 420px) {
    .mid {
      flex-direction: row;
    }
    dl {
      width: 320px;
      overflow: auto;
      border-right: 1px solid var(--border);
      border-bottom: none;
    }
  }
  dt {
    line-height: 22px;
    color: var(--fg-2);
  }
  dd {
    display: flex;
    align-items: center;
    gap: var(--s-1);
    min-width: 0;
    min-height: 22px;
    margin: 0;
  }
  dd span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mono {
    font-family: var(--font-mono);
    white-space: nowrap;
  }
  .link {
    min-width: 0;
    padding: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    color: var(--accent);
    background: none;
    border: none;
  }
  .link:hover {
    text-decoration: underline;
  }
  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--s-1);
    padding: var(--s-1) var(--s-2) 0;
  }
  p {
    margin: 0;
    padding: var(--s-1) var(--s-2);
    font-size: var(--fs-sm);
    color: var(--fg-1);
  }
  .items {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: var(--s-1);
  }
  .item {
    width: 100%;
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr) auto 56px;
    align-items: center;
    gap: var(--s-2);
    height: 26px;
    padding: 0 var(--s-2);
    font-size: var(--fs-sm);
    text-align: left;
    white-space: nowrap;
    color: var(--fg-0);
    background: none;
    border: none;
    border-radius: var(--r-sm);
  }
  .item:hover {
    background: var(--bg-3);
  }
  .item :global(svg) {
    color: var(--st);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .word {
    color: var(--fg-1);
  }
  .took {
    text-align: right;
    font-family: var(--font-mono);
  }
</style>
