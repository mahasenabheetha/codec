// Scripts inside YAML (3.13.0): the places in a pipeline, workflow or
// manifest where a value is code (a `run:` step, a GitLab `script:`,
// Argo's `script.source`, the string after `sh -c`, a ConfigMap's
// `entrypoint.sh`), and the language each is in. The editor parses them
// as that language (CodeView's YAML), static views colour them
// (syntax.ts). Pure: only the YAML parser, so tests run in Node.
import type { SyntaxNode, Tree } from '@lezer/common'
import { parser } from '@lezer/yaml'

/** A language name languages.ts knows (codeLang resolves it). */
export type ScriptLang = 'shell' | 'powershell' | 'python' | 'javascript' | 'typescript' | 'ruby' | 'perl' | 'groovy' | 'lua' | 'sql'

/** A piece of the text, by offsets: one line of a block, or a value. */
export interface Range {
  from: number
  to: number
}

/** One script: its language and the ranges that, put together, are its
 *  text (a block's lines without the YAML indentation; each range but
 *  the last ends with its line's newline). */
export interface Script {
  lang: ScriptLang
  ranges: Range[]
}

// --- what a name means -------------------------------------------------

/** The language an interpreter's name means: "/usr/bin/env python3", "bash", "pwsh.exe". */
export function interpreterLang(name: string): ScriptLang | undefined {
  const words = name.trim().split(/\s+/).map((w) => w.split(/[/\\]/).pop()!.toLowerCase().replace(/\.exe$/, ''))
  const base = (words[0] === 'env' ? words.find((w, i) => i > 0 && !w.startsWith('-')) : words[0]) ?? ''
  if (/^(ba|z|k|da|a)?sh$/.test(base) || base === 'busybox') return 'shell'
  if (base === 'pwsh' || base === 'powershell') return 'powershell'
  if (/^python[\d.]*$/.test(base)) return 'python'
  if (base === 'node' || base === 'nodejs' || base === 'deno' || base === 'bun') return 'javascript'
  if (base === 'ruby') return 'ruby'
  if (base === 'perl') return 'perl'
  if (base === 'groovy') return 'groovy'
  if (base === 'lua') return 'lua'
  return undefined
}

/** The language a container image probably runs: python:3.12, node:22-alpine. */
function imageLang(image: string): ScriptLang | undefined {
  const name = image.split('@')[0].split(':')[0].split('/').pop()?.toLowerCase() ?? ''
  if (name.includes('python')) return 'python'
  if (name.includes('node') || name === 'deno' || name === 'bun') return 'javascript'
  if (name.includes('powershell') || name.includes('pwsh')) return 'powershell'
  if (name.includes('ruby')) return 'ruby'
  if (name.includes('perl')) return 'perl'
  if (name.includes('groovy') || name.includes('gradle')) return 'groovy'
  return undefined
}

/** GitHub's and Azure's `shell:` / `scriptType:` values. Null: a shell
 *  codec has no colours for (cmd). */
function shellLang(v: string): ScriptLang | null | undefined {
  const s = v.trim().toLowerCase()
  if (!s) return undefined
  if (s === 'cmd' || s === 'batch') return null
  if (s === 'ps' || s === 'pscore' || s.startsWith('powershell') || s.startsWith('pwsh')) return 'powershell'
  return interpreterLang(s.split(/\s/)[0]) ?? (s.startsWith('python') ? 'python' : undefined)
}

// A ConfigMap's or Secret's key that is a file of code: entrypoint.sh, main.py.
const byExt: Record<string, ScriptLang> = {
  sh: 'shell', bash: 'shell', zsh: 'shell', ksh: 'shell', py: 'python', ps1: 'powershell', psm1: 'powershell',
  js: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', rb: 'ruby', pl: 'perl',
  groovy: 'groovy', lua: 'lua', sql: 'sql',
}

const shellFlags = new Set(['-c', '-lc', '-ec', '-xc', '-exc', '-euc', '-cex', '-command', '-c-', '-e', '--eval'])

// --- the tree ----------------------------------------------------------

interface Ctx {
  /** The text from one offset to another (a string's, or an editor's). */
  slice: (from: number, to: number) => string
  out: Script[]
  /** The command a template runs when it names none, when the caller
   *  knows it (the Argo pane shows a template without its workflow). */
  command?: string[]
}

const str = (c: Ctx, n: SyntaxNode | null | undefined) => (n ? c.slice(n.from, n.to) : '')

