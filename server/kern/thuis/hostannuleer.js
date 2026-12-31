'use strict';
/* RTG Thuis, deel "de verhuurder": een bevestigd verblijf afzeggen, een verblijf
   afsluiten waarvan de gast het inchecken vergat, en het einde van een aanvraag waar
   niemand op antwoordt. Een vervallen aanvraag is een afgewezen aanvraag: de kalender
   is dan weer vrij (../thuis/index.js, `vrij`). Zegt de verhuurder een betaald verblijf
   af, dan krijgt de gast eerst alles terug (./geldvrij.js) en verandert daarna de stand. */
const { datumIn } = require('../tijdzone');
const REACTIE_DAGEN = 7, DAG = 86400000;

module.exports = (ctx) => {
  const { geld, save, schoon, boekingen, huizen, magBeheren } = ctx;
  const huisklok = require('../../lib/klok').nu;
  const vanHost = (codenaam, ref) => { const b = boekingen().find(x => x.ref === String(ref || '')); return b && magBeheren(huizen()[b.huisId], codenaam) ? b : null; };

  function hostAnnuleer(codenaam, ref, reden) {
    const b = vanHost(codenaam, ref);
    if (!b) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status === 'geannuleerd' && b.doorHost) return { ok: true, herhaald: true, boeking: ctx.thuisHostZicht(b) };
    if (b.status !== 'bevestigd' && b.status !== geld.OPEN) return { status: 409, error: 'Alleen een bevestigd verblijf dat nog niet begon kun je annuleren.' };
    // vanaf de dag van aankomst is het een verblijf, en wat al is uitbetaald komt zo niet terug bij de gast
    if ((b.status === 'bevestigd' && b.van <= datumIn()) || (b.geld && b.geld.vrij))
      return { status: 409, error: 'Dit verblijf is al begonnen of voorbij; annuleren kan niet meer. Gaat er iets mis, dien dan een klacht in.' };
    const waarom = schoon(reden, 200);
    if (!waarom || waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom; de gast leest dit.' };
    const zet = x => Object.assign(x, { status: 'geannuleerd', doorHost: true, terugPct: 100, reden: waarom });
    const laat = geld.vindBetaling(b);
    if (b.geld) return (laat || b.geld.laat ? ctx.geldvrij.stopLaat(b.ref, zet) : ctx.geldvrij.annuleer(b.ref, 100, 'host', zet))
      .then(r => (r.error ? r : { ok: true, terug: r.terugCenten / 100, boeking: ctx.thuisHostZicht(vanHost(codenaam, ref) || b) }));
    zet(b);
    save();
    return { ok: true, boeking: ctx.thuisHostZicht(b) };
  }

  /* De dagen zijn voorbij en niemand checkte in: dan rondt de verhuurder het af. */
  function rondAf(codenaam, ref) {
    const b = vanHost(codenaam, ref);
    if (!b) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status === 'uitgecheckt') return { ok: true, herhaald: true, boeking: ctx.thuisHostZicht(b) };
    if (b.status !== 'bevestigd' || b.tot > datumIn()) return { status: 409, error: 'Dit verblijf is nog niet voorbij.' };
    Object.assign(b, { status: 'uitgecheckt' }, b.viaRtg ? {} : { uitbetaling: { status: 'zelf-afspreken', bedrag: b.prijsopbouw.totaal } });
    save();
    return { ok: true, boeking: ctx.thuisHostZicht(b) };
  }

  /* Geeft de boekingen terug die net vervielen; ./seinen.js vertelt het door. */
  function verlopen() {
    const uit = [];
    for (const b of boekingen()) {
      if (!b || b.status !== 'aangevraagd') continue;
      if (b.van >= datumIn() && Date.parse(b.at) > huisklok() - REACTIE_DAGEN * DAG) continue;
      Object.assign(b, { status: 'afgewezen', verlopen: true, reden: 'De verhuurder reageerde niet op tijd.' });
      uit.push(b);
    }
    if (uit.length) save();
    return uit;
  }

  return { thuisHostAnnuleer: hostAnnuleer, thuisRondAf: rondAf, thuisVerlopen: verlopen };
};
