/* Vergeten, deelbestand "zaken": WAT EEN LID BIJ EEN ZAAK BESTELDE OF BOEKTE.

   Een bestelling, een rit, een boeking, een tafel en een kamer zijn de
   administratie van de zaak en blijven staan; een lid dat vergeten wil worden,
   heeft niets geannuleerd. Wat van het LID is gaat eruit: het zorgprofiel dat
   meereisde en de vrije tekst die hij erbij schreef.

   TWEE SOORTEN, met een verschil:
     - een tafel, een kamer en een offerte verliezen ook de sleutel en de codenaam;
     - een bestelling, een boeking, een rit en een rekening houden die. Er kan geld
       aan hangen en de transactielaag (server/db/tx) indexeert op de klantsleutel.
       Dat is het open punt dat ook in ./positie.js staat.

   EN DE ZAAK MOET HET WETEN. Loopt er nog iets waar een allergie of een wens bij
   stond, dan verdwijnt die van haar scherm. Stil weghalen kan een gast ziek
   maken, dus krijgt zij een bericht dat ze het opnieuw moet vragen -- zonder te
   zeggen wat er stond (./zaakbel.js).

   Wat een domein zelf bezit (kern/eigencollectie.js) wist dat domein; ontbreekt
   zo'n functie, dan is dat een fout en geen overslag. */
'use strict';

const { WEG, loopt, samenMet, zonderNaam, kaal, KAAL } = require('./zaakrij');

