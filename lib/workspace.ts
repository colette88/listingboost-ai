import { z } from 'zod';

export const platforms = [
  'Etsy',
  'Amazon',
  'Shopify',
  'eBay',
  'WooCommerce',
  'Independent store',
  'General marketplace',
] as const;
export type Platform = (typeof platforms)[number];
export const tools = [
  ['listing', 'Listing studio', 'Build an editable listing from verified product facts.'],
  ['audit', 'Listing audit', 'Compare the original and accept individual improvements.'],
  ['keywords', 'Keyword studio', 'Plan search phrases and check coverage.'],
  ['adapter', 'Platform adapter', 'Prepare channel-specific versions side by side.'],
  ['marketing', 'Marketing studio', 'Turn approved product details into campaign copy.'],
  ['positioning', 'Product positioning', 'Clarify the audience, evidence and value proposition.'],
  ['readiness', 'Publication readiness', 'Run pre-publication checks and prioritise fixes.'],
] as const;
export type Tool = (typeof tools)[number][0];
export const productFields = {
  name: 'Product name',
  brand: 'Brand name',
  category: 'Product category',
  type: 'Product type',
  features: 'Verified features',
  specifications: 'Materials or technical specifications',
  dimensions: 'Dimensions and variations',
  uses: 'Intended uses',
  benefits: 'Verified benefits',
  audience: 'Target audience',
  needs: 'Customer needs',
  differentiators: 'Verified differentiators',
  price: 'Price',
  currency: 'Currency code',
  existing: 'Existing listing content',
  markets: 'Target marketplaces',
  voice: 'Brand voice',
  language: 'Preferred language',
  evidence: 'Verified certifications or evidence',
  limitations: 'Product limitations',
  fulfilment: 'Delivery and fulfilment',
  returns: 'Returns information',
} as const;
const text = (max = 2500) => z.string().trim().max(max);
export const productSchema = z.object({
  id: z.uuid(),
  name: text(120).min(1),
  brand: text(120),
  category: text(120),
  type: z.enum(['Physical', 'Digital']),
  features: text(),
  specifications: text(),
  dimensions: text(),
  uses: text(),
  benefits: text(),
  audience: text(),
  needs: text(),
  differentiators: text(),
  price: text(24).refine(
    (v) => !v || /^\d{1,9}(?:\.\d{1,3})?$/.test(v),
    'Enter a non-negative price without a currency symbol.',
  ),
  currency: z
    .string()
    .refine(
      (v) => Intl.supportedValuesOf('currency').includes(v),
      'Enter a recognised three-letter currency code.',
    ),
  existing: text(15000),
  markets: z.array(z.enum(platforms)).max(platforms.length),
  voice: text(120),
  language: text(60),
  evidence: text(),
  limitations: text(),
  fulfilment: text(),
  returns: text(),
});
export type Product = z.infer<typeof productSchema>;
export function newProduct(): Product {
  return {
    id: crypto.randomUUID(),
    name: '',
    brand: '',
    category: '',
    type: 'Physical',
    features: '',
    specifications: '',
    dimensions: '',
    uses: '',
    benefits: '',
    audience: '',
    needs: '',
    differentiators: '',
    price: '',
    currency: 'USD',
    existing: '',
    markets: [],
    voice: 'Neutral',
    language: 'English',
    evidence: '',
    limitations: '',
    fulfilment: '',
    returns: '',
  };
}

export const keywordGroups = [
  'Primary',
  'Secondary',
  'Long-tail',
  'Buyer intent',
  'Attribute',
  'Audience',
  'Occasion',
  'Alternative',
] as const;
const keywordSchema = z.object({
  id: z.uuid(),
  phrase: text(160).min(1),
  group: z.enum(keywordGroups),
  metric: text(140),
  source: text(200),
});
export type Keyword = z.infer<typeof keywordSchema>;
const fieldSchema = z.object({ name: text(100).min(1), value: z.string().max(20000) });
export type Field = z.infer<typeof fieldSchema>;
export const documentSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  kind: z.enum(tools.map(([id]) => id)),
  platform: z.enum(platforms),
  title: text(140).min(1),
  date: z.iso.datetime(),
  approved: z.boolean(),
  fields: z.array(fieldSchema).min(1).max(40),
  original: z.string().max(15000).optional(),
});
export type Document = z.infer<typeof documentSchema>;
export type Draft = Omit<Document, 'id' | 'productId' | 'date' | 'approved'> &
  Partial<Pick<Document, 'id' | 'date' | 'approved'>>;
