// What a replay says and draws of a run.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { statesAt } from './state.ts'
import { barsOf, clock, countsOf, followed, heard, logRows, nearest, parentsOf, rowsOf, stateText, ticksOf, toLines, words, runState, runText } from './view.ts'

const pod = (start, end, phase = 'Succeeded', more = {}) => ({ start, end, phase, ok: end === undefined ? undefined : phase === 'Succeeded', sources: [], errors: 0, ...more })
const step = (id, tries, more = {}) => ({ id, name: id, parent: '', kind: 'step', kids: [], tries, phase: tries.at(-1)?.phase ?? '', start: tries[0]?.start, end: tries.at(-1)?.end, ...more })
const run = (steps, more = {}) => ({ name: 'r', phase: 'Failed', origin: 1000, end: 100, live: false, estimated: false, hasLog: true, links: [], count: {}, steps, ...more })
const bars = (r, id, t) => barsOf(r, r.steps.find((s) => s.id === id), statesAt(r, t).get(id), t).map((b) => `${b.kind} ${b.from}-${b.to}${b.text ? ' ' + b.text : ''}${b.open ? ' open' : ''}`)

test('times', () => {
  assert.deepEqual([0, 59.9, 60, 222, 3600, 3822].map(clock), ['0:00', '0:59', '1:00', '3:42', '1:00:00', '1:03:42'])
  assert.deepEqual([0, 8, 60, 200, 3600, 7500].map(words), ['0 s', '8 s', '1 min', '3 min 20 s', '1 h', '2 h 5 min'])
})

test('a retried step: what was, what is, what comes', () => {
  const r = run([step('a', [pod(10, 30, 'Failed', { first: 14 }), pod(40, 60, 'Succeeded', { first: 45 })])])
  assert.deepEqual(bars(r, 'a', 0), ['next 10-30', 'next 40-60'])
  assert.deepEqual(bars(r, 'a', 12), ['wait 10-12', 'next 12-30', 'next 40-60'])
  assert.deepEqual(bars(r, 'a', 50), ['wait 10-14', 'fail 14-30 1', 'wait 40-45', 'retry 45-50 2', 'next 50-60'])
  assert.deepEqual(bars(r, 'a', 100), ['wait 10-14', 'fail 14-30 1', 'wait 40-45', 'ok 45-60 2'])
})

test('no wait is drawn when it is not known', () => {
  assert.deepEqual(bars(run([step('a', [pod(10, 30)])]), 'a', 100), ['ok 10-30'])
})

test('a run still going has bars with no end', () => {
  const r = run([step('a', [pod(10)], { phase: 'Running' }), step('p', [pod(20, undefined, 'Pending')])], { live: true })
  assert.deepEqual(bars(r, 'a', 100), ['run 10-100 open'])
  assert.deepEqual(bars(r, 'p', 100), ['wait 20-100'])
})

test('approval, skipped, cached, a group', () => {
  const r = run([
    step('h', [pod(10, 30)], { kind: 'suspend' }), step('s', [], { phase: 'Skipped', passed: 30 }), step('c', [], { phase: 'Succeeded', start: 5, end: 5, cached: true }),
    step('g', [], { kind: 'group', phase: 'Failed', start: 30, end: 50, kids: ['k'] }), step('k', [pod(30, 50, 'Failed')], { parent: 'g' }),
  ])
  assert.deepEqual(bars(r, 'h', 20), ['hold 10-20 Suspended', 'next 20-30'])
  assert.deepEqual(bars(r, 's', 100), [])
  assert.deepEqual(bars(r, 'c', 100), ['ok 5-5'])
  assert.deepEqual(bars(r, 'g', 40), ['run 30-40 0 of 1', 'next 40-50'])
  assert.deepEqual(bars(r, 'g', 50), ['fail 30-50 1 of 1'])
  const now = statesAt(r, 50)
  assert.equal(stateText(r.steps[3], now.get('g')), 'Failed, 1 of 1 done, 1 failed')
  assert.equal(stateText(r.steps[2], now.get('c')), 'Succeeded, from the cache')
})

test('rows open and fold at any depth', () => {
  const r = run([step('a', []), step('g', [], { kids: ['h'] }), step('h', [], { parent: 'g', kids: ['k'] }), step('k', [], { parent: 'h' }), step('z', [])])
  const rows = (open) => rowsOf(r, (s) => (open.includes(s.id) ? 'all' : 'shut')).map((x) => x.step.id + x.depth).join(' ')
  assert.equal(rows(['g', 'h']), 'a0 g0 h1 k2 z0')
  assert.equal(rows(['h']), 'a0 g0 z0') // a folded group hides all inside it
  assert.deepEqual(parentsOf(r, 'k'), ['h', 'g'])
})

test('follows what is running now', () => {
  const r = run([step('a', [pod(0, 80)]), step('b', [pod(10, 20)]), step('c', [pod(90, 95)])])
  const at = (t) => followed(r, statesAt(r, t), t).id
  assert.deepEqual([0, 15, 50, 85, 100].map(at), ['a', 'b', 'a', 'b', 'c'])
})

