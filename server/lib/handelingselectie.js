/* DE SELECTIE "OVER WIE" uit het handelingsspoor (./handelingsspoor.js lijst()),
   zonder er het hele spoor voor te lezen.

   WAAROM. De AVG-export van een lid vraagt zijn eigen regels op, en dat was een
   filter over het HELE spoor: elke rij door de leesproxy, elke gesloten pagina
   opnieuw uitgepakt. Bij 18.000 regels kostte alleen dat filter 55 tot 67 ms op
   de lus (gemeten 17 december 2026), per export, en het groeide mee met alles
   wat ANDEREN deden.

   HOE. Per onveranderlijk stuk van het spoor wordt een keer geteld hoeveel
   regels er onder welke sleutel staan (./stukgeheugen.js zegt wanneer dat
   geheugen geldt). Het totaal is dan een optelling van tellingen, en alleen de
   stukken waar de sleutel werkelijk in voorkomt worden nog gelezen -- en niet
   verder dan er regels gevraagd zijn.

   WAT DIT NIET OPLOST. Elk stuk waar de sleutel in voorkomt, wordt nog steeds
   uitgepakt (ongeveer een kwart milliseconde per pagina). Voor een lid met
   veel regels dicht bij de kop is dat een handvol pagina's; voor een lid met
   minder regels dan gevraagd, verspreid over het hele spoor, is het elke pagina
   waar hij in staat, en dat groeit met de lengte van het spoor. Dat is geen
   randgeval maar het gewone lid in een druk huis.

   HETZELFDE ANTWOORD ALS HET FILTER: dezelfde regels in dezelfde volgorde,
   hetzelfde totaal, en dezelfde grens als `gefilterd.slice(0, grens)` (ook voor
   een negatieve of gebroken grens). De sleutel wordt strikt vergeleken, zoals
   het filter deed: een regel met het getal 5 als `wie` is niet de regel van
   '5'. De regels uit de rijopslag komen hier als eigen, BEVROREN kopie in
   plaats van als leesproxy: een aanroeper kan er het spoor niet mee
   veranderen, en wie het toch probeert krijgt net als voorheen een fout in
   plaats van een stil gewijzigd antwoord. Een gewone array heeft geen stukken
   en loopt door het oude filter. */
'use strict';

const { maakStukgeheugen } = require('./stukgeheugen');
const { stapel } = require('../db/audit-vorm');

/* De telling per stuk wordt onthouden, dus is zij een BEVROREN opgave zonder
   prototype en geen Map: wie haar in handen krijgt, kan er niets aan
   veranderen. Alleen een tekst als `wie` kan ooit de gevraagde sleutel zijn. */
function tel(rijen) {
  const telling = { __proto__: null };
  for (let i = 0; i < rijen.length; i++) {
    const w = rijen[i].wie;
    if (typeof w === 'string') telling[w] = (telling[w] || 0) + 1;
  }
  return Object.freeze(telling);
}

/* De kopie komt uit JSON en is dus een boom: geen kringen, niets gedeeld. */
function bevries(v) {
  if (v && typeof v === 'object') { for (const k of Object.keys(v)) bevries(v[k]); Object.freeze(v); }
  return v;
}

function maakSelectie(bron) {
  const perStuk = maakStukgeheugen(tel, bron);
  return function selectie(l, over, grens) {
    const wie = String(over);
    const delen = perStuk(l);
    if (!delen) {
      const gefilterd = l.filter(r => r.wie === wie);
      return { totaal: gefilterd.length, regels: gefilterd.slice(0, grens) };
    }
    let totaal = 0;
    for (let j = 0; j < delen.length; j++) totaal += delen[j].uit[wie] || 0;
    const g = Math.trunc(grens);
    const aantal = g < 0 ? Math.max(totaal + g, 0) : Math.min(g, totaal);
    const regels = stapel(); // zonder push: zie lib/stukgeheugen.js
    for (let j = 0; j < delen.length && regels.aantal() < aantal; j++) {
      if (!delen[j].uit[wie]) continue;
      const rijen = delen[j].lees();
      for (let i = 0; i < rijen.length && regels.aantal() < aantal; i++)
        if (rijen[i].wie === wie) regels.leg(bevries(rijen[i]));
    }
    return { totaal, regels: regels.af() };
  };
}

module.exports = { selectie: maakSelectie(), maakSelectie };
