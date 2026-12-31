/* Payroll OS, de kant van de werkgever: de loonrun bekijken, goedkeuren of terugsturen.
   De contracten en de medewerker zelf staan in ./payroll-os-zaak.js, met de twee grenzen
   die ook hier gelden. */
'use strict';
module.exports = (kern, antwoord) => {
  const { app, supplierAuth, managerOnly, payrollOS, schoon } = kern;
  const { dienstBtw } = require('./payroll-os-invoer')(kern);

  /* ---------- de werkgever ---------- */
  /* Alleen de eigen zaak, en dat komt uit het token. Een code in het lijf zou
     betekenen dat elke manager de loonrun van de buurman kan opvragen. */
  /* En alleen een MANAGER: loonruns, bevindingen, contracten en aangiftes dragen
     uurlonen, overuren op naam en gewijzigde bankrekeningen. Een medewerker ziet
     zijn eigen stroken (/payroll/stroken), niet die van het team. */
  app.post('/api/supplier/payroll/runs', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    res.json({ ok: true, runs: payrollOS.run.lijst(req.supplier.code) });
  });

  app.post('/api/supplier/payroll/bevindingen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = payrollOS.run.haal(String((req.body || {}).runId || ''));
    if (!r || r.code !== req.supplier.code) return res.status(404).json({ error: 'Deze loonrun kennen we niet.' });
    res.json({ ok: true, run: payrollOS.run.lijst(req.supplier.code).find(x => x.id === r.id),
      bevindingen: payrollOS.controles.van(r.id),
      tekenen: payrollOS.vervanger.tekenstand(r, req.actor, dienstBtw(req.supplier)) });
  });

  app.post('/api/supplier/payroll/keur', supplierAuth, async (req, res) => {
    if (!req.actor.manager) return res.status(403).json({ error: 'Alleen een manager keurt de loonrun goed.' });
    const r = payrollOS.run.haal(String((req.body || {}).runId || ''));
    if (!r || r.code !== req.supplier.code) return res.status(404).json({ error: 'Deze loonrun kennen we niet.' });
    // tekende dezelfde mens al bij het loonkantoor, dan is dit geen tweede paar ogen
    const st = req.actor.staffId != null && kern.accounts.getStaffByIdAny(req.actor.staffId);
    const nee = st && await payrollOS.vervanger.bezwaarVierOgen(r, st.member_id, kern.keyVanCodenaam);
    if (nee) return antwoord(res, nee);
    // wieBenIk: het personeelsnummer van de goedkeurder, zodat niemand zijn
    // eigen loon aftekent
    antwoord(res, payrollOS.run.keurGoed(r.id, 'manager', req.actor.name, req.actor.staffId));
  });

  /* Klopt de run niet, dan stuurt de manager hem terug met een reden. Hij vervalt
     en het kantoor stelt de maand opnieuw samen; er is dus altijd een uitweg
     anders dan toch maar tekenen. */
  app.post('/api/supplier/payroll/terug', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const b = req.body || {}, r = payrollOS.run.haal(String(b.runId || ''));
    if (!r || r.code !== req.supplier.code) return res.status(404).json({ error: 'Deze loonrun kennen we niet.' });
    antwoord(res, payrollOS.run.laatVervallen({ runId: r.id, door: req.actor.name, rol: 'manager', reden: schoon(b.reden, 300) }));
  });
};
