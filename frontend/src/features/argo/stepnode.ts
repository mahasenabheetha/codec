import type { ArgoNode } from '../../lib/api/argo'

/** The workflow's node for a step of a run: its name without a loop's
 *  item or a try ("load-test(3:3)", which the workflow also has when its
 *  items are known), with the same template when several
 *  have that name; else the only kind of step that runs the template (an
 *  exit handler is called onExit in the run). */
export function nodeOf(nodes: ArgoNode[], name: string, template?: string): ArgoNode | undefined {
  const own = (s: string) => s.replace(/\(\d+(:.*)?\)$/, '')
  const named = nodes.filter((n) => n.def && own(n.name) === own(name))
  const runs = (n: ArgoNode) => !!template && (n.template === template || !!n.ref?.endsWith('/' + template))
  return named.find(runs) ?? named[0] ?? nodes.find((n) => n.def && runs(n))
}

/** The same for a step known from a log alone. A pod is named by its
 *  template, so that comes first; a log can name the step instead. */
export const loggedNode = (nodes: ArgoNode[], name: string) => nodeOf(nodes, '', name) ?? nodeOf(nodes, name)
