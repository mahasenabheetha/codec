// The run a replay plays: an Argo run's steps with their times in
// seconds from its start. Made from its status, with its log beside it
// when there is one, or estimated from the log alone. Pure, so what is
// known and what is a guess can be tested.

import type { ArgoFlowStep, ArgoRun } from '../../lib/api/argo'
import type { LogStep } from '../../lib/api/logs'
import { podOf } from '../logs/pods.ts'

/** One pod of a step: a retried step has several. */
export interface ReplayTry {
  start: number // its pod was made (from the log alone: its first entry)
  /** Its first log entry: about when it stopped waiting. Argo doesn't
   *  record that moment, so undefined means not known, never "no wait". */
  first?: number
  end?: number // undefined while it runs
  ok?: boolean // undefined while it runs, and when only the log is known
  phase: string
  exitCode?: string
  message?: string
  sources: string[] // what the log calls its pod, one per container
  /** The log's step, when its entries name no pod. */
  logStep?: string
  errors: number // error entries it logged
}

export interface ReplayStep {
  id: string
  name: string
  parent: string // '' at the top
  kind: ArgoFlowStep['kind']
  hook?: 'exit' | 'hook'
  template?: string
  phase: string // '' when not known
  message?: string
  cached?: boolean
  daemon?: boolean
  critical?: boolean
  /** When Argo skipped or omitted it, for a step that never ran. */
  passed?: number
  start?: number // undefined when it never ran
  end?: number // undefined while it runs
  kids: string[]
  /** Those of its kids that ended badly, or logged errors when the log is
   *  all there is. One that passed on a later try isn't among them. */
  bad?: string[]
  tries: ReplayTry[]
  /** Sources of a log that are past those it counts apart. */
  left?: number
}

export interface ReplayRun {
  name: string
  phase: string
  message?: string
  origin: number // the start, ms since 1970
  end: number // seconds; for a live run the last moment the file knows of
  /** Still going when its status was saved. */
  live: boolean
  /** From the log alone: no links, no results, times from entries. */
  estimated: boolean
  /** Whether a log was there to read waits from. */
  hasLog: boolean
  steps: ReplayStep[] // each after its parent
  links: [string, string][]
  /** Steps as written, and with each loop item counted. */
  count: { steps: number; withItems: number }
}

const ms = (s?: string) => (s ? Date.parse(s) : NaN)
const known = (n: number) => Number.isFinite(n)

/** A run from its status, and the steps its log has ([] without one). */
export function fromStatus(run: ArgoRun, log: LogStep[] = []): ReplayRun {
  const flow = run.flow
  const pods = new Map<string, NonNullable<LogStep['podStats']>[number][]>()
  for (const st of log)
    for (const p of st.podStats ?? []) {
      const at = podOf(p.name)
      pods.set(at, [...(pods.get(at) ?? []), p]) // a pod's containers log apart
    }
  const logged = flow.steps.flatMap((s) => (s.tries ?? []).flatMap((t) => (t.pod ? (pods.get(t.pod) ?? []) : [])))

  const stamps = [
    ms(run.startedAt),
    ...flow.steps.flatMap((s) => [ms(s.startedAt), ms(s.finishedAt), ...(s.tries ?? []).flatMap((t) => [ms(t.startedAt), ms(t.finishedAt)])]),
  ].filter(known)
  const origin = known(ms(run.startedAt)) ? ms(run.startedAt) : stamps.reduce((a, b) => Math.min(a, b), Infinity)
  const at = (s?: string) => (known(ms(s)) ? Math.max(0, (ms(s) - origin) / 1000) : undefined)
  const live = !run.finishedAt && !/^(Succeeded|Failed|Error)$/.test(run.phase ?? '')
  // The file doesn't say when it was saved: the last thing known to have
  // happened stands in, a log entry too, as the log is often newer.
  const last = [ms(run.finishedAt), ...stamps, ...(live ? logged.map((p) => ms(p.to)) : [])].filter(known)
  const end = known(origin) ? Math.max(0, (last.reduce((a, b) => Math.max(a, b), origin) - origin) / 1000) : 0

  const steps = flow.steps.map((s): ReplayStep => {
    const tries = (s.tries ?? []).map((t): ReplayTry => {
      const mine = (t.pod && pods.get(t.pod)) || []
      const start = at(t.startedAt) ?? 0
      const stop = at(t.finishedAt)
      const entries = mine.map((p) => at(p.from)).filter((x) => x !== undefined)
      // Argo's times are whole seconds, the log's are finer: an entry in
      // the pod's first second came at its start, one after its end at it.
      const first = entries.length ? Math.min(Math.max(Math.min(...entries), start), stop ?? Infinity) : undefined
      return {
        start, first, end: stop, ok: stop === undefined ? undefined : t.phase === 'Succeeded', phase: t.phase ?? '',
        exitCode: t.exitCode, message: t.message, sources: mine.map((p) => p.name), errors: mine.reduce((n, p) => n + p.errors, 0),
      }
    })
    const ran = s.phase !== 'Skipped' && s.phase !== 'Omitted'
    return {
      // The exit handler's name starts with the run's: shop-x7k2p.onExit.
      id: s.id, name: s.hook && s.name.startsWith(run.name + '.') ? s.name.slice(run.name.length + 1) : s.name, parent: s.parent ?? '', kind: s.kind, hook: s.hook, template: s.template, phase: s.phase ?? '', message: s.message, cached: s.cached, daemon: s.daemon, critical: s.critical,
      passed: ran ? undefined : (at(s.startedAt) ?? at(s.finishedAt) ?? end),
      start: ran ? at(s.startedAt) : undefined, end: ran ? at(s.finishedAt) : undefined, kids: [], tries,
    }
  })
  nest(steps)
  return {
    name: run.name, phase: run.phase ?? '', message: run.message, origin: known(origin) ? origin : 0, end, live, estimated: false,
    hasLog: logged.length > 0, steps, links: flow.links, count: flow.count,
  }
}

