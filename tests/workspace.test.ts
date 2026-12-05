import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { demoWorkspace } from '../lib/samples';
import {
  acceptFinding,
  audit,
  campaign,
  checks,
  csvCell,
  exportCSV,
  fieldIssues,
  keywordReport,
  listing,
  phraseCount,
  readiness,
  suggestKeywords,
  workspaceSchema,
} from '../lib/workspace';
import { generate, seal, unseal } from '../lib/server';

const [physical, digital] = demoWorkspace.products;
test('listing versions preserve facts and use different fields by channel', () => {
  const etsy = listing(physical, 'Etsy', [], 'Detailed');
  const amazon = listing(physical, 'Amazon', [], 'Detailed');
  const shopify = listing(physical, 'Shopify', [], 'Standard');
  const downloaded = listing(digital, 'Etsy', [], 'Concise');
  assert.equal(etsy.find((f) => f.name === 'Title variations')?.value.split('\n').length, 5);
  assert.equal(amazon.find((f) => f.name === 'Benefit bullets')?.value.split('\n').length, 5);
  assert.match(etsy.find((f) => f.name === 'Materials and variations')?.value ?? '', /120 gsm/);
  assert.ok(shopify.some((f) => f.name === 'Search page title'));
  assert.ok(downloaded.some((f) => f.name === 'Files and software' && f.value.includes('XLSX')));
  assert.ok(!downloaded.some((f) => /Linen/.test(f.value)));
  const adapted = listing(physical, 'eBay', [], 'Standard', undefined, [
    { name: 'Product description', value: 'Approved original description' },
  ]);
  assert.match(
    adapted.find((f) => f.name === 'Product description')?.value ?? '',
    /^Approved original description/,
  );
  assert.equal(
    fieldIssues('Etsy', [
      { name: 'Listing title', value: 'x'.repeat(141) },
      { name: 'Marketplace tags', value: 'a'.repeat(21) },
    ]).length,
    2,
  );
  assert.ok(
    fieldIssues('Shopify', [{ name: 'Meta description', value: 'a'.repeat(161) }])[0].startsWith(
      'Recommendation',
    ),
  );
});
test('audit accepts a single targeted change and preserves the source', () => {
  const source = physical.existing;
  const findings = audit(physical, 'Etsy', source, []);
  const claim = findings.find((f) => f.quote.startsWith('Guaranteed'))!;
  const revised = acceptFinding(source, source, claim);
  assert.ok(revised);
  assert.match(source, /Guaranteed/);
  assert.doesNotMatch(revised, /Guaranteed/);
  assert.equal(revised.split('\n')[0], source.split('\n')[0]);
  assert.equal(acceptFinding(source, revised, claim), null);
});
test('keyword coverage handles accents, boundaries, punctuation and duplicates', () => {
  assert.equal(phraseCount('Café-cups · café cups · decafé cups', 'CAFÉ cups'), 2);
  const [key] = suggestKeywords(physical);
  const results = keywordReport(physical.name, [
    key,
    { ...key, id: randomUUID(), phrase: key.phrase.toUpperCase() },
  ]);
  assert.equal(results[0].count, 1);
  assert.equal(results[1].duplicate, true);
  assert.equal(results[0].title, true);
});
test('readiness separates zero, unknown and not applicable with an explained denominator', () => {
  const rows = checks(physical, 'Etsy', [], []);
  const status = readiness(rows, { identity: 'Unknown', title: 'Not applicable' });
  assert.ok(status.critical > 0);
  assert.equal(status.items.find((i) => i.key === 'identity')?.status, 'Unknown');
  assert.equal(
    status.total,
    rows
      .filter(([key, , value]) => key !== 'title' && value !== 'Not applicable')
      .reduce((sum, [, , , weight]) => sum + weight, 0),
  );
  assert.equal(
    readiness(rows, Object.fromEntries(rows.map(([key]) => [key, 'Not applicable']))).score,
    null,
  );
});
test('campaign uses approved title and avoids invented incentives', () => {
  const fields = campaign(
    physical,
    'Pinterest pin',
    {
      objective: 'Explain a use case',
      audience: 'Design students',
      voice: 'Warm',
      language: 'English',
      length: 'Standard',
      offer: '',
      cta: 'See the layouts',
    },
    undefined,
    [{ name: 'Listing title', value: 'Approved linen planner' }],
  );
  assert.equal(fields[0].value, 'Approved linen planner');
  assert.match(fields[1].value, /Weekly planning/);
  assert.doesNotMatch(fields[1].value, /discount|limited time/i);
});
test('backup rejects invalid ownership links and CSV neutralises formula prefixes', () => {
  assert.ok(workspaceSchema.safeParse(demoWorkspace).success);
  const doc = {
    id: randomUUID(),
    productId: randomUUID(),
    kind: 'listing' as const,
    platform: 'Etsy' as const,
    title: 'Text',
    date: new Date().toISOString(),
    approved: false,
    fields: [
      { name: 'Listing title', value: ' =WEBSERVICE("test")' },
      { name: 'Description', value: 'A, B\nC' },
    ],
  };
  assert.ok(!workspaceSchema.safeParse({ ...demoWorkspace, documents: [doc] }).success);
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  for (const value of ['=TEST()', ' +test', '\ttext', '@formula', '－test'])
    assert.ok(csvCell(value).startsWith('"\''));
  assert.match(exportCSV('Product', doc), /"Description","A, B\nC"\r\n/);
});
test('AI rejects malformed generations and unverifiable audit quotations', async (t) => {
  process.env.OPENAI_API_KEY = 'fixture-only';
  const payload = {
    kind: 'listing' as const,
    requestId: randomUUID(),
    text: 'Linen cover and undated weekly pages',
    context: '',
    language: 'English',
    platform: 'Etsy' as const,
  };
  const fixture = {
    titles: ['A', 'B', 'C', 'D', 'E'],
    bullets: ['A', 'B', 'C', 'D', 'E'],
    description: 'Details',
    keywords: ['planner'],
    extras: [],
  };
  const reply = (data: unknown) =>
    Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(data) } }] });
  const mock = t.mock.method(globalThis, 'fetch', async (_url: unknown, init: RequestInit) => {
    assert.equal(JSON.parse(String(init.body)).max_completion_tokens, 2400);
    return reply(fixture);
  });
  assert.equal(JSON.parse(await generate(payload))[1].value.split('\n').length, 5);
  mock.mock.mockImplementation(async () => reply({ ...fixture, bullets: ['only one'] }));
  await assert.rejects(generate(payload));
  mock.mock.mockImplementation(async () =>
    reply({
      summary: 'Review',
      findings: [
        {
          quote: 'invented quote',
          priority: 'high',
          concern: 'check',
          action: 'review',
          replacement: '',
        },
      ],
    }),
  );
  await assert.rejects(generate({ ...payload, kind: 'audit' }), /quoted passage/);
  process.env.SESSION_SECRET = 'local fixture length thirty two characters plus';
  assert.equal(unseal(seal('fixture draft')), 'fixture draft');
});
