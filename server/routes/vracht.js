/* Domein "vracht": internationale vracht voor expediteurs (cap 'vracht').
   Alles achter de leverancier-inlog en de vracht-cap; alleen het publieke
   volgen op volgcode staat open, en dat geeft bewust geen klantgegevens. */
module.exports = (kern) => {
  const { app, db, supplierAuth, auth, liveCodename, vracht } = kern;
  const stuur = (res, r) => { const { status, ...rest } = r; res.status(status || 200).json(rest); };
  function eisVracht(req, res) {
    const caps = db.capsVan(req.supplier);
    if (!caps.includes('vracht')) { res.status(403).json({ error: 'Dit is geen vracht- of expeditiepartner.' }); return false; }
    return true;
  }

  app.post('/api/supplier/vracht', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    res.json(await vracht.overzicht(req.supplier.code));
  });
  app.post('/api/supplier/vracht/maak', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.maak(req.supplier.code, req.body || {}));
  });
  app.post('/api/supplier/vracht/etappe', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.etappeKlaar(req.supplier.code, req.body.id, req.body.idem));
  });
  app.post('/api/supplier/vracht/douane', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.douaneVrij(req.supplier.code, req.body.id, req.body.idem));
  });
  app.post('/api/supplier/vracht/afleveren', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.afleveren(req.supplier.code, req.body.id, req.body.idem));
  });
  app.post('/api/supplier/vracht/melding', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.melding(req.supplier.code, req.body.id, req.body.tekst, req.body.idem));
  });
  app.post('/api/supplier/vracht/volgcode/roteer', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.volgcodeRoteer(req.supplier.code, req.body.id,
      req.actor && (req.actor.id || req.actor.name), req.body.idem));
  });
  app.post('/api/supplier/vracht/volgcode/intrek', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.volgcodeIntrekken(req.supplier.code, req.body.id,
      req.actor && (req.actor.id || req.actor.name), req.body.reden));
  });

  /* De ontvanger heeft geweigerd of schade gemeld: de vervoerder antwoordt
     (kern/vracht-ontvanger.js). */
  app.post('/api/supplier/vracht/antwoord', supplierAuth, async (req, res) => {
    if (!eisVracht(req, res)) return;
    stuur(res, await vracht.ontvanger.antwoord(req.supplier.code, req.body || {}));
  });

  /* De ontvanger zelf, met zijn account. */
  const o = vracht.ontvanger;
  app.post('/api/vracht/mijn', auth, async (req, res) => stuur(res, await o.lijst(req.session.key)));
  app.post('/api/vracht/koppel', auth, async (req, res) => stuur(res, await o.koppel(
    { key: req.session.key, codenaam: liveCodename(req.session) }, String((req.body || {}).code || '').trim())));
  app.post('/api/vracht/los', auth, async (req, res) => stuur(res, await o.los(req.session.key, (req.body || {}).ref)));
  app.post('/api/vracht/weiger', auth, async (req, res) => stuur(res, await o.weiger(req.session.key, (req.body || {}).ref, (req.body || {}).reden)));
  app.post('/api/vracht/schade', auth, async (req, res) => stuur(res, await o.schade(req.session.key, (req.body || {}).ref, (req.body || {}).tekst)));

  // publiek: de klant volgt de zending op volgcode, zonder klantgegevens
  app.post('/api/vracht/volg', async (req, res) => stuur(res, await vracht.volg((req.body || {}).code)));
};
