// What a field holds, as the Fields view labels it: told from what the
// engine already reports (a numeric summary, long text) and, failing
// that, from its most common values and its name. A label only: it
// changes nothing about how the field is filtered.
export type FieldKind = 'number' | 'bool' | 'time' | 'id' | 'text' | 'string'

interface Field {
  key: string
  long?: boolean
  num?: unknown
  top?: { value: string }[]
}

const time = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/
const hexId = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{16,})$/i

export function fieldKind(f: Field): FieldKind {
  if (f.long) return 'text'
  if (f.num) return 'number'
  const values = (f.top ?? []).map((v) => v.value).filter((v) => v !== '')
  const all = (re: RegExp) => values.length > 0 && values.every((v) => re.test(v))
  if (all(/^(?:true|false)$/i)) return 'bool'
  if (all(time)) return 'time'
  const last = f.key.split(/[._-]/).pop() ?? ''
  if (/^(?:id|uuid|trace|span)$/i.test(last) || /[a-z]Id$/.test(last) || all(hexId)) return 'id'
  return 'string'
}
