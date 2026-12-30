/* Supplier-submodule "reserveringen": Reserveringen: bevestigen/weigeren, de tafelplanning, een tafel toewijzen,
   komst melden en de walk-in.
   Verbatim afgesplitst uit routes/supplier.js; alleen de routes, de helpers
   komen via het kern-object binnen. */
module.exports = (kern) => {
  const { app, logActivity, supplierAuth, managerOnly } = kern;
  const { beslisReservering, tafelplanning, reserveringTafel, reserveringKomst, walkIn } = kern.ervaringZaak;
  const U = kern.reserveringUitzondering;
  const geld = kern.reserveringUitzondering.geld;   // wat de gast vooraf betaalde: kern/ervaring/tafel-aanbetaling.js



app.post('/api/supplier/reservering/beslis', supplierAuth, async (req, res) => {
  const action = req.body.action === 'bevestig' ? 'bevestig' : 'weiger';
  // na doorzetten beslist alleen een manager (kern/ervaring/tafeluitzondering.js)
  const mag = U.magBeslissen(req.supplier, req.actor, String(req.body.id || ''));
  if (!mag.ok) return res.status(403).json({ error: mag.reden });
  const r = beslisReservering(req.supplier, String(req.body.id || ''), action,
    { request: req, actor: req.actor });
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, (action === 'bevestig' ? 'bevestigde' : 'weigerde') + ' de reservering van ' + r.reservering.customerCodename + ' (' + r.reservering.datum + ' ' + r.reservering.tijd + ')');
  await geld.rondGeldAf(String(req.body.id || ''));   // vooraf betaald en gaat het niet door? Dan terug
  res.json(r);
});

/* Tussen ja en nee (CONCIERGE.md par. 2.7-2.9): een andere tijd aanbieden die
   een termijn lang wordt vastgehouden, en een aanvraag doorzetten naar wie mag
   beslissen. Wie het deed staat in het activiteitenlog; de gast ziet alleen de
   nieuwe tijd en de termijn. */
app.post('/api/supplier/reservering/tegenvoorstel', supplierAuth, (req, res) => {
  const r = U.tegenvoorstel(req.supplier, req.actor, String(req.body.id || ''), req.body || {});
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'bood ' + r.reservering.customerCodename + ' ' + r.reservering.tijd + ' aan in plaats van ' + r.reservering.gevraagdeTijd);
  res.json(r);
});
/* De zaak moet een bevestigde tafel toch afzeggen (kern/ervaring/tafel-einde.js).
   De gast leest de reden; wie het deed staat alleen in het activiteitenlog. */
app.post('/api/supplier/reservering/annuleer', supplierAuth, async (req, res) => {
  const r = U.annuleer(req.supplier, String(req.body.id || ''), req.body.reden);
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (!r.herhaald) logActivity(req.supplier.code, req.actor, 'annuleerde de tafel van ' + r.reservering.customerCodename + ' (' + r.reservering.datum + ' ' + r.reservering.tijd + ')');
  await geld.rondGeldAf(String(req.body.id || ''));   // vooraf betaald en gaat het niet door? Dan terug
  res.json(r);
});
app.post('/api/supplier/reservering/doorzetten', supplierAuth, (req, res) => {
  const r = U.doorzetten(req.supplier, req.actor, String(req.body.id || ''), req.body || {});
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'zette de reservering van ' + r.reservering.customerCodename + ' door naar een manager');
  res.json(r);
});

/* De tafelplanning: de hele dag in een oogopslag (aanvragen, bevestigd,
   toegewezen tafels, walk-ins), plus de vloerhandelingen: tafel toewijzen,
   komst melden en een walk-in plaatsen. Voor iedereen die op de vloer staat. */
app.post('/api/supplier/tafelplan', supplierAuth, (req, res) => {
  res.json(tafelplanning(req.supplier, req.body.datum));
});
app.post('/api/supplier/reservering/tafel', supplierAuth, (req, res) => {
  const r = reserveringTafel(req.supplier, String(req.body.id || ''), req.body.tafel);
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'wees tafel ' + r.reservering.tafel + ' toe aan ' + r.reservering.customerCodename + ' (' + r.reservering.datum + ' ' + r.reservering.tijd + ')');
  res.json(r);
});
app.post('/api/supplier/reservering/komst', supplierAuth, async (req, res) => {
  const r = reserveringKomst(req.supplier, String(req.body.id || ''), String(req.body.actie || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'meldde de reservering van ' + r.reservering.customerCodename + ' als ' + r.reservering.status);
  await geld.rondGeldAf(String(req.body.id || ''));   // vooraf betaald en gaat het niet door? Dan terug
  res.json(r);
});
/* Een bedrag dat de zaak hield alsnog teruggeven. Alleen de manager, met een reden. */
app.post('/api/supplier/reservering/aanbetaling/terug', supplierAuth, async (req, res) => {
  if (!managerOnly(req, res)) return;
  const r = await geld.zaakGeeftTerug(req.supplier, String(req.body.id || ''), req.body.reden);
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (!r.herhaald) logActivity(req.supplier.code, req.actor, 'gaf een aanbetaling voor een tafel terug');
  res.json(r);
});
app.post('/api/supplier/walkin', supplierAuth, (req, res) => {
  const r = walkIn(req.supplier, req.body.tafel, req.body.personen, req.actor.name);
  if (r.error) return res.status(r.status).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'plaatste een walk-in (' + r.reservering.personen + 'p) aan tafel ' + r.reservering.tafel);
  res.json(r);
});

};
