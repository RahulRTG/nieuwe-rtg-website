/* Leden-deel "betaalnaloop" (kern/ervaring/leden): NAVRAGEN OF EEN BETALING UIT DE APP TOCH IS GELUKT.

   Bij het betalen staat er `poging` op de bestelling of de rit (../../../lib/betaalpoging.js).
   Komt het lid terug, dan maakt zijn volgende tik de betaling af. Komt het niet terug, dan
   vroeg niemand het na. Deze ronde wel, met drie uitkomsten:
     - gestopt (geannuleerd of geweigerd): het geld gaat terug (../../pay/laatbetaald.js);
     - net besteld: de betaling wordt afgemaakt langs dezelfde weg als het lid; er wordt
       niets opnieuw afgeschreven, want de ontvangst is er al;
     - langer dan een half uur wachten: dan is de aanvraag verlopen, ook voor het lid
       (../../lidacties/betalen.js). Zij stopt en het geld gaat terug. */
'use strict';
const laat = require('../../pay/laatbetaald');
const klok = require('../../../lib/klok');
const DOOD = ['geweigerd', 'geannuleerd', 'terugbetaald'], VERLOPEN_MS = 30 * 60000, RUST_MS = 2 * 60000;

/* `betaal` = { order, ride }: de betaalwegen van het lid zelf; die ontstaan later in de opstart. */
module.exports = ({ rijen, payVan, save, notify }) => {
  const pay = () => (typeof payVan === 'function' && payVan()) || null;
  const op = () => new Date(klok.nu()).toISOString();
  const teDoen = o => !!o && (laat.nogTerug(o) || (!!o.poging && !o.paid && !o.refunded));
  const lijst = () => ['order', 'ride'].flatMap(soort => rijen(soort).filter(teDoen).map(o => ({ soort, ref: o.ref })));
  const vind = (soort, ref) => rijen(soort).find(o => o.ref === ref);

  async function terug(o, soort) {
    if (!laat.vind(pay(), o, soort, op())) return false;
    save(); // eerst staat vast dat het terug moet, dan pas beweegt het geld
    const r = await laat.geefTerug(pay(), o, op());
    save();
    if (r.ok && r.centen && o.customerKey) notify(o.customerKey, { icon: 'betalen', title: o.supplierName, scope: 'orders',
      body: 'Uw ' + (soort === 'ride' ? 'rit' : 'bestelling') + ' ging niet door. \u20AC ' + (r.centen / 100).toFixed(2).replace('.', ',') + ' staat weer op uw RTG-saldo.' });
    return !!r.ok;
  }
  async function een(betaal, soort, ref, nuMeteen) {
    const o = vind(soort, ref); if (!teDoen(o)) return false;
    if (DOOD.includes(o.status) || laat.nogTerug(o)) return terug(o, soort);
    if (!laat.betaald(pay(), o, soort)) return false;
    const oud = klok.nu() - Date.parse(o.at);
    if (o.status === 'wacht-op-betaling' && (nuMeteen || oud > VERLOPEN_MS)) { o.status = 'geweigerd'; o.geannuleerdDoor = 'niet-betaald'; return terug(o, soort); }
    if (!nuMeteen && klok.nu() - Date.parse(o.poging.at) < RUST_MS) return false; // het lid is er misschien nog mee bezig
    const r = await betaal[soort]({ key: o.customerKey, tier: o.customerTier, account: { codename: o.customerCodename } }, { ref });
    return !!r.ok;
  }
  async function ronde(betaal) {
    let n = 0;
    for (const { soort, ref } of lijst()) {
      try { if (await een(betaal, soort, ref)) n++; } catch (e) { console.warn('[betaalnaloop] wacht op de volgende ronde:', e && e.message); }
    }
    return n;
  }
  /* Het lid wist zijn account (../../../opzet/geldvoorvertrek.js): nu of niet meer. */
  async function vertrek(key, betaal) {
    for (const { soort, ref } of lijst()) {
      const o = vind(soort, ref); if (!key || o.customerKey !== key) continue;
      await een(betaal, soort, ref, true);
      if (o.status === 'wacht-op-betaling') { o.status = 'geweigerd'; o.geannuleerdDoor = 'lid'; }
      delete o.poging; save();
    }
  }
  return Object.freeze({ ronde, vertrek, nodig: () => ['order', 'ride'].some(soort => rijen(soort).some(teDoen)) });
};
