/* RTG Eten aan de partnerkant: DE WEG TERUG. Weigeren, en straks alles waarbij
   een bestelling niet gewoon doorloopt. De heenweg staat in ./eten.js.

   Een onbetaalde bestelling weigert iedereen op de vloer. Is er betaald, dan gaat
   er geld van de zaak terug, en dat doet de manager (eigenaarsbesluit van 4
   oktober 2026, zie kern/horeca/teruggave.js). */
'use strict';
const { eigenVeld } = require('../../kern/util');

module.exports = (kern, { horeca, beeld }) => {
  const { app, supplierAuth, managerOnly, schoon, sseToSupplier, logActivity, etenLus } = kern;

  function eigenOrder(req, res) {
    const r = eigenVeld(horeca.Hlees(req.supplier.code).rekeningen, (req.body || {}).rekeningId);
    if (!r || !beeld.OPEN_KANALEN.includes(r.kanaal)) { res.status(404).json({ error: 'Deze RTG Eten-order is niet gevonden.' }); return null; }
    return r;
  }
  const { openTerug } = require('../../kern/eten/orderbeeld-basis');
  const antwoord = (req, rek, meer) => Object.assign({ ok: true, order: beeld.zonderIntern(beeld.projecteerRekening({
    zaakcode: req.supplier.code, zaak: req.supplier, rekening: rek, horecaDoos: horeca.Hlees(req.supplier.code) })) }, meer);
  const sein = req => { if (sseToSupplier) { sseToSupplier(req.supplier.code, 'sync', { scope: 'eten' }); sseToSupplier(req.supplier.code, 'sync', { scope: 'horeca' }); } };

  async function stopDoorZaak(req, res, rek, door, reden) {
    if ((rek.betalingen || []).length && !managerOnly(req, res)) return;
    const uit = await etenLus.stop(req.supplier.code, rek, { door, wie: req.actor.name, reden });
    sein(req);
    if (!uit.ok) return res.status(uit.status || 409).json(uit);
    if (uit.nieuw) logActivity(req.supplier.code, req.actor, 'stopte RTG Eten-order ' + rek.id + ': ' + reden);
    res.json(antwoord(req, rek, { herhaald: !!uit.herhaald, terug: uit.terug }));
  }

  app.post('/api/supplier/eten/weiger', supplierAuth, async (req, res) => {
    const rek = eigenOrder(req, res); if (!rek) return;
    const reden = schoon((req.body || {}).reden, 160);
    if (!reden && !rek.stopt) return res.status(400).json({ error: 'Waarom gaat deze bestelling niet door? Dat leest de gast.' });
    await stopDoorZaak(req, res, rek, 'zaak', reden || rek.stopt.reden);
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
    const sinds = (rek.correcties || []).filter(c => String(c.at) >= String(i.at));
    if (uitkomst === 'teruggave') {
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
