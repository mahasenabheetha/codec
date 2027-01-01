// Telling a run's status from a log when a file is opened or dropped in
// the Log viewer, which takes both. Pure.

/** Enough of a file to tell by. */
export const headSize = 64 << 10

/** Whether a text is an Argo resource as `argo get` or `kubectl get`
 *  prints one: it begins as a Kubernetes object and is Argo's. Not only
 *  runs: a template given by mistake is told so, not read as a log. */
export function isArgoText(head: string): boolean {
  const yaml = /^\s*(?:(?:---|#.*)\s*\n\s*)*(?:apiVersion|kind|metadata|items|status)\s*:/
  const json = /^\s*\{\s*"(?:apiVersion|kind|metadata|items|status)"\s*:/
  if (!yaml.test(head) && !json.test(head)) return false
  return /argoproj\.io|"?compressedNodes"?\s*:/.test(head) || (/"?nodes"?\s*:\s*[{\n]/.test(head) && /"?(?:templateName|boundaryID)"?\s*:/.test(head))
}
