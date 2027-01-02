// What is open at first, what opening shows, and how a step is reached.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { foldOf, foldsTo, toggled } from './folds.ts'

const ids = (n) => Array.from({ length: n }, (_, i) => 'k' + i)
const group = (id, n, bad = [], more = {}) => ({ id, parent: '', kind: 'group', kids: ids(n), bad, ...more })
const loop = (id, n, bad) => group(id, n, bad, { kind: 'loop' })

test('a small run: groups open, loops and long groups folded', () => {
  const at = (s) => foldOf(s, false, {})
  assert.deepEqual([group('g', 3), group('g', 3, ['k1']), loop('l', 3, ['k1']), group('g', 40), group('g', 40, ['k1'])].map(at), ['all', 'all', 'shut', 'shut', 'bad'])
})

test('a big run: only what failed is open', () => {
  const at = (s) => foldOf(s, true, {})
  assert.deepEqual([group('g', 3), group('g', 3, ['k1']), loop('l', 40), loop('l', 40, ['k1']), loop('l', 3, ['k1'])].map(at), ['shut', 'all', 'shut', 'bad', 'all'])
  assert.equal(foldOf(loop('l', 40, ['k1']), true, { l: 'shut' }), 'shut')
})

test('opening shows the failures first when there are many steps', () => {
  assert.deepEqual([loop('l', 40, ['k1']), loop('l', 40), loop('l', 5, ['k1'])].map((s) => toggled(s, 'shut')), ['bad', 'all', 'all'])
  assert.deepEqual(['all', 'bad'].map((f) => toggled(loop('l', 40, ['k1']), f)), ['shut', 'shut'])
})

test('a step is brought into view by opening no more than it takes', () => {
  const steps = [{ ...group('g', 1), kids: ['l'] }, { ...loop('l', 40, ['k1']), parent: 'g' }, ...ids(40).map((id) => ({ id, parent: 'l', kind: 'step', kids: [] }))]
  const run = { steps }
  assert.deepEqual(foldsTo(run, 'k1', { g: 'shut' }), { g: 'all', l: 'bad' })
  assert.deepEqual(foldsTo(run, 'k2', { l: 'bad' }), { g: 'all', l: 'all' })
  assert.deepEqual(foldsTo(run, 'k1', { l: 'all' }), { g: 'all', l: 'all' }) // as it was
})
