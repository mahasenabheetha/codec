// The runs an Argo view can show: those with a status in the Log
// viewer's tabs. Its graph is coloured by one and its Replay plays it, so
// both agree on which.

import type { ArgoNode, ArgoResult, ArgoRun } from '../../lib/api/argo'
import { runFit } from '../logs/steps'
import { logTabs, type LogViewer } from '../logs/viewer.svelte'
import type { Player } from '../replay/player.svelte'
import { nodeOf } from './stepnode'

export class WorkflowRuns {
  /** The workflow in view, resolved. */
  result = $state.raw<ArgoResult | null>(null)
  /** A tab's key; null for the run that fits best, 0 for none. */
  pick = $state<number | null>(null)

  all = $derived(logTabs.list.filter((v) => v.status).map((v) => ({ viewer: v, run: v.status!.run })))
  #picked = $derived(this.all.find((r) => r.viewer.key === this.pick))
  /** The one with the most of this workflow's step names. */
  #best = $derived.by(() => {
    if (!this.result) return null
    const names = this.result.nodes.map((n) => n.name)
    let best = null
    let fit = 0
    for (const r of this.all) {
      const f = runFit(r.run, names)
      if (f > fit) [best, fit] = [r, f]
    }
    return best
  })

  /** The run the graph is coloured by. */
  coloured = $derived(this.pick === 0 || !this.result ? null : (this.#picked ?? this.#best))
  /** The run Replay plays: "none" is about the colours only. */
  played = $derived(this.#picked ?? this.#best)

  /** Where each run is in this view's replay, apart from the Log viewer's. */
  readonly players = new WeakMap<ArgoRun, Player>()

  /** The workflow's own step for one of a run's, to show its template. */
  node(name: string, template?: string): ArgoNode | undefined {
    return nodeOf(this.result?.nodes ?? [], name, template)
  }

  /** Show this run; its tab in the Log viewer gives its log. */
  show(v: LogViewer) {
    this.pick = v.key
  }
}
