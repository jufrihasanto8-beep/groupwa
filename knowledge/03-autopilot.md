Adsy Autopilot = aplikasi internal untuk iklan Meta dan topup saldo iklan advertiser.
- Teknologi: Vercel + Supabase (database Autopilot).
- Topup: advertiser mengajukan topup + screenshot hasil iklan. AI membaca screenshot (omset, spend, CPR, results, CAQ, platform, tanggal laporan) dan memberi rekomendasi (level + persen yang disarankan). Finance meng-ACC dan transfer. Topup di hari D biasanya melaporkan iklan hari D-1.
- Akun iklan topup (topup_ad_accounts) punya saldo saat ini dan jangkauan saldo; tiap akun terkait satu produk.
- Kampanye: dibuat dari Autopilot ke Meta, punya fase (current_phase), budget harian, dan bisa di-autopilot (pause/naik budget otomatis lewat autopilot_rules). Per Des 2026 sinkron statistik Meta belum jalan, jadi angka spend/CPR di tabel campaigns masih 0.
- Lain-lain: generator gambar iklan (image_generations), perpustakaan konten (content_library), log aksi autopilot (action_logs).
