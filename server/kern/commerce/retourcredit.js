'use strict';
/* DE CREDITNOTA BIJ EEN RETOUR. Is het geld terug en was er een factuur, dan hoort
   daar een creditnota bij: anders draagt de verkoper btw af over iets dat terug is.
   De factuur zoeken we op het kenmerk van de bestelling; nummer, btw en
   afwikkeling zijn van de bestaande facturatie (kern/facturatie/creditnota.js).

   Twee keer draaien geeft een creditnota: de reden draagt het retournummer, en wie
   dat al op de factuur vindt, boekt niets meer. */
const { creditruimte } = require('../facturatie/creditnota');
const { saldo } = require('../facturatie/afwikkeling');
const { datumIn } = require('../tijdzone');

const { MAISON } = require('../mall/winkelbetaling'); // bij het eigen merk is RTG de verkoper

module.exports = ({ facturatie, klok }) => async function crediteerRetour(r) {
  const f0 = facturatie && facturatie();
  if (!f0 || typeof f0.metCollecties !== 'function' || !r) return { geenFactuur: true };
  const verkoperCode = r.verkoper || MAISON;
  const vandaag = datumIn(new Date(klok()).toISOString()), actor = 'retour', merk = '(' + r.id + ')';
  return f0.metCollecties({}, {}, (w, motor) => {
    const f = w.facturen.find(x => x && x.ref === r.orderRef && x.documentSoort !== 'creditnota' && x.verkoper && x.verkoper.code === verkoperCode);
    if (!f) return { ok: true, geenFactuur: true };
    const al = (f.afwikkelingen || []).find(a => a.soort === 'creditnota' && String(a.reden || '').includes(merk));
    if (al) return { ok: true, creditnota: { id: al.creditnotaId, nummer: (w.facturen.find(x => x.id === al.creditnotaId) || {}).nummer || null } };
    // de bezorgkosten op hun eigen regel; het artikel eerst op zijn regel, daarna pas de rest
    const creditregels = [], ruimte = creditruimte(f).map((x, i) => ({ ...x, i })), bezorg = r.besluit.bezorgCenten || 0;
    let rest = 0;
    const neem = (centen, eerst) => {
      rest += centen;
      for (const p of [...ruimte].sort((a, b) => (b.omschrijving === eerst) - (a.omschrijving === eerst))) {
        const bedragMinor = Math.min(rest, p.resterendMinor);
        if (!(bedragMinor > 0)) continue;
        const al = creditregels.find(c => c.bronRegel === p.i);
        if (al) al.bedragMinor += bedragMinor; else creditregels.push({ bronRegel: p.i, bedragMinor });
        p.resterendMinor -= bedragMinor; rest -= bedragMinor;
      }
    };
    if (bezorg) neem(bezorg, 'Bezorgkosten');
    neem(r.besluit.centen - bezorg, r.titel);
    if (rest > 0) return { status: 409, error: 'Het bedrag past niet meer op de factuur.' };
    const vraag = { factuurId: f.id, verkoperCode, actor, creditregels, terugbetaalDatum: vandaag, reden: 'Retour ' + merk };
    const p = motor.creditnotaVoorbeeld(vraag);
    if (p.error) return p;
    const c = motor.crediteerInBundel({ ...vraag, akkoord: true, bronVersie: p.bronVersie });
    if (c.error) return c;
    if (p.terugTeBetalenMinor > 0) {
      const t = motor.afwikkelInBundel({ factuurId: f.id, verkoperCode, actor, soort: 'terugbetaling', versie: saldo(f).versie,
        bedragMinor: p.terugTeBetalenMinor, datum: vandaag, reden: 'Retour ' + merk, referentie: r.id });
      if (t.error) return t;
    }
    return { ok: true, creditnota: { id: c.factuur.id, nummer: c.factuur.nummer } };
  });
};
