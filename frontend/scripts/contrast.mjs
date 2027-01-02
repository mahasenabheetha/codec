// Checks the colour tokens in src/lib/styles/tokens.css against the
// design language's contrast rules, for every theme (decision 94).
// `npm run contrast`; exits 1 when a pair fails. No dependencies.
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8')

// Theme blocks: :root is Dark; the others override it. A theme's tokens
// are every block whose selector list names it, in file order (Midnight
// shares Dusk's block, then has its own).
function block(selector) {
  const tokens = {}
  for (let at = css.indexOf(selector); at >= 0; at = css.indexOf(selector, at + 1)) {
    const next = css[at + selector.length]
    if (next !== ' ' && next !== ',') continue
    const open = css.indexOf('{', at)
    const body = css.slice(open, css.indexOf('\n}', open))
    for (const m of body.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)) tokens[m[1]] = m[2].trim()
  }
  if (!Object.keys(tokens).length) throw new Error('no block ' + selector)
  return tokens
}
const base = block(':root')
const themes = {
  dark: base,
  light: { ...base, ...block(":root[data-theme='light']") },
  dusk: { ...base, ...block(":root[data-theme='dusk']") },
  midnight: { ...base, ...block(":root[data-theme='midnight']") },
  forest: { ...base, ...block(":root[data-theme='forest']") },
  rose: { ...base, ...block(":root[data-theme='rose']") },
  ocean: { ...base, ...block(":root[data-theme='ocean']") },
  paper: { ...base, ...block(":root[data-theme='paper']") },
  contrast: { ...base, ...block(":root[data-theme='contrast']") },
  mist: { ...base, ...block(":root[data-theme='mist']") },
}

