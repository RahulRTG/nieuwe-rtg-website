/* Domein "supplier" (deelmodule van ./bezorg.js): het beheer van de ophaal/bezorgdienst. De
   schakelaars en het assortiment, alleen voor de manager. */
const { productKenmerken } = require('../../kern/lidacties/bestelveiligheid');
module.exports = (kern, ververs) => {
  const { app, crypto, logActivity, magBezorgen, managerOnly, save, schoon, supplierAuth } = kern;

function bezorgVan(s) {
  if (!s.bezorg || typeof s.bezorg !== 'object') s.bezorg = { aan: false, ophalen: true, bezorgen: true, producten: [] };
  if (!Array.isArray(s.bezorg.producten)) s.bezorg.producten = [];
  return s.bezorg;
}

app.post('/api/supplier/bezorg/instellingen', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const s = req.supplier;
  if (!magBezorgen(s)) return res.status(409).json({ error: 'Deze sector heeft geen ophaal/bezorgdienst; die is voor horeca en zelfstandigen.' });
  const b = bezorgVan(s);
  if (req.body.ophalen != null) b.ophalen = !!req.body.ophalen;
  if (req.body.bezorgen != null) b.bezorgen = !!req.body.bezorgen;
  if (req.body.aan != null) {
    if (req.body.aan && !b.producten.length)
      return res.status(400).json({ error: 'Zet eerst producten in het assortiment; dan kan de dienst aan.' });
    b.aan = !!req.body.aan;
  }
  if (!b.ophalen && !b.bezorgen) b.aan = false; // zonder kanaal geen dienst
  save();
  logActivity(s.code, req.actor, 'zette de ophaal/bezorgdienst ' + (b.aan ? 'aan' : 'uit'));
  ververs(s);
  res.json({ ok: true, bezorg: b });
});

app.post('/api/supplier/bezorg/product', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const s = req.supplier;
  if (!magBezorgen(s)) return res.status(409).json({ error: 'Deze sector heeft geen ophaal/bezorgdienst.' });
  const b = bezorgVan(s);
  if (req.body.weg) {
    b.producten = b.producten.filter(p => p.id !== req.body.id);
    if (!b.producten.length) b.aan = false; // leeg assortiment: dienst dicht
    save(); ververs(s);
    return res.json({ ok: true, producten: b.producten, aan: b.aan });
  }
  const name = schoon(req.body.name, 60);
  const price = Number(req.body.price);
  if (!name) return res.status(400).json({ error: 'Geef het product een naam.' });
  if (!(price > 0) || price > 10000) return res.status(400).json({ error: 'Geef een geldige prijs op.' });
  const velden = { name, price, desc: schoon(req.body.desc, 140), ...productKenmerken(req.body, schoon) };
  if (req.body.id) {
    const p = b.producten.find(x => x.id === req.body.id);
    if (!p) return res.status(404).json({ error: 'Product niet gevonden.' });
    Object.assign(p, velden);
  } else {
    if (b.producten.length >= 60) return res.status(400).json({ error: 'Het assortiment kan tot 60 producten hebben.' });
    b.producten.push({ id: 'bz' + crypto.randomBytes(3).toString('hex'), ...velden });
  }
  save();
  ververs(s);
  res.json({ ok: true, producten: b.producten });
});

return { bezorgVan };
};
