function downsampleHourly(slots) {
  const buckets = new Map();
  for (const s of slots) {
    const key = new Date(s.ts);
    key.setMinutes(0, 0, 0);
    const k = key.getTime();
    const b = buckets.get(k) ?? { ts: key, sum: 0, n: 0 };
    b.sum += s.price;
    b.n += 1;
    buckets.set(k, b);
  }
  return [...buckets.values()]
    .sort((a, b) => a.ts - b.ts)
    .map(b => ({ ts: b.ts, price: b.sum / b.n }));
}

export function computeTransitions(slots, mode) {
  const series = mode === 'hourly' ? downsampleHourly(slots) : slots;
  const out = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1].price;
    const curr = series[i].price;
    if (prev >= 0 && curr < 0) out.push({ ts: series[i].ts, kind: 'enter-neg', price: curr });
    else if (prev < 0 && curr >= 0) out.push({ ts: series[i].ts, kind: 'exit-neg', price: curr });
  }
  return out;
}