// A colour as [r, g, b, a], following var() within the theme.
function color(t, name) {
  let v = t[name]
  for (let i = 0; v?.startsWith('var('); i++) v = t[v.slice(4, -1).split(',')[0].trim()]
  if (!v) throw new Error('no colour ' + name)
  let m = v.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i)
  if (m) {
    const n = parseInt(m[1], 16)
    return [n >> 16, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) / 255 : 1]
  }
  // color-mix(in srgb, var(--a) N%, var(--b)): mixed channel by channel.
  m = v.match(/^color-mix\(in srgb, var\((--[\w-]+)\) ([\d.]+)%, var\((--[\w-]+)\)\)$/)
  if (m) {
    const [a, b, k] = [color(t, m[1]), color(t, m[3]), +m[2] / 100]
    return a.map((c, i) => c * k + b[i] * (1 - k))
  }
  m = v.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/)
  if (m) return [+m[1], +m[2], +m[3], m[4] ? +m[4] : 1]
  throw new Error(`can't read ${name}: ${v}`)
}
const over = (fg, bg) => fg.slice(0, 3).map((c, i) => c * fg[3] + bg[i] * (1 - fg[3])).concat(1)
function lum([r, g, b]) {
  const f = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

let failed = 0
function check(theme, fgName, bgName, min, max = Infinity) {
  const t = themes[theme]
  const bg = bgName.includes('-soft') ? over(color(t, bgName), color(t, '--bg-2')) : color(t, bgName)
  const r = ratio(over(color(t, fgName), bg), bg)
  if (r < min || r > max) {
    failed++
    const want = max < Infinity ? `${min}–${max}` : `≥ ${min}`
    console.log(`${theme}: ${fgName} on ${bgName} is ${r.toFixed(2)}:1, wants ${want}`)
  }
}

const surfaces = ['--bg-0', '--bg-1', '--bg-2', '--bg-3']
const status = ['--ok', '--warn', '--err', '--info']
const hues = ['indigo', 'violet', 'orchid', 'pink', 'peach', 'lime', 'teal', 'cyan'].map((h) => '--hue-' + h)
for (const theme of Object.keys(themes)) {
  const t = themes[theme]
  for (const bg of surfaces) for (const fg of ['--fg-0', '--fg-1', '--fg-2']) check(theme, fg, bg, 4.5)
  for (const fg of ['--accent', '--rest', ...status]) {
    check(theme, fg, '--bg-2', 4.5)
    check(theme, fg, fg + '-soft', 4.5)
  }
  // On a card or a panel too (Problems' summary, 3.11.0).
  for (const fg of ['--accent', ...status]) check(theme, fg, '--bg-1', 4.5)
  check(theme, '--accent-fg', '--accent', 4.5)
  // A solid status mark (a toast's tile, a solid badge): its text on the colour.
  for (const s of status) check(theme, '--accent-fg', s, 4.5)
  for (const syn of Object.keys(t).filter((k) => k.startsWith('--syn-') && !k.endsWith('-bg'))) check(theme, syn, '--bg-2', 4.5)
  for (const logo of Object.keys(t).filter((k) => k.startsWith('--brand-'))) check(theme, logo, '--bg-1', 3)
  // Time zones' working hours: the hour labels on each kind of hour.
  check(theme, '--hours-work-fg', '--hours-work', 4.5)
  check(theme, '--fg-0', '--hours-edge', 4.5)
  check(theme, '--hours-together-fg', '--hours-together', 4.5)
}
// Dark and Light show the hues too since 3.10.1 (decision 105): as icons
// on the rail and panels, and as the fill of a tool's primary button.
for (const theme of ['dark', 'light']) {
  for (const h of hues) {
    for (const bg of ['--bg-0', '--bg-1', '--bg-2']) check(theme, h, bg, 4.5)
    check(theme, '--accent-fg', h, 4.5)
  }
}
// Dusk shows the hues: as icons and text on panels, and as the fill of a
// tool's primary button. And it stays soft: body text about 10:1, at
// most 12:1 (Dark is about 16:1).
// Midnight has Dusk's colours on a navy ground, and its rules.
// Forest, Rosé and Ocean are Dusk on other grounds, with its rules.
for (const theme of ['dusk', 'midnight', 'forest', 'rose', 'ocean']) {
  for (const h of hues) {
    check(theme, h, '--bg-2', 4.5)
    check(theme, '--accent-fg', h, 4.5)
  }
  for (const bg of surfaces) check(theme, '--fg-0', bg, 7, 12)
}
// Paper shows the hues too, dark ones on cream, and stays low-glare:
// body text at most 14:1 (Light is about 16:1).
for (const h of hues) {
  check('paper', h, '--bg-2', 4.5)
  check('paper', '--accent-fg', h, 4.5)
}
for (const bg of surfaces) check('paper', '--fg-0', bg, 7, 14)
// Mist is Light dimmed: the hues read on its grey, and body text is
// firm but below Light's glare, at most 14:1, on grounds well below white.
for (const h of hues) {
  check('mist', h, '--bg-2', 4.5)
  check('mist', '--accent-fg', h, 4.5)
}
for (const bg of surfaces) check('mist', '--fg-0', bg, 7, 14)
// High contrast: every text, accent, status and syntax colour at least
// 7:1 (WCAG AAA), and its bright tool hues too, with black on them.
for (const bg of surfaces) for (const fg of ['--fg-0', '--fg-1', '--fg-2', '--accent', ...status]) check('contrast', fg, bg, 7)
for (const syn of Object.keys(themes.contrast).filter((k) => k.startsWith('--syn-') && !k.endsWith('-bg'))) check('contrast', syn, '--bg-2', 7)
for (const h of hues) {
  for (const bg of surfaces) check('contrast', h, bg, 7)
  check('contrast', '--accent-fg', h, 7)
}

// The Markdown preview (3.10.3): body and muted text on every ground it
// tints, and each callout's title colour on its own ground; 7:1 in High
// contrast.
for (const theme of Object.keys(themes)) {
  const min = theme === 'contrast' ? 7 : 4.5
  for (const bg of Object.keys(themes[theme]).filter((k) => k.startsWith('--md-'))) {
    check(theme, '--fg-0', bg, min)
    check(theme, '--fg-1', bg, min)
  }
  const titles = { note: '--info', tip: '--ok', important: '--hue-violet', warning: '--warn', caution: '--err' }
  for (const [kind, fg] of Object.entries(titles)) check(theme, fg, `--md-${kind}-bg`, min)
  check(theme, '--accent', '--md-quote-bg', min)
}

// Spectrum's grounds (3.11.0), worked out per hue in global.css's .hued:
// a view's header and a selected card are washed with the tool's colour
// (--wash of it on --bg-1), and a chip, choice or badge that is on sits
// on its soft fill (--soft of it, over a panel or the page). The text
// on each, and the hue's ink (--ink of it, the rest the text colour: an
// accent badge's words) on its soft fill; 7:1 in High contrast. With
// Tool colours off they are --bg-1 and --accent-soft, checked above.
function pair(theme, fg, fgName, bg, bgName, min) {
  const r = ratio(over(fg, bg), bg)
  if (r < min) {
    failed++
    console.log(`${theme}: ${fgName} on ${bgName} is ${r.toFixed(2)}:1, wants ≥ ${min}`)
  }
}
const mixed = (a, b, k) => a.map((c, i) => (i < 3 ? c * k + b[i] * (1 - k) : 1))
for (const theme of Object.keys(themes)) {
  const t = themes[theme]
  const min = theme === 'contrast' ? 7 : 4.5
  const share = (name) => parseFloat(t[name]) / 100
  for (const h of hues) {
    const hue = color(t, h)
    const wash = mixed(hue, color(t, '--bg-1'), share('--wash'))
    for (const fg of ['--fg-0', '--fg-1', '--fg-2', h]) pair(theme, color(t, fg), fg, wash, `${h} wash`, min)
    for (const ground of ['--bg-1', '--bg-2']) {
      const soft = over([...hue.slice(0, 3), share('--soft')], color(t, ground))
      for (const fg of ['--fg-0', '--fg-1']) pair(theme, color(t, fg), fg, soft, `${h} soft on ${ground}`, min)
      pair(theme, mixed(hue, color(t, '--fg-0'), share('--ink')), `${h} ink`, soft, `${h} soft on ${ground}`, min)
    }
  }
}

// A replay (3.14.0): each state's word and icon, its colour with a quarter
// of the text's, on its own soft fill; the text in an estimated bar, and
// in a suspended one with Tool colours off (the other bars' colours are
// checked above); and a link gone along, a line on the graph's ground.
for (const theme of Object.keys(themes)) {
  const t = themes[theme]
  const min = theme === 'contrast' ? 7 : 4.5
  const bg = color(t, '--bg-2')
  for (const s of [...status, '--accent', '--hue-violet', '--fg-1', '--fg-2']) {
    const c = color(t, s)
    pair(theme, mixed(c, color(t, '--fg-0'), 0.75), `${s}, a quarter of the text's,`, mixed(c, bg, parseFloat(t['--soft']) / 100), 'its state', min)
  }
  pair(theme, color(t, '--fg-0'), '--fg-0', mixed(color(t, '--accent'), bg, 0.3), 'an estimated bar', min)
  check(theme, '--accent-fg', '--fg-1', min)
  pair(theme, mixed(color(t, '--ok'), color(t, '--border-strong'), 0.65), 'a link gone along', color(t, '--bg-1'), '--bg-1', 3)
}

console.log(failed ? `${failed} pair(s) fail` : `All contrast pairs pass in ${Object.keys(themes).join(', ')}.`)
process.exit(failed ? 1 : 0)
