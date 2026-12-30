/* DE OPDRACHT VAN EEN AANBIEDER binnen een reis: aanvaarden, weigeren, leveren en, na een
   annulering, beslissen over zijn eigen vergoeding. Hij ziet alleen zijn eigen opdracht:
   geen klant, geen marge en geen andere leverancier. */
'use strict';
const C = require('./reisbureau-ketencontract');
const { reisstatus, verschuldigd, leverancierBesluit } = require('./reisbureau-ketenannulering');

module.exports = ({ O, nu }) => {
  const aanbiederMag = (a, actor) => a.keten.leveringen.some(p => p.org === actor.org && p.supplierCode === actor.supplierCode);
  function opdrachtenbeeld(a, actor) {
    return { ref: a.ref, versie: a.keten.versie, status: a.status,
      verkoper: { naam: a.keten.verkoper.naam },
      opdrachten: a.keten.leveringen.filter(p => p.org === actor.org && p.supplierCode === actor.supplierCode)
        .map(p => ({ id: p.id, wat: p.wat, productRef: p.productRef, status: p.status,
          bron: C.kopie(p.bron || null),
          ...(p.catalogus ? { catalogus: C.kopie(p.catalogus) } : {}),
          ...(p.moment ? { moment: C.kopie(p.moment) } : {}),
          verschuldigdCenten: verschuldigd(p), valuta: 'EUR', bewijsRef: p.bewijsRef || null,
          ...(p.annulering ? { annulering: { stand: p.annulering.stand, verminderingCenten: p.annulering.verminderingCenten } } : {}) })) };
  }
  function verwerkOpdracht(actor, b) {
    return O.mutatie(actor, b, 'opdracht-' + String(b.besluit), aanbiederMag, a => {
      const p = a.keten.leveringen.find(x => x.id === b.onderdeel && x.org === actor.org && x.supplierCode === actor.supplierCode);
      if (!p) return C.fout(404, 'Opdracht niet gevonden.');
      if (a.status === 'herstel-vereist') return C.fout(409, 'De keten vraagt eerst menselijke herstelcoördinatie.');
      const overKosten = ['aanvaard-vermindering', 'houd-bedrag'].includes(b.besluit);
      if ((!overKosten && !['accepteer', 'weiger', 'lever'].includes(b.besluit)) || !C.tekst(b.bewijsRef, 160))
        return C.fout(400, 'Kies accepteren, weigeren of leveren met een bronreferentie.');
      if (overKosten) {
        const nee = leverancierBesluit(p, b.besluit);
        if (nee) return nee;
      } else if (b.besluit === 'lever') {
        if (p.status !== 'bevestigd' || !a.keten.betaling || a.keten.betaling.status !== 'betaald')
          return C.fout(409, 'Leveringsbewijs vraagt een geaccepteerde opdracht en bevestigde betaling.');
        p.status = 'geleverd';
      } else {
        if (p.status !== 'aangevraagd') return C.fout(409, 'Deze opdracht is al behandeld.');
        p.status = b.besluit === 'accepteer' ? 'bevestigd' : 'geweigerd';
      }
      p.bewijsRef = C.tekst(b.bewijsRef, 160); p.actorRef = actor.actorRef; p.at = nu();
      p.bewijsSoort = 'verklaring-bevoegde-aanbieder';
      if (!p.bewijzen) p.bewijzen = [];
      p.bewijzen.push({ besluit: b.besluit, status: p.status, bewijsRef: p.bewijsRef,
        actorRef: p.actorRef, at: p.at, bewijsSoort: p.bewijsSoort });
      a.status = reisstatus(a.keten.leveringen);
    }, a => opdrachtenbeeld(a, actor));
  }
  return { opdracht: verwerkOpdracht,
    opdrachten: actor => O.lees(a => aanbiederMag(a, actor), a => opdrachtenbeeld(a, actor)) };
};
