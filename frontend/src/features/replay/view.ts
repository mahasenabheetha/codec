// What a replay shows of a run at a moment, in words and in bars. Pure,
// like state.ts, so the wording of what is known, and of what is only
// about right, can be tested.

import type { Fold } from './folds.ts'
import type { Now, State } from './state.ts'
import type { ReplayRun, ReplayStep, ReplayTry } from './run.ts'

const pad = (n: number) => String(n).padStart(2, '0')

/** A moment in the run: 3:42, or 1:03:42 past an hour. */
export function clock(s: number): string {
  s = Math.max(0, Math.floor(s + 0.0005))
  const h = Math.floor(s / 3600)
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`
}

/** A length of time: 8 s, 3 min 20 s, 2 h 5 min. */
export function words(s: number): string {
  s = Math.max(0, Math.round(s))
  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`
  return `${Math.floor(s / 3600)} h${Math.floor(s / 60) % 60 ? ` ${Math.floor(s / 60) % 60} min` : ''}`
}

/** Each state's word; its icon is in states.ts. */
export const stateName: Record<State, string> = {
  idle: 'Not started',
  wait: 'Waiting',
  run: 'Running',
  retry: 'Retrying',
  hold: 'Suspended',
  ok: 'Succeeded',
  fail: 'Failed',
  error: 'Error',
  skip: 'Skipped',
  omit: 'Omitted',
  unseen: 'No entries yet',
  logging: 'Logging',
  logged: 'In the log',
  logerr: 'Errors in log',
}

/** A step's state in a few words: "Retry 2 of 2, 0:24 so far". */
export function stateText(s: ReplayStep, now: Now): string {
  if (now.total !== undefined) {
    if (now.state === 'idle' || now.state === 'unseen') return stateName[now.state]
    // Its last entry is all that is known of a pod's end.
    if (/^log/.test(now.state)) return `${stateName[now.state]}, ${now.done} of ${now.total} pods past their last entry${now.failed ? `, ${now.failed} with errors` : ''}`
    return `${stateName[now.state]}, ${now.done} of ${now.total} done${now.failed ? `, ${now.failed} failed` : ''}`
  }
  const n = s.tries.length
  const took = now.took === undefined ? '' : clock(now.took)
  switch (now.state) {
    case 'retry':
      return now.between ? 'Retrying soon' : `Retry ${(now.try ?? 0) + 1} of ${n}, ${took} so far`
    case 'wait':
      return `Waiting, about ${took}`
    case 'run':
    case 'hold':
    case 'logging':
      return `${stateName[now.state]}, ${took} so far`
    case 'ok':
      return s.cached ? 'Succeeded, from the cache' : n > 1 ? `Succeeded on try ${n}` : `Succeeded after ${took}`
    case 'fail':
    case 'error':
      return `${stateName[now.state]} after ${took}${n > 1 ? `, try ${n}` : ''}`
  }
  return stateName[now.state]
}

export const label = (s: ReplayStep) => s.name + (s.kind === 'loop' ? ` ×${s.kids.length}` : s.kids.length ? ` (${s.kids.length})` : '')

/** A row of the timeline: a step, or what a group open to its failures
 *  leaves out (`others` steps of `step`). */
export interface Row {
  step: ReplayStep
  depth: number
  others?: number
}

/** The steps in view, each under its open parents. */
export function rowsOf(run: ReplayRun, fold: (s: ReplayStep) => Fold): Row[] {
  const by = new Map(run.steps.map((s) => [s.id, s]))
  const out: Row[] = []
  const add = (step: ReplayStep, depth: number) => {
    out.push({ step, depth })
    const f = step.kids.length ? fold(step) : 'shut'
    if (f === 'shut') return
    const kids = f === 'bad' ? step.bad! : step.kids
    for (const id of kids) add(by.get(id)!, depth + 1)
    if (kids.length < step.kids.length) out.push({ step, depth: depth + 1, others: step.kids.length - kids.length })
  }
  for (const s of run.steps) if (!s.parent) add(s, 0)
  return out
}

/** The step itself when it is shown, else the nearest group or loop
 *  round it that is. */
export function nearest(by: Map<string, ReplayStep>, shown: (id: string) => boolean, id: string | null | undefined): string | null {
  for (let s = id ? by.get(id) : undefined; s; s = by.get(s.parent)) if (shown(s.id)) return s.id
  return null
}

/** A group's steps by state, in the order they matter. */
export function countsOf(kids: Now[]): [State, number][] {
  const n = new Map<State, number>()
  for (const k of kids) n.set(k.state, (n.get(k.state) ?? 0) + 1)
  return [...n].sort((a, b) => rank[a[0]] - rank[b[0]])
}

