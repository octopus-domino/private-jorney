import { useEffect, useRef, useState } from 'react';
import { LegalMarkdown } from './LegalMarkdown';
import './journeyLegal.css';

const draftPreview = import.meta.env.DEV && import.meta.env.VITE_LEGAL_DRAFT_PREVIEW === 'true';
const api = import.meta.env.VITE_LEGAL_API_BASE;
const enabled = import.meta.env.VITE_LEGAL_ENABLED === 'true' && Boolean(api);
const product = 'PRIVATE_JOURNEY';
const termsType = 'JOURNEY_TERMS_OF_USE';
const commercialType = 'JOURNEY_COMMERCIAL_TERMS';
const prefix = 'codoc:journey:legal:independent:';
const acceptanceKey = prefix + 'accepted-terms';
type LegalType = typeof termsType | typeof commercialType;
interface Edition {
  version: {
    product: typeof product;
    type: LegalType;
    id: string;
    version: string;
    locale: string;
    contentHash: string;
    status: 'PUBLISHED';
    publishedAt: string;
    effectiveAt: string;
    requiresAcceptance: boolean;
  };
  content: string;
}

function readCached(type: LegalType): Edition | undefined {
  try {
    const raw = localStorage.getItem(prefix + type);
    return raw ? JSON.parse(raw) as Edition : undefined;
  } catch { return undefined; }
}

function readAcceptance(): string | null {
  try { return localStorage.getItem(acceptanceKey); } catch { return null; }
}

async function verified(type: LegalType, edition?: Edition) {
  const version = edition?.version;
  if (!version || version.product !== product || version.type !== type || version.status !== 'PUBLISHED'
    || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(version.id)
    || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,39}$/u.test(version.version)
    || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/u.test(version.locale)
    || typeof version.requiresAcceptance !== 'boolean'
    || (type !== termsType && version.requiresAcceptance)
    || !/(?:Z|[+-]\d\d:\d\d)$/u.test(version.publishedAt)
    || !/(?:Z|[+-]\d\d:\d\d)$/u.test(version.effectiveAt)
    || typeof edition?.content !== 'string' || !edition.content.endsWith('\n') || !globalThis.crypto?.subtle
    || /\{\{|<!--|\r|\ufeff|\0|Проект — не вступил в силу/u.test(edition.content)) return false;
  const published = Date.parse(version.publishedAt);
  const effective = Date.parse(version.effectiveAt);
  if (!(published <= effective && effective <= Date.now())) return false;
  const bytes = new TextEncoder().encode(edition.content);
  if (bytes.length > 200_000) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') === version.contentHash;
}

class WithdrawnEdition extends Error {}

async function retrieve(type: LegalType, signal: AbortSignal): Promise<Edition> {
  const cached = readCached(type);
  if (!navigator.onLine && cached && await verified(type, cached)) return cached;
  try {
    const response = await fetch(`${api}/api/legal/documents/${type}?locale=ru`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]), credentials: 'omit',
    });
    if (response.status === 404 || response.status === 410) {
      try { localStorage.removeItem(prefix + type); } catch { /* Optional cache. */ }
      throw new WithdrawnEdition('Edition unavailable');
    }
    if (!response.ok) throw new Error('Document request failed');
    const edition = await response.json() as Edition;
    if (!await verified(type, edition)) throw new WithdrawnEdition('Invalid document');
    try { localStorage.setItem(prefix + type, JSON.stringify(edition)); } catch { /* Optional cache. */ }
    return edition;
  } catch (error) {
    if (!(error instanceof WithdrawnEdition) && !signal.aborted && cached && await verified(type, cached)) return cached;
    throw error;
  }
}

export function JourneyLegal() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<LegalType>();
  const [edition, setEdition] = useState<Edition>();
  const [preview, setPreview] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [accepted, setAccepted] = useState(readAcceptance);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    if (!type) return;
    const controller = new AbortController();
    const onFailure = () => { if (!controller.signal.aborted) setFailed(true); };
    if (import.meta.env.DEV && draftPreview) {
      const heading = type === termsType ? 'Тестовое соглашение Journey' : 'Тестовая страница Journey';
      setPreview(`# ${heading}\n\nCODOC_SYNTHETIC_JOURNEY_PREVIEW\n`);
    } else {
      void retrieve(type, controller.signal).then(result => {
        if (!controller.signal.aborted) setEdition(result);
      }, onFailure);
    }
    return () => controller.abort();
  }, [type]);

  if ((!draftPreview && !enabled) || window.top !== window.self) return null;
  const version = edition?.version;
  const presentation = type === termsType && version?.requiresAcceptance
    ? JSON.stringify([product, version.id, version.version, version.locale, version.contentHash])
    : undefined;
  const locale = version?.locale ?? 'ru';
  const language = new Intl.DisplayNames(['ru'], { type: 'language' }).of(locale);
  const text = preview ?? edition?.content;

  function accept() {
    if (!presentation || presentation === accepted) return;
    try {
      localStorage.setItem(acceptanceKey, presentation);
      setAccepted(presentation);
      setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }

  function show(next: LegalType) {
    setSaveFailed(false);
    setFailed(false);
    setEdition(undefined);
    setPreview(undefined);
    setType(next);
    dialog.current?.showModal();
  }
  return <div className="journey-legal-links">
    <button className="journey-link" onClick={() => show(termsType)}>Условия использования</button>
    <button className="journey-link" onClick={() => show(commercialType)}>Коммерческая лицензия</button>
    <dialog className="journey-legal-dialog" ref={dialog} onClose={() => setType(undefined)} aria-labelledby="journey-legal-heading">
      <form method="dialog"><button className="journey-link" autoFocus>Закрыть</button></form>
      <h2 id="journey-legal-heading">{type === commercialType ? 'Коммерческие условия' : 'Условия использования'} — Private Journey</h2>
      {draftPreview && <p><strong>Проект — не вступил в силу</strong></p>}
      {failed && <p role="alert">Документ недоступен.</p>}
      {!text && !failed && <p role="status">Загрузка…</p>}
      {text && <article lang={locale}>
        <p>Язык документа: {language}{version && ` · Редакция ${version.version}`}</p>
        <div className="journey-legal-text"><LegalMarkdown text={text} /></div>
      </article>}
      {presentation && (presentation === accepted
        ? <p role="status">Эта редакция принята на этом устройстве.</p>
        : <button type="button" className="journey-button" onClick={accept}>Принять условия использования</button>)}
      {saveFailed && <p role="alert">Не удалось сохранить подтверждение на этом устройстве.</p>}
    </dialog>
  </div>;
}
