import { ZONES } from './src/zones.js';
import { load as loadCfg, save as saveCfg, DEFAULTS } from './src/config.js';
import { Scheduler } from './src/scheduler.js';
import { ensurePermission, permissionState, fire } from './src/notify.js';
import { formatPriceEurKwh } from './src/format.js';

let cfg = loadCfg();
const scheduler = new Scheduler({ getConfig: () => cfg, onUpdate: render });

function $(sel) { return document.querySelector(sel); }

function buildZoneOptions() {
  const sel = $('#zone');
  for (const z of ZONES) {
    const opt = document.createElement('option');
    opt.value = z.code;
    opt.textContent = z.label;
    sel.append(opt);
  }
}

function fillForm() {
  $('#zone').value = cfg.zone;
  $('#resolution').value = cfg.resolution;
  $('#corsProxy').value = cfg.corsProxy ?? '';
  for (const k of ['enterNeg', 'exitNeg']) {
    const t = cfg[k];
    $(`#${k}-enabled`).checked = t.enabled;
    $(`#${k}-offset`).value = t.offset;
    $(`#${k}-unit`).value = t.unit;
    $(`#${k}-when`).value = t.when;
  }
}

function readForm() {
  return {
    zone: $('#zone').value,
    resolution: $('#resolution').value,
    corsProxy: $('#corsProxy').value.trim(),
    enterNeg: {
      enabled: $('#enterNeg-enabled').checked,
      offset: Math.max(0, Number($('#enterNeg-offset').value) || 0),
      unit: $('#enterNeg-unit').value,
      when: $('#enterNeg-when').value,
    },
    exitNeg: {
      enabled: $('#exitNeg-enabled').checked,
      offset: Math.max(0, Number($('#exitNeg-offset').value) || 0),
      unit: $('#exitNeg-unit').value,
      when: $('#exitNeg-when').value,
    },
  };
}

function fmtTime(d) {
  return d.toLocaleString(undefined, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function fmtCountdown(target) {
  const ms = target.getTime() - Date.now();
  if (ms <= 0) return 'now';
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem ? `${h}h ${rem}m` : `${h}h`;
}

function render() {
  const cur = scheduler.currentPrice();
  const curEl = $('#current-price');
  if (cur) {
    const { value, unit } = formatPriceEurKwh(cur.price);
    curEl.textContent = `${value} ${unit}`;
    curEl.classList.toggle('neg', cur.price < 0);
    curEl.classList.toggle('pos', cur.price >= 0);
  } else {
    curEl.textContent = '—';
  }

  const upcoming = scheduler.upcomingFires();
  const next = upcoming.find(u => !u.fired) ?? upcoming[0];
  $('#next-fire').textContent = next ? `${next.label} → ${fmtCountdown(next.fireAt)}` : 'none scheduled';

  $('#perm-state').textContent = permissionState();

  const fs = $('#fetch-status');
  if (scheduler.lastError) {
    fs.textContent = `error: ${scheduler.lastError}`;
    fs.style.color = 'var(--neg)';
  } else if (scheduler.lastFetch) {
    fs.textContent = `${scheduler.slots.length} slots, fetched ${new Date(scheduler.lastFetch).toLocaleTimeString()}`;
    fs.style.color = 'var(--muted)';
  } else {
    fs.textContent = 'never fetched';
    fs.style.color = 'var(--muted)';
  }

  const list = $('#transitions');
  list.innerHTML = '';
  if (!upcoming.length) {
    const li = document.createElement('li');
    li.textContent = 'No upcoming sign-flips in fetched window.';
    list.append(li);
  } else {
    for (const u of upcoming.slice(0, 20)) {
      const li = document.createElement('li');
      li.classList.add(`kind-${u.kind}`);
      if (u.fired) li.classList.add('fired');
      const left = document.createElement('span');
      const { value: pVal, unit: pUnit } = formatPriceEurKwh(u.price);
      left.textContent = `${u.kind === 'enter-neg' ? '↓ neg' : '↑ pos'} @ ${fmtTime(u.transitionTs)} (${pVal} ${pUnit})`;
      const right = document.createElement('span');
      right.textContent = `fire ${fmtTime(u.fireAt)} (${fmtCountdown(u.fireAt)})${u.fired ? ' ✓' : ''}`;
      li.append(left, right);
      list.append(li);
    }
  }
}

async function init() {
  buildZoneOptions();
  fillForm();

  $('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = readForm();
    const needsRefetch = next.zone !== cfg.zone || next.corsProxy !== cfg.corsProxy;
    cfg = next;
    saveCfg(cfg);
    if (needsRefetch) {
      try { await scheduler.refresh(); } catch (err) { console.warn(err); }
    } else {
      scheduler.recompute();
    }
    render();
  });

  $('#reset-btn').addEventListener('click', () => {
    cfg = structuredClone(DEFAULTS);
    saveCfg(cfg);
    fillForm();
    scheduler.recompute();
    render();
  });

  $('#enable-notif').addEventListener('click', async () => {
    await ensurePermission();
    render();
  });

  $('#test-notif').addEventListener('click', async () => {
    const state = await ensurePermission();
    if (state !== 'granted') { alert(`Notification permission: ${state}`); return; }
    fire('Test notification', 'Notifications are working.', 'test-notif');
  });

  await scheduler.start();
  setInterval(render, 1000);
  render();
}

init().catch(err => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<pre style="color:#ff6b6b;padding:16px">${err.message}</pre>`);
});
