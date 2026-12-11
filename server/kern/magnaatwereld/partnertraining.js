/* De koppeling met goedgekeurde partnertrainingen. Alleen een nieuwe claim
   beloont het spel; blijvende progressie loopt via dezelfde 18+-poort. */
'use strict';
module.exports = ({ partnerstudio, speler, bouwOp, GEEN_OPBOUW, publiekeSpeler, log, save }) => {
  function partnerTrainingStart(key, code) {
    if (!partnerstudio) return { status: 503, error: 'De Partnerwereld is nog niet aangesloten.' };
    return partnerstudio.trainingStart(key, code);
  }

  function partnerTrainingAntwoord(key, trainingId, keuze) {
    if (!partnerstudio) return { status: 503, error: 'De Partnerwereld is nog niet aangesloten.' };
    const r = partnerstudio.trainingAntwoord(key, trainingId, keuze);
    if (r.error || !r.training || r.training.status !== 'voltooid') return r;
    const claim = partnerstudio.trainingClaim(key, trainingId);
    if (!claim.nieuw) return r;
    const p = speler(key), xp = claim.score * 3, virtueelBudget = claim.score * 250;
    const opgebouwd = bouwOp(key, p, xp, claim.score >= 75 ? 2 : 0);
    p.virtueelBudget += virtueelBudget;
    r.beloning = opgebouwd ? { xp, virtueelBudget, reputatie: claim.score >= 75 ? 2 : 0 } : { xp: 0, virtueelBudget, reputatie: 0, reden: GEEN_OPBOUW };
    r.speler = publiekeSpeler(p);
    log('partnertraining-voltooid', key, claim.bedrijf.naam + ' · ' + claim.score + '%');
    save();
    return r;
  }

  return { partnerTrainingStart, partnerTrainingAntwoord };
};
