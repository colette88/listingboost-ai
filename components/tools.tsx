'use client';
import { useRef, useState, type ReactNode } from 'react';
import {
  acceptFinding,
  audit,
  campaign,
  characters,
  checks,
  fieldIssues,
  keywordGroups,
  keywordReport,
  listing,
  marketingChannels,
  platforms,
  readiness,
  readinessChoices,
  suggestKeywords,
  tools,
  uniquePhrases,
  verifiedReferences,
  type Document,
  type Draft,
  type Field,
  type Keyword,
  type Marketing,
  type Platform,
  type Product,
  type Readiness,
  type Tool,
} from '../lib/workspace';

export type Transfer = { platform?: Platform; keywords?: string[]; source?: string };
type Props = {
  tool: Tool;
  product: Product;
  approved?: Document;
  position?: string;
  keywords: Keyword[];
  transfer?: Transfer;
  demo: boolean;
  ai: boolean;
  onDraft: (draft: Draft) => void;
  onGo: (tool: Tool, transfer?: Transfer) => void;
  saveKeywords: (items: Keyword[]) => void;
  editProduct: () => void;
  notify: (message: string) => void;
  refresh: () => void;
};
const profileFacts = (p: Product) =>
  JSON.stringify({
    name: p.name,
    brand: p.brand,
    type: p.type,
    category: p.category,
    features: p.features,
    specifications: p.specifications,
    dimensions: p.dimensions,
    uses: p.uses,
    benefits: p.benefits,
    audience: p.audience,
    needs: p.needs,
    differentiators: p.differentiators,
    evidence: p.evidence,
    limitations: p.limitations,
    fulfilment: p.fulfilment,
    returns: p.returns,
    voice: p.voice,
  });
const getPlatform = (p: Props) =>
  p.transfer?.platform ?? p.approved?.platform ?? p.product.markets[0] ?? 'General marketplace';
