import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextHeaderState } from './headerScroll.js'

const scroll = (positions, keepVisible) => positions.reduce(
  (state, y) => nextHeaderState(state, y, keepVisible),
  { hidden: false, anchor: 0 },
)

test('the header hides when scrolling down and returns when scrolling up', () => {
  assert.equal(scroll([200, 400]).hidden, true)
  assert.equal(scroll([200, 400, 380]).hidden, false)
  assert.equal(scroll([200, 400, 380, 500]).hidden, true)
})

test('small movements change nothing, but slow scrolling adds up', () => {
  assert.equal(scroll([400, 396]).hidden, true)
  assert.equal(scroll([400, 396, 391]).hidden, false)
})

test('the header always shows near the top or while it is in use', () => {
  assert.equal(scroll([400, 100]).hidden, false)
  assert.equal(scroll([50]).hidden, false)
  assert.equal(scroll([200, 400], true).hidden, false)
})