/** What went wrong, then what is on, then what is over. */
export const rank: Record<State, number> = { fail: 0, error: 0, logerr: 0, retry: 1, run: 2, hold: 2, logging: 2, wait: 3, ok: 4, logged: 4, skip: 5, omit: 5, idle: 6, unseen: 6 }

/** How a run went, as one state. */
export const runState = (run: ReplayRun): State =>
  run.estimated ? 'logged' : run.live ? 'run' : run.phase === 'Succeeded' ? 'ok' : run.phase === 'Error' ? 'error' : 'fail'

/** A run in a few words, to choose it by: how it went, and whether its
 *  log is here. */
export function runText(run: ReplayRun): string {
  if (run.estimated) return 'Log only, so estimated'
  const how = run.live ? `Last update at ${clock(run.end)}, still running` : `${stateName[runState(run)]} after ${words(run.end)}`
  return `${how}, ${run.hasLog ? 'with its log' : 'no log'}`
}

/** What happened at second t, said after a jump to it: on the screen it
 *  is seen, but the buttons and keys that jump say nothing of their own.
 *  What went wrong comes first, or the step the jump was to. */
export function heard(run: ReplayRun, states: Map<string, Now>, t: number, first?: string): string {
  const near = (x?: number) => x !== undefined && Math.abs(x - t) <= 0.0005
  const at = run.steps.filter((s) => s.id === first || [s.start, s.end, s.passed, ...s.tries.flatMap((x) => [x.start, x.first, x.end])].some(near))
  const own = at.filter((s) => !s.kids.length)
  const place = (s: ReplayStep) => (s.id === first ? -1 : rank[states.get(s.id)!.state])
  const all = (own.length ? own : at).sort((a, b) => place(a) - place(b))
  const said = all.slice(0, 3).map((s) => `${s.name}: ${stateText(s, states.get(s.id)!)}`)
  if (all.length > 3) said.push(`and ${all.length - 3} more`)
  return [clock(t), ...said].join('. ')
}

/** The groups and loops a step is in, the innermost first. */
export function parentsOf(run: ReplayRun, id: string): string[] {
  const by = new Map(run.steps.map((s) => [s.id, s]))
  const out: string[] = []
  for (let p = by.get(id)?.parent; p && !out.includes(p); p = by.get(p)?.parent) out.push(p)
  return out
}

/** The step to show when none is picked: of those going on, the one that
 *  started last; else the last that started. Groups only when nothing
 *  else has. */
export function followed(run: ReplayRun, states: Map<string, Now>, t: number): ReplayStep | undefined {
  let best: ReplayStep | undefined
  let rank = -1
  for (const s of run.steps) {
    if (s.kids.length || s.start === undefined || s.start > t) continue
    const going = /^(wait|run|retry|hold|logging)$/.test(states.get(s.id)!.state) ? 1 : 0
    if (going > rank || (going === rank && s.start > best!.start!)) {
      best = s
      rank = going
    }
  }
  return best ?? run.steps.find((s) => !s.kids.length) ?? run.steps[0]
}

/** A piece of a step's row: what it did from one second to another. */
export interface Bar {
  kind: 'wait' | 'run' | 'ok' | 'fail' | 'error' | 'retry' | 'hold' | 'est' | 'next'
  from: number
  to: number
  text?: string
  title: string
  /** It was still going when the status was saved: no known end. */
  open?: boolean
}

/** A step's tries, or the one it had without a pod. */
function pieces(s: ReplayStep): ReplayTry[] {
  if (s.tries.length || s.start === undefined) return s.tries
  return [{ start: s.start, end: s.end, ok: s.end === undefined ? undefined : !/^(Failed|Error)$/.test(s.phase), phase: s.phase, sources: [], errors: 0 }]
}

