// Syntax colours, one list for every place that highlights code: the
// editor (CodeView's HighlightStyle) and static blocks such as Markdown
// code (highlightTo, whose syn-* classes the page that shows them styles).
import { HighlightStyle, type Language } from '@codemirror/language'
import { json } from '@codemirror/lang-json'
import { yaml, yamlLanguage } from '@codemirror/lang-yaml'
import { highlightCode, highlightTree, tagHighlighter, tags as t, type Tag } from '@lezer/highlight'
import { codeLang, loadedLanguage, loadLanguage, type CodeLang } from './languages'
import { expressions, findScripts } from './scripts'

interface Rule {
  tag: Tag | Tag[]
  /** A colour token in tokens.css, also the class static blocks get. */
  token: string
  italic?: boolean
}

// The first rules colour code (3.9.0 T7): names that are called or
// defined, built-ins, classes; they are more specific than the YAML and
// JSON rules after them, which they would otherwise take.
const rules: Rule[] = [
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.variableName), t.definition(t.function(t.variableName))], token: 'syn-func' },
  { tag: [t.standard(t.variableName), t.special(t.variableName), t.self], token: 'syn-anchor' },
  { tag: [t.className, t.namespace, t.definition(t.typeName)], token: 'syn-tag' },
  { tag: [t.modifier, t.operatorKeyword], token: 'syn-bool' },
  { tag: [t.attributeName], token: 'syn-key' },
  { tag: [t.regexp, t.inserted], token: 'syn-string' },
  { tag: [t.escape, t.character], token: 'syn-number' },
  { tag: [t.operator], token: 'syn-punct' },
  { tag: [t.deleted], token: 'err' },
  { tag: [t.propertyName, t.definition(t.propertyName)], token: 'syn-key' },
  { tag: [t.string, t.special(t.string)], token: 'syn-string' },
  { tag: t.number, token: 'syn-number' },
  { tag: [t.bool, t.null, t.atom, t.keyword], token: 'syn-bool' },
  { tag: [t.comment, t.lineComment, t.blockComment], token: 'syn-comment', italic: true },
  { tag: t.labelName, token: 'syn-anchor' },
  { tag: [t.typeName, t.tagName], token: 'syn-tag' },
  { tag: [t.punctuation, t.separator, t.brace, t.squareBracket, t.bracket], token: 'syn-punct' },
  { tag: [t.meta, t.processingInstruction], token: 'accent' },
  { tag: t.invalid, token: 'err' },
]

/** The editor's highlight style. Colours come from the tokens. */
export const highlightStyle = HighlightStyle.define(
  rules.map((r) => ({ tag: r.tag, color: `var(--${r.token})`, ...(r.italic ? { fontStyle: 'italic' } : {}) })),
)

/** Classes for static highlighting: syn-key, syn-string, …, syn-accent, syn-err. */
const classes = tagHighlighter(rules.map((r) => ({ tag: r.tag, class: r.token.startsWith('syn-') ? r.token : `syn-${r.token}` })))

let langs: Record<string, Language> | undefined
function languageOf(name: string): Language | undefined {
  langs ??= (() => {
    const y = yaml().language
    const j = json().language
    return { yaml: y, yml: y, json: j, jsonc: j, json5: j }
  })()
  const code = codeLang(name)
  return langs[name.toLowerCase()] ?? (code && loadedLanguage(code))
}

/** highlightToAsync is highlightTo for any language codec has, loading
 *  it first when needed; false for a language it doesn't have. */
export async function highlightToAsync(el: Element, code: string, language: string): Promise<boolean> {
  const c = codeLang(language)
  if (c) await loadLanguage(c)
  return highlightTo(el, code, language)
}

/** A piece of a highlighted line: its text and its syn-* class, if any. */
export interface Piece {
  text: string
  cls?: string
}

/**
 * highlightLines cuts code into lines of highlighted pieces, for views
 * that draw lines themselves (the Log viewer's source peek); null when
 * the language isn't loaded or codec doesn't have it.
 */
