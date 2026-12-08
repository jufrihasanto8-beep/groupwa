/**
 * WA_MODE=own — bot pakai nomor WhatsApp sendiri.
 * Baileys jalan di proses ini (harus server yang nyala terus, misal VPS + pm2). Scan QR sekali,
 * sesi disimpan di folder auth_info/ (JANGAN di-commit, isinya kunci login WA).
 *
 * Bot TIDAK membalas chat pribadi, hanya grup yang terdaftar di config/groups.json.
 */
const fs = require('fs');
const path = require('path');
const pino = require('pino');
const qrTerm = require('qrcode-terminal');
const {
  default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const { handleGroupMessage } = require('../handler');
const { detectTrigger, jidUser } = require('./trigger');

const AUTH_DIR = path.join(__dirname, '..', '..', 'auth_info');
let sock = null;

function textOf(m) {
  if (!m) return '';
  return m.conversation || m.extendedTextMessage?.text || m.imageMessage?.caption || m.videoMessage?.caption || '';
}

async function sendText(jid, text) {
  if (!sock) throw new Error('WA belum terhubung');
  // jeda kecil biar terasa manusiawi dan tidak spam
  await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200));
  return sock.sendMessage(jid, { text });
}

async function onMessage(msg) {
  if (msg.key.fromMe) return;
  const jid = msg.key.remoteJid || '';
  if (!jid.endsWith('@g.us')) return; // hanya grup
  const m = msg.message;
  const text = textOf(m).trim();
  if (!text) return;

  const ctxInfo = m.extendedTextMessage?.contextInfo || m.imageMessage?.contextInfo || m.videoMessage?.contextInfo || null;
  const botIds = new Set([jidUser(sock.user?.id), jidUser(sock.user?.lid)].filter(Boolean));
  const trig = detectTrigger(text, {
    mentionedJids: ctxInfo?.mentionedJid || [],
    quotedParticipant: ctxInfo?.quotedMessage ? ctxInfo?.participant : null,
    botIds,
  });
  if (!trig.triggered) return;

  // Bantu cari JID grup saat setup: "bot, !jid" cuma ditulis ke log, tidak dibalas
  if (/^!jid$/i.test(trig.text)) {
    console.log(`[wa] JID grup ini: ${jid}`);
    return;
  }

  const answer = await handleGroupMessage({
    groupJid: jid,
    msgId: msg.key.id,
    senderName: msg.pushName,
    text: trig.text,
    quotedText: ctxInfo?.quotedMessage ? textOf(ctxInfo.quotedMessage).slice(0, 1500) : '',
  });
  if (answer) await sendText(jid, answer);
}

async function start() {
  if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch { /* pakai default Baileys */ }

  sock = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    printQRInTerminal: false,
    logger: pino({ level: 'silent' }),
    browser: ['Ubuntu', 'Chrome', '120.0.0.0'],
    markOnlineOnConnect: false,
    syncFullHistory: false,
  });

  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('[wa] Scan QR ini dari WhatsApp nomor bot → Perangkat Tertaut → Tautkan perangkat:');
      qrTerm.generate(qr, { small: true });
    }
    if (connection === 'open') {
      console.log(`[wa] ✅ Terhubung sebagai ${jidUser(sock.user?.id)}`);
      try { require('../index').setWaConnected(true); } catch {}
    }
    if (connection === 'close') {
      try { require('../index').setWaConnected(false); } catch {}
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        console.error('[wa] Logged out. Hapus folder auth_info/ lalu jalankan ulang untuk scan QR baru.');
        process.exit(1);
      }
      console.log(`[wa] Terputus (${code}), sambung ulang dalam 5 detik...`);
      setTimeout(() => start().catch((e) => console.error('[wa] gagal reconnect:', e.message)), 5000);
    }
  });
  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try { await onMessage(msg); } catch (e) { console.error('[wa] error proses pesan:', e.message); }
    }
  });
}

module.exports = { start, sendText };
