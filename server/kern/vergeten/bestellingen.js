/* Vergeten, deelbestand "bestellingen": WAT EEN LID BIJ EEN ZAAK BESTELDE OF BOEKTE.

   Een bestelling, een rit, een boeking, een tafel en een kamer zijn de administratie van de
   zaak en blijven staan; een lid dat vergeten wil worden, heeft niets geannuleerd. Wat van het
   LID is gaat eruit: het zorgprofiel dat meereisde en de vrije tekst die hij erbij schreef.

   TWEE SOORTEN, met een verschil:
     - een tafel en een kamer verliezen ook de sleutel en de codenaam;
     - een bestelling, een boeking, een rit en een zorgafspraak houden die EEN VASTE TERMIJN,
       zodat de zaak een klacht of een terugbetaling kan afhandelen. Daarna gaan ze er ook daar
       uit (../../opzet/vergeetlos.js; besluit van de eigenaar, 28 december 2026). De opdracht
       gaat hieronder mee in `teWissen`.

   EN DE ZAAK MOET HET WETEN. Loopt er nog iets waar een allergie of een wens bij stond, dan
   verdwijnt die van haar scherm. Stil weghalen kan een gast ziek maken, dus krijgt zij een
   bericht dat ze het opnieuw moet vragen, zonder te zeggen wat er stond en van wie.

   De rekening van een restaurant en de offertes zijn hier al schoon: ./positie.js en
   ./zaakboeken.js gingen voor. Zij geven in `lopend` mee wat de zaak nog moet navragen. De bel
   van de zaak zelf doet ./anoniem.js, daarna.

   Dezelfde rijen staan ook in het grootboek en in het archief. Die draaien niet mee terug als de
   wissing botst, dus dat gebeurt na het vastleggen (../../opzet/vergeetrest.js).

   Wat een domein zelf bezit (kern/eigencollectie.js) wist dat domein; ontbreekt zo'n functie, dan
   is dat een fout en geen overslag. */
'use strict';
const { OP_VERZOEK } = require('../../lib/heelnaam');
const doorgang = require('./doorgang');
const { WEG, loopt, samenMet, zonderNaam, kaal, KAAL } = require('./zaakrij');

