#!/usr/bin/env node
/** Cek koneksi tiap sumber Supabase di .env (read-only). Pakai: npm run check */
const config = require('../src/config');
const { clients, BUILTIN } = require('../src/tools');

const PROBE = {
  botwa: ['companies', '?select=name&limit=5'],
  autopilot: ['topup_requests', '?select=id&limit=1'],
};

(async () => {
  const names = Object.keys(clients);
  if (!names.length) {
    console.log('Belum ada sumber aktif. Isi SUPABASE_SOURCES dan SUPABASE_<NAMA>_URL/_KEY di .env');
    process.exit(1);
  }
  for (const n of names) {
    const c = clients[n];
    try {
      if (PROBE[n]) {
        const rows = await c.get(...PROBE[n]);
        console.log(`✓ ${n}: terhubung (${PROBE[n][0]} → ${rows.length} baris)`);
        if (n === 'botwa' && !rows.some((r) => r.name === config.companyName)) {
          console.log(`  ⚠ company "${config.companyName}" tidak ditemukan di tabel companies`);
        }
      } else {
        const t = await c.describe();
        const allowed = c.source.tables;
        const missing = allowed.filter((x) => !t[x]);
        console.log(`✓ ${n}: terhubung, ${Object.keys(t).length} tabel. Diizinkan: ${allowed.join(', ') || '(belum ada, isi SUPABASE_' + n.toUpperCase() + '_TABLES)'}`);
        if (missing.length) console.log(`  ⚠ tabel tidak ditemukan: ${missing.join(', ')}`);
      }
      console.log(`  tool: ${BUILTIN[n] ? 'khusus (src/tools/' + n + '.js)' : 'umum (baca_tabel)'}`);
    } catch (e) {
      console.log(`✗ ${n}: ${e.message}`);
    }
  }
})();
