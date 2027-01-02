// What a run is doing at a moment. Everything a replay draws is a
// function of the time, so playing, dragging the scrubber and jumping
// all show the same thing. Pure: no clock, no frames.

import type { ReplayRun, ReplayStep, ReplayTry } from './run.ts'

export type State =
  | 'idle' // not started
  | 'wait' // its pod is made, nothing logged yet
  | 'run'
  | 'retry' // an earlier try failed; the next is on, or about to be
  | 'hold' // suspended, for approval or a time
  | 'ok'
  | 'fail'
  | 'error' // the cluster's fault, not the step's
  | 'skip' // its condition was false
  | 'omit' // a step it needed didn't succeed
  // From the log alone, where how a step ended isn't known, nor whether
  // it was there before it logged:
  | 'unseen'
  | 'logging'
  | 'logged'
  | 'logerr' // it logged errors

export interface Now {
  state: State
  /** The try going on, or the last one: an index in step.tries. */
  try?: number
  /** Between two tries: the next pod isn't made yet. */
  between?: boolean
  /** Seconds since this try started, or its length once over. */
  took?: number
  /** How far along, 0 to 1; undefined when its end isn't known. */
  progress?: number
  /** A group's or loop's own steps: how many, over, gone wrong. */
  total?: number
  done?: number
  failed?: number
}

const bad = (s: State) => s === 'fail' || s === 'error' || s === 'logerr'
const over = (s: State) => bad(s) || s === 'ok' || s === 'skip' || s === 'omit' || s === 'logged'

const ended = (phase: string): State => (phase === 'Error' ? 'error' : phase === 'Failed' ? 'fail' : 'ok')

function own(run: ReplayRun, s: ReplayStep, t: number): Now {
  if (s.passed !== undefined) return { state: t < s.passed ? 'idle' : s.phase === 'Skipped' ? 'skip' : 'omit' }
  if (run.estimated) return fromEntries(s, t)
  const i = lastStarted(s.tries, t)
  if (i < 0) {
    // No pod: a cached step, or one that went wrong before it had one.
    if (s.tries.length || s.start === undefined || t < s.start) return { state: 'idle' }
    if (s.end === undefined || t < s.end) return { state: s.phase === 'Pending' ? 'wait' : 'run', took: t - s.start, progress: part(t, s.start, s.end) }
    return { state: ended(s.phase), took: s.end - s.start }
  }
  const at = s.tries[i]
  if (at.end !== undefined && t >= at.end) {
    const took = at.end - at.start
    if (i < s.tries.length - 1) return { state: 'retry', try: i, between: true, took }
    // A Retry node that is still going after its last pod will try again.
    if (!at.ok && run.live && s.end === undefined) return { state: 'retry', try: i, between: true, took }
    return { state: ended(at.phase), try: i, took }
  }
  const now = { try: i, took: t - at.start, progress: part(t, at.start, at.end) }
  if (s.kind === 'suspend') return { ...now, state: 'hold' }
  if (i > 0) return { ...now, state: 'retry' }
  const waiting = at.phase === 'Pending' || (at.first !== undefined && t < at.first)
  return { ...now, state: waiting ? 'wait' : 'run' }
}

function fromEntries(s: ReplayStep, t: number): Now {
  const i = lastStarted(s.tries, t)
  if (i < 0) return { state: 'unseen' }
  const at = s.tries[i]
  const end = at.end ?? at.start
  const wrong = s.tries.slice(0, i + 1).some((x) => x.errors > 0 && t >= (x.end ?? x.start))
  if (t < end) return { state: 'logging', try: i, took: t - at.start, progress: part(t, at.start, end) }
  return { state: wrong ? 'logerr' : 'logged', try: i, took: end - at.start }
}

const part = (t: number, a: number, b?: number) => (b === undefined ? undefined : b > a ? (t - a) / (b - a) : 1)

function lastStarted(tries: ReplayTry[], t: number) {
  let i = tries.length - 1
  while (i >= 0 && tries[i].start > t) i--
  return i
}

