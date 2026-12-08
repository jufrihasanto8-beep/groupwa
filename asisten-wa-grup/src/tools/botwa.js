/**
 * Tool untuk sumber "botwa" (Supabase BotWa / Adsy Chat).
 * Diport dari PR #3 repo Botwa (api/_lib/group-bot.js), tanpa ketergantungan ke kode Botwa.
 *
 * KUNCI DATA: semua query dipaksa user_id ∈ companies.assigned_user_ids untuk COMPANY_NAME (default 'Adsy').
 * DB BotWa juga berisi Idola Group; data itu tidak boleh keluar.
 */
const config = require('../config');
const { periode, wibDate, wibDateTime, looseMatch, cleanTerm, trunc, rupiah } = require('../util');
const { maskNama, maskHp, lokasi, scrubText } = require('../mask');

const enc = encodeURIComponent;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPE_TTL_MS = 10 * 60 * 1000;
let scopeCache = { at: 0, value: null };

/* ── Scope company ─────────────────────────────────────────── */
async function loadScope(db) {
  if (scopeCache.value && Date.now() - scopeCache.at < SCOPE_TTL_MS) return scopeCache.value;
  const comp = await db.get('companies', `?name=eq.${enc(config.companyName)}&aktif=eq.true&select=assigned_user_ids&limit=1`);
  const ids = (comp[0]?.assigned_user_ids || []).map(String).filter((id) => UUID_RE.test(id));
  if (!ids.length) throw new Error(`Scope company "${config.companyName}" kosong`);
  const inIds = `(${ids.join(',')})`;
  const [users, products] = await Promise.all([
    db.get('users', `?id=in.${inIds}&select=id,name,store`),
    db.get('products', `?user_id=in.${inIds}&select=id,user_id,nama,advertiser,harga,aktif,wa_status`),
  ]);
  const value = {
    ids, inIds,
    userMap: new Map(users.map((u) => [u.id, u])),
    productMap: new Map(products.map((p) => [p.id, p])),
    products,
  };
  scopeCache = { at: Date.now(), value };
  return value;
}

const SCOPED_TABLES = ['orders_new', 'conversations', 'transfer_qc'];
async function scopedGetAll(db, scope, table, query, maxRows = 5000) {
  if (!SCOPED_TABLES.includes(table)) throw new Error(`Tabel ${table} tidak diizinkan`);
  return db.getAll(table, `?user_id=in.${scope.inIds}&${query}`, maxRows);
}

function productIdsFor(scope, { advertiser, produk } = {}) {
  if (!advertiser && !produk) return null;
  return new Set(scope.products
    .filter((p) => looseMatch(p.advertiser, advertiser) && looseMatch(p.nama, produk))
    .map((p) => p.id));
}
function prodInfo(scope, productId, fallbackNama) {
  const p = scope.productMap.get(productId);
  return { produk: p?.nama || fallbackNama || '-', advertiser: p?.advertiser || '-' };
}
function csName(scope, userId) {
  const u = scope.userMap.get(userId);
  return u ? (u.name || u.store) : '-';
}

const ORDER_COLS = 'id,user_id,product_id,product_nama,customer_nama,customer_phone,alamat,metode,qty,total,status,status_tracking,ekspedisi,no_resi,mengantar_status,mengantar_error,flag_risiko,alasan_flag,created_at';

function formatOrder(scope, o, allowPii) {
  return {
    dibuat: wibDateTime(o.created_at),
    ...prodInfo(scope, o.product_id, o.product_nama),
    cs: csName(scope, o.user_id),
    customer: maskNama(o.customer_nama, allowPii),
    hp: maskHp(o.customer_phone, allowPii),
    lokasi: lokasi(o.alamat, allowPii),
    metode: o.metode, qty: o.qty, total_rp: o.total,
    status: o.status, tracking: o.status_tracking || null,
    ekspedisi: o.ekspedisi || null, resi: o.no_resi || null,
    kurir_status: o.mengantar_status || null,
    kurir_error: trunc(scrubText(o.mengantar_error, allowPii), 120) || undefined,
    flag: o.flag_risiko ? (trunc(scrubText(o.alasan_flag, allowPii), 150) || 'ya') : undefined,
  };
}

