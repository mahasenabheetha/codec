// Durations for the Time tool's Durations tab (3.13.0): read one written
// any common way, and write it every other way. Kept in the browser, as
// milliseconds (a float, so nanoseconds survive as fractions).

export type DurationUnit = 'ms' | 's' | 'min' | 'h' | 'd'

/** How the text was read, for the badge and the status line. */
export type DurationKind = 'number' | 'clock' | 'iso' | 'units'

export interface Duration {
  ms: number
  kind: DurationKind
}

const MS: Record<string, number> = {
  ns: 1e-6,
  us: 1e-3,
  ms: 1,
  s: 1000,
  min: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
}

// Names and short forms, case-insensitive, for "1h30m", "2 days 4 hrs".
const unitNames: Record<string, keyof typeof MS> = {
  ns: 'ns', nanosecond: 'ns', nanoseconds: 'ns',
  us: 'us', 'µs': 'us', 'μs': 'us', microsecond: 'us', microseconds: 'us',
  ms: 'ms', msec: 'ms', msecs: 'ms', millisecond: 'ms', milliseconds: 'ms',
  s: 's', sec: 's', secs: 's', second: 's', seconds: 's',
  m: 'min', min: 'min', mins: 'min', minute: 'min', minutes: 'min',
  h: 'h', hr: 'h', hrs: 'h', hour: 'h', hours: 'h',
  d: 'd', day: 'd', days: 'd',
  w: 'w', wk: 'w', wks: 'w', week: 'w', weeks: 'w',
}

/** Errors worth a sentence of their own; anything else is "not a duration". */
export class DurationError extends Error {}

const NUM = '(\\d+(?:\\.\\d+)?|\\.\\d+)'

/**
 * parseDuration reads text as a duration: a bare number in `unit`;
 * a clock (`1:30` is 1 h 30 min, `1:30:00`, .NET's `1.02:30:00`);
 * ISO 8601 (`PT1H30M`, `P2DT4H`, `P1W`); or numbers with units
 * (`5400s`, `90m`, `1.5h`, `1h30m0s`, `2 days 4 hours`). Null for
 * empty text; throws for anything else.
 */
export function parseDuration(text: string, unit: DurationUnit = 's'): Duration | null {
  const s = text.trim()
  if (!s) return null

  // A number alone, with thousands separators allowed: "5400", "5,400", "5_400".
  const bare = s.replace(/_/g, '')
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(bare) || new RegExp(`^${NUM}$`).test(bare)) {
    return { ms: Number(bare.replace(/,/g, '')) * MS[unit], kind: 'number' }
  }

  // A clock: [d.]h:mm[:ss[.fff]].
  const clock = /^(?:(\d+)\.)?(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(s)
  if (clock) {
    const [, d, h, m, sec] = clock
    if (Number(m) >= 60 || (sec && Number(sec) >= 60)) throw new DurationError('Minutes and seconds in a clock time go up to 59.')
    return { ms: Number(d ?? 0) * MS.d + Number(h) * MS.h + Number(m) * MS.min + Number(sec ?? 0) * MS.s, kind: 'clock' }
  }

  // ISO 8601. Years and months have no fixed length, so they aren't read.
  if (/^P/i.test(s)) {
    const iso = new RegExp(`^P(?:${NUM}W)?(?:${NUM}D)?(?:T(?:${NUM}H)?(?:${NUM}M)?(?:${NUM}S)?)?$`, 'i').exec(s)
    if (iso && !/T$/i.test(s) && s.length > 1) {
      const [, w, d, h, m, sec] = iso
      return { ms: Number(w ?? 0) * MS.w + Number(d ?? 0) * MS.d + Number(h ?? 0) * MS.h + Number(m ?? 0) * MS.min + Number(sec ?? 0) * MS.s, kind: 'iso' }
    }
    if (/^P[^T]*[YM]/i.test(s)) throw new DurationError('Years and months have no fixed length, so they can’t be converted. Write days or weeks instead.')
    throw new DurationError('Not an ISO 8601 duration. It looks like PT1H30M or P2DT4H.')
  }

  // Numbers with units, separated by spaces, commas or "and", or not at all.
  const words = s.toLowerCase().replace(/,|\band\b/g, ' ')
  const part = new RegExp(`${NUM}\\s*([a-zµμ]+)`, 'gy')
  let ms = 0
  let at = 0
  let parts = 0
  while (at < words.length) {
    if (words[at] === ' ') {
      at++
      continue
    }
    part.lastIndex = at
    const p = part.exec(words)
    if (!p) throw new DurationError(notADuration)
    const name = unitNames[p[2]]
    if (!name) {
      if (/^(y|yr|yrs|year|years|mo|mos|month|months)$/.test(p[2])) throw new DurationError('Years and months have no fixed length, so they can’t be converted. Write days or weeks instead.')
      throw new DurationError(`“${p[2]}” isn’t a unit codec knows. Use ms, s, m, h, d or w, or their names.`)
    }
    ms += Number(p[1]) * MS[name]
    at = part.lastIndex
    parts++
  }
  if (!parts) throw new DurationError(notADuration)
  return { ms, kind: 'units' }
}

const notADuration = 'Not a duration. Try 5400, 90m, 1h30m, 1:30:00 or PT1H30M.'

