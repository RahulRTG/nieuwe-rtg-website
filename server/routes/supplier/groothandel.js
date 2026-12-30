/* Domein "supplier" (deelmodule): groothandel & markt. Twee kanten op dezelfde
   laag (kern/groothandel.js):
   1. De groothandel zelf beheert zijn assortiment, zet zijn functies aan/uit en
      handelt binnenkomende bestellingen af.
   2. Een horecazaak (of een andere groothandel) koopt IN bij een groothandel,
      met de AI die op basis van verkoop + mise-en-place een bijbestelling
      voorstelt. */
module.exports = (kern) => {
  const { app, express, managerOnly, supplierAuth } = kern;
  const { ghIsGroothandel, ghFunctieLijst, ghZetFunctie, ghZetProduct, ghZetVoorraad, ghKijk, ghMarkt, ghPlaatsBestelling, ghOrderVerder, ghAnnuleer, ghMijnBestellingen, ghInkomend, ghLeverlus, ghBijbestelVoorstel, GROOTHANDEL_CATEGORIEEN } = kern.groothandel;

  function eisGroothandel(req, res) {
    if (!ghIsGroothandel(req.supplier)) { res.status(409).json({ error: 'Dit is geen groothandel.' }); return false; }
    return true;
  }
  // wie koopt er in: een groothandel doet doorverkoop, elke andere zaak is 'partner' (B2B)
  function koperVan(s) { return { soort: s.type === 'groothandel' ? 'groothandel' : 'partner', id: s.code, naam: s.name }; }

  /* ---------------- de groothandel beheert zichzelf ---------------- */
  app.post('/api/supplier/groothandel/overzicht', supplierAuth, (req, res) => {
    if (!eisGroothandel(req, res)) return;
    const s = req.supplier; const g = ghKijk(s);
    res.json({
      functies: ghFunctieLijst(s), producten: g.producten, categorieen: GROOTHANDEL_CATEGORIEEN,
      inkomend: ghInkomend(s.code)
    });
  });
  app.post('/api/supplier/groothandel/functie', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    if (!eisGroothandel(req, res)) return;
    const r = ghZetFunctie(req.supplier, String(req.body.id || ''), req.body.aan !== false);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, functies: r.functies });
  });
  app.post('/api/supplier/groothandel/product', supplierAuth, express.json({ limit: '2mb' }), (req, res) => {
    if (!managerOnly(req, res)) return;
    if (!eisGroothandel(req, res)) return;
    const r = ghZetProduct(req.supplier, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, product: r.product, producten: ghKijk(req.supplier).producten });
  });
  app.post('/api/supplier/groothandel/voorraad', supplierAuth, (req, res) => {
    if (!eisGroothandel(req, res)) return;
    const r = ghZetVoorraad(req.supplier, String(req.body.id || ''), req.body.voorraad);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, voorraad: r.voorraad });
  });
  app.post('/api/supplier/groothandel/order/status', supplierAuth, (req, res) => {
    if (!eisGroothandel(req, res)) return;
    const r = ghOrderVerder(req.supplier.code, String(req.body.ref || ''), String(req.body.actie || ''), req.actor, req.body.van ? String(req.body.van) : null);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, status: r.status2, inkomend: ghInkomend(req.supplier.code) });
  });

  /* ---------------- een zaak koopt in bij een groothandel ---------------- */
  app.post('/api/supplier/inkoop/markt', supplierAuth, (req, res) => {
    const soort = koperVan(req.supplier).soort;
    res.json({ groothandels: ghMarkt(soort, { zoek: req.body.zoek, categorie: req.body.categorie }), categorieen: GROOTHANDEL_CATEGORIEEN });
  });
  app.post('/api/supplier/inkoop/bestel', supplierAuth, (req, res) => {
    const r = ghPlaatsBestelling(String(req.body.groothandelCode || ''), koperVan(req.supplier), req.body.regels, { bezorgen: req.body.bezorgen !== false, idem: req.body.idem, aanvrager: req.actor });
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, order: r.order });
  });
  app.post('/api/supplier/inkoop/mijn', supplierAuth, (req, res) => {
    res.json({ bestellingen: ghMijnBestellingen(koperVan(req.supplier)), akkoordVanaf: ghLeverlus.drempelVan(req.supplier.code), manager: !!req.actor.manager });
  });
  app.post('/api/supplier/inkoop/annuleer', supplierAuth, (req, res) => {
    const r = ghAnnuleer(koperVan(req.supplier), String(req.body.ref || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true });
  });
  const geef = (res, r) => (r.error ? res.status(r.status).json({ error: r.error }) : res.json(r));
  // een geleverde bestelling geheel of deels afkeuren, en het antwoord van de groothandel
  app.post('/api/supplier/inkoop/keur', supplierAuth, (req, res) => geef(res, ghLeverlus.keur(koperVan(req.supplier), String(req.body.ref || ''), req.body, req.actor)));
  app.post('/api/supplier/groothandel/keuring', supplierAuth, (req, res) => {
    if (!managerOnly(req, res) || !eisGroothandel(req, res)) return;
    geef(res, ghLeverlus.reageer(req.supplier.code, String(req.body.ref || ''), req.body, req.actor));
  });
  /* De grens zelf. Hij staat in het ene beleid van de zaak, maar de ingang is hier: een
     zaak waar RTG Vervoer uitstaat, moet zijn inkoop gewoon kunnen begrenzen. */
  app.post('/api/supplier/inkoop/grens', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = ghLeverlus.drempelZet(req.supplier.code, Number(req.body.centen), req.actor.name);
    geef(res, r.error ? r : { ok: true, akkoordVanaf: ghLeverlus.drempelVan(req.supplier.code) });
  });
  // akkoord op de bestelling van een medewerker: alleen de manager
  app.post('/api/supplier/inkoop/akkoord', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    geef(res, ghLeverlus.besluit(koperVan(req.supplier), String(req.body.ref || ''), req.body.akkoord === true, req.actor, req.body.toelichting));
  });
  // AI-bijbestellen: op basis van de eigen verkoop + mise-en-place een voorstel
  app.post('/api/supplier/inkoop/ai', supplierAuth, (req, res) => {
    const r = ghBijbestelVoorstel(req.supplier, String(req.body.groothandelCode || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  // het AI-voorstel (of een bijgewerkte versie) bevestigen tot een bestelling
  app.post('/api/supplier/inkoop/ai-bevestig', supplierAuth, (req, res) => {
    const r = ghPlaatsBestelling(String(req.body.groothandelCode || ''), koperVan(req.supplier), req.body.regels, { bezorgen: req.body.bezorgen !== false, bron: 'ai', idem: req.body.idem, aanvrager: req.actor });
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json({ ok: true, order: r.order });
  });
};
