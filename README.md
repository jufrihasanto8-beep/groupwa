# Asisten WA Grup ADSY

Bot WhatsApp untuk grup tim ADSY. Ditanya di grup ("bot, closing kemarin berapa?"), dia baca data dari Supabase (read-only) lalu jawab. Bisa juga kirim pesan semangat terjadwal (mati default).

Brief lengkap untuk Claude Code ada di **CLAUDE.md**.

## Isi folder
```
CLAUDE.md               brief project untuk Claude Code (baca ini dulu)
.env.example            semua pengaturan, salin jadi .env
config/groups.example.json  daftar grup yang boleh dijawab
knowledge/*.md          pengetahuan project yang dimasukkan ke bot
src/                    kode bot
scripts/ask.js          tes tanya dari terminal (tanpa WA)
scripts/check-sources.js  cek koneksi Supabase
docs/skema-data.md      tabel & kolom BotWa dan Autopilot
docs/mode-botwa.md      kalau bot numpang nomor Botwa
test/                   tes unit (node --test)
```

## Mulai di laptop
```bash
cd asisten-wa-grup
npm install
cp .env.example .env               # isi ANTHROPIC_API_KEY dan SUPABASE_*_KEY
npm run check                      # semua sumber harus ✓
npm run ask -- "closing kemarin per advertiser"
npm test
```
Lalu buka Claude Code di folder ini (`claude`) dan lanjut dari "Langkah berikutnya" di CLAUDE.md.

Key Supabase ada di dashboard Supabase → Project Settings → API. Bot hanya melakukan GET, tapi service key tetap rahasia: simpan di `.env`, jangan di-commit.

## Nyalakan di WhatsApp (mode nomor sendiri, default)
1. Siapkan nomor WA khusus bot (HP/eSIM yang tetap aktif), masukkan ke grup.
2. `npm start` → scan QR yang muncul dari WA nomor bot (Perangkat Tertaut).
3. Di grup ketik `bot, !jid` → JID grup muncul di log terminal (bot tidak membalas).
4. `cp config/groups.example.json config/groups.json`, isi JID, simpan. Tidak perlu restart (dibaca tiap pesan).
5. Tes: `bot, closing hari ini?`

## Jalankan terus di VPS
```bash
npm install --omit=dev
npm i -g pm2
pm2 start src/index.js --name asisten-wa-grup
pm2 logs asisten-wa-grup     # scan QR pertama kali dari sini
pm2 save && pm2 startup
```
Folder `auth_info/` menyimpan login WA. Kalau dihapus, harus scan QR lagi.

## Menambah Supabase lain
Di `.env`:
```
SUPABASE_SOURCES=botwa,autopilot,gudang
SUPABASE_GUDANG_URL=https://xxxx.supabase.co
SUPABASE_GUDANG_KEY=...
SUPABASE_GUDANG_DESC=Stok gudang dan pengiriman harian
SUPABASE_GUDANG_TABLES=stok,pengiriman
```
`npm run check`, lalu tanya "bot, stok produk X berapa?". Tambahkan `"gudang"` ke `sources` grup di `config/groups.json` kalau grup itu dibatasi.

## Contoh pertanyaan
- bot, closing dan omset kemarin per advertiser
- bot, CR Notelli minggu ini
- bot, order yang belum dapat resi
- bot, transfer yang belum di-ACC
- bot, akun iklan yang boros kemarin
- bot, saldo akun iklan Primagold
- bot, jelasin alur order Botwa
