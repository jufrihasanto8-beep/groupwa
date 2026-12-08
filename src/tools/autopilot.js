/**
 * Tool untuk sumber "autopilot" (Supabase Adsy Autopilot: iklan + topup advertiser).
 *
 * Asumsi (belum dikonfirmasi Alam): seluruh isi DB Autopilot adalah data ADSY,
 * jadi tidak ada filter company di sini. Kalau ternyata ada tim lain, tambahkan filter di sini.
 *
 * Catatan data (cek 7 Des 2026):
 *  - topup_requests.extracted_data dibaca AI dari screenshot advertiser: omset, spend, cpr, results,
 *    caq_pct, platform, date_range. Topup di hari D biasanya melaporkan hari D-1. Angka bisa salah baca.
 *  - campaigns.spend_*, cpr, roas masih 0 dan last_synced kosong: sinkron Meta belum pernah jalan.
 *  - Tabel kartu (linebank_cards, kolom kartu_kredit_*) DIBLOK di src/supabase.js.
 */
const { periode, wibDateTime, looseMatch, num, rupiah, trunc } = require('../util');

const DATE = { type: 'string', description: 'YYYY-MM-DD (WIB)' };
const CAQ_BOROS_PCT = 70;

let productCache = { at: 0, map: null };
async function productNames(db) {
  if (productCache.map && Date.now() - productCache.at < 10 * 60e3) return productCache.map;
  const rows = await db.get('products', '?select=id,name,is_active,target_cpr,target_roas');
  productCache = { at: Date.now(), map: new Map(rows.map((r) => [r.id, r])) };
  return productCache.map;
}

const definitions = [
  {
    name: 'autopilot_topup_iklan',
    description: 'Laporan iklan dari topup advertiser ADSY (Autopilot): total topup disetujui, omset dan spend yang dilaporkan, CAQ (spend/omset), dirinci per advertiser, produk, atau akun iklan. Akun boros = CAQ > 70% atau omset 0. Default hari ini. Ingat: topup hari D biasanya melaporkan iklan hari D-1.',
    input_schema: {
      type: 'object',
      properties: {
        dari: DATE, sampai: DATE,
        advertiser: { type: 'string', description: 'Nama advertiser (cocok sebagian), misal Muzaki, Arif, Akmal.' },
        produk: { type: 'string', description: 'Nama produk (cocok sebagian), misal notelli, primagold.' },
        kelompok: { type: 'string', enum: ['advertiser', 'produk', 'akun'], description: 'Default advertiser.' },
        status: { type: 'string', enum: ['approved', 'rejected', 'pending', 'semua'], description: 'Default approved.' },
      },
    },
  },
  {
    name: 'autopilot_kampanye',
    description: 'Status kampanye Meta di Autopilot: jumlah ACTIVE/PAUSED, daftar kampanye aktif dengan budget harian dan apakah autopilot nyala. Angka spend/CPR di tabel ini belum tersinkron (selalu 0), jangan dipakai sebagai angka performa.',
    input_schema: { type: 'object', properties: { status: { type: 'string', enum: ['ACTIVE', 'PAUSED', 'semua'] } } },
  },
  {
    name: 'autopilot_log_aksi',
    description: 'Log aksi Autopilot terbaru (create, pause, resume, increase_budget, winner, delete, phase_advance).',
    input_schema: { type: 'object', properties: { dari: DATE, sampai: DATE, limit: { type: 'integer', description: 'Default 15, maks 40.' } } },
  },
  {
    name: 'autopilot_saldo_akun',
    description: 'Saldo akun iklan topup ADSY: nama akun, produk, saldo saat ini, jangkauan saldo. Bisa difilter produk.',
    input_schema: { type: 'object', properties: { produk: { type: 'string' } } },
  },
];

