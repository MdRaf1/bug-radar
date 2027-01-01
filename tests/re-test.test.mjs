import { test } from 'node:test';
import assert from 'node:assert/strict';
import { item, run } from './steps.mjs';

const FILE = '3-re-test.json';
const KEYS = ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07', 'B08', 'B09'];
const pages = {
  quickstart: 'payload =  { \n    "area":  { "name": "Lower Manhattan" \n     } ,\n    "granularity": 100\n } \n\nresponse = requests.post(url)',
  'create-heatmap': '(default earliest date 2019-01-01)',
  limitations: '(default earliest date  2019-01-01 ). API Basic API Premium API Startup Monthly credits 1,000,000 5,000,000 1,000,000',
  'heat-intelligence': 'Temperature value in degrees Fahrenheit. Date for the supplied Celsius temperature.',
  'mcp-quickstart': 'The registry contains 14 tools.',
  'mcp-tools': 'The registry contains 14 tools.',
  'mcp-troubleshooting': 'The catalog includes nine tools.',
};
const crash = [500, '{"error":true,"message":"Something went wrong"}'];
const stream = result => `event: message\r\ndata: ${JSON.stringify({ jsonrpc: '2.0', result })}\r\n\r\n`;
const balance = (plan_type, available_credits) => [200, stream({ content: [{ type: 'text', text: JSON.stringify({ ok: true, result: { tool: 'credit_balance', value: { available_credits } }, trace: { plan_type } }) }] })];
const open = {
  'wrong date format': crash, 'missing start time': crash, 'range over 31 days': crash, 'route over 200 km': crash,
  'date in 2020': [400, '{"error":true,"message":"is before the earliest supported date (2021-01-01).","code":"NO_COVERAGE"}'],
  'unknown activity': [403, '{"detail":{"code":"ACTIVITY_UNAVAILABLE"}}'],
  'no key': [401, '{"error":true,"details":{"message":"missing key"},"hint":""}'],
  'openapi file': [404, '{"detail":"Not Found"}'],
  'mcp without a key': [401, undefined],
  'mcp tools': [200, stream({ tools: Array(11).fill({}) })],
  'mcp balance': balance('premium', 1000000),
  'quickstart example': [400, '{"error":true,"message":"outside","code":"OUT_OF_COVERAGE"}'],
};
const clear = '{"error":{"code":"X","message":"clear"}}';
const fixed = {
  'wrong date format': [422, clear], 'missing start time': [422, clear], 'range over 31 days': [422, clear], 'route over 200 km': [400, clear],
  'date in 2020': [400, '{"error":{"code":"X","message":"before the earliest supported date (2021-01-01)"}}'],
  'unknown activity': [404, clear], 'no key': [401, clear],
  'openapi file': [200, '{"openapi":"3.1.0","paths":{"/v1/heatmap":{}}}'], 'mcp without a key': [401, '{"error":"Send your key as a bearer token"}'],
  'mcp tools': open['mcp tools'], 'mcp balance': balance('startup', 1000000), 'quickstart example': [200, '{"error":false,"data":{"activity_id":"11111111-2222-4333-8444-555555555555"}}'],
};
const fixedPages = {
  ...pages, 'create-heatmap': '(default earliest date 2021-01-01)', limitations: pages.limitations.replace('2019', '2021'),
  'heat-intelligence': 'Temperature value in degrees Fahrenheit.', 'mcp-troubleshooting': 'The catalog includes 14 tools.',
  'mcp-tools': 'The registry contains 14 tools. The server returns only tools allowed by the current subscription.',
};

function night(answers, docs = pages, was = {}) {
  const before = {
    'Cut out the pages': Object.entries(docs).map(([page, text]) => item({ page, text })),
    'Known bugs': KEYS.map(key => item({ key, status: 'Not tested yet', evidence: null, checkedAt: null, changedAt: null, ...was[key] })),
  };
  const requests = run(FILE, 'Prepare the requests', before['Cut out the pages'], { before });
  before['Prepare the requests'] = requests.map(item);
  const input = requests.map(r => item(answers[r.name] ? { statusCode: answers[r.name][0], data: answers[r.name][1] } : { error: 'no answer' }));
  const results = Object.fromEntries(run(FILE, 'Compare', input, { before }).map(r => [r.key, r]));
  return { requests, results, statuses: KEYS.map(key => results[key].status) };
}

