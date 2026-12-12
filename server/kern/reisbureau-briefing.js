/* Vrijwillige reiswens, geen gedragsprofiel, boekingsvoorwaarde of toestemming
   om klantgegevens door te geven aan uitvoerders. Alleen deze reisverkoper. */
'use strict';
const { berichtHash: hash } = require('../lib/zegel');
const ROLLEN = ['hotel', 'appartement', 'dmc', 'concierge', 'taxi', 'activiteit',
  'local', 'wijnhuis', 'warenhuis', 'kapper', 'restaurant'];
const DOELEN = ['ontdekken', 'ontmoeten', 'leren', 'ontspannen', 'vieren'];
const TEMPO = ['rustig', 'gebalanceerd', 'vol'];
const geheel = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const keuzes = (xs, opties) => Array.isArray(xs) && xs.length <= opties.length &&
  new Set(xs).size === xs.length && xs.every(x => opties.includes(x));
function controleReisbriefing(b) {
  if (b === undefined) return { ok: true };
  if (!b || b.delenMetVerkoper !== true || !geheel(b.reizigers, 1, 50) || !geheel(b.dagen, 1, 90) ||
      !TEMPO.includes(b.tempo) || !keuzes(b.doelen, DOELEN) || !keuzes(b.rollen, ROLLEN) ||
      !(b.budgetCenten === null || geheel(b.budgetCenten, 1, 200000000)))
    return { status: 400, error: 'Controleer reizigers (1-50), dagen (1-90), tempo, keuzes en totaalbudget in gehele centen. Delen met uw eigen verkoper vraagt uw bevestiging.' };
  const inhoud = { reizigers: b.reizigers, dagen: b.dagen, tempo: b.tempo,
    doelen: b.doelen.slice().sort(), rollen: b.rollen.slice().sort(), budgetCenten: b.budgetCenten,
    valuta: 'EUR', delenMetVerkoper: true };
  return { ok: true, briefing: { ...inhoud, hash: hash(inhoud) } };
}
function beeld(b) {
  if (!b) return undefined;
  return { reizigers: b.reizigers, dagen: b.dagen, tempo: b.tempo,
    doelen: b.doelen.slice(), rollen: b.rollen.slice(), budgetCenten: b.budgetCenten,
    valuta: 'EUR', delenMetVerkoper: true, hash: b.hash };
}
function vergelijk(b, o) {
  if (!b || !o) return undefined;
  const momenten = o.programma ? o.programma.momenten : [], gepland = new Set(momenten.map(m => m.rol));
  return { briefingHash: b.hash, offerteHash: o.hash,
    ontbrekendeRollen: b.rollen.filter(r => !gepland.has(r)),
    buitenReisdagen: momenten.filter(m => m.dag > b.dagen).map(m => m.id),
    budgetVerschilCenten: b.budgetCenten === null ? null : b.budgetCenten - o.totaalCenten,
    planningAanwezig: !!o.programma,
    uitleg: 'Vergelijking met uw opgegeven wensen, geen geschiktheidsoordeel of capaciteitscontrole. Aantal reizigers, tempo en doelen moeten inhoudelijk worden afgestemd; budget is een wens, geen prijsafspraak.' };
}
module.exports = { controle: controleReisbriefing, beeld, vergelijk };