const handlers = {
  async autopilot_topup_iklan(db, inp) {
    const per = periode(inp.dari, inp.sampai);
    const status = inp.status || 'approved';
    let q = `?${per.filter}&select=user_name,product_id,ad_account_name,status,nominal_request,nominal_disetujui,extracted_data,created_at&order=created_at.desc`;
    if (status !== 'semua') q += `&status=eq.${encodeURIComponent(status)}`;
    const [rows, prods] = await Promise.all([db.getAll('topup_requests', q, 3000), productNames(db)]);
    const items = rows
      .map((r) => {
        const ed = r.extracted_data || {};
        return {
          advertiser: r.user_name || '-',
          produk: prods.get(r.product_id)?.name || '-',
          akun: r.ad_account_name || '-',
          topup: num(r.nominal_disetujui ?? r.nominal_request),
          omset: num(ed.omset),
          spend: num(ed.spend),
          results: num(ed.results),
          platform: ed.platform || null,
          laporan_tgl: ed.date_range || null,
          masuk: wibDateTime(r.created_at),
        };
      })
      .filter((x) => looseMatch(x.advertiser, inp.advertiser) && looseMatch(x.produk, inp.produk));

    const by = inp.kelompok || 'advertiser';
    const g = new Map();
    for (const x of items) {
      const k = x[by];
      if (!g.has(k)) g.set(k, { nama: k, jumlah_topup: 0, topup_rp: 0, omset_rp: 0, spend_rp: 0 });
      const a = g.get(k);
      a.jumlah_topup += 1; a.topup_rp += x.topup; a.omset_rp += x.omset; a.spend_rp += x.spend;
    }
    const groups = [...g.values()].map((a) => {
      const caq = a.omset_rp ? +((a.spend_rp / a.omset_rp) * 100).toFixed(1) : null;
      return { ...a, topup_rp: rupiah(a.topup_rp), omset_rp: rupiah(a.omset_rp), spend_rp: rupiah(a.spend_rp), caq_pct: caq, boros: a.omset_rp === 0 || (caq !== null && caq > CAQ_BOROS_PCT) };
    }).sort((a, b) => b.omset_rp - a.omset_rp);

    const tot = items.reduce((s, x) => ({ topup: s.topup + x.topup, omset: s.omset + x.omset, spend: s.spend + x.spend }), { topup: 0, omset: 0, spend: 0 });
    return {
      periode_topup: `${per.dari} s/d ${per.sampai} (WIB, tanggal topup masuk)`,
      status,
      jumlah_topup: items.length,
      total_topup_rp: rupiah(tot.topup),
      total_omset_dilaporkan_rp: rupiah(tot.omset),
      total_spend_dilaporkan_rp: rupiah(tot.spend),
      caq_total_pct: tot.omset ? +((tot.spend / tot.omset) * 100).toFixed(1) : null,
      [`per_${by}`]: groups.slice(0, 30),
      catatan: 'Omset & spend dibaca AI dari screenshot advertiser (bisa salah baca). Topup hari D biasanya melaporkan iklan hari D-1. Boros = CAQ > 70% atau omset 0.',
    };
  },

  async autopilot_kampanye(db, inp) {
    const status = inp.status || 'semua';
    let q = '?select=name,status,daily_budget,autopilot_enabled,current_phase,days_running,last_synced,product_id,created_at&order=created_at.desc';
    if (status !== 'semua') q += `&status=eq.${status}`;
    const [rows, prods] = await Promise.all([db.getAll('campaigns', q, 2000), productNames(db)]);
    const perStatus = rows.reduce((a, r) => ((a[r.status || '-'] = (a[r.status || '-'] || 0) + 1), a), {});
    const aktif = rows.filter((r) => r.status === 'ACTIVE');
    return {
      total: rows.length,
      per_status: perStatus,
      budget_harian_aktif_rp: rupiah(aktif.reduce((s, r) => s + num(r.daily_budget), 0)),
      aktif: aktif.slice(0, 20).map((r) => ({
        nama: trunc(r.name, 80), produk: prods.get(r.product_id)?.name || '-',
        budget_harian_rp: rupiah(r.daily_budget), autopilot: !!r.autopilot_enabled,
        fase: r.current_phase, hari_jalan: r.days_running,
        terakhir_sinkron: wibDateTime(r.last_synced) || 'belum pernah',
      })),
    };
  },

  async autopilot_log_aksi(db, inp) {
    const per = periode(inp.dari, inp.sampai, 30);
    const limit = Math.min(Math.max(parseInt(inp.limit, 10) || 15, 1), 40);
    const rows = await db.get('action_logs', `?${per.filter}&select=campaign_name,action_type,description,reason,status,created_at&order=created_at.desc&limit=${limit}`);
    return {
      periode: `${per.dari} s/d ${per.sampai} (WIB)`,
      jumlah: rows.length,
      log: rows.map((r) => ({
        waktu: wibDateTime(r.created_at), kampanye: trunc(r.campaign_name, 60), aksi: r.action_type,
        status: r.status, keterangan: trunc(r.description, 120), alasan: trunc(r.reason, 120),
      })),
    };
  },

  async autopilot_saldo_akun(db, inp) {
    const [rows, prods] = await Promise.all([
      db.get('topup_ad_accounts', '?select=nama_akun,product_id,saldo_saat_ini,jangkauan_saldo,ad_type,updated_at&order=nama_akun.asc&limit=500'),
      productNames(db),
    ]);
    const list = rows
      .map((r) => ({
        akun: r.nama_akun, produk: prods.get(r.product_id)?.name || '-', tipe: r.ad_type || null,
        saldo_rp: rupiah(r.saldo_saat_ini), jangkauan_saldo_rp: rupiah(r.jangkauan_saldo),
        diupdate: wibDateTime(r.updated_at),
      }))
      .filter((x) => looseMatch(x.produk, inp.produk));
    return { jumlah_akun: list.length, total_saldo_rp: rupiah(list.reduce((s, x) => s + x.saldo_rp, 0)), akun: list.slice(0, 40) };
  },
};

module.exports = { source: 'autopilot', definitions, handlers };
