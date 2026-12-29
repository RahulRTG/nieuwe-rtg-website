/* UIT WELKE VERSIE EEN WAARDE KOMT, en een oude waarde over een nieuwere plek heen.

   Een verzoek mag een rij opnieuw lezen en er iets in zetten dat het eerder las:
   `rij.regels = oudeRegels.filter(...)`. Kwam er intussen een regel van een ander bij, dan is die
   daarna weg, en de samenvoeging aan het eind ziet dat niet: die legt het verzoek naast de versie
   waar de RIJ uit komt, en daarin leest het als weghalen.

   Dus de vraag op het moment zelf: staat er op die plek nog wat er stond toen de waarde werd
   gelezen? Ja, dan is er niets te verliezen. Nee, dan is het een botsing en geen gok. Een lijst waar
   al iets uit de nieuwere versie in zit, is opnieuw gelezen en telt niet mee.

   EIGEN WERK IS NIET VAN EEN ANDER. Een eigen tussenstap legt vast wat het verzoek al had staan
   (./verzoekwijziging.js), en daarna staat dat in de nieuwere versie. Vergeleken met de versie waar de
   waarde uit komt lijkt het dan alsof er iets bij kwam. Daarom telt per stuk: van de versie tot de
   volgende eigen stap, en van wat die vastlegde weer verder. Alleen daartussen zat een ander.

   Het pad wordt alleen gezocht als een waarde echt uit een andere versie komt; dat is zeldzaam. */
'use strict';
const { isDeepStrictEqual } = require('node:util');

// Even prive als de sleutel in ./verzoekwikkel.js: alleen die twee bestanden kennen hem.
const HERKOMST = Symbol('rtg.verzoekcontext.herkomst');
const object = (x) => !!x && typeof x === 'object';
const van = (x, sleutel) => { const h = object(x) && x[HERKOMST]; return h && h.sleutel === sleutel ? h.stam : undefined; };

// Uit welke versie van deze collectie een waarde komt: een wikkel, of een gewone lijst of kaart met wikkels erin.
function stamVan(v, sleutel) {
  let stam = van(v, sleutel);
  for (const k of stam || !object(v) ? [] : Object.keys(v)) if ((stam = van(v[k], sleutel))) break;
  return stam;
}

const kenmerk = (x) => (object(x) ? x.id || x.ref || x.code : undefined);
// Een rij in een lijst is dezelfde rij als haar kenmerk gelijk is, waar zij ook staat.
const zelfde = (o, k, b) => (Array.isArray(o) && kenmerk(b) ? o.find((x) => kenmerk(x) === kenmerk(b))
  : Object.hasOwn(o, k) ? o[k] : undefined);

// De weg van de wortel van een versie naar een object daarin, als [sleutel, object].
function wegNaar(stam, doel) {
  const rij = [{ o: stam }];
  for (const stap of rij) {
    if (stap.o === doel) { const uit = []; for (let s = stap; s.uit; s = s.uit) uit.unshift([s.k, s.o]); return uit; }
    for (const k of Object.keys(stap.o)) if (object(stap.o[k])) rij.push({ o: stap.o[k], k, uit: stap });
  }
  return null;
}

/* Veegt het zetten van `v` op plek `p` werk van een ander weg? `t` is de rij zoals zij in de versie van `vak`
   staat, `rij` haar werkkopie, `ouder(a, b)` zegt of versie a voor versie b gezien is, en `eigen` zijn de
   werkkopieen die een eigen stap al vastlegde. */
function overschrijft(v, stam, { sleutel, vak, t, rij, p, ouder, eigen }) {
  const nieuw = vak.origineel;
  if (stam === nieuw || !ouder(stam, nieuw) || Object.keys(v).some((k) => van(v[k], sleutel) === nieuw)) return false;
  // Schreef het verzoek hier zelf al, of schuift er in een lijst alleen iets op, dan gaat er niets verloren.
  const lijst = Array.isArray(t), staat = rij[p], nu = lijst ? vak.terug.get(staat) : t[p];
  if (nu === undefined || (lijst ? rij.indexOf(staat) !== rij.lastIndexOf(staat) : staat !== (vak.heen.get(nu) || nu))) return false;
  const weg = wegNaar(nieuw, t) || [];
  const plek = (o) => (weg.every(([k, b]) => object(o = zelfde(o, k, b))) ? { is: zelfde(o, p, lijst ? nu : undefined) } : null);
  let toen = plek(stam);
  if (!toen) return false; // die rij was er toen nog niet, dus dit zet niets terug
  for (const e of eigen || []) {
    if (!e.origineel || !e.basisJson || ouder(e.origineel, stam) || !ouder(e.origineel, nieuw)) continue;
    if (!isDeepStrictEqual(toen, plek(e.origineel))) return true;
    toen = plek(JSON.parse(e.basisJson));
  }
  return !isDeepStrictEqual(toen, { is: nu });
}

module.exports = { HERKOMST, stamVan, overschrijft };
