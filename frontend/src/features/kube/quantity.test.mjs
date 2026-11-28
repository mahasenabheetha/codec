// Kubernetes quantities for the requests-and-limits bars: run with
// `npm test` (Node's own test runner; no dependencies).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quantity, shares } from './quantity.ts'

test('CPU in cores', () => {
  assert.equal(quantity('250m'), 0.25)
  assert.equal(quantity('2'), 2)
  assert.equal(quantity('1.5'), 1.5)
  assert.equal(quantity('.5'), 0.5)
})

test('memory in bytes', () => {
  assert.equal(quantity('256Mi'), 256 * 2 ** 20)
  assert.equal(quantity('1.1Gi'), 1.1 * 2 ** 30)
  assert.equal(quantity('1G'), 1e9)
  assert.equal(quantity('128k'), 128e3)
  assert.equal(quantity('512e6'), 512e6)
  assert.equal(quantity('1E'), 1e18) // exa, not an exponent
})

test('not a quantity', () => {
  for (const s of [undefined, '', '—', 'abc', '1Xi', '1 2', 'Mi']) assert.equal(quantity(s), undefined, String(s))
})

test('shares of the largest', () => {
  assert.deepEqual(shares(['250m', '100m', '—']), [1, 0.4, 0])
  assert.deepEqual(shares(['—', undefined]), [0, 0])
  assert.deepEqual(shares(['1Gi', '512Mi']), [1, 0.5])
})