test('sees every bug that is still there', () => {
  const { statuses, results } = night(open);
  assert.deepEqual(statuses, ['Partly fixed', ...Array(8).fill('Still open')]);
  assert.match(results.B01.evidence, /say 14 tools\. Troubleshooting says 9\. With our key, the server lists 11\./);
  assert.equal(results.B04.evidence, 'All four wrong requests got 500: wrong date format, missing start time, range over 31 days and route over 200 km.');
  assert.equal(results.B06.evidence, 'The account says Premium with 1,000,000 credits. The docs give Premium 5,000,000 a month.');
});

test('sees every bug that got fixed, and marks it as changed', () => {
  const first = night(open);
  const { statuses, results } = night(fixed, fixedPages, first.results);
  assert.deepEqual(statuses, KEYS.map(() => 'Fixed'));
  assert.ok(KEYS.every(key => results[key].changedAt));
});

test('one fix out of four counts as partly fixed', () => {
  const { status, evidence } = night({ ...open, 'missing start time': [422, clear] }).results.B04;
  assert.equal(status, 'Partly fixed');
  assert.equal(evidence, 'Wrong date format: 500. Missing start time: 422. Range over 31 days: 500. Route over 200 km: 500.');
});

// Each of these once came out as "Fixed".
const closed = '{"error":"unavailable"}';
const words = '{"error":"Bad input"}';
const notProof = [
  ['B01', "the docs agree with each other, but not with the server", {}, { 'mcp-troubleshooting': 'The catalog includes 14 tools.' }],
  ['B02', 'an error mentions an older activity', { 'quickstart example': [200, '{"error":true,"code":"OUT_OF_COVERAGE","last_success":{"activity_id":"old-job-123"}}'] }],
  ['B05', 'the API says which date is unsupported', { 'date in 2020': [400, '{"message":"Unsupported date (2019-01-01). Earliest supported date (2021-01-01)."}'] }],
  ['B06', 'an outage shows an older balance', { 'mcp balance': [503, '{"error":"unavailable","cached":{"plan_type":"premium","available_credits":5000000}}'] }],
  ['B07', 'the same field holds a text in one error and a list of fields in another', { 'date in 2020': [400, words], 'no key': [401, '{"error":{"message":"Missing key"}}'], 'unknown activity': [404, words], 'range over 31 days': [422, words], 'wrong date format': [422, words] }],
  ['B02', 'the example gets a 200 with an error in it', { 'quickstart example': [200, '{"error":true,"message":"maintenance"}'] }],
  ['B05', "the docs and the API both name a date, but not the same one", { 'date in 2020': [400, '{"error":true,"message":"is before the earliest supported date (2020-08-01)."}'] }],
  ['B07', 'every request hits the same outage', { 'date in 2020': [429, closed], 'no key': [502, closed], 'unknown activity': [503, closed], 'range over 31 days': [504, closed], 'wrong date format': [429, closed] }],
  ['B08', 'the file answers 503', { 'openapi file': [503, '{"openapi":"unavailable","error":"maintenance"}'] }],
  ['B09', 'the 401 only says no', { 'mcp without a key': [401, '{"error":"unauthorized"}'] }],
];
for (const [key, why, answers, docs] of notProof) {
  test(`${key} isn't "Fixed" when ${why}`, () => {
    assert.notEqual(night({ ...open, ...answers }, { ...pages, ...docs }).results[key].status, 'Fixed');
  });
}

test('never quotes a sentence that is not on the page', () => {
  const { status, problem } = night(open, { ...pages, 'heat-intelligence': 'Supply the input in degrees Fahrenheit. Convert any Celsius temperature to Fahrenheit first.' }).results.B03;
  assert.deepEqual([status, problem], ['Not tested yet', 'The page has changed, but it still names both units.']);
});

