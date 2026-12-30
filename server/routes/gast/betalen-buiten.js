/* Online betalen voor bezorgen en afhalen. De bestelling blijft de bestaande
   horecarekening; deze laag voegt alleen de provider-onafhankelijke waarheid
   en de vrijgavegrendel toe. Geen definitieve providerstand = geen keukenbon. */
'use strict';
const { eigenVeld } = require('../../kern/util');
const { werkStaat } = require('../../db/blijvend');

module.exports = function betaalBuiten(ctx) {
  const { zaakVan, handleVan, horeca, orderlaag, naad } = ctx;
  const kern = ctx.kern;
  const { app, auth, betaal, appUrl, save,
    sseToSupplier, gegevensStop } = kern;

  const betaalWaarheid = kern.rtgEten.betaling;
  const geldschildVan = require('./geldschild-checkout')(() => kern.rtgEten.geldbeeld);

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
      const gestopt = !!rek.stopt || !['open', 'betaald'].includes(rek.status);
      if (!gestopt && open !== waarheid.centen) throw new Error('Het openstaande rekeningbedrag wijkt af van de bevestigde betaling.');
      rek.betalingen.push({ id: 'bw:' + waarheid.id, waarheidId: waarheid.id,
        providerId: waarheid.providerId, wijze: waarheid.provider === 'mollie' ? 'Mollie' :
          waarheid.provider === 'stripe' ? 'Stripe' : waarheid.provider === 'adyen' ? 'Adyen' : 'Magnaat Test',
        centen: waarheid.centen, at: horeca.nu() });
      // de bestelling stopte terwijl de bank nog bezig was: dit geld gaat terug (kern/eten/stoppen.js)
      if (gestopt) kern.rtgEten.lus.laatGeld(rek, rek.betalingen[rek.betalingen.length - 1]);
    }
    if (rek.stopt || !['open', 'betaald'].includes(rek.status)) { delete rek.betaalSlot; save(); return; }
    if (horeca.openstaand(rek) <= 0) {
      rek.status = 'betaald'; rek.geslotenAt = rek.geslotenAt || horeca.nu();
      kern.rtgEten.lus.voorraad.boekRekeningAf(rek, kern.findSupplier(c.zaakcode), 'RTG Eten ' + rek.id);
    }
    rek.betaalStatus = 'bevestigd';
    delete rek.betaalSlot;
    maakVrij(rek);
    orderlaag.audit(rek, { actor: waarheid.actor, bron: 'betaalwaarheid',
      wat: 'online-betaling', van: 'wacht', naar: 'bevestigd', reden: waarheid.provider });
    kern.rtgEten.lus.nieuweBestelling(c.zaakcode, rek);
    save();
    try { sseToSupplier(c.zaakcode, 'sync', { scope: 'horeca' }); } catch (e) {}
  });

  const LOOPT = { status: 409, code: 'betaling-loopt',
    error: 'Deze bestelling wacht al op een betaalbevestiging. Betaal niet opnieuw; bekijk eerst de actuele stand.' };
  const AF = ['GEWEIGERD', 'GEANNULEERD'];
  const verwerkt = rek => (rek.betalingen || []).map(x => x.waarheidId);
  // de betaling die voor deze rekening loopt, ook als de rekening haar zelf niet meer kent
  function lopende(rek) {
    if (!rek) return null;
    const w = rek.betaalSlot && betaalWaarheid.van(rek.betaalSlot.betalingId);
    if (w && !AF.includes(w.status)) return w;
    if (rek.betaalSlot) { delete rek.betaalSlot; save(); }
    return betaalWaarheid.lopendVoor('horeca-bestelling', rek.id, verwerkt(rek));
  }
  const bewaakRekening = rek => (lopende(rek) ? LOOPT : null);

  /* DE GAST PAKT ZIJN EIGEN BETALING WEER OP: de bank gaf een keer geen antwoord, de server viel om, of hij
     kwam van de betaalpagina terug zonder te betalen. Het is dezelfde betaling met dezelfde sleutel bij de
     bank, dus er gaat nooit twee keer geld af. Niet als het bedrag intussen anders is, en niet als er al
     een mens naar kijkt. */
  const magVerder = (w, handle, open) => w.actor === handle && w.centen === open && !w.escalatie &&
    ['AANGEMAAKT', 'WACHT_OP_KLANT', 'IN_BEHANDELING'].includes(w.status);

  app.post('/api/gast/bezorg/betaling/start', auth, async (req, res) => {
    if (gegevensStop(req, res, 'bestelling')) return;
    const s = zaakVan(req, res); if (!s) return;
    const b = req.body || {};
    const handle = handleVan(req);
    const rek = rekeningVan(s.code, b.rekeningId, handle);
    if (!rek) return res.status(404).json({ error: 'Deze bestelling is niet van jou.', code: 'rekening-onbekend' });
    if (rek.zakelijk) return res.status(409).json({ error: 'Deze bestelling gaat op rekening van ' + rek.zakelijk.orgNaam + '. Je hoeft niets te betalen.', code: 'zakelijk' });
    if (rek.status !== 'open') return res.status(409).json({ error: 'Deze bestelling is al afgerekend.', code: 'al-betaald' });
    if ((rek.regels || []).some(x => x.bevestiging === 'wacht'))
      return res.status(409).json({ error: 'Een medewerker controleert eerst je allergie of bestellimiet. Daarna kan online betalen veilig starten.', code: 'persoonlijke-controle' });
    const open = horeca.openstaand(rek);
    let w = lopende(rek);
    if (w && !magVerder(w, handle, open)) return res.status(LOOPT.status).json(LOOPT);
    if (open <= 0) return res.status(409).json({ error: 'Er staat niets meer open.', code: 'niets-open' });
    // terug- en webhookadres komen nooit uit een kop van de aanvrager (lib/linkbasis.js)
    if (!appUrl(req)) return res.status(503).json({ error: require('../../lib/linkbasis').ONTBREEKT, code: 'app-url-ontbreekt' });
    const basis = appUrl(req);
    const start = () => {
      // het tijdstip is dat van de betaling: twee tabbladen schrijven dan hetzelfde op, en botsen niet
      rek.betaalSlot = { betalingId: w.id, centen: open, at: w.aangemaaktAt };
      rek.betaalVoorkeur = 'online';
      save();
      return betaalWaarheid.begin(w.id, { aanbieder: b.aanbieder,
        enkel: verwerkt(rek), // een tweede tabblad belt de bank niet nog eens
        methode: b.aanbieder === 'mollie' ? 'ideal' : b.aanbieder === 'stripe' ? 'hosted' : 'online',
        omschrijving: (s.name + ' · bestelling ' + rek.id).slice(0, 120),
        returnUrl: basis + '/apps/bestellen.html?betaling=' + encodeURIComponent(w.id),
        webhookUrl: basis + '/api/betaal/webhook/mollie' });
    };
    try {
      let uit = w && await start();
      if (!uit || AF.includes(uit.betaling.status)) { // er liep niets, of het liep net dood: een nieuwe betaling
        w = betaalWaarheid.maak({ actor: handle, idem: String(b.idem || ''), opnieuw: true,
          soort: 'horeca-bestelling', bronRef: rek.id, supplierCode: s.code,
          centen: open, valuta: 'eur', context: { zaakcode: s.code, rekeningId: rek.id, kanaal: rek.kanaal } });
        uit = await start();
      }
      if (AF.includes(uit.betaling.status)) delete rek.betaalSlot;
      save();
      return res.json(Object.assign({ ok: true, rekeningId: rek.id }, uit));
    } catch (e) {
      if (e.code === 'BETAALBRON_BEZET') { delete rek.betaalSlot; save(); return res.status(LOOPT.status).json(LOOPT); }
      // misschien afgeschreven (MONEY-012): slot blijft, anders betaalt de gast opnieuw
      const nu = w && betaalWaarheid.van(w.id), onbekend = !!(nu && betaalWaarheid.publiek(nu).onbekend);
      if (nu && !onbekend && rek.betaalSlot && rek.betaalSlot.betalingId === w.id && !nu.providerId) delete rek.betaalSlot;
      save(); if (e.code !== 'BETAAL_AFHANDELING_MISLUKT') werkStaat(); // een halve afwikkeling gaat terug
      if (onbekend) return res.status(502).json({ code: 'uitkomst-onbekend', betalingId: w.id,
        error: 'De bank gaf geen antwoord. Tik over een minuut nog eens op dezelfde knop: het blijft dezelfde betaling, dus er gaat niets dubbel af. RTG vraagt het intussen ook zelf na.' });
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
