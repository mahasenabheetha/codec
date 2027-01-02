import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeText, readText } from './readtext.ts'

const text = 'name: café\r\nphase: Failed\r\n'
const utf16 = (s, big) => {
  const out = big ? [0xfe, 0xff] : [0xff, 0xfe]
  for (let i = 0; i < s.length; i++) {
    const u = s.charCodeAt(i)
    out.push(...(big ? [u >> 8, u & 255] : [u & 255, u >> 8]))
  }
  return new Uint8Array(out)
}

test('what PowerShell and editors write reads the same', () => {
  const utf8 = new TextEncoder().encode(text)
  assert.equal(decodeText(utf8), text)
  assert.equal(decodeText(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])), text)
  assert.equal(decodeText(utf16(text, false)), text)
  assert.equal(decodeText(utf16(text, true)), text)
  assert.equal(decodeText(new Uint8Array()), '')
})

test('from a file', async () => {
  assert.equal(await readText(new Blob([utf16(text, false)])), text)
})
