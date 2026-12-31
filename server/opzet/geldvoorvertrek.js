/* GELD DAT EERST TERUG MOET ALS IEMAND ZIJN ACCOUNT WIST. Na het wissen bestaat zijn
   RTG Pay-rekening niet meer en kan niets er nog naar terug. Elk domein maakt daarom eerst
   af wat bij hem openstaat: een aankoop die nog op betaling wachtte stopt, en een betaling
   waarvan het antwoord wegviel gaat terug als RTG Pay zegt dat zij is gelukt.

   Wissen is een recht: lukt een stap niet, dan gaan de andere en het wissen zelf door. */
'use strict';

module.exports = (kern) => {
  const STAPPEN = [
    ({ key }) => kern.podiumEvenement.weggaan(key), // openstaande kaartjes van zijn evenement
    ({ key }) => kern.mall.winkelOrders.vertrek(key),
    ({ key }) => kern.modebezorgLid.mbGeld.vertrek(key),
    ({ key }) => kern.ervaringLid.tafelHerstel.geld.vertrek(key),
    ({ key }) => kern.ervaringLid.betaalNaloop.vertrek(key, { order: kern.betaalOrderVoor, ride: kern.betaalRitVoor }),
    ({ key }) => kern.mobiliteitKlok.ritNaloop.vertrek(key),
    ({ codenaam }) => kern.rtfos.winkel.naloop.vertrek(codenaam),
    ({ codenaam }) => kern.thuis.thuisVertrek(codenaam, kern.thuis.thuisAnnuleer)
  ];
  return async (session) => {
    const wie = { key: session.key, codenaam: kern.liveCodename(session) };
    for (const stap of STAPPEN) {
      try { await stap(wie); } catch (e) { console.warn('[vertrek] een terugbetaling voor het wissen lukte niet:', e && e.message); }
    }
  };
};
