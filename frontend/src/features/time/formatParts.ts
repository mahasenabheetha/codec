// A date format string cut into its parts (year, month, …) and the
// literal text between them, so each part can have one colour in every
// language: Go's 01 is Java's MM is Python's %m.

export type Part = 'year' | 'month' | 'day' | 'weekday' | 'hour' | 'minute' | 'second' | 'fraction' | 'zone' | 'ampm'
export interface Token {
  text: string
  part?: Part
}
export type Lang = 'go' | 'java' | 'python' | 'dotnet' | 'js'

// Go's reference time, longest first so 2006 wins over 2 and 15 over 1.
const goTokens: [string, Part][] = [
  ['Monday', 'weekday'], ['Mon', 'weekday'], ['January', 'month'], ['Jan', 'month'], ['2006', 'year'],
  ['Z07:00', 'zone'], ['-07:00', 'zone'], ['Z0700', 'zone'], ['-0700', 'zone'], ['MST', 'zone'], ['-07', 'zone'],
  ['.000000000', 'fraction'], ['.000000', 'fraction'], ['.000', 'fraction'], ['.999999999', 'fraction'], ['.999999', 'fraction'], ['.999', 'fraction'],
  ['15', 'hour'], ['PM', 'ampm'], ['pm', 'ampm'], ['01', 'month'], ['02', 'day'], ['_2', 'day'], ['03', 'hour'], ['04', 'minute'], ['05', 'second'], ['06', 'year'],
  ['1', 'month'], ['2', 'day'], ['3', 'hour'], ['4', 'minute'], ['5', 'second'],
]

const javaParts: Record<string, Part> = { y: 'year', u: 'year', M: 'month', L: 'month', d: 'day', E: 'weekday', H: 'hour', h: 'hour', k: 'hour', K: 'hour', m: 'minute', s: 'second', S: 'fraction', n: 'fraction', X: 'zone', x: 'zone', Z: 'zone', z: 'zone', O: 'zone', V: 'zone', a: 'ampm' }
const dotnetParts: Record<string, Part> = { y: 'year', M: 'month', d: 'day', H: 'hour', h: 'hour', m: 'minute', s: 'second', f: 'fraction', F: 'fraction', z: 'zone', K: 'zone', t: 'ampm' }
const pythonParts: Record<string, Part> = { Y: 'year', y: 'year', G: 'year', m: 'month', b: 'month', B: 'month', d: 'day', j: 'day', a: 'weekday', A: 'weekday', u: 'weekday', w: 'weekday', H: 'hour', I: 'hour', M: 'minute', S: 'second', f: 'fraction', z: 'zone', Z: 'zone', p: 'ampm' }

/** Code (a call, an API name) rather than a format string: shown as it is. */
export function isCode(lang: Lang, s: string): boolean {
  return lang === 'js' || /[()]|\/\/|[A-Za-z]{3,}\.[A-Za-z]{3,}/.test(s) || /^[A-Za-z]$/.test(s)
}

function push(out: Token[], text: string, part?: Part) {
  const last = out.at(-1)
  if (!part && last && !last.part) last.text += text
  else out.push(part ? { text, part } : { text })
}

export function formatParts(lang: Lang, s: string): Token[] {
  if (isCode(lang, s)) return [{ text: s }]
  const out: Token[] = []
  let i = 0
  while (i < s.length) {
    if (lang === 'go') {
      const hit = goTokens.find(([t]) => s.startsWith(t, i))
      if (hit) push(out, hit[0], hit[1])
      else push(out, s[i])
      i += hit ? hit[0].length : 1
      continue
    }
    if (lang === 'python') {
      const m = /^%%|^%[-#:]?[A-Za-z]/.exec(s.slice(i))
      const part = m ? pythonParts[m[0].at(-1)!] : undefined
      if (m) push(out, m[0], part)
      else push(out, s[i])
      i += m ? m[0].length : 1
      continue
    }
    // Java and .NET: runs of one letter; text in quotes is literal.
    if (s[i] === "'") {
      const end = s.indexOf("'", i + 1)
      const stop = end < 0 ? s.length : end + 1
      push(out, s.slice(i, stop))
      i = stop
      continue
    }
    const c = s[i]
    let j = i
    while (s[j] === c) j++
    const run = s.slice(i, j)
    let part = (lang === 'java' ? javaParts : dotnetParts)[c]
    if (lang === 'dotnet' && c === 'd' && run.length >= 3) part = 'weekday'
    push(out, run, /[A-Za-z]/.test(c) ? part : undefined)
    i = j
  }
  return out
}
