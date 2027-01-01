<script lang="ts" module>
  import type { ArgoRun } from '../../lib/api/argo'
  import { Player } from '../replay/player.svelte'

  // A run's player lasts as long as its status does.
  const own = new WeakMap<ArgoRun, Player>()
</script>

<script lang="ts">
  import { logEntries } from '../../lib/api/logs'
  import Replay, { type TemplateOf } from '../replay/Replay.svelte'
  import { fromStatus, type ReplayTry } from '../replay/run'
  import { toLines, type TryLog } from '../replay/view'
  import NoLog from './NoLog.svelte'
  import { runChoices } from './runs'
  import { term } from './terms'
  import { logTabs, useViewer, type LogViewer } from './viewer.svelte'

  // The run's status and this log, played back together (features/replay).
  // The Argo view plays it too: there another run is chosen in place, and
  // the player is its own, so that only the one in view does any work.
  interface Props {
    active: boolean
    /** The step's entries are asked for in the log. */
    onshow: () => void
    onchoose?: (v: LogViewer) => void
    onother?: () => void
    players?: WeakMap<ArgoRun, Player>
    template?: TemplateOf
  }
  let { active, onshow, onchoose = choose, onother = () => logTabs.openRun(), players = own, template }: Props = $props()
  const viewer = useViewer()

  const status = $derived(viewer.status!.run)
  const run = $derived(fromStatus(status, viewer.opened?.summary.steps))
  const player = $derived.by(() => {
    let p = players.get(status)
    // It opens at its end, with how the run went; Play starts it over.
    if (!p) players.set(status, (p = new Player(run)))
    return p
  })

  const query = (sources: string[]) => sources.map((s) => term('source', s)).join(' OR ')

  /** A try's entries: the last ones of a very long log, where it ended. */
  const most = 1000
  async function entriesOf(t: ReplayTry, run: ReturnType<typeof fromStatus>): Promise<TryLog> {
    if (!t.sources.length) return { lines: [], total: 0 }
    const q = query(t.sources)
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
      const key = t.sources.join('\n')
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

<Replay {run} {player} {active} {read} {nolog} {template} choices={() => runChoices(viewer)} onchoose={(key) => {
  const v = logTabs.list.find((x) => x.key === key)
  if (v) onchoose(v)
}} {onother} onshow={(sources) => {
  viewer.follow(query(sources))
  onshow()
}} />
