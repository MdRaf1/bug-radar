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

test('keeps a finding at the very end of a long report', () => {
  const parts = clean([{ ...reports[0], text: `${'word '.repeat(2000)}\n# Finding\nThe refund button never works.` }]);
  assert.ok(parts.some(part => part.text.includes('The refund button never works.')));
});

test('keeps a copied sentence', () => {
  const [bug] = check(reports[0], [{ title: 'x', area: 'docs', sentence: 'The docs list five tools, but my client found seven.' }]);
  assert.equal(bug.proven, true);
});

test('when the AI shortened a sentence, saves what the report really says', () => {
  const [bug] = check(reports[0], [{ title: 'x', area: 'docs', sentence: "I copied the Quickstart order and got 400 UNKNOWN_SHOP, which isn't explained." }]);
  assert.equal(bug.proven, true);
  assert.equal(bug.sentence, "I copied the Quickstart order exactly and got 400 UNKNOWN_SHOP, which isn't explained");
});

test('a sentence with another amount is no proof, and signs stay with their numbers', () => {
  const report = text => ({ ...reports[0], text });
  const sentence = 'The invoice charged 4250 dollars.';
  assert.equal(check(report('The invoice charged 42.50 dollars.'), [{ title: 'Invoice', sentence }])[0].proven, false);
  assert.equal(check(report('On Monday the invoice charged 42.50 dollars to my card.'), [{ title: 'Invoice', sentence: 'On Monday the invoice charged 4250 dollars to my card.' }])[0].proven, false);
  assert.equal(check(report('It said: `-5` degrees and **100%** humidity for `/v1/status`.'), [{ title: 'x', sentence: '5 degrees and 100 humidity for v1 status' }])[0].sentence, '-5 degrees and 100% humidity for /v1/status.');
});

test('a sentence that was turned around is no proof', () => {
  const proven = (text, sentence) => check({ ...reports[0], text }, [{ title: 'Refund', sentence }])[0].proven;
  assert.equal(proven('The refund button always works after editing an order.', 'The refund button never works after editing an order.'), false);
  assert.equal(proven('The refund button does not break after editing an order.', 'The refund button does break after editing an order.'), false);
  assert.equal(proven("The refund button doesn't break after editing an order.", 'The refund button break after editing an order.'), false);
});

test('a copied sentence in another script is proof too', () => {
  const sentence = 'تحذف صفحة الطلب العنوان كلما حفظت الملاحظات';
  const [bug] = check({ ...reports[0], text: `Notes from Dubai.\n\n${sentence}. Then it loads again.` }, [{ title: 'Saving notes erases the address', sentence }]);
  assert.deepEqual([bug.proven, bug.sentence], [true, `${sentence}.`]);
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

test('a number that comes back as text is still the same report', () => {
  const rows = number(found('a', 'b'), { groups: [{ bug: 'new', title: 'x', numbers: ['1'] }, null], notABug: ['2'], security: null });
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

test('a project with a failed download is read again next time, and a file that never opens is noted as skipped', () => {
  const file = (project, isPdf, path = 'report.md') => item({ project, isPdf, path });
  const before = {
    'At most 10 at a time': ['a/ok', 'b/timeout', 'c/gone', 'd/pdf', 'e/broken'].map(full_name => item({ full_name })),
    'List the files': Array(5).fill(item({ tree: [] })),
    'Pick the report files': [file('a/ok', false), file('b/timeout', false), file('d/pdf', true), file('b/timeout', false), file('c/gone', false, 'old.md'), file('e/broken', true, 'scan.pdf')],
    'Download the text': [item({ data: 'x' }), item({ data: 'x' }), item({ error: 'timeout' }), item({ error: { message: '404 - "404: Not Found"', status: 404 } })],
    'Download the PDF': [item({ error: { message: '500 - "down"', stack: 'at axios.cjs:404:12', status: 500 } }), item({})],
    'Read the PDF': [item({ error: 'no binary file' }), item({ error: 'Invalid PDF structure' })],
    'Clean the text': [item({ project: 'a/ok' }), item({ project: 'b/timeout' })],
  };
  const finished = run(FILE, 'Which projects are finished?', [item({}), item({})], { before });
  assert.deepEqual(finished.map(p => [p.project, p.skipped]), [['a/ok', ''], ['c/gone', 'old.md'], ['e/broken', 'scan.pdf']]);
});