/* ── Definisi tool ─────────────────────────────────────────── */
const DATE = { type: 'string', description: 'YYYY-MM-DD (WIB)' };
const definitions = [
  {
    name: 'botwa_ringkasan',
    description: 'Ringkasan lead, closing, omset dan conversion rate ADSY (dari CS AI WhatsApp Botwa) untuk satu periode. Bisa difilter advertiser/produk dan dirinci per advertiser, produk, cs, atau hari.',
    input_schema: {
      type: 'object',
      properties: {
        dari: { ...DATE, description: 'Tanggal mulai YYYY-MM-DD (WIB). Default hari ini.' },
        sampai: { ...DATE, description: 'Tanggal akhir YYYY-MM-DD (WIB). Default hari ini.' },
        advertiser: { type: 'string', description: 'Nama advertiser, misal Fajar, Zaki, UUS, JATMIKO, MEGAN, AKMAL, Setyo.' },
        produk: { type: 'string', description: 'Nama produk (cocok sebagian), misal notelli, onaire, numata.' },
        kelompok: { type: 'string', enum: ['advertiser', 'produk', 'cs', 'hari'] },
      },
    },
  },
  {
    name: 'botwa_daftar_order',
    description: 'Daftar order ADSY terbaru dengan filter. kondisi: belum_resi (belum ke kurir), gagal_kurir (booking kurir gagal), flag_risiko, retur (RTS), bermasalah (undelivered/problem). Default 30 hari terakhir.',
    input_schema: {
      type: 'object',
      properties: {
        dari: DATE, sampai: DATE,
        status: { type: 'string', enum: ['pending', 'dikirim', 'selesai', 'cancelled'] },
        metode: { type: 'string', enum: ['cod', 'transfer'] },
        advertiser: { type: 'string' }, produk: { type: 'string' },
        kondisi: { type: 'string', enum: ['belum_resi', 'gagal_kurir', 'flag_risiko', 'retur', 'bermasalah'] },
        limit: { type: 'integer', description: 'Default 10, maks 30.' },
      },
    },
  },
  {
    name: 'botwa_cari_order',
    description: 'Cari order ADSY berdasarkan nomor resi, nama customer, atau minimal 4 digit nomor HP customer.',
    input_schema: { type: 'object', properties: { kata: { type: 'string' } }, required: ['kata'] },
  },
  {
    name: 'botwa_transfer_qc',
    description: 'Bukti transfer customer ADSY yang masuk QC finance. Default status pending (belum di-ACC), semua tanggal.',
    input_schema: {
      type: 'object',
      properties: { status: { type: 'string', enum: ['pending', 'approved', 'rejected', 'semua'] }, dari: DATE, sampai: DATE },
    },
  },
  {
    name: 'botwa_percakapan',
    description: 'Statistik chat/lead ADSY: jumlah per status (baru, diproses, eskalasi, selesai), per sumber (form, ctwa, inbound), per produk, plus eskalasi terbaru.',
    input_schema: { type: 'object', properties: { dari: DATE, sampai: DATE, advertiser: { type: 'string' }, produk: { type: 'string' } } },
  },
  {
    name: 'botwa_followup',
    description: 'Antrian follow-up otomatis ADSY per tahap (cold_lead, ongkir_no_metode, wilayah_no_ongkir, awaiting_bukti_tf) dan status. Default 7 hari.',
    input_schema: { type: 'object', properties: { dari: DATE, sampai: DATE } },
  },
  {
    name: 'botwa_daftar_produk',
    description: 'Daftar produk ADSY di Botwa: nama, advertiser, harga, aktif/tidak, status koneksi WA, CS yang pegang.',
    input_schema: { type: 'object', properties: {} },
  },
];

