// The editor's YAML with its scripts parsed as their own language
// (3.13.0): lang-yaml's parser, wrapped so that each scalar scripts.ts
// calls a script gets the script language's parser over its lines (the
// YAML indentation left out). A language loads the first time a script
// needs it; every editor showing YAML then parses again.
import { yamlLanguage } from '@codemirror/lang-yaml'
import { LanguageSupport } from '@codemirror/language'
import { Compartment, type Extension } from '@codemirror/state'
import { ViewPlugin } from '@codemirror/view'
import { parseMixed } from '@lezer/common'
import { codeLang, loadedLanguage, loadLanguage, type CodeLang } from './languages'
import { scriptOf } from './scripts'

const asked = new Set<CodeLang>()
const reparse = new Set<() => void>()

function want(l: CodeLang) {
  if (asked.has(l)) return
  asked.add(l)
  loadLanguage(l).then(() => reparse.forEach((f) => f()))
}

const wrap = parseMixed((node, input) => {
  if (node.name !== 'BlockLiteral' && node.name !== 'QuotedLiteral' && node.name !== 'Literal') return null
  const script = scriptOf(node.node, (from, to) => input.read(from, to))
  const code = script && codeLang(script.lang)
  if (!code) return null
  const lang = loadedLanguage(code)
  if (!lang) {
    want(code)
    return null
  }
  return { parser: lang.parser, overlay: script.ranges }
})

const language = () => new LanguageSupport(yamlLanguage.configure({ wrap }))

/** YAML for CodeView, its scripts highlighted in their own languages. */
export function yamlWithScripts(): Extension {
  const conf = new Compartment()
  const again = ViewPlugin.define((view) => {
    const f = () => view.dispatch({ effects: conf.reconfigure(language()) })
    reparse.add(f)
    return { destroy: () => reparse.delete(f) }
  })
  return [conf.of(language()), again]
}
