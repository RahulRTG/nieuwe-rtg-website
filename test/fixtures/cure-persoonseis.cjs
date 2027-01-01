'use strict';

// Gepind domeininstrument voor CURE. De betekenis komt uit de bestaande
// persoonsregels en tests; bronantwoorden zijn uitsluitend synthetisch.
// Geen juridische, route-, opslag- of onafhankelijke productkwalificatie.
const fs = require('node:fs');
const path = require('node:path');
const root = process.argv[2];
const bron = 'server/kern/persoonseis.js';
const maak = require(path.join(root, bron));
const persoon = { lid: 7, sleutel: 'lid:7' };

function wereld(stukken = {}, identiteit = true) {
  return maak({ sleutelLid: lid => 'lid:' + lid,
    identiteitVan: () => ({ geverifieerd: identiteit, stand: identiteit ? 'verified' : 'none' }),
    vakbewijsHeeft: (sleutel, soort, opties = {}) => {
      const stand = stukken[soort] || 'ontbreekt';
      return { ok: sleutel === persoon.sleutel && (stand === 'geldig' ||
        (stand === 'niet-gezien' && !opties.aftekening)), reden: stand };
    }
  });
}
const cases = {
  'balie-mag-werken': () => wereld().magWerkenHier('huisarts', persoon).ok === true,
  'balie-mag-niet-voorschrijven': () => wereld().magHandeling('huisarts', 'voorschrijven', persoon).ok === false,
  'arts-met-big-mag-voorschrijven': () => wereld({ big: 'geldig' }).magHandeling('huisarts', 'voorschrijven', persoon).ok === true,
  'identiteit-blijft-verplicht': () => wereld({ big: 'geldig' }, false).magWerkenHier('huisarts', persoon).ok === false,
  'opvang-zonder-vog-geweigerd': () => wereld().magWerkenHier('kinderopvang', persoon).ok === false,
  'opvang-met-vog-toegelaten': () => wereld({ vog: 'geldig' }).magWerkenHier('kinderopvang', persoon).ok === true,
  'onbekende-handeling-geweigerd': () => wereld({ big: 'geldig' }).magHandeling('huisarts', 'onbekend', persoon).ok === false,
  'eigen-account-verplicht': () => wereld({ big: 'geldig' }).magHandeling('huisarts', 'voorschrijven', null).ok === false,
  'geen-ongevraagde-werkeis': () => wereld({}, false).magWerkenHier('restaurant', null).ok === true,
  'ingediend-is-niet-gezien': () => wereld({ big: 'niet-gezien' }).magHandeling('huisarts', 'voorschrijven', persoon).ok === false,
  'verlopen-bronweigering-behouden': () => wereld({ big: 'verlopen' }).magHandeling('huisarts', 'voorschrijven', persoon).ok === false,
  'ingetrokken-bronweigering-behouden': () => wereld({ big: 'ingetrokken' }).magHandeling('huisarts', 'voorschrijven', persoon).ok === false,
  'apotheek-eist-farmacie': () => wereld({ big: 'geldig' }).magHandeling('apotheek', 'uitreiken', persoon).ok === false,
  'apotheek-met-farmacie-toegelaten': () => wereld({ farmacie: 'geldig' }).magHandeling('apotheek', 'uitreiken', persoon).ok === true
};
const garanties = {};
for (const [naam, proef] of Object.entries(cases)) {
  try { garanties[naam] = proef() ? 'PASS' : 'FAIL'; }
  catch (_) { garanties[naam] = 'UNKNOWN'; }
}
// Bytes zijn uitsluitend een omvangmaat. Garantieverlies krijgt altijd veto;
// een lager getal bewijst geen onderhoudswinst of semantische gelijkwaardigheid.
console.log(JSON.stringify({ versie: 1, garanties, maten: { bronbytes: fs.statSync(path.join(root, bron)).size } }));