export function highlightLines(code: string, language: string): Piece[][] | null {
  const lang = languageOf(language)
  if (!lang) return null
  const lines: Piece[][] = [[]]
  highlightCode(
    code,
    lang.parser.parse(code),
    classes,
    (text, cls) => lines[lines.length - 1].push(cls ? { text, cls } : { text }),
    () => lines.push([]),
  )
  return lines
}

/**
 * highlightTo fills el with code highlighted as language (yaml, json,
 * and the code languages of languages.ts once loaded), built from text
 * nodes and spans only. Returns false, leaving el alone, for any other
 * language.
 */
export function highlightTo(el: Element, code: string, language: string): boolean {
  const lang = languageOf(language)
  if (!lang) return false
  const doc = el.ownerDocument
  const out = doc.createDocumentFragment()
  highlightCode(
    code,
    lang.parser.parse(code),
    classes,
    (text, cls) => {
      if (!cls) return out.append(text)
      const span = doc.createElement('span')
      span.className = cls
      span.textContent = text
      out.append(span)
    },
    () => out.append('\n'),
  )
  el.replaceChildren(out)
  return true
}

// --- YAML with its scripts (3.13.0) ---

/** The code languages the scripts in YAML text are in (scripts.ts). */
export function scriptLangs(text: string, command?: string[]): CodeLang[] {
  const out = new Set<CodeLang>()
  for (const s of findScripts(text, undefined, command)) {
    const c = codeLang(s.lang)
    if (c) out.add(c)
  }
  return [...out]
}

/** Loads the languages of the scripts in YAML text; true when one was
 *  not loaded before (so what was drawn is worth drawing again). */
export async function loadScriptLangs(text: string, command?: string[]): Promise<boolean> {
  const missing = scriptLangs(text, command).filter((l) => !loadedLanguage(l))
  await Promise.all(missing.map(loadLanguage))
  return missing.length > 0
}

/**
 * yamlClasses gives each character of YAML text its syn-* class: YAML's,
 * then each script's in its own language (when loaded), then template
 * expressions (${{ }}, {{ }}, $[[ ]]) in their colour over both.
 */
export function yamlClasses(text: string, command?: string[]): (string | undefined)[] {
  const cls = new Array<string | undefined>(text.length)
  const tree = yamlLanguage.parser.parse(text)
  highlightTree(tree, classes, (from, to, c) => cls.fill(c, from, to))
  for (const s of findScripts(text, tree, command)) {
    const code = codeLang(s.lang)
    const lang = code && loadedLanguage(code)
    if (!lang) continue
    // The script's text, and where each of its offsets is in the YAML.
    const src = s.ranges.map((r) => text.slice(r.from, r.to)).join('')
    const at = new Int32Array(src.length)
    let i = 0
    for (const r of s.ranges) {
      for (let o = r.from; o < r.to; o++) at[i++] = o
    }
    for (const r of s.ranges) cls.fill(undefined, r.from, r.to)
    highlightTree(lang.parser.parse(src), classes, (from, to, c) => {
      for (let o = from; o < to; o++) if (src[o] !== '\n') cls[at[o]] = c
    })
  }
  for (const e of expressions(text)) cls.fill('syn-expr', e.from, e.to)
  return cls
}

/** Text cut into pieces of one class, from `from` to `to`; a newline ends a piece. */
export function classRuns(text: string, cls: (string | undefined)[], from = 0, to = text.length): Piece[] {
  const out: Piece[] = []
  let start = from
  for (let i = from + 1; i <= to; i++) {
    if (i === to || cls[i] !== cls[start] || text[i] === '\n' || text[i - 1] === '\n') {
      const c = cls[start]
      out.push(c ? { text: text.slice(start, i), cls: c } : { text: text.slice(start, i) })
      start = i
    }
  }
  return out
}

/** YAML text as lines of highlighted pieces, its scripts included. */
export function yamlLines(text: string): Piece[][] {
  const cls = yamlClasses(text)
  const lines: Piece[][] = []
  let start = 0
  for (;;) {
    const end = text.indexOf('\n', start)
    const stop = end < 0 ? text.length : end
    lines.push(classRuns(text, cls, start, stop))
    if (end < 0) return lines
    start = end + 1
  }
}
