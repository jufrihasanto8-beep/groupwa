/**
 * Klien Supabase READ-ONLY lewat REST (PostgREST).
 *
 * Aturan keras (jangan dilonggarkan tanpa izin Alam):
 *  - Hanya GET. Tidak ada fungsi insert/update/delete di file ini.
 *  - Tabel dan kolom rahasia diblok untuk SEMUA sumber (lihat BLOCKED_*).
 *  - select=* dilarang: setiap query wajib menyebut kolomnya.
 */

// Tabel yang isinya rahasia/kredensial. Tidak boleh dibaca sama sekali.
const BLOCKED_TABLES = new Set([
  'configs', 'app_config', 'linebank_cards', 'companies_secrets', 'webhook_logs',
]);

// Pola nama kolom rahasia. Kalau query menyebut kolom yang cocok, query ditolak.
const BLOCKED_COLUMN_RE = /(password|passwd|hash|token|secret|api_?key|anthropic_key|claude_key|refresh|cvv|nomor_kartu|kartu_kredit|kedaluwarsa|rekening|session_token|mengantar_key|fonnte|gdrive_sa|approve_token|meta_app_secret)/i;

const TIMEOUT_MS = 15000;

class ReadOnlyError extends Error {}

function assertSafe(table, query) {
  if (BLOCKED_TABLES.has(table)) throw new ReadOnlyError(`Tabel ${table} diblok (berisi data rahasia)`);
  const sel = /(?:^|[?&])select=([^&]*)/.exec(query);
  if (!sel) throw new ReadOnlyError(`Query ke ${table} wajib pakai select=kolom,...`);
  const cols = decodeURIComponent(sel[1]);
  if (cols.trim() === '*' || /(^|,)\s*\*/.test(cols)) throw new ReadOnlyError('select=* tidak boleh, sebut kolomnya');
  const bad = cols.split(/[,()]/).map((c) => c.trim().split(/[:.]/)[0]).find((c) => c && BLOCKED_COLUMN_RE.test(c));
  if (bad) throw new ReadOnlyError(`Kolom ${bad} diblok (data rahasia)`);
}

function makeClient(source) {
  const headers = { apikey: source.key, Authorization: `Bearer ${source.key}`, Accept: 'application/json' };

  async function get(table, query = '') {
    const q = query.startsWith('?') ? query : `?${query}`;
    assertSafe(table, q);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${source.url}/rest/v1/${encodeURIComponent(table)}${q}`, {
        method: 'GET', headers, signal: ctrl.signal,
      });
      if (!res.ok) {
        const body = (await res.text()).slice(0, 300);
        throw new Error(`${source.name}.${table} HTTP ${res.status}: ${body}`);
      }
      return res.json();
    } finally {
      clearTimeout(t);
    }
  }

  /** GET dengan paging 1000 baris, sampai maxRows. */
  async function getAll(table, query, maxRows = 5000) {
    const out = [];
    for (let offset = 0; offset < maxRows; offset += 1000) {
      const rows = await get(table, `${query}&limit=1000&offset=${offset}`);
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  }

  /** Daftar tabel + kolom dari OpenAPI PostgREST (untuk sumber tambahan). */
  async function describe() {
    const res = await fetch(`${source.url}/rest/v1/`, { headers: { ...headers, Accept: 'application/openapi+json' } });
    if (!res.ok) throw new Error(`${source.name} describe HTTP ${res.status}`);
    const spec = await res.json();
    const defs = spec.definitions || {};
    return Object.fromEntries(Object.entries(defs).map(([t, d]) => [
      t, Object.keys(d.properties || {}).filter((c) => !BLOCKED_COLUMN_RE.test(c)),
    ]));
  }

  return { name: source.name, desc: source.desc, source, get, getAll, describe };
}

module.exports = { makeClient, assertSafe, BLOCKED_TABLES, BLOCKED_COLUMN_RE, ReadOnlyError };