const refused = [401, '{"error":true,"details":{"message":"Invalid or unknown API key."}}'];
const blank = Object.fromEntries(Object.keys(pages).map(page => [page, '']));
const withoutKey = ['no key', 'openapi file', 'mcp without a key'];
const badNights = {
  'nothing answers and no page opens': [{}, blank],
  'the key has expired': [Object.fromEntries(Object.keys(open).map(name => [name, withoutKey.includes(name) ? open[name] : refused])), pages],
  'every request times out': [Object.fromEntries(Object.keys(open).map(name => [name, [504, '<html>timeout</html>']])), pages],
  'every request hits the rate limit': [Object.fromEntries(Object.keys(open).map(name => [name, [429, '{"error":"slow down"}']])), pages],
};
for (const [name, [answers, docs]] of Object.entries(badNights)) {
  test(`never says "Fixed" when ${name}`, () => {
    const first = night(open);
    const { results, statuses } = night(answers, docs, first.results);
    assert.ok(!statuses.includes('Fixed'), statuses.join());
    for (const key of KEYS) {
      if (results[key].problem) assert.equal(results[key].evidence, first.results[key].evidence, `${key} should keep its last result`);
    }
  });
}

test('sends the Quickstart example exactly as the page writes it, and stops once it works', () => {
  const sent = night(open).requests.find(r => r.name === 'quickstart example');
  assert.deepEqual(JSON.parse(sent.body), { area: { name: 'Lower Manhattan' }, granularity: 100 });
  const later = night(open, pages, { B02: { status: 'Fixed', evidence: 'It worked.' } });
  assert.ok(!later.requests.some(r => r.name === 'quickstart example'));
  assert.deepEqual([later.results.B02.status, later.results.B02.evidence, later.results.B02.problem], ['Fixed', 'It worked.', '']);
});

