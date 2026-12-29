/* Kosteloze boekingen houden de bestaande claim en Pay-afhandelontvangst.
   Deze pure controle bindt hun ene toegestane lokale overgang. Zij maakt geen
   factuur, nummer of betaalbewijs en geeft een onzekere claim nooit vrij. */
'use strict';
const { isDeepStrictEqual: gelijk } = require('node:util');

function betreft(a, plan) {
  return a.soort === 'boeking' && (a.onderwerpen?.some(b => b.price === 0) ||
    Object.hasOwn(plan.factuurOpdracht || {}, 'kosteloos'));
}
function geldig(plan, session, codenaam, b, ontvangst, bevestigd) {
  const o = plan.factuurOpdracht, nul = o?.kosteloos, c = nul?.claim;
  const r = plan.regels?.[0], idem = 'boeking:' + b.ref;
  if (b.price !== 0 || !c || c.versie !== 1 || c.fase !== 'betaling' ||
      c.ref !== b.ref || c.klant !== session.key || c.tier !== session.tier || c.zaak !== b.supplierCode ||
      c.codenaam !== codenaam || c.idem !== idem || typeof c.poging !== 'string' || !c.poging ||
      typeof c.bron !== 'string' || !c.bron || nul.bedrag !== 0 || typeof nul.status !== 'string' ||
      o.versie !== 1 || o.klant !== session.key || o.codenaam !== codenaam ||
      o.zaak !== b.supplierCode || o.ref !== b.ref || o.idem !== idem || Object.hasOwn(o, 'factuur') ||
      plan.versie !== 1 || plan.soort !== 'boeking' || plan.collectie !== 'boekingen' ||
      plan.klant !== session.key || plan.codenaam !== codenaam || plan.supplierCode !== b.supplierCode || plan.idem !== idem ||
      !Array.isArray(plan.regels) || plan.regels.length !== 1 || r.ref !== b.ref ||
      typeof plan.at !== 'string' || !Number.isFinite(Date.parse(plan.at)) ||
      [r.gewicht, r.sparen, plan.korting, plan.voordeel, plan.fooi,
        ontvangst.betaaldCenten, ontvangst.bijgelegdCenten, ontvangst.bijgeladen].some(n => n !== 0) ||
      ontvangst.boeking !== null || Object.hasOwn(ontvangst, 'factuur')) return false;
  const claimNa = { ...c, fase: 'betaald' };
  const na = { paid: true, paidAt: plan.at, puntenKorting: 0, regieKorting: 0, betaaldMet: 'app',
    ...(nul.status === 'wacht-op-betaling' ? { status: 'aangevraagd' } : {}), betaalClaim: claimNa };
  if (!gelijk(r.na, na) || !gelijk(b.betaalClaim, bevestigd ? claimNa : c)) return false;
  return bevestigd ? b.paid === true && ontvangst.lidBevestigd === true &&
    b.payBetaaldCenten === 0 && b.payBijgelegdCenten === 0 : !b.paid && b.status === nul.status;
}

// De fysieke poort kent alleen een worp als weigering. Een domeinfout wordt
// pas buiten die poort weer een resultaat; andere opslagworpen blijven fouten.
async function metPoort(bewerkCollectie, vorm, werk) {
  try {
    return await bewerkCollectie(vorm, waarden => {
      const r = werk(waarden);
      if (r?.error) throw Object.assign(new Error(r.error), { kostelozeWeigering: r });
      return r;
    }, { duurzaam: true });
  } catch (e) {
    if (e.kostelozeWeigering) return e.kostelozeWeigering;
    throw e;
  }
}
module.exports = { betreft, geldig, metPoort };
