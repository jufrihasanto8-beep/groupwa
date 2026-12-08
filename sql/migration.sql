-- ============================================================
-- Asisten WA Grup ADSY — tabel dashboard
-- Jalankan di Supabase SQL Editor (project mana saja, asal sama dengan config.js)
-- ============================================================

-- 1. Log tanya-jawab bot
CREATE TABLE IF NOT EXISTS grup_bot_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  group_jid text,
  group_nama text,
  sender text,
  question text,
  answer text,
  tools jsonb DEFAULT '[]',
  stop_reason text,
  error text,
  duration_ms integer,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grup_bot_logs_created ON grup_bot_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_grup_bot_logs_group ON grup_bot_logs (group_jid);

-- 2. Grup yang diaktifkan
CREATE TABLE IF NOT EXISTS grup_bot_groups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  jid text UNIQUE NOT NULL,
  nama text,
  aktif boolean DEFAULT true,
  allow_pii boolean DEFAULT false,
  sources text[] DEFAULT '{botwa,autopilot}',
  semangat boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 3. Setting bot (key-value)
CREATE TABLE IF NOT EXISTS grup_bot_settings (
  key text PRIMARY KEY,
  value text,
  label text,
  updated_at timestamptz DEFAULT now()
);

-- Default settings
INSERT INTO grup_bot_settings (key, value, label) VALUES
  ('model', 'claude-sonnet-4-5-20241022', 'Model Claude'),
  ('effort', 'low', 'Effort (low/medium/high)'),
  ('max_per_hour', '30', 'Maks pertanyaan per grup per jam'),
  ('bot_keywords', 'bot,adsy', 'Kata pemicu (pisah koma)'),
  ('default_allow_pii', 'false', 'Default tampilkan data pribadi'),
  ('semangat_enabled', 'false', 'Pesan semangat aktif'),
  ('semangat_cron', '0 8 * * 1-6', 'Jadwal semangat (cron)'),
  ('semangat_pakai_ai', 'true', 'Pesan semangat pakai AI'),
  ('vps_url', '', 'URL VPS bot (untuk cek status)')
ON CONFLICT (key) DO NOTHING;

-- RLS: biarkan off untuk internal dashboard (atau aktifkan sesuai kebutuhan)
ALTER TABLE grup_bot_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE grup_bot_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE grup_bot_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow_all_grup_bot_logs" ON grup_bot_logs FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_grup_bot_groups" ON grup_bot_groups FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "allow_all_grup_bot_settings" ON grup_bot_settings FOR ALL USING (true) WITH CHECK (true);
