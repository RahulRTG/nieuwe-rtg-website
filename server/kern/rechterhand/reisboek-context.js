/* Reisboek bezit zijn contextprojectie. Vrije notities, reisdocumenten en
   deelnemersnamen blijven buiten Rahul; toegang wordt per opzoeking getoetst. */
'use strict';
module.exports = levens => ({
  soort: 'reisboek',
  velden: ['titel', 'bestemming', 'reizigers', 'duur', 'duureenheid', 'budgetPerPersoon', 'conceptversie', 'stand'],
  zoek(id) {
    for (const [key, dossier] of Object.entries(levens.alleLezend())) {
      const reis = (dossier.reizen || []).find(r => r.id === id);
      if (reis) return { key, reis };
    }
    return null;
  },
  eigenaar: rij => rij.key,
  mag: (rij, sessie) => !!sessie && ['lifestyle', 'business'].includes(sessie.tier),
  beeld({ reis }) {
    const p = reis.voorbereiding, v = p && p.waarden || {};
    return { titel: 'Eigen reisvoorbereiding', bestemming: reis.bestemming,
      reizigers: v.reizigers, duur: v.dagen, duureenheid: v.duureenheid,
      budgetPerPersoon: v.budgetPP, conceptversie: p && p.bron.versie,
      stand: 'eigen draaiboek; geen bewijs van aanvraag of boeking' };
  }
});
