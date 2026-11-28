// Colours that go together, as the Colour tool shows them: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { harmony, toOKLCH } from './colour.ts'

test('harmony turns the hue and keeps lightness', () => {
  const c = { r: 79, g: 70, b: 229, a: 1 }
  const [L, , H] = toOKLCH(c)
  const h = harmony(c)
  assert.deepEqual(h.map((x) => x.name), ['complement', 'analogous', 'analogous', 'triad', 'triad'])
  const [L2, , H2] = toOKLCH(h[0].colour)
  assert.ok(Math.abs(L2 - L) < 0.05, `lightness ${L2} near ${L}`)
  const turned = (H2 - H + 360) % 360
  assert.ok(Math.abs(turned - 180) < 5, `complement turned ${turned}°`)
})

test('a grey has no hue to turn', () => {
  const grey = { r: 128, g: 128, b: 128, a: 1 }
  for (const x of harmony(grey)) assert.ok(Math.abs(x.colour.r - x.colour.b) < 2)
})
