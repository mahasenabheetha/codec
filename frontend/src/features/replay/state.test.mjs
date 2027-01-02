// A run at any moment: each state, the jumps and the pace.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advance, nextEvent, nextFailure, previousEvent, statesAt, timeline } from './state.ts'

const pod = (start, end, phase = 'Succeeded', more = {}) => ({ start, end, phase, ok: end === undefined ? undefined : phase === 'Succeeded', errors: 0, ...more })
const step = (id, tries, more = {}) => ({
  id, name: id, parent: '', kind: 'step', kids: [], tries, phase: tries.at(-1)?.phase ?? '', start: tries[0]?.start, end: tries.at(-1)?.end, ...more,
})
const run = (steps, more = {}) => ({ name: 'r', phase: 'Failed', origin: 0, end: 100, live: false, estimated: false, hasLog: true, links: [], count: {}, steps, ...more })
const states = (r, id, ...times) => times.map((t) => statesAt(r, t).get(id).state)

test('a pod waits, runs and ends', () => {
  const r = run([step('a', [pod(10, 30, 'Succeeded', { first: 14 })])])
  assert.deepEqual(states(r, 'a', 0, 9.9, 10, 13.9, 14, 29.9, 30, 100), ['idle', 'idle', 'wait', 'wait', 'run', 'run', 'ok', 'ok'])
  assert.deepEqual(statesAt(r, 20).get('a'), { state: 'run', try: 0, took: 10, progress: 0.5 })
})

test('a wait that is not known is not shown', () => {
  assert.deepEqual(states(run([step('a', [pod(10, 30)])]), 'a', 10, 20), ['run', 'run'])
})

test('failed, and the cluster at fault', () => {
  const r = run([step('a', [pod(0, 5, 'Failed')]), step('b', [pod(0, 5, 'Error')]), step('c', [], { phase: 'Error', start: 2, end: 2 })])
  assert.deepEqual(['a', 'b', 'c'].map((id) => states(r, id, 6)[0]), ['fail', 'error', 'error'])
})

test('a retry, between its tries too', () => {
  const r = run([step('a', [pod(0, 10, 'Failed'), pod(20, 30, 'Succeeded', { first: 25 })])])
  assert.deepEqual(states(r, 'a', 5, 15, 21, 27, 30), ['run', 'retry', 'retry', 'retry', 'ok'])
  assert.deepEqual([15, 21].map((t) => statesAt(r, t).get('a')).map((n) => [n.try, !!n.between]), [[0, true], [1, false]])
})

test('never ran, waits for approval, from the cache', () => {
  const r = run([
    step('s', [], { phase: 'Skipped', passed: 40 }), step('o', [], { phase: 'Omitted', passed: 40 }),
    step('h', [pod(40, 60)], { kind: 'suspend' }), step('c', [], { phase: 'Succeeded', start: 5, end: 5, cached: true }),
  ])
  assert.deepEqual([...states(r, 's', 39, 40), ...states(r, 'o', 39, 40)], ['idle', 'skip', 'idle', 'omit'])
  assert.deepEqual(states(r, 'h', 39, 50, 60), ['idle', 'hold', 'ok'])
  assert.deepEqual(states(r, 'c', 4, 5), ['idle', 'ok'])
})

test('a group counts its steps and ends as Argo says', () => {
  const kid = (id, ...a) => step(id, [pod(...a)], { parent: 'g' })
  const g = (phase) => run([step('g', [], { kind: 'group', phase, start: 0, end: 30, kids: ['a', 'b'] }), kid('a', 0, 10, 'Failed', { first: 3 }), kid('b', 20, 30)])
  const now = (t, phase = 'Succeeded') => statesAt(g(phase), t).get('g')
  assert.equal(now(1).state, 'wait')
  assert.deepEqual(now(15), { state: 'run', total: 2, done: 1, failed: 1, took: 15, progress: 0.5 })
  assert.deepEqual([now(30).state, now(30, 'Failed').state], ['ok', 'fail']) // continueOn
})

test('a run still going', () => {
  const r = run([step('a', [pod(0)], { phase: 'Running' }), step('p', [pod(0, undefined, 'Pending')]), step('t', [pod(0, 50, 'Failed')], { phase: 'Running', end: undefined })], { live: true })
  const now = statesAt(r, 100)
  assert.deepEqual(['a', 'p', 't'].map((id) => now.get(id).state), ['run', 'wait', 'retry'])
  assert.equal(now.get('a').progress, undefined)
})

test('from the log alone nothing succeeds or fails', () => {
  const r = run([
    step('l', [], { kind: 'loop', start: 0, end: 20, phase: '', kids: ['a', 'b'] }),
    step('a', [pod(0, 10, '')], { parent: 'l' }), step('b', [pod(5, 20, '', { errors: 1 })], { parent: 'l' }),
  ], { estimated: true })
  assert.deepEqual(states(r, 'a', 5, 10), ['logging', 'logged'])
  assert.deepEqual(states(r, 'b', 0, 5, 20), ['unseen', 'logging', 'logerr'])
  assert.deepEqual(states(r, 'l', 0, 12, 20), ['logging', 'logging', 'logerr'])
  assert.deepEqual(timeline(r).failures, [{ time: 20, step: 'b', try: 0 }])
})

const jumpy = timeline(run([step('a', [pod(0, 10, 'Failed'), pod(20, 30, 'Failed')]), step('b', [pod(5, 30, 'Failed')])]))

test('from event to event', () => {
  assert.deepEqual(jumpy.events, [0, 5, 10, 20, 30, 100])
  assert.deepEqual([0, 5, 7, 30, 100].map((t) => nextEvent(jumpy, t)), [5, 10, 10, 100, 100])
  assert.deepEqual([100, 30, 7, 5, 0].map((t) => previousEvent(jumpy, t)), [30, 20, 5, 0, 0])
})

test('each failure in turn, two in the same second as well', () => {
  const seen = []
  let f
  for (let t = 0; seen.length < 4; t = f.time) {
    f = nextFailure(jumpy, t, f)
    seen.push([f.time, f.step, f.try])
  }
  assert.deepEqual(seen, [[10, 'a', 0], [30, 'a', 1], [30, 'b', 0], [10, 'a', 0]])
  assert.equal(nextFailure(jumpy, 100).time, 10) // from the end, round to the first
  assert.equal(nextFailure(jumpy, 3, jumpy.failures[1]).time, 10) // moved back since
})

test('quiet time is hurried through, never past an event', () => {
  const tl = timeline(run([step('a', [pod(0, 10)]), step('b', [pod(1210, 1220)])], { end: 1220 }))
  assert.equal(advance(tl, 0, 0.1, 60, true), 6)
  assert.equal(advance(tl, 10, 0.6, 60, true), 610) // half of a 1,200 s gap
  assert.equal(advance(tl, 10, 1.2 + 0.1, 60, true).toFixed(3), '1216.000') // then at its own pace
  assert.equal(advance(tl, 10, 0.6, 60, false), 46)
  assert.equal(advance(tl, 1215, 5, 60, true), 1220)
  let t = 0
  for (let i = 0; i < 500 && t < 1220; i++) t = advance(tl, t, 1 / 60, 60, true)
  assert.equal(t, 1220)
})
