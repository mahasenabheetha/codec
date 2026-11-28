// Format strings cut into parts, as the Formats tab colours them: npm test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatParts } from './formatParts.ts'

const kinds = (lang, s) => formatParts(lang, s).filter((t) => t.part).map((t) => t.part)

test('the same shape has the same parts in every language', () => {
  const want = ['year', 'month', 'day', 'hour', 'minute', 'second', 'zone']
  assert.deepEqual(kinds('go', '2006-01-02T15:04:05Z07:00'), want)
  assert.deepEqual(kinds('java', "yyyy-MM-dd'T'HH:mm:ssXXX"), want)
  assert.deepEqual(kinds('python', '%Y-%m-%dT%H:%M:%S%:z'), want)
  assert.deepEqual(kinds('dotnet', "yyyy-MM-dd'T'HH:mm:sszzz"), want)
})

test('fractions of a second', () => {
  const want = ['year', 'month', 'day', 'hour', 'minute', 'second', 'fraction', 'zone']
  assert.deepEqual(kinds('go', '2006-01-02T15:04:05.000Z07:00'), want)
  assert.deepEqual(kinds('java', "yyyy-MM-dd'T'HH:mm:ss.SSSXXX"), want)
  assert.deepEqual(kinds('dotnet', "yyyy-MM-dd'T'HH:mm:ss.fffzzz"), want)
})

test('Go reads its longest reference first', () => {
  assert.deepEqual(kinds('go', 'Mon, 02 Jan 2006 15:04:05 -0700'), ['weekday', 'day', 'month', 'year', 'hour', 'minute', 'second', 'zone'])
})

test('literal text stays together', () => {
  assert.deepEqual(formatParts('java', "HH'h'mm").map((t) => t.text), ['HH', "'h'", 'mm'])
})

test('.NET ddd is the weekday, dd the day', () => {
  assert.deepEqual(formatParts('dotnet', 'ddd, dd').map((t) => t.part), ['weekday', undefined, 'day'])
})

test('code is left as it is', () => {
  assert.deepEqual(formatParts('js', 'date.toISOString()'), [{ text: 'date.toISOString()' }])
  assert.deepEqual(formatParts('go', 'http.TimeFormat (on a UTC time)'), [{ text: 'http.TimeFormat (on a UTC time)' }])
  assert.deepEqual(formatParts('java', 'DateTimeFormatter.RFC_1123_DATE_TIME'), [{ text: 'DateTimeFormatter.RFC_1123_DATE_TIME' }])
  assert.deepEqual(formatParts('dotnet', 'R'), [{ text: 'R' }])
})