/** A step's row at second t: what has happened solid, the rest to come. */
export function barsOf(run: ReplayRun, s: ReplayStep, now: Now, t: number): Bar[] {
  const out: Bar[] = []
  const put = (b: Bar) => {
    if (b.to > b.from || (b.kind !== 'next' && b.to === b.from)) out.push(b)
  }
  const next = (from: number, to: number) => put({ kind: 'next', from: Math.max(from, t), to, title: 'Still to come' })
  if (s.kids.length) {
    if (s.start === undefined) return out
    const end = s.end ?? run.end
    const text = now.state === 'idle' || now.state === 'unseen' ? '' : `${now.done} of ${now.total}`
    const kind = run.estimated ? 'est' : now.state === 'ok' || now.state === 'fail' || now.state === 'error' ? now.state : 'run'
    if (t >= s.start) put({ kind, from: s.start, to: Math.min(end, t), text, title: `${label(s)}: ${stateText(s, now)}`, open: s.end === undefined && t >= end })
    next(s.start, end)
    return out
  }
  const all = pieces(s)
  all.forEach((x, i) => {
    const text = all.length > 1 ? String(i + 1) : ''
    const end = x.end ?? run.end
    const over = x.end !== undefined && t >= x.end
    const began = x.first ?? x.start
    if (t >= x.start) {
      if (run.estimated) put({ kind: 'est', from: x.start, to: Math.min(end, t), text, title: `First entry at ${clock(x.start)}, last at ${clock(end)}` })
      else if (s.kind === 'suspend') put({ kind: 'hold', from: x.start, to: Math.min(end, t), text: 'Suspended', title: `Suspended for ${words(Math.min(end, t) - x.start)}`, open: x.end === undefined })
      else {
        const pending = x.phase === 'Pending'
        if (pending || began > x.start)
          put({ kind: 'wait', from: x.start, to: Math.min(pending ? end : began, t), title: pending ? 'Waiting for its pod to start' : `Waited about ${words(began - x.start)}, to its first log entry` })
        if (!pending && t >= began)
          put({
            kind: over ? (x.ok ? 'ok' : x.phase === 'Error' ? 'error' : 'fail') : i ? 'retry' : 'run',
            from: began, to: Math.min(end, t), text, open: x.end === undefined,
            title: `${text ? `Try ${text}: ` : ''}${over ? `${x.ok ? 'succeeded' : 'failed'} after ${words(end - x.start)}` : `${words(t - x.start)} so far`}`,
          })
      }
    }
    next(x.start, end)
  })
  return out
}

const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14_400, 21_600, 43_200, 86_400]

/** Times along the axis, on round numbers, about `room` px or more apart. */
export function ticksOf(end: number, width: number, room = 76): number[] {
  if (end <= 0 || width <= 0) return [0]
  const every = steps.find((v) => (v / end) * width >= room) ?? Math.ceil(end / 86_400 / Math.max(1, width / room)) * 86_400
  const out = []
  // The last one keeps clear of the edge, where its label would be cut.
  for (let k = 0; k <= end - (every * 0.3); k += every) out.push(k)
  return out.length ? out : [0]
}

/** One log entry of a step, its time in seconds of the run. */
export interface LogLine {
  i: number // its place in the log
  at: number
  level: string
  text: string
}

/** What one try logged: its last entries when there are very many. */
export interface TryLog {
  lines: LogLine[]
  total: number
}

/** A row of the step's log: a try's heading, Argo's message under it,
 *  entries left out, or an entry. */
export type LogRow =
  | { kind: 'try' | 'message'; at: number; try: number }
  | { kind: 'cut'; at: number; n: number; try: number }
  | { kind: 'line'; at: number; line: LogLine }

/** Entries as they were logged, in the run's seconds. Argo's times are
 *  whole seconds and the log's are finer: one just outside its pod's life
 *  belongs at its edge, or a failure's own error would come after it. */
export function toLines(rows: { i: number; time?: string; level?: string; message: string; error?: string }[], t: ReplayTry, run: ReplayRun): LogLine[] {
  let last = t.start
  return rows.map((r) => {
    const ms = r.time ? Date.parse(r.time) : NaN
    if (Number.isFinite(ms)) last = Math.min(Math.max((ms - run.origin) / 1000, t.start), t.end ?? run.end)
    return { i: r.i, at: last, level: r.level ?? '', text: (r.message || r.error || '').split('\n')[0] }
  })
}

/** The whole log of a step, in order; what is at or before the playhead
 *  is shown. */
export function logRows(s: ReplayStep, logs: TryLog[]): LogRow[] {
  const many = s.tries.length > 1
  return s.tries.flatMap((t, k): LogRow[] => {
    const log = logs[k] ?? { lines: [], total: 0 }
    const out: LogRow[] = []
    if (many) {
      out.push({ kind: 'try', at: t.start, try: k })
      if (t.message && t.end !== undefined && !t.ok) out.push({ kind: 'message', at: t.end, try: k })
    }
    if (log.total > log.lines.length) out.push({ kind: 'cut', at: t.start, n: log.total - log.lines.length, try: k })
    for (const line of log.lines) out.push({ kind: 'line', at: line.at, line })
    return out
  })
}
