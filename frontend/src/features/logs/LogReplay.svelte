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
  import { term } from './terms'
  import { useViewer } from './viewer.svelte'

  // The run's status and this log, played back together (features/replay).
  let { active, onshow }: { active: boolean; onshow: () => void } = $props()
  const viewer = useViewer()

  const status = $derived(viewer.status!.run)
  const run = $derived(fromStatus(status, viewer.opened?.summary.steps))
  const player = $derived.by(() => {
    let p = players.get(status)
    // It opens at its end, with how the run went; Play starts it over.
    if (!p) players.set(status, (p = new Player(run.end)))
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

<Replay {run} {player} {active} {read} onshow={(sources) => {
  viewer.follow(query(sources))
  onshow()
}} />
