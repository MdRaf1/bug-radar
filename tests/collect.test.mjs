import { test } from 'node:test';
import assert from 'node:assert/strict';
import { item, read, run } from './steps.mjs';

const FILE = '1-collect.json';
const reports = ['ada', 'ben', 'cleo', 'dev'].map((name, order) => ({
  project: `sample-${name}/corner-shop`, person: `sample-${name}`, path: `report-${name}.md`, link: `https://github.com/sample-${name}`, order, text: read(`samples/report-${name}.md`),
}));
const clean = files => run(FILE, 'Clean the text', files.map(f => item({ data: f.text })), { before: { 'Pick the report files': files.map(item) } });
const check = (report, bugs) => run(FILE, 'Check the proof', [item({ output: { bugs } })], { before: { 'Clean the text': [item(report)] } });

test('picks reports and leaves out code, logs, plans and FortyGuard\'s own PDFs', () => {
  const blob = path => ({ type: 'blob', size: 5000, path });
  const tree = ['README.md', 'docs/findings.md', 'docs/feedback report.pdf', 'src/app.py', 'run_log.txt', 'TEST_PLAN.md', 'node_modules/x/README.md', 'fortyguard_heat_intelligence.pdf', 'LICENSE.md'].map(blob);
  const project = { full_name: 'a/b', default_branch: 'main', owner: { login: 'a' } };
  const picked = run(FILE, 'Pick the report files', [item({ tree })], { before: { 'One per project': [item(project)] } });
  assert.deepEqual(picked.map(f => f.path), ['README.md', 'docs/findings.md', 'docs/feedback report.pdf']);
  assert.equal(picked[2].download, 'https://raw.githubusercontent.com/a/b/main/docs/feedback%20report.pdf');
});

test('a project that GitHub could not list gives no files and no crash', () => {
  const before = { 'One per project': [item({ full_name: 'a/b', owner: { login: 'a' } })] };
  assert.deepEqual(run(FILE, 'Pick the report files', [item({ error: 'rate limit' })], { before }), []);
});

test('removes email addresses and account ids', () => {
  const [ada] = clean(reports);
  assert.doesNotMatch(ada.text, /ada@example\.com|acc#/);
  assert.match(ada.text, /\[email removed\]/);
  assert.match(ada.text, /\[account id removed\]/);
});

test('cuts a long report into short parts without losing a finding', () => {
  const findings = Array.from({ length: 400 }, (_, i) => `## Finding ${i}\n\nSomething is wrong with page number ${i} of the docs.`);
  const parts = clean([{ ...reports[0], text: findings.join('\n\n') }]);
  assert.ok(parts.length > 1);
  assert.ok(parts.every(part => part.text.length <= 10000));
  const all = parts.map(part => part.text).join('\n');
  for (let i = 0; i < 400; i++) assert.ok(all.includes(`page number ${i} of the docs`), `finding ${i} is missing`);
});

test('keeps a copied sentence', () => {
  const [bug] = check(reports[0], [{ title: 'x', area: 'docs', sentence: 'The docs list five tools, but my client found seven.' }]);
  assert.equal(bug.proven, true);
});

test('when the AI shortened a sentence, saves what the report really says', () => {
  const [bug] = check(reports[0], [{ title: 'x', area: 'docs', sentence: "I copied the Quickstart order and got 400 UNKNOWN_SHOP, which isn't explained." }]);
  assert.equal(bug.proven, true);
  assert.equal(bug.sentence, "I copied the Quickstart order exactly and got 400 UNKNOWN_SHOP , which isn't explained");
});

test('drops a bug when its sentence is not in the report', () => {
  const made = ['The dashboard crashes every time I open the invoice page on my phone.', 'Everything works perfectly.', '', undefined];
  for (const sentence of made) assert.equal(check(reports[0], [{ title: 'x', sentence }])[0].proven, false, String(sentence));
});

test('sets security findings aside even when the AI did not notice', () => {
  const sentence = "With my own session cookie I could open another customer's order page.";
  const [bug] = check(reports[2], [{ title: 'Order pages can be opened', area: 'dashboard', sentence, security: false }]);
  assert.equal(bug.security, true);
});

const found = (...titles) => titles.map((title, i) => item({ title, person: `p${i}`, security: false }));
const number = (bugs, output) => run(FILE, 'Number the bugs', [item({ output })], { before: { 'Keep proven bugs': bugs, 'Known bugs': [item({ key: 'B01' }), item({ key: 'B09' })] } });

test('matches known bugs, groups new ones and counts on from the last number', () => {
  const rows = number(found('a', 'b', 'c', 'd'), { groups: [{ bug: 'B01', title: 'known', numbers: [1] }, { bug: 'new', title: 'shared', numbers: [2, 3] }], notABug: [], security: [] });
  assert.deepEqual(rows.map(r => [r.title, r.bugKey, r.isNew]), [['a', 'B01', false], ['b', 'B10', true], ['c', 'B10', false], ['d', 'B11', true]]);
});

test('ignores numbers and bugs that the AI made up', () => {
  const rows = number(found('a', 'b'), { groups: [{ bug: 'B77', title: 'x', numbers: [1, 1, 99] }, { bug: 'new', title: 'y', numbers: [1] }], notABug: [2, 50], security: [] });
  assert.deepEqual(rows.map(r => [r.title, r.bugKey]), [['a', 'B10']]);
});

test('one security report keeps its whole group off the public list', () => {
  const rows = number(found('a', 'b', 'c'), { groups: [{ bug: 'new', title: 'x', numbers: [1, 2] }], notABug: [], security: [2] });
  assert.deepEqual(rows.map(r => [r.title, r.security]), [['a', true], ['b', true], ['c', false]]);
});

test('a project only counts as read when every part got an answer', () => {
  const before = {
    'At most 10 at a time': ['a/done', 'b/half', 'c/blocked', 'd/empty'].map(full_name => item({ full_name })),
    'List the files': [item({ tree: [] }), item({ tree: [] }), item({ error: 'rate limit' }), item({ tree: [] })],
    'Clean the text': ['a/done', 'b/half', 'b/half'].map(project => item({ project })),
  };
  const finished = run(FILE, 'Which projects are finished?', [item({}), item({})], { before });
  assert.deepEqual(finished.map(p => p.project), ['a/done', 'd/empty']);
});