/** A scalar's value: plain, quoted (without the quotes), or a block's text. */
function scalar(c: Ctx, n: SyntaxNode | null | undefined): string | undefined {
  if (!n) return undefined
  if (n.name === 'Literal') return str(c, n).trim()
  if (n.name === 'QuotedLiteral') return str(c, n).slice(1, -1)
  if (n.name === 'BlockLiteral') return str(c, n.getChild('BlockLiteralContent')).trim()
  return undefined
}

/** A pair's value node (whatever follows the colon). */
function valueOf(pair: SyntaxNode): SyntaxNode | null {
  for (let ch = pair.getChild(':')?.nextSibling; ch; ch = ch.nextSibling) if (ch.name !== 'Comment') return ch
  return null
}

const keyOf = (c: Ctx, pair: SyntaxNode) => {
  const k = pair.getChild('Key')
  return (scalar(c, k?.firstChild) ?? str(c, k)).trim()
}

/** The pairs of the mapping a pair is in, by key. */
function siblings(c: Ctx, pair: SyntaxNode): Map<string, SyntaxNode | null> {
  const m = new Map<string, SyntaxNode | null>()
  for (const p of pair.parent?.getChildren('Pair') ?? []) m.set(keyOf(c, p), valueOf(p))
  return m
}

/** The pair that holds the mapping a pair is in (through a list item). */
function parentPair(pair: SyntaxNode): SyntaxNode | null {
  for (let n = pair.parent?.parent ?? null; n; n = n.parent) {
    if (n.name === 'Pair') return n
    if (n.name !== 'Item' && n.name !== 'BlockSequence' && n.name !== 'FlowSequence') return null
  }
  return null
}

/** A list's items' value nodes; a scalar is a list of one. */
function items(n: SyntaxNode | null): SyntaxNode[] {
  if (!n) return []
  if (n.name !== 'BlockSequence' && n.name !== 'FlowSequence') return [n]
  return n.getChildren('Item').map((i) => i.firstChild).filter((x): x is SyntaxNode => !!x)
}

/** The ranges a scalar's text is in; empty for anything else. */
function rangesOf(c: Ctx, n: SyntaxNode): Range[] {
  if (n.name === 'BlockLiteral') {
    const body = n.getChild('BlockLiteralContent')
    if (!body) return []
    return lines(c.slice(body.from, body.to), body.from)
  }
  if (n.name === 'QuotedLiteral') {
    const inner = c.slice(n.from + 1, n.to - 1)
    return inner.includes('\n') || n.to - n.from < 2 ? [] : [{ from: n.from + 1, to: n.to - 1 }]
  }
  if (n.name === 'Literal') return lines(c.slice(n.from, n.to), n.from, true)
  return []
}

/** A block's lines (its content starts at a line's start, indentation
 *  and all), each from the content's indentation (the first line's) to
 *  its end; trim: drop every line's own indentation (a plain scalar's).
 *  base: where text starts in the whole. */
function lines(text: string, base: number, trim = false): Range[] {
  const out: Range[] = []
  let indent = -1
  for (let at = 0; at <= text.length; ) {
    let end = text.indexOf('\n', at)
    if (end < 0) end = text.length
    const line = text.slice(at, end)
    const own = line.length - line.trimStart().length
    if (trim) {
      out.push({ from: base + at + (out.length ? own : 0), to: base + end })
    } else {
      if (indent < 0 && line.trim()) indent = own
      out.push({ from: base + at + Math.min(indent < 0 ? line.length : indent, line.length), to: base + end })
    }
    at = end + 1
  }
  while (out.length && out[out.length - 1].from >= out[out.length - 1].to) out.pop()
  // Each line but the last takes its newline: a line parser reads lines
  // by their newlines, and the gaps between are only indentation.
  for (let i = 0; i < out.length - 1; i++) out[i].to++
  // Ranges that touch (after a blank line, which has no indentation to
  // leave out) are one: CodeMirror's line parser never finishes on two
  // ranges with no gap between them.
  const merged: Range[] = []
  for (const r of out) {
    const last = merged[merged.length - 1]
    if (last && last.to === r.from) last.to = r.to
    else merged.push(r)
  }
  return merged
}

/** The language a script's first line names (#!/bin/bash), if it has one. */
function shebang(c: Ctx, r: Range[]): ScriptLang | undefined {
  const first = r.length ? c.slice(r[0].from, r[0].to) : ''
  return first.startsWith('#!') ? interpreterLang(first.slice(2)) : undefined
}

function add(c: Ctx, n: SyntaxNode | null | undefined, lang: ScriptLang | null | undefined, explicit = false) {
  if (!n || lang === null) return
  const ranges = rangesOf(c, n)
  if (!ranges.length) return
  const l = (explicit ? lang : (shebang(c, ranges) ?? lang)) ?? shebang(c, ranges)
  if (l) c.out.push({ lang: l, ranges })
}

