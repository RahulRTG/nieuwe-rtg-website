/* Leren blijft bij de eigen verkoper. Geen gedeeld klantprofiel, publieke
   beoordeling, automatische aanbeveling of automatische prijswijziging. */
'use strict';
const C = require('./reisbureau-ketencontract');
const programma = require('./reisbureau-programma');
function controleHerkomst(a, lijst, b, actor, eigenaar) {
  const h = b.programma && b.programma.hergebruikVan;
  if (h === undefined) return { ok: true };
  const bron = h && lijst.find(x => x.keten && x.ref !== a.ref && x.ref === h.ref && eigenaar(x, actor));
  if (!bron || bron.status !== 'geleverd' || !bron.keten.programmaEvaluatie ||
      !C.geldigeOfferte(bron.keten.offerte) || !bron.keten.offerte.programma ||
      bron.keten.offerte.hash !== h.offerteHash || bron.keten.programmaEvaluatie.offerteHash !== h.offerteHash)
    return C.fout(409, 'Hergebruik vraagt een geleverde, geëvalueerde reis uit uw eigen werkruimte met dezelfde offertehash.');
  return { ok: true };
}
module.exports = ({ O, nu, bronnen, commissie }) => ({
  /* Alles wat de verkoper op zijn werktafel nodig heeft, in een lezing. */
  async werktafel(actor, ref) {
    const r = await this.zaken(actor, ref);
    return { ...r, bedrijfsoverzicht: require('./reisbureau-bedrijfsbeeld')(r.reizen, nu()),
      aanbod: bronnen.lees(), commissieregel: commissie.regel(actor.supplierCode) };
  },
  zaken: (actor, ref) => O.schrijf(lijst => ({ ok: true, reizen: lijst.filter(a => a.keten && O.eigenaar(a, actor) && (!ref || a.ref === ref)).map(a => {
    const beeld = C.verkoperbeeld(a), h = a.keten.offerte && a.keten.offerte.programma && a.keten.offerte.programma.hergebruikVan;
    if (h && !controleHerkomst(a, lijst, { programma: { hergebruikVan: h } }, actor, O.eigenaar).error) {
      const vorig = lijst.find(x => x.ref === h.ref).keten.programmaEvaluatie;
      beeld.leerlus = { vorigeMinuten: vorig.minuten,
        verschilMinuten: a.keten.programmaEvaluatie ? vorig.minuten - a.keten.programmaEvaluatie.minuten : null,
        uitleg: 'Vergelijking van eigen tijdsverklaringen bij hergebruik. Positief verschil is minder voorbereiding; geen bewezen besparing of causaal effect.' };
    }
    return beeld;
  }) })),
  controleHerkomst: (a, lijst, b, actor) => controleHerkomst(a, lijst, b, actor, O.eigenaar),
  evalueerProgramma: (actor, b) => O.mutatie(actor, b, 'programma-evaluatie', O.eigenaar, a => {
    if (a.status !== 'geleverd' || !a.keten.offerte || !a.keten.offerte.programma)
      return C.fout(409, 'Evalueer pas na levering van alle programmaonderdelen.');
    if (a.keten.programmaEvaluatie) return C.fout(409, 'Dit programma is al geëvalueerd.');
    const e = programma.evaluatie(b);
    if (e.error) return e;
    a.keten.programmaEvaluatie = { ...e, actorRef: actor.actorRef, at: nu(), offerteHash: a.keten.offerte.hash };
  }, C.verkoperbeeld),
  reizigersfeedback: (actor, b) => O.mutatie(actor, b, 'reizigersfeedback', (a, wie) => a.customerKey === wie.actorRef, a => {
    if (a.status !== 'geleverd' || !a.keten.offerte || !a.keten.offerte.programma || a.keten.reizigersfeedback)
      return C.fout(409, 'Feedback kan eenmaal na levering van uw programma worden vastgelegd.');
    if (b.offerteHash !== a.keten.offerte.hash || b.delenMetVerkoper !== true ||
        !Number.isInteger(b.score) || b.score < 1 || b.score > 5 ||
        !['behouden', 'meer-tijd', 'minder-overgangen', 'andere-samenstelling'].includes(b.les))
      return C.fout(400, 'Beoordeel de juiste offerte met een score 1-5, verbeterkeuze en toestemming voor delen met uw verkoper.');
    a.keten.reizigersfeedback = { score: b.score, les: b.les, offerteHash: b.offerteHash,
      delenMetVerkoper: true, at: nu(), bewijsSoort: 'verklaring-reiziger' };
  }, C.lidbeeld)
});
