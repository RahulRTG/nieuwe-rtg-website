/* RTG Thuis, deel "verblijf": wat er met een aanvraag of boeking gebeurt nadat zij is
   gedaan. De verhuurder beslist, de gast annuleert volgens het beleid van het huis, en
   check-in met keyless deurcode en check-uit. Is er via RTG betaald, dan gaat het geld
   (./geld.js) voor de stand. Krijgt de gedeelde ctx. */
'use strict';
const annuleren = require('./annuleren');
module.exports = (ctx) => {
  const { save, huizen, boekingen, ANNULERING, hostNaam, geld } = ctx;
  const vind = ref => boekingen().find(x => x.ref === String(ref || ''));
  /* De deurcode is er alleen voor de gast, vanaf 3 dagen voor aankomst (of na
     check-in) -- niet eerder, en nooit voor iemand anders: hostZicht. */
  const hostZicht = (b) => Object.assign(gastZicht(b), { deurcode: null, geld: geld.zicht(b) });
  // wat RTG voor de verhuurder voorschoot of bij hem inhield, gaat de gast niet aan
  const zonderHost = g => { if (!g) return g; const { ingehouden, voorschot, ...rest } = g; return rest; };
  function gastZicht(b) {
    const kopie = Object.assign({}, b);
    const dichtbij = new Date(b.van) - Date.now() <= 3 * 86400000;
    if (!(b.status === 'ingecheckt' || (b.status === 'bevestigd' && dichtbij))) kopie.deurcode = null;
    kopie.host = hostNaam(b.host); // een zaak-host toont zijn zaaknaam
    delete kopie.creditnota; delete kopie.berichten; delete kopie.gastWeg; delete kopie.hostWeg; delete kopie.poging;
    kopie.geld = zonderHost(geld.zicht(b)); // wat betaald is, wat vaststaat en tot wanneer
    return kopie;
  }

  function beslis(hostCodenaam, ref, akkoord) {
    const b = vind(ref);
    const h = b && huizen()[b.huisId];
    if (!b || !h || !ctx.magBeheren(h, hostCodenaam)) return { status: 404, error: 'Deze aanvraag is er niet (meer).' };
    if (b.status !== 'aangevraagd') return { status: 409, error: 'Deze aanvraag is al behandeld.' };
    if (b.viaRtg && !geld.open()) geld.zelfAfspreken(b);
    // zei de host ja, dan betaalt de gast eerst; pas daarna gaat het verblijf door
    b.status = !akkoord ? 'afgewezen' : b.viaRtg ? geld.OPEN : 'bevestigd';
    if (b.status === geld.OPEN) geld.zetTermijn(b);
    save();
    return { ok: true, boeking: hostZicht(b) };
  }

  // annuleren volgens het beleid van het huis (./annuleren.js)
  function annuleer(codenaam, ref, gezien) {
    const b = vind(ref);
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.viaRtg && b.status === 'geannuleerd' && !b.doorHost && !b.verlopen) return { ok: true, herhaald: true, ref: b.ref, terugPct: b.terugPct, terug: (geld.zicht(b).terug || 0) };
    if (!annuleren.nogOpen(b)) return { status: 409, error: 'Deze boeking is niet meer te annuleren.' };
    const stop = x => annuleren.laatVervallen(x, huizen()[x.huisId]);
    if (geld.vindGastgeld(b) || (b.geld && b.geld.laat)) return ctx.geldvrij.stopLaat(b.ref, stop)
      .then(r => ({ ok: true, ref: b.ref, terugPct: 100, terug: r.terugCenten ? r.terugCenten / 100 : null, ...(r.let ? { let: r.let } : {}) }));
    if (b.geld) return annuleerBetaald(b, gezien);
    const beleid = stop(b);
    save();
    return { ok: true, ref: b.ref, terugPct: b.terugPct, beleid: ANNULERING[beleid], ...(b.poging ? { let: geld.restzin(b) } : {}) };
  }

  /* Is er betaald, dan ziet de gast eerst wat hij terugkrijgt en bevestigt hij precies dat. */
  async function annuleerBetaald(b, gezien) {
    if (b.van < geld.vandaag()) return { status: 409, error: 'Dit verblijf is al begonnen; annuleren kan niet meer. Ging er iets mis, dien dan een klacht in.' };
    const { pct, centen } = geld.annuleerNu(b), beleid = ANNULERING[annuleren.beleidVan(huizen()[b.huisId])];
    if (gezien == null || gezien === '' || Math.round(Number(gezien) * 100) !== centen) return { status: 409, code: 'BEVESTIG_TERUG', terug: centen / 100,
      error: 'Annuleer je nu, dan krijg je ' + geld.euro(centen) + ' van ' + geld.euro(b.geld.centen) + ' terug. Bevestig dit om te annuleren.' };
    const r = await ctx.geldvrij.annuleer(b.ref, pct, 'annuleer', nu => annuleren.laatVervallen(nu, huizen()[nu.huisId], pct));
    return r.error ? r : { ok: true, ref: b.ref, terugPct: pct, terug: r.let ? null : r.terugCenten / 100, ...(r.let ? { let: r.let } : {}), beleid };
  }

  function checkin(codenaam, ref) {
    const b = vind(ref);
    if (!b || b.gast !== codenaam) return { status: 404, error: 'Deze boeking is er niet.' };
    const nee = require('./checkindag')(b); if (nee) return nee;
    b.status = 'ingecheckt';
    save();
    return { ok: true, boeking: gastZicht(b) };
  }
  function checkuit(codenaam, ref) {
    const b = vind(ref);
    // ook een co-host: die ziet hetzelfde bord
    if (!b || (b.gast !== codenaam && b.host !== codenaam && !ctx.magBeheren(huizen()[b.huisId], codenaam))) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status !== 'ingecheckt') return { status: 409, error: 'Er is niemand ingecheckt.' };
    b.status = 'uitgecheckt';
    if (!b.viaRtg) b.uitbetaling = { status: 'zelf-afspreken', bedrag: b.prijsopbouw.totaal };
    save();
    return { ok: true, boeking: gastZicht(b), review: 'Jullie kunnen elkaar nu allebei een review geven.' };
  }

  return { thuisBeslis: beslis, thuisAnnuleer: annuleer, thuisCheckin: checkin, thuisCheckuit: checkuit,
    thuisGastZicht: gastZicht, thuisHostZicht: hostZicht };
};
