'use strict';
// Orkestratie leest de huidige factuur; de bank beheert uitsluitend haar
// toewijzingen. Geen kopie van een factuur of een tweede betaaladministratie.
const V = require('./praktijk-vorm');
module.exports = ({ kern, crypto, log }, factuur) => {
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  function bron(f, id) {
    const h = f.afwikkelingen || [], r = h.find(x => x.id === id);
    const actueel = !!r && ['ontvangst', 'terugbetaling'].includes(r.soort) && !h.some(x => x.correctieVan === id);
    return { factuurId: f.id, opgaveId: id || null, actueel, richting: r?.soort, bedragMinor: r?.bedragMinor,
      bronVersie: hash({ id: f.id, verkoper: f.verkoper.code, r, actueel }) };
  }
  function beeld(g, f, b) {
    const d = kern.entiteitAfstemmingBeeld({ entiteitId: g.w.entiteitId, factuurId: f.id, offset: b.bankOffset || 0, boekingId: b.bankBoekingId });
    if (!d.ok || !d.beschikbaar) return d;
    d.historie = d.historie.map(k => {
      const opgave = bron(f, k.opgaveId);
      return { ...k, afgestemd: k.actief && opgave.actueel && opgave.bronVersie === k.opgaveVersie &&
        k.bank.geldig && k.bank.bronVersie === k.bankVersie,
      opgaveActueel: opgave.actueel && opgave.bronVersie === k.opgaveVersie };
    });
    return d;
  }
  function invoer(g, b) {
    const d = factuur.vind(g, b); if (d.error) return d;
    /* akkoord gaat alleen als eigen veld van de invoer mee: een akkoord dat ERBIJ hangt aan Object.prototype,
       als gewoon veld of als getter, wordt hier geen eigen akkoord van de afstemming. */
    return { entiteitId: g.w.entiteitId, actor: g.l.id, bron: bron(d.factuur, b.opgaveId), soort: b.soort, boekingId: b.boekingId,
      koppelingId: b.koppelingId, reden: b.reden, akkoord: Object.hasOwn(b, 'akkoord') ? b.akkoord : undefined, bronVersie: b.bronVersie };
  }
  function voorbeeld(g, b) {
    const d = invoer(g, b); return d.error ? d : kern.entiteitAfstemmingVoorbeeld(d);
  }
  function wijzig(g, b) {
    const d = invoer(g, b); if (d.error) return d;
    if (!['bank-koppel', 'bank-ontkoppel'].includes(b.soort)) return V.fout('Onbekende afstemmingshandeling.');
    const r = kern.entiteitAfstemmingInBundel(d);
    if (!r.error) log(g.w, g.l, b.soort, d.bron.factuurId, r.afstemming.id);
    return r;
  }
  return { beeld, voorbeeld, wijzig };
};
