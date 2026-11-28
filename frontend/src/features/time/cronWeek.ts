// The week a cron schedule next fires in, Monday to Sunday, as hours it
// runs in on each day. Worked out from the parsed fields with the same
// day rule as the engine (Schedule.Matches): when both day fields are
// restricted a day matching either runs, otherwise both must match.

export interface WeekField {
  values: number[]
  star: boolean
}
export interface WeekDay {
  label: string
  hours: boolean[]
}

const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** fields: minute, hour, day of month, month, day of week. firstRun: an RFC 3339 time in the schedule's zone. */
export function cronWeek(fields: WeekField[], firstRun: string): { days: WeekDay[]; runs: number } {
  const [, hour, dom, month, dow] = fields
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(firstRun)
  if (!m || fields.length < 5) return { days: [], runs: 0 }
  const first = Date.UTC(+m[1], +m[2] - 1, +m[3])
  const monday = first - ((new Date(first).getUTCDay() + 6) % 7) * 86_400_000
  const both = !dom.star && !dow.star
  let runs = 0
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday + i * 86_400_000)
    const inMonth = month.values.includes(d.getUTCMonth() + 1)
    const byDom = dom.values.includes(d.getUTCDate())
    const byDow = dow.values.includes(d.getUTCDay())
    const on = inMonth && (both ? byDom || byDow : byDom && byDow)
    const hours = Array.from({ length: 24 }, (_, h) => on && hour.values.includes(h))
    runs += hours.filter(Boolean).length * fields[0].values.length
    return { label: `${names[d.getUTCDay()]} ${d.getUTCDate()}`, hours }
  })
  return { days, runs }
}
