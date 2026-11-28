// The week a cron schedule fires in, as the Cron tab draws it: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cronWeek } from './cronWeek.ts'

const range = (lo, hi, step = 1) => Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
const field = (values, star = false) => ({ values, star })
const any = (lo, hi) => field(range(lo, hi), true)

test('*/15 2-6 * * 1-5: weekdays, five hours, four runs an hour', () => {
  const fields = [field(range(0, 45, 15), true), field(range(2, 6)), any(1, 31), any(1, 12), field(range(1, 5))]
  const w = cronWeek(fields, '2026-12-02T02:00:00+05:30')
  assert.deepEqual(w.days.map((d) => d.label), ['Mon 30', 'Tue 1', 'Wed 2', 'Thu 3', 'Fri 4', 'Sat 5', 'Sun 6'])
  assert.deepEqual(w.days.map((d) => d.hours.filter(Boolean).length), [5, 5, 5, 5, 5, 0, 0])
  assert.equal(w.runs, 100)
})

test('both day fields restricted: a day matching either runs', () => {
  const fields = [field([0]), field([9]), field([1]), any(1, 12), field([5])]
  const w = cronWeek(fields, '2026-12-01T09:00:00Z')
  assert.deepEqual(w.days.filter((d) => d.hours[9]).map((d) => d.label), ['Tue 1', 'Fri 4'])
})

test('a month the schedule skips has no runs', () => {
  const fields = [field([0]), field([0]), any(1, 31), field([1]), any(0, 6)]
  assert.equal(cronWeek(fields, '2026-12-16T00:00:00Z').runs, 0)
  const turn = cronWeek(fields, '2026-12-30T00:00:00Z')
  assert.deepEqual(turn.days.filter((d) => d.hours[0]).map((d) => d.label), ['Fri 1', 'Sat 2', 'Sun 3'])
})
