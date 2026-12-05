'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Download, Printer } from 'lucide-react';
import { demoWorkspace } from '../lib/samples';
import {
  characters,
  checks,
  claimPattern,
  emptyWorkspace,
  exportCSV,
  fieldIssues,
  newProduct,
  platforms,
  productFields,
  productSchema,
  readiness,
  tools,
  workspaceSchema,
  type Document,
  type Draft,
  type Keyword,
  type Product,
  type Tool,
  type Workspace,
} from '../lib/workspace';
import { ToolPanel, type Transfer } from './tools';

type Pricing = { display: string; checkout: string; credits: number };
type Access = {
  signedIn: boolean;
  active: boolean;
  workspaceId?: string;
  remaining: number;
  aiEnabled?: boolean;
};
type Section = Tool | 'dashboard' | 'products' | 'saved';
const nav = [
  ['dashboard', 'Overview'],
  ['products', 'Products'],
  ...tools.map(([id, name]) => [id, name] as const),
  ['saved', 'Saved versions'],
] as const;
const emptyKeywords: Keyword[] = [];
export function WorkspaceApp({
  demo = false,
  initial,
  pricing,
  accessError,
}: {
  demo?: boolean;
  initial?: Tool;
  pricing: Pricing;
  accessError?: string;
}) {
  const [access, setAccess] = useState<Access | null>(null);
  const [loading, setLoading] = useState(!demo);
  const [accessNote, setAccessNote] = useState(
    accessError === 'failed'
      ? 'Whop sign-in was not completed. Try again.'
      : accessError
        ? 'Whop sign-in is unavailable.'
        : '',
  );
  const [state, setState] = useState<Workspace>(demo ? demoWorkspace : emptyWorkspace);
  const [selected, setSelected] = useState(demo ? demoWorkspace.products[0].id : '');
  const [section, setSection] = useState<Section>(initial ?? 'dashboard');
  const [instance, setInstance] = useState(0);
  const [draft, setDraft] = useState<Draft>();
  const [form, setForm] = useState<Product | null>(null);
  const [transfer, setTransfer] = useState<Transfer>();
  const [notice, setNotice] = useState('');
  const storage = useRef({ key: '', raw: null as string | null, blocked: false });
  const fileInput = useRef<HTMLInputElement>(null);
  const product = state.products.find((item) => item.id === selected) ?? state.products[0];
  const docs = state.documents.filter((item) => item.productId === product?.id);
  const keywords =
    state.keywordPlans.find((value) => value.productId === product?.id)?.items ?? emptyKeywords;
  const approved = docs.find(
    (item) => item.approved && (item.kind === 'listing' || item.kind === 'adapter'),
  );
  const position = docs
    .find((item) => item.approved && item.kind === 'positioning')
    ?.fields.find((item) => item.name === 'Value proposition')?.value;
  const latestReadiness = docs.find((item) => item.kind === 'readiness');
  const recommended = product
    ? readiness(
        checks(
          product,
          approved?.platform ?? product.markets[0] ?? 'General marketplace',
          approved?.fields ?? [],
          keywords,
        ),
        {},
      )
    : null;

  async function refresh() {
    try {
      const response = await fetch('/api/access', { cache: 'no-store' });
      const details: Access & { error?: string } = await response.json();
      if (!response.ok) throw Error(details.error ?? 'Purchase verification is unavailable.');
      setAccess(details);
      if (details.signedIn) setAccessNote('');
      if (details.active && details.workspaceId) {
        const key = 'listingboost-pro:v1:' + details.workspaceId;
        if (key !== storage.current.key) {
          storage.current = { key, raw: null, blocked: true };
          setState(emptyWorkspace);
          setSelected('');
          try {
            const raw = window.localStorage.getItem(key);
            storage.current.raw = raw;
            if (raw) setState(workspaceSchema.parse(JSON.parse(raw)));
            storage.current.blocked = false;
          } catch {
            setNotice(
              'Saved data could not be loaded. Export the original data or restore a valid backup from Products.',
            );
          }
        }
      }
    } catch (error) {
      setAccess(null);
      setAccessNote(error instanceof Error ? error.message : 'Account verification is unavailable.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    try {
      // Remove only the two keys created by the former licensing screen.
      window.localStorage.removeItem('lb_license');
      window.localStorage.removeItem('lb_used');
    } catch {
      /* The demo still works when browser storage is disabled. */
    }
    if (demo) return;
    const start = window.setTimeout(() => void refresh(), 0);
    const checks = window.setInterval(() => void refresh(), 60000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(checks);
    };
  }, [demo]);

  function save(next: Workspace, replace = false) {
    if (!workspaceSchema.safeParse(next).success) {
      setNotice('Check field lengths and workspace limits before saving.');
      return false;
    }
    if (!demo)
      try {
        const current = storage.current;
        if (
          !current.key ||
          (!replace && (current.blocked || window.localStorage.getItem(current.key) !== current.raw))
        ) {
          setNotice(
            'Your saved workspace changed or could not be read. Reload or import a backup before saving.',
          );
          return false;
        }
        const raw = JSON.stringify(next);
        if (new Blob([raw]).size > 4500000) {
          setNotice(
            'The workspace reached its storage limit. Export a backup and remove unused drafts.',
          );
          return false;
        }
        window.localStorage.setItem(current.key, raw);
        storage.current = { key: current.key, raw, blocked: false };
      } catch {
        setNotice('Browser storage is unavailable or full.');
        return false;
      }
    setState(next);
    return true;
  }
  function go(next: Section, data?: Transfer) {
    setSection(next);
    setTransfer(data);
    setDraft(undefined);
    setForm(null);
    setNotice('');
    setInstance((value) => value + 1);
  }
  function download(name: string, value: string, contentType: string) {
    const url = URL.createObjectURL(new Blob([value], { type: contentType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Copied.');
    } catch {
      setNotice('Clipboard is unavailable. Select and copy the field text.');
    }
  }
  function saveProduct(event: FormEvent) {
    event.preventDefault();
    const checked = productSchema.safeParse(form);
    if (!checked.success) {
      setNotice(checked.error.issues[0]?.message ?? 'Check the product fields.');
      return;
    }
    const item = checked.data;
    if (
      save({
        ...state,
        products: state.products.some((p) => p.id === item.id)
          ? state.products.map((p) => (p.id === item.id ? item : p))
          : [...state.products, item],
      })
    ) {
      setSelected(item.id);
      setForm(null);
      setNotice('Product saved in this browser.');
    }
  }
  function saveKeywords(values: Keyword[]) {
    if (
      product &&
      save({
        ...state,
        keywordPlans: [
          ...state.keywordPlans.filter((p) => p.productId !== product.id),
          { productId: product.id, items: values },
        ],
      })
    ) {
      setNotice(demo ? 'Sample keyword plan saved for this visit.' : 'Keyword plan saved.');
    }
  }
  async function restore(file?: File) {
    try {
      if (!file) return;
      if (file.size > 5000000) throw Error();
      const parsed = workspaceSchema.parse(JSON.parse(await file.text()));
      if (window.confirm('Replace this browser’s workspace with this backup?') && save(parsed, true)) {
        setSelected(parsed.products[0]?.id ?? '');
        go('dashboard');
        setNotice('Workspace restored.');
      }
    } catch {
      setNotice('Select a valid ListingBoost workspace backup under 5 MB.');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }
  function removeProduct() {
    if (!product || !window.confirm('Delete this product, keyword plan and saved versions?')) return;
    if (
      save({
        ...state,
        products: state.products.filter((p) => p.id !== product.id),
        documents: state.documents.filter((p) => p.productId !== product.id),
        keywordPlans: state.keywordPlans.filter((p) => p.productId !== product.id),
      })
    ) {
      setSelected('');
      setForm(null);
      setNotice('Product deleted.');
    }
  }
  function storeDraft(approve = false) {
    if (!draft || !product) return;
    if (!draft.title.trim() || !draft.fields.some((field) => field.value.trim())) {
      setNotice('Enter a version name and at least one editable field.');
      return;
    }
    if (
      approve &&
      ['listing', 'adapter'].includes(draft.kind) &&
      fieldIssues(draft.platform, draft.fields).some((issue) => !issue.startsWith('Recommendation'))
    ) {
      setNotice('Resolve the verified field limits before approving this listing.');
      return;
    }
    const doc: Document = {
      ...draft,
      id: draft.id ?? crypto.randomUUID(),
      productId: product.id,
      date: draft.date ?? new Date().toISOString(),
      approved: approve || Boolean(draft.approved),
    };
    if (save({ ...state, documents: [doc, ...state.documents.filter((item) => item.id !== doc.id)] })) {
      setDraft(doc);
      setNotice(approve ? 'Version approved for use in other tools.' : 'Version saved.');
    }
  }
  function open(doc: Document) {
    go(doc.kind);
    setDraft(doc);
  }
  function changeDraft(next: Draft) {
    if (draft?.approved) setDraft({ ...next, id: undefined, date: undefined, approved: false });
    else setDraft(next);
  }
  const currentDate = draft?.date ?? new Date().toISOString();
  const exportText =
    product && draft
      ? [
          'ListingBoost Pro',
          product.name,
          draft.title,
          draft.platform,
          currentDate.slice(0, 10),
          demo ? 'Example report' : '',
          ...draft.fields.map((f) => f.name + '\n' + f.value),
          'Review product facts and channel terms before publication.',
        ]
          .filter(Boolean)
          .join('\n\n')
      : '';

  if (!demo && (loading || !access?.active))
    return (
      <main className="container block">
        <div className="panel gate">
          <h1>Seller workspace</h1>
          <p>
            {loading
              ? 'Checking purchase access…'
              : access?.signedIn
                ? 'No eligible purchase was found for this account.'
                : 'Use the Whop account that purchased ListingBoost Pro.'}
          </p>
          {accessNote && <p role="status">{accessNote}</p>}
          {!loading && (
            <div className="actions">
              <a className="button primary" href="/api/access/start">
                Sign in with Whop
              </a>
              <button className="button" onClick={() => void refresh()}>
                Recheck access
              </button>
              {access?.signedIn && (
                <form action="/api/access/logout" method="post">
                  <button className="button">Sign out</button>
                </form>
              )}
              {pricing.checkout && (
                <a className="button" href={pricing.checkout}>
                  Buy through Whop · {pricing.display}
                </a>
              )}
              <Link className="button" href="/demo">
                Free demo
              </Link>
            </div>
          )}
        </div>
      </main>
    );

  return (
    <main className="container workspace">
      <div className="screen-only">
        <div className="workspace-head">
          <div>
            <p className="eyebrow">{demo ? 'Interactive sample workspace' : 'Product workspace'}</p>
            <h1>{product?.name ?? 'Your products'}</h1>
            <p>
              {demo
                ? 'Explore two fictional products. Changes last for this visit.'
                : product
                  ? [product.type, product.category, product.brand].filter(Boolean).join(' · ')
                  : 'Add a profile to reuse product facts across tools.'}
            </p>
          </div>
          <div className="actions">
            {demo ? (
              <Link className="button" href="/#purchase">
                See Pro access <ArrowRight size={16} />
              </Link>
            ) : (
              <>
                <span className="pill">{access?.remaining ?? 0} AI credits</span>
                <form action="/api/access/logout" method="post">
                  <button className="button">Sign out</button>
                </form>
              </>
            )}
          </div>
        </div>
        <div className="workspace-grid">
          <nav className="tool-nav" aria-label="Workspace tools">
            {nav
              .filter(([key]) => !demo || key !== 'products')
              .map(([key, label]) => (
                <button
                  key={key}
                  aria-current={section === key ? 'page' : undefined}
                  onClick={() => go(key)}
                >
                  {label}
                </button>
              ))}
          </nav>
          <div className="work-area">
            {product && (
              <label className="product-switch">
                Current product
                <select
                  value={product.id}
                  onChange={(e) => {
                    setSelected(e.target.value);
                    go(section);
                  }}
                >
                  {state.products.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name} · {p.type}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {notice && (
              <div className="notice" role="status">
                {notice}
              </div>
            )}
            {section === 'dashboard' && (
              <section className="panel">
                <h2>Overview</h2>
                <p>
                  {state.products.length} products · {docs.length} saved versions for this product ·{' '}
                  {keywords.length} planned keywords
                </p>
                {recommended && (
                  <p>
                    {recommended.critical} high-priority checks remain in the current product and
                    approved listing.
                  </p>
                )}
                {latestReadiness && (
                  <button className="button" onClick={() => open(latestReadiness)}>
                    Open latest readiness assessment
                  </button>
                )}
                {!product && (
                  <button
                    className="button primary"
                    onClick={() => {
                      go('products');
                      setForm(newProduct());
                    }}
                  >
                    Create a product
                  </button>
                )}
                <div className="card-grid">
                  {tools.map(([key, label, description]) => (
                    <button className="card" key={key} onClick={() => go(key)}>
                      <strong>{label}</strong>
                      <span>{description}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            {section === 'products' && (
              <section className="panel">
                <h2>Product profiles</h2>
                <p>
                  Saved data stays in this browser. Use a backup to transfer products between devices.
                </p>
                <div className="actions">
                  <button className="button primary" onClick={() => setForm(newProduct())}>
                    New product
                  </button>
                  {product && (
                    <>
                      <button className="button" onClick={() => setForm(product)}>
                        Edit product
                      </button>
                      <button
                        className="button"
                        onClick={() =>
                          setForm({
                            ...product,
                            id: crypto.randomUUID(),
                            name: (product.name + ' copy').slice(0, 120),
                          })
                        }
                      >
                        Duplicate product
                      </button>
                      <button className="button danger" onClick={removeProduct}>
                        Delete product
                      </button>
                    </>
                  )}
                </div>
                {form && (
                  <form onSubmit={saveProduct}>
                    <div className="fields">
                      {Object.entries(productFields).map(([key, label]) => {
                        const field = key as keyof typeof productFields;
                        const update = (value: string | readonly string[]) =>
                          setForm({ ...form, [field]: value });
                        return (
                          <label key={key}>
                            {label}
                            {field === 'type' ? (
                              <select value={form.type} onChange={(e) => update(e.target.value)}>
                                <option>Physical</option>
                                <option>Digital</option>
                              </select>
                            ) : field === 'markets' ? (
                              <select
                                multiple
                                size={4}
                                value={form.markets}
                                onChange={(e) =>
                                  update(Array.from(e.currentTarget.selectedOptions, (o) => o.value))
                                }
                              >
                                {platforms.map((item) => (
                                  <option key={item}>{item}</option>
                                ))}
                              </select>
                            ) : [
                                'name',
                                'brand',
                                'category',
                                'price',
                                'currency',
                                'voice',
                                'language',
                              ].includes(field) ? (
                              <input
                                type="text"
                                value={form[field] as string}
                                required={field === 'name' || field === 'currency'}
                                maxLength={
                                  field === 'currency'
                                    ? 3
                                    : field === 'price'
                                      ? 24
                                      : field === 'language'
                                        ? 60
                                        : 120
                                }
                                onChange={(e) =>
                                  update(
                                    field === 'currency' ? e.target.value.toUpperCase() : e.target.value,
                                  )
                                }
                              />
                            ) : (
                              <textarea
                                rows={3}
                                maxLength={field === 'existing' ? 15000 : 2500}
                                value={form[field] as string}
                                onChange={(e) => update(e.target.value)}
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                    <div className="actions">
                      <button className="button primary">Save product</button>
                      <button type="button" className="button" onClick={() => setForm(null)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                <div className="actions">
                  <button
                    className="button"
                    onClick={() => {
                      try {
                        download(
                          'listingboost-workspace.json',
                          window.localStorage.getItem(storage.current.key) ?? JSON.stringify(state),
                          'application/json',
                        );
                      } catch {
                        setNotice('Could not read browser storage.');
                      }
                    }}
                  >
                    Export workspace
                  </button>
                  <button className="button" onClick={() => fileInput.current?.click()}>
                    Import workspace
                  </button>
                  <input
                    ref={fileInput}
                    hidden
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void restore(e.target.files?.[0])}
                  />
                  <button
                    className="button danger"
                    onClick={() => {
                      if (
                        window.confirm('Delete all ListingBoost Pro workspace data from this browser?')
                      )
                        try {
                          window.localStorage.removeItem(storage.current.key);
                          storage.current.raw = null;
                          storage.current.blocked = false;
                          setState(emptyWorkspace);
                          setSelected('');
                          go('products');
                          setNotice('Local workspace deleted.');
                        } catch {
                          setNotice('Storage could not be cleared.');
                        }
                    }}
                  >
                    Delete local workspace
                  </button>
                </div>
              </section>
            )}
            {section === 'saved' && (
              <section className="panel">
                <h2>Saved versions</h2>
                {!docs.length && <p>Save a draft or approve a version to see it here.</p>}
                {docs.map((item) => (
                  <div className="list-row" key={item.id}>
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.platform} · {item.approved ? 'Approved' : 'Draft'} ·{' '}
                        {item.date.slice(0, 10)}
                      </small>
                    </span>
                    <button className="button" onClick={() => open(item)}>
                      Open
                    </button>
                    <button
                      className="button"
                      onClick={() => {
                        go(item.kind);
                        setDraft({
                          ...item,
                          id: undefined,
                          date: undefined,
                          approved: false,
                          title: (item.title + ' copy').slice(0, 140),
                        });
                      }}
                    >
                      Duplicate
                    </button>
                    <button
                      className="button danger"
                      onClick={() => {
                        if (window.confirm('Delete this saved version?'))
                          save({
                            ...state,
                            documents: state.documents.filter((doc) => doc.id !== item.id),
                          });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </section>
            )}
            {section !== 'dashboard' &&
              section !== 'products' &&
              section !== 'saved' &&
              (product ? (
                <ToolPanel
                  key={instance}
                  tool={section}
                  {...{ product, approved, position, keywords, transfer, demo }}
                  ai={Boolean(access?.aiEnabled)}
                  refresh={() => void refresh()}
                  onDraft={setDraft}
                  onGo={go}
                  saveKeywords={saveKeywords}
                  editProduct={() => {
                    go(demo ? 'positioning' : 'products');
                    if (!demo) setForm(product);
                  }}
                  notify={setNotice}
                />
              ) : (
                <section className="panel">
                  <h2>Choose a product</h2>
                  <p>Create a profile to start this workflow.</p>
                  <button
                    className="button primary"
                    onClick={() => {
                      go('products');
                      setForm(newProduct());
                    }}
                  >
                    Create a product
                  </button>
                </section>
              ))}
            {product && draft && (
              <section className="panel editor">
                <h2>Review and export</h2>
                <p>
                  {draft.platform} ·{' '}
                  {draft.approved
                    ? 'Approved version. Editing creates a new draft.'
                    : 'Editable version'}
                </p>
                <label>
                  Version name
                  <input
                    value={draft.title}
                    maxLength={140}
                    onChange={(e) => changeDraft({ ...draft, title: e.target.value })}
                  />
                </label>
                {draft.original !== undefined && (
                  <details>
                    <summary>Recover original text</summary>
                    <pre>{draft.original}</pre>
                    <button
                      className="button"
                      onClick={() =>
                        changeDraft({
                          ...draft,
                          fields: [
                            ...draft.fields.filter((f) => f.name !== 'Revised listing'),
                            { name: 'Revised listing', value: draft.original ?? '' },
                          ],
                        })
                      }
                    >
                      Restore original to revised field
                    </button>
                  </details>
                )}
                {draft.fields.map((f, i) => (
                  <div className="field-editor" key={i}>
                    <label>
                      {f.name}
                      <textarea
                        value={f.value}
                        rows={f.value.length > 210 ? 6 : 2}
                        maxLength={20000}
                        onChange={(e) =>
                          changeDraft({
                            ...draft,
                            fields: draft.fields.map((item, index) =>
                              index === i ? { ...item, value: e.target.value } : item,
                            ),
                          })
                        }
                      />
                    </label>
                    <div>
                      <small>{characters(f.value)} characters</small>
                      <button
                        className="button"
                        aria-label={'Copy ' + f.name}
                        onClick={() => void copy(f.value)}
                      >
                        Copy field
                      </button>
                    </div>
                  </div>
                ))}
                {['listing', 'adapter', 'marketing'].includes(draft.kind) &&
                  draft.fields.some((field) => claimPattern.test(field.value)) && (
                    <p className="alert">
                      Review any performance, safety, environmental or certification claim against
                      specific evidence before publishing.
                    </p>
                  )}
                {['listing', 'adapter'].includes(draft.kind) &&
                  fieldIssues(draft.platform, draft.fields).map((issue) => (
                    <p className="alert" key={issue}>
                      {issue}
                    </p>
                  ))}
                <div className="actions">
                  <button className="button primary" onClick={() => storeDraft()}>
                    Save version
                  </button>
                  {['listing', 'adapter', 'positioning'].includes(draft.kind) && !draft.approved && (
                    <button className="button" onClick={() => storeDraft(true)}>
                      Approve version
                    </button>
                  )}
                  <button className="button" onClick={() => void copy(exportText)}>
                    Copy all
                  </button>
                  <button
                    className="button"
                    onClick={() => download('listingboost-document.txt', exportText, 'text/plain')}
                  >
                    <Download size={15} /> Text
                  </button>
                  <button
                    className="button"
                    onClick={() =>
                      download(
                        'listingboost-fields.csv',
                        exportCSV(product.name, draft),
                        'text/csv;charset=utf-8',
                      )
                    }
                  >
                    CSV
                  </button>
                  <button className="button" onClick={() => window.print()}>
                    <Printer size={15} /> Print / PDF
                  </button>
                </div>
                <small>
                  CSV is a generic document export. Review marketplace import instructions separately.
                </small>
              </section>
            )}
          </div>
        </div>
      </div>
      {product && draft && (
        <article className="print-only">
          <p>ListingBoost Pro · {demo ? 'Sample report' : 'Product workspace'}</p>
          <h1>{draft.title}</h1>
          <p>
            {product.name} · {draft.platform} · {currentDate.slice(0, 10)}
          </p>
          {draft.fields.map((f, i) => (
            <section key={i}>
              <h2>{f.name}</h2>
              <p>{f.value}</p>
            </section>
          ))}
          <p>Review product facts and channel terms before publishing.</p>
        </article>
      )}
    </main>
  );
}
