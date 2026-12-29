/* Serverkluis gebonden aan gezin/profiel/doel. Toestemming is afzonderlijke
   ciphertext: ouderstatus ontsleutelt nooit historie. Geen plaintext-terugval. */
'use strict';
const DOEL = 'steun-historie-v1', MAX = 60;
const WOORDEN = Object.freeze(['moeilijk', 'zwaar', 'gaat wel', 'oké', 'goed']);
const id = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{16,80}$/.test(x);
const dag = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const rev = s => s.p.steun === undefined ? 'leeg' : s.p.steun?.revisie;
const crev = s => s.p.steun === undefined ? 'leeg' : s.p.steun?.consentRevisie;
const leeg = () => ({ regels: [], import: null, bewijzen: [] });
// Ook voor het hersleutelen (scripts/lib/opslagsleutel-rijen.js): zonder context gaat er niets open.
const context = (s, vak) => DOEL + '|' + JSON.stringify([s.g.id, s.g.code, s.p.id, s.p.at, vak]);
module.exports = kluis => {
  function envelop(s) {
    const v = s.p.steun;
    if (v === undefined) return null;
    if (!v || v.versie !== 1 || !id(v.consentRevisie)) throw Error('Onbekend Steun-vak.');
    return v;
  }
  function decode(s, vak, waarde) {
    if (!kluis.AAN || typeof waarde !== 'string') throw Error('Geen versleutelde bron.');
    const bytes = Buffer.from(waarde, 'base64');
    if (bytes.subarray(0, 7).toString() !== 'RTGENC2') throw Error('Geen gebonden ciphertext.');
    return JSON.parse(kluis.ontsleutelBestand(bytes, context(s, vak)).toString('utf8'));
  }
  function encode(s, vak, waarde) {
    if (!kluis.AAN) throw Error('Geen serverversleuteling.');
    const bytes = kluis.versleutelBestand(Buffer.from(JSON.stringify(waarde)), context(s, vak));
    if (bytes.subarray(0, 7).toString() !== 'RTGENC2') throw Error('Versleuteling niet bevestigd.');
    return bytes.toString('base64');
  }
  const ingetrokken = v => v?.ingetrokken === true && Object.keys(v).length === 5 &&
    id(v.intrekking?.verzoekId) && /^[a-f0-9]{64}$/.test(v.intrekking?.hash);
  function consent(s) {
    const v = envelop(s);
    if (!v || ingetrokken(v)) return null;
    const c = decode(s, 'toestemming', v.toestemming);
    if (c?.doel !== DOEL || c.revisie !== v.consentRevisie || !['zelf', 'ouder'].includes(c.soort) ||
        typeof c.door !== 'string' || !c.door || !id(c.verzoekId) || typeof c.hash !== 'string') throw Error('Onvolledige toestemming.');
    return c;
  }
  function inhoud(s) {
    const v = envelop(s);
    if (!v || ingetrokken(v)) return leeg();
    const d = decode(s, 'historie', v.inhoud);
    const bewijs = b => id(b?.id) && typeof b.hash === 'string' && b.antwoord?.ok === true;
    if (!id(v.revisie) || d?.doel !== DOEL || d.revisie !== v.revisie || !Array.isArray(d.regels) || d.regels.length > MAX ||
        !d.regels.every(r => id(r.id) && dag(r.dag) && WOORDEN.includes(r.woord) && ['nieuw', 'toestel'].includes(r.bron)) ||
        !Array.isArray(d.bewijzen) || d.bewijzen.length > MAX || !d.bewijzen.every(bewijs) ||
        !(d.import === null || bewijs(d.import))) throw Error('Onvolledige Steun-historie.');
    return d;
  }
  return { consent, inhoud, encode };
};
module.exports.contract = { DOEL, MAX, WOORDEN, id, dag, rev, crev, context };
