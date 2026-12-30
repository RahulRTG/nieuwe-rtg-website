/* RTG BOEKT ZIJN EIGEN FACTUUR AAN EEN ZAAK AF (30 december 2026).

   Alleen de verkoper zet een factuur op betaald, want alleen die ziet het geld binnenkomen
   (./afboeken.js). Bij een factuur van RTG is dat het kantoor. Het gaat langs dezelfde
   afwikkeling als bij elke andere verkoper (./afwikkeling.js): een ontvangst met datum,
   kenmerk van het bankafschrift, reden en wie het deed. Een vergissing wordt hersteld met
   een tegenregel; er wordt niets gewist.

   RTG VERPLAATST HIER GEEN GELD. Dit is de opgave van een mens die het afschrift zag. */
'use strict';
const { saldo } = require('./afwikkeling');
const fout = (status, error) => ({ status, error });
const TERUGKIJK_MS = 90 * 86400000;

const vanRtgAanZaak = f => !!f && f.documentSoort !== 'creditnota' && /^rtg:[a-z]+$/.test((f.verkoper || {}).code || '') &&
  !!(f.koper || {}).supplierCode;
const teHerstellen = s => s.historie.findLast(r => r.soort === 'ontvangst' && !s.historie.some(x => x.correctieVan === r.id));

module.exports = ({ lees, metCollecties, nu }) => {
  /* Wat openstaat, en wat het kantoor kortgeleden afboekte: dat is nog te herstellen. */
  function rtgFacturen() {
    const sinds = new Date(Date.parse(nu()) - TERUGKIJK_MS).toISOString();
    return lees().filter(vanRtgAanZaak).map(f => ({ f, s: saldo(f) })).map(({ f, s }) => {
      const af = s.openMinor ? null : teHerstellen(s);
      return { id: f.id, nummer: f.nummer, datum: f.datum, uiterlijk: f.vervaldatum || null, zaak: f.koper.supplierCode, naam: f.koper.naam,
        waarvoor: (f.regels[0] || {}).omschrijving || '', openCenten: s.openMinor, gemeldOp: f.koperVoldaanOp || null,
        voldaan: af && af.at > sinds ? { datum: af.datum, kenmerk: af.referentie, reden: af.reden, door: af.actor } : null };
    }).filter(r => r.openCenten || r.voldaan).slice(0, 300);
  }

  /* `mag(zaak)` geeft een weigering of null: niemand boekt af voor een zaak waar hij zelf werkt.
     `centen` is het bedrag dat op het scherm stond. */
  function boekRtg({ factuurId, wat, centen, datum, kenmerk, reden, actor, mag }) {
    if (wat !== 'voldaan' && wat !== 'herstel') return fout(400, 'Kies voldaan of toch niet betaald.');
    return metCollecties({}, {}, (w, motor) => {
      const f = w.facturen.find(x => x.id === String(factuurId || ''));
      if (!vanRtgAanZaak(f)) return fout(404, 'Dit is geen factuur van RTG aan een zaak.');
      const nee = mag(f.koper.supplierCode);
      if (nee) return nee;
      const s = saldo(f), basis = { ok: true, nummer: f.nummer, zaak: f.koper.supplierCode };
      const vraag = { factuurId: f.id, verkoperCode: f.verkoper.code, actor, versie: s.versie, reden };
      if (wat === 'voldaan') {
        if (!s.openMinor) return { ...basis, herhaald: true, centen: 0 };
        if (centen !== s.openMinor) return fout(409, 'Het open bedrag is gewijzigd. Bekijk de factuur opnieuw.');
        const r = motor.afwikkelInBundel({ ...vraag, soort: 'ontvangst', bedragMinor: s.openMinor, datum, referentie: kenmerk });
        return r.error ? r : { ...basis, centen: s.openMinor };
      }
      const oud = teHerstellen(s);
      if (!oud) return { ...basis, herhaald: true, centen: 0 };
      const r = motor.afwikkelInBundel({ ...vraag, soort: 'herstel', correctieVan: oud.id });
      if (r.error) return r;
      delete f.koperVoldaanOp;   // het geld is er niet: de melding van de zaak vervalt, net als in ./afboeken.js
      return { ...basis, centen: oud.bedragMinor };
    });
  }

  return { rtgFacturen, boekRtg };
};
