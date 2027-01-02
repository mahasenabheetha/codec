<script lang="ts" module>
  import { Player } from '../replay/player.svelte'

  /** A run's player lasts as long as its status does; an estimated one's
   *  as its log's files, which may grow. */
  export type Players = WeakMap<object, Player>
  const own: Players = new WeakMap()
</script>

<script lang="ts">
  import { logEntries } from '../../lib/api/logs'
  import Replay, { type TemplateOf } from '../replay/Replay.svelte'
  import Estimated from '../replay/Estimated.svelte'
  import type { ReplayRun, ReplayTry } from '../replay/run'
  import { toLines, type TryLog } from '../replay/view'
  import NoLog from './NoLog.svelte'
  import { replayOf, runChoices } from './runs'
  import { term } from './terms'
  import { logTabs, useViewer, type LogViewer } from './viewer.svelte'

  // The run's status and this log, or the log alone, played back
  // (features/replay). Only for a tab that has a run (replayOf).
  // The Argo view plays it too: there another run is chosen in place, and
  // the player is its own, so that only the one in view does any work.
  interface Props {
    active: boolean
    /** The step's entries are asked for in the log. */
    onshow: () => void
    onchoose?: (v: LogViewer) => void
    onother?: () => void
    players?: Players
    template?: TemplateOf
  }
  let { active, onshow, onchoose = choose, onother = () => logTabs.openRun(), players = own, template }: Props = $props()
  const viewer = useViewer()

  const run = $derived(replayOf(viewer)!)
  const player = $derived.by(() => {
    const of = viewer.status?.run ?? viewer.sources
    let p = players.get(of)
    // It opens at its end, with how the run went; Play starts it over.
    if (!p) players.set(of, (p = new Player(run)))
    return p
  })
  // What is wrong with a status given is said in the note.
  $effect(() => {
    if (!viewer.problem || viewer.status) return
    player.graph = true
    player.big = false
  })

  const terms = (t: ReplayTry) => (t.logStep ? [term('step', t.logStep)] : t.sources.map((s) => term('source', s)))
  const query = (tries: ReplayTry[]) => [...new Set(tries.flatMap(terms))].join(' OR ')

  /** A try's entries: the last ones of a very long log, where it ended. */
  const most = 1000
  async function entriesOf(t: ReplayTry, run: ReplayRun): Promise<TryLog> {
    const q = query([t])
    if (!q) return { lines: [], total: 0 }
    return viewer.withLog(async (id) => {
      let page = await logEntries(id, { q, limit: most })
      if (page.total > most) page = { ...page, entries: (await logEntries(id, { q, limit: most, offset: page.total - most })).entries }
      return { lines: toLines(page.entries, t, run), total: page.total }
    })
  }

  function choose(v: LogViewer) {
    v.tab = 'replay'
    logTabs.select(v)
  }

  // What has been read, for as long as the log is this one.
  const keep = 60
  const read = $derived.by(() => {
    void viewer.version
    const r = run
    const kept = new Map<string, Promise<TryLog>>()
    return (t: ReplayTry) => {
      const key = query([t])
      let p = kept.get(key)
      if (!p) {
        p = entriesOf(t, r)
        p.catch(() => kept.delete(key))
        kept.set(key, p)
        if (kept.size > keep) kept.delete(kept.keys().next().value!)
      }
      return p
    }
  })
</script>

{#snippet nolog()}<NoLog />{/snippet}
{#snippet note()}
  <Estimated workflow={run.name} reading={viewer.reading} problem={viewer.problem} onread={(t, name) => viewer.readStatus(t, name)} onclose={() => (player.graph = false)} />
{/snippet}

<Replay {run} {player} {active} {read} {nolog} {note} {template} choices={() => runChoices(viewer)} onchoose={(key) => {
  const v = logTabs.list.find((x) => x.key === key)
  if (v) onchoose(v)
}} {onother} onshow={(tries) => {
  viewer.follow(query(tries))
  onshow()
}} />
