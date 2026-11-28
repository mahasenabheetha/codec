// Match highlights in the test text: every match, each group in its own
// colour (as in the group legend and the match cards), the selected match
// outlined, and the spans of a hovered group.

import { RangeSetBuilder, type Extension } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { RegexMatch } from '../../lib/api/regex'
import type { Hue } from '../../lib/tools'

/** The colour of group n (1-based); the legend and the cards use it too. */
export const groupHues: Hue[] = ['cyan', 'pink', 'lime', 'violet', 'peach', 'teal', 'orchid', 'indigo']
export const groupHue = (n: number): Hue => groupHues[(n - 1) % groupHues.length]

// As .hued does: the hue, or the accent when tool colours are off.
const tinted = (h: Hue) => `color-mix(in oklab, var(--hue-${h}) var(--tint-tool), var(--accent))`

export function matchMarks(matches: RegexMatch[], selected: number, group: number | null): Extension {
  return [
    EditorView.decorations.of((view) => {
      const len = view.state.doc.length
      const ranges: { from: number; to: number; cls: string }[] = []
      matches.forEach((m, i) => {
        const from = Math.min(m.start, len)
        const to = Math.min(m.end, len)
        if (to > from) ranges.push({ from, to, cls: `cm-rx-match cm-rx-${i % 2 ? 'odd' : 'even'}${i === selected ? ' cm-rx-selected' : ''}` })
        for (const g of m.groups ?? []) {
          if (g.start < 0 || g.end <= g.start) continue
          const cls = g.number === group ? 'cm-rx-group' : `cm-rx-g${(g.number - 1) % groupHues.length}`
          ranges.push({ from: Math.min(g.start, len), to: Math.min(g.end, len), cls })
        }
      })
      ranges.sort((a, b) => a.from - b.from || b.to - a.to)
      const b = new RangeSetBuilder<Decoration>()
      for (const r of ranges) b.add(r.from, r.to, Decoration.mark({ class: r.cls }))
      return b.finish()
    }),
    EditorView.theme({
      '.cm-rx-even': { backgroundColor: 'var(--accent-soft)', borderBottom: '1px solid var(--accent)' },
      '.cm-rx-odd': { backgroundColor: 'var(--info-soft)', borderBottom: '1px solid var(--info)' },
      '.cm-rx-selected': { outline: '1px solid var(--accent)', borderRadius: '2px' },
      '.cm-rx-group': { backgroundColor: 'var(--warn-soft)', boxShadow: 'inset 0 -2px 0 var(--warn)' },
      ...Object.fromEntries(
        groupHues.map((h, i) => [`.cm-rx-g${i}`, { color: tinted(h), backgroundColor: `color-mix(in srgb, ${tinted(h)} var(--soft), transparent)`, borderRadius: '2px' }]),
      ),
    }),
  ]
}
