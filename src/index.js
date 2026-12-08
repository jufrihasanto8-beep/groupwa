/**
 * Titik masuk. Pilih mode WA dari WA_MODE (own | botwa), lalu nyalakan jadwal semangat (kalau aktif).
 * Juga: health endpoint + refresh grup dari Supabase dashboard.
 */
const config = require('./config');
const express = require('express');
const dashboardDb = require('./dashboard-db');

let waConnected = false;

/** Refresh daftar grup dari Supabase tiap 60 detik */
async function refreshGroups() {
  if (!dashboardDb.enabled()) return;
  try {
    const rows = await dashboardDb.getGroups();
    if (rows.length) {
      config._supabaseGroups = rows.map((g) => ({
        jid: g.jid, nama: g.nama, aktif: g.aktif,
        allow_pii: g.allow_pii, sources: g.sources, semangat: g.semangat,
      }));
    }
  } catch (e) {
    console.error('[refresh] gagal baca grup dari Supabase:', e.message);
  }
}

/** Health endpoint (port sama dengan HTTP_PORT, dipakai dashboard cek status) */
function startHealthServer() {
  const app = express();
  app.get('/health', (_req, res) => {
    res.json({ ok: true, wa_connected: waConnected, mode: config.wa.mode, uptime: process.uptime() | 0 });
  });
  app.listen(config.wa.httpPort, () => {
    console.log(`[health] Endpoint: http://localhost:${config.wa.httpPort}/health`);
  });
}

async function main() {
  if (!config.anthropic.apiKey) throw new Error('ANTHROPIC_API_KEY belum diisi di .env');
  const names = Object.keys(config.sources);
  console.log(`[start] Mode WA: ${config.wa.mode} | Model: ${config.anthropic.model} | Sumber data: ${names.join(', ') || '(kosong)'}`);
  if (dashboardDb.enabled()) {
    console.log('[start] Dashboard Supabase: aktif');
    await refreshGroups();
    setInterval(refreshGroups, 60000);
  } else {
    console.log('[start] Dashboard Supabase: tidak aktif (SUPABASE_DASHBOARD_URL/_KEY belum diisi)');
  }
  if (!config.loadGroups().length) console.warn('[start] Belum ada grup aktif: bot belum akan menjawab di grup mana pun.');

  let wa;
  if (config.wa.mode === 'own') {
    wa = require('./wa/own');
    // Health server untuk mode own (mode botwa sudah punya Express sendiri)
    startHealthServer();
  } else if (config.wa.mode === 'botwa') {
    wa = require('./wa/relay');
  } else {
    throw new Error(`WA_MODE tidak dikenal: ${config.wa.mode} (pakai own atau botwa)`);
  }

  await wa.start();
  waConnected = true;
  require('./semangat').start(wa.sendText);
}

// Export untuk dipanggil dari wa/own.js saat koneksi berubah
module.exports = { setWaConnected: (v) => { waConnected = v; } };

main().catch((e) => {
  console.error('[start] Gagal:', e.message);
  process.exit(1);
});
