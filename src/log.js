/** Log tanya-jawab ke file lokal DAN Supabase dashboard. */
const fs = require('fs');
const path = require('path');
const { wibDate } = require('./util');
const dashboardDb = require('./dashboard-db');

const DIR = path.join(__dirname, '..', 'logs');

function logEvent(obj) {
  // 1. Log ke file lokal (tetap ada sebagai backup)
  try {
    if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
    fs.appendFileSync(path.join(DIR, `${wibDate()}.jsonl`), JSON.stringify({ at: new Date().toISOString(), ...obj }) + '\n');
  } catch (e) {
    console.error('[log] gagal tulis file:', e.message);
  }

  // 2. Log ke Supabase dashboard (async, tidak blocking)
  if (dashboardDb.enabled() && !obj.semangat) {
    dashboardDb.insert('grup_bot_logs', {
      group_jid: obj.group || null,
      group_nama: obj.group_nama || null,
      sender: obj.sender || null,
      question: obj.question || null,
      answer: (obj.answer || '').slice(0, 4000),
      tools: obj.tools || [],
      stop_reason: obj.stop || null,
      error: obj.error || null,
      duration_ms: obj.ms || null,
    }).catch(() => {}); // jangan crash kalau gagal
  }
}

module.exports = { logEvent };
