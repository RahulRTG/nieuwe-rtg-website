/* DE COMMISSIEMATRIX: 15, 5 of 0 procent over afgesproken verkopen via RTG.

   Het besluit staat in PRIJZEN.md par. 9.3 (versie 2026-11-12.1) en op de
   website. Hier staat alleen het rekenwerk: geen opslag, geen klok, geen geld.

                            gratis lid koopt   betaald lid koopt
     gratis ondernemer            15                  15
     betaalde ondernemer           5                   0

   DE GRONDSLAG is de verkoopwaarde zonder btw, na korting van de zaak zelf.
   Fooi, bezorgkosten, borg en servicekosten van RTG tellen niet mee: daarom
   rekent `grondslag()` met de verkochte regels en nooit met het totaal van de
   bon. Het ledenvoordeel is een korting van de zaak (../ledenvoordeel.js) en zit
   al in de prijs van die regels; RTG legt niets bij.

   EEN REIS VAN EEN ANDER REISBUREAU telt voor het eigen deel van dat bureau
   (./reisverkopen.js). Een reis van RTG zelf kost geen commissie.

   ONBEKEND IS GEEN GRATIS EN GEEN BETAALD. Is de pas van de koper of het
   abonnement van de zaak niet bekend, dan geeft `pctVoor` null. De aanroeper
   legt zo'n verkoop aan een mens voor en gokt geen percentage. */
'use strict';
const btw = require('./btw');
const { btwCenten } = require('../afgeleid');
const { naarCenten } = require('../geld/eenheid');

/* De versie van de afspraak die een zaak aanvaardt. 2026-12-29.1 voegt de regel voor
   reizen van een ander reisbureau toe; de percentages zijn die van 2026-11-12.1. */
const VERSIE = '2026-12-29.1';
const MATRIX = {
  gratis: { gratis: 15, betaald: 15 },
  betaald: { gratis: 5, betaald: 0 }
};

/* De btw op de dienst van RTG aan de zaak. Dit is een andere btw dan die op het
   verkochte product, en hij wordt nooit geraden: btw.js valt bij een onbekend
   profiel terug op 21 procent, dus hier wordt de lijst eerst zelf gekeurd. */
const DIENSTPROFIELEN = ['nl-21', 'eu-b2b-verlegd', 'buiten-eu'];
const dienstprofiel = id => (DIENSTPROFIELEN.includes(id) ? id : null);

function koperVan(tier) {
  if (tier === 'guest' || tier === 'gratis') return 'gratis';
  return ['rtg', 'business-lite', 'business', 'lifestyle'].includes(tier) ? 'betaald' : null;
}

/* Koopt een medewerker voor zijn bedrijf, dan is het BEDRIJF de koper en telt zijn abonnement
   (eigenaarsbesluit 30 december 2026), nooit de pas van de medewerker. Het staat in het kenmerk
   van de aankoop zoals het toen was (../aankoop/regels.js); ontbreekt het, dan is het onbekend. */
const koperVanVerkoop = v => (v.zakelijk ? { gratis: 'gratis', betaald: 'betaald' }[v.zakelijk.koperAbonnement] || null : koperVan(v.customerTier));

function pctVoor(verkoper, koper) {
  const rij = Object.hasOwn(MATRIX, String(verkoper)) ? MATRIX[verkoper] : null;
  return rij && Object.hasOwn(rij, String(koper)) ? rij[koper] : null;
}

/* `regels` zijn { euro, tarief }: het bedrag inclusief btw en het btw-tarief van
   die regel. Per regel afgerond, met dezelfde afrondregel als de aangifte. */
function commissiegrondslag(regels) {
  return (regels || []).reduce((som, r) =>
    som + (naarCenten(r.euro) || 0) - btwCenten(r.euro, r.tarief), 0);
}

/* De drie bedragen die op de afrekening staan. Zonder gekeurd profiel is er geen
   bedrag, want een factuur met een gegokte btw is erger dan een latere factuur. */
function bereken(grondslagCenten, pct, profiel) {
  if (!Number.isSafeInteger(grondslagCenten) || grondslagCenten < 0 || !Number.isFinite(pct)) return null;
  const commissieCenten = Math.round(grondslagCenten * pct / 100);
  if (commissieCenten === 0) return { commissieCenten: 0, btwCenten: 0, inhoudingCenten: 0, btwPct: 0 };
  if (!dienstprofiel(profiel)) return null;
  const o = btw.overNetto(commissieCenten, profiel);
  return { commissieCenten, btwCenten: o.btwCenten, inhoudingCenten: o.brutoCenten, btwPct: o.pct };
}

/* Het rekenvoorbeeld dat een ondernemer ziet voordat hij akkoord gaat: product
   van 121 euro, waarvan 21 btw. Uitgerekend en niet overgetypt. */
function voorbeeld(profiel) {
  const p = dienstprofiel(profiel) || 'nl-21', bruto = 12100, basis = commissiegrondslag([{ euro: 121, tarief: 21 }]);
  return { verkoopCenten: bruto, grondslagCenten: basis,
    regels: [15, 5, 0].map(pct => {
      const b = bereken(basis, pct, p);
      return { pct, ...b, overCenten: bruto - b.inhoudingCenten };
    }) };
}

module.exports = { VERSIE, MATRIX, DIENSTPROFIELEN, dienstprofiel, koperVan, koperVanVerkoop, pctVoor, grondslag: commissiegrondslag, bereken, voorbeeld };
