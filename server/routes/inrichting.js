/* De inrichting van een zaak: haar eigen ligplaatsen, behandelingen, groepen en
   prijzen. Iedereen in de zaak mag kijken, alleen een manager past aan. De
   opslag blijft bij de soort zaak zelf; dit wijst alleen de weg. */
module.exports = (kern, inrichtingen) => {
  const { app, db, supplierAuth, managerOnly } = kern;
  const capsVan = req => db.capsVan(req.supplier).filter(c => Object.hasOwn(inrichtingen, c));
  const van = cap => inrichtingen[cap];

  const wijzig = fn => (req, res) => {
    if (!managerOnly(req, res)) return;
    const b = req.body || {}, cap = String(b.cap || '');
    if (!capsVan(req).includes(cap)) return res.status(403).json({ error: 'Dit onderdeel hoort niet bij uw zaak.' });
    const { status, ...rest } = fn(van(cap), req.supplier.code, b);
    res.status(status || 200).json(rest);
  };

  app.post('/api/supplier/inrichting', supplierAuth, (req, res) => res.json({
    magAanpassen: !!req.actor.manager, onderdelen: capsVan(req).map(c => van(c).beeld(req.supplier.code)) }));
  app.post('/api/supplier/inrichting/basis', supplierAuth, wijzig((i, code, b) => i.basisZet(code, b.waarden)));
  app.post('/api/supplier/inrichting/rij', supplierAuth, wijzig((i, code, b) => i.rijZet(code, b.lijst, b.id, b.waarden)));
  app.post('/api/supplier/inrichting/rij/weg', supplierAuth, wijzig((i, code, b) => i.rijWeg(code, b.lijst, b.id)));
};
