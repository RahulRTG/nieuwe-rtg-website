/* HET LEDENVOORDEEL: een korting die de ZAAK zelf geeft (besluit van de
   eigenaar, 29 december 2026; PRIJZEN.md par. 4.4).

   De manager van een zaak kiest een percentage, of niets. Zonder keuze is er
   geen voordeel: RTG geeft nooit korting van het geld van een ander.

   HET VOORDEEL ZIT IN DE PRIJS, en niet in de afrekening. Een bestelling, dienst,
   ticket, huur of rit wordt meteen tegen de ledenprijs aangemaakt. Factuur, btw,
   omzet, punten en terugstorting lezen daarna gewoon die prijs en hoeven niets
   van een korting te weten. Een korting achteraf zou op elk van die plekken
   opnieuw afgetrokken moeten worden, en een vergeten plek is te veel btw.

   Wie iets aan een lid TOONT, haalt de prijs ook hier: getoond is berekend. */
'use strict';
const MAX_PCT = 50;
const cent = (x) => Math.round((Number(x) || 0) * 100);

function pctVan(s) {
  const p = Number(s && s.settings && s.settings.ledenvoordeelPct);
  return p > 0 && p <= MAX_PCT ? p : 0;
}

// Per stuk op de cent afgerond, zodat aantal maal stuk op de factuur klopt.
function prijsVoorLid(s, prijs) {
  const pct = pctVan(s);
  if (!pct || !(Number(prijs) > 0)) return prijs;
  return Math.round(cent(prijs) * (100 - pct) / 100) / 100;
}

const aanbodVoorLid = (s, rijen, veld = 'price') => !pctVan(s) ? rijen
  : rijen.map((r) => ({ ...r, [veld]: prijsVoorLid(s, r[veld]) }));

// Wat het lid op deze aankoop bespaarde; zonder voordeel geen veld, geen nul.
function merk(s, lijstprijs, betaald) {
  const centen = cent(lijstprijs) - cent(betaald);
  return pctVan(s) && centen > 0 ? { ledenvoordeel: { pct: pctVan(s), centen } } : {};
}

// De prijsvelden van een nieuwe boeking: een of meer stuksprijzen, maal dagen of personen.
function regel(s, stuks, aantal) {
  const som = (f) => Math.round(stuks.reduce((n, x) => n + f(x || 0), 0) * aantal * 100) / 100;
  const price = som((x) => prijsVoorLid(s, x));
  return { price, ...merk(s, som(Number), price) };
}

// De keuze van de manager. Geeft een fout, of het percentage dat gaat gelden.
function keur(ruw) {
  const pct = typeof ruw === 'string' && !ruw.trim() ? NaN : Number(ruw);
  if (!Number.isFinite(pct) || pct < 0 || pct > MAX_PCT)
    return { error: 'Kies een ledenvoordeel tussen 0 en ' + MAX_PCT + '%.' };
  return { pct: Math.round(pct * 10) / 10 };
}

module.exports = { MAX_PCT, pctVan, prijsVoorLid, aanbodVoorLid, merk, regel, keur };
