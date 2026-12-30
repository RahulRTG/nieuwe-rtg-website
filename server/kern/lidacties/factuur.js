/* Lidfacturen gebruiken de bestaande facturatie-eigenaar. Boekingsherstel
   volgt uitsluitend de betaalontvangst; andere lidtransacties houden hun ingang. */
'use strict';
const { log } = require('../../log');
const kosteloos = require('./kosteloze-boeking');

/* Betaling en factuur zijn twee eigen commits. In SQLite volgen ze zonder echte
   I/O op elkaar en houden zij samen elk ander verzoek op; hier, met de betaling
   vast, gaan die eerst. Niet VOOR de bevestiging: dan kan een annulering ertussen. */
const adem = () => new Promise(r => setImmediate(r));

/* Bonregels volgen de maandboekhouding: prijs maal aantal, inclusief btw. */
function regelsVanItems(items, naamloos) {
  return (Array.isArray(items) ? items : []).map(i => ({
    omschrijving: i.name || i.naam || naamloos || 'Artikel',
    aantal: i.qty || 1, stuk: i.price || i.prijs || 0
  }));
}

function maakFactuurVoorLid(facturatie) {
  function melden(ref, bericht) {
    try { log.uitzondering(new Error('factuur voor lid mislukt: ' + bericht), { bron: 'factuurVoorLid', ref }); }
    catch (e) { /* de melder zelf mag een betaling nooit omver trekken */ }
  }
  // De balie geeft de kasklantnaam mee.
  return async function factuurVoorLid(invoer) {
    const open = { factuurOpen: true, factuur: null,
      waarschuwing: 'De transactie blijft verwerkt. De factuur is nog niet bevestigd.' };
    let bron;
    try { bron = JSON.parse(JSON.stringify(invoer)); }
    catch (e) { melden(invoer?.ref, 'ongeldige factuurinvoer'); return open; }
    if (!bron || typeof bron !== 'object') return open;
    const { supplierCode, supplierNaam, codenaam, koper, regels, methode, ref, soort } = bron;
    const doe = async () => {
      try {
        if (!facturatie?.boekMetCodenaam || !supplierCode) { melden(ref, 'factuureigenaar ontbreekt'); return open; }
        await adem();
        const r = await facturatie.boekMetCodenaam({
          soort: soort || 'verkoop', verkoperCode: supplierCode, verkoperNaam: supplierNaam,
          koper: koper || { codenaam }, regels, methode: methode || 'rtg', ref
        }, codenaam);
        if (!r?.ok || !r.factuur?.id || !r.factuur?.nummer) { melden(ref, r?.error || 'bevestiging ontbreekt'); return open; }
        return { factuurOpen: false, factuur: { id: r.factuur.id, nummer: r.factuur.nummer } };
      } catch (e) { melden(ref, e?.message || String(e)); return open; }
    };
    const verzoek = require('../../db/verzoekcontext'), context = verzoek.huidige();
    if (context?.open) {
      // Deze overige transacties hebben nog geen duurzame factuuropdracht.
      // Alleen na hun echte requestcommit volgt een poging, buiten de oude COW.
      verzoek.haakNaCommit(() => verzoek.zonder(doe));
      return open;
    }
    if (context && !context.eigenOpslag && !context.verzoekGecommit) return open;
    // De caller wacht deze poging af ná zijn eigen betaal-/boncommit.
    return verzoek.zonder(doe);
  };
}

