/**
 * Klien Supabase untuk data dashboard: log tanya-jawab, config grup, settings.
 * Terpisah dari src/supabase.js (yang untuk data bisnis read-only).
 *
 * Env: SUPABASE_DASHBOARD_URL + SUPABASE_DASHBOARD_KEY
 */
const config = require('./config');

const URL = config.dashboard.url;
const KEY = config.dashboard.key;

function enabled() { return !!(URL && KEY && !/GANTI/.test(KEY)); }

function headers() {
  return { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
}

/** POST ke tabel — untuk insert log */
async function insert(table, row) {
  if (!enabled()) return;
  try {
    const r = await fetch(`${URL}/rest/v1/${table}`, {
      method: 'POST', headers: headers(), body: JSON.stringify(row),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) console.error(`[dashboard-db] insert ${table} HTTP ${r.status}`);
  } catch (e) {
    console.error(`[dashboard-db] insert ${table}:`, e.message);
  }
}

/** GET tabel — untuk baca grup & settings */
async function get(table, query = '') {
  if (!enabled()) return [];
  const r = await fetch(`${URL}/rest/v1/${table}${query}`, {
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error(`dashboard ${table} HTTP ${r.status}`);
  return r.json();
}

/** Baca semua settings jadi object { key: value } */
async function getSettings() {
  const rows = await get('grup_bot_settings', '?select=key,value');
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

/** Baca grup aktif dari Supabase */
async function getGroups() {
  return get('grup_bot_groups', '?aktif=eq.true&select=jid,nama,aktif,allow_pii,sources,semangat');
}

module.exports = { enabled, insert, get, getSettings, getGroups };