/** argv: the script is the item after -c (or -Command, node -e), in the
 *  interpreter named before it (or `interp`, the command's, for args).
 *  When the list ends in the flag, the interpreter: the script is then
 *  the first of `args:`. */
function argv(c: Ctx, list: SyntaxNode[], interp?: ScriptLang): ScriptLang | undefined {
  for (let i = 0; i < list.length; i++) {
    const v = scalar(c, list[i])
    if (v === undefined) continue
    const lang = interpreterLang(v)
    if (lang && !v.includes(' ')) interp = lang
    if (shellFlags.has(v.toLowerCase()) && interp) {
      if (i + 1 < list.length) add(c, list[i + 1], interp)
      else return interp
    }
  }
  return undefined
}

/** A mapping's value for a key, or null. */
function get(c: Ctx, map: SyntaxNode | null | undefined, key: string): SyntaxNode | null {
  if (!map || (map.name !== 'BlockMapping' && map.name !== 'FlowMapping')) return null
  let found: SyntaxNode | null = null
  for (const p of map.getChildren('Pair')) if (keyOf(c, p) === key) found = valueOf(p)
  return found
}

/**
 * The command an Argo template of a kind (container, script) runs when it
 * names none: the caller's, or the workflow's `templateDefaults` in the
 * same document (a WorkflowTemplate's, a CronWorkflow's workflowSpec).
 */
function defaultCommand(c: Ctx, p: SyntaxNode, kind: string): string[] {
  if (c.command) return c.command
  let doc: SyntaxNode | null = p
  while (doc && doc.name !== 'Document') doc = doc.parent
  const spec = get(c, doc?.getChild('BlockMapping'), 'spec')
  const defaults = get(c, spec, 'templateDefaults') ?? get(c, get(c, spec, 'workflowSpec'), 'templateDefaults')
  return items(get(c, get(c, defaults, kind), 'command')).map((n) => scalar(c, n) ?? '')
}

/** The interpreter a command line ending in -c (or -Command, -e) runs. */
function flagLang(words: string[]): ScriptLang | undefined {
  const last = words[words.length - 1]?.toLowerCase()
  if (!last || !shellFlags.has(last)) return undefined
  for (let i = words.length - 2; i >= 0; i--) {
    const lang = interpreterLang(words[i])
    if (lang) return lang
  }
  return undefined
}

