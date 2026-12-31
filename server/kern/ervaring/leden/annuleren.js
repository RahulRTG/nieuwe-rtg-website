/* Leden-deel "annuleren" (kern/ervaring/leden): annuleren door het lid.
   Verbatim afgesplitst uit leden.js.

   De WACHTLIJST stond hier ook en woont sinds 13 september 2026 in
   ./wachtlijst.js -- dit bestand stond op drie bytes van de 10 KB-grens van
   keuringsregel 13. De band blijft: bij een geannuleerde plek (ticket, event)
   krijgt de eerste op de wachtlijst meteen bericht, dus annuleerItem roept
   meldWachtlijst() daar aan. */
module.exports = (ctx) => {
  const { db, save, findSupplier, notify, notifySupplier, sseToSupplier, sseToOffice, sseToCustomer,
    ticketsVoorSlot, orderMetRef, boekingMetRef, id, nu, payVan } = ctx;

  const { nogTerugEuro, terugVelden } = require('../../pay/bonterug');
  /* Geld terug, alleen voor wat echt via RTG is betaald: zie ../../pay/bonterug.js. */
  const geldTerug = (item, oms, inhouden) => require('../../pay/bonterug').bonTerug(typeof payVan === 'function' ? payVan() : null, item, oms, inhouden);

  const laat = require('../../pay/laatbetaald');
  const betaalNaloop = require('./betaalnaloop')({ rijen: soort => (soort === 'ride' ? db.data.rides : db.data.orders) || [], payVan, save, notify });
  const ritKosten = require('./ritkosten')({ ritten: () => db.data.rides, save, nu, notify, notifySupplier, sseToSupplier, sseToOffice, geldTerug,
    payVan: () => (typeof payVan === 'function' ? payVan() : null) });

  /* ---- 2. annuleren door het lid ----
     Terugbetaalregels: een betaalde annulering spiegelt de refund-flow van de
     zaak. Voor een ORDER is dat sinds 13 september een tegenboeking (paid blijft
     staan, refunded erbij); rides en boekingen wissen nog. Orders kunnen tot de
     bereiding begint;
     ritten zie ./ritkosten.js; tickets tot 24 uur voor het tijdslot;
     overige boekingen zolang ze niet afgerond zijn. */
  async function annuleerItem(sess, soort, ref, opties) {
    const key = sess.key;
    if (soort === 'order') {
      const o = orderMetRef(ref);
      if (!o || (o.customerKey || o.customerTier) !== key) return { status: 404, error: 'Bestelling niet gevonden.' };
      if (!['wacht-op-betaling', 'nieuw'].includes(o.status)) return { status: 409, error: 'Deze bestelling is al in behandeling (' + o.status + ') en kan niet meer geannuleerd worden.' };
      const wasBetaald = o.paid, pay = typeof payVan === 'function' ? payVan() : null;
      // hij betaalde deze bon in een gezamenlijke rekening, en dat antwoord viel weg: eerst die afmaken
      const samen = !wasBetaald && o.betaalMoment === 'achteraf' && pay && pay.openZaakbetaling ? pay.openZaakbetaling({ codenaam: o.customerCodename, supplierCode: o.supplierCode }) : null;
      if (samen && (samen.error || (samen.regels || []).some(r => r.ref === o.ref)))
        return { status: 409, error: 'Uw rekening bij ' + o.supplierName + ' is misschien al betaald. Open de rekening en rond haar eerst af.' };
      let over = 0;
      if (!wasBetaald && laat.vind(pay, o, 'order', nu())) { save(); over = (await laat.geefTerug(pay, o, nu())).centen || 0; } // lukt het niet, dan doet ./betaalnaloop.js het
      if (wasBetaald) {
        const terug = await geldTerug(o, 'Bestelling geannuleerd');
        if (terug.error) return terug;
      }
      // tegenboeking, niet wissen
      if (o.paid) Object.assign(o, terugVelden(nu()));
      o.status = wasBetaald ? 'terugbetaald' : 'geweigerd';
      o.geannuleerdDoor = 'lid'; laat.gestopt(o, nu());
      if (o.geo) o.geo = null;   // geannuleerd: het bezorgpunt gaat, het adres blijft (NAVIGATIE.md N20)
      save();
      if (wasBetaald || o.status !== 'wacht-op-betaling') {
        notifySupplier(o.supplierCode, { icon: 'betalen', title: 'Bestelling geannuleerd', body: o.customerCodename + ' annuleerde ' + o.ref + (wasBetaald ? ' (€ ' + nogTerugEuro(o, o.total) + ' retour)' : '') });
        sseToSupplier(o.supplierCode, 'sync', { scope: 'orders' });
      }
      sseToOffice('sync', { scope: 'orders' });
      return { ok: true, terugbetaald: wasBetaald ? nogTerugEuro(o, o.total) : over / 100, ...(laat.zin(o) ? { let: laat.zin(o) } : {}) };
    }
    if (soort === 'ride') return ritKosten.ritAnnuleer(key, ref, opties); // tot de reiziger instapt, met de afgesproken kosten
    // de vervoerder: de reiziger kwam niet, kosten terug, en wat er is ingehouden
    if (opties && opties.zaak && Object.hasOwn(ritKosten.zaak, soort)) return ritKosten.zaak[soort](opties.zaak, ref, opties);
    if (soort === 'onbetaald-geweigerd' && opties && opties.zaak) return { ok: true, terug: await betaalNaloop.geweigerd(opties.soort, ref) };
    if (soort === 'boeking') return annuleerBoeking(sess, ref, opties);
    // alleen de zaak: het slot of event gaat niet door, dus wie wachtte hoeft niet langer te wachten
    if (soort === 'wachtlijst' && opties && opties.zaak) return wachtlijst.wachtlijstVervalt(ref);
    return { status: 400, error: 'Onbekend soort (order, ride of boeking).' };
  }

  /* De wachtlijst woont sinds 13 september in ./wachtlijst.js. De band blijft:
     een geannuleerde plek bericht de eerste op de lijst, dus annuleerItem roept
     meldWachtlijst() aan. Naar buiten toe verandert er niets -- de aanroepers
     krijgen dezelfde namen uit dezelfde tas. */
  const wachtlijstOpslag = {
    lees() {
      if (!Array.isArray(db.data.wachtlijsten)) db.data.wachtlijsten = [];
      return db.data.wachtlijsten;
    },
    kijk: () => db.data.wachtlijsten || [], // lezen zonder aan te leggen
    vervang(lijst) { db.data.wachtlijsten = lijst; }
  };
  const wachtlijst = require('./wachtlijst')(Object.assign({}, ctx, { wachtlijstOpslag }));
  const { zetOpWachtlijst, mijnWachtlijst, meldWachtlijst, rsvpAnnuleer, uitjesVergeet } = wachtlijst;

  const annuleerBoeking = require('./boeking-annuleren')({ ...ctx, meldWachtlijst });

  /* De zaak gebruikt DEZELFDE terugweg (terugstorten, een betaalde bon of rit
     weigeren). Daar stond tot 29 december 2026 alleen een vlag en een bericht:
     "U ontvangt € x retour", zonder boeking. Een tweede terugweg zou weer een
     plek zijn die het geld kan vergeten; daarom deze ene, onder een eigen naam. */
  const stortTerugNaarLid = geldTerug;

  return { betaalNaloop, stortTerugNaarLid, annuleerItem, zetOpWachtlijst, mijnWachtlijst, meldWachtlijst, rsvpAnnuleer, uitjesVergeet };
};
