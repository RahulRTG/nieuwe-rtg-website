/* Member-handel (deelmodule): veilig laten bezorgen door de modewinkel, de groothandel en de digitale contracten.
   Gemount vanuit routes/member/handel.js op de gedeelde kern. */
module.exports = (hctx) => {
  const { kern, openLijn } = hctx;
  const {
    app, auth, db, express, findSupplier, liveCodename, notifySupplier, save, schoon, sseToSupplier,
    gegevensStop
  } = kern;
  const { mbAanvraag, mbCode, mbMijn, mbOntvangst } = kern.modebezorgLid;
  const { ghMarkt, ghPlaatsBestelling, ghMijnBestellingen, ghAnnuleer } = kern.groothandel;
/* ================== veilig laten bezorgen door een modewinkel ==================
   Een lid laat gekochte/apart-gelegde mode-artikelen thuisbezorgen. Veilig: een
   bezorgcode die je alleen aan de echte koerier geeft, live volgen, en bij dure
   stukken een ID-controle aan de deur (RTG-geverifieerd account vereist). */
app.post('/api/mode/bezorg/aanvraag', auth, express.json({ limit: '1mb' }), async (req, res) => {
  // er komt een koerier langs: het bezorgadres staat in het verzoek, het nummer niet
  if (gegevensStop(req, res, 'bestelling')) return;
  const r = await mbAanvraag(req.session.key, liveCodename(req.session), String(req.body.supplierCode || ''), req.body.items,
    { adres: req.body.adres, lat: req.body.lat, lng: req.body.lng, totaal: req.body.totaal,
      wijze: req.body.wijze, sleutel: req.body.sleutel, pas: req.session.tier });
  if (r.error) return res.status(r.status).json({ error: r.error, code: r.code, totaal: r.totaal });
  openLijn(findSupplier(req.body.supplierCode), req);
  res.json({ ok: true, bezorging: r.bezorging });
});
app.post('/api/mode/bezorg/mijn', auth, (req, res) => {
  res.json({ bezorgingen: mbMijn(req.session.key) });
});
// een pakket per post: het is er, of het kwam niet aan
app.post('/api/mode/bezorg/ontvangst', auth, async (req, res) => {
  const r = await mbOntvangst(req.session.key, String((req.body || {}).ref || ''), (req.body || {}).goed === true);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
// een nieuwe bezorgcode (de vorige vervalt): de kale code staat alleen in dit antwoord
app.post('/api/mode/bezorg/code', auth, async (req, res) => {
  const r = await mbCode(req.session.key, String((req.body || {}).ref || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.set('Cache-Control', 'no-store');
  res.json(r);
});

/* ================== boodschappen bij de groothandel/supermarkt ==================
   Leden bestellen boodschappen bij een groothandel die de consument-functie
   aan heeft staan, en laten die bezorgen of halen ze af. */
app.post('/api/groothandel/markt', auth, (req, res) => {
  res.json({ groothandels: ghMarkt('lid', { zoek: req.body.zoek, categorie: req.body.categorie }) });
});
app.post('/api/groothandel/bestel', auth, (req, res) => {
  if (gegevensStop(req, res, 'bestelling')) return;
  const koper = { soort: 'lid', id: req.session.key, naam: liveCodename(req.session) };
  const r = ghPlaatsBestelling(String(req.body.groothandelCode || ''), koper, req.body.regels, { bezorgen: req.body.bezorgen !== false, idem: req.body.idem });
  if (r.error) return res.status(r.status).json({ error: r.error });
  // Een idempotente herhaling kan de oude order teruggeven. Alleen die zaak
  // heeft de bewezen relatie, nooit een nieuw meegestuurde groothandelCode.
  openLijn(findSupplier(r.order.groothandelCode), req);
  res.json({ ok: true, order: r.order });
});
app.post('/api/groothandel/mijn', auth, (req, res) => {
  res.json({ bestellingen: ghMijnBestellingen({ soort: 'lid', id: req.session.key }) });
});
app.post('/api/groothandel/annuleer', auth, (req, res) => {
  const r = ghAnnuleer({ soort: 'lid', id: req.session.key }, String(req.body.ref || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true });
});

/* ================== contracten: het lid tekent digitaal ================== */
/* `db.data.contracten` draagt twee bestaande contractsoorten: zaakcontracten
   hebben `partij`, lidmaatschapscontracten uit de commerciele kern niet. De
   ledenbalie leest uitsluitend de eerste soort en moet de tweede dus herkennen
   als een andere rij in dezelfde bestaande collectie, niet derefereren alsof
   iedere rij een zaakcontract is. */
const zc = require('../../../kern/zaakcontract');
const isLidContract = (c, key) => !!(c && c.partij && c.partij.kind === 'lid' && c.partij.key === key);
app.post('/api/contracten/mijn', auth, (req, res) => {
  const mijn = db.data.contracten
    .filter(c => isLidContract(c, req.session.key))
    .slice(0, 50)
    .map(c => ({ ref: c.ref, soort: c.soort, supplierName: c.supplierName, titel: c.titel, tekst: c.tekst,
      velden: c.velden || [], status: zc.standVan(c), verloopt: c.verloopt || null, getekendDoorMij: !!c.tekenPartij, getekendDoorZaak: !!c.tekenZaak,
      at: c.at }));
  res.json({ contracten: mijn });
});

app.post('/api/contract/teken', auth, (req, res) => {
  const c = db.data.contracten.find(x => x && x.ref === String(req.body.ref || '') && isLidContract(x, req.session.key));
  if (!c) return res.status(404).json({ error: 'Contract niet gevonden.' });
  if (c.tekenPartij) return res.status(409).json({ error: 'U heeft dit contract al ondertekend.' });
  const nee = zc.dicht(c);
  if (nee) return res.status(nee.status).json({ error: nee.error });
  const naam = schoon(req.body.naam, 60);
  if (!naam || req.body.akkoord !== true) return res.status(400).json({ error: 'Typ uw naam en vink akkoord aan om te tekenen.' });
  c.tekenPartij = { naam, at: new Date().toISOString() };
  if (c.tekenZaak && c.tekenPartij) c.status = 'getekend';
  save();
  notifySupplier(c.supplierCode, { icon: '\u2713', title: 'Contract getekend', body: c.partij.codename + ' tekende: ' + c.titel });
  sseToSupplier(c.supplierCode, 'sync', { scope: 'contract' });
  res.json({ ok: true, status: c.status });
});

app.post('/api/contract/weiger', auth, (req, res) => {
  const c = db.data.contracten.find(x => x && x.ref === String(req.body.ref || '') && isLidContract(x, req.session.key));
  if (!c) return res.status(404).json({ error: 'Contract niet gevonden.' });
  if (c.tekenPartij) return res.status(409).json({ error: 'U heeft dit contract al ondertekend.' });
  const r = zc.sluit(c, 'geweigerd', 'ontvanger');
  if (r.error) return res.status(r.status).json({ error: r.error });
  save();
  notifySupplier(c.supplierCode, { icon: '\u2715', title: 'Contract geweigerd', body: c.partij.codename + ' weigerde: ' + c.titel });
  sseToSupplier(c.supplierCode, 'sync', { scope: 'contract' });
  res.json({ ok: true });
});

/* ================== vastgoed: het lid ================== */
};
