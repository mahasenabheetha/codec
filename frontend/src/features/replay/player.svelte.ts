// Where a replay is and how it is looked at. Kept in memory for as long
// as its run is, so going to the entries and back finds it as it was;
// only the speed and the panes' sizes are remembered (decision 19).

import { persisted } from '../../lib/stores/persist.svelte'
import type { Failure } from './state'
import { foldOf, foldsTo, isBig, toggled, type Folds } from './folds'
import type { ReplayRun, ReplayStep } from './run'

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
  folds = $state.raw<Folds>({})
  /** The group the graph shows on its own; '' for the whole run. */
  inside = $state('')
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

  #big: boolean

  constructor(run: ReplayRun) {
    this.t = run.end
    this.#big = isBig(run)
  }

  foldOf = (s: ReplayStep) => foldOf(s, this.#big, this.folds)

  /** Back to the step that is running. */
  follow() {
    this.picked = null
    this.critical = false
  }
  enter(id: string) {
    this.inside = id
    this.graph = true
    this.big = false
  }
  /** Opens what a step is in, as little as shows it. */
  openTo(run: ReplayRun, id: string) {
    this.folds = foldsTo(run, id, this.folds)
  }
  fold(s: ReplayStep) {
    this.folds = { ...this.folds, [s.id]: toggled(s, this.foldOf(s)) }
  }
  showAll(s: ReplayStep) {
    this.folds = { ...this.folds, [s.id]: 'all' }
  }
}