const keywordValues = (p: Props) => p.transfer?.keywords ?? p.keywords.map((k) => k.phrase);
const listingText = (fields: Field[]) => fields.map((f) => f.name + '\n' + f.value).join('\n\n');
function Select({
  label,
  value,
  choices,
  change,
}: {
  label: string;
  value: string;
  choices: readonly string[];
  change: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value)}>
        {choices.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
    </label>
  );
}
function Primary({ children, run }: { children: ReactNode; run: () => void }) {
  return (
    <button className="button primary" type="button" onClick={run}>
      {children}
    </button>
  );
}
function References({ platform }: { platform: Platform }) {
  const refs = verifiedReferences.filter((item) => item.platform === platform);
  return (
    <details className="references">
      <summary>Channel guidance</summary>
      {refs.length ? (
        refs.map((item) => (
          <p key={item.url}>
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.field}
            </a>{' '}
            · {item.scope} {item.limitation} Reviewed {item.verified}.
          </p>
        ))
      ) : (
        <p>
          These fields are general preparation guidance. Confirm category and market requirements
          directly with the platform.
        </p>
      )}
    </details>
  );
}
function Assist({
  kind,
  source,
  context,
  platform,
  language,
  complete,
  refresh,
}: {
  kind: Exclude<Tool, 'readiness'>;
  source: string;
  context: string;
  platform: Platform;
  language: string;
  complete: (fields: Field[]) => void;
  refresh: () => void;
}) {
  const [active, setActive] = useState(false);
  const [status, setStatus] = useState('');
  const pending = useRef<{ signature: string; id: string } | null>(null);
  const tooLong =
    source.length > 12000 ||
    new TextEncoder().encode(JSON.stringify({ source, context, language, platform })).byteLength > 14500;
  async function run() {
    setActive(true);
    setStatus('Preparing a draft…');
    const signature = JSON.stringify([kind, source, context, platform, language]);
    const requestId =
      pending.current?.signature === signature ? pending.current.id : crypto.randomUUID();
    pending.current = { signature, id: requestId };
    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, text: source, context, platform, language, requestId }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (
          [400, 401, 402, 403, 410, 429, 502].includes(response.status) ||
          (response.status === 409 && data.error?.startsWith('Start a new'))
        )
          pending.current = null;
        throw Error(data.error ?? 'AI draft could not be generated.');
      }
      pending.current = null;
      complete(data.fields);
      setStatus('Draft ready for review.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Try again with the same inputs.');
    } finally {
      setActive(false);
      refresh();
    }
  }
  return (
    <div className="ai-controls">
      <button
        className="button"
        disabled={active || tooLong || source.trim().length < 12 || !language.trim()}
        onClick={() => void run()}
      >
        Draft with AI · 1 credit
      </button>
      <small>
        {tooLong
          ? 'Reduce the text before sending an AI request.'
          : 'Sends product facts and drafting inputs to OpenAI. Remove private information before continuing.'}
      </small>
      {status && <p role="status">{status}</p>}
    </div>
  );
}
function Listing(p: Props) {
  const [platform, setPlatform] = useState(getPlatform(p)),
    [length, setLength] = useState('Standard');
  const [selectedTerms, setTerms] = useState(keywordValues(p).join('\n'));
  const keywords = uniquePhrases(
    selectedTerms
      .split(/,|\n/)
      .map((text) => text.trim())
      .filter(Boolean),
  );
  function show(fields: Field[]) {
    p.onDraft({ kind: 'listing', platform, title: platform + ' listing', fields });
  }
  const keywordContext = keywords.length
    ? ' · Include relevant phrases from ' + keywords.join('; ')
    : '';
  const approvedInput = p.transfer?.source
    ? [{ name: 'Product description', value: p.transfer.source }]
    : undefined;
  return (
    <>
      <div className="fields">
        <Select
          label="Target marketplace"
          value={platform}
          choices={platforms}
          change={(value) => setPlatform(value as Platform)}
        />
        <Select
          label="Description length"
          value={length}
          choices={['Concise', 'Standard', 'Detailed']}
          change={setLength}
        />
      </div>
      <p>
        {p.product.type} product · {p.product.voice || 'Neutral'} voice ·{' '}
        {p.product.language || 'English'}
      </p>
      {p.transfer?.source && <p className="notice">Using wording transferred from the audit.</p>}
      <label>
        Selected search phrases
        <textarea
          rows={3}
          maxLength={2500}
          value={selectedTerms}
          onChange={(e) => setTerms(e.target.value)}
        />
      </label>
      <Primary
        run={() => show(listing(p.product, platform, keywords, length, p.position, approvedInput))}
      >
        Build listing draft
      </Primary>
      <References platform={platform} />
      {p.ai && (
        <Assist
          kind="listing"
          source={[profileFacts(p.product), p.transfer?.source, p.position].filter(Boolean).join('\n')}
          context={(length + keywordContext).slice(0, 1500)}
          platform={platform}
          language={p.product.language || 'English'}
          complete={show}
          refresh={p.refresh}
        />
      )}
    </>
  );
}
function Audit(p: Props) {
  const [platform, setPlatform] = useState(getPlatform(p));
  const [source, setSource] = useState(p.transfer?.source ?? p.product.existing);
  const [original, setOriginal] = useState<string>();
  const [revised, setRevised] = useState('');
  const [accepted, setAccepted] = useState<string[]>([]);
  const findings = original === undefined ? [] : audit(p.product, platform, original, p.keywords);
  function run() {
    if (!source.trim()) {
      p.notify('Paste the original listing before running the audit.');
      return;
    }
    setOriginal(source);
    setRevised(source);
    setAccepted([]);
  }
  function makeReport() {
    const fields: Field[] = [
      { name: 'Original listing', value: original ?? '' },
      { name: 'Revised listing', value: revised },
    ];
    findings.forEach((f) =>
      fields.push({
        name: f.priority + ' priority',
        value: [
          f.quote ? 'Source: ' + f.quote : '',
          f.reason,
          f.action,
          f.replacement ? 'Suggested wording: ' + f.replacement : '',
          accepted.includes(f.id) ? 'Accepted in revised copy' : '',
        ]
          .filter(Boolean)
          .join('\n'),
      }),
    );
    p.onDraft({
      kind: 'audit',
      platform,
      title: 'Listing audit and improvement plan',
      fields,
      original,
    });
  }
  return (
    <>
      <Select
        label="Audit marketplace"
        value={platform}
        choices={platforms}
        change={(value) => {
          setPlatform(value as Platform);
          setOriginal(undefined);
        }}
      />
      <label>
        Original listing text
        <textarea
          rows={6}
          maxLength={15000}
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setOriginal(undefined);
          }}
        />
      </label>
      <Primary run={run}>Assess listing</Primary>
      {original !== undefined && (
        <>
          <div className="comparison">
            <div>
              <h3>Original snapshot</h3>
              <pre>{original}</pre>
            </div>
            <label>
              Revised listing
              <textarea
                rows={8}
                maxLength={15000}
                value={revised}
                onChange={(e) => setRevised(e.target.value)}
              />
            </label>
          </div>
          <h3>
            {findings.length
              ? findings.length + ' findings to review'
              : 'No issues matched the deterministic checks'}
          </h3>
          <div className="findings">
            {findings.map((f) => (
              <article key={f.id}>
                <strong>
                  {f.priority} · {f.reason}
                </strong>
                {f.quote && <blockquote>{f.quote}</blockquote>}
                <p>{f.action}</p>
                {f.replacement && <p>Suggested wording · {f.replacement}</p>}
                <div className="actions">
                  {f.replacement && (
                    <button
                      className="button"
                      disabled={accepted.includes(f.id)}
                      onClick={() => {
                        const updated = acceptFinding(original, revised, f);
                        if (updated === null) {
                          p.notify(
                            'This line was already edited. Copy the suggestion manually if it still applies.',
                          );
                          return;
                        }
                        setRevised(updated);
                        setAccepted([...accepted, f.id]);
                      }}
                    >
                      {accepted.includes(f.id) ? 'Accepted' : 'Accept this improvement'}
                    </button>
                  )}
                  <button
                    className="button"
                    onClick={() => p.onGo(f.tool, { platform, source: revised })}
                  >
                    Open {tools.find(([key]) => key === f.tool)?.[1]}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <div className="actions">
            <Primary run={makeReport}>Prepare audit report</Primary>
            <button className="button" onClick={() => p.onGo('listing', { platform, source: revised })}>
              Send revised text to Listing studio
            </button>
          </div>
        </>
      )}
      <References platform={platform} />
      {p.ai && (
        <Assist
          kind="audit"
          source={source}
          context={profileFacts(p.product).slice(0, 1500)}
          platform={platform}
          language={p.product.language || 'English'}
          complete={(fields) =>
            p.onDraft({ kind: 'audit', platform, title: 'AI listing audit', fields, original: source })
          }
          refresh={p.refresh}
        />
      )}
    </>
  );
}
function Keywords(p: Props) {
  const [items, setItems] = useState(p.keywords);
  const [picked, setPicked] = useState<string[]>([]);
  const [source, setSource] = useState(
    p.transfer?.source ??
      (p.approved ? p.approved.fields.map((field) => field.value).join('\n') : p.product.existing),
  );
  const [platform, setPlatform] = useState(getPlatform(p));
  const stats = keywordReport(source, items);
  const change = (id: string, patch: Partial<Keyword>) =>
    setItems(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  const selected = items
    .filter((item) => picked.includes(item.id) && item.phrase.trim())
    .map((item) => item.phrase.trim());
  const tagIssues = fieldIssues(platform, [
    {
      name: 'Marketplace tags',
      value: items
        .filter((item) => item.phrase.trim())
        .map((item) => item.phrase)
        .join('\n'),
    },
  ]);
  return (
    <>
      <p>
        Use suggestions as starting points. Counts below refer only to the pasted text. Add outside
        research with its source.
      </p>
      <div className="actions">
        <Primary
          run={() => {
            const suggestions = suggestKeywords(p.product);
            setItems(suggestions);
            setPicked([]);
          }}
        >
          Suggest keyword groups
        </Primary>
        <button
          className="button"
          disabled={items.length >= 80}
          onClick={() =>
            setItems([
              ...items,
              { id: crypto.randomUUID(), phrase: '', group: 'Secondary', metric: '', source: '' },
            ])
          }
        >
          Add phrase
        </button>
      </div>
      <Select
        label="Tag format"
        value={platform}
        choices={platforms}
        change={(value) => setPlatform(value as Platform)}
      />
      <label>
        Listing text for coverage
        <textarea
          rows={4}
          maxLength={15000}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        />
      </label>
      {stats.map(({ item, count, title, duplicate }, index) => (
        <article className="keyword-row" key={item.id}>
          <div className="fields">
            <label>
              {'Phrase ' + (index + 1)}
              <input
                maxLength={160}
                value={item.phrase}
                onChange={(e) => change(item.id, { phrase: e.target.value })}
              />
            </label>
            <Select
              label="Keyword group"
              value={item.group}
              choices={keywordGroups}
              change={(group) => change(item.id, { group: group as Keyword['group'] })}
            />
            <label>
              Research metric (optional)
              <input
                maxLength={140}
                value={item.metric}
                onChange={(e) => change(item.id, { metric: e.target.value })}
              />
            </label>
            <label>
              Research source (optional)
              <input
                maxLength={200}
                value={item.source}
                onChange={(e) => change(item.id, { source: e.target.value })}
              />
            </label>
          </div>
          <div className="actions">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={picked.includes(item.id)}
                onChange={(e) =>
                  setPicked(
                    e.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id),
                  )
                }
              />{' '}
              Transfer this phrase
            </label>
            <span>
              {characters(item.phrase)} characters · {count} occurrences
              {title ? ' · in opening line' : ''}
              {duplicate ? ' · duplicate' : ''}
            </span>
            <button
              className="button danger"
              onClick={() => setItems(items.filter((row) => row.id !== item.id))}
            >
              Remove phrase {index + 1}
            </button>
          </div>
        </article>
      ))}
      {tagIssues.map((issue) => (
        <p className="alert" key={issue}>
          {issue}
        </p>
      ))}
      <div className="actions">
        <button className="button" onClick={() => p.saveKeywords(items)}>
          Save keyword plan
        </button>
        <button
          className="button"
          disabled={!selected.length}
          onClick={() => p.onGo('listing', { platform, keywords: selected })}
        >
          Transfer selected phrases
        </button>
        <button
          className="button"
          disabled={!items.length}
          onClick={() =>
            p.onDraft({
              kind: 'keywords',
              platform,
              title: 'Keyword plan and coverage',
              fields: stats.slice(0, 38).map(({ item, count, title, duplicate }) => ({
                name: item.group,
                value: [
                  item.phrase,
                  `${count} occurrences`,
                  title ? 'Opening placement' : '',
                  duplicate ? 'Duplicate' : '',
                  item.metric,
                  item.source,
                ]
                  .filter(Boolean)
                  .join(' · '),
              })),
            })
          }
        >
          Prepare keyword export
        </button>
      </div>
      {p.ai && (
        <Assist
          kind="keywords"
          source={profileFacts(p.product)}
          context="Suggest distinct groups and purchase-intent phrases without market metrics."
          platform={platform}
          language={p.product.language || 'English'}
          complete={(fields) =>
            p.onDraft({ kind: 'keywords', platform, title: 'Keyword suggestions for review', fields })
          }
          refresh={p.refresh}
        />
      )}
    </>
  );
}
function Adapter(p: Props) {
  const [left, setLeft] = useState(getPlatform(p));
  const [right, setRight] = useState<Platform>(left === 'Shopify' ? 'Etsy' : 'Shopify');
  const [target, setTarget] = useState<Platform>(right);
  const versions = [left, right].map((platform) => ({
    platform,
    fields: listing(p.product, platform, keywordValues(p), 'Standard', p.position, p.approved?.fields),
  }));
  return (
    <>
      <p>
        {p.approved
          ? 'Source: approved version ' + p.approved.title
          : 'Source: verified product profile. Approve a listing to use its wording as the next source.'}
      </p>
      <div className="fields">
        <Select
          label="First platform"
          value={left}
          choices={platforms}
          change={(value) => setLeft(value as Platform)}
        />
        <Select
          label="Second platform"
          value={right}
          choices={platforms}
          change={(value) => {
            setRight(value as Platform);
            setTarget(value as Platform);
          }}
        />
      </div>
      <div className="comparison">
        {versions.map(({ platform, fields }, index) => (
          <article key={index}>
            <h3>{platform}</h3>
            {fields.slice(0, 11).map((f, i) => (
              <div className="preview-field" key={i}>
                <strong>{f.name}</strong>
                <p>{f.value}</p>
              </div>
            ))}
            {fieldIssues(platform, fields).map((issue) => (
              <p key={issue} className="alert">
                {issue}
              </p>
            ))}
            <button
              className="button primary"
              onClick={() =>
                p.onDraft({ kind: 'adapter', platform, title: platform + ' adapted version', fields })
              }
            >
              Edit {platform} version
            </button>
            <References platform={platform} />
          </article>
        ))}
      </div>
      <p>
        Confirm each channel’s category attributes, variation setup, media, return settings and other
        platform-specific requirements before publishing.
      </p>
      {p.ai && (
        <>
          <Select
            label="AI adaptation target"
            value={target}
            choices={platforms}
            change={(value) => setTarget(value as Platform)}
          />
          <Assist
            kind="adapter"
            source={[profileFacts(p.product), p.approved ? listingText(p.approved.fields) : '']
              .filter(Boolean)
              .join('\n')}
            context="Adapt the existing approved language where applicable."
            platform={target}
            language={p.product.language || 'English'}
            complete={(fields) =>
              p.onDraft({
                kind: 'adapter',
                platform: target,
                title: target + ' AI-assisted version',
                fields,
              })
            }
            refresh={p.refresh}
          />
        </>
      )}
    </>
  );
}
function MarketingPanel(p: Props) {
  const [channel, setChannel] = useState<Marketing>(marketingChannels[0]);
  const [values, setValues] = useState({
    objective: 'Introduce the product',
    audience: p.product.audience,
    voice: p.product.voice || 'Neutral',
    language: p.product.language || 'English',
    length: 'Standard',
    offer: '',
    cta: '',
  });
  const change = (key: keyof typeof values, value: string) => setValues({ ...values, [key]: value });
  const platform = getPlatform(p);
  const templateLanguage = ['English', 'Español'].includes(values.language);
  return (
    <>
      <p>
        {p.approved
          ? 'Uses approved listing ' + p.approved.title + '.'
          : 'Uses the current product profile. You can approve a listing to carry its title into a campaign.'}
      </p>
      <div className="fields">
        <Select
          label="Campaign channel"
          value={channel}
          choices={marketingChannels}
          change={(value) => setChannel(value as Marketing)}
        />
        <Select
          label="Campaign objective"
          value={values.objective}
          choices={[
            'Introduce the product',
            'Explain a use case',
            'Highlight a verified offer',
            'Answer buyer questions',
          ]}
          change={(v) => change('objective', v)}
        />
        <label>
          Audience
          <input
            value={values.audience}
            maxLength={350}
            onChange={(e) => change('audience', e.target.value)}
          />
        </label>
        <Select
          label="Brand voice"
          value={values.voice}
          choices={uniquePhrases([values.voice, 'Neutral', 'Warm', 'Direct'])}
          change={(v) => change('voice', v)}
        />
        <Select
          label="Draft language"
          value={values.language}
          choices={uniquePhrases([
            values.language,
            'English',
            'Español',
            'Português',
            'Français',
            'Deutsch',
          ])}
          change={(v) => change('language', v)}
        />
        <Select
          label="Length"
          value={values.length}
          choices={['Concise', 'Standard', 'Detailed']}
          change={(v) => change('length', v)}
        />
      </div>
      <label>
        Verified offer or promotion
        <input value={values.offer} maxLength={400} onChange={(e) => change('offer', e.target.value)} />
      </label>
      <label>
        Call to action
        <input value={values.cta} maxLength={220} onChange={(e) => change('cta', e.target.value)} />
      </label>
      {templateLanguage ? (
        <Primary
          run={() => {
            if (values.objective === 'Highlight a verified offer' && !values.offer.trim()) {
              p.notify('Enter the verified offer before preparing this campaign.');
              return;
            }
            p.onDraft({
              kind: 'marketing',
              platform,
              title: channel,
              fields: campaign(p.product, channel, values, p.position, p.approved?.fields),
            });
          }}
        >
          Prepare campaign
        </Primary>
      ) : (
        <p>
          Standard campaign templates are available in English and Spanish.{' '}
          {p.ai ? 'Use AI to draft in your selected language.' : 'Choose a supported template language.'}
        </p>
      )}
      {p.ai && (
        <Assist
          kind="marketing"
          source={[profileFacts(p.product), p.position, p.approved ? listingText(p.approved.fields) : '']
            .filter(Boolean)
            .join('\n')}
          context={JSON.stringify({ channel, ...values }).slice(0, 1500)}
          platform={platform}
          language={values.language}
          complete={(fields) =>
            p.onDraft({ kind: 'marketing', platform, title: channel + ' · AI-assisted', fields })
          }
          refresh={p.refresh}
        />
      )}
    </>
  );
}
function Position(p: Props) {
  const { product } = p;
  const platform = getPlatform(p);
  const missing = [
    ['Verified features', product.features],
    ['Verified benefits', product.benefits],
    ['Target audience', product.audience],
    ['Customer needs', product.needs],
    ['Differentiators', product.differentiators],
    ['Supporting evidence', product.evidence],
    ['Fulfilment', product.fulfilment],
    ['Returns', product.returns],
  ].filter(([, value]) => !value);
  const sections: Field[] = [
    {
      name: 'Value proposition',
      value: [product.name, product.audience, product.benefits.split('\n')[0]]
        .filter(Boolean)
        .join(' · '),
    },
    { name: 'Customer need', value: product.needs },
    { name: 'Intended uses', value: product.uses },
    { name: 'Features to map to benefits', value: product.features },
    { name: 'Benefits to support with features', value: product.benefits },
    {
      name: 'Audience and differentiated message',
      value: [product.audience, product.differentiators].filter(Boolean).join('\n'),
    },
    {
      name: 'Evidence and limitations',
      value: [product.evidence, product.limitations].filter(Boolean).join('\n'),
    },
    {
      name: 'Common buyer objections',
      value: [
        [
          product.type === 'Digital'
            ? 'Will the file work with my software?'
            : 'What is it made of and how large is it?',
          product.specifications,
        ],
        ['How will I receive it?', product.fulfilment],
        ['What happens if I want to return it?', product.returns],
      ]
        .map(([q, a]) => q + ' ' + (a || '[Confirm with seller.]'))
        .join('\n'),
    },
    {
      name: 'Messaging hierarchy',
      value:
        'Lead with the product and audience. Explain the primary verified benefit. Support it with product facts and disclose limitations.',
    },
    { name: 'Brand voice', value: product.voice },
    {
      name: 'Missing information checklist',
      value:
        missing.map(([label]) => '□ Confirm ' + label.toLowerCase()).join('\n') ||
        'All listed fields are supplied. Review evidence applicability.',
    },
  ].filter((f) => f.value.trim());
  return (
    <>
      <h3>Verified profile inputs</h3>
      <div className="facts">
        {sections.slice(1, 7).map((f) => (
          <div key={f.name}>
            <strong>{f.name}</strong>
            <p>{f.value}</p>
          </div>
        ))}
      </div>
      <h3>Information to confirm</h3>
      {missing.length ? (
        <ul className="text-list">
          {missing.map(([label]) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      ) : (
        <p>The listed fields are supplied. Confirm their accuracy.</p>
      )}
      <div className="actions">
        <Primary
          run={() =>
            p.onDraft({
              kind: 'positioning',
              platform,
              title: 'Product messaging and evidence',
              fields: sections,
            })
          }
        >
          Prepare messaging summary
        </Primary>
        {!p.demo && (
          <button className="button" onClick={p.editProduct}>
            Edit product facts
          </button>
        )}
      </div>
      {p.ai && (
        <Assist
          kind="positioning"
          source={profileFacts(product)}
          context="Distinguish verified facts and proposed positioning; no competitor research."
          platform={platform}
          language={product.language || 'English'}
          complete={(fields) =>
            p.onDraft({ kind: 'positioning', platform, title: 'Positioning suggestions', fields })
          }
          refresh={p.refresh}
        />
      )}
    </>
  );
}
function ReadinessPanel(p: Props) {
  const [platform, setPlatform] = useState(getPlatform(p));
  const [overrides, setOverrides] = useState<Record<string, Readiness>>({});
  const [image, setImage] = useState('');
  const prepared =
    p.approved?.platform === platform
      ? p.approved.fields
      : listing(p.product, platform, keywordValues(p), 'Standard', p.position);
  const result = readiness(checks(p.product, platform, prepared, p.keywords), overrides);
  const photoPlan =
    p.product.type === 'Digital'
      ? 'Show a sample screen, file contents and a readable example. Avoid private information.'
      : 'Show the full item, materials, scale and actual variations. Use consistent light and avoid misrepresenting colours.';
  const alt = image.trim().replace(/\s+/g, ' ');
  function make() {
    p.onDraft({
      kind: 'readiness',
      platform,
      title: 'Publication readiness report',
      fields: [
        {
          name: 'Readiness score',
          value:
            result.score === null
              ? 'No applicable checks'
              : `${result.score}% · ${result.earned} of ${result.total} weighted points`,
        },
        {
          name: 'Prioritised improvement plan',
          value:
            result.items
              .filter((i) => i.status !== 'Confirmed' && i.status !== 'Not applicable')
              .sort((a, b) => b.weight - a.weight)
              .map(
                (i) =>
                  `${i.weight === 3 ? 'High' : i.weight === 2 ? 'Moderate' : 'Optional'} · ${i.label} · ${i.status}`,
              )
              .join('\n') || 'All applicable checks marked confirmed.',
        },
        {
          name: 'Final review checklist',
          value: result.items.map((i) => i.label + ' · ' + i.status).join('\n'),
        },
        { name: 'Product photography preparation', value: photoPlan },
        ...(alt ? [{ name: 'Draft image alt text', value: alt }] : []),
        {
          name: 'Scope',
          value:
            'Based on supplied facts and self-reported checks. Unknown and Missing score zero. Not applicable is excluded. This is an editorial check.',
        },
        ...verifiedReferences
          .filter((ref) => ref.platform === platform)
          .map((ref) => ({ name: ref.field + ' reference', value: ref.url + ' · ' + ref.scope })),
      ],
    });
  }
  return (
    <>
      <Select
        label="Readiness marketplace"
        value={platform}
        choices={platforms}
        change={(value) => {
          setPlatform(value as Platform);
          setOverrides({});
        }}
      />
      <div className="score">
        <strong>{result.score === null ? 'Unscored' : result.score + '%'}</strong>
        <p>
          {result.earned} of {result.total} weighted points · {result.critical} high priority open
        </p>
      </div>
      <p>
        Confirmed earns the listed weight. Missing and Unknown earn zero. Not applicable is excluded. Use
        these checks to prepare for publication.
      </p>
      <div className="readiness-list">
        {result.items.map((item) => (
          <div key={item.key}>
            <div>
              <strong>{item.label}</strong>
              <small>
                {item.weight === 3
                  ? 'High priority'
                  : item.weight === 2
                    ? 'Moderate priority'
                    : 'Optional'}{' '}
                · {item.weight} point{item.weight === 1 ? '' : 's'}
              </small>
            </div>
            <Select
              label={item.label + ' status'}
              value={item.status}
              choices={readinessChoices}
              change={(v) => setOverrides({ ...overrides, [item.key]: v as Readiness })}
            />
            {item.status !== 'Confirmed' &&
              item.status !== 'Not applicable' &&
              item.tool !== 'readiness' && (
                <button className="button" onClick={() => p.onGo(item.tool, { platform })}>
                  Review in {tools.find(([key]) => key === item.tool)?.[1]}
                </button>
              )}
          </div>
        ))}
      </div>
      <h3>Photography preparation</h3>
      <p>{photoPlan}</p>
      <label>
        What is visible in the image?
        <textarea rows={3} maxLength={350} value={image} onChange={(e) => setImage(e.target.value)} />
      </label>
      {alt && <p className="notice">Suggested alt text from your description · {alt}</p>}
      <Primary run={make}>Prepare readiness report</Primary>
      <References platform={platform} />
    </>
  );
}
export function ToolPanel(props: Props) {
  const title = tools.find(([key]) => key === props.tool)!;
  const Panel = {
    listing: Listing,
    audit: Audit,
    keywords: Keywords,
    adapter: Adapter,
    marketing: MarketingPanel,
    positioning: Position,
    readiness: ReadinessPanel,
  }[props.tool];
  return (
    <section className="panel tool">
      <h2>{title[1]}</h2>
      <p>{title[2]}</p>
      <Panel {...props} />
    </section>
  );
}
