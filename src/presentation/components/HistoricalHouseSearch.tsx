import { useEffect, useRef, useState } from 'react';
import { historicalHouseToPoi } from '../../application/use-cases/historicalHouseToPoi';
import type { Poi } from '../../domain/Poi';
import type { AnchorPoint } from '../../domain/SearchArea';
import { historicalHouseRepository } from '../../infrastructure';

export function HistoricalHouseSearch({ anchor, radius, add }: {
  anchor: AnchorPoint;
  radius: number;
  add: (poi: Poi) => void;
}) {
  const [houses, setHouses] = useState<Poi[]>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController>();
  useEffect(() => () => request.current?.abort(), []);

  return <details>
    <summary>Поиск исторических зданий</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const controller = new AbortController();
      request.current?.abort();
      request.current = controller;
      setLoading(true);
      setError(false);
      try {
        const found = await historicalHouseRepository.nearby({
          lat: anchor.lat, lon: anchor.lng, radiusKm: radius / 1000, limit: 30,
          q: String(fields.get('query') ?? '').trim(),
          beforeYear: Number(fields.get('year') ?? 0), signal: controller.signal,
        });
        if (!controller.signal.aborted) setHouses(found.map(historicalHouseToPoi));
      } catch {
        if (!controller.signal.aborted) { setHouses(undefined); setError(true); }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }}>
      <label>Адрес, архитектор или стиль <input name="query" maxLength={100} /></label>
      <label>Год постройки до <input name="year" type="number" min={0} max={2100} defaultValue={0} /></label>
      <button type="submit" className="btn" disabled={loading}>Найти здания</button>
    </form>
    {loading && <p role="status">Ищем здания…</p>}
    {error && <p role="alert">Не удалось найти здания. Повторите поиск.</p>}
    {!loading && houses?.length === 0 && <p>Здания не найдены.</p>}
    {!!houses?.length && <ul>{houses.map(house => <li key={house.id}>
      <strong>{house.name}</strong><p>{house.facts.join(' · ')}</p>
      <button type="button" className="btn" onClick={() => add(house)}>Добавить в маршрут</button>
    </li>)}</ul>}
  </details>;
}
