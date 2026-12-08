/** Deteksi apakah pesan grup memanggil bot, dan bersihkan teks dari pemicu. */
const config = require('../config');

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KW = config.wa.keywords.map(escape);
// "/bot ...", "!adsy ...", "bot, ...", "adsy: ..."
const PREFIX_RE = KW.length
  ? new RegExp(`^\\s*(?:[\\/!](?:${KW.join('|')})\\b[\\s,:.-]*|(?:${KW.join('|')})\\s*[,:]\\s*)`, 'i')
  : null;

function jidUser(j) {
  return String(j || '').split('@')[0].split(':')[0];
}

/**
 * @param {string} text
 * @param {{mentionedJids?:string[], quotedParticipant?:string, botIds:Set<string>}} ctx
 * @returns {{triggered:boolean, via?:string, text:string}}
 */
function detectTrigger(text, { mentionedJids = [], quotedParticipant, botIds }) {
  const mentioned = mentionedJids.some((j) => botIds.has(jidUser(j)));
  const repliedToBot = !!(quotedParticipant && botIds.has(jidUser(quotedParticipant)));
  const prefix = PREFIX_RE ? text.match(PREFIX_RE) : null;
  if (!mentioned && !repliedToBot && !prefix) return { triggered: false, text };
  let clean = text;
  for (const id of botIds) clean = clean.split(`@${id}`).join(' ');
  if (prefix) clean = clean.replace(PREFIX_RE, '');
  clean = clean.replace(/\s+/g, ' ').trim();
  return { triggered: true, via: mentioned ? 'mention' : repliedToBot ? 'reply' : 'keyword', text: clean };
}

module.exports = { detectTrigger, jidUser };
