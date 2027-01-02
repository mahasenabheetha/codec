import { getContent } from '../../lib/api/workspace'
import { headSize, isArgoText } from './runtext'
import { logTabs } from './viewer.svelte'

/** Opens a file of the folder in the Log viewer. A run's status saved as
 *  JSON is replayed, with its log when one of the same name is beside it;
 *  any other file is a log. */
export async function openLogFile(path: string, exists: (path: string) => boolean) {
  const status = /\.json$/i.test(path) ? await getContent(path).then((f) => (isArgoText(f.text.slice(0, headSize)) ? f.text : ''), () => '') : ''
  if (!status) {
    logTabs.open([{ kind: 'path', path }])
    return
  }
  const name = path.slice(path.lastIndexOf('/') + 1)
  const log = path.replace(/\.json$/i, '.log')
  if (exists(log)) logTabs.open([{ kind: 'path', path: log }])?.replay(status, name)
  else logTabs.openRun(status, name)
}