/** A number for display and copying: whole numbers as they are, others to 10 significant digits. */
export function num(n: number): string {
  if (Number.isInteger(n)) return String(n)
  return String(Number(n.toPrecision(10)))
}

/** The duration in each unit, smallest first. */
export function inUnits(ms: number): { unit: string; label: string; value: string }[] {
  return [
    { unit: 'ms', label: 'Milliseconds', value: num(ms) },
    { unit: 's', label: 'Seconds', value: num(ms / MS.s) },
    { unit: 'min', label: 'Minutes', value: num(ms / MS.min) },
    { unit: 'h', label: 'Hours', value: num(ms / MS.h) },
    { unit: 'd', label: 'Days', value: num(ms / MS.d) },
    { unit: 'w', label: 'Weeks', value: num(ms / MS.w) },
  ]
}

/** Whole days, hours, minutes, and seconds with any fraction left. */
export function split(ms: number): { d: number; h: number; m: number; s: number } {
  const d = Math.floor(ms / MS.d)
  let rest = ms - d * MS.d
  const h = Math.floor(rest / MS.h)
  rest -= h * MS.h
  const m = Math.floor(rest / MS.min)
  rest -= m * MS.min
  return { d, h, m, s: Number((rest / MS.s).toFixed(9)) }
}

const plural = (n: number, w: string) => `${num(n)} ${w}${n === 1 ? '' : 's'}`

/** "1 day 2 hours 30 minutes"; under a second, in milliseconds. */
export function words(ms: number): string {
  if (ms > 0 && ms < 1000) return plural(ms, 'millisecond')
  const { d, h, m, s } = split(ms)
  const out = [d && plural(d, 'day'), h && plural(h, 'hour'), m && plural(m, 'minute'), s && plural(s, 'second')].filter(Boolean)
  return out.length ? out.join(' ') : '0 seconds'
}

/** "1d 2h 30m 15s". */
export function compact(ms: number): string {
  if (ms > 0 && ms < 1000) return `${num(ms)}ms`
  const { d, h, m, s } = split(ms)
  const out = [d && `${d}d`, h && `${h}h`, m && `${m}m`, s && `${num(s)}s`].filter(Boolean)
  return out.length ? out.join(' ') : '0s'
}

const pad = (n: number) => String(n).padStart(2, '0')
// Seconds with their fraction, padded to two digits before the point.
const secs = (s: number, digits = 3) => {
  const whole = Math.floor(s)
  const frac = s - whole
  return frac ? `${pad(whole)}.${frac.toFixed(digits).slice(2).replace(/0+$/, '')}` : pad(whole)
}

/** A clock in hours, minutes and seconds: "01:30:00", "26:30:00". */
export function clock(ms: number): string {
  const total = Math.floor(ms / MS.h)
  const { m, s } = split(ms)
  return `${pad(total)}:${pad(m)}:${secs(s)}`
}

/** Go's time.Duration and Kubernetes' durations: "1h30m0s", "2.5s", "1.5ms". */
export function goDuration(ms: number): string {
  if (ms === 0) return '0s'
  if (ms < 1e-3) return `${num(ms * 1e6)}ns`
  if (ms < 1) return `${num(ms * 1e3)}µs`
  if (ms < 1000) return `${num(ms)}ms`
  const h = Math.floor(ms / MS.h)
  const m = Math.floor((ms - h * MS.h) / MS.min)
  const s = Number(((ms - h * MS.h - m * MS.min) / MS.s).toFixed(9))
  return `${h ? `${h}h` : ''}${h || m ? `${m}m` : ''}${num(s)}s`
}

/** ISO 8601: "PT1H30M", "P2DT4H", "PT0S". */
export function iso(ms: number): string {
  const { d, h, m, s } = split(ms)
  const time = `${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s ? `${num(s)}S` : ''}`
  if (!d && !time) return 'PT0S'
  return `P${d ? `${d}D` : ''}${time ? `T${time}` : ''}`
}

/** .NET's TimeSpan ("c" format): "01:30:00", "1.02:30:00", "00:00:01.5000000". */
export function timeSpan(ms: number): string {
  const { d, h, m, s } = split(ms)
  const whole = Math.floor(s)
  const ticks = Math.round((s - whole) * 1e7)
  return `${d ? `${d}.` : ''}${pad(h)}:${pad(m)}:${pad(whole)}${ticks ? `.${String(ticks).padStart(7, '0')}` : ''}`
}

/** The text the parts fields write back into the input: "1d 2h 30m". */
export function fromParts(p: { d: number; h: number; m: number; s: number }): string {
  return compact(p.d * MS.d + p.h * MS.h + p.m * MS.min + p.s * MS.s)
}

/** When a duration started at `now` ends, in words: "15:42 today", "Fri 5 Dec, 03:12". */
export function endsAt(ms: number, now: number): string {
  const end = new Date(now + ms)
  if (Number.isNaN(end.getTime())) return ''
  const time = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const day = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()
  const days = Math.round((day(end) - day(new Date(now))) / MS.d)
  if (days === 0) return `${time} today`
  if (days === 1) return `${time} tomorrow`
  const sameYear = end.getFullYear() === new Date(now).getFullYear()
  const date = end.toLocaleDateString([], { weekday: days < 7 ? 'short' : undefined, day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' })
  return `${date}, ${time}`
}
