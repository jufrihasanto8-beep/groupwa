/**
 * Pesan semangat terjadwal ke grup. MATI secara default (SEMANGAT_ENABLED=false).
 * Hanya dikirim ke grup yang di config/groups.json punya "semangat": true.
 *
 * SEMANGAT_PAKAI_AI=true  → Claude menulis pesan + menyebut angka closing & omset kemarin (dari tool botwa).
 * SEMANGAT_PAKAI_AI=false → pilih acak dari TEMPLATE di bawah (tanpa biaya API).
 */
const cron = require('node-cron');
const config = require('./config');
const agent = require('./agent');
const { logEvent } = require('./log');

const TEMPLATE = [
  'Selamat pagi tim ADSY! ☀️ Hari baru, kesempatan baru. Gas pelan-pelan tapi konsisten ya 💪',
  'Pagi semuanya! Satu closing lagi hari ini lebih baik dari nol. Semangat ya tim 🙌',
  'Halo tim! Jangan lupa minum air, balas chat customer dengan senyum, dan jaga CAQ tetap sehat 😄',
];

async function buatPesan(group) {
  if (!config.semangat.pakaiAi) return TEMPLATE[Math.floor(Math.random() * TEMPLATE.length)];
  // Pakai agent.ask supaya angkanya dari tool, bukan karangan
  const { answer } = await agent.ask({
    question: 'Tulis pesan semangat pagi untuk tim (maks 5 baris). Sebut singkat closing dan omset kemarin kalau datanya ada. Akhiri dengan ajakan positif.',
    senderName: 'jadwal otomatis',
    allowPii: false,
    sources: group.sources,
  });
  return answer || TEMPLATE[0];
}

/** @param {(jid:string, text:string)=>Promise<any>} sendText */
function start(sendText) {
  if (!config.semangat.enabled) {
    console.log('[semangat] Mati (SEMANGAT_ENABLED=false)');
    return;
  }
  if (!cron.validate(config.semangat.cron)) {
    console.error(`[semangat] SEMANGAT_CRON tidak valid: ${config.semangat.cron}`);
    return;
  }
  cron.schedule(config.semangat.cron, async () => {
    const groups = config.loadGroups().filter((g) => g.aktif !== false && g.semangat === true);
    for (const g of groups) {
      try {
        const text = await buatPesan(g);
        await sendText(g.jid, text);
        logEvent({ group: g.jid, semangat: true, answer: text });
      } catch (e) {
        console.error(`[semangat] gagal kirim ke ${g.nama || g.jid}:`, e.message);
      }
    }
  }, { timezone: config.timezone });
  console.log(`[semangat] Aktif, jadwal "${config.semangat.cron}" (${config.timezone})`);
}

module.exports = { start, TEMPLATE };
