// src/presentation/components/ShareModal.tsx
import { useEffect, useState } from 'react';
import { encodeSharedWalk, type SharedWalk } from '../../shared/integration';
import { useSwipeDismiss } from '../hooks/useSwipeDismiss';

interface ShareModalProps {
  walk: SharedWalk;
  onClose(): void;
  onNote?(poiId: string, note: string): void;
}

export function ShareModal({ walk, onClose, onNote }: ShareModalProps) {
  const sheetRef = useSwipeDismiss<HTMLDivElement>(onClose);
  const [copied, setCopied] = useState(false);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const snapshot = { ...walk, points: walk.points.map((point, index) => ({
    ...point, note: notes[index] === undefined ? point.note : notes[index].trim() || undefined,
    photoReference: includePhotos ? point.photoReference : undefined,
  })) };
  const encoded = encodeSharedWalk(snapshot);
  const importBase = import.meta.env.VITE_IMPORT_BASE_URL as string | undefined;
  const importUrl = new URL(importBase || 'https://www.codoc.site/start/tours');
  importUrl.searchParams.set('walk', encoded);
  const finalUrl = importUrl.href;
  const params = new URLSearchParams(location.search);
  const channel = params.get('channel');
  const embedded = params.get('embed') === 'codoc' && window.parent !== window && channel;
  const complete = walk.route?.legs?.length === walk.points.length - 1 && walk.points.length >= 2;

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(finalUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard может быть недоступен */
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={sheetRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="walk-share-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="walk-share-title">Включить в общий маршрут</h2>
        <p className="modal__hint">
          Прогулка «{walk.title}» готова. Ссылка ниже откроет её в основном продукте —
          там можно объединить с другими прогулками и сгенерировать PDF.
        </p>
        <details>
          <summary>Точки прогулки и заметки</summary>
          <ol>{walk.points.map((point, index) => <li key={index}>
            <label>{point.name || index + 1}
              <input maxLength={500} value={notes[index] ?? point.note ?? ''}
                onChange={event => {
                  const note = event.target.value;
                  setNotes(previous => ({ ...previous, [index]: note }));
                  if (point.poiId) onNote?.(point.poiId, note);
                }} />
            </label>
          </li>)}</ol>
        </details>
        {walk.points.some(point => point.photoReference) && <label>
          <input type="checkbox" checked={includePhotos} onChange={event => setIncludePhotos(event.target.checked)} />
          Включить фотографии, разрешённые для печати
        </label>}
        <div className="modal__link">
          <input type="text" value={finalUrl} readOnly />
          <button type="button" className="btn btn--primary" onClick={copy}>
            {copied ? 'Скопировано' : 'Копировать'}
          </button>
        </div>
        <div className="modal__actions">
          {embedded && <button type="button" className="btn btn--primary" disabled={!complete} onClick={() => {
            window.parent.postMessage({ type: 'private-walk:complete', channel, walk: snapshot }, window.location.origin);
          }}>Добавить в путешествие CoDoc</button>}
          {embedded && !complete && <p>Сначала постройте полный маршрут между выбранными точками.</p>}
          <button type="button" className="btn" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}
