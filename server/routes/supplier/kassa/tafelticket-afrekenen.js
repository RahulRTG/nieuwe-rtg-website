/* Het tafelticket is de gebundelde afrekening van meerdere open bonnen. Het
   losse kamer-/tafeluitchecken blijft in afrekenen.js; hier staat de eigen
   zegelcontrole, facturatie en kassabon van deze tweede workflow. */
'use strict';

module.exports = (kern, factuur, opslag) => {
  const { app, crypto, logActivity, notify, pickupCode, save, sseToCustomer,
    sseToOffice, sseToSupplier, supplierAuth, tafelticket } = kern;
  const factuurVoorLid = factuur.factuurVoorLid, regelsVanItems = factuur.regelsVanItems;
  const geld = () => kern.reserveringUitzondering.geld;
  const nu = () => require('../../../lib/klok').datum().toISOString();

  app.post('/api/supplier/tafelticket', supplierAuth, (req, res) => {
    const r = tafelticket.bouwTicket(req.supplier, req.body.table);
    if (r.error) return res.status(r.status).json({ error: r.error });
    // wat de gast vooraf betaalde gaat er bij het afrekenen af (kern/ervaring/tafel-verrekenen.js)
    const voorafCenten = Math.min(geld().tegoed(req.supplier.code, r.ticket.table), Math.round(r.ticket.subtotaal * 100));
    res.json(voorafCenten ? { ...r, voorafCenten, restCenten: Math.round(r.ticket.subtotaal * 100) - voorafCenten } : r);
  });

  app.post('/api/supplier/tafelticket/afrekenen', supplierAuth, async (req, res) => {
    const chk = tafelticket.afrekenCheck(req.supplier, req.body.table, req.body.zegel, req.body.at);
    if (chk.error) return res.status(chk.status).json({ error: chk.error });
    const method = ['rtgpay', 'contant', 'rtg'].includes(req.body.method) ? req.body.method : 'contant';
    const vooraf = geld().pakTegoed(req.supplier.code, chk.table, Math.round(chk.subtotaal * 100));
    if (vooraf.weigering) return res.status(409).json({ error: vooraf.weigering.error, code: vooraf.weigering.code });
    const codenames = [], factuurOpdrachten = [];
    for (const o of chk.bonnen) {
      o.paid = true;
      o.paidAt = nu();
      o.betaaldMet = method;
      if (o.status === 'wacht-op-betaling' || o.status === 'nieuw') o.status = 'geserveerd';
      o.rekeningVoldaan = true;
      if (!codenames.includes(o.customerCodename)) codenames.push(o.customerCodename);
      /* De gebundelde kassabon hieronder vervangt de factuur per bestelling
         niet; de boekhouding en btw-aangifte lezen juist die bronbonnen. */
      factuurOpdrachten.push({ supplierCode: req.supplier.code, supplierNaam: req.supplier.name,
        codenaam: o.customerCodename, ref: o.ref, methode: method, regels: regelsVanItems(o.items) });
      sseToCustomer(o.customerKey || o.customerTier, 'sync', { scope: 'orders' });
      notify(o.customerKey, { icon: '\u{1F9FE}', title: req.supplier.name,
        body: 'De rekening aan ' + chk.table + ' is voldaan. Bedankt en tot ziens.', scope: 'orders' });
    }
    /* `omzetElders` voorkomt dubbeltelling: de omzet staat al op de betaalde
       bestellingen; deze rij is het kassastuk voor het gezamenlijke ticket. */
    const sale = {
      id: crypto.randomBytes(4).toString('hex'), bon: pickupCode(), actor: req.actor.name,
      desc: 'Tafelticket ' + chk.table + ' (' + chk.bonnen.length + ' bon(nen), ' + codenames.length + ' gast(en))',
      room: chk.table, items: null, total: chk.subtotaal, method, omzetElders: 'bestellingen', at: nu()
    };
    for (const deel of geld().bonDelen(sale, vooraf.centen, crypto.randomBytes(4).toString('hex'), pickupCode()))
      opslag.bewaarPosSales(req.supplier.code, require('../../../kern/kassa/bonlade').bonErbij(opslag.posSalesVan(req.supplier.code), deel));
    const tf = (req.supplier.tables || []).find(t => t.name === chk.table);
    if (tf) { tf.status = 'vrij'; geld().tafelVerlaten(req.supplier.code, tf.name); }
    save();
    await vooraf.boek();
    const facturen = [];
    for (const opdracht of factuurOpdrachten)
      facturen.push({ ref: opdracht.ref, ...await factuurVoorLid(opdracht) });
    const open = facturen.find(f => f.factuurOpen !== false);
    logActivity(req.supplier.code, req.actor, 'rekende tafelticket ' + chk.table + ' af: € ' + chk.subtotaal +
      ' (' + chk.bonnen.length + ' bon(nen), ' + method + ')');
    sseToSupplier(req.supplier.code, 'sync', { scope: 'orders' });
    sseToSupplier(req.supplier.code, 'sync', { scope: 'pos' });
    sseToOffice('sync', { scope: 'orders' });
    res.json({ ok: true, sale, table: chk.table, aantalBonnen: chk.bonnen.length,
      subtotaal: chk.subtotaal, gasten: codenames.length, facturen, factuurOpen: !!open,
      ...(vooraf.centen ? { voorafCenten: vooraf.centen, restCenten: Math.round(chk.subtotaal * 100) - vooraf.centen } : {}),
      ...(open ? { waarschuwing: open.waarschuwing } : {}) });
  });
};
