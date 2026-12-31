/* Routes voor het Journalistiek-genre.
   - /api/supplier/redactie/*  : de redactie zelf (achter de leverancier-inlog)
   - /api/krant/*              : de gepubliceerde krant lezen (openbaar) */
module.exports = (kern) => {
  const { app, auth, db, supplierAuth, journalistiek } = kern;
  const stuur = (res, r) => r && r.error ? res.status(r.status || 400).json({ error: r.error }) : res.json(r);
  const code = req => req.supplier.code;

  /* DE REDACTIE IS EEN WERKVORM, GEEN ALGEMENE FUNCTIE.

     Tot nu toe kon elke zaak met een leverancier-inlog een krant beginnen: een
     taxibedrijf, een hotel, een kapper. Dat wijkt af van elke andere zakelijke
     module in dit huis -- retail, zorg, vervoer -- die allemaal achter hun
     capability zitten (db.capsVan). En het is niet vrijblijvend: een krant
     publiceert onder de naam van de zaak op /api/krant/*, dus dit is de enige
     module waarmee een zaak zonder tussenkomst iets NAAR BUITEN brengt.

     De capability heet 'redactie' en hangt aan de werkvorm journalistiek
     (seed/leveranciers.js). Wie hem niet heeft, krijgt 409 met de reden --
     dezelfde vorm als eisRetail in routes/supplier/retail.js, zodat er een
     manier is en niet twee. */
  function eisRedactie(req, res) {
    if (!db.capsVan(req.supplier).includes('redactie')) {
      res.status(409).json({ error: 'Deze zaak heeft geen redactie. Een krant hoort bij de werkvorm journalistiek.' });
      return false;
    }
    return true;
  }
  // elke redactie-route langs dezelfde deur; alleen /api/krant/* blijft openbaar
  /* De paden staan voluit en niet als '/api/supplier/redactie' + pad. Een opgebouwd pad
     ziet scripts/schakelbaar.js niet, en wat die census niet ziet is vanuit
     de boardroom niet uit te zetten en niet per stad te sluiten
     (scripts/check.js regel 45). De controle eromheen blijft op EEN plek;
     alleen de registratie is uitgeschreven. */
  const doe = (fn) => (req, res) => {
    if (!eisRedactie(req, res)) return;
    return fn(req, res);
  };

  app.post('/api/supplier/redactie/staat', supplierAuth, doe((req, res) => res.json(journalistiek.staat(code(req)))));
  app.post('/api/supplier/redactie/artikelen', supplierAuth, doe((req, res) => res.json(journalistiek.artikelen(code(req), req.body || {}))));
  app.post('/api/supplier/redactie/artikel/haal', supplierAuth, doe((req, res) => {
    const a = journalistiek.artikelVol(code(req), (req.body || {}).id);
    if (!a) return res.status(404).json({ error: 'Artikel niet gevonden.' });
    res.json({ artikel: a });
  }));
  app.post('/api/supplier/redactie/artikel/bewaar', supplierAuth, doe((req, res) => stuur(res, journalistiek.bewaarArtikel(code(req), req.body || {}, req.actor))));
  app.post('/api/supplier/redactie/artikel/publiceer', supplierAuth, doe((req, res) => stuur(res, journalistiek.publiceer(code(req), (req.body || {}).id, req.actor, req.body || {}))));
  app.post('/api/supplier/redactie/artikel/concept', supplierAuth, doe((req, res) => stuur(res, journalistiek.naarConcept(code(req), (req.body || {}).id, req.actor, req.body || {}))));
  app.post('/api/supplier/redactie/artikel/verwijder', supplierAuth, doe((req, res) => stuur(res, journalistiek.verwijderArtikel(code(req), (req.body || {}).id))));
  app.post('/api/supplier/redactie/snel', supplierAuth, doe((req, res) => stuur(res, journalistiek.snel(code(req), req.body || {}, req.actor))));
  app.post('/api/supplier/redactie/rubriek/bewaar', supplierAuth, doe((req, res) => stuur(res, journalistiek.rubriekBewaar(code(req), (req.body || {}).naam))));
  app.post('/api/supplier/redactie/rubriek/verwijder', supplierAuth, doe((req, res) => stuur(res, journalistiek.rubriekWeg(code(req), (req.body || {}).naam))));
  app.post('/api/supplier/redactie/huisstijl', supplierAuth, doe((req, res) => stuur(res, journalistiek.huisstijlBewaar(code(req), req.body || {}))));
  app.post('/api/supplier/redactie/site/bewaar', supplierAuth, doe((req, res) => stuur(res, journalistiek.siteBewaar(code(req), (req.body || {}).design || req.body || {}))));
  app.post('/api/supplier/redactie/assist', supplierAuth, doe(async (req, res) => {
    try { res.json(await journalistiek.assist(code(req), req.body || {})); }
    catch (e) { res.json({ chapo: '', koppen: [] }); }
  }));

  // de krant lezen: met een account (eigenaarsbesluit 19 oktober 2026); de lezer in de Saloon stuurt zijn Bearer mee
  app.post('/api/krant/gids', auth, (req, res) => res.json({ lijst: journalistiek.krantGids({ overzicht: req.body.overzicht === true }) }));
  app.post('/api/krant/open', auth, (req, res) => stuur(res, journalistiek.krant(String((req.body || {}).code || '').toUpperCase())));
  app.post('/api/krant/artikel', auth, (req, res) => stuur(res, journalistiek.leesArtikel(String((req.body || {}).code || '').toUpperCase(), (req.body || {}).id)));
};
