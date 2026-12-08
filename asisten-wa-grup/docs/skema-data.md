# Skema data (dibaca read-only lewat Supabase, 7 Des 2026)

Kolom rahasia sengaja tidak ditulis di sini dan diblok di `src/supabase.js`.
Jumlah baris perkiraan per 7 Des 2026.

## BotWa (`hdplngjvthwcmgkehmvy`), sumber `botwa`

Kunci data ADSY: `companies` (name='Adsy', 7 user di `assigned_user_ids`) → semua tabel ber-`user_id` difilter `user_id=in.(...)`. Company lain di DB: Idola Group (JANGAN dibaca).

| Tabel | ±Baris | Kolom penting |
|---|---|---|
| companies | 2 | id, name, assigned_user_ids[], aktif |
| users | 13 | id, name, store, role, approved, group_jid/qc_group_jid/ops_group_jid/pengiriman_group_jid (+ _nama) |
| products | 27 | id, user_id, nama, harga, aktif, advertiser, admin_nama, sku, wa_status, wa_session_id, wa_phone, asal_pengiriman, laporan_advertiser/produk/platform/channel |
| conversations | 2.2rb | id, user_id, customer_id, product_id, sumber (form/inbound/ctwa), status (baru/diproses/eskalasi/selesai), prioritas, state (jsonb), ringkasan, last_msg_at, created_at |
| conv_messages | 31rb | id, conversation_id, role (ai/cs/customer), isi, media, wamid, created_at |
| customers | 2.1rb | id, user_id, wa_number, nama, alamat (jsonb), total_order, last_order_at, rts_total, rts_retur, wilayah_risk |
| orders_new | 490 | id, user_id, customer_id, conversation_id, product_id, product_nama, customer_nama, customer_phone, alamat (jsonb: jalan, kelurahan, kecamatan, kabupaten, provinsi, kodepos), metode (cod/transfer), qty, harga, ongkir, ongkir_after_promo, fee_cod, total, ekspedisi, kurir, status (pending/dikirim/selesai/cancelled), no_resi, status_tracking, tracking_lokasi, sampai, sampai_at, mengantar_status (sent/pending/failed), mengantar_error, flag_risiko, alasan_flag, validation_note, validation_fixes, created_at |
| transfer_qc | 78 | id, user_id, product_id, product_nama, customer_nama, customer_phone, nominal, bank, tanggal_tf, total, qty, qc_status (pending/approved/rejected), qc_note, qc_at, bukti_url, created_at |
| followup_queue | 940 | id, conversation_id, product_id, fu_stage, fu_day, status, created_at (tidak ada user_id: kunci lewat product_id ADSY) |
| daily_summaries | 9 | tanggal, product_id, product_name, advertiser, stats (jsonb), ringkasan_text, sent |
| promos, knowledge_base, sops, faqs, ad_mapping, courier_whitelist, couriers_grade, spin_results, wilayah_id | - | tabel pendukung, belum dipakai bot |

Diblok: `configs`, `webhook_logs`, dan kolom seperti users.password, users.anthropic_key, users.mengantar_key, products.ai_api_key, products.gmail_refresh_token, companies.password_hash, transfer_qc.rekening_tujuan.

## Autopilot (`pmkdgddonyqzyhsrgkwe`), sumber `autopilot`

Asumsi: seluruh DB adalah data ADSY (22 profil advertiser + 1 admin). Belum dikonfirmasi.

| Tabel | ±Baris | Kolom penting |
|---|---|---|
| profiles | 22 | id, name, role (advertiser/admin), status |
| products | - | id, name, is_active, target_cpr, target_roas, target_cpr_ctwa, target_cpc, price |
| topup_requests | 966 | id, user_id, user_name, product_id, ad_account_name, topup_ad_account_id, nominal_request, nominal_disetujui, status (approved/rejected), extracted_data (jsonb: omset, spend, cpr, cpc, results, caq_pct, platform, date_range, payment_method), ai_recommendation (jsonb: level, recommendation_pct, reason), catatan_advertiser, finance_acc, finance_acc_at, created_at |
| topup_ad_accounts | 52 | id, user_id, product_id, nama_akun, saldo_saat_ini, jangkauan_saldo, ad_type, payment_method, laporan_assignment |
| topup_ad_account_logs | 1.8rb | ad_account_id, type, amount, request_id, tanggal, catatan |
| campaigns | 53 | name, status (ACTIVE/PAUSED), daily_budget, autopilot_enabled, current_phase, days_running, product_id, last_synced (masih kosong), spend_*/cpr/roas (masih 0) |
| action_logs | 696 | campaign_name, action_type (create/delete/pause/resume/increase_budget/winner/phase_advance/phase_hold), description, reason, status, created_at |
| autopilot_rules, autopilot_scheme, autopilot_blueprints | - | aturan & skema autopilot |
| ad_accounts, ad_pages, ad_pixels, ad_urls, ad_copies, content_library, image_generations | - | aset iklan |

Diblok total: `linebank_cards` (nomor kartu, CVV), `app_config` (token Meta/Claude), kolom `topup_ad_accounts.kartu_kredit_*`, `topup_requests.approve_token`.
