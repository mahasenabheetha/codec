// Addresses as bits, as the CIDR tab draws them: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addressBits } from './bits.ts'

test('IPv4: four octets of eight bits', () => {
  const g = addressBits('10.0.128.255', 4)
  assert.deepEqual(g.map((x) => x.label), ['10', '0', '128', '255'])
  assert.deepEqual(g.map((x) => x.bits), ['00001010', '00000000', '10000000', '11111111'])
})

test('IPv6: :: expands to eight groups of sixteen bits', () => {
  const g = addressBits('2001:db8::', 6)
  assert.equal(g.length, 8)
  assert.deepEqual(g.map((x) => x.label), ['2001', 'db8', '0', '0', '0', '0', '0', '0'])
  assert.equal(g[1].bits, '0000110110111000')
  assert.equal(addressBits('::1', 6)[7].bits, '0000000000000001')
  assert.equal(addressBits('::', 6).map((x) => x.bits).join(''), '0'.repeat(128))
})

test('IPv6 with an IPv4 tail', () => {
  const g = addressBits('::ffff:10.0.0.1', 6)
  assert.deepEqual(g.slice(5).map((x) => x.label), ['ffff', 'a00', '1'])
})
