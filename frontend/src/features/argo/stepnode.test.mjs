import assert from 'node:assert/strict'
import test from 'node:test'
import { loggedNode, nodeOf } from './stepnode.ts'

const def = { doc: 0, line: 1, range: {} }
const nodes = [
  { id: '1', name: 'main', template: 'main', def },
  { id: '2', name: 'build', template: 'image', def },
  { id: '3', name: 'build', template: 'chart', def },
  { id: '4', name: 'load-test', template: 'load', def },
  { id: '8', name: 'push(0:eu)', template: 'push', def },
  { id: '9', name: 'push(1:us)', template: 'push', def },
  { id: '5', name: 'scan', ref: 'common/scan-image', def },
  { id: '6', name: 'exit handler', template: 'notify', def },
  { id: '7', name: 'gone', template: 'gone', error: 'not found' },
]
const cases = [
  ['a name two steps share goes by its template', 'build', 'chart', '3'],
  ['a name alone takes the first', 'build', undefined, '2'],
  ["a loop's item is its loop", 'load-test(3:eu (west))', 'load', '4'],
  ['a loop whose items the workflow lists', 'push', 'push', '8'],
  ['a try is its step', 'load-test(0)', 'load', '4'],
  ['a template of another file', 'scan', 'scan-image', '5'],
  ['a step named apart in the run goes by its template', 'onExit', 'notify', '6'],
  ['a template that is not here has nothing to open', 'gone', 'gone', undefined],
  ['a step of another workflow', 'deploy', 'helm', undefined],
]
for (const [what, name, template, want] of cases) test(what, () => assert.equal(nodeOf(nodes, name, template)?.id, want))

test("a log's step goes by its template before its name", () => {
  const more = [...nodes, { id: '10', name: 'notify', template: 'slack', def }]
  assert.deepEqual(['image', 'notify', 'load-test', 'helm'].map((n) => loggedNode(more, n)?.id), ['2', '6', '4', undefined])
})
