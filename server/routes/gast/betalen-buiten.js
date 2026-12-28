/* Online betalen voor bezorgen en afhalen. De bestelling blijft de bestaande
   horecarekening; deze laag voegt alleen de provider-onafhankelijke waarheid
   en de vrijgavegrendel toe. Geen definitieve providerstand = geen keukenbon. */
'use strict';
const { eigenVeld } = require('../../kern/util');
const { werkStaat } = require('../../db/blijvend');

module.exports = function betaalBuiten(ctx) {
  const { zaakVan, handleVan, horeca, orderlaag, naad } = ctx;
  const { app, auth, betaal, betaalWaarheid, geldgraaf, appUrl, save,
    sseToSupplier, gegevensStop } = ctx.kern;

  const geldschildVan = require('./geldschild-checkout')(geldgraaf);

  function verrijkCheckout(req, uit) {
    const m = betaal.mogelijkheden();
    const online = m.rails.filter(x => ['stripe', 'mollie', 'adyen', 'magnaat-test'].includes(x.id));
    uit.betaling.keuzes = [{ id: 'ontvangst', label: uit.kanaal === 'bezorging'
      ? 'Betalen bij ontvangst' : 'Betalen bij afhalen', provider: null, echt: true }]
      .concat(online.map(x => ({ id: 'online-' + x.id, label: x.label,
        provider: x.id, echt: x.echt, demo: !x.echt })));
    const echtOnline = online.find(x => x.echt);
    uit.betaling.standaard = echtOnline ? 'online-' + echtOnline.id : 'ontvangst';
    uit.geldschild = geldschildVan(req, uit.totaalCenten);
    return uit;
  }

  function rekeningVan(zaakcode, rekeningId, handle) {
    const r = eigenVeld(horeca.H(zaakcode).rekeningen, rekeningId);
    return r && naad.isVan(r, handle) ? r : null;
  }

  function maakVrij(rek) {
    const tijd = (rek.bezorg && rek.bezorg.tijd) || (rek.afhaal && rek.afhaal.tijd) || null;
    for (const regel of (rek.regels || [])) {
      if (regel.bezorgkosten || regel.stand === 'uitgegeven' || regel.bevestiging === 'wacht') continue;
      if (!regel.vrijAt) regel.vrijAt = horeca.nu();
      if (tijd && !regel.serveerOm) regel.serveerOm = tijd;
    }
  }

  betaalWaarheid.registreerAfhandeling('horeca-bestelling', async (waarheid) => {
    const c = waarheid.context || {};
    const rek = rekeningVan(c.zaakcode, c.rekeningId, waarheid.actor);
    if (!rek) throw new Error('De horecarekening van deze betaling is niet gevonden.');
    if (!(rek.betalingen || []).some(x => x.waarheidId === waarheid.id)) {
      const open = horeca.openstaand(rek);
      if (open !== waarheid.centen) throw new Error('Het openstaande rekeningbedrag wijkt af van de bevestigde betaling.');
      rek.betalingen.push({ id: 'bw:' + waarheid.id, waarheidId: waarheid.id,
        providerId: waarheid.providerId, wijze: waarheid.provider === 'mollie' ? 'Mollie' :
          waarheid.provider === 'stripe' ? 'Stripe' : waarheid.provider === 'adyen' ? 'Adyen' : 'Magnaat Test',
        centen: waarheid.centen, at: horeca.nu() });
    }
    if (horeca.openstaand(rek) <= 0) rek.status = 'betaald';
    rek.betaalStatus = 'bevestigd';
    delete rek.betaalSlot;
    maakVrij(rek);
    orderlaag.audit(rek, { actor: waarheid.actor, bron: 'betaalwaarheid',
      wat: 'online-betaling', van: 'wacht', naar: 'bevestigd', reden: waarheid.provider });
    save();
    try { sseToSupplier(c.zaakcode, 'sync', { scope: 'horeca' }); } catch (e) {}
  });

  const LOOPT = { status: 409, code: 'betaling-loopt',
    error: 'Deze bestelling wacht al op een betaalbevestiging. Betaal niet opnieuw; bekijk eerst de actuele stand.' };
  function bewaakRekening(rek) {
    if (!rek || !rek.betaalSlot) return null;
    const w = betaalWaarheid.van(rek.betaalSlot.betalingId);
    if (!w || ['GEWEIGERD', 'GEANNULEERD'].includes(w.status)) {
      delete rek.betaalSlot; save(); return null;
    }
    return LOOPT;
  }

  app.post('/api/gast/bezorg/betaling/start', auth, async (req, res) => {
    if (gegevensStop(req, res, 'bestelling')) return;
    const s = zaakVan(req, res); if (!s) return;
    const b = req.body || {};
    const handle = handleVan(req);
    const rek = rekeningVan(s.code, b.rekeningId, handle);
    if (!rek) return res.status(404).json({ error: 'Deze bestelling is niet van jou.', code: 'rekening-onbekend' });
    if (rek.status !== 'open') return res.status(409).json({ error: 'Deze bestelling is al afgerekend.', code: 'al-betaald' });
    if ((rek.regels || []).some(x => x.bevestiging === 'wacht'))
      return res.status(409).json({ error: 'Een medewerker controleert eerst je allergie of bestellimiet. Daarna kan online betalen veilig starten.', code: 'persoonlijke-controle' });
    const bestaandSlot = bewaakRekening(rek);
    if (bestaandSlot) return res.status(bestaandSlot.status).json(bestaandSlot);
    const open = horeca.openstaand(rek);
    if (open <= 0) return res.status(409).json({ error: 'Er staat niets meer open.', code: 'niets-open' });
    // terug- en webhookadres komen nooit uit een kop van de aanvrager (lib/linkbasis.js)
    if (!appUrl(req)) return res.status(503).json({ error: require('../../lib/linkbasis').ONTBREEKT, code: 'app-url-ontbreekt' });
    let w;
    try {
      w = betaalWaarheid.maak({ actor: handle, idem: String(b.idem || ''),
        soort: 'horeca-bestelling', bronRef: rek.id, supplierCode: s.code,
        centen: open, valuta: 'eur', context: { zaakcode: s.code, rekeningId: rek.id, kanaal: rek.kanaal } });
      rek.betaalSlot = { betalingId: w.id, centen: open, at: horeca.nu() };
      rek.betaalVoorkeur = 'online';
      save();
      const basis = appUrl(req);
      const uit = await betaalWaarheid.begin(w.id, { aanbieder: b.aanbieder,
        enkel: (rek.betalingen || []).map(x => x.waarheidId), // een tweede tabblad belt de bank niet nog eens
        methode: b.aanbieder === 'mollie' ? 'ideal' : b.aanbieder === 'stripe' ? 'hosted' : 'online',
        omschrijving: (s.name + ' · bestelling ' + rek.id).slice(0, 120),
        returnUrl: basis + '/apps/bestellen.html?betaling=' + encodeURIComponent(w.id),
        webhookUrl: basis + '/api/betaal/webhook/mollie' });
      if (['GEWEIGERD', 'GEANNULEERD'].includes(uit.betaling.status)) delete rek.betaalSlot;
      save();
      return res.json(Object.assign({ ok: true, rekeningId: rek.id }, uit));
    } catch (e) {
      if (e.code === 'BETAALBRON_BEZET') { delete rek.betaalSlot; save(); return res.status(LOOPT.status).json(LOOPT); }
      // misschien afgeschreven (MONEY-012): slot blijft, anders betaalt de gast opnieuw
      const nu = w && betaalWaarheid.van(w.id), onbekend = !!(nu && betaalWaarheid.publiek(nu).onbekend);
      if (nu && !onbekend && rek.betaalSlot && rek.betaalSlot.betalingId === w.id && !nu.providerId) delete rek.betaalSlot;
      save(); if (e.code !== 'BETAAL_AFHANDELING_MISLUKT') werkStaat(); // een halve afwikkeling gaat terug
      if (onbekend) return res.status(502).json({ code: 'uitkomst-onbekend', betalingId: w.id,
        error: 'De betaling gaf geen uitsluitsel. Betaal niet opnieuw; RTG zoekt het na.' });
      return res.status(502).json({ error: 'De betaling kon niet veilig starten. Je bestelling staat wel opgeslagen; er is niets dubbel afgeschreven.', code: 'provider-niet-bereikbaar' });
    }
  });

  app.post('/api/gast/bezorg/betaling/status', auth, async (req, res) => {
    const handle = handleVan(req);
    const w = betaalWaarheid.vanActor((req.body || {}).betalingId, handle);
    if (!w) return res.status(404).json({ error: 'Deze betaling is niet van jou.' });
    try {
      if (w.providerId && ['WACHT_OP_KLANT', 'IN_BEHANDELING'].includes(w.status)) {
        const p = await betaal.haalBetaling(w.provider, w.providerId);
        await betaalWaarheid.providerMelding({ eventId: 'controle:' + p.id + ':' + p.status,
          gebeurtenis: 'status.controle', aanbieder: p.aanbieder, providerId: p.id,
          status: p.status, referentie: p.referentie, bedrag: p.bedrag, valuta: p.valuta,
          providerSource: p });
      }
    } catch (e) { /* de duurzame laatste stand blijft zichtbaar; nooit gokken */ }
    const vers = betaalWaarheid.van(w.id);
    return res.json({ ok: true, betaling: betaalWaarheid.publiek(vers) });
  });

  return { verrijkCheckout, bewaakRekening, maakVrij };
};
