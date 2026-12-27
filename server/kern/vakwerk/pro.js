/* Vakwerk Pro, deel 1: de offerte-stroom. Precies wat vakbedrijven elders per
   maand voor betalen: een lid vraagt een vrije klus aan (geen vaste dienst),
   de zaak antwoordt met een prijs en toelichting, en bij akkoord staat de
   klus direct als bevestigde boeking in de agenda -- betalen loopt daarna
   gewoon achteraf via de bestaande wegen; er wordt nooit geclaimd dat er
   betaald is. Alles op codenaam. Krijgt de gedeelde ctx van vakwerk/index. */
const OFFERTEBOUW = require('../onderneming/offertebouw');

module.exports = (ctx) => {
  const { db, save, findSupplier, isVak, scho, crypto, notify, notifySupplier,
    sseToCustomer, sseToSupplier, boekingenVoegToe } = ctx;
  const eigen = require('../eigencollectie')({ db, domein: 'kern/vakwerk/pro', bezit: { vakOffertes: 'lijst' } });
  const nu = () => new Date().toISOString();
  const lijst = () => eigen.bak('vakOffertes');   // schrijfpad: unshift + zetBak
  // lezen zonder scheppen -- zie kijk() in kern/eigencollectie.js
  const lees = () => eigen.kijk('vakOffertes');

  const { publiekLid, publiekZaak } = require('./offertebeeld')(db);
  const offerteUitAanvraag = require('./offerte-aanvraag')({ isVak, crypto, nu });

  function offerteVraag(sessie, body) {
    const s = findSupplier((body || {}).supplierCode);
    if (!isVak(s)) return { status: 404, error: 'Deze zaak neemt geen offerte-aanvragen aan.' };
    const omschrijving = scho((body || {}).omschrijving, 300);
    if (omschrijving.length < 10) return { status: 400, error: 'Omschrijf de klus in een paar zinnen.' };
    const open = lijst().filter(o => o.customerKey === sessie.key && o.status === 'aangevraagd').length;
    if (open >= 10) return { status: 429, error: 'U heeft al tien open aanvragen; wacht eerst op antwoord.' };
    if (lees().length >= 5000) return { status: 503, error: 'Nieuwe offertes zijn tijdelijk niet beschikbaar. Eerdere offertes blijven bewaard.' };
    const w = String((body || {}).wens || '');
    const o = {
      id: 'OF-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      supplierCode: s.code, supplierName: s.name,
      customerKey: sessie.key, customerTier: sessie.tier, customerCodename: sessie.codename,
      omschrijving, wens: /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : null,
      status: 'aangevraagd', at: nu()
    };
    lijst().unshift(o);
    save();
    notifySupplier(s.code, { icon: 'agenda', title: 'Offerte-aanvraag', body: o.customerCodename + ': ' + omschrijving.slice(0, 90) });
    sseToSupplier(s.code, 'sync', { scope: 'orders' });
    return { status: 200, ok: true, offerte: publiekLid(o) };
  }

  const offertesVanLid = key => ({ status: 200, offertes: lees().filter(o => o.customerKey === key).slice(0, 25).map(publiekLid) });
  const offertesVanZaak = code => lees().filter(o => o.supplierCode === code).slice(0, 40).map(publiekZaak);

  /* Antwoorden kan op twee manieren, en dit blijft de ENIGE plek die een
     offerte bijwerkt. Met `regels` bouwt kern/onderneming/offertebouw.js de
     prijs op uit het eigen aanbod plus losse posten; met alleen `prijs` gaat
     het zoals het altijd ging. Dat tweede is geen tijdelijke tolerantie maar
     het eerlijke geval: een klus van een uur is soms gewoon een bedrag. */
  function offerteAntwoord(code, body) {
    const o = lees().find(x => x.id === String((body || {}).id || '') && x.supplierCode === code);
    if (!o) return { status: 404, error: 'Offerte niet gevonden.' };
    if (o.status !== 'aangevraagd') return { status: 409, error: 'Deze aanvraag is al ' + o.status + '.' };

    if (o.aanvraagId && body.versie !== (o.versie || 1)) return { status: 409, error: 'Bekijk de huidige offerteversie.' };
    if (o.aanvraagId) {
      const b = { supplierCode: code, wanneer: body.datum + 'T' + body.tijd, service: { duurMin: Number(body.duurMin) } };
      const vrij = ctx.offerteAgenda.controleerOfferte(b); if (vrij.error) return vrij;
      if (!Number.isFinite(Date.parse(body.geldigTot)) || Date.parse(body.geldigTot) <= Date.now())
        return { status: 400, error: 'Kies een toekomstige geldigheid voor deze offerte.' };
      o.afspraak = { datum: body.datum, tijd: body.tijd, duurMin: Number(body.duurMin) };
      o.geldigTot = new Date(body.geldigTot).toISOString();
    }
    let prijs = Math.round(Number((body || {}).prijs) * 100) / 100;
    let opbouw = null;
    if (Array.isArray((body || {}).regels) && body.regels.length) {
      /* caps reist mee zodat de bouwer het tarief uit de fiscale laag kan
         halen met dezelfde basiscategorie als de factuurmotor straks. */
      const zaakVoorOfferte = findSupplier(code);
      let zaakCaps = []; try { zaakCaps = db.capsVan(zaakVoorOfferte) || []; } catch (e) { zaakCaps = []; }
      opbouw = OFFERTEBOUW.offerteBouw(zaakVoorOfferte, body.regels, scho, zaakCaps);
      if (!opbouw.ok) return opbouw;
      prijs = opbouw.totaal;
    }
    if (!(prijs > 0) || !Number.isFinite(prijs)) return { status: 400, error: 'Geef een prijs op, of bouw hem op uit regels.' };
    o.status = 'aangeboden'; o.prijs = prijs; o.versie = (o.versie || 1) + 1;
    o.regels = opbouw ? opbouw.regels : null;
    o.subtotaal = opbouw ? opbouw.subtotaal : null;
    o.btwBedrag = opbouw ? opbouw.btwBedrag : null;
    o.toelichting = scho((body || {}).toelichting, 200) || null; o.antwoordAt = nu();
    save();
    notify(o.customerKey, { icon: 'agenda', title: o.supplierName, body: 'Uw offerte-aanvraag is beantwoord: ' + prijs.toLocaleString('nl-NL') + ' euro. Akkoord geven kan in de Mall.', scope: 'orders' });
    sseToCustomer(o.customerKey || o.customerTier, 'sync', { scope: 'orders' });
    return { status: 200, ok: true, offerte: publiekZaak(o) };
  }

  function offerteWeiger(code, body) {
    const o = lees().find(x => x.id === String((body || {}).id || '') && x.supplierCode === code);
    if (!o) return { status: 404, error: 'Offerte niet gevonden.' };
    if (o.status !== 'aangevraagd') return { status: 409, error: 'Deze aanvraag is al ' + o.status + '.' };
    o.status = 'afgewezen'; o.antwoordAt = nu();
    save();
    notify(o.customerKey, { icon: 'agenda', title: o.supplierName, body: 'De zaak kan uw klus helaas niet aannemen.', scope: 'orders' });
    sseToCustomer(o.customerKey || o.customerTier, 'sync', { scope: 'orders' });
    return { status: 200, ok: true };
  }

  async function offerteAkkoord(key, body, opties) {
    const uit = await ctx.boekingsWerk(opties, (w, vind, agenda) => {
      const o = w.vakOffertes.find(x => x.id === String(body?.id || '') && x.customerKey === key);
      if (!o) return { status: 404, error: 'Offerte niet gevonden.' };
      if (o.status === 'akkoord' && o.akkoordVersie === body.versie) {
        const b = w.boekingen.find(x => x.ref === o.boekingRef && x.customerKey === key);
        return b ? { ok: true, boeking: b, offerteId: o.id, herhaling: true } : { status: 409, error: 'De boekingsuitkomst moet worden gecontroleerd.' };
      }
      if (o.aanvraagId && (body.versie !== (o.versie || 1) || !o.afspraak || !Number.isFinite(Date.parse(o.geldigTot)) || Date.parse(o.geldigTot) <= Date.now()))
        return { status: 409, error: 'De offerte is gewijzigd, verlopen of onvolledig. Vraag een nieuw voorstel.' };
      if (o.status !== 'aangeboden') return { status: 409, error: 'Deze offerte staat niet open voor akkoord (status: ' + o.status + ').' };
      const s = vind(o.supplierCode);
      if (!isVak(s) || s.settings?.ordersOpen === false) return { status: 409, error: 'De zaak neemt geen boekingen aan.' };
      const boeking = {
        ref: 'RTG-B-' + crypto.randomBytes(6).toString('hex').toUpperCase(),
        supplierCode: s.code, supplierName: s.name,
        customerTier: o.customerTier, customerKey: o.customerKey, customerCodename: o.customerCodename,
        service: { id: 'offerte-' + o.id, name: 'Offerte: ' + o.omschrijving.slice(0, 60), soort: 'dienst', duurMin: o.afspraak?.duurMin || null },
        price: o.prijs, wanneer: o.afspraak ? o.afspraak.datum + 'T' + o.afspraak.tijd : o.wens || null, note: 'Akkoord op offerte ' + o.id,
        betaalMoment: 'achteraf', status: 'bevestigd', paid: false, at: nu()
      };
      const vrij = o.aanvraagId ? agenda.controleerOfferte(boeking) : agenda.controleerActivatie(boeking);
      if (vrij.error) return vrij;
      w.boekingen.unshift(boeking);
      // Zonder versie in het verzoek staat er null en nooit undefined: dat laatste
      // weigert de opslag, en dan faalde elk akkoord zonder versienummer.
      o.status = 'akkoord'; o.boekingRef = boeking.ref; o.akkoordVersie = Number.isInteger(body.versie) ? body.versie : null; o.versie = (o.versie || 1) + 1;
      return { status: 200, ok: true, boeking, offerteId: o.id };
    }, { vakOffertes: 'lijst' });
    if (uit.error) return uit;
    const b = uit.boeking;
    if (!uit.herhaling) notifySupplier(b.supplierCode, { icon: 'agenda', title: 'Offerte akkoord',
      body: b.customerCodename + ' ging akkoord met ' + uit.offerteId + '; de klus staat bevestigd (' + b.ref + ').' });
    sseToSupplier(b.supplierCode, 'sync', { scope: 'orders' });
    return { status: 200, ok: true, boeking: b };
  }

  function offerteIntrek(key, body) {
    const o = lees().find(x => x.id === String((body || {}).id || '') && x.customerKey === key);
    if (!o) return { status: 404, error: 'Offerte niet gevonden.' };
    if (o.status === 'akkoord') return { status: 409, error: 'Deze offerte is al akkoord; overleg met de zaak.' };
    o.status = 'ingetrokken';
    save();
    sseToSupplier(o.supplierCode, 'sync', { scope: 'orders' });
    return { status: 200, ok: true };
  }

  return { offerteBewerk: require('./offertepoort')(ctx), offerteUitAanvraag, offerteVraag, offertesVanLid, offertesVanZaak, offerteAntwoord, offerteWeiger, offerteAkkoord, offerteIntrek,
    offertesVergeet: require('./vergeten').offertes({ eigen, boekingenVanZaak: ctx.boekingenVanZaak }) };
};
