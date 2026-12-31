/* RTG Eten aan de partnerkant: wat de manager instelt. De drukte van de keuken en de
   promotiecodes; de bestellingen zelf staan in ./eten.js. */
'use strict';
module.exports = (kern, { doos, partnerwerk }) => {
  const { app, supplierAuth, managerOnly, save, schoon, sseToSupplier, logActivity } = kern;
  const korting = kern.rtgEten.korting; // kern/eten/kortingscode.js, een instantie (opzet/kernlaag5f.js)

  app.post('/api/supplier/eten/capaciteit', supplierAuth, (req, res) => {
    const b = req.body || {};
    /* De rechtenvraag gaat VOOR de doos: wie geen manager is krijgt een 403, en
       dan hoort er geen verse horecadoos achter te blijven. */
    if (b.wijzig === true && !managerOnly(req, res)) return;
    const h = doos(req.supplier.code);
    h.etenCapaciteit = h.etenCapaciteit || {};
    const c = h.etenCapaciteit;
    if (b.wijzig === true) {
      if (b.open != null) c.open = !!b.open;
      if (b.auto != null) c.auto = !!b.auto;
      if (b.extraMinuten != null) c.extraMinuten = Math.max(0, Math.min(120, parseInt(b.extraMinuten, 10) || 0));
      if (b.limietMinuten != null) c.limietMinuten = Math.max(10, Math.min(180, parseInt(b.limietMinuten, 10) || 35));
      if (b.kokken != null) h.instel.kokken = Math.max(1, Math.min(60, parseInt(b.kokken, 10) || 1));
      if (b.afhalenPromoten != null) c.afhalenPromoten = !!b.afhalenPromoten;
      if (Array.isArray(b.gepauzeerdeItems)) c.gepauzeerdeItems = b.gepauzeerdeItems.slice(0, 100)
        .map(String).filter(id => (req.supplier.menu || []).some(m => String(m.id) === id));
      save(); logActivity(req.supplier.code, req.actor, 'werkte de capaciteit van RTG Eten bij');
      if (sseToSupplier) sseToSupplier(req.supplier.code, 'sync', { scope:'eten' });
    }
    res.json({ ok:true, capaciteit:partnerwerk.capaciteitVan(req.supplier) });
  });

  app.post('/api/supplier/eten/instellingen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier, b = req.body || {};
    s.kortingscodes = Array.isArray(s.kortingscodes) ? s.kortingscodes : [];
    const code = String(schoon(b.code, 30) || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (b.actie === 'bewaar-korting') {
      /* Een promotiecode (deur eten.kortingscode): altijd met vervaldatum,
         maximum en grens per lid -- zonder opgave de standaard, nooit zonder. */
      const n = korting.normaliseer(Object.assign({}, b, { code }));
      if (n.error) return res.status(n.status).json({ error:n.error });
      const regel = n.regel;
      const i = s.kortingscodes.findIndex(k => String(k.code).toUpperCase() === code);
      if (i >= 0) s.kortingscodes[i] = regel; else s.kortingscodes.push(regel);
      s.kortingscodes = s.kortingscodes.slice(-30);
    } else if (b.actie === 'verwijder-korting') {
      s.kortingscodes = s.kortingscodes.filter(k => String(k.code).toUpperCase() !== code);
    } else return res.status(400).json({ error:'Onbekende instelling.' });
    save(); logActivity(s.code, req.actor, 'werkte een kortingscode van RTG Eten bij');
    res.json({ ok:true, kortingscodes:s.kortingscodes.map(k => Object.assign({}, k, { gebruik:korting.stand(s.code, k.code).gebruik })) });
  });
};
