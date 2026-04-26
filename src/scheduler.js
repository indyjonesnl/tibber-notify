import { offsetMs } from './config.js';
import { fetchWindow, cacheLoad } from './api.js';
import { computeTransitions } from './transitions.js';
import { fire } from './notify.js';
import { formatPriceEurKwh } from './format.js';

const FIRED_KEY = 'powergrid-price-notifier:fired:v1';
const TICK_MS = 30_000;
const REFRESH_MS = 30 * 60_000;

function loadFired() {
  try { return new Set(JSON.parse(localStorage.getItem(FIRED_KEY) ?? '[]')); }
  catch { return new Set(); }
}

function saveFired(set) {
  const cutoff = Date.now() - 7 * 86_400_000;
  const pruned = [...set].filter(k => {
    const iso = k.split('|')[1];
    return iso && new Date(iso).getTime() > cutoff;
  });
  localStorage.setItem(FIRED_KEY, JSON.stringify(pruned));
}

function fireKey(kind, ts) {
  return `${kind}|${ts.toISOString()}`;
}

function describeTrigger(kind, when, offset, unit) {
  const dir = when === 'before' ? 'in' : 'ago';
  const verb = kind === 'enter-neg' ? 'goes negative' : 'returns to positive';
  return `Price ${verb} ${dir} ${offset}${unit === 'hr' ? 'h' : 'm'}`;
}

export class Scheduler {
  constructor({ getConfig, onUpdate }) {
    this.getConfig = getConfig;
    this.onUpdate = onUpdate ?? (() => {});
    this.fired = loadFired();
    this.slots = [];
    this.unit = '';
    this.transitions = [];
    this.lastFetch = 0;
    this.lastError = null;
    this.tickHandle = null;
  }

  async start() {
    const cfg = this.getConfig();
    const cached = cacheLoad(cfg.zone);
    if (cached) {
      this.slots = cached.slots;
      this.unit = cached.unit;
      this.recompute();
    }
    await this.refresh().catch(err => console.warn('initial fetch failed', err));
    this.tickHandle = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop() {
    if (this.tickHandle) clearInterval(this.tickHandle);
    this.tickHandle = null;
  }

  async refresh() {
    const cfg = this.getConfig();
    try {
      const { slots, unit } = await fetchWindow(cfg.zone, 2, cfg.corsProxy ?? '');
      this.slots = slots;
      this.unit = unit;
      this.lastFetch = Date.now();
      this.lastError = null;
      this.recompute();
    } catch (err) {
      this.lastError = err.message ?? String(err);
      throw err;
    } finally {
      this.onUpdate();
    }
  }

  recompute() {
    const cfg = this.getConfig();
    this.transitions = computeTransitions(this.slots, cfg.resolution);
  }

  currentPrice() {
    const now = Date.now();
    let last = null;
    for (const s of this.slots) {
      if (s.ts.getTime() <= now) last = s; else break;
    }
    return last;
  }

  upcomingFires() {
    const cfg = this.getConfig();
    const now = Date.now();
    const out = [];
    for (const t of this.transitions) {
      if (t.ts.getTime() < now - 60_000) continue;
      const trig = t.kind === 'enter-neg' ? cfg.enterNeg : cfg.exitNeg;
      if (!trig.enabled) continue;
      const fireAt = new Date(t.ts.getTime() + offsetMs(trig));
      out.push({
        kind: t.kind,
        transitionTs: t.ts,
        fireAt,
        label: describeTrigger(t.kind, trig.when, trig.offset, trig.unit),
        price: t.price,
        fired: this.fired.has(fireKey(t.kind, t.ts)),
      });
    }
    return out.sort((a, b) => a.fireAt - b.fireAt);
  }

  async tick() {
    if (Date.now() - this.lastFetch > REFRESH_MS) {
      try { await this.refresh(); } catch (err) { console.warn('refresh failed', err); }
    }

    const cfg = this.getConfig();
    const now = Date.now();
    let didFire = false;
    for (const t of this.transitions) {
      const trig = t.kind === 'enter-neg' ? cfg.enterNeg : cfg.exitNeg;
      if (!trig.enabled) continue;
      const fireAt = t.ts.getTime() + offsetMs(trig);
      if (fireAt > now) continue;
      const key = fireKey(t.kind, t.ts);
      if (this.fired.has(key)) continue;

      const slotIso = t.ts.toLocaleString();
      const title = t.kind === 'enter-neg' ? 'Power price going NEGATIVE' : 'Power price back to positive';
      const { value: pVal, unit: pUnit } = formatPriceEurKwh(t.price);
      const body  = `${describeTrigger(t.kind, trig.when, trig.offset, trig.unit)}. Slot start: ${slotIso} (${pVal} ${pUnit}).`;
      if (fire(title, body, key)) {
        this.fired.add(key);
        didFire = true;
      }
    }
    if (didFire) saveFired(this.fired);
    this.onUpdate();
  }
}
