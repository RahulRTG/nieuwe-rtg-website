/* Payroll OS, routes (deelbestand): DE LOONRUN.

   Openen doet het kantoor: het draait de administratie. Apart van
   ./payroll-os.js om dezelfde reden waarom ./payroll-os-zaak.js dat al is -- de
   regelpakketten en de contracten zijn INRICHTING (wat geldt er), en een run is
   UITVOERING (wat gebeurt er deze maand). Die twee lezen elkaars code niet.

   DE INVOER BEGINT BIJ HET CONTRACT EN NIET BIJ DE KLOK, en dat is de regel die
   hier het duurst is geweest: deze route liep over de geklokte feiten heen, dus
   wie niet prikte kwam niet in de run -- iedereen met een maandsalaris viel er
   stil uit. Het samenstellen staat daarom in kern/payroll/samenstellen.js, waar
   het los te toetsen is.

   En de uren komen uit de klok van de zaak zelf: de client levert ze NIET aan.
   Anders is de invoer van een loonrun iets wat je kunt meesturen.

   Krijgt dezelfde kern als ./payroll-os.js. */
'use strict';

module.exports = (kern) => {
  const { app, officeAuth, naamAuth, payrollOS, findSupplier, schoon } = kern;
  if (!payrollOS) return;
  const invoer = require('./payroll-os-invoer')(kern);
  /* DE HANDTEKENING KOMT UIT DE SESSIE, OP NAAM (AUTHORITY.md fase 5). Met de
     gedeelde code stond hier 'onbekend' onder de administrateur-handtekening, en
     dan zijn vier ogen twee handtekeningen waarvan er een niemand is. naamAuth
     laat alleen een kantoorsessie met een mens erachter door; de naam is de
     codenaam van die mens en nooit iets uit het lichaam. De deuren op officeAuth
     schrijven hem ook op; alleen bij de gedeelde code blijft het 'onbekend'. */
  const tekenaar = (req) => {
    const key = String(req.kantoorKey || req.officeKey || '');
    let cn = null;
    try { cn = key && typeof kern.codenaamVan === 'function' ? kern.codenaamVan(key) : null; } catch (e) { cn = null; }
    return cn || key || 'onbekend';
  };
  const lidVan = (req) => { const m = /^user-(\d+)$/.exec(String(req.kantoorKey || req.officeKey || '')); return m ? Number(m[1]) : null; };
  /* Een fout uit de kern draagt zijn eigen status; die niet doorgeven zou een
     geweigerde handeling als 200 laten terugkomen. */
  const antwoord = (res, r) => (r && r.error) ? res.status(r.status || 400).json(r) : res.json(r);

  /* ---------- de loonrun ---------- */
  /* Openen doet het kantoor: het draait de administratie. De uren komen uit de
     klok van de zaak zelf, dus de client levert ze NIET aan -- anders is de
     invoer van een loonrun iets wat je kunt meesturen.

     DE INVOER BEGINT BIJ HET CONTRACT EN NIET BIJ DE KLOK, en die regel stond
     hier niet. Deze route liep over de geklokte feiten heen, dus wie niet
     prikte kwam niet in de run: iedereen met een maandsalaris viel er stil uit.
     Het samenstellen staat nu in kern/payroll/samenstellen.js -- daar is het te
     toetsen zonder server, en daar staat ook waarom ziekte doorbetaald hoort te
     worden in plaats van het loon te verlagen. */
  app.post('/api/office/payroll/run/open', officeAuth, (req, res) => {
    const b = req.body || {};
    const s = findSupplier(b.code);
    if (!s) return res.status(404).json({ error: 'Zaak niet gevonden.' });
    const periode = String(b.periode || '');
    if (!/^\d{4}-\d{2}$/.test(periode)) return res.status(400).json({ error: 'Kies een periode als 2026-07.' });

    const opzet = invoer.opzetVoor(s.code, periode, b);

    const r = payrollOS.run.open({ code: s.code, zaak: s.name, periode,
      land: (s.settings && s.settings.land) || 'NL', regels: opzet.regels, door: tekenaar(req) });
    if (r.error) return res.status(r.status || 400).json(r);

    const bev = invoer.loopNa(r.run.id, opzet);
    invoer.vraagManager(s.code, r.run);
    res.json(Object.assign(r, { bevindingen: bev.bevindingen, hoogOpen: bev.hoogOpen }));
  });

  app.post('/api/office/payroll/run/lijst', officeAuth, (req, res) =>
    res.json({ ok: true, runs: payrollOS.run.lijst((req.body || {}).code).map(r => ({ ...r,
      vervanger: payrollOS.vervanger.beeld(payrollOS.run.haal(r.id)) })) }));

  app.post('/api/office/payroll/run/een', officeAuth, (req, res) => {
    const r = payrollOS.run.haal(String((req.body || {}).runId || ''));
    if (!r) return res.status(404).json({ error: 'Deze loonrun kennen we niet.' });
    res.json({ ok: true, run: { ...r, vervanger: payrollOS.vervanger.beeld(r) }, bevindingen: payrollOS.controles.van(r.id) });
  });

  /* Goedkeuren: de administrateur tekent hier, de manager aan de zaakkant. */
  app.post('/api/office/payroll/run/keur', naamAuth, async (req, res) => {
    const runId = String((req.body || {}).runId || ''), r = payrollOS.run.haal(runId);
    // ook hier tekent niemand zijn eigen loon, en is de tweede handtekening van een ander mens
    const nee = r && await payrollOS.vervanger.bezwaarVierOgen(r, lidVan(req), kern.keyVanCodenaam);
    if (nee) return antwoord(res, nee);
    antwoord(res, payrollOS.run.keurGoed(runId, 'administrateur', tekenaar(req), null));
  });

  /* Definitief: pas als de bevindingen zijn afgehandeld EN beide handtekeningen
     staan. De controle op de bevindingen staat hier en niet in run.js, omdat
     run.js niets van de controlelaag hoort te weten -- maar hij hoort wel te
     gelden, dus staat hij op de enige plek waar definitief wordt gemaakt. */
  app.post('/api/office/payroll/run/definitief', naamAuth, (req, res) => {
    const runId = String((req.body || {}).runId || '');
    const mag = payrollOS.controles.magDefinitief(runId);
    if (mag.error) return res.status(mag.status).json(mag);
    const r = payrollOS.run.maakDefinitief(runId, tekenaar(req));
    if (r.ok && !r.ongewijzigd) invoer.meldKlaar(payrollOS.run.haal(runId));
    antwoord(res, r);
  });

  app.post('/api/office/payroll/run/verklaar', officeAuth, (req, res) => {
    const b = req.body || {};
    antwoord(res, payrollOS.controles.verklaar(String(b.runId || ''), String(b.soort || ''),
      b.staffId != null ? Number(b.staffId) : null, schoon(b.verklaring, 400), tekenaar(req)));
  });

  /* Corrigeren. Zonder `regels` stelt de server de run opnieuw samen uit de klok,
     de contracten en het verlof zoals die er NU staan; dat is wat het scherm doet,
     want uren die een client meestuurt zijn geen bron. Wie in de oude run stond
     staat er altijd in, ook met nul: anders verdwijnt een terugvordering. */
  app.post('/api/office/payroll/run/corrigeer', officeAuth, (req, res) => {
    const b = req.body || {}, oud = payrollOS.run.haal(String(b.runId || ''));
    const zelf = !Array.isArray(b.regels) && oud && oud.stand === 'definitief';
    const opzet = zelf ? invoer.opzetCorrectie(oud) : null;
    const r = payrollOS.run.corrigeer({ runId: String(b.runId || ''), regels: zelf ? opzet.regels : b.regels,
      door: tekenaar(req), reden: schoon(b.reden, 300) });
    if (r.ok) {
      if (zelf) invoer.loopNa(r.run.id, opzet);
      invoer.vraagManager(oud.code, r.run);
    }
    antwoord(res, r);
  });

  /* Een concept dat niet klopt laten vervallen, zodat de maand opnieuw kan. */
  app.post('/api/office/payroll/run/vervallen', naamAuth, (req, res) => {
    const b = req.body || {};
    antwoord(res, payrollOS.run.laatVervallen({ runId: String(b.runId || ''), door: tekenaar(req), rol: 'administrateur', reden: schoon(b.reden, 300) }));
  });

  /* De DRIE UITGANGEN uit een definitieve run -- de boeking, het betaalbestand
     en de loonaangifte -- staan in ./payroll-os-uitgang.js. Ze horen bij elkaar
     (ze moeten alle drie hetzelfde zeggen) en dit bestand ging over de 10 KB. */
  require('./payroll-os-uitgang')(kern);
  require('./payroll-os-vervanger')(kern, { antwoord, tekenaar, invoer });

};
