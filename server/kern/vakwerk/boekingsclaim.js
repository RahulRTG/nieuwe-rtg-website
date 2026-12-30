/* De capaciteitsclaim woont op de boeking. Alle activerende Vakwerk-schrijvers
   lezen dezelfde verse boekingen en zaken onder de bestaande collectiepoort.
   Een onzekere geldafloop verloopt niet op een klok. */
'use strict';
const { prijsVoorLid } = require('../ledenvoordeel');
const kopie = x => JSON.parse(JSON.stringify(x));
const fout = (error, status = 409) => ({ status, error });
const gesloten = b => b.betaalClaim && ['betaling', 'terugbetaling'].includes(b.betaalClaim.fase);
/* Zonder de naam van de dienst: bij een offerte zijn dat de woorden van het lid, en een wissing
   (../vergeten/zaakrij.js) haalt die eruit. Een lopende terugbetaling moet daarna nog af kunnen. */
const bron = b => JSON.stringify([b.ref, b.customerKey || b.customerTier, b.customerTier,
  b.customerCodename, b.supplierCode, b.price, b.wanneer, b.service && { ...b.service, name: undefined }, b.kind || null,
  b.status, !!b.paid, !!b.refunded, b.paidAt || null, b.payBetaaldCenten ?? null,
  b.payBijgelegdCenten ?? null, b.datum || null, b.tijd || null]);

