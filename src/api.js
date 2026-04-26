const BASE = 'https://api.energy-charts.info/price';
const CACHE_PREFIX = 'powergrid-price-notifier:prices:';

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function fetchPrices(zone, fromDate, toDate, corsProxy = '') {
  const upstream = `${BASE}?bzn=${encodeURIComponent(zone)}&start=${isoDate(fromDate)}&end=${isoDate(toDate)}`;
  const url = corsProxy ? `${corsProxy}${encodeURIComponent(upstream)}` : upstream;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`energy-charts ${res.status}`);
  const json = await res.json();
  const slots = json.unix_seconds.map((s, i) => ({
    ts: new Date(s * 1000),
    price: json.price[i],
  })).filter(s => Number.isFinite(s.price));
  cacheStore(zone, slots, json.unit);
  return { slots, unit: json.unit };
}

export function cacheLoad(zone) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + zone);
    if (!raw) return null;
    const { slots, unit, savedAt } = JSON.parse(raw);
    return {
      slots: slots.map(s => ({ ts: new Date(s.ts), price: s.price })),
      unit,
      savedAt: new Date(savedAt),
    };
  } catch {
    return null;
  }
}

function cacheStore(zone, slots, unit) {
  const payload = {
    slots: slots.map(s => ({ ts: s.ts.toISOString(), price: s.price })),
    unit,
    savedAt: new Date().toISOString(),
  };
  try { localStorage.setItem(CACHE_PREFIX + zone, JSON.stringify(payload)); } catch {}
}

export async function fetchWindow(zone, days = 2, corsProxy = '') {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + days);
  return fetchPrices(zone, start, end, corsProxy);
}
