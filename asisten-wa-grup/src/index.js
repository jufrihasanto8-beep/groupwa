/**
 * Titik masuk. Pilih mode WA dari WA_MODE (own | botwa), lalu nyalakan jadwal semangat (kalau aktif).
 */
const config = require('./config');

async function main() {
  if (!config.anthropic.apiKey) throw new Error('ANTHROPIC_API_KEY belum diisi di .env');
  const names = Object.keys(config.sources);
  console.log(`[start] Mode WA: ${config.wa.mode} | Model: ${config.anthropic.model} | Sumber data: ${names.join(', ') || '(kosong)'}`);
  if (!config.loadGroups().length) console.warn('[start] config/groups.json kosong/tidak ada: bot belum akan menjawab di grup mana pun.');

  let wa;
  if (config.wa.mode === 'own') wa = require('./wa/own');
  else if (config.wa.mode === 'botwa') wa = require('./wa/relay');
  else throw new Error(`WA_MODE tidak dikenal: ${config.wa.mode} (pakai own atau botwa)`);

  await wa.start();
  require('./semangat').start(wa.sendText);
}

main().catch((e) => {
  console.error('[start] Gagal:', e.message);
  process.exit(1);
});
