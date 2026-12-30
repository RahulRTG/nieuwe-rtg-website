/* DE CREDITNOTA BIJ EEN BETAALD PRIJSVERSCHIL.

   De btw-aangifte telt facturen en niet de verkopen zelf (../fiscaal/btwtelling.js).
   Gaf een zaak via de ledenprijsgarantie geld terug, dan hoort de factuur van het lid
   dus ook te dalen, anders draagt zij btw af over geld dat zij niet hield. De
   nummering, de btw en de grenzen zijn van de gewone factuurmotor
   (../facturatie/creditnota.js); hier staat alleen welke regel en hoeveel.

   EEN PER MELDING. De creditnota draagt het nummer van de melding en dat wordt binnen
   de factuurcommit nagekeken: valt de server uit voordat de melding is bijgewerkt, dan
   vindt de volgende ronde het bestaande stuk.

   ZONDER FACTUUR WACHT HIJ. Een factuur kan later komen dan de betaling. Heeft de zaak
   die regel zelf al gecrediteerd, dan komt er hoogstens de rest bij. */
'use strict';
const { datumIn } = require('../tijdzone');
const { saldo } = require('../facturatie/afwikkeling');
const { creditruimte } = require('../facturatie/creditnota');

const ACTOR = 'RTG ledenprijsgarantie';
const hoortBij = (f, m) => f.ref === m.ref && f.documentSoort !== 'creditnota' && f.totaal > 0 &&
  !!f.verkoper && f.verkoper.code === m.supplierCode;

function maakPrijscredit({ db, save, prijsmeldingen, facturatie, verkoopVan, tijd }) {
  function boek(m) {
    const items = (verkoopVan(m) || {}).items || [], plek = Math.max(0, items.findIndex(i => i.id === m.itemId));
    return facturatie().metCollecties({}, {}, (w, motor) => {
      const al = w.facturen.find(f => f.prijsmelding === m.id);
      if (al) return { ok: true, nieuw: false, id: al.id, nummer: al.nummer };
      const f = w.facturen.find(x => hoortBij(x, m)), ruimte = f && creditruimte(f)[plek];
      if (!ruimte) return { error: 'De factuurregel van deze melding is niet gevonden.' };
      const bedragMinor = Math.min(m.rechtgezetCenten, ruimte.resterendMinor);
      if (!(bedragMinor > 0)) return { ok: true, nieuw: false, id: null, nummer: null };
      const vandaag = datumIn(new Date(tijd()).toISOString());
      const vraag = { factuurId: f.id, verkoperCode: m.supplierCode, actor: ACTOR, terugbetaalDatum: vandaag,
        creditregels: [{ bronRegel: plek, bedragMinor }], reden: 'Prijsverschil teruggegeven volgens de ledenprijsgarantie.' };
      const voorbeeld = motor.creditnotaVoorbeeld(vraag);
      if (voorbeeld.error) return voorbeeld;
      const r = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: voorbeeld.bronVersie });
      if (r.error) return r;
      w.facturen.find(x => x.id === r.factuur.id).prijsmelding = m.id;
      /* Het geld ging al terug voordat dit stuk er was; de boeking staat erbij. */
      if (voorbeeld.terugTeBetalenMinor > 0) {
        const t = motor.afwikkelInBundel({ factuurId: f.id, verkoperCode: m.supplierCode, actor: ACTOR, soort: 'terugbetaling',
          versie: saldo(f).versie, bedragMinor: voorbeeld.terugTeBetalenMinor, datum: vandaag,
          reden: 'Bijgeschreven op het RTG Pay-saldo van het lid.', referentie: m.boekingRef || m.id });
        if (t.error) return t;
      }
      return { ok: true, nieuw: true, id: r.factuur.id, nummer: r.factuur.nummer };
    });
  }

  async function crediteer({ maxPerRonde = 50 } = {}) {
    if (typeof facturatie !== 'function' || !facturatie()) return { overgeslagen: 'geen facturatie' };
    const uit = { creditnotas: 0, wachten: 0, mislukt: 0 };
    const open = prijsmeldingen.teCrediteren(), facturen = db.data.facturen || [];
    const klaar = open.filter(m => facturen.some(f => hoortBij(f, m)));
    uit.wachten = open.length - klaar.length;
    for (const m of klaar.slice(0, maxPerRonde)) {
      let r;
      try { r = await boek(m); } catch (e) { r = { error: String((e && e.message) || e) }; }
      if (!r || r.error) { uit.mislukt++; continue; }
      m.creditnota = { id: r.id, nummer: r.nummer };
      if (r.nieuw) uit.creditnotas++;
    }
    if (klaar.length) save();
    return uit;
  }

  return { crediteer };
}

module.exports = { maakPrijscredit };
