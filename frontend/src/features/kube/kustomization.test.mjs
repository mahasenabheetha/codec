// The Kustomize view's layers, read from kustomization files: run with
// `npm test` (Node's own test runner; no dependencies).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joinPath, readLayers } from './kustomization.ts'

test('paths relative to a folder', () => {
  assert.equal(joinPath('k8s/overlays/prod', '../../base'), 'k8s/base')
  assert.equal(joinPath('k8s', './patch.yaml'), 'k8s/patch.yaml')
  assert.equal(joinPath('', 'base'), 'base')
  assert.equal(joinPath('k8s', '../../out'), undefined)
})

const files = {
  'k8s/base/kustomization.yaml': { resources: ['deployment.yaml', 'service.yaml'] },
  'k8s/components/tls/kustomization.yaml': { patches: [{ path: 'tls.yaml', target: { kind: 'Ingress' } }] },
  'k8s/overlays/prod/kustomization.yml': {
    resources: ['../../base', 'https://example.com/remote.yaml', 'github.com/acme/infra'],
    components: ['../../components/tls'],
    namePrefix: 'prod-',
    namespace: 'shop',
    images: [{ name: 'api', newTag: '1.27.0' }],
    labels: [{ pairs: { env: 'prod' } }],
    patches: [{ path: 'patch-replicas.yaml', target: { kind: 'Deployment', name: 'api' } }, { patch: '- op: remove' }],
    patchesStrategicMerge: ['patch-limits.yaml', 'kind: Deployment\nmetadata:\n  name: api\n'],
  },
}
const load = async (p) => files[p]

test('bases and components first, then the kustomization', async () => {
  const layers = await readLayers('k8s/overlays/prod', load)
  assert.deepEqual(
    layers.map((l) => [l.dir, l.base, l.component]),
    [
      ['k8s/base', true, false],
      ['k8s/components/tls', true, true],
      ['k8s/overlays/prod', false, false],
    ],
  )
  const prod = layers[2]
  assert.equal(prod.file, 'k8s/overlays/prod/kustomization.yml')
  assert.equal(prod.resources, 3)
  assert.deepEqual(
    prod.chips.map((c) => c.text),
    ['remote.yaml', 'namePrefix: prod-', 'namespace: shop', 'images: api 1.27.0', 'env: prod', '4 patches'],
  )
  assert.deepEqual(prod.patches, [
    { file: 'k8s/overlays/prod/patch-replicas.yaml', text: 'patch-replicas.yaml', target: 'Deployment api' },
    { file: undefined, text: 'inline patch', target: '' },
    { file: 'k8s/overlays/prod/patch-limits.yaml', text: 'patch-limits.yaml', target: 'strategic merge' },
    { file: undefined, text: 'inline patch', target: 'strategic merge' },
  ])
  assert.deepEqual(layers[0].chips.map((c) => c.text), ['deployment.yaml', 'service.yaml'])
})

test('a folder without a kustomization, a loop, and YAML that does not parse', async () => {
  const loop = { 'a/kustomization.yaml': { resources: ['../b', '../missing'] }, 'b/kustomization.yaml': { resources: ['../a'] } }
  const layers = await readLayers('a', async (p) => loop[p])
  assert.deepEqual(layers.map((l) => [l.dir, l.file]), [['b', 'b/kustomization.yaml'], ['missing', undefined], ['a', 'a/kustomization.yaml']])
  const bad = await readLayers('x', async () => {
    throw new Error('yaml: line 2: mapping values are not allowed')
  })
  assert.equal(bad.length, 1)
  assert.match(bad[0].error, /mapping values/)
})