module.exports = ctx => {
  function werk(opties, doe, extra = {}) {
    if (typeof ctx.bewerkCollectie !== 'function') return fout('Boekingsopslag is niet beschikbaar.', 503);
    return ctx.bewerkCollectie({ boekingen: 'lijst', suppliers: 'lijst', ...extra }, waarden => {
      if (typeof opties?.actueel !== 'function' || opties.actueel() !== true)
        return fout('Uw bevoegdheid voor deze handeling is veranderd.', 403);
      const vind = code => waarden.suppliers.find(s => s.code === code);
      const agenda = require('./agenda')({ ...ctx, findSupplier: vind,
        boekingenVanZaak: code => waarden.boekingen.filter(b => b.supplierCode === code),
        boekingsWerk: null });
      return doe(waarden, vind, agenda);
    }, { duurzaam: true });
  }
  function eigen(waarden, session, ref) {
    return waarden.boekingen.find(b => b.ref === ref && (b.customerKey || b.customerTier) === session.key);
  }
  function betaalClaim(session, ref, idem, opties) {
    return werk(opties, (w, vind, agenda) => {
      const b = eigen(w, session, ref);
      if (!b) return fout('Boeking niet gevonden.', 404);
      if (b.customerCodename !== opties.codenaam) return fout('De betaalidentiteit van deze boeking vereist controle.');
      if (b.paid) {
        const ontvangst = opties.ontvangst(w, b);
        if (!b.betaalClaim || b.betaalClaim.klant !== session.key || b.betaalClaim.tier !== session.tier ||
            b.betaalClaim.idem !== idem || !ontvangst || ontvangst.error || !ontvangst.afhandeling ||
            ontvangst.lidBevestigd !== true) return fout('Al betaald.');
        return { ok: true, reedsBetaald: true, boeking: kopie(b), ontvangst };
      } // oude betaalde boekingen nooit alsnog innen
      if (b.refunded || ['geweigerd', 'terugbetaald', 'geannuleerd'].includes(b.status))
        return fout('Deze boeking is geannuleerd en kan niet opnieuw betaald worden.');
      const c = b.betaalClaim;
      if (c) {
        if (c.fase !== 'betaling' || c.klant !== session.key || c.tier !== session.tier ||
            c.idem !== idem || c.bron !== bron(b)) return fout('De bestaande betaalclaim vereist controle.');
        return { ok: true, nieuw: false, boeking: kopie(b), ontvangst: opties.ontvangst(w, b) };
      }
      if (b.status === 'wacht-op-betaling' && Date.now() - new Date(b.at) > 30 * 60000)
        return fout('Deze aanvraag is verlopen. Boek opnieuw.', 410);
      const vrij = agenda.controleerBetaling(b);
      if (vrij.error) return vrij;
      b.betaalClaim = { versie: 1, fase: 'betaling', poging: ctx.crypto.randomBytes(12).toString('hex'),
        ref: b.ref, klant: session.key, tier: session.tier, zaak: b.supplierCode,
        codenaam: b.customerCodename, idem, wanneer: b.wanneer || null,
        duurMin: b.service?.duurMin || 60, bron: bron(b) };
      return { ok: true, nieuw: true, boeking: kopie(b), ontvangst: opties.ontvangst(w, b) };
    }, { payIdem: 'kaart', payIdemAfdruk: 'kaart' });
  }
  function claimVrij(session, ref, poging, opties) {
    // Alleen de betaal-eigenaar roept dit aan na een bewezen effectloze weigering.
    return werk(opties, w => {
      const b = eigen(w, session, ref);
      if (!b || b.paid || b.betaalClaim?.poging !== poging || b.betaalClaim.fase !== 'betaling')
        return fout('De claim kan niet worden vrijgegeven.');
      delete b.betaalClaim;
      return { ok: true };
    });
  }
  function plaatsAanvraag(boeking, ruweTijd, opties) {
    return werk(opties, (w, vind, agenda) => {
      const s = vind(boeking.supplierCode), d = s?.services?.find(x => x.id === boeking.service.id);
      if (!s || !d) return fout('Deze zaak of dienst bestaat niet meer.', 404);
      if (s.settings?.ordersOpen === false) return fout('Deze zaak neemt geen boekingen aan.');
      if (opties.aanbod && opties.aanbod(s, d) !== true) return fout('Het aanbod is veranderd. Vraag opnieuw aan.');
      if (prijsVoorLid(s, d.price) !== boeking.price || (d.duurMin || null) !== boeking.service.duurMin)
        return fout('Het aanbod is veranderd. Vraag opnieuw aan.');
      if (ctx.isVak(s)) {
        const vrij = agenda.controleerAanvraag(s.code, d.id, ruweTijd.date, ruweTijd.time);
        if (vrij.error) return vrij;
      }
      if (w.boekingen.some(b => b.ref === boeking.ref)) return fout('Deze boekingsreferentie bestaat al.');
      const b = kopie(boeking);
      w.boekingen.unshift(b);
      return { ok: true, boeking: kopie(b) };
    });
  }
  function boekingStatus(code, ref, status, opties) {
    return werk(opties, w => {
      const b = w.boekingen.find(x => x.ref === ref && x.supplierCode === code);
      if (!b) return fout('Boeking niet gevonden.', 404);
      if (gesloten(b)) return fout('Deze boeking wacht op betaalafhandeling.');
      const keten = ['aangevraagd', 'bevestigd', 'afgerond'];
      if (!keten.includes(b.status) || b.status === 'afgerond') return fout('Deze boeking kan niet verder in de keten.');
      if (status !== 'geweigerd' && !keten.includes(status)) return fout('Onbekende status.', 400);
      if (status !== 'geweigerd' && keten.indexOf(status) <= keten.indexOf(b.status)) return fout('Deze boeking heeft deze status al bereikt.');
      // Een betaalde plek vervalt alleen via de bestaande terugbetaaleigenaar.
      if (status === 'geweigerd' && b.payBetaaldCenten != null)
        return fout('Deze betaalde boeking moet eerst via annuleren worden terugbetaald.');
      b.status = status;
      if (status === 'afgerond') b.finishedAt = new Date().toISOString();
      return { ok: true, boeking: kopie(b) };
    });
  }
  function dienstZet(code, data, opties) {
    return werk(opties, (w, vind) => {
      const s = vind(code);
      if (!s) return fout('Zaak niet gevonden.', 404);
      const huidig = s.services || [];
      if (data.action === 'remove') {
        if (w.boekingen.some(b => b.supplierCode === code && gesloten(b) && b.service?.id === data.id))
          return fout('Deze dienst hoort bij een nog af te handelen betaling.');
        s.services = huidig.filter(x => x.id !== data.id);
      } else if (data.action === 'add') {
        const name = ctx.scho(data.name, 80), price = Math.round(Number(data.price) * 100) / 100;
        if (!name || !(price > 0) || !Number.isFinite(price)) return fout('Geef de dienst een naam en een prijs.', 400);
        s.services = [...huidig, { id: 'sv' + ctx.crypto.randomBytes(6).toString('hex'), name,
          desc: ctx.scho(data.desc, 140), price,
          duurMin: Number(data.duurMin) > 0 ? Math.round(Number(data.duurMin)) : null,
          soort: data.soort === 'product' ? 'product' : 'dienst' }];
      } else return fout('Onbekende actie.', 400);
      return { ok: true, services: kopie(s.services) };
    });
  }
  function annuleerClaim(session, ref, opties, afronden) {
    return werk(opties, w => {
      const b = eigen(w, session, ref);
      if (!b || (opties.zaak && opties.zaak !== b.supplierCode)) return fout('Boeking niet gevonden.', 404);
      if (['afgerond', 'geweigerd', 'geannuleerd', 'terugbetaald'].includes(b.status)) return fout('Deze boeking is al ' + b.status + '.');
      if (b.betaalClaim?.fase === 'betaling') return fout('De betaaluitkomst moet eerst worden vastgesteld.');
      if (b.kind === 'ticket' && new Date(b.datum + 'T' + (b.tijd || '23:59') + ':00') - Date.now() < 24 * 3600000)
        return fout('Tickets annuleert u tot 24 uur voor het tijdslot.');
      if (b.betaalClaim?.fase === 'terugbetaling' && b.betaalClaim.bron !== bron(b))
        return fout('De bron van deze terugbetaling is veranderd.');
      const nieuw = b.betaalClaim?.fase !== 'terugbetaling';
      const ontvangst = opties.ontvangst ? opties.ontvangst(w, b) : null;
      if (afronden) {
        if (b.betaalClaim?.fase !== 'terugbetaling' || b.betaalClaim.poging !== afronden.poging ||
            b.betaalClaim.bron !== bron(b)) return fout('De annulering vereist controle.');
        if (afronden.ontvangstNodig && (!ontvangst || ontvangst.error || ontvangst.ok !== true ||
            ontvangst.bijlageOpen || ontvangst.terugCenten !== b.payBetaaldCenten + (b.payBijgelegdCenten || 0)))
          return fout('De volledige terugbetaling is nog niet bevestigd.', 503);
        Object.assign(b, afronden.na);
        b.betaalClaim.fase = 'geannuleerd';
      } else if (b.betaalClaim?.fase !== 'terugbetaling') {
        b.betaalClaim = { versie: 1, fase: 'terugbetaling', poging: ctx.crypto.randomBytes(12).toString('hex'),
          wanneer: b.wanneer || null, duurMin: b.service?.duurMin || 60, bron: bron(b) };
      }
      return { ok: true, nieuw, boeking: kopie(b), ontvangst };
    }, { payIdem: 'kaart', payIdemAfdruk: 'kaart' });
  }
  return { werk, gesloten, betaalClaim, claimVrij, plaatsAanvraag, boekingStatus, dienstZet, annuleerClaim };
};
