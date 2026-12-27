/* De pure broncontrole van Finance. Voorbereiden en besluiten delen dezelfde
   selectie en eenduidige match. Leest geen collectie en voert niets uit. */
'use strict';
const { naarCenten } = require('../geld/eenheid');

/* Een voorstel bewaart alleen de bronvelden waarop zijn tekst en koppeling
   berusten. Scalars worden gekopieerd: een latere mutatie van de bron kan het
   eerdere akkoord niet stil bijwerken. Bedragen komen van de bestaande geldeenheid. */
function bronbinding(f, b) {
  const centen = f && naarCenten(f.totaal);
  if (!f || !f.id || !f.nummer || centen == null) return null;
  if (b && (!b.id || !Number.isSafeInteger(b.centen) || !Number.isFinite(Date.parse(b.at)))) return null;
  return { versie: 1,
    factuur: { id: String(f.id), nummer: String(f.nummer), klant: f.klant == null ? null : String(f.klant), klantBron: f.klantBron || null,
      centen, vervaldatum: f.vervaldatum == null ? null : String(f.vervaldatum) },
    boeking: b ? { id: String(b.id), at: String(b.at), centen: b.centen, oms: String(b.oms || ''),
      rekeningBron: b.rekeningBron || null } : null };
}

/* Dezelfde vrije bronnen en matchkeuze gelden bij voorbereiden en beslissen.
   Andere niet-afgewezen voorstellen blijven hun factuur/boeking reserveren. */
function vrijeBron(stand, bezet) {
  return {
    open: stand.open.filter(f => !bezet.some(v => v.factuur.id === String(f.id))),
    vrij: stand.inkomend.filter(b => !bezet.some(v => v.factuur.boeking === String(b.id)))
  };
}
function passendeFactuur(open, vrij, b) {
  const zelfde = open.filter(f => naarCenten(f.totaal) === b.centen);
  /* Een referentie is een volledig token, inclusief interne nummertekens.
     F-1 is geen match in F-10, XF-1 of F-1/02. Leestekens eromheen mogen wel. */
  const nummers = String(b.oms || '').toLowerCase().match(/[\p{L}\p{N}]+(?:[-_/.][\p{L}\p{N}]+)*/gu) || [];
  const opNummer = zelfde.filter(f => f.nummer && nummers.includes(String(f.nummer).toLowerCase()));
  if (opNummer.length === 1) return { f: opNummer[0], zelfde, grond: 'het factuurnummer staat in de omschrijving en het bedrag klopt' };
  if (!opNummer.length && zelfde.length === 1 && vrij.filter(x => x.centen === b.centen).length === 1)
    return { f: zelfde[0], zelfde, grond: 'alleen het bedrag klopt; kijk de omschrijving na' };
  return { f: null, zelfde, grond: null };
}

/* De facturen-uitgang gebruikt dezelfde broneigenaar voor zijn zuivere
   voorcontrole. Geen save, statuswisseling of afboeking; oude ongebonden
   voorstellen moeten opnieuw voorbereid worden. */
function controleer(v, stand, voorstellen) {
  const nee = () => ({ status: 409, error: 'De factuur of betaling hoort niet meer bij dit voorstel. Bereid het opnieuw voor.' });
  const f = v && v.factuur, oud = f && f.bron;
  if (!f || !oud || oud.versie !== 1 || !['herinnering', 'afboeking'].includes(v.soort)) return nee();
  const facturen = stand && Array.isArray(stand.open) ? stand.open.filter(x => x && String(x.id) === f.id) : [];
  if (facturen.length !== 1) return nee();
  let b = null;
  if (v.soort === 'afboeking') {
    const boekingen = Array.isArray(stand.inkomend) ? stand.inkomend.filter(x => x && String(x.id) === f.boeking) : [];
    if (boekingen.length !== 1) return nee();
    b = boekingen[0];
    const bezet = voorstellen.filter(x => x.id !== v.id);
    const { open, vrij } = vrijeBron(stand, bezet);
    const match = passendeFactuur(open, vrij, b);
    if (!vrij.includes(b) || !match.f || String(match.f.id) !== f.id) return nee();
  } else if (f.boeking != null || oud.boeking != null) return nee();
  const nu = bronbinding(facturen[0], b);
  const gelijk = (a, z) => !!a && Object.keys(z).every(k => a[k] === z[k]);
  if (!nu || f.nummer !== nu.factuur.nummer || !gelijk(oud.factuur, nu.factuur) ||
      (b && (!gelijk(oud.boeking, nu.boeking) || nu.factuur.centen !== nu.boeking.centen))) return nee();
  return null;
}

module.exports = { bronbinding, vrijeBron, passendeFactuur, controleer };
