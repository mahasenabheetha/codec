<script lang="ts" module>
  import type { ArgoRun } from '../../lib/api/argo'
  import { Player } from '../replay/player.svelte'

  // A run's player lasts as long as its status does.
  const players = new WeakMap<ArgoRun, Player>()
</script>

<script lang="ts">
  import { logEntries } from '../../lib/api/logs'
  import Replay from '../replay/Replay.svelte'
  import { fromStatus, type ReplayTry } from '../replay/run'
  import { toLines, type TryLog } from '../replay/view'
  import { runText, runState } from '../replay/view'
  import NoLog from './NoLog.svelte'
  import { term } from './terms'
  import { logTabs, useViewer } from './viewer.svelte'

  // The run's status and this log, played back together (features/replay).
  let { active, onshow }: { active: boolean; onshow: () => void } = $props()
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

  // Every run loaded, in any tab, this one among them.
  const choices = () =>
    logTabs.list.flatMap((v) => {
      if (!v.status) return []
      const r = v === viewer ? run : fromStatus(v.status.run, v.opened?.summary.steps)
      return [{ key: v.key, name: r.name || v.status.name, sub: runText(r), state: runState(r), on: v === viewer }]
    })
  function choose(key: number) {
    const v = logTabs.list.find((x) => x.key === key)
    if (!v) return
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

<Replay {run} {player} {active} {read} {nolog} {choices} onchoose={choose} onother={() => logTabs.openRun()} onshow={(sources) => {
  viewer.follow(query(sources))
  onshow()
}} />
