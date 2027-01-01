import { test } from 'node:test';
import assert from 'node:assert/strict';
import { item, run } from './steps.mjs';

const FILE = '2-join-doubles.json';
const bugs = [
  { key: 'B01', tested: true }, { key: 'B02', tested: true }, { key: 'B10' }, { key: 'B9' }, { key: 'B11' },
  { key: 'B12', sameAs: 'B10' }, { key: 'B13', status: 'Hidden' },
].map(item);
const join = (...sets) => run(FILE, 'Check the answer', [item({ output: { doubles: sets.map(keys => ({ keys })) } })], { before: { 'Read the bugs': bugs } });

test('keeps the oldest bug of a set', () => {
  assert.deepEqual(join(['B11', 'B10', 'B9']), [{ key: 'B10', sameAs: 'B9' }, { key: 'B11', sameAs: 'B9' }]);
});

test('always keeps the bug that has a nightly test', () => {
  assert.deepEqual(join(['B9', 'B02']), [{ key: 'B9', sameAs: 'B02' }]);
});

test('never joins two bugs that both have a nightly test', () => {
  assert.deepEqual(join(['B01', 'B02', 'B10']), []);
});

test('ignores made-up numbers, hidden bugs, bugs that are already joined, and sets of one', () => {
  assert.deepEqual(join(['B10', 'B77'], ['B10', 'B13'], ['B12', 'B11'], ['B9']), []);
});

test('uses each bug once, and copes with an empty answer', () => {
  assert.deepEqual(join(['B9', 'B10'], ['B10', 'B11']), [{ key: 'B10', sameAs: 'B9' }]);
  assert.deepEqual(run(FILE, 'Check the answer', [item({})], { before: { 'Read the bugs': bugs } }), []);
  assert.deepEqual(run(FILE, 'Check the answer', [item({ output: { doubles: [null, { keys: 'B9' }, { keys: ['B9', 'B10'] }] } })], { before: { 'Read the bugs': bugs } }), [{ key: 'B10', sameAs: 'B9' }]);
});
