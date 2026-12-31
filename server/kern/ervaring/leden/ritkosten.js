/* EEN RIT UIT DE LEDENAPP, TE LAAT GEANNULEERD OF ZONDER REIZIGER. De rekenregels zijn
   die van alle ritten (../../mobiliteit/ritafspraak.js); het verschil is het geld. Deze
   rit is vooraf betaald, dus het afgesproken bedrag blijft bij de vervoerder en de rest
   gaat terug, langs dezelfde terugweg als elke andere rit (../../pay/bonterug.js).
   Besluit van de eigenaar, 30 december 2026. */
'use strict';
const huisklok = require('../../../lib/klok');
const A = require('../../mobiliteit/ritafspraak');
const { nogTerugCenten, terugVelden } = require('../../pay/bonterug');
const laat = require('../../pay/laatbetaald');
const { klachtLink } = require('../../mobiliteit/ritkosten');
const ONDERWEG = ['geaccepteerd', 'onderweg', 'aangekomen'];

// mag het lid deze rit nog zelf annuleren? Ook na het toewijzen, als er iets over is afgesproken
const magNog = r => (['wacht-op-betaling', 'aangevraagd'].includes(r.status) && !r.driver) || (!!r.ritAfspraak && ONDERWEG.includes(r.status));

module.exports = ({ ritten, save, nu, notify, notifySupplier, sseToSupplier, sseToOffice, geldTerug, payVan }) => {
  const ms = () => huisklok.nu();
  const vorm = r => ({ status: r.status, ritAfspraak: r.ritAfspraak, vertrekWens: r.plannedFor, gemaakt: r.at, geaccepteerdAt: r.geaccepteerdAt, aangekomenAt: r.aangekomenAt });
  const hooguit = (r, centen) => Math.min(centen, nogTerugCenten(r));
  const ritKostenNu = r => (r.ritAfspraak ? hooguit(r, A.annuleerCenten(vorm(r), ms())) : 0);

  /* Eerst het geld, dan de rit. Het bedrag ligt vast zodra het lid het bevestigt: een
     nieuwe poging na een storing boekt daardoor hetzelfde. */
  async function sluit(r, soort, centen) {
    const k = r.ritKostenPoging || (r.ritKostenPoging = { soort, centen, at: nu() });
    const wasBetaald = r.paid && r.quote > 0;
    let terugCenten = 0;
    if (wasBetaald) {
      save();
      const betaald = r.payBetaaldCenten == null ? null : nogTerugCenten(r);
      const terug = await geldTerug(r, k.centen ? 'Rit, min de afgesproken kosten' : 'Rit geannuleerd', k.centen);
      if (terug.error) { if ((terug.status || 0) < 500) { delete r.ritKostenPoging; save(); } return terug; }
      if (r.refunded) return { ok: true, herhaald: true, k, terugCenten: Math.max(0, (r.payTerugLidCenten || 0)) };
      terugCenten = betaald == null ? Math.round(r.quote * 100) : betaald - k.centen;
      r.payTerugLidCenten = terugCenten;
      Object.assign(r, { paid: false }, terugVelden(nu()));
      // het ingehouden deel is niet terug: zo komt ook de commissie naar verhouding terug
      if (k.centen) r.terugbetaling = { bedrag: Math.round(r.quote * 100 - k.centen) / 100, op: r.refundedAt };
    }
    if (k.centen) r.ritKosten = { soort: k.soort, centen: k.centen, at: nu(), stand: 'betaald' };
    delete r.ritKostenPoging;
    r.status = 'geweigerd'; r.geannuleerdDoor = k.soort === 'noshow' ? 'niet-gekomen' : 'lid'; laat.gestopt(r, nu());
    save();
    sseToSupplier(r.supplierCode, 'sync', { scope: 'orders' }); sseToOffice('sync', { scope: 'orders' });
    return { ok: true, k, terugCenten };
  }

  async function ritAnnuleer(key, ref, opties = {}) {
    const r = ritten().find(x => x.ref === ref && (x.customerKey || x.customerTier) === key);
    if (!r) return { status: 404, error: 'Rit niet gevonden.' };
    if (!magNog(r)) return { status: 409, error: r.driver && !['geweigerd', 'afgerond'].includes(r.status) ? 'Deze rit is al toegewezen en kan niet meer geannuleerd worden. Bel de vervoerder.' : 'Deze rit kan niet meer geannuleerd worden.' };
    const centen = r.ritKostenPoging ? r.ritKostenPoging.centen : ritKostenNu(r);
    if (centen && Number(opties.centen) !== centen) return { status: 409, code: 'BEVESTIG_RITKOSTEN', centen,
      error: 'De gratis tijd is voorbij. Annuleren kost nu ' + A.euro(centen) + '. U krijgt ' + A.euro(nogTerugCenten(r) - centen) + ' terug op uw RTG-saldo.' };
    if (laat.vind(payVan(), r, 'ride', nu())) { // betaald, maar het antwoord viel weg: alles terug, nu of in ./betaalnaloop.js
      save(); const t = await laat.geefTerug(payVan(), r, nu());
      const klaar = await sluit(r, 'annuleren', 0);
      return klaar.error ? klaar : { ok: true, terugbetaald: (t.centen || 0) / 100, kosten: 0, ...(laat.zin(r) ? { let: laat.zin(r) } : {}), opdrachtRef: r.opdrachtRef || null };
    }
    const uit = await sluit(r, 'annuleren', centen);
    if (uit.error) return uit;
    if (!uit.herhaald) notifySupplier(r.supplierCode, { icon: 'betalen', title: 'Rit geannuleerd', body: r.customerCodename + ' annuleerde ' + r.ref +
      (uit.terugCenten ? ' (' + A.euro(uit.terugCenten) + ' retour)' : '') + (uit.k.centen ? '. U houdt ' + A.euro(uit.k.centen) + ' voor te laat annuleren.' : '') });
    return { ok: true, terugbetaald: uit.terugCenten / 100, kosten: uit.k.centen, ...(laat.zin(r) ? { let: laat.zin(r) } : {}), opdrachtRef: r.opdrachtRef || null };
  }

  /* De chauffeur wachtte en vertrekt zonder reiziger. */
  async function ritNietGekomen(code, ref) {
    const r = ritten().find(x => x.ref === ref && x.supplierCode === code);
    if (!r) return { status: 404, error: 'Rit niet gevonden.' };
    if (r.geannuleerdDoor === 'niet-gekomen') return { ok: true, herhaald: true, ride: r };
    if (r.status !== 'aangekomen') return { status: 409, error: 'Meld eerst dat u voor staat. Daarna kunt u melden dat de reiziger niet kwam.' };
    const n = r.ritKostenPoging ? { centen: r.ritKostenPoging.centen } : A.noShow(vorm(r), ms());
    if (n.wachtTot) return { status: 409, code: 'NOG_WACHTEN', error: 'Wacht nog tot ' + A.klok(n.wachtTot) + '. Daarna kunt u melden dat de reiziger niet kwam.' };
    const uit = await sluit(r, 'noshow', hooguit(r, n.centen));
    if (uit.error) return uit;
    if (!uit.herhaald) notify(r.customerKey, { icon: 'auto', title: r.supplierName, scope: 'orders', link: klachtLink(r.ref, 'ride'),
      body: 'De chauffeur wachtte op u en is zonder u vertrokken. ' + (uit.k.centen ? 'Zoals bij het boeken getoond kost dat ' + A.euro(uit.k.centen) + '. ' : '') +
        (uit.terugCenten ? A.euro(uit.terugCenten) + ' staat terug op uw RTG-saldo. ' : '') + 'Klopt het niet, dien dan een klacht in.' });
    return { ok: true, ride: r, kosten: uit.k.centen };
  }

  /* De vervoerder geeft de ingehouden kosten alsnog terug. */
  async function ritKostenTerug(code, ref, body = {}) {
    const r = ritten().find(x => x.ref === String(ref || '') && x.supplierCode === code);
    if (!r || !r.ritKosten) return { status: 404, error: 'Er staan geen kosten bij deze rit.' };
    const reden = String(body.reden || '').trim().slice(0, 200), pay = payVan();
    if (r.ritKosten.stand === 'terug') return { ok: true, herhaald: true, centen: r.ritKosten.centen };
    if (!reden) return { status: 400, error: 'Schrijf op waarom. De reiziger leest dit.' };
    if (!pay || !pay.terugZaak) return { status: 503, error: 'RTG Pay is niet bereikbaar; er is niets veranderd.' };
    let t;
    try { t = await pay.terugZaak({ codenaam: r.customerCodename, supplierCode: code, centen: r.ritKosten.centen, bijlageCenten: 0, oms: 'Kosten van een rit terug', ref: r.ref, idem: 'ritkosten-terug:' + r.ref }); }
    catch (e) { t = { status: 503, error: 'De terugbetaling kon niet worden geboekt; er is niets veranderd.' }; }
    if (t.error) return { status: t.status || 409, error: t.error, code: t.code };
    if (r.ritKosten.stand === 'terug') return { ok: true, herhaald: true, centen: r.ritKosten.centen };
    Object.assign(r.ritKosten, { stand: 'terug', klaarAt: nu(), reden });
    // nu is alles terug: de rest van de factuur en van de commissie volgt in de commerciele ronde
    r.creditnota = { stand: 'open' }; if (r.terugbetaling) r.terugbetaling.bedrag = r.quote;
    save();
    notify(r.customerKey, { icon: 'auto', title: r.supplierName, scope: 'orders', body: A.euro(r.ritKosten.centen) + ' voor uw rit staat terug op uw RTG-saldo. Reden: ' + reden });
    return { ok: true, centen: r.ritKosten.centen };
  }
  const ritKostenLijst = code => ritten().filter(r => r.supplierCode === code && r.ritKosten && r.ritKosten.stand === 'betaald').slice(0, 25)
    .map(r => ({ ref: r.ref, van: r.from, naar: r.to || 'bestemming', soort: r.ritKosten.soort, centen: r.ritKosten.centen, stand: 'betaald' }));
  return { ritAnnuleer, zaak: { 'rit-niet-gekomen': ritNietGekomen, 'rit-kosten-terug': ritKostenTerug, 'rit-kosten-lijst': async code => ({ ok: true, lijst: ritKostenLijst(code) }) } };
};
module.exports.magNog = magNog;
