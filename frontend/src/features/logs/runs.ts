// The runs loaded in the Log viewer's tabs, for its Replay and the Argo
// view's, which offers the same ones.

import { fromLog, fromStatus, type ReplayRun } from '../replay/run'
import type { RunChoice } from '../replay/RunPicker.svelte'
import { runState, runText } from '../replay/view'
import { logTabs, type LogViewer } from './viewer.svelte'

/** A tab's run: from its status, else estimated from its log. null when
 *  the log's entries have no times, or are of several runs, whose steps
 *  can't be told apart. */
export function replayOf(v: LogViewer): ReplayRun | null {
  const log = v.opened?.summary
  if (v.status) return fromStatus(v.status.run, log?.steps)
  return log?.steps && log.workflows?.length === 1 ? fromLog(log.steps, log.workflows[0]) : null
}

export const runChoices = (shown?: LogViewer): RunChoice[] =>
  logTabs.list.flatMap((v) => {
    const r = replayOf(v)
    return r ? [{ key: v.key, name: r.name || v.title, sub: runText(r), state: runState(r), on: v === shown }] : []
  })
