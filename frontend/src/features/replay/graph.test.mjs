// The run as a graph.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatOf, criticalOf, graphOf, linkKey, nodeText } from './graph.ts'

const step = (id, start, end, more = {}) => ({ id, name: id, parent: '', kind: 'step', kids: [], tries: [{ start, end, ok: true, phase: 'Succeeded', sources: [], errors: 0 }], phase: 'Succeeded', start, end, ...more })
const run = {
  name: 'r', end: 100, links: [['a', 'g'], ['g', 'l'], ['a', 'l'], ['g1', 'g2']],
  steps: [
    step('a', 0, 10, { critical: true }),
    step('g', 10, 50, { kind: 'group', kids: ['g1', 'g2'], tries: [], critical: true }), step('g1', 10, 30, { parent: 'g' }), step('g2', 30, 50, { parent: 'g', critical: true }),
    step('l', 50, 90, { kind: 'loop', kids: ['l0', 'l1'], tries: [], critical: true }), step('l0', 50, 60, { parent: 'l' }), step('l1', 50, 90, { parent: 'l', critical: true }),
    step('end', 90, 100, { hook: 'exit', critical: true }),
  ],
}
const pairs = (g) => g.edges.map((e) => `${e.from}>${e.to}${e.hidden ? ' hidden' : ''}`)

test('an open group is a box, a folded one a node, an open loop a box of items', () => {
  const open = graphOf(run, () => 'all')
  assert.deepEqual(open.boxes.map((b) => [b.id, b.items?.as, b.items?.ids]), [['g', undefined, undefined], ['l', 'cells', ['l0', 'l1']]])
  assert.deepEqual(open.nodes.map((n) => [n.id, n.box]), [['a', undefined], ['g1', 'g'], ['g2', 'g'], ['end', undefined]])
  assert.deepEqual([...open.itemIn], [['l0', 'l'], ['l1', 'l']])
  assert.deepEqual(pairs(open), ['a>g', 'g>l', 'a>l', 'g1>g2', 'l>end hidden'])
  const shut = graphOf(run, () => 'shut')
  assert.deepEqual(shut.nodes.map((n) => [n.label, !!n.folded]), [['a', false], ['g (2)', true], ['l ×2', true], ['end', false]])
  assert.deepEqual(pairs(shut), ['a>g', 'g>l', 'a>l', 'l>end hidden'])
})

test('failures are rows, very many of them cells', () => {
  const ids = (n) => Array.from({ length: n }, (_, i) => 'x' + i)
  const of = (bad) => graphOf({ ...run, links: [], steps: [step('m', 0, 9, { kind: 'loop', kids: ids(60), bad: ids(bad) })] }, () => 'bad').boxes[0].items
  assert.deepEqual([of(3).as, of(3).ids.length, of(3).others, of(3).cols], ['rows', 3, 57, 1])
  assert.deepEqual([of(30).as, of(30).ids.length, of(30).others], ['cells', 60, 0])
})

test('a group in a group is a node that opens on its own', () => {
  const deep = { ...run, links: [['a', 'o'], ['i1', 'i2']], steps: [
    step('a', 0, 1), step('o', 1, 9, { kind: 'group', kids: ['i'], tries: [] }), step('i', 1, 9, { kind: 'group', parent: 'o', kids: ['i1', 'i2'], tries: [] }), step('i1', 1, 2, { parent: 'i' }), step('i2', 2, 9, { parent: 'i' }),
  ] }
  const all = graphOf(deep, () => 'all')
  assert.deepEqual(all.nodes.map((n) => [n.id, !!n.inner]), [['a', false], ['i', true]])
  const own = graphOf(deep, () => 'all', 'i')
  assert.deepEqual([own.nodes.map((n) => n.id), own.boxes, pairs(own)], [['i1', 'i2'], [], ['i1>i2']])
})

test('a hook with no link stands after the step that had last started', () => {
  const r = { ...run, links: [['a', 'b']], steps: [step('a', 0, 10), step('b', 10, 50), step('h', 20, 30, { hook: 'hook' })] }
  assert.deepEqual(pairs(graphOf(r, () => 'all')), ['a>b', 'b>h hidden'])
})

test('the critical path goes along the link each step waited for', () => {
  const c = criticalOf(run)
  assert.deepEqual([...c.links], [linkKey('a', 'g'), linkKey('g', 'l')]) // not a>l: g ended later
  assert.deepEqual(c.list.map((s) => s.id), ['a', 'g', 'l', 'end'])
  const one = { ...run, links: [], steps: run.steps.filter((s) => s.id === 'l' || s.parent === 'l') }
  assert.deepEqual(criticalOf(one).list.map((s) => s.id), ['l1'])
  assert.deepEqual(criticalOf({ ...run, steps: [step('a', 0, 1)], links: [] }).list, [])
})

test("a node's line", () => {
  const s = run.steps[0]
  const tried = step('t', 0, 9, { tries: [1, 2] })
  assert.deepEqual(nodeText(s, { state: 'run', took: 24 }), { text: 'Running 0:24' })
  assert.deepEqual(nodeText(s, { state: 'omit' }), { text: 'Omitted' })
  assert.deepEqual(nodeText({ ...s, cached: true }, { state: 'ok', took: 0 }), { text: 'From the cache' })
  assert.deepEqual(nodeText(tried, { state: 'retry', try: 1, took: 24 }), { text: 'Retry 2 of 2, 0:24' })
  assert.deepEqual(nodeText(tried, { state: 'ok', try: 1, took: 24 }), { text: 'Passed on try 2' })
  assert.deepEqual(nodeText(run.steps[4], { state: 'run', done: 31, total: 40, failed: 2 }), { text: '31 of 40', bad: '2 failed' })
})

test('what a node does that is worth a motion', () => {
  assert.deepEqual([{ state: 'idle' }, { state: 'run', try: 0 }, { state: 'omit' }, { state: 'ok', try: 1 }, { state: 'fail', try: 0 }, { state: 'error' }].map(beatOf), [undefined, undefined, undefined, 'ok', 'bad', 'bad'])
  // The wait for the next pod and its run are one new try.
  assert.deepEqual([{ state: 'retry', try: 0, between: true }, { state: 'retry', try: 1 }, { state: 'retry', try: 1, between: true }].map(beatOf), ['turn 1', 'turn 1', 'turn 2'])
})
