/* Supplier-submodule "boekingen": Boekingen van diensten: de statusketen van een afspraak (bevestigen,
   afronden, weigeren) met nette meldingen naar de klant.
   Verbatim afgesplitst uit routes/supplier.js; alleen de routes, de helpers
   komen via het kern-object binnen. */
module.exports = (kern) => {
  const { app, broadcastSync, logActivity, notify, sseToCustomer, sseToOffice,
          sseToSupplier, supplierAuth } = kern;



app.post('/api/supplier/booking/status', supplierAuth, async (req, res) => {
  const status = String(req.body.status || '');
  const eigen = kern.transactiesZaak.boekingMetRef(req.body.ref);
  const retour = status === 'geweigerd' && eigen?.supplierCode === req.supplier.code && eigen.payBetaaldCenten != null;
  const r = retour
    ? await kern.ervaringZaak.annuleerItem({ key: eigen.customerKey || eigen.customerTier }, 'boeking', eigen.ref,
      { zaak: req.supplier.code, actueel: () => req.zaakAuthority({}) })
    : await kern.vakwerk.boekingStatus(req.supplier.code, req.body.ref, status,
      { actueel: () => req.zaakAuthority({}) });
  if (r.error) return res.status(r.status || 409).json(r);
  const b = r.boeking;
  if (status === 'geweigerd' && b.wanneer && !retour)
    kern.vakwerk.wachtVrij(req.supplier.code, String(b.wanneer).slice(0, 10));
  const MELDING = { bevestigd: 'Uw afspraak is bevestigd.', afgerond: 'Dank u wel; uw afspraak is afgerond.', geweigerd: retour
    ? 'Uw ' + (b.kind === 'ticket' ? 'ticket' : 'boeking') + ' ' + b.service.name + ' gaat niet door. Het bedrag staat terug op uw RTG-saldo.' : 'Uw aanvraag kon helaas niet worden bevestigd.' };
  notify(b.customerKey, { icon: 'agenda', title: req.supplier.name, body: MELDING[status] + (b.wanneer && status === 'bevestigd' ? ' (' + b.wanneer + ')' : ''), scope: 'orders' });
  sseToCustomer(b.customerKey || b.customerTier, 'sync', { scope: 'orders' });
  sseToOffice('sync', { scope: 'orders' });
  logActivity(req.supplier.code, req.actor, 'zette boeking ' + b.ref + ' op "' + status + '"');
  res.json({ ok: true, boeking: b });
});

app.post('/api/supplier/service', supplierAuth, async (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor de eigenaar.' });
  const s = req.supplier;
  const r = await kern.vakwerk.dienstZet(s.code, req.body || {},
    { actueel: () => req.zaakAuthority({ manager: true }) });
  if (r.error) return res.status(r.status || 400).json(r);
  logActivity(s.code, req.actor, 'werkte het aanbod bij');
  sseToSupplier(s.code, 'sync', { scope: 'settings' });
  broadcastSync(['rtg', 'lifestyle', 'business'], 'orders');
  res.json(r);
});

/* Het vakwerk-dashboard: het vandaag-bord, de aanvragen die op bevestiging
   wachten, het aanbod met boek-cijfers en de KPI's van de dienstverlener
   (zzp, chef, wellness), plus de genre-bewuste AI-assistent. */
app.post('/api/supplier/vak/bord', supplierAuth, (req, res) => {
  const r = kern.vakwerk.bord(req.supplier.code);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
app.post('/api/supplier/vak/ai', supplierAuth, async (req, res) => {
  try {
    const r = await kern.vakwerk.adviseur(req.supplier.code, req.body.q);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    logActivity(req.supplier.code, req.actor, 'vroeg de vakwerk-assistent om advies');
    res.json(r);
  } catch (e) { console.error('[vakwerk]', e); res.status(500).json({ error: 'Er ging iets mis. Probeer het opnieuw.' }); }
});
// beschikbaarheid: werkdagen en openingstijden lezen en zetten (alleen de eigenaar)
app.post('/api/supplier/vak/uren', supplierAuth, (req, res) => {
  // dezelfde deur als de rest van de pro-laag (zie eisVak in supplier/vakpro.js)
  if (!kern.vakwerk.isVak(req.supplier)) return res.status(403).json({ error: 'Alleen voor dienstverlenende zaken.' });
  const r = kern.vakwerk.uren(req.supplier.code);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
app.post('/api/supplier/vak/uren-zet', supplierAuth, async (req, res) => {
  // dezelfde deur als de rest van de pro-laag (zie eisVak in supplier/vakpro.js)
  if (!kern.vakwerk.isVak(req.supplier)) return res.status(403).json({ error: 'Alleen voor dienstverlenende zaken.' });
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor de eigenaar.' });
  const r = await kern.vakwerk.urenZet(req.supplier.code, req.body || {},
    { actueel: () => req.zaakAuthority({ manager: true }) });
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  logActivity(req.supplier.code, req.actor, 'paste de beschikbaarheid aan');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'settings' });
  res.json(r);
});

};
