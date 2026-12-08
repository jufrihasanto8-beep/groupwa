#!/usr/bin/env node
/**
 * Tes bot tanpa WhatsApp: node scripts/ask.js "closing hari ini berapa?"
 * Opsi: --pii (tampilkan data customer lengkap), --sources=botwa,autopilot
 */
const agent = require('../src/agent');

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => {
  const [k, v] = a.slice(2).split('=');
  return [k, v ?? true];
}));
const question = args.filter((a) => !a.startsWith('--')).join(' ');
if (!question) {
  console.log('Pakai: node scripts/ask.js "pertanyaan" [--pii] [--sources=botwa,autopilot]');
  process.exit(1);
}

agent.ask({
  question,
  senderName: 'tes terminal',
  allowPii: !!flags.pii,
  sources: flags.sources ? String(flags.sources).split(',') : undefined,
}).then(({ answer, toolLog, stop, usage }) => {
  console.log('\n─── Tool dipakai ───');
  for (const t of toolLog) console.log(`${t.ok ? '✓' : '✗'} ${t.tool} ${JSON.stringify(t.input)}`);
  console.log(`\n─── Jawaban (${stop}) ───\n${answer}`);
  if (usage) console.log(`\n[token] input ${usage.input_tokens}, output ${usage.output_tokens}`);
}).catch((e) => {
  console.error('Gagal:', e.message);
  process.exit(1);
});