// Dit is een bestaande Pay-afhandeling, geen tweede ontvangstregister.
const GEEN_FACTUUR = { factuurVereist: false, factuurOpen: false, factuur: null };
function maakBoekingFactuur(facturatie, ctx) {
  const kopie = x => JSON.parse(JSON.stringify(x));
  const conflict = () => ({ status: 409, code: 'FACTUURBEWIJS_CONFLICT',
    error: 'De betaalde boeking vraagt controle van haar factuuropdracht.' });
  const hash = x => ctx.crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  function opdracht(a) {
    if (a.onderwerpen.length !== 1) return conflict();
    const b = a.onderwerpen[0];
    if (typeof b.price !== 'number' || !Number.isFinite(b.price) || b.price < 0)
      return { status: 400, error: 'Het gebonden boekingsbedrag is ongeldig.' };
    const binding = { versie: 1, klant: a.session.key, codenaam: a.codenaam, zaak: b.supplierCode, ref: b.ref, idem: a.idem };
    if (b.price === 0) return b.betaalClaim
      ? { ...binding, kosteloos: { bedrag: 0, status: b.status, claim: kopie(b.betaalClaim) } } : conflict();
    if (!facturatie?.voorbereiden) return { status: 503, error: 'De factuureigenaar is niet beschikbaar.' };
    const f = facturatie.voorbereiden({ soort: 'dienst', verkoperCode: b.supplierCode,
      verkoperNaam: b.supplierName, koper: { key: a.session.key, codenaam: a.codenaam },
      ref: b.ref, methode: 'rtg', betaald: true,
      regels: [{ omschrijving: b.service?.name || 'Dienst', aantal: 1, stuk: b.price }] });
    if (f.error) return { ...f, status: Number.isInteger(f.status) && f.status >= 400 && f.status <= 599 ? f.status : 400 };
    return { ...binding, factuur: f };
  }
  async function herstel(session, b, instellingen) {
    const codenaam = ctx.liveCodename(session), idem = 'boeking:' + b.ref;
    const vorm = { boekingen: 'vastelijst', payIdem: 'vastekaart', payIdemAfdruk: 'vastekaart' };
    const werk = (w, motor) => {
      const rijen = w.boekingen.filter(x => x.ref === b.ref);
      const huidig = rijen[0];
      if (rijen.length !== 1 || !huidig.paid || (huidig.customerKey || huidig.customerTier) !== session.key ||
          huidig.supplierCode !== b.supplierCode || huidig.customerCodename !== codenaam) return conflict();
      const ontvangst = ctx.pay.ontvangstZaak({ codenaam, supplierCode: b.supplierCode, idem, ref: b.ref }, w);
      if (!ontvangst || ontvangst.error || ontvangst.lidBevestigd !== true) return conflict();
      let plan; try { plan = JSON.parse(ontvangst.afhandeling); } catch { return conflict(); }
      const o = plan.factuurOpdracht, f = o?.factuur, regel = plan.regels?.[0];
      if (plan.versie !== 1 || plan.soort !== 'boeking' || plan.collectie !== 'boekingen' ||
          plan.klant !== session.key || plan.codenaam !== codenaam || plan.supplierCode !== b.supplierCode ||
          plan.idem !== idem || !Array.isArray(plan.regels) || plan.regels.length !== 1 || regel.ref !== b.ref ||
          o?.versie !== 1 || o.klant !== session.key || o.codenaam !== codenaam || o.zaak !== b.supplierCode ||
          o.ref !== b.ref || o.idem !== idem || regel.gewicht !== ontvangst.betaaldCenten + ontvangst.bijgelegdCenten ||
          huidig.payBetaaldCenten !== ontvangst.betaaldCenten || huidig.payBijgelegdCenten !== ontvangst.bijgelegdCenten ||
          huidig.betaalClaim?.poging !== regel.na?.betaalClaim?.poging) return conflict();
      if (o.kosteloos || huidig.price === 0) {
        if (!kosteloos.geldig(plan, session, codenaam, huidig, ontvangst, true)) return conflict();
        return { ok: true, ...GEEN_FACTUUR };
      }
      if (!motor || f?.ref !== b.ref || f.verkoper?.code !== b.supplierCode ||
          f.koper?.key !== session.key || f.koper?.codenaam !== codenaam || f.betaald !== true || f.methode !== 'rtg' ||
          Math.round(f.totaal * 100) !== regel.gewicht) return conflict();
      const binding = { soort: 'boeking', ref: b.ref, klant: session.key, zaak: b.supplierCode, idem, opdracht: hash(o) };
      const bon = w.payIdem['zaakbetaling:' + codenaam + ':' + idem];
      const bestaand = w.facturen.filter(x => x.ontvangstBinding?.soort === 'boeking' &&
        x.ontvangstBinding.klant === session.key && x.ontvangstBinding.idem === idem);
      if (bon.factuur || bestaand.length) {
        if (!bon.factuur || bestaand.length !== 1 || bon.factuur.id !== bestaand[0].id ||
            bon.factuur.nummer !== bestaand[0].nummer || bon.factuur.opdracht !== binding.opdracht ||
            JSON.stringify(bestaand[0].ontvangstBinding) !== JSON.stringify(binding) ||
            ['soort', 'verkoper', 'koper', 'regels', 'subtotaal', 'btwBedrag', 'totaal', 'methode', 'ref', 'betaaltermijn']
              .some(k => JSON.stringify(bestaand[0][k]) !== JSON.stringify(f[k]))) return conflict();
        return { ok: true, herhaald: true, factuur: kopie(bon.factuur) };
      }
      // Oude facturen met deze ref hebben geen ontvangstbinding. Geen
      // algemene ref-dedupe en geen tweede document naast onzekere historie.
      if (w.facturen.some(x => x.ref === b.ref && x.verkoper?.code === b.supplierCode)) return conflict();
      const r = motor.boekVoorbereid(f, binding); if (r.uit.error) return r.uit;
      w.payIdem['zaakbetaling:' + codenaam + ':' + idem] = { ...bon, factuur: { id: r.uit.factuur.id, nummer: r.uit.factuur.nummer, opdracht: binding.opdracht } };
      // Herstel is stil: geen geld, punten, chat of meldingen herhalen.
      return { ok: true, factuur: kopie(w.payIdem['zaakbetaling:' + codenaam + ':' + idem].factuur) };
    };
    if (b.price === 0) {
      // Een kosteloze ontvangst vraagt geen factuurcollectie of teller. Dezelfde
      // fysieke poort herleest wel boeking, ontvangst en actueel gezag.
      if (typeof ctx.bewerkCollectie !== 'function') return { status: 503, error: 'De boekingscontrole is niet beschikbaar.' };
      return kosteloos.metPoort(ctx.bewerkCollectie, vorm, w => typeof instellingen?.actueel === 'function' && instellingen.actueel() === true
        ? werk(w) : { status: 403, error: 'Uw bevoegdheid voor deze boeking is veranderd.' });
    }
    if (!facturatie?.metCollecties) return { status: 503, error: 'De factuurcommit is niet beschikbaar.' };
    return facturatie.metCollecties(vorm, instellingen, werk, { alleenBoeken: true });
  }
  async function afronden(session, b, instellingen, naRequestCommit = false) {
    const open = { factuurOpen: true, factuur: null,
      waarschuwing: 'De boeking is betaald. De factuur is nog niet bevestigd; hervat met dezelfde boeking.' };
    const doe = async () => {
      try { await adem(); const r = await herstel(session, b, instellingen); return r.error ? { ...open, factuurFout: r.code || 'FACTUUR_OPEN' } : r; }
      catch (e) { log.uitzondering(e, { bron: 'boeking-factuurherstel', ref: b.ref }); return open; }
    };
    if (naRequestCommit) {
      if (b.price === 0) return GEEN_FACTUUR;   // zojuist gekeurd in pasPlanToe
      // De opdracht zit al in de Pay-ontvangst; dit is een poging, geen duurzame wachtrij.
      const verzoek = require('../../db/verzoekcontext');
      verzoek.haakNaCommit(() => verzoek.zonder(doe));
      return open;
    }
    return doe();
  }
  return { opdracht, herstel, afronden };
}
module.exports = { maakFactuurVoorLid, regelsVanItems, maakBoekingFactuur };