export const workspaceSchema = z
  .object({
    version: z.literal(1),
    products: z.array(productSchema).max(80),
    documents: z.array(documentSchema).max(220),
    keywordPlans: z
      .array(z.object({ productId: z.uuid(), items: z.array(keywordSchema).max(80) }))
      .max(80),
  })
  .refine((data) => {
    const ids = new Set(data.products.map((p) => p.id));
    return (
      ids.size === data.products.length &&
      new Set(data.documents.map((p) => p.id)).size === data.documents.length &&
      new Set(data.keywordPlans.map((p) => p.productId)).size === data.keywordPlans.length &&
      [...data.documents, ...data.keywordPlans].every((p) => ids.has(p.productId)) &&
      data.keywordPlans.every(
        (plan) => new Set(plan.items.map((item) => item.id)).size === plan.items.length,
      )
    );
  }, 'Workspace has duplicate or disconnected records.');
export type Workspace = z.infer<typeof workspaceSchema>;
export const emptyWorkspace: Workspace = { version: 1, products: [], documents: [], keywordPlans: [] };
export const characters = (text: string) => Array.from(text).length;
const phrases = (value: string) =>
  value
    .split(/\n|;\s*|\s+\|\s+/)
    .map((v) => v.trim())
    .filter(Boolean);
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
export function uniquePhrases(values: string[]) {
  const keys = new Set<string>();
  return values.filter((value) => {
    const key = normalize(value);
    if (!key || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}
export function phraseCount(content: string, phrase: string) {
  const body = normalize(content).split(' '),
    words = normalize(phrase).split(' ');
  if (!words[0]) return 0;
  return body.reduce(
    (count, _, index) => count + Number(words.every((word, offset) => body[index + offset] === word)),
    0,
  );
}
export function keywordReport(content: string, items: Keyword[]) {
  const seen = new Set<string>();
  return items.map((item) => {
    const key = normalize(item.phrase);
    const duplicate = seen.has(key);
    seen.add(key);
    return {
      item,
      duplicate,
      count: phraseCount(content, item.phrase),
      title: phraseCount(content.split('\n')[0] ?? '', item.phrase) > 0,
    };
  });
}
export function suggestKeywords(p: Product): Keyword[] {
  const rows: ReadonlyArray<readonly [(typeof keywordGroups)[number], string]> = [
    ['Primary', p.name],
    ['Secondary', p.category],
    ['Long-tail', p.category && p.uses ? `${p.category} ${phrases(p.uses)[0]}` : ''],
    ['Buyer intent', p.category ? `buy ${p.category}` : ''],
    ...phrases(p.specifications)
      .slice(0, 3)
      .map((v) => ['Attribute', v] as const),
    ['Audience', p.category && p.audience ? `${p.category} ${p.audience}` : ''],
    ...phrases(p.uses)
      .slice(0, 3)
      .map((v) => ['Occasion', v] as const),
    ['Alternative', p.brand && p.category ? `${p.brand} ${p.category}` : ''],
  ];
  const names = uniquePhrases(rows.map(([, phrase]) => phrase)).filter((v) => characters(v) <= 160);
  return names.map((phrase) => ({
    id: crypto.randomUUID(),
    phrase,
    group: rows.find((v) => v[1] === phrase)![0],
    metric: '',
    source: '',
  }));
}

export const verifiedReferences = [
  {
    platform: 'Etsy',
    field: 'Tags',
    url: 'https://help.etsy.com/hc/en-us/articles/360000336307-How-to-Use-Tags-to-Get-Found-in-Search',
    verified: '2026-12-05',
    scope: 'Up to 13 tags per listing, each up to 20 characters.',
    limitation: 'Review allowed characters in Etsy before posting.',
    status: 'Verified',
  },
  {
    platform: 'Etsy',
    field: 'Listing title',
    url: 'https://help.etsy.com/hc/en-us/articles/115015628707-How-to-Create-a-Listing',
    verified: '2026-12-05',
    scope: 'Up to 140 characters per listing title.',
    limitation: 'Applies to the title field in Etsy’s listing editor.',
    status: 'Verified',
  },
  {
    platform: 'Shopify',
    field: 'Search page title and meta description',
    url: 'https://help.shopify.com/en/manual/promoting-marketing/seo/adding-keywords',
    verified: '2026-12-05',
    scope:
      'Search page title up to 70 characters. Shopify recommends 160 characters for the meta description.',
    limitation: 'Applies to search engine listing fields, not the product title.',
    status: 'Verified',
  },
  {
    platform: 'eBay',
    field: 'Listing title',
    url: 'https://developer.ebay.com/Devzone/XML/docs/Reference/eBay/AddItem.html#Request.Item.Title',
    verified: '2026-12-05',
    scope: 'Up to 80 characters for Item.Title in Add, Revise, Relist and Verify calls.',
    limitation:
      'Trading API listing title field; the document distinguishes fields and read operations.',
    status: 'Verified',
  },
] as const;
export function fieldIssues(platform: Platform, fields: Field[]) {
  const issues: string[] = [];
  for (const f of fields) {
    if (platform === 'eBay' && f.name === 'Listing title' && characters(f.value) > 80)
      issues.push('eBay listing titles allow up to 80 characters.');
    if (platform === 'Etsy' && f.name === 'Listing title' && characters(f.value) > 140)
      issues.push('Etsy listing titles allow up to 140 characters.');
    if (platform === 'Shopify' && f.name === 'Search page title' && characters(f.value) > 70)
      issues.push('Shopify search page titles allow up to 70 characters.');
    if (platform === 'Shopify' && f.name === 'Meta description' && characters(f.value) > 160)
      issues.push('Recommendation: Shopify suggests 160 characters for the meta description.');
    if (platform === 'Etsy' && f.name === 'Marketplace tags') {
      const tags = f.value
        .split(/[,\n]/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (tags.length > 13) issues.push('Etsy allows up to 13 tags.');
      tags
        .filter((tag) => characters(tag) > 20)
        .forEach((tag) => issues.push(`Etsy tag “${tag}” exceeds 20 characters.`));
      if (uniquePhrases(tags).length < tags.length)
        issues.push('Remove repeated tags before publishing.');
    }
  }
  return issues;
}
const labels = (lang: string) =>
  lang === 'Español'
    ? { for: 'para', by: 'de', learn: 'Consulta los detalles antes de comprar.', contains: 'Incluye' }
    : {
        for: 'for',
        by: 'by',
        learn: 'Review the details and choose the option that suits your needs.',
        contains: 'Includes',
      };
export function listing(
  p: Product,
  platform: Platform,
  keywords: string[],
  length: string,
  positioning?: string,
  approved?: Field[],
): Field[] {
  const words = labels(p.language);
  const use = phrases(p.uses)[0],
    benefit = phrases(p.benefits)[0];
  const titles = uniquePhrases([
    p.name,
    p.brand ? `${p.name} ${words.by} ${p.brand}` : '',
    use ? `${p.name} · ${use}` : '',
    p.category ? `${p.name} · ${p.category}` : '',
    p.audience ? `${p.name} ${words.for} ${p.audience}` : '',
    benefit ? `${p.name} · ${benefit}` : '',
  ]).slice(0, 5);
  const bullets = uniquePhrases([...phrases(p.benefits), ...phrases(p.features)]).slice(0, 5);
  const approvedDescription = approved?.find((f) => f.name === 'Product description')?.value;
  const intro = [p.name, benefit, p.voice === 'Warm' && p.uses ? use : ''].filter(Boolean).join(' · ');
  const body = [
    approvedDescription || positioning || intro,
    length !== 'Concise' ? p.features : '',
    length === 'Detailed' ? p.uses : '',
    p.limitations,
  ]
    .filter(Boolean)
    .join('\n\n');
  const specs = [p.specifications, p.dimensions].filter(Boolean).join('\n');
  const terms = uniquePhrases(
    keywords.length ? keywords : suggestKeywords(p).map((item) => item.phrase),
  );
  const tags = terms.filter((x) => characters(x) <= 20 && !x.includes(',')).slice(0, 13);
  const urlFields: Field[] = [
    { name: 'Search page title', value: titles[0] ?? '' },
    { name: 'Meta description', value: [p.name, benefit, p.category].filter(Boolean).join(' · ') },
  ];
  const standard: Field[] = [
    {
      name: 'Listing title',
      value: approved?.find((f) => f.name === 'Listing title')?.value || titles[0] || p.name,
    },
    { name: 'Title variations', value: titles.join('\n') },
    { name: 'Short summary', value: intro },
    { name: 'Product description', value: body },
  ];
  const specific: Record<Platform, Field[]> = {
    Etsy: [
      { name: 'Verified benefits', value: bullets.join('\n') },
      { name: 'Marketplace tags', value: tags.join(', ') },
      { name: p.type === 'Digital' ? 'Files and software' : 'Materials and variations', value: specs },
    ],
    Amazon: [
      { name: 'Benefit bullets', value: bullets.join('\n') },
      { name: 'Technical specifications', value: specs },
      { name: 'Search term suggestions', value: terms.join(', ') },
    ],
    Shopify: [
      ...urlFields,
      { name: 'Verified benefits', value: bullets.join('\n') },
      { name: 'Features and specifications', value: [p.features, specs].filter(Boolean).join('\n') },
      { name: 'Call to action', value: words.learn },
    ],
    eBay: [
      { name: 'Item specifics', value: specs },
      { name: 'Condition or compatibility', value: p.limitations },
    ],
    WooCommerce: [
      ...urlFields,
      { name: 'Product attributes', value: specs },
      { name: 'Use and care', value: p.uses },
      { name: 'Call to action', value: words.learn },
    ],
    'Independent store': [
      ...urlFields,
      { name: 'Verified benefits', value: bullets.join('\n') },
      { name: 'Call to action', value: words.learn },
    ],
    'General marketplace': [
      { name: 'Benefit bullets', value: bullets.join('\n') },
      { name: 'Product attributes', value: specs },
    ],
  };
  const practical = [
    { name: 'Fulfilment', value: p.fulfilment },
    { name: 'Returns', value: p.returns },
    {
      name: 'Product FAQ',
      value:
        p.language === 'Español'
          ? [
              ['¿Para quién es?', p.audience],
              ['¿Cómo se entrega?', p.fulfilment],
              ['¿Se aceptan devoluciones?', p.returns],
            ]
              .filter(([, v]) => v)
              .map(([q, v]) => q + ' ' + v)
              .join('\n')
          : [
              ['Who is this for?', p.audience],
              ['How is it delivered?', p.fulfilment],
              ['What are the return terms?', p.returns],
            ]
              .filter(([, v]) => v)
              .map(([q, v]) => q + ' ' + v)
              .join('\n'),
    },
  ];
  return [...standard, ...specific[platform], ...practical].filter((f) => f.value.trim());
}

export const claimPattern =
  /\b(?:guarantee[ds]?|cures?|prevents? disease|FDA[- ]approved|CE[- ]certified|certified|non[- ]toxic|100% (?:safe|effective)|eco[- ]friendly|carbon[- ]neutral|hypoallergenic|best[- ]selling|risk[- ]free)\b/i;
type Finding = {
  id: string;
  priority: 'High' | 'Moderate' | 'Low';
  quote: string;
  reason: string;
  action: string;
  replacement?: string;
  tool: Tool;
  line?: number;
};
export function audit(p: Product, platform: Platform, source: string, keywords: Keyword[]): Finding[] {
  const list: Finding[] = [];
  const add = (finding: Omit<Finding, 'id'>) => list.push({ ...finding, id: String(list.length) });
  const lines = source.split('\n');
  const title = lines[0]?.trim() || '';
  if (!phraseCount(title, p.name))
    add({
      priority: 'Moderate',
      quote: title,
      reason: 'The opening line does not include the exact product name.',
      action: 'Lead with a clear product identifier.',
      replacement: p.name,
      tool: 'listing',
      line: 0,
    });
  for (const issue of fieldIssues(platform, [
    { name: 'Listing title', value: title },
    {
      name: 'Marketplace tags',
      value: lines.find((l) => /^tags:/i.test(l))?.replace(/^tags:\s*/i, '') ?? '',
    },
  ])) {
    add({
      priority: 'High',
      quote: '',
      reason: issue,
      action: issue.toLowerCase().includes('tag')
        ? 'Review tags in the keyword tool.'
        : 'Edit the affected field before publishing.',
      tool: issue.toLowerCase().includes('tag') ? 'keywords' : 'listing',
    });
  }
  lines.forEach((line, index) => {
    if (claimPattern.test(line))
      add({
        priority: 'High',
        quote: line.slice(0, 500),
        reason: p.evidence.trim()
          ? 'Verify that the supplied evidence supports this specific claim.'
          : 'The wording may require supporting evidence.',
        action: 'Validate the claim or replace it with a verified fact.',
        replacement: index === 0 ? p.name : phrases(p.features)[0] || undefined,
        tool: 'positioning',
        line: index,
      });
    if (characters(line) > 400 && index > 0 && list.length < 18)
      add({
        priority: 'Low',
        quote: line.slice(0, 160),
        reason: 'A long paragraph can be difficult to scan.',
        action: 'Separate features, benefits and fulfilment into short sections.',
        tool: 'listing',
      });
  });
  for (const result of keywordReport(source, keywords).slice(0, 20)) {
    if (result.duplicate || result.count > 4 || (result.item.group === 'Primary' && !result.count))
      add({
        priority: 'Moderate',
        quote: result.item.phrase,
        reason: result.duplicate
          ? 'Duplicate keyword in the plan.'
          : result.count > 4
            ? 'Keyword appears more than four times in the supplied text.'
            : 'The planned primary keyword is absent.',
        action:
          'Use relevant terms where they read naturally. Review placement in the title and opening.',
        tool: 'keywords',
      });
  }
  if (!p.differentiators || !phraseCount(source, phrases(p.differentiators)[0] ?? ''))
    add({
      priority: 'Moderate',
      quote: '',
      reason: 'The differentiator is missing or paraphrased.',
      action: 'Confirm the differentiator and choose language appropriate to your audience.',
      tool: 'positioning',
    });
  if (p.benefits && !phrases(p.benefits).some((v) => phraseCount(source, v)))
    add({
      priority: 'Moderate',
      quote: '',
      reason: 'The supplied benefits were not found verbatim.',
      action: 'Check whether the copy explains why a verified feature matters to a buyer.',
      tool: 'listing',
    });
  const statements = source.toLowerCase();
  if (/\bfree shipping\b/.test(statements) && /\bshipping (?:fee|charge|cost)\b/.test(statements))
    add({
      priority: 'High',
      quote: 'free shipping',
      reason: 'The listing may contain conflicting delivery claims.',
      action: 'State the actual cost and scope of any shipping offer.',
      tool: 'listing',
    });
  if (!p.specifications || !p.fulfilment || !p.returns)
    add({
      priority: 'High',
      quote: '',
      reason: 'Product facts, delivery or returns are missing from the source profile.',
      action: 'Complete the relevant fields before publishing.',
      tool: 'readiness',
    });
  if (
    (platform === 'Shopify' || platform === 'Independent store' || platform === 'WooCommerce') &&
    !/\b(?:view|shop|choose|add to|browse|order|learn more)\b/i.test(source)
  )
    add({
      priority: 'Low',
      quote: '',
      reason: 'The listing may lack a clear next step.',
      action: 'Add an appropriate call to action after reviewing the page context.',
      tool: 'listing',
    });
  return list.slice(0, 30);
}
export function acceptFinding(source: string, revised: string, finding: Finding) {
  if (finding.line === undefined || !finding.replacement) return null;
  const lines = revised.split('\n');
  if (lines[finding.line] !== source.split('\n')[finding.line]) return null;
  lines[finding.line] = finding.replacement;
  return lines.join('\n');
}
export const marketingChannels = [
  'Product launch',
  'Instagram caption',
  'Facebook post',
  'Pinterest pin',
  'Short video script',
  'Product demonstration',
  'Promotional email',
  'Email subject lines',
  'Ad headlines',
  'Ad primary text',
  'Seasonal campaign',
  'Collection announcement',
  'Website banner',
  'Product FAQ',
] as const;
export type Marketing = (typeof marketingChannels)[number];
export function campaign(
  p: Product,
  channel: Marketing,
  input: {
    objective: string;
    audience: string;
    voice: string;
    language: string;
    length: string;
    offer: string;
    cta: string;
  },
  positioning?: string,
  approved?: Field[],
): Field[] {
  const words = labels(input.language);
  const headline = approved?.find((f) => f.name === 'Listing title')?.value || p.name;
  const verified = uniquePhrases([p.benefits, p.features, p.uses]).filter(Boolean);
  const variations = uniquePhrases([
    headline,
    p.category ? `${p.name} · ${p.category}` : '',
    p.benefits ? `${p.name} · ${phrases(p.benefits)[0]}` : '',
  ]);
  const target =
    input.audience && input.audience !== p.audience
      ? p.name + ' ' + words.for + ' ' + input.audience
      : '';
  const lead =
    input.objective === 'Explain a use case'
      ? p.uses
      : input.objective === 'Highlight a verified offer'
        ? input.offer
        : input.objective === 'Answer buyer questions'
          ? p.limitations
          : positioning || verified[0];
  const greeting =
    input.voice === 'Warm'
      ? input.language === 'Español'
        ? 'Conoce ' + p.name + '.'
        : 'Meet ' + p.name + '.'
      : '';
  const body = uniquePhrases([
    greeting,
    target,
    lead,
    input.length === 'Detailed' ? verified.slice(1).join('\n') : '',
    input.offer,
    input.cta || words.learn,
  ]).join('\n\n');
  const script =
    input.language === 'Español'
      ? ['Presenta', 'Muestra el uso verificado', 'Cierra con']
      : ['Introduce', 'Show verified use', 'Close with'];
  const fields: Partial<Record<Marketing, Field[]>> = {
    'Email subject lines': [{ name: 'Subject lines', value: variations.join('\n') }],
    'Ad headlines': [{ name: 'Headline variations', value: variations.join('\n') }],
    'Pinterest pin': [
      { name: 'Pin title', value: headline },
      { name: 'Pin description', value: body },
    ],
    'Promotional email': [
      { name: 'Subject line options', value: variations.join('\n') },
      { name: 'Email body', value: body },
    ],
    'Website banner': [
      { name: 'Banner headline', value: headline },
      { name: 'Banner action', value: input.cta || words.learn },
    ],
    'Short video script': [
      {
        name: 'Script',
        value: [
          script[0] + ': ' + headline,
          script[1] + ': ' + (p.uses || '[Confirm use]'),
          script[2] + ': ' + (input.cta || words.learn),
        ].join('\n'),
      },
    ],
    'Product launch': [
      { name: 'Launch headline', value: headline },
      { name: 'Announcement', value: body },
    ],
    'Instagram caption': [{ name: 'Instagram caption', value: [headline, body].join('\n\n') }],
    'Facebook post': [
      { name: 'Facebook post', value: [headline, body, p.limitations].filter(Boolean).join('\n\n') },
    ],
    'Ad primary text': [
      { name: 'Ad primary text', value: body },
      {
        name: 'Alternate angle',
        value: [verified[1] || verified[0], input.cta || words.learn].filter(Boolean).join('\n'),
      },
    ],
    'Seasonal campaign': [
      { name: 'Seasonal campaign', value: [headline, p.uses, body].filter(Boolean).join('\n\n') },
    ],
    'Collection announcement': [
      {
        name: 'Collection announcement',
        value: [headline, p.category, body].filter(Boolean).join('\n\n'),
      },
    ],
    'Product demonstration': [
      {
        name: 'Demonstration script',
        value: [headline, p.features, p.uses, p.limitations, input.cta || words.learn]
          .filter(Boolean)
          .join('\n'),
      },
    ],
    'Product FAQ': listing(
      { ...p, language: input.language },
      'General marketplace',
      [],
      'Standard',
    ).filter((f) => f.name === 'Product FAQ'),
  };
  const result = fields[channel] ?? [
    { name: 'Headline', value: headline },
    { name: 'Campaign copy', value: body },
  ];
  return result.length
    ? result
    : [
        {
          name: 'FAQ preparation',
          value:
            'Confirm audience, fulfilment and returns in the product profile before publishing a FAQ.',
        },
      ];
}
export const readinessChoices = ['Confirmed', 'Missing', 'Unknown', 'Not applicable'] as const;
export type Readiness = (typeof readinessChoices)[number];
export function checks(p: Product, platform: Platform, fields: Field[], keywords: Keyword[]) {
  const title = fields.find((f) => f.name === 'Listing title')?.value ?? '';
  const body = fields.find((f) => f.name === 'Product description')?.value ?? '';
  const summary = fields.map((f) => f.value).join('\n');
  const measured = (condition: boolean): Readiness => (condition ? 'Confirmed' : 'Missing');
  const available = (field: string): Readiness => (field.trim() ? 'Confirmed' : 'Missing');
  return [
    ['identity', 'Product identity', available(p.name), 3, 'listing'],
    ['title', 'Clear title with product name', measured(phraseCount(title, p.name) > 0), 3, 'listing'],
    ['description', 'Structured description', available(body), 3, 'listing'],
    [
      'specs',
      p.type === 'Digital' ? 'File format and compatibility' : 'Materials or specifications',
      available(p.specifications),
      3,
      'positioning',
    ],
    ['price', 'Price and currency', available(p.price), 3, 'positioning'],
    ['delivery', 'Delivery and fulfilment', available(p.fulfilment), 3, 'positioning'],
    ['returns', 'Returns or refund terms', available(p.returns), 2, 'positioning'],
    [
      'variations',
      'Variation or compatibility clarity',
      p.dimensions ? 'Confirmed' : 'Unknown',
      1,
      'positioning',
    ],
    [
      'claims',
      'Claims reviewed against supplied evidence',
      claimPattern.test(summary) && !p.evidence ? 'Missing' : 'Unknown',
      3,
      'audit',
    ],
    [
      'keywords',
      'Primary keyword coverage',
      keywords.length
        ? measured(keywords.some((k) => k.group === 'Primary' && phraseCount(summary, k.phrase) > 0))
        : 'Unknown',
      1,
      'keywords',
    ],
    [
      'duplicates',
      'No duplicate keywords',
      keywords.length
        ? measured(uniquePhrases(keywords.map((k) => k.phrase)).length === keywords.length)
        : 'Not applicable',
      1,
      'keywords',
    ],
    [
      'format',
      'Verified field lengths',
      platform === 'Etsy' || platform === 'Shopify' || platform === 'eBay'
        ? fields.some((f) => f.name === (platform === 'Shopify' ? 'Search page title' : 'Listing title'))
          ? measured(!fieldIssues(platform, fields).some((issue) => !issue.startsWith('Recommendation')))
          : 'Unknown'
        : 'Not applicable',
      2,
      'adapter',
    ],
    ['images', 'Product images prepared', 'Unknown', 2, 'readiness'],
    ['alt', 'Accessible image descriptions reviewed', 'Unknown', 1, 'readiness'],
  ] as const satisfies ReadonlyArray<readonly [string, string, Readiness, number, Tool]>;
}
export function readiness(rows: ReturnType<typeof checks>, overrides: Record<string, Readiness>) {
  const items = rows.map(([key, label, initial, weight, tool]) => ({
    key,
    label,
    status: overrides[key] ?? initial,
    weight,
    tool,
  }));
  const relevant = items.filter((item) => item.status !== 'Not applicable');
  const total = relevant.reduce((sum, item) => sum + item.weight, 0);
  const earned = relevant
    .filter((item) => item.status === 'Confirmed')
    .reduce((sum, item) => sum + item.weight, 0);
  return {
    items,
    total,
    earned,
    score: total ? Math.round((100 * earned) / total) : null,
    critical: relevant.filter((item) => item.status !== 'Confirmed' && item.weight === 3).length,
  };
}
export function csvCell(value: string) {
  const safe = /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function exportCSV(product: string, document: Draft) {
  return (
    '\uFEFF' +
    [
      ['Product', 'Platform', 'Document', 'Field', 'Value'],
      ...document.fields.map((f) => [product, document.platform, document.title, f.name, f.value]),
    ]
      .map((row) => row.map(csvCell).join(','))
      .join('\r\n') +
    '\r\n'
  );
}
