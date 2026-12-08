/**
 * WA_MODE=botwa — numpang nomor WA Botwa.
 *
 * Alur: server Baileys Botwa (VPS) → POST /webhook/group di sini → jawab → kirim balik lewat
 * POST {BOTWA_BAILEYS_URL}/send (endpoint yang sudah ada di server Baileys Botwa).
 *
 * Syarat di sisi Botwa (BELUM ada di production): server Baileys harus meneruskan pesan grup.
 * Kode untuk itu sudah ada di PR #3 repo Botwa (processGroupIncoming di baileys-server/index.js),
 * dengan GROUP_WEBHOOK_URL diarahkan ke server ini. Lihat docs/mode-botwa.md.
 *
 * Payload yang diterima (format PR #3):
 * { is_group, session_id, group_jid, push_name, msg_id, message, quoted_text, trigger, secret }
 * Teks sudah dibersihkan dari mention/kata pemicu oleh server Baileys.
 */
const express = require('express');
const crypto = require('crypto');
const config = require('../config');
const { handleGroupMessage } = require('../handler');

const { baileysUrl, secret, sessionId } = config.wa.botwa;

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

async function sendText(groupJid, text) {
  const res = await fetch(`${baileysUrl}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, session_id: sessionId, wa_number: groupJid, message: text }),
  });
  if (!res.ok) throw new Error(`Botwa /send HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

function start() {
  if (!baileysUrl || !secret || !sessionId) {
    throw new Error('WA_MODE=botwa butuh BOTWA_BAILEYS_URL, BOTWA_WEBHOOK_SECRET, BOTWA_SESSION_ID di .env');
  }
  const app = express();
  app.use(express.json({ limit: '200kb' }));
  app.get('/health', (_req, res) => res.json({ ok: true }));

  app.post('/webhook/group', async (req, res) => {
    const b = req.body || {};
    if (!safeEqual(b.secret, secret)) return res.status(401).json({ error: 'Unauthorized' });
    if (!b.is_group || !String(b.group_jid || '').endsWith('@g.us')) return res.json({ skipped: 'bukan_grup' });
    if (b.session_id && b.session_id !== sessionId) return res.json({ skipped: 'session_lain' });
    res.json({ ok: true }); // balas cepat; jawaban dikirim async lewat /send

    try {
      const answer = await handleGroupMessage({
        groupJid: b.group_jid,
        msgId: b.msg_id,
        senderName: b.push_name,
        text: b.message,
        quotedText: b.quoted_text,
      });
      if (answer) await sendText(b.group_jid, answer);
    } catch (e) {
      console.error('[relay] gagal:', e.message);
    }
  });

  app.listen(config.wa.httpPort, () => console.log(`[relay] Menunggu pesan grup dari Botwa di :${config.wa.httpPort}/webhook/group`));
}

module.exports = { start, sendText };
