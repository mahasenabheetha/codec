// Kubernetes resource quantities as numbers, so requests and limits can
// be drawn as bars: CPU in cores ("250m", "0.5", "2"), memory in bytes
// ("256Mi", "1G", "512e6"). Anything else, or nothing ("—"), has none.

const binary: Record<string, number> = { Ki: 2 ** 10, Mi: 2 ** 20, Gi: 2 ** 30, Ti: 2 ** 40, Pi: 2 ** 50, Ei: 2 ** 60 }
const decimal: Record<string, number> = { n: 1e-9, u: 1e-6, m: 1e-3, '': 1, k: 1e3, M: 1e6, G: 1e9, T: 1e12, P: 1e15, E: 1e18 }

/** A quantity in its base unit (cores, bytes). */
export function quantity(s: string | undefined): number | undefined {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(Ki|Mi|Gi|Ti|Pi|Ei|[numkMGTPE]?)\s*$/.exec(s ?? '')
  if (!m) return undefined
  const n = Number(m[1])
  const f = binary[m[2]] ?? decimal[m[2]]
  return Number.isFinite(n) && f !== undefined ? n * f : undefined
}

/** Each quantity as a share (0 to 1) of the largest of them; 0 for one
 *  that isn't a quantity. */
export function shares(values: (string | undefined)[]): number[] {
  const nums = values.map((v) => quantity(v) ?? 0)
  const top = Math.max(0, ...nums)
  return nums.map((n) => (top > 0 ? Math.max(0, n) / top : 0))
}
