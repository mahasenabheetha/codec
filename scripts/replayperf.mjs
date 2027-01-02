// Time what a replay works out in each frame, on a run's status as
// codec returns it: every step's state, and the graph's folds and layout
// that a click works out again. Drawing is the browser's and isn't here.
//   node --experimental-strip-types scripts/replayperf.mjs status.json
import { readFileSync } from 'node:fs'
import { foldOf } from '../frontend/src/features/replay/folds.ts'
import { graphOf, nodeText } from '../frontend/src/features/replay/graph.ts'
import { fromStatus } from '../frontend/src/features/replay/run.ts'
import { statesAt } from '../frontend/src/features/replay/state.ts'
import { rowsOf, stateText } from '../frontend/src/features/replay/view.ts'
import { layoutGraph } from '../frontend/src/lib/utils/graphlayout.ts'

const run = fromStatus(JSON.parse(readFileSync(process.argv[2], 'utf8')))
const loops = run.steps.filter((s) => s.kids.length)
const folds = Object.fromEntries(loops.map((s) => [s.id, 'all']))
const fold = (s) => foldOf(s, true, folds)
const by = new Map(run.steps.map((s) => [s.id, s]))

function time(n, f) {
  const took = []
  for (let i = 0; i < n; i++) {
    const from = performance.now()
    f(i / n)
    took.push(performance.now() - from)
  }
  took.sort((a, b) => a - b)
  return `${took[n >> 1].toFixed(1)} ms, 95% within ${took[Math.floor(n * 0.95)].toFixed(1)} ms`
}

const graph = graphOf(run, fold)
const shown = [...graph.nodes, ...graph.boxes].map((n) => by.get(n.id))
console.log(`frame       ${time(600, (at) => {
  const states = statesAt(run, at * run.end)
  for (const s of shown) nodeText(s, states.get(s.id)), stateText(s, states.get(s.id))
})} (${run.steps.length} steps, all open)`)
console.log(`open, fold  ${time(40, () => {
  const g = graphOf(run, fold)
  layoutGraph(g.nodes, g.edges, g.boxes)
  rowsOf(run, fold)
})}`)