/** Every step's state at second t, by step id. */
export function statesAt(run: ReplayRun, t: number): Map<string, Now> {
  const out = new Map<string, Now>()
  // Each step is after its parent, so backwards a group's steps are known.
  for (let k = run.steps.length - 1; k >= 0; k--) {
    const s = run.steps[k]
    if (!s.kids.length) {
      out.set(s.id, own(run, s, t))
      continue
    }
    let done = 0
    let failed = 0
    let waiting = 0
    let going = 0
    for (const id of s.kids) {
      const { state } = out.get(id)!
      if (over(state)) done++
      else if (state === 'wait') waiting++
      else if (state !== 'idle' && state !== 'unseen') going++
      if (bad(state)) failed++
    }
    const total = s.kids.length
    const now: Now = { state: 'idle', total, done, failed }
    if (run.estimated) {
      now.state = done === total ? (failed ? 'logerr' : 'logged') : done + going ? 'logging' : 'unseen'
    } else if (s.start !== undefined && t >= s.start) {
      // Argo's word on how it ended: a group may pass with a failed step
      // in it (continueOn), or fail for a reason none of them shows.
      if (s.end !== undefined && t >= s.end) now.state = ended(s.phase)
      else now.state = waiting && !going && !done ? 'wait' : 'run'
    }
    if (s.start !== undefined && t >= s.start) now.took = Math.min(t, s.end ?? t) - s.start
    if (now.state === 'run' || now.state === 'logging') now.progress = done / total
    out.set(s.id, now)
  }
  return out
}

/** A step going wrong: a failed try counts, retried later or not. */
export interface Failure {
  time: number
  step: string
  try: number
}

/** What a player needs to know of a run once, before it plays. */
export interface Timeline {
  end: number
  /** When anything starts, first logs, ends or is passed over; sorted. */
  events: number[]
  failures: Failure[]
}

export function timeline(run: ReplayRun): Timeline {
  const at = new Set<number>([0, run.end])
  const failures: Failure[] = []
  for (const s of run.steps) {
    for (const x of [s.start, s.end, s.passed]) if (x !== undefined) at.add(x)
    s.tries.forEach((t, i) => {
      for (const x of [t.start, t.first, t.end]) if (x !== undefined) at.add(x)
      if (t.end !== undefined && (run.estimated ? t.errors > 0 : !t.ok)) failures.push({ time: t.end, step: s.id, try: i })
    })
    if (!s.tries.length && !s.kids.length && s.end !== undefined && /^(Failed|Error)$/.test(s.phase)) failures.push({ time: s.end, step: s.id, try: 0 })
  }
  failures.sort((a, b) => a.time - b.time) // stable: same time, in the timeline's order
  return { end: run.end, events: [...at].filter((x) => x >= 0 && x <= run.end).sort((a, b) => a - b), failures }
}

// Times half a millisecond apart are one: seconds kept as fractions.
const eps = 0.0005

/** The index of the first event after t. */
function after(events: number[], t: number) {
  let a = 0
  let b = events.length
  while (a < b) {
    const m = (a + b) >> 1
    if (events[m] > t + eps) b = m
    else a = m + 1
  }
  return a
}

export const nextEvent = (tl: Timeline, t: number) => tl.events[after(tl.events, t)] ?? tl.end

export function previousEvent(tl: Timeline, t: number) {
  let i = after(tl.events, t) - 1
  while (i >= 0 && tl.events[i] >= t - eps) i--
  return tl.events[i] ?? 0
}

/** The next failure after t. Steps that fail in the same second come one
 *  after another: with the last one shown given, the one after it. Past
 *  the last it goes round to the first, so a run opened at its end, where
 *  nothing is left to come, still leads to what failed. */
export function nextFailure(tl: Timeline, t: number, shown?: Failure): Failure | undefined {
  const i = shown && Math.abs(shown.time - t) <= eps ? tl.failures.indexOf(shown) : -1
  return (i >= 0 ? tl.failures[i + 1] : tl.failures.find((f) => f.time > t + eps)) ?? tl.failures[0]
}

/** Longer stretches than this with no event are quiet, in seconds. */
export const quietAfter = 90
/** and take about this long to play when skipped. */
const quietFor = 1.2

/** Where the playhead is after `seconds` of watching at `speed`. Skipping
 *  quiet time hurries through a quiet stretch, never past its end, so no
 *  event goes by at the faster pace. */
export function advance(tl: Timeline, t: number, seconds: number, speed: number, skipQuiet: boolean) {
  if (!skipQuiet) return Math.min(tl.end, t + seconds * speed)
  let i = after(tl.events, t)
  while (seconds > 0 && i < tl.events.length) {
    const gap = tl.events[i] - (tl.events[i - 1] ?? 0)
    const rate = gap > quietAfter ? Math.max(speed, gap / quietFor) : speed
    const need = (tl.events[i] - t) / rate
    if (need > seconds) return t + seconds * rate
    seconds -= need
    t = tl.events[i++]
  }
  return Math.min(tl.end, t)
}
