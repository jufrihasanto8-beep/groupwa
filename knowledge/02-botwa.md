Botwa (nama lain: Adsy Chat) = CS AI WhatsApp ADSY.
- Cara kerja: customer chat ke nomor WA produk (dari form iklan, Click-to-WhatsApp/ctwa, atau inbound) → AI (Claude) jawab, tanya keluhan, hitung ongkir, sampai closing → order masuk ke orders_new → dikirim ke kurir Mengantar → resi & tracking diperbarui otomatis.
- Teknologi: Vercel (serverless api/), Supabase (database BotWa), server Baileys di VPS untuk koneksi WhatsApp (satu server, banyak nomor), Claude Haiku.
- Status chat: baru, diproses, eskalasi (butuh manusia), selesai. Sumber lead: form, ctwa, inbound.
- Metode bayar: COD atau transfer. Transfer harus di-ACC finance dulu di menu QC Transfer (tabel transfer_qc, qc_status pending/approved/rejected); order transfer baru dibuat setelah ACC (perbaikan 7 Des 2026).
- Follow-up otomatis (followup_queue) untuk calon pembeli yang belum closing: cold_lead, ongkir_no_metode, wilayah_no_ongkir, awaiting_bukti_tf. Belum ada follow-up repeat order setelah barang diterima.
- Booking kurir: kalau gagal (mengantar_status = failed) tidak dicoba ulang otomatis, perlu dicek manual.
- Validator order (AI) mengecek order baru; sejak 7 Des 2026 tidak boleh lagi mengubah metode bayar, hanya memberi catatan "perlu dicek".
- Database yang sama juga berisi data Idola Group; bot ini hanya boleh membaca data ADSY.