test('round times on the axis', () => {
  assert.deepEqual(ticksOf(820, 800), [0, 120, 240, 360, 480, 600, 720])
  assert.deepEqual(ticksOf(0, 800), [0])
  assert.ok(ticksOf(400_000, 300).length < 6)
})

test('a log by try, its edges pulled in to its pod', () => {
  const r = run([step('a', [pod(0, 10, 'Failed', { message: 'exit 1' }), pod(20, 30)])])
  const [s] = r.steps
  const iso = (t) => new Date(1000 + t * 1000).toISOString()
  const lines = toLines([{ i: 0, time: iso(2), message: 'a\nb' }, { i: 1, message: 'no time' }, { i: 2, time: iso(10.4), level: 'error', message: 'late' }], s.tries[0], r)
  assert.deepEqual(lines.map((l) => [l.at, l.text]), [[2, 'a'], [2, 'no time'], [10, 'late']])
  const rows = logRows(s, [{ lines, total: 5 }, { lines: [], total: 0 }])
  assert.deepEqual(rows.map((x) => `${x.kind} ${x.at}`), ['try 0', 'message 10', 'cut 0', 'line 2', 'line 2', 'line 10', 'try 20'])
  assert.deepEqual(logRows(step('b', [pod(0, 9)]), [{ lines: [], total: 0 }]), [])
})

test('a group open to its failures, the others behind one row', () => {
  const kids = ['k0', 'k1', 'k2', 'k3']
  const r = run([step('l', [], { kind: 'loop', kids, bad: ['k2'] }), ...kids.map((id) => step(id, [pod(0, 9)], { parent: 'l' })), step('z', [pod(9, 10)])])
  const rows = (f) => rowsOf(r, () => f).map((x) => (x.others ? `+${x.others}` : x.step.id) + x.depth).join(' ')
  assert.equal(rows('bad'), 'l0 k21 +31 z0')
  assert.equal(rows('all'), 'l0 k01 k11 k21 k31 z0')
  const by = new Map(r.steps.map((s) => [s.id, s]))
  const shown = new Set(rowsOf(r, () => 'bad').map((x) => x.step.id))
  assert.deepEqual(['k2', 'k1', 'z', 'gone', null].map((id) => nearest(by, (x) => shown.has(x), id)), ['k2', 'l', 'z', null, null])
})

test("a group's steps, counted by how they are doing", () => {
  assert.deepEqual(countsOf(['ok', 'idle', 'run', 'fail', 'ok'].map((state) => ({ state }))), [['fail', 1], ['run', 1], ['ok', 2], ['idle', 1]])
})

test('a run says how it went, and whether its log is here', () => {
  const run = (more) => ({ name: 'shop-x7k2p', phase: 'Failed', end: 642, live: false, estimated: false, hasLog: true, steps: [], links: [], ...more })
  assert.equal(runText(run()), 'Failed after 10 min 42 s, with its log')
  assert.equal(runText(run({ phase: 'Succeeded', hasLog: false })), 'Succeeded after 10 min 42 s, no log')
  assert.equal(runText(run({ phase: 'Running', live: true, end: 400 })), 'Last update at 6:40, still running, with its log')
  assert.equal(runState(run({ phase: 'Error' })), 'error')
})

test('from the log alone, no word says that a step succeeded, failed or was done', () => {
  const r = run([
    step('l', [], { kind: 'loop', start: 10, end: 40, kids: ['l/0', 'l/1'], phase: '' }),
    step('l/0', [pod(10, 20, '', { ok: undefined, errors: 1 })], { parent: 'l' }), step('l/1', [pod(12, 40, '', { ok: undefined })], { parent: 'l' }),
  ], { estimated: true, phase: '' })
  const say = (id, t) => stateText(r.steps.find((s) => s.id === id), statesAt(r, t).get(id))
  assert.deepEqual([0, 15, 30, 100].map((t) => say('l', t)), [
    'No entries yet', 'Logging, 0 of 2 pods past their last entry', 'Logging, 1 of 2 pods past their last entry, 1 with errors', 'Errors in log, 2 of 2 pods past their last entry, 1 with errors',
  ])
  assert.deepEqual([0, 15, 100].map((t) => say('l/0', t)), ['No entries yet', 'Logging, 0:05 so far', 'Errors in log'])
  assert.equal(say('l/1', 100), 'In the log')
  assert.deepEqual(bars(r, 'l/1', 20), ['est 12-20', 'next 20-40'])
  assert.deepEqual([runText(r), runState(r)], ['Log only, so estimated', 'logged'])
})

test('a jump says what happened there, what went wrong first', () => {
  const r = run([step('a', [pod(0, 20)]), step('b', [pod(0, 20, 'Failed')]), step('c', [pod(20, 30)]), step('d', [pod(20, 30)]), step('e', [pod(40, 50)])])
  const at = (t, first) => heard(r, statesAt(r, t), t, first)
  assert.equal(at(0), '0:00. a: Running, 0:00 so far. b: Running, 0:00 so far')
  assert.equal(at(20), '0:20. b: Failed after 0:20. c: Running, 0:00 so far. d: Running, 0:00 so far. and 1 more')
  assert.match(at(20, 'd'), /^0:20\. d: Running/)
  assert.equal(at(35), '0:35')
})
