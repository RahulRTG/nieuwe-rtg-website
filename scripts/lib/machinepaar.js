'use strict';
/* SNELHEID VERGELIJKEN OP DEZELFDE MACHINE (besluit eigenaar, 28 december 2026).

   De weekronde legde de snelheid van een GitHub-runner naast een vaste lat. In 22
   metingen in CI gaf een en dezelfde commit een event-loop-p99 van 65,2 tot 198,7 ms,
   ook binnen de toegestane kalibratiefactor van 1,4. Dan zegt rood iets over de machine
   die GitHub toewees en niet over onze code.

   Daarom meet de ronde drie keer op een machine: de kandidaat, main, en nog eens de
   kandidaat. Main staat ertussen, zodat een machine die onderweg sneller of trager wordt
   niet een kant bevoordeelt. De kandidaat is pas trager als BEIDE metingen meer dan de
   marge slechter zijn dan main.

   DE MARGE. Herhaalde metingen van dezelfde commit op een runner met dezelfde kalibratie
   lagen tot 10,5% uit elkaar (98,3 en 108,6 ms), meestal onder de 4%. Tien procent, met
   twee metingen die het allebei moeten zeggen.

   WAT DIT NIET ZIET: een vertraging van minder dan de marge, en een langzame sluipgang
   over vele weken. Daarvoor blijft de lat van NORM.json als streefdoel in beeld. Goedheid,
   geld, herstel en geheugen vallen hier niet onder: die blijven hard. */
const fs = require('fs');
const path = require('path');

const SCHEMA = 'rtg-beproeving-machinepaar-v1';
const BESTAND = path.join(__dirname, '..', '..', '.release', 'beproeving-ci-paar.json');
const MARGE = 1.10;
const SNELHEID = Object.freeze({ p99Ms: 'omlaag', eventLoopP99Ms: 'omlaag', doorvoerPerSec: 'omhoog' });
/* p99Ms is de bovenkant van een vak; de vergelijking leest de fijne teller (./fijnmeter.js). */
const VELD = Object.freeze({ p99Ms: 'p99FijnMs' });
const waarde = (m, k) => m.meters[VELD[k] || k];
const getal = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
const machine = m => m && m.machine ? [m.machine.kernen, m.machine.geheugenGB, m.machine.platform, m.modus].join('/') : null;

function keurMeting(naam, m, commit) {
  if (!m || !m.meters) return [naam + ': er is geen meting'];
  const s = m.stempel || {}, fouten = [];
  if (!commit || s.commit !== commit) fouten.push(naam + ': de meting hoort bij ' + (s.commit || 'onbekend') + ' en niet bij ' + commit);
  if (s.boomVuil !== false) fouten.push(naam + ': de codeboom is niet bewezen schoon');
  if (m.oordeel !== 'PASS') fouten.push(naam + ': de Beproeving gaf geen PASS maar ' + (m.oordeel || 'geen oordeel'));
  for (const k of Object.keys(SNELHEID)) if (!getal(waarde(m, k))) fouten.push(naam + ': ' + k + ' is niet gemeten');
  return fouten;
}

/* `eerste` en `tweede` zijn van de kandidaat, `basis` is main. Mist er iets, dan is er
   geen oordeel: `fouten` is gevuld en niemand mag het paar als vrijspraak lezen. */
function vergelijk({ eerste, basis, tweede, kandidaatCommit, basisCommit }) {
  const fouten = [...keurMeting('kandidaat, eerste meting', eerste, kandidaatCommit),
    ...keurMeting('main', basis, basisCommit), ...keurMeting('kandidaat, tweede meting', tweede, kandidaatCommit)];
  if (kandidaatCommit === basisCommit) fouten.push('kandidaat en basis zijn dezelfde commit');
  if (!fouten.length) {
    if (new Set([eerste, basis, tweede].map(machine)).size !== 1) fouten.push('de drie metingen komen niet van dezelfde machine');
    const tijd = [eerste, basis, tweede].map(m => Date.parse(m.gedraaid || ''));
    if (!(tijd[0] < tijd[1] && tijd[1] < tijd[2])) fouten.push('de metingen zijn niet na elkaar gedaan (kandidaat, main, kandidaat)');
  }
  const resultaten = {};
  if (!fouten.length) for (const [k, richting] of Object.entries(SNELHEID)) {
    const main = waarde(basis, k), metingen = [waarde(eerste, k), waarde(tweede, k)];
    const grens = richting === 'omlaag' ? main * MARGE : main / MARGE;
    resultaten[k] = { main, metingen, grens: Number(grens.toFixed(1)),
      trager: metingen.every(v => richting === 'omlaag' ? v > grens : v < grens) };
  }
  return { schema: SCHEMA, kandidaat: kandidaatCommit, basis: basisCommit, gedraaid: eerste && eerste.gedraaid || null,
    marge: MARGE, fouten, resultaten };
}

/* Geldt dit paar voor precies deze meting? Een paar van een andere ronde telt niet. */
function geldtVoor(paar, meting) {
  return Boolean(paar && meting && paar.schema === SCHEMA && Array.isArray(paar.fouten) && !paar.fouten.length &&
    paar.gedraaid && paar.gedraaid === meting.gedraaid &&
    Object.keys(SNELHEID).every(k => paar.resultaten && paar.resultaten[k] && typeof paar.resultaten[k].trager === 'boolean'));
}
function lees(bestand = BESTAND) {
  try { return JSON.parse(fs.readFileSync(bestand, 'utf8')); } catch (e) { return null; }
}
const zin = (k, r) => k + ': ' + r.metingen.join(' en ') + ', main op dezelfde machine ' + r.main + ' (grens ' + r.grens + ')';

module.exports = { SCHEMA, BESTAND, MARGE, SNELHEID, vergelijk, geldtVoor, lees, zin };
