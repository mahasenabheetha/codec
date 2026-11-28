// The layers a kustomization is built from, in the order `kustomize
// build` applies them: each base (a folder under resources or bases)
// and each component before the kustomization that names it. Read for
// the Kustomize view's side panel only; the build itself is the
// engine's. `load` reads one kustomization file as an object (undefined
// when the folder has none); it may throw on YAML that doesn't parse.

export type ChipKind = 'file' | 'name' | 'namespace' | 'image' | 'label' | 'generator' | 'replicas' | 'patches'

export interface KustomizeLayer {
  dir: string
  /** Its kustomization file; none when the folder has none. */
  file?: string
  component: boolean
  /** Builds on no other layer. */
  base: boolean
  resources: number
  chips: { kind: ChipKind; text: string }[]
  patches: { file?: string; text: string; target: string }[]
  error?: string
}

export type Load = (path: string) => Promise<Record<string, unknown> | undefined>

export const KUSTOMIZATION_NAMES = ['kustomization.yaml', 'kustomization.yml', 'Kustomization']

/** A path relative to a folder, slash-separated; none above the root. */
export function joinPath(dir: string, rel: string): string | undefined {
  const parts = dir ? dir.split('/') : []
  for (const p of rel.split('/')) {
    if (p === '' || p === '.') continue
    if (p !== '..') parts.push(p)
    else if (parts.length) parts.pop()
    else return undefined
  }
  return parts.join('/')
}

const isFile = (r: string) => /\.(ya?ml|json)$/i.test(r)
const isRemote = (r: string) => /^[a-z][a-z0-9+.-]*:\/\/|^git@|^(github\.com|gitlab\.com|bitbucket\.org)\//i.test(r)
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const strings = (v: unknown) => list(v).filter((x): x is string => typeof x === 'string')
const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '')

function target(t: unknown): string {
  const r = record(t)
  return [str(r.kind), str(r.name)].filter(Boolean).join(' ') || str(r.labelSelector)
}

// More files than this in one layer are counted, not listed.
const MAX_FILES = 6

function describe(dir: string, k: Record<string, unknown>): Pick<KustomizeLayer, 'resources' | 'chips' | 'patches'> {
  const resources = [...strings(k.resources), ...strings(k.bases)]
  const chips: KustomizeLayer['chips'] = []
  const files = resources.filter(isFile)
  for (const f of files.slice(0, MAX_FILES)) chips.push({ kind: 'file', text: f.split('/').pop()! })
  if (files.length > MAX_FILES) chips.push({ kind: 'file', text: `${files.length - MAX_FILES} more files` })
  if (str(k.namePrefix)) chips.push({ kind: 'name', text: `namePrefix: ${str(k.namePrefix)}` })
  if (str(k.nameSuffix)) chips.push({ kind: 'name', text: `nameSuffix: ${str(k.nameSuffix)}` })
  if (str(k.namespace)) chips.push({ kind: 'namespace', text: `namespace: ${str(k.namespace)}` })
  for (const i of list(k.images).map(record)) {
    const to = [str(i.newName), str(i.newTag) || str(i.digest)].filter(Boolean).join(' ')
    if (str(i.name)) chips.push({ kind: 'image', text: `images: ${str(i.name)}${to ? ' ' + to : ''}` })
  }
  const labels = { ...record(k.commonLabels) }
  for (const l of list(k.labels).map(record)) Object.assign(labels, record(l.pairs))
  for (const [key, v] of Object.entries(labels)) chips.push({ kind: 'label', text: `${key}: ${str(v)}` })
  const annotations = Object.keys(record(k.commonAnnotations)).length
  if (annotations) chips.push({ kind: 'label', text: `${annotations} ${annotations === 1 ? 'annotation' : 'annotations'}` })
  for (const g of list(k.configMapGenerator).map(record)) if (str(g.name)) chips.push({ kind: 'generator', text: `configMap ${str(g.name)}` })
  for (const g of list(k.secretGenerator).map(record)) if (str(g.name)) chips.push({ kind: 'generator', text: `secret ${str(g.name)}` })
  for (const r of list(k.replicas).map(record)) if (str(r.name)) chips.push({ kind: 'replicas', text: `replicas ${str(r.name)}: ${str(r.count)}` })

  const patches: KustomizeLayer['patches'] = []
  const fileOf = (p: string) => joinPath(dir, p)
  for (const p of list(k.patches).map(record)) {
    const path = str(p.path)
    patches.push({ file: path ? fileOf(path) : undefined, text: path || 'inline patch', target: target(p.target) })
  }
  for (const p of strings(k.patchesStrategicMerge)) {
    const inline = p.includes('\n') || !isFile(p.trim())
    patches.push({ file: inline ? undefined : fileOf(p.trim()), text: inline ? 'inline patch' : p.trim(), target: 'strategic merge' })
  }
  for (const p of list(k.patchesJson6902).map(record)) {
    const path = str(p.path)
    patches.push({ file: path ? fileOf(path) : undefined, text: path || 'inline patch', target: target(p.target) })
  }
  if (patches.length) chips.push({ kind: 'patches', text: `${patches.length} ${patches.length === 1 ? 'patch' : 'patches'}` })
  return { resources: resources.length, chips, patches }
}

/** The layers of the kustomization in `dir`, bases first. */
export async function readLayers(dir: string, load: Load): Promise<KustomizeLayer[]> {
  const out: KustomizeLayer[] = []
  const seen = new Set<string>()
  async function walk(d: string, component: boolean, depth: number) {
    if (seen.has(d) || depth > 12) return
    seen.add(d)
    for (const name of KUSTOMIZATION_NAMES) {
      const file = d ? `${d}/${name}` : name
      let k: Record<string, unknown> | undefined
      try {
        k = await load(file)
      } catch (e) {
        out.push({ dir: d, file, component, base: true, resources: 0, chips: [], patches: [], error: e instanceof Error ? e.message : String(e) })
        return
      }
      if (!k) continue
      const below = [...strings(k.resources), ...strings(k.bases)].filter((r) => !isFile(r) && !isRemote(r))
      const before = out.length
      for (const r of below) {
        const sub = joinPath(d, r)
        if (sub !== undefined) await walk(sub, false, depth + 1)
      }
      for (const r of strings(k.components)) {
        const sub = joinPath(d, r)
        if (sub !== undefined) await walk(sub, true, depth + 1)
      }
      out.push({ dir: d, file, component, base: out.length === before, ...describe(d, record(k)) })
      return
    }
    out.push({ dir: d, component, base: true, resources: 0, chips: [], patches: [] })
  }
  await walk(dir, false, 0)
  return out
}
