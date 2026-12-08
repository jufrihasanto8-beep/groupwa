// Tes unit tanpa jaringan: node --test test/
process.env.SUPABASE_SOURCES = '';
process.env.BOT_KEYWORDS = 'bot,adsy';
const test = require('node:test');
const assert = require('node:assert');

const { periode, looseMatch, num } = require('../src/util');
const { maskNama, maskHp, lokasi, scrubText } = require('../src/mask');
const { assertSafe } = require('../src/supabase');
const { detectTrigger } = require('../src/wa/trigger');
const botwa = require('../src/tools/botwa');
const autopilot = require('../src/tools/autopilot');
const generic = require('../src/tools/generic');

test('periode WIB jadi filter UTC', () => {
  const p = periode('2026-12-01', '2026-12-07');
  assert.equal(p.dari, '2026-12-01');
  assert.match(p.filter, /created_at=gte\.2026-12-01T00%3A00%3A00%2B07%3A00/);
  assert.match(p.filter, /created_at=lt\.2026-12-08T00%3A00%3A00%2B07%3A00/);
  assert.equal(periode('2026-12-07', '2026-12-01').dari, '2026-12-01');
});

test('pencocokan nama longgar', () => {
  assert.ok(looseMatch('Serum Notellii', 'notelli'));
  assert.ok(!looseMatch('Primagold', 'notelli'));
  assert.equal(num('Rp1.250.000'), 1250000);
});

test('penyamaran data customer', () => {
  assert.equal(maskNama('Setyo Budi Santoso', false), 'Setyo B.');
  assert.equal(maskHp('6281234567890', false), '••••7890');
  assert.equal(lokasi({ jalan: 'Jl. X', kabupaten: 'Sleman', provinsi: 'DIY' }, false), 'Sleman, DIY');
  assert.equal(scrubText('hubungi 081234567890 ya', false), 'hubungi •••• ya');
  assert.equal(maskNama('Setyo Budi', true), 'Setyo Budi');
});

test('klien Supabase menolak select=* dan kolom/tabel rahasia', () => {
  assert.throws(() => assertSafe('orders_new', '?select=*'));
  assert.throws(() => assertSafe('orders_new', '?limit=1'));
  assert.throws(() => assertSafe('users', '?select=id,password'));
  assert.throws(() => assertSafe('users', '?select=id,anthropic_key'));
  assert.throws(() => assertSafe('topup_ad_accounts', '?select=nama_akun,kartu_kredit_nomor'));
  assert.throws(() => assertSafe('linebank_cards', '?select=label'));
  assert.throws(() => assertSafe('app_config', '?select=id'));
  assert.doesNotThrow(() => assertSafe('orders_new', '?select=id,total,status'));
});

test('deteksi pemicu bot di grup', () => {
  const botIds = new Set(['628111']);
  assert.deepEqual(detectTrigger('bot, closing hari ini?', { botIds }), { triggered: true, via: 'keyword', text: 'closing hari ini?' });
  assert.equal(detectTrigger('/adsy omset', { botIds }).text, 'omset');
  assert.equal(detectTrigger('@628111 omset kemarin', { botIds, mentionedJids: ['628111@s.whatsapp.net'] }).text, 'omset kemarin');
  assert.equal(detectTrigger('makasih', { botIds, quotedParticipant: '628111@s.whatsapp.net' }).via, 'reply');
  assert.equal(detectTrigger('robot itu keren', { botIds }).triggered, false);
});

test('definisi tool valid dan unik', () => {
  const defs = [...botwa.definitions, ...autopilot.definitions, ...generic.buildDefinitions([{ name: 'gudang' }])];
  const names = defs.map((d) => d.name);
  assert.equal(new Set(names).size, names.length);
  for (const d of defs) {
    assert.match(d.name, /^[a-z_]+$/);
    assert.equal(d.input_schema.type, 'object');
    assert.ok(d.description.length > 20);
  }
  for (const d of botwa.definitions) assert.ok(botwa.handlers[d.name], d.name);
  for (const d of autopilot.definitions) assert.ok(autopilot.handlers[d.name], d.name);
});

// DB tiruan: cek query selalu dikunci ke user ADSY dan hasil dirangkum benar
function fakeDb(tables) {
  const calls = [];
  const get = async (table, q) => {
    assertSafe(table, q.startsWith('?') ? q : `?${q}`);
    calls.push(`${table}${q}`);
    return typeof tables[table] === 'function' ? tables[table](q) : (tables[table] || []);
  };
  return { calls, get, getAll: (t, q) => get(t, q) };
}

test('botwa_ringkasan dikunci ke company Adsy', async () => {
  const A = '11111111-1111-1111-1111-111111111111';
  const P1 = '22222222-2222-2222-2222-222222222222';
  const db = fakeDb({
    companies: [{ assigned_user_ids: [A] }],
    users: [{ id: A, name: 'CS Satu' }],
    products: [{ id: P1, user_id: A, nama: 'Serum Notelli', advertiser: 'Fajar' }],
    conversations: [{ user_id: A, product_id: P1, sumber: 'form' }, { user_id: A, product_id: P1, sumber: 'ctwa' }],
    orders_new: [{ user_id: A, product_id: P1, metode: 'cod', total: 150000, status: 'pending', created_at: '2026-12-07T03:00:00Z' }],
  });
  const out = await botwa.handlers.botwa_ringkasan(db, { dari: '2026-12-07', sampai: '2026-12-07', kelompok: 'advertiser' });
  assert.equal(out.leads, 2);
  assert.equal(out.closing, 1);
  assert.equal(out.omset_rp, 150000);
  assert.equal(out.per_advertiser[0].nama, 'Fajar');
  for (const c of db.calls.filter((x) => /^(orders_new|conversations)/.test(x))) {
    assert.match(c, new RegExp(`user_id=in\\.\\(${A}\\)`));
  }
});

test('autopilot_topup_iklan menghitung CAQ dan akun boros', async () => {
  const db = fakeDb({
    products: [{ id: 'p1', name: 'Primagold' }],
    topup_requests: [
      { user_name: 'Arif', product_id: 'p1', ad_account_name: 'WL 1', nominal_disetujui: '200000', extracted_data: { omset: 115000, spend: 183676 } },
      { user_name: 'Akmal', product_id: 'p1', ad_account_name: 'HJ 128', nominal_disetujui: '872112', extracted_data: { omset: 2160000, spend: 872112 } },
    ],
  });
  const out = await autopilot.handlers.autopilot_topup_iklan(db, { kelompok: 'akun' });
  const wl = out.per_akun.find((x) => x.nama === 'WL 1');
  const hj = out.per_akun.find((x) => x.nama === 'HJ 128');
  assert.equal(wl.boros, true);
  assert.equal(hj.boros, false);
  assert.equal(out.total_topup_rp, 1072112);
});