/** A run from its log alone: each step's first and last entries. Steps
 *  that logged nothing aren't there, and nothing says how one ended.
 *  A pod is named by its template, so those of one template are a step.
 *  null when no step has a time. */
export function fromLog(log: LogStep[], name = ''): ReplayRun | null {
  const timed = log.filter((s) => s.from && s.to)
  if (!timed.length) return null
  const origin = timed.reduce((a, s) => Math.min(a, ms(s.from)), Infinity)
  const at = (s?: string) => (ms(s) - origin) / 1000
  const steps: ReplayStep[] = []
  for (const s of timed) {
    const pods = new Map<string, ReplayTry>() // a pod's containers log apart
    for (const p of s.podStats ?? []) {
      if (!p.from || !p.to) continue
      const t = pods.get(podOf(p.name)) ?? { start: Infinity, end: -Infinity, phase: '', sources: [], errors: 0 }
      pods.set(podOf(p.name), { ...t, start: Math.min(t.start, at(p.from)), end: Math.max(t.end!, at(p.to)), sources: [...t.sources, p.name], errors: t.errors + p.errors })
    }
    const tries = [...pods.values()].sort((a, b) => a.start - b.start)
    if (!tries.length) tries.push({ start: at(s.from), end: at(s.to), phase: '', sources: [], logStep: s.name, errors: s.errors })
    const left = s.pods - (s.podStats?.length ?? 0)
    const step = { id: s.name, name: s.name, parent: '', phase: '', start: at(s.from), end: at(s.to), kids: [], ...(s.podStats?.length && left > 0 ? { left } : {}) }
    // Pods one after another read as one step that ran again; pods side by
    // side as many at once. Which of them were retries the log can't say.
    const apart = tries.every((t, i) => !i || t.start >= tries[i - 1].end!)
    if (apart) {
      steps.push({ ...step, kind: 'step', tries })
      continue
    }
    steps.push({ ...step, kind: 'loop', tries: [] })
    tries.forEach((t, i) =>
      steps.push({ ...step, id: `${s.name}/${i}`, name: `${s.name} #${i + 1}`, parent: s.name, kind: 'step', left: undefined, start: t.start, end: t.end, kids: [], tries: [t] }),
    )
  }
  const tops = steps.filter((s) => !s.parent).sort((a, b) => a.start! - b.start!)
  const ordered = tops.flatMap((t) => [t, ...steps.filter((s) => s.parent === t.id)])
  nest(ordered)
  return {
    name, phase: '', origin, end: timed.reduce((a, s) => Math.max(a, at(s.to)), 0), live: false, estimated: true, hasLog: true, steps: ordered, links: [],
    count: { steps: tops.length, withItems: ordered.filter((s) => s.kind !== 'loop').length },
  }
}

function nest(steps: ReplayStep[]) {
  const by = new Map(steps.map((s) => [s.id, s]))
  for (const s of steps) by.get(s.parent)?.kids.push(s.id)
  const wrong = (s: ReplayStep) => /^(Failed|Error)$/.test(s.phase) || (!s.phase && s.tries.some((t) => t.errors > 0))
  for (const s of steps) if (s.kids.length) s.bad = s.kids.filter((id) => wrong(by.get(id)!))
}
