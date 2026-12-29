/* Domein "supplier" (deelmodule): samenwerkingen tussen content creators en
   leveranciers. Beschikbaar voor ELKE leverancier (creator of niet); de logica
   in kern/samenwerking.js kiest per rol wat mag. */
module.exports = (kern) => {
  const { app, samenwerking, managerOnly, supplierAuth } = kern;

  // lijsten om te bladeren
  app.post('/api/supplier/samenwerking/creators', supplierAuth, (req, res) => {
    res.json({ creators: samenwerking.creators(100).filter(c => c.code !== req.supplier.code) });
  });
  app.post('/api/supplier/samenwerking/leveranciers', supplierAuth, (req, res) => {
    res.json({ leveranciers: samenwerking.leveranciers(100) });
  });

  // mijn overzicht: voorstellen (in/uit), mijn oproepen, open oproepen
  app.post('/api/supplier/samenwerking/mijn', supplierAuth, (req, res) => {
    const s = req.supplier;
    res.json({
      isCreator: samenwerking.isCreator(s),
      voorstellen: samenwerking.mijn(s),
      ...samenwerking.dossiers(s),
      mijnOproepen: samenwerking.mijnOproepen(s),
      openOproepen: samenwerking.openOproepen(s, 100)
    });
  });

  app.post('/api/supplier/samenwerking/dossier', supplierAuth, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = samenwerking.dossier(req.supplier, req.body.id);
    res.status(r.status || 200).json(r);
  });
  app.post('/api/supplier/samenwerking/uitvoering', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    /* Alleen een eigen body: een body die als gewoon veld ERBIJ hangt aan
       Object.prototype, bij een verzoek zonder eigen body, komt niet als
       invoer bij de samenwerking (ook niet als bevestiging). */
    const r = await samenwerking.dossierActieVast(req.supplier, (Object.hasOwn(req, 'body') && req.body) || {},
      { actueel: () => req.zaakAuthority({ manager: true }) });
    if (!r.error && typeof r.naCommit === 'function') {
      try { r.naCommit(); } catch (e) {
        console.warn('[samenwerking] factuur vastgelegd, kennisgeving mislukt:', e.message);
        r.waarschuwing = 'Vastgelegd; de kennisgeving is niet bevestigd. Het dossier en Facturen blijven de bron.';
      }
    }
    delete r.naCommit;
    res.status(r.status || (r.error ? 400 : 200)).json(r);
  });
  app.post('/api/supplier/samenwerking/afschrift', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    res.set('Cache-Control', 'no-store');
    const r = samenwerking.afschrift(req.supplier, req.body.id);
    res.status(r.status || 200).json(r);
  });

  // EEN KNOP: een samenwerking voorstellen aan een andere partij
  app.post('/api/supplier/samenwerking/voorstel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = samenwerking.stelVoor(req.supplier, req.body.naarCode, req.body || {});
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true, id: r.id });
  });

  // beslissen over een binnenkomend voorstel
  app.post('/api/supplier/samenwerking/beslis', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = samenwerking.beslis(req.supplier, String(req.body.id || ''), req.body.actie);
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true, status: r.status });
  });

  // EEN KNOP (leverancier): een oproep voor creators plaatsen / sluiten
  app.post('/api/supplier/samenwerking/oproep', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = samenwerking.plaatsOproep(req.supplier, req.body || {});
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true, id: r.id });
  });
  app.post('/api/supplier/samenwerking/oproep/sluit', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = samenwerking.sluitOproep(req.supplier, String(req.body.id || ''));
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true });
  });

  // creator reageert op een oproep
  app.post('/api/supplier/samenwerking/reageer', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = samenwerking.reageer(req.supplier, String(req.body.oproepId || ''), req.body || {});
    if (r.error) return res.status(400).json(r);
    res.json({ ok: true });
  });

  // leverancier kiest een creator uit de reacties
  app.post('/api/supplier/samenwerking/kies', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = await samenwerking.kiesVast(req.supplier, String(req.body.oproepId || ''), String(req.body.creatorCode || '').toUpperCase());
    if (r.error) return res.status(r.status || 400).json(r);
    res.json({ ok: true, id: r.id });
  });
};
