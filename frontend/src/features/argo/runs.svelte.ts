// The runs an Argo view can show: those in the Log viewer's tabs. Its
// graph is coloured by one that has a status, and its Replay plays the
// same one unless a log alone is chosen there.

import type { ArgoNode, ArgoResult } from '../../lib/api/argo'
import type { Players } from '../logs/LogReplay.svelte'
import { replayOf } from '../logs/runs'
import { runFit } from '../logs/steps'
import { logTabs, type LogViewer } from '../logs/viewer.svelte'
import { loggedNode, nodeOf } from './stepnode'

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

  /** The choice as far as the colours go, which a log alone can't give. */
  colourPick = $derived(this.pick === 0 ? 0 : (this.#picked?.viewer.key ?? null))
  /** The run the graph is coloured by. */
  coloured = $derived(this.pick === 0 || !this.result ? null : (this.#picked ?? this.#best))
  /** The tab whose run Replay plays: "none" is about the colours only.
   *  One with just a log, so an estimate, is played when it is chosen. */
  played = $derived(logTabs.list.find((v) => v.key === this.pick && replayOf(v)) ?? this.#best?.viewer ?? null)

  /** Where each run is in this view's replay, apart from the Log viewer's. */
  readonly players: Players = new WeakMap()

  /** The workflow's own step for one of the played run's, to show its template. */
  node(name: string, template?: string): ArgoNode | undefined {
    const nodes = this.result?.nodes ?? []
    return this.played?.status ? nodeOf(nodes, name, template) : loggedNode(nodes, name)
  }

  /** Show this run; its tab in the Log viewer gives its log. */
  show(v: LogViewer) {
    this.pick = v.key
  }
}
