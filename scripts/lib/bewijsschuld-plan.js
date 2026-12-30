'use strict';
// Alleen een projectie over bestaande schuldposten en verklaarde voorstellen.
// Geen voorraad, causaal bewijs, uitvoerder van reparaties of goedkeuringspoort.
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const hash = x => createHash('sha256').update(x).digest('hex');
const uitvoerderSha256 = hash(fs.readFileSync(__filename));
const MAX = 1024 * 1024;
const PRIORITEIT = Object.freeze(['geld-data', 'veiligheid-privacy', 'bewijs', 'herstelbaarheid',
  'architectuur', 'onderhoudbaarheid', 'vereenvoudiging']);
const eis = (ok, reden) => { if (!ok) throw new Error(reden); };
const naam = s => typeof s === 'string' && /^[a-z][a-z0-9-]{0,79}$/.test(s);
function lijst(xs, geldig, max = 100) {
  return Array.isArray(xs) && xs.length <= max && xs.every(geldig) && new Set(xs).size === xs.length;
}
function velden(o, sleutels) {
  return o && typeof o === 'object' && !Array.isArray(o) &&
    Object.keys(o).length === sleutels.length && sleutels.every(k => Object.hasOwn(o, k));
}
function pad(s) {
  return typeof s === 'string' && s.length <= 512 && !s.includes('\0') &&
    s.split('/').every(x => x && x !== '.' && x !== '..');
}
function controleerUitvoerder() {
  eis(hash(fs.readFileSync(__filename)) === uitvoerderSha256, 'De geladen uitvoerder is gewijzigd.');
}
function beoordeelMiddelen(p) {
  if (p.formaat === 'rtg-schuldplan-v1') return { staat: 'NIET_BEOORDEELD', verbruikGemeten: false };
  const sleutels = ['rekenMs', 'tokens', 'reviewMs', 'ciMs'], assen = {};
  eis(velden(p.middelen, ['budget', 'verbruikt']), 'Ongeldige middelenverklaring.');
  const vectoren = [p.middelen.budget, p.middelen.verbruikt, ...p.taken.map(t => t.reservering)];
  eis(vectoren.every(v => velden(v, sleutels) && sleutels.every(k => v[k] === null ||
    Number.isSafeInteger(v[k]) && v[k] >= 0)), 'Ongeldige middelenwaarden.');
  for (const k of sleutels) {
    const budget = p.middelen.budget[k], onbekend = [];
    if (budget === null) onbekend.push('budget');
    let bekendeOndergrens = 0, onvolledig = false;
    const waarden = [['verbruikt', p.middelen.verbruikt[k]],
      ...p.taken.map(t => ['taak:' + t.id, t.reservering[k]])];
    for (const [bron, waarde] of waarden) {
      if (waarde === null) { onbekend.push(bron); onvolledig = true; }
      else {
        bekendeOndergrens += waarde;
        eis(Number.isSafeInteger(bekendeOndergrens), 'Middelensom buiten veilig bereik.');
      }
    }
    const staat = budget !== null && bekendeOndergrens > budget ? 'BUDGET_OVERSCHREDEN' :
      onbekend.length ? 'ONVOLDOENDE_CONTEXT' : 'BINNEN_DECLARATIE';
    assen[k] = { budget, bekendeOndergrens, totaal: onvolledig ? null : bekendeOndergrens,
      onbekend: onbekend.sort(), staat };
  }
  const staten = Object.values(assen).map(x => x.staat);
  return { basis: 'VERKLAARD', verbruikGemeten: false, assen,
    staat: staten.includes('BUDGET_OVERSCHREDEN') ? 'BUDGET_OVERSCHREDEN' :
      staten.includes('ONVOLDOENDE_CONTEXT') ? 'ONVOLDOENDE_CONTEXT' : 'BINNEN_DECLARATIE' };
}
function leesBestand(bestand) {
  const fd = fs.openSync(bestand, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    eis(stat.isFile() && stat.size <= MAX, 'Alleen een regulier bestand van maximaal 1 MiB.');
    const bytes = Buffer.alloc(MAX + 1); let n = 0, gelezen;
    while (n <= MAX && (gelezen = fs.readSync(fd, bytes, n, bytes.length - n, null)) > 0) n += gelezen;
    eis(n <= MAX, 'Bestand groeide boven 1 MiB.');
    const uit = bytes.subarray(0, n);
    new TextDecoder('utf-8', { fatal: true }).decode(uit);
    return uit;
  } finally { fs.closeSync(fd); }
}
function plan(registerBytes, invoer) {
  controleerUitvoerder();
  eis(typeof registerBytes === 'string' || Buffer.isBuffer(registerBytes), 'Registerbytes ontbreken.');
  const bytes = Buffer.from(registerBytes), p = structuredClone(invoer);
  eis(bytes.length <= MAX && Buffer.byteLength(JSON.stringify(p) || '') <= MAX, 'Plan of register is groter dan 1 MiB.');
  const v2 = p?.formaat === 'rtg-schuldplan-v2';
  eis(velden(p, ['formaat', 'registerSha256', 'taken', ...(v2 ? ['middelen'] : [])]) &&
    (v2 || p.formaat === 'rtg-schuldplan-v1'), 'Ongeldig schuldplan.');
  eis(p.registerSha256 === hash(bytes), 'Registerbinding is niet actueel voor deze bytes.');
  const register = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)), posten = new Map(), taken = new Map();
  eis(Array.isArray(register.posten) && register.posten.length <= 1000, 'Ongeldige voorraad.');
  for (const x of register.posten) {
    eis(x && naam(x.id) && !posten.has(x.id) && ['meetwerk', 'instrument', 'grens'].includes(x.soort) &&
      (x.aantal === null || Number.isSafeInteger(x.aantal) && x.aantal >= 0), 'Ongeldige of dubbele schuldpost.');
    posten.set(x.id, { id: x.id, soort: x.soort, aantal: x.aantal });
  }
  eis(Array.isArray(p.taken) && p.taken.length > 0 && p.taken.length <= 100, 'Plan vereist 1 tot 100 taken.');
  for (const t of p.taken) {
    eis(velden(t, ['id', 'posten', 'prioriteit', 'vereist', 'paden', 'reden', ...(v2 ? ['reservering'] : [])]) && naam(t.id) && !taken.has(t.id), 'Ongeldige of dubbele taak.');
    eis(lijst(t.posten, naam) && t.posten.length && lijst(t.vereist, naam) &&
      lijst(t.paden, pad) && t.paden.length && PRIORITEIT.includes(t.prioriteit) &&
      typeof t.reden === 'string' && t.reden.trim().length > 0 && t.reden.length <= 2000, 'Onvolledige taakverklaring.');
    eis(t.posten.every(id => posten.has(id) && posten.get(id).soort !== 'grens' && posten.get(id).aantal !== 0),
      'Alleen bestaande open schuldposten; geen methodegrens of nultelling.');
    taken.set(t.id, { ...t, rang: PRIORITEIT.indexOf(t.prioriteit) });
  }
  const ids = [...taken.keys()].sort(), bezocht = new Set(), actief = new Set(), topo = [];
  function bezoek(id) {
    eis(taken.has(id), 'Vereiste taak ontbreekt.');
    eis(!actief.has(id), 'Cyclische taakafhankelijkheid.');
    if (bezocht.has(id)) return;
    actief.add(id);
    for (const voor of taken.get(id).vereist) bezoek(voor);
    actief.delete(id); bezocht.add(id); topo.push(id);
  }
  ids.forEach(bezoek);
  // Een noodzakelijke voorwaarde erft de hoogste prioriteit die ervan afhangt.
  for (const id of [...topo].reverse()) for (const voor of taken.get(id).vereist)
    taken.get(voor).rang = Math.min(taken.get(voor).rang, taken.get(id).rang);
  const geblokkeerd = new Set();
  for (const id of topo) {
    const t = taken.get(id);
    if (t.posten.some(id => posten.get(id).aantal === null) || t.vereist.some(id => geblokkeerd.has(id))) geblokkeerd.add(id);
  }
  const volgorde = [], klaar = new Set();
  while (klaar.size < taken.size) {
    const beschikbaar = ids.filter(id => !klaar.has(id) && taken.get(id).vereist.every(x => klaar.has(x)));
    beschikbaar.sort((a, b) => taken.get(a).rang - taken.get(b).rang || (a < b ? -1 : a > b ? 1 : 0));
    const id = beschikbaar[0]; klaar.add(id); volgorde.push(id);
  }
  const overlap = [], gekozen = new Set(p.taken.flatMap(t => t.posten));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = taken.get(ids[i]), b = taken.get(ids[j]);
    const gedeeldePaden = a.paden.filter(x => b.paden.includes(x)).length;
    const gedeeldePosten = a.posten.filter(x => b.posten.includes(x)).length;
    if (gedeeldePaden || gedeeldePosten) overlap.push({ taken: [a.id, b.id], gedeeldePaden, gedeeldePosten });
  }
  const voorraad = [...posten.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const middelen = beoordeelMiddelen(p);
  const staat = middelen.staat === 'BUDGET_OVERSCHREDEN' ? 'BUDGET_OVERSCHREDEN' :
    geblokkeerd.size || middelen.staat === 'ONVOLDOENDE_CONTEXT' ? 'ONVOLDOENDE_CONTEXT' : 'VOORSTEL';
  controleerUitvoerder();
  return { formaat: v2 ? 'rtg-schuldplan-rapport-v2' : 'rtg-schuldplan-rapport-v1', staat, middelen,
    registerSha256: hash(bytes), planSha256: hash(JSON.stringify(p)), uitvoerderSha256,
    registerVersheid: 'NIET_BEOORDEELD', causaleConclusie: false, onafhankelijkeGoedkeuring: false,
    uitvoeringToegestaan: false, parallelleUitvoeringBewezen: false,
    grens: 'Prioriteiten en afhankelijkheden zijn verklaringen, geen oorzaak- of batenbewijs. Overlap betreft exacte padnamen en post-id\'s; afwezigheid bewijst geen isolatie. Geen telling wordt afgelost door dit plan.',
    voorraad, restposten: voorraad.filter(x => !gekozen.has(x.id)),
    taken: ids.map(id => { const { rang, ...t } = taken.get(id); return { ...t, effectievePrioriteit: PRIORITEIT[rang] }; }),
    geblokkeerdeTaken: [...geblokkeerd].sort(), volgorde: staat === 'VOORSTEL' ? volgorde : [], overlap };
}
module.exports = { plan, leesBestand };
