/**
 * Tool umum untuk sumber Supabase tambahan (selain botwa & autopilot).
 * Hanya tabel di SUPABASE_<NAMA>_TABLES yang boleh dibaca. Read-only, maks 50 baris.
 *
 * Kalau sebuah sumber sudah sering dipakai, lebih baik bikin tool khusus seperti tools/autopilot.js
 * (jawaban lebih akurat, query lebih hemat).
 */
const { periode, cleanTerm } = require('../util');
const { BLOCKED_COLUMN_RE } = require('../supabase');

const OPS = { sama: 'eq', tidak_sama: 'neq', lebih_dari: 'gt', kurang_dari: 'lt', mirip: 'ilike' };

function buildDefinitions(extraSources) {
  if (!extraSources.length) return [];
  const names = extraSources.map((s) => s.name);
  return [
    {
      name: 'sumber_lain_struktur',
      description: `Lihat tabel dan kolom yang boleh dibaca di sumber data tambahan (${names.join(', ')}). Panggil ini dulu sebelum baca_tabel.`,
      input_schema: { type: 'object', properties: { sumber: { type: 'string', enum: names } }, required: ['sumber'] },
    },
    {
      name: 'baca_tabel',
      description: `Baca baris dari tabel yang diizinkan di sumber data tambahan (${names.join(', ')}). Read-only, maks 50 baris. Untuk hitungan, pakai hitung=true (mengembalikan jumlah baris cocok).`,
      input_schema: {
        type: 'object',
        properties: {
          sumber: { type: 'string', enum: names },
          tabel: { type: 'string' },
          kolom: { type: 'array', items: { type: 'string' }, description: 'Kolom yang diambil (wajib, maks 12).' },
          filter: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                kolom: { type: 'string' },
                op: { type: 'string', enum: Object.keys(OPS) },
                nilai: { type: 'string' },
              },
              required: ['kolom', 'op', 'nilai'],
            },
          },
          dari: { type: 'string', description: 'YYYY-MM-DD (WIB), filter kolom tanggal sumber' },
          sampai: { type: 'string' },
          urut: { type: 'string', description: 'Kolom untuk urutan (terbaru dulu)' },
          limit: { type: 'integer' },
          hitung: { type: 'boolean' },
        },
        required: ['sumber', 'tabel', 'kolom'],
      },
    },
  ];
}

const ident = (s) => /^[a-z_][a-z0-9_]{0,62}$/i.test(String(s || ''));

function makeHandlers(clients) {
  const pick = (name) => {
    const c = clients[name];
    if (!c) throw new Error(`Sumber ${name} tidak aktif`);
    return c;
  };
  const allowed = (c, table) => c.source.tables.includes(table);

  return {
    async sumber_lain_struktur(_db, inp) {
      const c = pick(inp.sumber);
      const all = await c.describe();
      const tables = Object.fromEntries(Object.entries(all).filter(([t]) => allowed(c, t)));
      return { sumber: c.name, deskripsi: c.desc, kolom_tanggal: c.source.dateColumn, tabel: tables };
    },

    async baca_tabel(_db, inp) {
      const c = pick(inp.sumber);
      if (!allowed(c, inp.tabel)) return { error: `Tabel ${inp.tabel} tidak ada di daftar yang diizinkan untuk ${c.name}` };
      const cols = (inp.kolom || []).slice(0, 12).filter((k) => ident(k) && !BLOCKED_COLUMN_RE.test(k));
      if (!cols.length) return { error: 'Sebutkan kolom yang valid' };
      const parts = [`select=${cols.join(',')}`];
      for (const f of inp.filter || []) {
        if (!ident(f.kolom) || BLOCKED_COLUMN_RE.test(f.kolom) || !OPS[f.op]) continue;
        const v = cleanTerm(f.nilai, 80);
        parts.push(`${f.kolom}=${OPS[f.op]}.${encodeURIComponent(f.op === 'mirip' ? `*${v}*` : v)}`);
      }
      if (inp.dari || inp.sampai) parts.push(periode(inp.dari, inp.sampai, 1, c.source.dateColumn).filter);
      if (inp.urut && ident(inp.urut)) parts.push(`order=${inp.urut}.desc`);
      if (inp.hitung) {
        const rows = await c.getAll(inp.tabel, `?${parts.join('&')}`, 20000);
        return { sumber: c.name, tabel: inp.tabel, jumlah: rows.length };
      }
      const limit = Math.min(Math.max(parseInt(inp.limit, 10) || 20, 1), 50);
      parts.push(`limit=${limit}`);
      const rows = await c.get(inp.tabel, `?${parts.join('&')}`);
      return { sumber: c.name, tabel: inp.tabel, ditampilkan: rows.length, baris: rows };
    },
  };
}

module.exports = { buildDefinitions, makeHandlers };
