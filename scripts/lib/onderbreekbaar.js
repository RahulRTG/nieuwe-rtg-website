'use strict';
// Compatibele vorm voor de uitvoerders; één eigenaar bewaakt groepen en lease.
const slots = require('./voorbereidingsslot');
const CODE = Object.freeze({ SIGINT: 130, SIGTERM: 143, SIGHUP: 129 });
async function draai(cmd, args, opties = {}) {
  const t0 = Date.now();
  const r = await slots.proces(cmd, args || [], { ...opties, opruimen: opties.opruim === true });
  return { ...r, fout: r.error, uit: String(r.stdout || '') + String(r.stderr || ''), ms: Date.now() - t0 };
}
const bewaak = werk => slots.opruiming(werk);
async function door() { slots.controleer(); }
async function wacht(ms) { await door(); await new Promise(resolve => setTimeout(resolve, Math.max(1, ms))); await door(); }
module.exports = { draai, bewaak, door, wacht, CODE };
