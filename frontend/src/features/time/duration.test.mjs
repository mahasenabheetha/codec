// Durations read and written, as the Durations tab shows them: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDuration, DurationError, words, compact, clock, goDuration, iso, timeSpan, inUnits, fromParts, split } from './duration.ts'

const ms = (t, u) => parseDuration(t, u).ms

test('every way to write an hour and a half', () => {
  for (const t of ['5400', '5,400', '5400s', '90m', '90 min', '1.5h', '1h30m', '1h30m0s', '1h 30m', '1 hour and 30 minutes', '1:30', '1:30:00', 'PT1H30M', 'pt1.5h'])
    assert.equal(ms(t), 5_400_000, t)
  assert.equal(ms('90', 'min'), 5_400_000)
  assert.equal(ms('5400000', 'ms'), 5_400_000)
})

test('how it was read', () => {
  assert.equal(parseDuration('5400').kind, 'number')
  assert.equal(parseDuration('1:30:00').kind, 'clock')
  assert.equal(parseDuration('PT1H').kind, 'iso')
  assert.equal(parseDuration('2d 4h').kind, 'units')
  assert.equal(parseDuration('  '), null)
})

test('days, weeks and small units', () => {
  assert.equal(ms('2d 4h'), 187_200_000)
  assert.equal(ms('P1W'), 604_800_000)
  assert.equal(ms('P2DT4H'), 187_200_000)
  assert.equal(ms('1.02:30:00'), 95_400_000)
  assert.equal(ms('1500us'), 1.5)
  assert.equal(ms('250ms'), 250)
})

test('what is refused, and why', () => {
  assert.throws(() => parseDuration('P1M'), /no fixed length/)
  assert.throws(() => parseDuration('2 months'), /no fixed length/)
  assert.throws(() => parseDuration('1:75'), /up to 59/)
  assert.throws(() => parseDuration('5 parsecs'), /isn’t a unit/)
  assert.throws(() => parseDuration('soon'), DurationError)
  assert.throws(() => parseDuration('PT'), DurationError)
})

test('written every way', () => {
  const t = 5_400_000
  assert.equal(words(t), '1 hour 30 minutes')
  assert.equal(compact(t), '1h 30m')
  assert.equal(clock(t), '01:30:00')
  assert.equal(goDuration(t), '1h30m0s')
  assert.equal(iso(t), 'PT1H30M')
  assert.equal(timeSpan(t), '01:30:00')
  assert.deepEqual(inUnits(t).map((r) => r.value), ['5400000', '5400', '90', '1.5', '0.0625', '0.008928571429'])
})

test('edges: zero, fractions, more than a day', () => {
  assert.equal(words(0), '0 seconds')
  assert.equal(goDuration(0), '0s')
  assert.equal(iso(0), 'PT0S')
  assert.equal(goDuration(2500), '2.5s')
  assert.equal(goDuration(90_000), '1m30s')
  assert.equal(goDuration(1.5), '1.5ms')
  assert.equal(words(1), '1 millisecond')
  assert.equal(clock(95_400_000), '26:30:00')
  assert.equal(clock(1500), '00:00:01.5')
  assert.equal(timeSpan(95_400_000), '1.02:30:00')
  assert.equal(timeSpan(1500), '00:00:01.5000000')
  assert.equal(iso(187_200_000), 'P2DT4H')
  assert.equal(words(86_401_000), '1 day 1 second')
})

test('the parts fields round-trip', () => {
  assert.deepEqual(split(95_415_500), { d: 1, h: 2, m: 30, s: 15.5 })
  assert.equal(fromParts({ d: 1, h: 2, m: 30, s: 0 }), '1d 2h 30m')
  assert.equal(ms(fromParts({ d: 0, h: 0, m: 0, s: 0 })), 0)
})