module.exports = (kern) => {
  const eis = (fn, naam) => {
    if (typeof fn !== 'function') throw new Error('vergeten/bestellingen: ' + naam + ' ontbreekt in de kern; ' +
      'zonder die functie blijven gegevens van dit lid staan');
    return fn;
  };

  /* `oud`: rijen die niet meer in het werkgeheugen staan. Het antwoord is wat een zaak opnieuw
     moet vragen: { code, wat, datum, tafel }. */
  function wisBestellingen(key, codenaam, { oud = {}, lopend = [], teWissen } = {}) {
    const orders = eis(kern.transactiesLid?.ordersVanKlant, 'transactiesLid.ordersVanKlant');
    const boekingen = eis(kern.transactiesLid?.boekingenVanKlant, 'transactiesLid.boekingenVanKlant');
    const verblijven = eis(kern.verblijfVergeet, 'verblijfVergeet');
    const care = eis(kern.careVergeet, 'careVergeet');
    const tafellijst = eis(kern.tafelwensen?.gastVergeet, 'tafelwensen.gastVergeet');
    const aankomsten = eis(require('../horeca')(kern).vergeetAankomsten, 'horeca.vergeetAankomsten');
    const zendingen = eis(kern.vrachtOntvangerVergeet, 'vrachtOntvangerVergeet');
    if (!key) return [];
    zendingen(key);

    const tak = doorgang(kern.db), vragen = [];
    const meld = (rij, stond, wat, terugval) => {
      if (stond && loopt(rij, terugval)) vragen.push({ code: rij.supplierCode, wat, datum: rij.datum || null, tafel: rij.tafel || null });
    };
    const met = (nu, naam) => { const kent = new Set(nu.map(r => r.ref)); return [...nu, ...(oud[naam] || []).filter(r => !kent.has(r.ref))]; };

    for (const x of lopend) meld(x, true, x.wat);
    const bonnen = met(orders(key), 'orders'), boekjes = met(boekingen(key), 'boekingen');
    const ritten = (tak('rides') || []).filter(r => r && r.customerKey === key), zorg = care(key);
    if (teWissen && (oud.archief || bonnen.length || boekjes.length || ritten.length || zorg.length)) teWissen.add({ soort: 'loskoppelen', wat: key });
    for (const o of bonnen) meld(o, KAAL.orders(o), 'bestelling ' + o.ref, o.at);
    for (const b of boekjes) {
      meld(b, KAAL.boekingen(b), 'boeking ' + b.ref);
      // meekijken op de kaart was zijn eigen toestemming (routes/member/voertuigen)
      for (const plekken of [tak('huurLocaties'), tak('charterLocaties')]) if (plekken) delete plekken[b.ref];
    }
    for (const r of ritten) meld(r, kaal(r, ['note']), 'rit ' + r.ref, r.at);

    const standen = new Map(), stoelen = new Set([codenaam]), betaald = new Set();
    for (const r of tak('reserveringen') || []) {
      if (!r) continue;
      const samen = samenMet(r.customerCodename, codenaam);
      if (r.customerKey !== key && !samen) continue;
      if (r.customerKey === key) {
        standen.set(r.id, r.status); (samen ? betaald : stoelen).add(r.customerCodename);
        // op twee namen staat er geen notitie van dit lid maar die van de date
        const zorg = !!r.zorg, stond = kaal(r, samen ? [] : ['notitie']);
        // waarom een medewerker zijn aanvraag doorzette (kern/ervaring/tafeluitzondering.js)
        if (r.annuleerReden) r.annuleerReden = OP_VERZOEK; // waarom de zaak afzegde (kern/ervaring/tafel-einde.js)
        if (r.doorgezet) r.doorgezet = { ...r.doorgezet, reden: OP_VERZOEK };
        // wie er betaalde; een teruggave die nog open staat kan dan niet meer (kern/ervaring/tafel-geldterug.js)
        if (r.aanbetaling) { delete r.aanbetaling.codenaam; delete r.aanbetaling.poging; }
        // bij een aankomst schrijft de motor de zone in de notitie; de wensen zelf meldt horeca hieronder
        meld(r, r.arrivalId ? zorg : stond, 'de tafel van ' + r.datum + ' om ' + r.tijd);
        r.customerKey = null;
      }
      r.customerCodename = samen ? zonderNaam(r.customerCodename, codenaam) : WEG;
    }
    for (const a of aankomsten(standen)) meld(a, a.stond, a.wat);
    for (const v of verblijven(key)) meld(v, v.stond, 'het verblijf ' + (v.ref || 'vanaf ' + v.aankomst));
    for (const c of zorg) meld(c, c.stond, 'de afspraak ' + c.ref);
    stoelen.delete(null); stoelen.delete(undefined);   // een stoel zonder naam is niet van hem
    /* Een stoel op twee namen blijft staan. Wat erop staat kwam uit het profiel van
       wie boekte (kern/tafeldek.js), dus dat gaat alleen weg als dit lid dat was. */
    const anders = naam => samenMet(naam, codenaam) ? { naam: zonderNaam(naam, codenaam), leeg: betaald.has(naam) } : null;
    for (const t of tafellijst(stoelen, anders))   // alleen als deze tafel op die dag nog niet genoemd is
      if (!vragen.some(v => v.code === t.supplierCode && v.datum === t.datum && String(v.tafel) === String(t.tafel))) meld(t, t.stond, 'tafel ' + t.tafel + ' op de tafellijst');
    return vragen;
  }

  function vraagOpnieuw(vragen) {
    for (const { code, wat } of vragen) {
      kern.notifySupplier(code, { icon: 'zorg', title: 'Vraag allergieën en wensen opnieuw',
        body: 'Een gast liet zijn gegevens wissen. Voor ' + wat + ' ziet u geen allergieën, wensen of notities meer. Vraag ze opnieuw voordat u verdergaat.' });
      kern.sseToSupplier(code, 'sync', { scope: 'orders' });
    }
  }

  return { wisBestellingen, vraagOpnieuw };
};
