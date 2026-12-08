/** Helper tanggal (WIB), angka, dan teks. */
const WIB_OFFSET_MS = 7 * 3600e3;

function wibDate(d = new Date()) {
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}
function wibDateTime(iso) {
  if (!iso) return null;
  return new Date(new Date(iso).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 16).replace('T', ' ');
}
function addDays(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function validYmd(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(`${s}T00:00:00Z`));
}
/**
 * Periode WIB → filter PostgREST pada kolom tanggal (UTC). Default: hari ini. Maks 92 hari.
 * Hasil: { dari, sampai, filter } dengan filter siap ditempel ke query string.
 */
function periode(dari, sampai, defaultDays = 1, column = 'created_at') {
  const today = wibDate();
  let end = validYmd(sampai) ? sampai : today;
  let start = validYmd(dari) ? dari : addDays(end, -(defaultDays - 1));
  if (start > end) [start, end] = [end, start];
  if ((new Date(end) - new Date(start)) / 864e5 > 92) start = addDays(end, -92);
  const gte = `${start}T00:00:00+07:00`;
  const lt = `${addDays(end, 1)}T00:00:00+07:00`;
  const enc = encodeURIComponent;
  return { dari: start, sampai: end, filter: `${column}=gte.${enc(gte)}&${column}=lt.${enc(lt)}` };
}
/** Normalisasi nama buat pencocokan longgar: "Serumm Notellii" ≈ "notelli" */
function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(.)\1+/g, '$1');
}
function looseMatch(value, query) {
  const q = norm(query);
  if (!q) return true;
  const v = norm(value);
  return v.includes(q) || (v.length >= 4 && q.includes(v));
}
/** Bersihkan input user sebelum masuk filter PostgREST */
function cleanTerm(s, max = 60) {
  return String(s || '').replace(/[*,()%\\"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function trunc(s, n) {
  if (s === null || s === undefined) return s;
  s = String(s);
  return s.length > n ? s.slice(0, n) + '…' : s;
}
// Angka dari DB ("1250000.50") atau teks rupiah ("Rp1.250.000", "1.250.000,5").
function num(v) {
  if (v == null || v === '') return 0;
  if (typeof v !== 'string') { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  const t = v.trim();
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const n = Number(t.replace(/[^\d,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
}
const rupiah = (n) => Math.round(num(n));

module.exports = { wibDate, wibDateTime, addDays, validYmd, periode, norm, looseMatch, cleanTerm, trunc, num, rupiah };
