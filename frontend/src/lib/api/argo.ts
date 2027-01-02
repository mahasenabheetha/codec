import { request } from './client'
import type { Range } from './yaml'

export interface ArgoSource {
  file?: string // workspace path; absent for a render
  doc: number
  line: number
  range: Range
}

export interface ArgoTrigger {
  sensor: string
  name: string
  operation?: string
}

export interface ArgoPart {
  text: string
  kind?: 'resolved' | 'runtime' | 'expr' | 'missing' | 'template'
  expr?: string
  note?: string
}

export interface ArgoValue {
  name?: string
  text: string
  state: 'known' | 'runtime' | 'missing' | 'template'
  parts?: ArgoPart[]
  from?: string
  enum?: string[]
  hint?: string
}

export interface ArgoNode {
  id: string
  parent?: string
  name: string
  template?: string
  ref?: string
  type?: string
  group?: number
  inputs: ArgoValue[]
  children?: string[]
  edges?: { from: string; to: string; label?: string }[]
  when?: { value: ArgoValue; result?: 'true' | 'false'; error?: string }
  depends?: string
  loop?: string
  item?: ArgoValue
  continueOn?: string
  image?: string
  action?: string
  daemon?: boolean
  outputs?: string[]
  def?: ArgoSource
  call?: ArgoSource
  error?: string
  note?: string
  body?: ArgoPart[]
  /** templateDefaults' command, for a template that names none. */
  command?: string[]
}

export interface ArgoProblem {
  severity: 'error' | 'warning' | 'info'
  code: string
  message: string
  hint?: string
  node?: string
  source?: ArgoSource
}

export interface ArgoResult {
  workflow: { kind: string; name: string; source: ArgoSource; schedule?: string; via?: ArgoTrigger }
  base?: { kind: string; name: string; source: ArgoSource }
  params: ArgoValue[]
  nodes: ArgoNode[]
  roots: string[]
  problems: ArgoProblem[]
}

export interface ArgoWorkflow {
  key: string
  kind: string
  name: string
  via?: ArgoTrigger
  schedule?: string
  source: ArgoSource
}

export interface ArgoApp {
  kind: 'Application' | 'ApplicationSet'
  name: string
  namespace?: string
  project?: string
  source: ArgoSource
  sources: {
    repoURL?: string
    path?: string
    chart?: string
    revision?: string
    ref?: string
    tool: string
    helm?: { releaseName?: string; valueFiles?: string[]; parameters?: string[]; values?: string }
    local?: { chart: string; values?: string[]; missing?: string[]; match: 'path' | 'name' }
  }[]
  destination: { server?: string; name?: string; namespace?: string }
  sync?: string
  generators?: string[]
}

export interface ArgoAnalysis {
  workflows: ArgoWorkflow[]
  apps: ArgoApp[]
  result: ArgoResult | null
  params: Record<string, string>
  error?: string
}

export interface ArgoScope {
  kind: 'file' | 'text'
  path?: string
  text?: string
  workflow?: string
  params?: Record<string, string>
  paramFile?: string
  overrides?: Record<string, string>
}

export const analyzeArgo = (scope: ArgoScope, signal?: AbortSignal) =>
  request<ArgoAnalysis>('POST', '/api/v2/argo/analyze', scope, signal)

/** A workflow run's status (internal/argo/status.go): its step tree. */
export interface ArgoRun {
  name: string
  namespace?: string
  phase?: string
  startedAt?: string
  finishedAt?: string
  message?: string
  nodes: ArgoRunNode[] // tree order, each after its parent
  flow: ArgoFlow
}

/** The run as steps inside groups and loops (internal/argo/flow.go),
 *  each after its parent, and which sibling waited for which. */
export interface ArgoFlow {
  steps: ArgoFlowStep[]
  links: [string, string][]
  /** Groups don't count and a loop is one step; withItems counts its items. */
  count: { steps: number; withItems: number }
}

export interface ArgoFlowStep {
  id: string
  name: string
  parent?: string
  kind: 'step' | 'group' | 'loop' | 'retry' | 'suspend'
  hook?: 'exit' | 'hook'
  template?: string
  phase?: string
  message?: string
  startedAt?: string
  finishedAt?: string
  cached?: boolean // its result came from the cache; no pod ran
  daemon?: boolean // it kept running while later steps used it
  critical?: boolean // one of the steps that set how long the run took
  tries?: ArgoTry[]
}

export interface ArgoTry {
  id: string
  phase?: string
  startedAt?: string // when its pod was made
  finishedAt?: string
  exitCode?: string
  message?: string
  pod?: string
}

export interface ArgoRunNode {
  id: string
  name: string
  displayName: string
  type: string // Pod, Steps, StepGroup, DAG, TaskGroup, Retry, Skipped, Suspend
  template?: string
  phase?: string // Pending, Running, Succeeded, Failed, Error, Skipped, Omitted
  startedAt?: string
  finishedAt?: string
  message?: string
  exitCode?: string
  pod?: string
  depth: number
}

/** Read `argo get <wf> -o yaml|json` output; 422 when it holds no run,
 *  with a title (what it is) and a detail (what to do) in the body. */
export const readArgoStatus = (text: string, signal?: AbortSignal) =>
  request<ArgoRun>('POST', '/api/v2/argo/status', { text }, signal)
