/**
 * Semua pengaturan dibaca dari .env di sini, supaya file lain tidak baca process.env langsung.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const bool = (v, def = false) => (v === undefined || v === '' ? def : /^(1|true|yes|ya)$/i.test(String(v)));
const int = (v, def) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : def);
const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

/** Sumber Supabase dari env: SUPABASE_SOURCES=botwa,autopilot,... */
function loadSources() {
  const names = list(process.env.SUPABASE_SOURCES).map((n) => n.toLowerCase());
  const sources = {};
  for (const name of names) {
    const up = name.toUpperCase().replace(/[^A-Z0-9]/g, '_');
    const url = process.env[`SUPABASE_${up}_URL`];
    const key = process.env[`SUPABASE_${up}_KEY`];
    if (!url || !key || /isi-key/.test(key)) {
      console.warn(`[config] Sumber "${name}" dilewati: SUPABASE_${up}_URL / _KEY belum diisi`);
      continue;
    }
    sources[name] = {
      name,
      url: url.replace(/\/+$/, ''),
      key,
      desc: process.env[`SUPABASE_${up}_DESC`] || '',
      tables: list(process.env[`SUPABASE_${up}_TABLES`]),
      dateColumn: process.env[`SUPABASE_${up}_DATE_COLUMN`] || 'created_at',
    };
  }
  return sources;
}

/** Grup yang boleh dijawab: Supabase (utama) + config/groups.json (fallback) */
function loadGroups() {
  // Kalau ada cache dari Supabase, pakai itu
  if (config && config._supabaseGroups && config._supabaseGroups.length) {
    return config._supabaseGroups;
  }
  // Fallback ke file lokal
  const file = path.join(__dirname, '..', 'config', 'groups.json');
  if (!fs.existsSync(file)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (raw.groups || []).filter((g) => g && g.jid);
  } catch (e) {
    console.error('[config] config/groups.json tidak bisa dibaca:', e.message);
    return [];
  }
}

const config = {
  anthropic: {
    apiKey: process.env.ANTHROPIC_API_KEY,
    model: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',
    effort: process.env.ANTHROPIC_EFFORT || 'low',
    fallbacks: process.env.ANTHROPIC_FALLBACKS ?? 'default',
  },
  wa: {
    mode: (process.env.WA_MODE || 'own').toLowerCase(),
    keywords: list(process.env.BOT_KEYWORDS || 'bot,adsy').map((k) => k.toLowerCase()),
    httpPort: int(process.env.HTTP_PORT, 3100),
    botwa: {
      baileysUrl: (process.env.BOTWA_BAILEYS_URL || '').replace(/\/+$/, ''),
      secret: process.env.BOTWA_WEBHOOK_SECRET || '',
      sessionId: process.env.BOTWA_SESSION_ID || '',
    },
  },
  dashboard: {
    url: (process.env.SUPABASE_DASHBOARD_URL || '').replace(/\/+$/, ''),
    key: process.env.SUPABASE_DASHBOARD_KEY || '',
  },
  companyName: process.env.COMPANY_NAME || 'Adsy',
  defaultAllowPii: bool(process.env.DEFAULT_ALLOW_PII, false),
  maxPerHour: int(process.env.MAX_PER_HOUR, 30),
  semangat: {
    enabled: bool(process.env.SEMANGAT_ENABLED, false),
    cron: process.env.SEMANGAT_CRON || '0 8 * * 1-6',
    pakaiAi: bool(process.env.SEMANGAT_PAKAI_AI, true),
  },
  timezone: 'Asia/Jakarta',
  sources: loadSources(),
  loadGroups,
  /** Cache grup dari Supabase (di-refresh oleh index.js) */
  _supabaseGroups: null,
};

module.exports = config;
