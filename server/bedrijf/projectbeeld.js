/* Projectvoortgang en overzicht zijn lezingen. Geen opslagaanmaak, zelfgemeld
   percentage of eigen klok; de schrijflaag levert dezelfde huisdatum. */
'use strict';
module.exports = ({ dag, KOLOMMEN, WERKVORMEN }) => {
  const takenVan = (w, id) => Object.values(w.taken || {}).filter(t => t.projectId === id);
  function voortgang(w, p) {
    const t = takenVan(w, p.id);
    const klaar = t.filter(x => x.kolom === 'klaar');
    const teLaat = t.filter(x => x.kolom !== 'klaar' && x.deadline && x.deadline < dag());
    const uren = t.reduce((n, x) => n + (x.uren || 0), 0);
    const kosten = Math.round(uren * (p.uurtariefCenten || 0));
    return {
      taken: t.length, klaar: klaar.length, teLaat: teLaat.length,
      perKolom: KOLOMMEN.reduce((o, k) => Object.assign(o, { [k]: t.filter(x => x.kolom === k).length }), {}),
      urenGeschreven: Math.round(uren * 10) / 10, kostenCenten: kosten,
      budgetCenten: p.budgetCenten || 0,
      overBudget: p.budgetCenten ? Math.max(0, kosten - p.budgetCenten) : 0,
      deel: t.length ? Math.round(klaar.length / t.length * 100) : null,
      let: t.length
        ? 'Het percentage is GETELD uit taken die af zijn; er is geen veld waarin iemand zijn eigen voortgang invult.'
        : 'Nog geen taken, dus geen voortgang. Nul procent van niets is geen nul procent.'
    };
  }
  function lijst(w, werkvorm) {
    const rijen = Object.values(w.projecten || {})
      .filter(p => !werkvorm || p.werkvorm === String(werkvorm))
      .map(p => Object.assign({ id: p.id, naam: p.naam, werkvorm: p.werkvorm, status: p.status,
        eigenaar: p.eigenaar, eind: p.eind }, { voortgang: voortgang(w, p) }));
    return { ok: true, aantal: rijen.length, projecten: rijen, werkvormen: WERKVORMEN };
  }
  return { takenVan, voortgang, lijst };
};
