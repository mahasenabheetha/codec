// Where a replay is and how it is looked at. Kept in memory for as long
// as its run is, so going to the entries and back finds it as it was;
// only the speed and the panes' sizes are remembered (decision 19).

import { persisted } from '../../lib/stores/persist.svelte'
import type { Failure } from './state'
import type { ReplayStep } from './run'

/** Seconds of the run per second of watching. */
export const speed = persisted<number>('replay.speed', 60)
export const speeds = [10, 30, 60, 300]
export const maxZoom = 16

export class Player {
  t = $state(0)
  playing = $state(false)
  /** The step picked; null follows the one that is running. */
  picked = $state<string | null>(null)
  /** Groups and loops opened or folded by hand. */
  folds = $state.raw<Record<string, boolean>>({})
  zoom = $state(1)
  /** The log in place of the timeline. */
  big = $state(false)
  quiet = $state(true)
  graph = $state(true)
  /** The steps that set how long the run took, brought out. */
  critical = $state(false)
  /** The step under the pointer, in the graph or on the timeline. */
  hovered = $state<string | null>(null)
  /** The failure last gone to, so the next one comes after it. */
  failure = $state.raw<Failure | undefined>(undefined)

  constructor(t: number) {
    this.t = t
  }

  /** Groups start open; a loop's items, often many, start folded. */
  isOpen = (s: ReplayStep) => this.folds[s.id] ?? s.kind !== 'loop'

  /** Back to the step that is running. */
  follow() {
    this.picked = null
    this.critical = false
  }
  open(ids: string[]) {
    this.folds = { ...this.folds, ...Object.fromEntries(ids.map((id) => [id, true])) }
  }
  fold(s: ReplayStep) {
    this.folds = { ...this.folds, [s.id]: !this.isOpen(s) }
  }
}