test('sends at most 12 requests a night, and only to FortyGuard', () => {
  const { requests } = night(open);
  assert.ok(requests.length <= 12);
  assert.ok(requests.every(r => /^https:\/\/(api|tos-mcp\.app)\.fortyguard\.com\//.test(r.url)));
});

test('the page gets one entry per bug, with each person once and the most reported bug first', () => {
  const report = (bugKey, person) => item({ bugKey, person, project: `${person}/x`, link: `https://github.com/${person}`, sentence: 's' });
  const before = {
    'Read the bugs again': ['B01', 'B02', 'B03'].map(key => item({ key, title: key, tested: true })),
    'Who reported what': [report('B01', 'ann'), report('B02', 'ann'), report('B02', 'bob')],
    'Projects already read': ['ann/x', 'ann/y', 'bob/x'].map(project => item({ project })),
  };
  const [{ list }] = run(FILE, 'Build the list', [], { before });
  const { bugs, people, projects } = JSON.parse(list);
  assert.deepEqual(bugs.map(b => [b.key, b.people.length]), [['B02', 2], ['B01', 1]]);
  assert.deepEqual([people, projects], [2, 3]);
});

test('a bug that was listed twice shows once, and each person in it counts once', () => {
  const report = (bugKey, person, sentence) => item({ bugKey, person, project: `${person}/x`, link: `https://github.com/${person}`, sentence });
  const before = {
    'Read the bugs again': [item({ key: 'B10', title: 'kept' }), item({ key: 'B11', title: 'double', sameAs: 'B10' }), item({ key: 'B12', title: 'double of the double', sameAs: 'B11' })],
    'Who reported what': [report('B10', 'ann', 'one'), report('B11', 'ann', 'two'), report('B11', 'bob', 'three'), report('B12', 'cleo', 'four, in job 1dbe125f-0000-486e-8af5-d9f312752fc0')],
    'Projects already read': [item({ project: 'ann/x' }), item({ project: 'bob/x' })],
  };
  const [{ list }] = run(FILE, 'Build the list', [], { before });
  assert.deepEqual(JSON.parse(list).bugs.map(b => [b.title, b.people.map(p => `${p.person}: ${p.sentence}`)]), [['kept', ['ann: one', 'bob: three', 'cleo: four, in job [id removed]']]]);
});

test('follows a long trail of joins to the end, and stops in a circle', () => {
  const keys = Array.from({ length: 15 }, (_, i) => `B${i + 10}`);
  const before = {
    'Read the bugs again': [...keys.map((key, i) => item({ key, title: key, sameAs: keys[i - 1] })), item({ key: 'B90', sameAs: 'B91' }), item({ key: 'B91', sameAs: 'B90' })],
    'Who reported what': ['B24', 'B90'].map(bugKey => item({ bugKey, person: 'ann', project: 'ann/x', link: 'https://github.com/ann', sentence: 's' })),
    'Projects already read': [item({ project: 'ann/x' })],
  };
  const [{ list }] = run(FILE, 'Build the list', [], { before });
  assert.deepEqual(JSON.parse(list).bugs.map(b => [b.key, b.people.length]), [['B10', 1]]);
});

test('a bug that someone marked as Hidden never reaches the page, not even as a double', () => {
  const before = {
    'Read the bugs again': [item({ key: 'B01', title: 'open', status: 'Needs a person' }), item({ key: 'B02', title: 'hidden', status: 'Hidden', sameAs: 'B01' })],
    'Who reported what': ['B01', 'B02'].map(bugKey => item({ bugKey, person: bugKey === 'B01' ? 'ann' : 'hidden-bob', project: 'ann/x', link: 'https://github.com/ann', sentence: 's' })),
    'Projects already read': [item({ project: 'ann/x' })],
  };
  const [{ list }] = run(FILE, 'Build the list', [], { before });
  assert.ok(!list.includes('hidden'));
  assert.equal(JSON.parse(list).bugs.length, 1);
});

test('works before the first Collect run, when the tables are still empty', () => {
  const before = { 'Read the bugs again': [item({ key: 'B01', title: 'B01', tested: true })], 'Who reported what': [item({})], 'Projects already read': [item({})] };
  const [{ list }] = run(FILE, 'Build the list', [], { before });
  const { bugs, people, projects } = JSON.parse(list);
  assert.deepEqual([bugs, people, projects], [[], 0, 0]);
});

// A tiny copy of how the docs site stores its pages: one script, one piece per page.
const site = String.raw`x=[{id:"create-heatmap",title:"Create Heatmap",about:"(default earliest date 2019-01-01)."},{id:"heat-intelligence",about:'Degrees \u00b0F, "Fahrenheit" only'},{id:"routing",about:"Routes"}];
class A{static cmp=d({selectors:[["app-quickstart-content"]],t(){u(1,"h1"),s(2,"Quickstart"),s(3,"It\'s one page."),y(['payload = ',"{",'\n    "granularity": 100\n',"}"])}})}
class B{static cmp=d({selectors:[["app-limitations-content"]],t(){u(1,"td"),s(2,"Monthly credits"),p(),u(3,"td"),s(4,"1,000,000")}})}
class C{static cmp=d({selectors:[["app-mcp-tools-content"]],t(){s(1,"The registry contains "),u(2,"code"),s(3,"14"),p(),s(4," tools")}})}
class D{static cmp=d({selectors:[["app-root"]]})}`;

test('cuts each docs page out of the site, as plain words', () => {
  const pages = Object.fromEntries(run(FILE, 'Cut out the pages', [item({ data: site })]).map(p => [p.page, p.text]));
  assert.match(pages.quickstart, /Quickstart It's one page\. payload =  \{ \n    "granularity": 100\n \}/);
  assert.match(pages.limitations, /Monthly credits 1,000,000/);
  assert.match(pages['mcp-tools'], /contains\s+14\s+tools/);
  assert.match(pages['create-heatmap'], /earliest date 2019-01-01/);
  assert.match(pages['heat-intelligence'], /Degrees °F, "Fahrenheit" only/);
  assert.ok(!/Routes/.test(pages['heat-intelligence']));
  assert.equal(pages['mcp-quickstart'], '');
});

test('gives seven empty pages when the docs site is down', () => {
  const pages = run(FILE, 'Cut out the pages', [item({ error: 'no answer' })]);
  assert.equal(pages.length, 7);
  assert.ok(pages.every(p => p.text === ''));
});
