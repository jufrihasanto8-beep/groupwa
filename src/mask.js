/**
 * Penyamaran data pribadi customer. Default: disamarkan.
 * allowPii = true hanya kalau grup diset begitu di config/groups.json.
 */
function maskNama(nama, allowPii) {
  if (!nama) return null;
  if (allowPii) return nama;
  const parts = String(nama).trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
}
function maskHp(hp, allowPii) {
  if (!hp) return null;
  if (allowPii) return hp;
  const d = String(hp).replace(/\D/g, '');
  return d.length >= 4 ? `••••${d.slice(-4)}` : '••••';
}
function lokasi(alamat, allowPii) {
  if (!alamat || typeof alamat !== 'object') return null;
  if (allowPii) {
    return [alamat.jalan, alamat.kelurahan, alamat.kecamatan, alamat.kabupaten, alamat.provinsi, alamat.kodepos]
      .filter(Boolean).join(', ');
  }
  return [alamat.kabupaten, alamat.provinsi].filter(Boolean).join(', ') || null;
}
/** Samarkan nomor HP / angka panjang yang nyelip di teks bebas */
function scrubText(s, allowPii) {
  if (!s || allowPii) return s;
  return String(s).replace(/(\+?62|0)8\d{6,12}/g, '••••').replace(/\b\d{9,}\b/g, '••••');
}

module.exports = { maskNama, maskHp, lokasi, scrubText };
