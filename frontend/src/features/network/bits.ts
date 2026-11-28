// An address as its bits, in groups: four octets for IPv4, eight 16-bit
// groups for IPv6 (with :: expanded and a trailing IPv4 part read as two).

export interface BitGroup {
  /** The group as written: 10, or db8. */
  label: string
  bits: string
}

export function addressBits(addr: string, version: 4 | 6): BitGroup[] {
  if (version === 4) {
    return addr.split('.').map((o) => ({ label: o, bits: Number(o).toString(2).padStart(8, '0') }))
  }
  let a = addr.toLowerCase().replace(/%.*$/, '')
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a)
  if (v4) {
    const [, p, q, r, s] = v4.map(Number)
    a = a.slice(0, v4.index) + ((p << 8) | q).toString(16) + ':' + ((r << 8) | s).toString(16)
  }
  const [head, tail] = a.includes('::') ? a.split('::') : [a, undefined]
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
  return groups.map((g) => ({ label: g.replace(/^0+(?=.)/, ''), bits: parseInt(g || '0', 16).toString(2).padStart(16, '0') }))
}
