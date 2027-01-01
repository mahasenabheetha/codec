// Boxes in a graph: each holds what is in it, and nothing else.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxHead, layoutGraph } from './graphlayout.ts'

const node = (id, box) => ({ id, label: id, box })
const edge = (from, to, more) => ({ from, to, ...more })
const sides = (p) => ({ l: p.x - p.w / 2, r: p.x + p.w / 2, t: p.y - p.h / 2, b: p.y + p.h / 2 })
const within = (a, b, head = 0) => a.l >= b.l && a.r <= b.r && a.t >= b.t + head && a.b <= b.b
const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t

test('a box holds its nodes and boxes, under its name, and no others', () => {
  const nodes = [node('a'), node('b1', 'b'), node('b2', 'b'), node('c1', 'c'), node('z')]
  const boxes = [{ id: 'b', label: 'b' }, { id: 'c', label: 'c', box: 'b' }]
  const g = layoutGraph(nodes, [edge('a', 'b'), edge('b1', 'b2'), edge('b2', 'c'), edge('b', 'z')], boxes)
  const at = (id) => sides(g.pos.get(id) ?? g.boxes.get(id))
  for (const id of ['b1', 'b2', 'c']) assert.ok(within(at(id), at('b'), boxHead), id)
  assert.ok(within(at('c1'), at('c'), boxHead))
  for (const id of ['a', 'z']) assert.ok(apart(at(id), at('b')), id)
  assert.ok(apart(at('b1'), at('b2')) && apart(at('b2'), at('c')))
  assert.ok(at('a').r < at('b').l && at('b').r < at('z').l) // left to right, a box too
  assert.ok(within(at('b'), { l: 0, t: 0, r: g.w, b: g.h }))
})

test('an edge inside a box moves with it; one across boxes is not drawn', () => {
  const g = layoutGraph([node('a'), node('b1', 'b'), node('b2', 'b')], [edge('a', 'b'), edge('b1', 'b2'), edge('a', 'b2')], [{ id: 'b', label: 'b' }])
  const start = g.paths[1].d.match(/^M([\d.]+),([\d.]+)/).slice(1).map(Number)
  const b1 = sides(g.pos.get('b1'))
  assert.ok(Math.abs(start[0] - b1.r) < 1 && start[1] >= b1.t && start[1] <= b1.b)
  assert.equal(g.paths[2].d, '')
})

test('a hidden edge only says what comes after', () => {
  const g = layoutGraph([node('a'), node('b')], [edge('a', 'b', { hidden: true })])
  assert.ok(g.pos.get('a').x < g.pos.get('b').x)
  assert.equal(g.paths[0].d, '')
})

test('a box is wide enough for its name and what it says', () => {
  const g = layoutGraph([node('x', 'b')], [], [{ id: 'b', label: 'a-group-with-a-long-name', room: '285 of 285, 12 failed' }])
  assert.ok(g.boxes.get('b').w > 300)
  assert.equal(g.pos.get('x').x, g.boxes.get('b').x) // in its middle
})

test('a box drawn by its owner gets the size it asks for, under its name', () => {
  const g = layoutGraph([node('a'), node('z')], [edge('a', 'b'), edge('b', 'z')], [{ id: 'b', label: 'b', size: { w: 400, h: 120 } }])
  const b = g.boxes.get('b')
  assert.deepEqual([b.w, b.h], [400, 120 + boxHead])
  assert.ok(sides(g.pos.get('a')).r < sides(b).l && sides(b).r < sides(g.pos.get('z')).l)
})

test('a graph with nothing in it has no size', () => {
  const g = layoutGraph([], [])
  assert.deepEqual([g.w, g.h], [0, 0])
})
