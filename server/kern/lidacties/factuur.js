/* Lidfacturen gebruiken de bestaande facturatie-eigenaar. Boekingsherstel
   volgt uitsluitend de betaalontvangst; andere lidtransacties houden hun ingang. */
'use strict';
const { log } = require('../../log');

/* De regels van een bon, in de vorm die de facturatiemotor verwacht. Dezelfde
   optelling als de maandboekhouding (kern/fiscaal/index.js) over dezelfde bon:
   prijs maal aantal, inclusief btw. Wijkt dit af, dan wijkt de aangifte af van
   de boekhouding en is er geen kant waarvan je weet dat hij klopt. */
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
  /* `koper` is er voor de balie: een kasklant zonder codenaam krijgt een naam
     op de bon ('Kasklant', de kamer), en die komt dan van de aanroeper. */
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
function maakBoekingFactuur(facturatie, ctx) {
  const kopie = x => JSON.parse(JSON.stringify(x));
  const conflict = () => ({ status: 409, code: 'FACTUURBEWIJS_CONFLICT',
    error: 'De betaalde boeking vraagt controle van haar factuuropdracht.' });
  const hash = x => ctx.crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  function opdracht(a) {
    if (!facturatie?.voorbereiden) return { status: 503, error: 'De factuureigenaar is niet beschikbaar.' };
    if (a.onderwerpen.length !== 1) return conflict();
    const b = a.onderwerpen[0];
    const f = facturatie.voorbereiden({ soort: 'dienst', verkoperCode: b.supplierCode,
      verkoperNaam: b.supplierName, koper: { key: a.session.key, codenaam: a.codenaam },
      ref: b.ref, methode: 'rtg', betaald: true,
      regels: [{ omschrijving: b.service?.name || 'Dienst', aantal: 1, stuk: b.price || 0 }] });
    if (f.error) return f;
    return { versie: 1, klant: a.session.key, codenaam: a.codenaam, zaak: b.supplierCode,
      ref: b.ref, idem: a.idem, factuur: f };
  }
  async function herstel(session, b, instellingen) {
    if (!facturatie?.metCollecties) return { status: 503, error: 'De factuurcommit is niet beschikbaar.' };
    const codenaam = ctx.liveCodename(session), idem = 'boeking:' + b.ref;
    return facturatie.metCollecties({ boekingen: 'lijst', payIdem: 'kaart', payIdemAfdruk: 'kaart' },
      instellingen, (w, motor) => {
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
            o.ref !== b.ref || o.idem !== idem || f?.ref !== b.ref || f.verkoper?.code !== b.supplierCode ||
            f.koper?.key !== session.key || f.koper?.codenaam !== codenaam || f.betaald !== true || f.methode !== 'rtg' ||
            Math.round(f.totaal * 100) !== regel.gewicht || regel.gewicht !== ontvangst.betaaldCenten + ontvangst.bijgelegdCenten ||
            huidig.payBetaaldCenten !== ontvangst.betaaldCenten || huidig.payBijgelegdCenten !== ontvangst.bijgelegdCenten ||
            huidig.betaalClaim?.poging !== regel.na?.betaalClaim?.poging) return conflict();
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
        bon.factuur = { id: r.uit.factuur.id, nummer: r.uit.factuur.nummer, opdracht: binding.opdracht };
        // Herstel is stil: geen geld, punten, chat of meldingen herhalen.
        return { ok: true, factuur: kopie(bon.factuur) };
      });
  }
  async function afronden(session, b, instellingen, naRequestCommit = false) {
    const open = { factuurOpen: true, factuur: null,
      waarschuwing: 'De boeking is betaald. De factuur is nog niet bevestigd; hervat met dezelfde boeking.' };
    const doe = async () => {
      try { const r = await herstel(session, b, instellingen); return r.error ? { ...open, factuurFout: r.code || 'FACTUUR_OPEN' } : r; }
      catch (e) { log.uitzondering(e, { bron: 'boeking-factuurherstel', ref: b.ref }); return open; }
    };
    if (naRequestCommit) {
      // De duurzame opdracht zit al in de Pay-ontvangst. Deze bestaande haak
      // is slechts een poging ná geldcommit, geen aparte duurzame wachtrij.
      const verzoek = require('../../db/verzoekcontext');
      verzoek.haakNaCommit(() => verzoek.zonder(doe));
      return open;
    }
    return doe();
  }
  return { opdracht, herstel, afronden };
}
module.exports = { maakFactuurVoorLid, regelsVanItems, maakBoekingFactuur };
