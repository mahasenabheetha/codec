// The runs loaded in the Log viewer's tabs, for its Replay and the Argo
// view's, which offers the same ones.

import { fromStatus } from '../replay/run'
import type { RunChoice } from '../replay/RunPicker.svelte'
import { runState, runText } from '../replay/view'
import { logTabs, type LogViewer } from './viewer.svelte'

export const runChoices = (shown?: LogViewer): RunChoice[] =>
  logTabs.list.flatMap((v) => {
    if (!v.status) return []
    const r = fromStatus(v.status.run, v.opened?.summary.steps)
    return [{ key: v.key, name: r.name || v.status.name, sub: runText(r), state: runState(r), on: v === shown }]
  })
