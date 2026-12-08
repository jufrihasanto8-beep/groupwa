/** Log tanya-jawab ke logs/YYYY-MM-DD.jsonl (lokal, bukan ke Supabase). */
const fs = require('fs');
const path = require('path');
const { wibDate } = require('./util');

const DIR = path.join(__dirname, '..', 'logs');

function logEvent(obj) {
  try {
    if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
    fs.appendFileSync(path.join(DIR, `${wibDate()}.jsonl`), JSON.stringify({ at: new Date().toISOString(), ...obj }) + '\n');
  } catch (e) {
    console.error('[log] gagal tulis log:', e.message);
  }
}

module.exports = { logEvent };
