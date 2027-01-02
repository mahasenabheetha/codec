// A run's status is told from a log by how it begins.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isArgoText } from './runtext.ts'

const yes = {
  'a run, as kubectl prints it': 'apiVersion: argoproj.io/v1alpha1\nkind: Workflow\n',
  'a run without its kind, as argo get may print it': 'metadata:\n  labels:\n    workflows.argoproj.io/phase: Failed\n',
  'a template, which then says what it is': '# ours\n---\napiVersion: argoproj.io/v1alpha1\nkind: WorkflowTemplate\n',
  'blank lines, comments and Windows line ends before it': '\uFEFF\r\n# ours\r\n\r\n--- # first\r\n  # more\r\nkind: Workflow\r\napiVersion: argoproj.io/v1alpha1\r\n',
  'json on one line': '{"apiVersion":"argoproj.io/v1alpha1","kind":"Workflow"}',
  'a bare status': 'status:\n  phase: Failed\n  nodes:\n    a:\n      templateName: main\n',
}
const no = {
  'a log of json lines': '{"time":"2027-01-01T10:00:00Z","msg":"applying argoproj.io/v1alpha1"}\n',
  'a pod\'s log': 'shop-x7k2p-build-123456: kind: Workflow argoproj.io\n',
  'a log that starts with a word and a colon': 'status: ready\nnodes: 3\n',
  'another resource': 'apiVersion: apps/v1\nkind: Deployment\n',
}
for (const [name, text] of Object.entries(yes)) test(name, () => assert.ok(isArgoText(text)))
for (const [name, text] of Object.entries(no)) test(name, () => assert.ok(!isArgoText(text)))

test('very many comment lines with nothing after them are read at once', () => {
  const from = performance.now()
  assert.ok(!isArgoText('---' + '\n\n#'.repeat(20_000)))
  assert.ok(performance.now() - from < 500)
})
