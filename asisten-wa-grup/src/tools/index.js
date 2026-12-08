/**
 * Merakit daftar tool sesuai sumber Supabase yang aktif di .env dan yang diizinkan untuk grup.
 *
 * Menambah sumber baru dengan tool khusus:
 *   1. Bikin src/tools/<nama>.js dengan { source, definitions, handlers } (contoh: autopilot.js)
 *   2. Daftarkan di BUILTIN di bawah
 *   3. Isi SUPABASE_<NAMA>_URL/_KEY/_DESC di .env dan tambahkan ke SUPABASE_SOURCES
 */
const config = require('../config');
const { makeClient } = require('../supabase');
const generic = require('./generic');

const BUILTIN = {
  botwa: require('./botwa'),
  autopilot: require('./autopilot'),
};

const clients = Object.fromEntries(Object.values(config.sources).map((s) => [s.name, makeClient(s)]));

/** @param {string[]|undefined} allowedSources sumber yang boleh untuk grup ini (undefined = semua) */
function toolsFor(allowedSources) {
  const active = Object.keys(clients).filter((n) => !allowedSources || allowedSources.includes(n));
  const defs = [];
  const handlers = {};
  for (const name of active) {
    const mod = BUILTIN[name];
    if (!mod) continue;
    for (const d of mod.definitions) {
      defs.push(d);
      handlers[d.name] = (inp, ctx) => mod.handlers[d.name](clients[name], inp, ctx);
    }
  }
  const extra = active.filter((n) => !BUILTIN[n]).map((n) => clients[n]);
  if (extra.length) {
    const extraClients = Object.fromEntries(extra.map((c) => [c.name, c]));
    const gh = generic.makeHandlers(extraClients);
    for (const d of generic.buildDefinitions(extra)) {
      defs.push(d);
      handlers[d.name] = (inp, ctx) => gh[d.name](null, inp, ctx);
    }
  }
  const sourceInfo = active.map((n) => ({ nama: n, deskripsi: clients[n].desc }));
  return { definitions: defs, handlers, sourceInfo };
}

module.exports = { toolsFor, clients, BUILTIN };
