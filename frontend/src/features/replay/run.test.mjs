// What a replay knows of a run, and what it only guesses.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fromLog, fromStatus } from './run.ts'

const T = (s, frac = '') => `2026-12-01T10:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}${frac}Z`
const pod = (name, from, to, errors = 0) => ({ name, entries: 2, errors, warnings: 0, from, to, first: 0, firstError: errors ? 1 : -1 })
const step = (name, podStats) => ({
  ...pod(name, podStats.map((p) => p.from).sort()[0], podStats.map((p) => p.to).sort().at(-1)), pods: podStats.length, podStats,
})

const run = {
  name: 'shop', phase: 'Failed', startedAt: T(0), finishedAt: T(60), nodes: [],
  flow: {
    steps: [
      { id: 'b', name: 'build', kind: 'loop', phase: 'Succeeded', startedAt: T(0), finishedAt: T(20) },
      { id: 'b0', name: 'build(0:a)', parent: 'b', kind: 'step', phase: 'Succeeded', startedAt: T(0), finishedAt: T(10), tries: [{ id: 'b0', pod: 'shop-build-1', phase: 'Succeeded', startedAt: T(0), finishedAt: T(10) }] },
      { id: 'b1', name: 'build(1:b)', parent: 'b', kind: 'step', phase: 'Succeeded', startedAt: T(0), finishedAt: T(20), tries: [{ id: 'b1', pod: 'shop-build-2', phase: 'Succeeded', startedAt: T(0), finishedAt: T(20) }] },
      { id: 'd', name: 'deploy', kind: 'step', phase: 'Failed', startedAt: T(20), finishedAt: T(60), tries: [
        { id: 'd0', pod: 'shop-deploy-3', phase: 'Failed', exitCode: '1', startedAt: T(20), finishedAt: T(30) },
        { id: 'd1', pod: 'shop-deploy-4', phase: 'Failed', exitCode: '1', startedAt: T(35), finishedAt: T(60) },
      ] },
      { id: 'n', name: 'promote', kind: 'step', phase: 'Omitted', startedAt: T(60), finishedAt: T(60) },
    ],
    links: [['b', 'd'], ['d', 'n']],
    count: { steps: 3, withItems: 4 },
  },
}
const log = [
  step('build', [pod('shop-build-1', T(0, '.400'), T(9))]),
  step('deploy', [pod('pod/shop-deploy-3/main', T(26, '.500'), T(29), 1), pod('pod/shop-deploy-3/wait', T(24), T(30)), pod('shop-deploy-4', T(36), T(60, '.700'))]),
]

test('times count from the start; a step that never ran has none', () => {
  const r = fromStatus(run, log)
  assert.deepEqual([r.end, r.live, r.estimated, r.hasLog], [60, false, false, true])
  const by = Object.fromEntries(r.steps.map((s) => [s.id, s]))
  assert.deepEqual(by.b.kids, ['b0', 'b1'])
  assert.deepEqual([by.d.start, by.d.end, by.d.tries.length], [20, 60, 2])
  assert.deepEqual([by.n.start, by.n.end, by.n.passed, by.n.tries.length], [undefined, undefined, 60, 0])
})

test('the first log entry says about how long a pod waited', () => {
  const by = Object.fromEntries(fromStatus(run, log).steps.map((s) => [s.id, s]))
  assert.equal(by.b0.tries[0].first, 0.4)
  assert.equal(by.b1.tries[0].first, undefined) // it never logged: not known
  assert.deepEqual(by.d.tries.map((t) => t.first), [24, 36]) // any of its containers
  assert.deepEqual(by.d.tries.map((t) => t.errors), [1, 0])
  assert.deepEqual(by.d.tries[0].sources, ['pod/shop-deploy-3/main', 'pod/shop-deploy-3/wait'])
})

test('without the log nothing is said about waiting', () => {
  const r = fromStatus(run)
  assert.equal(r.hasLog, false)
  assert.ok(r.steps.every((s) => s.tries.every((t) => t.first === undefined)))
})

test('a run still going ends at the last thing known', () => {
  const going = structuredClone(run)
  Object.assign(going, { phase: 'Running', finishedAt: undefined })
  Object.assign(going.flow.steps[3], { phase: 'Running', finishedAt: undefined })
  Object.assign(going.flow.steps[3].tries[1], { phase: 'Running', finishedAt: undefined })
  going.flow.steps.pop()
  const bare = fromStatus(going)
  assert.deepEqual([bare.live, bare.end], [true, 35])
  const r = fromStatus(going, log)
  assert.equal(r.end, 60.7)
  assert.deepEqual([r.steps[3].end, r.steps[3].tries[1].end, r.steps[3].tries[1].ok], [undefined, undefined, undefined])
})

test('from the log alone: no results, no links', () => {
  const r = fromLog([
    step('deploy', [pod('p3', T(26), T(29), 1), pod('p4', T(36), T(60))]),
    step('build', [pod('p1', T(6), T(20)), pod('p2', T(8), T(12))]),
    { ...pod('quiet'), pods: 1 }, // entries without a time
  ], 'shop')
  assert.deepEqual([r.estimated, r.end, r.links.length, r.count], [true, 54, 0, { steps: 2, withItems: 3 }])
  assert.deepEqual(r.steps.map((s) => [s.name, s.kind, s.start, s.tries.length]), [
    ['build', 'loop', 0, 0], ['build #1', 'step', 0, 1], ['build #2', 'step', 2, 1], ['deploy', 'step', 20, 2],
  ])
  assert.ok(r.steps.every((s) => s.phase === '' && s.tries.every((t) => t.ok === undefined)))
})

test('from the log alone: a pod is one, whatever its containers', () => {
  const r = fromLog([step('deploy', [pod('pod/p3/main', T(6), T(9), 1), pod('pod/p3/wait', T(4), T(10)), pod('pod/p4/main', T(36), T(60))])])
  assert.equal(r.steps.length, 1)
  assert.deepEqual(r.steps[0].tries, [
    { start: 0, end: 6, phase: '', sources: ['pod/p3/main', 'pod/p3/wait'], errors: 1 },
    { start: 32, end: 56, phase: '', sources: ['pod/p4/main'], errors: 0 },
  ]) // no first: how long it waited isn't known
})

test('from the log alone: a step whose entries name no pod, pods past those counted', () => {
  const r = fromLog([{ ...pod('deploy', T(6), T(9)), pods: 0 }, { ...step('many', [pod('m1', T(6), T(9))]), pods: 1400 }])
  const by = Object.fromEntries(r.steps.map((s) => [s.name, s]))
  assert.deepEqual([by.deploy.tries[0].sources, by.deploy.tries[0].logStep, by.deploy.left], [[], 'deploy', undefined])
  assert.equal(by.many.left, 1399)
})

test('a log with no times has no replay', () => {
  assert.equal(fromLog([{ ...pod('a'), pods: 1 }]), null)
  assert.equal(fromLog([]), null)
})