function pair(c: Ctx, p: SyntaxNode) {
  const key = keyOf(c, p)
  const v = valueOf(p)
  if (!v) return
  const k = key.toLowerCase()
  const up = parentPair(p)
  const parent = up ? keyOf(c, up).toLowerCase() : ''
  const isList = v.name === 'BlockSequence' || v.name === 'FlowSequence'
  const isScalar = v.name === 'Literal' || v.name === 'QuotedLiteral' || v.name === 'BlockLiteral'
  if (!isList && !isScalar) return

  switch (k) {
    case 'run': {
      // GitHub Actions; the step's `shell:` says what runs it.
      const sh = scalar(c, siblings(c, p).get('shell'))
      const lang = sh ? shellLang(sh) : undefined
      for (const n of items(v)) add(c, n, lang === undefined ? 'shell' : lang, lang !== undefined)
      return
    }
    case 'script':
    case 'before_script':
    case 'after_script': {
      if (parent === 'with') return items(v).forEach((n) => add(c, n, 'javascript')) // actions/github-script
      if (parent === 'inputs' && up) {
        // An Azure task's inline script: the task says the language.
        const task = (scalar(c, siblings(c, up).get('task')) ?? '').toLowerCase()
        const lang: ScriptLang | null = task.startsWith('powershell') ? 'powershell' : task.startsWith('python') ? 'python' : task.startsWith('cmdline') ? null : 'shell'
        return items(v).forEach((n) => add(c, n, lang))
      }
      return items(v).forEach((n) => add(c, n, 'shell')) // GitLab, Azure, Tekton, Bitbucket
    }
    case 'bash':
    case 'sh':
    case 'commands':
      return items(v).forEach((n) => add(c, n, 'shell'))
    case 'pwsh':
    case 'powershell':
    case 'win_shell':
    case 'ansible.windows.win_shell':
      return items(v).forEach((n) => add(c, n, 'powershell'))
    case 'shell':
    case 'ansible.builtin.shell':
    case 'cmd': {
      // GitHub's `shell: bash` picks a shell; Ansible's `shell: …` is one.
      const sib = siblings(c, p)
      if (k === 'shell' && (sib.has('run') || parent === 'run' || parent === 'defaults')) return
      if (k === 'cmd' && !/shell|command/.test(parent)) return
      return add(c, v, parent.includes('win_') ? 'powershell' : 'shell')
    }
    case 'inlinescript':
    case 'inline': {
      // Azure's AzureCLI@2 (scriptType) and AzurePowerShell@5 (Inline).
      const t = scalar(c, siblings(c, p).get('scriptType'))
      return add(c, v, t ? shellLang(t) : k === 'inline' ? 'powershell' : 'shell')
    }
    case 'source':
      if (parent === 'script' && isScalar) {
        // Argo's script template: its command, or else its image.
        const sib = siblings(c, p)
        const cmd = sib.has('command') ? scalar(c, items(sib.get('command') ?? null)[0]) : defaultCommand(c, p, 'script')[0]
        add(c, v, (cmd ? interpreterLang(cmd) : undefined) ?? imageLang(scalar(c, sib.get('image')) ?? '') ?? 'shell')
      }
      return
    case 'test':
      // Compose's healthcheck: a string, or ["CMD-SHELL", "…"].
      if (parent !== 'healthcheck') return
      if (isScalar) return add(c, v, 'shell')
      {
        const list = items(v)
        if ((scalar(c, list[0]) ?? '').toUpperCase() === 'CMD-SHELL') add(c, list[1], 'shell')
      }
      return
    case 'command':
    case 'entrypoint':
    case 'ansible.builtin.command':
    case 'win_command':
    case 'ansible.windows.win_command':
    case 'args': {
      if (isScalar) {
        // Compose's and Ansible's command lines; a container's args are not.
        if (k !== 'args') add(c, v, k.includes('win_') ? 'powershell' : 'shell')
        return
      }
      if (k === 'args') {
        // A container's `args:` after `command: [sh, -c]`, its own or,
        // in Argo, the workflow's templateDefaults'.
        const own = siblings(c, p).get('command')
        const cmd = own ? items(own).map((n) => scalar(c, n) ?? '') : parent === 'container' ? defaultCommand(c, p, 'container') : []
        const lang = flagLang(cmd)
        const list = items(v)
        if (lang) add(c, list[0], lang)
        else argv(c, list, interpreterLang(cmd[0] ?? ''))
        return
      }
      argv(c, items(v))
      return
    }
  }

  // A ConfigMap's file of code: `entrypoint.sh: |`.
  const dot = key.lastIndexOf('.')
  if (dot > 0 && v.name === 'BlockLiteral') {
    const lang = byExt[key.slice(dot + 1).toLowerCase()]
    if (lang) add(c, v, lang)
  }
}

/** The scripts in YAML text, in order. command: what a template that
 *  names none runs (Argo's templateDefaults, for a template on its own). */
export function findScripts(text: string, tree: Tree = parser.parse(text), command?: string[]): Script[] {
  const c: Ctx = { slice: (a, b) => text.slice(a, b), out: [], command: command?.length ? command : undefined }
  tree.iterate({
    enter(n) {
      if (n.name === 'Pair') pair(c, n.node)
    },
  })
  return c.out.sort((a, b) => a.ranges[0].from - b.ranges[0].from)
}

/**
 * scriptOf says whether one scalar of a parsed tree is a script, for
 * the editor's nested parsing: the script, if its first range is in the
 * node. Keys and anything not a scalar are not.
 */
export function scriptOf(node: SyntaxNode, slice: (from: number, to: number) => string): Script | undefined {
  if (node.name !== 'BlockLiteral' && node.name !== 'QuotedLiteral' && node.name !== 'Literal') return undefined
  let p = node.parent
  while (p && (p.name === 'Item' || p.name === 'BlockSequence' || p.name === 'FlowSequence')) p = p.parent
  if (!p || p.name !== 'Pair' || node.parent?.name === 'Key') return undefined
  const c: Ctx = { slice, out: [] }
  pair(c, p)
  return c.out.find((s) => s.ranges[0].from >= node.from && s.ranges[0].to <= node.to)
}

/** Template expressions to keep in their own colour: ${{ … }}, {{ … }}, $[[ … ]]. */
export function expressions(text: string): Range[] {
  const out: Range[] = []
  for (const m of text.matchAll(/\$\{\{[^\n]*?\}\}|\$\[\[[^\n]*?\]\]|\{\{[^\n]*?\}\}/g)) out.push({ from: m.index, to: m.index + m[0].length })
  return out
}
