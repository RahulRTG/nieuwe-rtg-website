'use strict';
/* RTG Thuis, deel "de verhuurder": een bevestigd verblijf afzeggen, een verblijf
   afsluiten waarvan de gast het inchecken vergat, en het einde van een aanvraag waar
   niemand op antwoordt. Een vervallen aanvraag is een afgewezen aanvraag: de kalender
   is dan weer vrij (../thuis/index.js, `vrij`). Zegt de verhuurder een betaald verblijf
   af, dan krijgt de gast eerst alles terug (./geldvrij.js) en verandert daarna de stand.

   OOK VANAF DE DAG VAN AANKOMST kan hij zo laten weten dat het niet doorgaat, tot dertig
   dagen na vertrek en zolang de gast niet is ingecheckt (besluit van 31 december 2026).
   Is hij al betaald, dan betaalt RTG de gast en houdt dat in op zijn volgende
   uitbetalingen (./geldvoorschot.js). Hij ziet dat bedrag eerst en bevestigt het. */
const { datumIn, plusDagen } = require('../tijdzone');
const REACTIE_DAGEN = 7, NA_DAGEN = 30, DAG = 86400000;

module.exports = (ctx) => {
  const { geld, save, schoon, boekingen, huizen, magBeheren } = ctx;
  const huisklok = require('../../lib/klok').nu;
  const vanHost = (codenaam, ref) => { const b = boekingen().find(x => x.ref === String(ref || '')); return b && magBeheren(huizen()[b.huisId], codenaam) ? b : null; };

  function hostAnnuleer(codenaam, ref, reden, gezien) {
    const b = vanHost(codenaam, ref);
    if (!b) return { status: 404, error: 'Deze boeking is er niet.' };
    if (b.status === 'geannuleerd' && b.doorHost) return { ok: true, herhaald: true, boeking: ctx.thuisHostZicht(b) };
    if (b.status !== 'bevestigd' && b.status !== geld.OPEN) return { status: 409, error: 'Je gast is al ingecheckt of dit verblijf is klaar. Ging er iets mis, dien dan een klacht in; een medewerker van RTG beslist.' };
    if (b.tot < plusDagen(datumIn(), -NA_DAGEN)) return { status: 409, error: 'Dit verblijf is meer dan dertig dagen voorbij. Dien een klacht in; een medewerker van RTG beslist.' };
    const waarom = schoon(reden, 200);
    if (!waarom || waarom.length < 3) return { status: 400, error: 'Schrijf kort waarom; de gast leest dit.' };
    const zet = x => Object.assign(x, { status: 'geannuleerd', doorHost: true, terugPct: 100, reden: waarom });
    if (b.geld && b.geld.vrij) return naUitbetaling(codenaam, b, gezien, zet);
    const laat = geld.vindGastgeld(b);
    if (b.geld) return (laat || b.geld.laat ? ctx.geldvrij.stopLaat(b.ref, zet) : ctx.geldvrij.annuleer(b.ref, 100, 'host', zet))
      .then(r => (r.error ? r : { ok: true, terug: r.terugCenten / 100, boeking: ctx.thuisHostZicht(vanHost(codenaam, ref) || b) }));
    zet(b);
    save();
    return { ok: true, boeking: ctx.thuisHostZicht(b) };
  }

  /* Hij is al betaald. Eerst ziet hij wat RTG voor hem betaalt en later inhoudt. */
  async function naUitbetaling(codenaam, b, gezien, zet) {
    const centen = ctx.voorschot.ruimte(b), voor = Math.max(0, centen - geld.vast(b));
    if (centen <= 0) { zet(b); save(); return { ok: true, terug: 0, boeking: ctx.thuisHostZicht(b) }; } // alles ging al terug
    if (b.gastWeg) return { status: 409, error: 'Je gast heeft geen account meer, dus wij kunnen niets terugboeken. Dien een klacht in; een medewerker van RTG kijkt ernaar.' };
    if (ctx.voorschot.openBij(b.host).length) return { status: 409, error: 'RTG betaalde al eerder een gast voor je terug en dat bedrag staat nog open. Dien een klacht in; een medewerker van RTG beslist.' };
    if (gezien == null || gezien === '' || Math.round(Number(gezien) * 100) !== voor) return { status: 409, code: 'BEVESTIG_VOORSCHOT', terug: voor / 100,
      error: 'Je kreeg het geld voor dit verblijf al. Annuleer je, dan krijgt je gast ' + geld.euro(centen) + ' meteen terug van RTG. Wij houden ' + geld.euro(voor) + ' in op je volgende uitbetalingen.' };
    const r = await ctx.geldvrij.metVoorschot(b.ref, centen, 'host', zet);
    return r.error ? r : { ok: true, terug: r.terugCenten / 100, ingehouden: voor / 100, boeking: ctx.thuisHostZicht(vanHost(codenaam, b.ref) || b) };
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