module.exports = (kern) => {
  const { db } = kern;
  const bel = require('./zaakbel')(kern);
  const eis = (fn, naam) => {
    if (typeof fn !== 'function') throw new Error('vergeten/zaken: ' + naam + ' ontbreekt in de kern; ' +
      'zonder die functie blijven gegevens van dit lid staan');
    return fn;
  };

  /* `oud`: rijen die niet meer in het werkgeheugen staan. Geeft terug wat de zaak
     opnieuw moet vragen, en alle bestellingen en boekingen zoals ze nu zijn. */
  function wisZaken(key, codenaam, oud = {}) {
    const orders = eis(kern.transactiesLid?.ordersVanKlant, 'transactiesLid.ordersVanKlant');
    const boekingen = eis(kern.transactiesLid?.boekingenVanKlant, 'transactiesLid.boekingenVanKlant');
    const verblijven = eis(kern.verblijfVergeet, 'verblijfVergeet');
    const care = eis(kern.careVergeet, 'careVergeet');
    const tafellijst = eis(kern.tafelwensen?.gastVergeet, 'tafelwensen.gastVergeet');
    const offertes = eis(kern.vakwerk?.offertesVergeet, 'vakwerk.offertesVergeet');
    const ritmes = eis(kern.vakwerk?.ritmesVergeet, 'vakwerk.ritmesVergeet');
    const horeca = eis(require('../horeca')(kern).vergeetGast, 'horeca.vergeetGast');
    if (!key) return { vragen: [], orders: [], boekingen: [] };

    const vragen = [];   // { code, wat, datum, tafel }: hier stond nog iets dat de zaak nodig had
    const meld = (rij, stond, wat, terugval) => {
      if (stond && loopt(rij, terugval)) vragen.push({ code: rij.supplierCode, wat, datum: rij.datum || null, tafel: rij.tafel || null });
    };
    const veeg = (rij, naam, weg, wat, terugval) => { bel.zonder(rij.supplierCode, naam, weg); meld(rij, weg.length > 0, wat, terugval); };
    const met = (nu, naam) => { const kent = new Set(nu.map(r => r.ref)); return [...nu, ...(oud[naam] || []).filter(r => !kent.has(r.ref))]; };

    // de offertes voor de boekingen: die dragen een korter stuk van dezelfde tekst
    for (const o of offertes(key)) veeg(o, o.customerCodename, [o.omschrijving], 'offerte ' + o.id);
    const alle = { orders: met(orders(key), 'orders'), boekingen: met(boekingen(key), 'boekingen') };
    for (const o of alle.orders) veeg(o, o.customerCodename, KAAL.orders(o), 'bestelling ' + o.ref, o.at);
    for (const b of alle.boekingen) {
      veeg(b, b.customerCodename, KAAL.boekingen(b), 'boeking ' + b.ref);
      // meekijken op de kaart was zijn eigen toestemming (routes/member/voertuigen)
      for (const tak of ['huurLocaties', 'charterLocaties']) if (db.data[tak]) delete db.data[tak][b.ref];
    }
    for (const r of db.data.rides || []) if (r.customerKey === key) veeg(r, r.customerCodename, kaal(r, ['note']), 'rit ' + r.ref, r.at);
    ritmes(key);

    const standen = new Map(), stoelen = new Set([codenaam]), betaald = new Set();
    for (const r of db.data.reserveringen || []) {
      const samen = samenMet(r.customerCodename, codenaam);
      if (r.customerKey !== key && !samen) continue;
      if (r.customerKey === key) {
        standen.set(r.id, r.status); (samen ? betaald : stoelen).add(r.customerCodename);
        // op twee namen staat er geen notitie van dit lid maar die van de date
        const zorg = !!r.zorg, weg = kaal(r, samen ? [] : ['notitie']);
        bel.zonder(r.supplierCode, r.customerCodename, weg);
        // bij een aankomst schrijft de motor de zone in de notitie; de wensen zelf meldt horeca hieronder
        meld(r, r.arrivalId ? zorg : weg.length > 0, 'de tafel van ' + r.datum + ' om ' + r.tijd);
        r.customerKey = null;
      }
      r.customerCodename = samen ? zonderNaam(r.customerCodename, codenaam) : WEG;
    }
    for (const v of verblijven(key)) meld(v, v.stond, 'het verblijf ' + (v.ref || 'vanaf ' + v.aankomst));
    for (const x of horeca(codenaam, standen)) meld(x, x.stond, x.wat);
    for (const c of care(key)) meld(c, c.stond, 'de afspraak ' + c.ref);
    stoelen.delete(null); stoelen.delete(undefined);   // een stoel zonder naam is niet van hem
    /* Een stoel op twee namen blijft staan. Wat erop staat kwam uit het profiel van
       wie boekte (kern/tafeldek.js), dus dat gaat alleen weg als dit lid dat was. */
    const anders = naam => samenMet(naam, codenaam) ? { naam: zonderNaam(naam, codenaam), leeg: betaald.has(naam) } : null;
    for (const t of tafellijst(stoelen, anders))   // alleen als deze tafel op die dag nog niet genoemd is
      if (!vragen.some(v => v.code === t.supplierCode && v.datum === t.datum && String(v.tafel) === String(t.tafel))) meld(t, t.stond, 'tafel ' + t.tafel + ' op de tafellijst');

    // zijn vraag om aandacht (routes/member/terplaatse.js)
    for (const [code, rijen] of Object.entries(db.data.aandacht || {})) {
      const zijn = rijen.filter(a => a.key === key);
      if (!zijn.length) continue;
      bel.zonder(code, codenaam, zijn.map(a => a.reden));
      db.data.aandacht[code] = rijen.filter(a => a.key !== key);
    }
    bel.zonderChat(codenaam);
    return { vragen, ...alle };
  }

  /* Alles in een beweging. Eerst het grootboek LEZEN, zodat een storing daar niets
     half achterlaat. Dan het wissen en de berichten in een bundel (`bundel` komt
     van ../vergeten.js en is duurzaam): een herhaling vindt niets meer om over te
     berichten, dus een wissing zonder bericht zou stil blijven. Pas daarna de
     kopieen buiten het werkgeheugen. De veegronde wacht zolang, anders schrijft die
     een oude stand terug. */
  function wisAlles(key, codenaam, bundel) {
    const t = kern.transactiesLid;
    const alles = eis(t?.txLedgerAlles, 'transactiesLid.txLedgerAlles'), schrijf = eis(t?.txLedgerSchrijf, 'transactiesLid.txLedgerSchrijf');
    const archief = eis(t?.archiefHerschrijf, 'transactiesLid.archiefHerschrijf');
    return eis(t?.txZonderVeeg, 'transactiesLid.txZonderVeeg')(async () => {
      const oud = { orders: await alles('orders', key), boekingen: await alles('boekingen', key) };
      let na;
      await bundel(() => { na = wisZaken(key, codenaam, oud); bel.vraagOpnieuw(na.vragen); });
      for (const naam of Object.keys(KAAL)) {
        await schrijf(naam, na[naam]);
        archief(naam, key, rij => { const was = JSON.stringify(rij); KAAL[naam](rij); return JSON.stringify(rij) !== was; });
      }
    });
  }

  return { wisZaken, wisAlles };
};
