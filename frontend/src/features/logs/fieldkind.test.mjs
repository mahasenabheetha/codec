// The Fields view's type labels: run with `npm test` (Node's own test
// runner; no dependencies).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fieldKind } from './fieldkind.ts'

const top = (...values) => values.map((value) => ({ value, count: 1 }))

test('what the engine reports comes first', () => {
  assert.equal(fieldKind({ key: 'stack', long: true, top: top('true') }), 'text')
  assert.equal(fieldKind({ key: 'duration_ms', num: { min: 1 } }), 'number')
  assert.equal(fieldKind({ key: 'order.id', num: { min: 1 } }), 'number')
})

test('then the values', () => {
  assert.equal(fieldKind({ key: 'cached', top: top('true', 'False') }), 'bool')
  assert.equal(fieldKind({ key: 'started', top: top('2026-11-28T10:00:01Z', '2026-11-28 10:00:02') }), 'time')
  assert.equal(fieldKind({ key: 'ref', top: top('3f2a9c1e-77b0-4c1d-9d2e-0a1b2c3d4e5f') }), 'id')
  assert.equal(fieldKind({ key: 'service', top: top('api', 'true') }), 'string')
  assert.equal(fieldKind({ key: 'service', top: top('', '') }), 'string')
})

test('then the name', () => {
  assert.equal(fieldKind({ key: 'trace.id', top: top('abc') }), 'id')
  assert.equal(fieldKind({ key: 'request_id', top: top('r-1') }), 'id')
  assert.equal(fieldKind({ key: 'userId', top: top('42a') }), 'id')
  assert.equal(fieldKind({ key: 'span', top: top('x') }), 'id')
  assert.equal(fieldKind({ key: 'paid', top: top('x') }), 'string')
})
