/* RTG Eten aan de partnerkant: DE WEG TERUG. Weigeren, en straks alles waarbij
   een bestelling niet gewoon doorloopt. De heenweg staat in ./eten.js.

   Een onbetaalde bestelling weigert iedereen op de vloer. Is er betaald, dan gaat
   er geld van de zaak terug, en dat doet de manager (eigenaarsbesluit van 4
   oktober 2026, zie kern/horeca/teruggave.js). */
'use strict';
const { eigenVeld } = require('../../kern/util');

module.exports = (kern, { horeca, beeld }) => {
  const { app, supplierAuth, managerOnly, schoon, sseToSupplier, logActivity } = kern;
  const etenLus = kern.rtgEten.lus;

  function eigenOrder(req, res) {
    const r = eigenVeld(horeca.Hlees(req.supplier.code).rekeningen, (req.body || {}).rekeningId);
    if (!r || r.nietVerstuurd || !beeld.OPEN_KANALEN.includes(r.kanaal)) { res.status(404).json({ error: 'Deze RTG Eten-order is niet gevonden.' }); return null; }
    return r;
  }
  const { openTerug } = require('../../kern/eten/orderbeeld-basis');
  const antwoord = (req, rek, meer) => Object.assign({ ok: true, order: beeld.zonderIntern(beeld.projecteerRekening({
    zaakcode: req.supplier.code, zaak: req.supplier, rekening: rek, horecaDoos: horeca.Hlees(req.supplier.code) })) }, meer);
  const sein = req => { if (sseToSupplier) { sseToSupplier(req.supplier.code, 'sync', { scope: 'eten' }); sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' }); } };

  async function stopDoorZaak(req, res, rek, door, reden, gelukt) {
    if ((rek.betalingen || []).length && !managerOnly(req, res)) return;
    const uit = await etenLus.stop(req.supplier.code, rek, { door, wie: req.actor.name, reden });
    sein(req);
    if (!uit.ok) return res.status(uit.status || 409).json(uit);
    if (gelukt) { gelukt(); kern.save(); }
    if (uit.nieuw) logActivity(req.supplier.code, req.actor, 'stopte RTG Eten-order ' + rek.id + ': ' + reden);
    res.json(antwoord(req, rek, { herhaald: !!uit.herhaald, terug: uit.terug }));
  }

  app.post('/api/supplier/eten/weiger', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const reden = schoon((req.body || {}).reden, 160);
    if (!reden && !rek.stopt) return res.status(400).json({ error: 'Waarom gaat deze bestelling niet door? Dat leest de gast.' });
    await stopDoorZaak(req, res, rek, 'zaak', reden || rek.stopt.reden);
  });

  /* ---------- niemand thuis ----------
     Dezelfde twee uitgangen als bij de bezorgdienst (kern/horeca/nietthuis.js):
     opnieuw, of terug naar de zaak met een besluit over het geld. */
  app.post('/api/supplier/eten/niet-thuis', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const f = rek.fulfillment || {};
    if (f.status === 'niet-thuis') return res.json(antwoord(req, rek, { herhaald: true }));
    if (f.status !== 'onderweg') return res.status(409).json({ error: 'Niemand thuis kan pas als de bestelling onderweg is.' });
    f.status = 'niet-thuis'; if (rek.bezorg) rek.bezorg.stand = 'niet-thuis';
    (rek.nietThuis = rek.nietThuis || []).push({ at: horeca.nu(), door: req.actor.name, notitie: schoon((req.body || {}).notitie, 160) || null });
    kern.save(); logActivity(req.supplier.code, req.actor, 'trof niemand thuis voor RTG Eten-order ' + rek.id);
    etenLus.meldZaak(req.supplier.code, 'RTG Eten: niemand thuis', 'Kies opnieuw bezorgen of terug naar de zaak.');
    await etenLus.meldGast(req.supplier.code, rek, 'Niemand thuis', 'De bezorger was er, maar er deed niemand open. De zaak laat je weten of je bestelling opnieuw komt.');
    kern.save(); sein(req); res.json(antwoord(req, rek));
  });

  app.post('/api/supplier/eten/niet-thuis/besluit', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const b = req.body || {}, besluit = String(b.besluit || ''), reden = schoon(b.reden, 160);
    const laatste = (rek.nietThuis || [])[(rek.nietThuis || []).length - 1];
    if (!laatste) return res.status(409).json({ error: 'Bij deze bestelling is niets te beslissen.' });
    if (laatste.besluit && !rek.stopt) return res.json(antwoord(req, rek, { herhaald: true }));
    const betaald = (rek.betalingen || []).length > 0;
    if (!['opnieuw', 'geld-terug', 'geen-geld'].includes(besluit)) return res.status(400).json({ error: 'Kies: opnieuw bezorgen, geld terug of geen geld terug.' });
    if (besluit !== 'opnieuw' && betaald && !managerOnly(req, res)) return;
    if (besluit === 'geen-geld' && !reden) return res.status(400).json({ error: 'Waarom krijgt de gast zijn geld niet terug? Dat leest de gast.' });
    const leg = () => Object.assign(laatste, { besluit, reden: reden || null, beslistAt: horeca.nu(), beslistDoor: req.actor.name });
    if (besluit === 'geld-terug' || !betaald && besluit === 'geen-geld') {
      return stopDoorZaak(req, res, rek, 'niet-thuis', reden || 'Er was niemand thuis', leg);
    }
    leg();
    if (besluit === 'opnieuw') { rek.fulfillment.status = 'overgedragen'; rek.bezorg.stand = 'overgedragen'; rek.gemeldeStand = null; }
    else { rek.fulfillment.status = 'retour'; rek.bezorg.stand = 'retour'; rek.bezorg.lat = null; rek.bezorg.lng = null; }
    kern.save(); logActivity(req.supplier.code, req.actor, 'besloot over RTG Eten-order ' + rek.id + ': ' + besluit);
    await etenLus.meldGast(req.supplier.code, rek, besluit === 'opnieuw' ? 'We komen opnieuw' : 'Terug bij de zaak', besluit === 'opnieuw'
      ? 'Je bestelling wordt opnieuw bezorgd.' : 'Je bestelling wordt niet meer bezorgd. Je krijgt geen geld terug: ' + reden);
    kern.save(); sein(req); res.json(antwoord(req, rek));
  });

  /* ---------- een klacht afhandelen ----------
     Het geld loopt langs de twee deuren die er al zijn: de correctie op een
     gerecht (horeca/correctie.js) en de teruggave door de manager
     (horeca/teruggave.js). Hier sluit een mens de klacht en krijgt de gast het
     antwoord. "Geld terug" zeggen kan pas als het geld ook echt terug is. */
  const verzoeklaag = require('../../kern/gast/verzoek')({ save: kern.save, schoon, horeca });
  const UITKOMST = { teruggave: 'Geld terug', vervangen: 'Opnieuw gemaakt', uitleg: 'Uitleg gegeven' };
  app.post('/api/supplier/eten/klacht', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const i = rek.incident, b = req.body || {};
    if (!i) return res.status(404).json({ error: 'Bij deze bestelling staat geen klacht.' });
    if (i.opgelostAt) return res.json(antwoord(req, rek, { herhaald: true }));
    const uitkomst = String(b.uitkomst || ''), tekst = schoon(b.antwoord, 200);
    if (!Object.prototype.hasOwnProperty.call(UITKOMST, uitkomst)) return res.status(400).json({ error: 'Kies hoe het is opgelost: ' + Object.values(UITKOMST).join(', ') + '.' });
    if (!tekst) return res.status(400).json({ error: 'Schrijf de gast een antwoord.' });
    const opFactuur = rek.zakelijk && rek.zakelijk.factuur;
    if (uitkomst === 'teruggave' && opFactuur && !(rek.zakelijk.creditnotas || []).some(n => String(n.at) >= String(i.at)))
      return res.status(409).json({ error: 'Deze bestelling staat op factuur ' + opFactuur.nummer + '. Maak bij Facturen eerst een creditnota; sluit dan de klacht.', code: 'geen-creditnota' });
    const sinds = (rek.correcties || []).filter(c => String(c.at) >= String(i.at));
    if (uitkomst === 'teruggave' && !opFactuur) {
      if (!sinds.length) return res.status(409).json({ error: 'Haal eerst het gerecht van de rekening waar het over gaat.', code: 'geen-correctie' });
      if (sinds.some(c => c.teruggave && openTerug(rek, c) > 0)) return res.status(409).json({ error: 'Het geld is nog niet terug. Een manager zet het eerst terug; sluit dan de klacht.', code: 'geld-niet-terug' });
    }
    Object.assign(i, { status: 'opgelost', opgelostAt: horeca.nu(), uitkomst, antwoord: tekst, door: req.actor.name });
    verzoeklaag.zet(req.supplier.code, i.verzoekId, 'klaar', req.actor.name); // al klaar of opgeruimd: dan is dat goed
    kern.save();
    logActivity(req.supplier.code, req.actor, 'handelde een klacht af op RTG Eten-order ' + rek.id + ' (' + UITKOMST[uitkomst] + ')');
    await etenLus.meldGast(req.supplier.code, rek, 'Antwoord op je melding', tekst);
    kern.save(); sein(req);
    res.json(antwoord(req, rek));
  });

};
