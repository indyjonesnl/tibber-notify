const KEY = 'powergrid-price-notifier:config:v1';

export const DEFAULTS = {
  zone: 'NL',
  resolution: '15min',
  corsProxy: 'https://api.codetabs.com/v1/proxy/?quest=',
  enterNeg: { enabled: true, offset: 5, unit: 'min', when: 'before' },
  exitNeg:  { enabled: true, offset: 5, unit: 'min', when: 'before' },
};

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULTS);
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULTS,
      ...parsed,
      enterNeg: { ...DEFAULTS.enterNeg, ...(parsed.enterNeg ?? {}) },
      exitNeg:  { ...DEFAULTS.exitNeg,  ...(parsed.exitNeg  ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULTS);
  }
}

export function save(cfg) {
  localStorage.setItem(KEY, JSON.stringify(cfg));
}

export function offsetMs(trigger) {
  const mult = trigger.unit === 'hr' ? 3_600_000 : 60_000;
  const sign = trigger.when === 'before' ? -1 : 1;
  return sign * trigger.offset * mult;
}
