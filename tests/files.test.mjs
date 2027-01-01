import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { read, workflow } from './steps.mjs';

const files = readdirSync(new URL('../workflows', import.meta.url));

for (const file of files) {
  test(`${file} has no keys in it and every wire ends somewhere`, () => {
    const text = read(`workflows/${file}`);
    assert.doesNotMatch(text, /"credentials"|github_pat_|ghp_|AIza|Bearer [A-Za-z0-9]{16,}/);
    const { nodes, connections, nodeGroups } = workflow(file);
    const names = new Set(nodes.map(n => n.name));
    const ids = new Set(nodes.map(n => n.id));
    for (const [from, kinds] of Object.entries(connections)) {
      assert.ok(names.has(from), from);
      for (const wire of Object.values(kinds).flat(2)) assert.ok(names.has(wire.node), wire.node);
    }
    for (const group of nodeGroups) for (const id of group.nodeIds) assert.ok(ids.has(id), group.name);
  });
}

test('the page really hides what is marked as hidden', () => {
  assert.match(read('docs/index.html'), /\[hidden\] \{ display: none !important; \}/);
});

test('the page only puts other people\'s words in as plain text', () => {
  assert.doesNotMatch(read('docs/index.html'), /innerHTML|insertAdjacentHTML|document\.write|outerHTML/);
});
