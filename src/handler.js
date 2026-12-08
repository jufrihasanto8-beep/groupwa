/**
 * Logika pesan grup, sama untuk kedua mode WA (own / botwa).
 * Input: pesan yang SUDAH dipastikan memanggil bot (mention / reply ke bot / kata pemicu).
 * Output: teks balasan (atau null kalau tidak perlu balas).
 */
const config = require('./config');
const agent = require('./agent');
const { logEvent } = require('./log');
const { trunc } = require('./util');

const HELP_TEXT = `Halo! Aku Asisten ADSY 🤖
Mention aku atau awali pesan dengan *bot,* lalu tanya, misal:
• bot, closing hari ini berapa?
• bot, omset kemarin per advertiser
• bot, akun iklan yang boros kemarin
• bot, order yang belum dapat resi
• bot, transfer yang belum di-ACC
• bot, jelasin cara kerja Autopilot`;

const BUSY_TEXT = 'Lagi banyak pertanyaan nih, aku istirahat bentar ya. Coba lagi sekitar sejam lagi 🙏';
const ERROR_TEXT = 'Maaf, aku lagi nggak bisa ambil datanya sekarang. Coba tanya lagi sebentar ya 🙏';

// Rate limit per grup (di memori; reset kalau proses restart)
const hits = new Map();
function overLimit(groupJid) {
  const now = Date.now();
  const arr = (hits.get(groupJid) || []).filter((t) => now - t < 3600e3);
  arr.push(now);
  hits.set(groupJid, arr);
  return arr.length - config.maxPerHour; // >0 = lewat batas
}

// Dedup id pesan (Baileys kadang double-fire)
const seen = new Map();
function isDuplicate(msgId) {
  if (!msgId) return false;
  const now = Date.now();
  for (const [k, t] of seen) if (now - t > 120e3) seen.delete(k);
  if (seen.has(msgId)) return true;
  seen.set(msgId, now);
  return false;
}

function findGroup(groupJid) {
  return config.loadGroups().find((g) => g.jid === groupJid && g.aktif !== false) || null;
}

/**
 * @param {{groupJid:string, msgId?:string, senderName?:string, senderNumber?:string, text:string, quotedText?:string}} m
 * @returns {Promise<string|null>}
 */
async function handleGroupMessage(m) {
  if (isDuplicate(m.msgId)) return null;
  const group = findGroup(m.groupJid);
  if (!group) {
    console.log(`[handler] Grup belum terdaftar, diabaikan: ${m.groupJid} (tambahkan ke config/groups.json kalau mau diaktifkan)`);
    return null;
  }

  const over = overLimit(m.groupJid);
  if (over > 0) return over === 1 ? BUSY_TEXT : null;

  const question = String(m.text || '').trim().slice(0, 1000);
  if (question.replace(/[^a-z0-9]/gi, '').length < 3) return HELP_TEXT;

  const t0 = Date.now();
  let answer = '';
  let toolLog = [];
  let error = null;
  let stop = null;
  try {
    ({ answer, toolLog, stop } = await agent.ask({
      question,
      quotedText: m.quotedText,
      senderName: trunc(m.senderName || '', 40),
      allowPii: group.allow_pii ?? config.defaultAllowPii,
      sources: group.sources,
    }));
  } catch (e) {
    error = e.message;
    console.error('[handler] error:', e.message);
  }
  if (!answer) answer = ERROR_TEXT;

  logEvent({
    group: m.groupJid, group_nama: group.nama || null, msg_id: m.msgId || null,
    sender: trunc(m.senderName || '', 40),
    question, answer: trunc(answer, 4000), tools: toolLog, stop, error, ms: Date.now() - t0,
  });
  return answer;
}

module.exports = { handleGroupMessage, HELP_TEXT, _test: { overLimit, isDuplicate } };