/* ── Implementasi ──────────────────────────────────────────── */
const handlers = {
  async botwa_ringkasan(db, inp) {
    const scope = await loadScope(db);
    const per = periode(inp.dari, inp.sampai);
    const pids = productIdsFor(scope, inp);
    const keep = (r) => !pids || pids.has(r.product_id);
    const [convs, orders] = await Promise.all([
      scopedGetAll(db, scope, 'conversations', `${per.filter}&select=user_id,product_id,sumber,status,created_at`),
      scopedGetAll(db, scope, 'orders_new', `${per.filter}&select=user_id,product_id,product_nama,metode,total,status,created_at`),
    ]);
    const leads = convs.filter(keep);
    const ords = orders.filter(keep);
    const valid = ords.filter((o) => o.status !== 'cancelled');
    const keyOf = (r) => {
      switch (inp.kelompok) {
        case 'advertiser': return prodInfo(scope, r.product_id).advertiser;
        case 'produk': return prodInfo(scope, r.product_id, r.product_nama).produk;
        case 'cs': return csName(scope, r.user_id);
        case 'hari': return wibDate(new Date(r.created_at));
        default: return null;
      }
    };
    const out = {
      periode: `${per.dari} s/d ${per.sampai} (WIB)`,
      leads: leads.length,
      leads_per_sumber: leads.reduce((a, c) => ((a[c.sumber || '-'] = (a[c.sumber || '-'] || 0) + 1), a), {}),
      closing: valid.length,
      closing_cod: valid.filter((o) => o.metode === 'cod').length,
      closing_transfer: valid.filter((o) => o.metode === 'transfer').length,
      order_batal: ords.length - valid.length,
      omset_rp: rupiah(valid.reduce((s, o) => s + (o.total || 0), 0)),
      conversion_pct: leads.length ? +((valid.length / leads.length) * 100).toFixed(1) : null,
      catatan: 'Lead = chat baru masuk di periode itu. Closing = order dibuat di periode itu (bukan batal). Omset = total order (harga+ongkir+fee COD).',
    };
    if (inp.kelompok) {
      const g = new Map();
      const bump = (k, f, v = 1) => {
        if (!g.has(k)) g.set(k, { nama: k, leads: 0, closing: 0, omset_rp: 0 });
        g.get(k)[f] += v;
      };
      leads.forEach((c) => bump(keyOf(c), 'leads'));
      valid.forEach((o) => { bump(keyOf(o), 'closing'); bump(keyOf(o), 'omset_rp', o.total || 0); });
      out[`per_${inp.kelompok}`] = [...g.values()]
        .map((x) => ({ ...x, omset_rp: rupiah(x.omset_rp), cr_pct: x.leads ? +((x.closing / x.leads) * 100).toFixed(1) : null }))
        .sort((a, b) => (inp.kelompok === 'hari' ? a.nama.localeCompare(b.nama) : b.omset_rp - a.omset_rp));
    }
    return out;
  },

  async botwa_daftar_order(db, inp, ctx) {
    const scope = await loadScope(db);
    const per = periode(inp.dari, inp.sampai, 30);
    let q = `${per.filter}&select=${ORDER_COLS}&order=created_at.desc`;
    if (inp.status) q += `&status=eq.${enc(inp.status)}`;
    if (inp.metode) q += `&metode=eq.${enc(inp.metode)}`;
    switch (inp.kondisi) {
      case 'belum_resi': q += '&no_resi=is.null&status=neq.cancelled'; break;
      case 'gagal_kurir': q += '&mengantar_status=eq.failed'; break;
      case 'flag_risiko': q += '&flag_risiko=is.true'; break;
      case 'retur': q += `&status_tracking=in.(${enc('"RTS"')},${enc('"PACKAGE RETURNED TO SELLER"')})`; break;
      case 'bermasalah': q += `&status_tracking=in.(${enc('"UNDELIVERED"')},${enc('"DELIVERY PROBLEM"')},${enc('"SHIPPING PROBLEM"')})`; break;
      default: break;
    }
    const pids = productIdsFor(scope, inp);
    const rows = (await scopedGetAll(db, scope, 'orders_new', q)).filter((r) => !pids || pids.has(r.product_id));
    const limit = Math.min(Math.max(parseInt(inp.limit, 10) || 10, 1), 30);
    return {
      periode: `${per.dari} s/d ${per.sampai} (WIB)`,
      total_cocok: rows.length,
      ditampilkan: Math.min(limit, rows.length),
      order: rows.slice(0, limit).map((o) => formatOrder(scope, o, ctx.allowPii)),
    };
  },

  async botwa_cari_order(db, inp, ctx) {
    const scope = await loadScope(db);
    const kata = cleanTerm(inp.kata);
    if (kata.length < 3) return { error: 'Kata kunci terlalu pendek (min 3 karakter).' };
    let digits = kata.replace(/\D/g, '');
    if (digits.startsWith('62')) digits = digits.slice(2);
    else if (digits.startsWith('0')) digits = digits.slice(1);
    const looksResi = /[a-z]/i.test(kata) && /\d/.test(kata) && !/\s/.test(kata) && kata.length >= 8;
    let filter;
    if (looksResi) filter = `no_resi=ilike.${enc(`*${kata}*`)}`;
    else if (digits.length >= 4 && /^[\d\s+-]+$/.test(kata)) filter = `customer_phone=like.${enc(`*${digits}*`)}`;
    else filter = `customer_nama=ilike.${enc(`*${kata}*`)}`;
    const rows = await db.get('orders_new', `?user_id=in.${scope.inIds}&${filter}&select=${ORDER_COLS}&order=created_at.desc&limit=5`);
    return { ditemukan: rows.length, order: rows.map((o) => formatOrder(scope, o, ctx.allowPii)) };
  },

  async botwa_transfer_qc(db, inp, ctx) {
    const scope = await loadScope(db);
    const status = inp.status || 'pending';
    let q = 'select=user_id,product_id,product_nama,customer_nama,customer_phone,nominal,bank,tanggal_tf,total,qty,qc_status,qc_note,created_at&order=created_at.desc';
    if (status !== 'semua') q += `&qc_status=eq.${enc(status)}`;
    if (inp.dari || inp.sampai) q += `&${periode(inp.dari, inp.sampai).filter}`;
    const rows = await scopedGetAll(db, scope, 'transfer_qc', q, 2000);
    return {
      status,
      jumlah: rows.length,
      total_rp: rupiah(rows.reduce((s, r) => s + (r.total || 0), 0)),
      daftar: rows.slice(0, 15).map((r) => ({
        masuk: wibDateTime(r.created_at),
        ...prodInfo(scope, r.product_id, r.product_nama),
        cs: csName(scope, r.user_id),
        customer: maskNama(r.customer_nama, ctx.allowPii),
        hp: maskHp(r.customer_phone, ctx.allowPii),
        nominal: r.nominal, bank: r.bank, tanggal_tf: r.tanggal_tf,
        total_rp: r.total, qty: r.qty, qc_status: r.qc_status,
        qc_note: trunc(scrubText(r.qc_note, ctx.allowPii), 120),
      })),
    };
  },

  async botwa_percakapan(db, inp, ctx) {
    const scope = await loadScope(db);
    const per = periode(inp.dari, inp.sampai);
    const pids = productIdsFor(scope, inp);
    const rows = (await scopedGetAll(db, scope, 'conversations',
      `${per.filter}&select=user_id,product_id,sumber,status,prioritas,ringkasan,created_at&order=created_at.desc`))
      .filter((r) => !pids || pids.has(r.product_id));
    const count = (f) => rows.reduce((a, r) => { const k = f(r) || '-'; a[k] = (a[k] || 0) + 1; return a; }, {});
    return {
      periode: `${per.dari} s/d ${per.sampai} (WIB)`,
      total: rows.length,
      per_status: count((r) => r.status),
      per_sumber: count((r) => r.sumber),
      per_produk: count((r) => { const p = prodInfo(scope, r.product_id); return `${p.produk} (${p.advertiser})`; }),
      eskalasi_terbaru: rows.filter((r) => r.status === 'eskalasi').slice(0, 10).map((r) => ({
        masuk: wibDateTime(r.created_at),
        ...prodInfo(scope, r.product_id),
        cs: csName(scope, r.user_id),
        // ringkasan chat bisa berisi alamat/HP customer → hanya kalau grup boleh lihat data pribadi
        ringkasan: ctx.allowPii ? trunc(r.ringkasan, 200) : undefined,
      })),
    };
  },

  async botwa_followup(db, inp) {
    const scope = await loadScope(db);
    const per = periode(inp.dari, inp.sampai, 7);
    const pids = scope.products.map((p) => p.id);
    if (!pids.length) return { total: 0 };
    // followup_queue tidak punya user_id → dikunci lewat product_id milik ADSY
    const rows = await db.getAll('followup_queue',
      `?product_id=in.(${pids.join(',')})&fu_day=gte.${per.dari}&fu_day=lte.${per.sampai}&select=product_id,fu_stage,status,fu_day`);
    const agg = {};
    rows.forEach((r) => { const k = `${r.fu_stage}/${r.status}`; agg[k] = (agg[k] || 0) + 1; });
    return { periode: `${per.dari} s/d ${per.sampai} (WIB)`, total: rows.length, per_tahap_status: agg };
  },

  async botwa_daftar_produk(db) {
    const scope = await loadScope(db);
    return {
      produk: scope.products.map((p) => ({
        nama: p.nama, advertiser: p.advertiser || '-', harga_rp: p.harga,
        aktif: p.aktif, wa: p.wa_status || '-', cs: csName(scope, p.user_id),
      })),
    };
  },
};

module.exports = { source: 'botwa', definitions, handlers, _test: { productIdsFor, formatOrder } };
