// ── Config dari Vercel env vars (otomatis, nggak perlu edit file ini) ──
const CONFIG = { SUPABASE_URL: '', SUPABASE_KEY: '', VPS_URL: '' };

async function loadConfig() {
  try {
    const r = await fetch('/api/config');
    const data = await r.json();
    CONFIG.SUPABASE_URL = data.SUPABASE_URL;
    CONFIG.SUPABASE_KEY = data.SUPABASE_KEY;
  } catch (e) {
    console.error('Gagal load config:', e);
  }
}

// ── Supabase REST helper ──
const SB = {
  headers() {
    return { apikey: CONFIG.SUPABASE_KEY, Authorization: `Bearer ${CONFIG.SUPABASE_KEY}`, 'Content-Type': 'application/json' };
  },
  async get(table, query = '') {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${table}${query}`, { headers: this.headers() });
    if (!r.ok) throw new Error(`${table} HTTP ${r.status}`);
    return r.json();
  },
  async post(table, data) {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST', headers: { ...this.headers(), Prefer: 'return=representation' }, body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error(`${table} POST ${r.status}: ${await r.text()}`);
    return r.json();
  },
  async patch(table, query, data) {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${table}${query}`, {
      method: 'PATCH', headers: { ...this.headers(), Prefer: 'return=representation' }, body: JSON.stringify(data),
    });
    if (!r.ok) throw new Error(`${table} PATCH ${r.status}`);
    return r.json();
  },
  async del(table, query) {
    const r = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/${table}${query}`, {
      method: 'DELETE', headers: this.headers(),
    });
    if (!r.ok) throw new Error(`${table} DELETE ${r.status}`);
  },
};

// ── Helpers ──
function $(sel, el = document) { return el.querySelector(sel); }
function $$(sel, el = document) { return [...el.querySelectorAll(sel)]; }
function escHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function formatWaktu(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function formatDurasi(ms) {
  if (!ms) return '-';
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}
function toast(msg, ok = true) {
  const t = document.createElement('div');
  t.className = `toast ${ok ? 'toast-ok' : 'toast-err'}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

async function loadVpsUrl() {
  if (CONFIG.VPS_URL) return;
  try {
    const rows = await SB.get('grup_bot_settings', '?key=eq.vps_url&select=value');
    if (rows[0]?.value) CONFIG.VPS_URL = rows[0].value;
  } catch {}
}
