/* De verkoopafspraak aan de kant van de zaak: lezen wat er geldt, aanvaarden en
   per verkoop zien wat RTG inhield. Alleen voor het management, want het gaat over
   geld en over een verbintenis van de onderneming. */
'use strict';
const matrix = require('../../kern/commercie/commissiematrix');
const { VERKOPER } = require('../../kern/commercie/commissiefactuur');

module.exports = (kern) => {
  const { app, supplierAuth, managerOnly, logActivity } = kern;

  function beeld(code, maand) {
    const { afspraakVan, verkoperVan } = kern.zaakAbonnement.verkoopafspraak;
    const a = afspraakVan(code), verkoper = verkoperVan(code);
    const m = a ? kern.zaakAbonnement.verkoopcommissie.commissieMaand(code, maand) : null; // de volledige lijst: /api/supplier/finance/export
    return { ok: true, versie: matrix.VERSIE, verkoper, tarieven: verkoper ? matrix.MATRIX[verkoper] : null,
      matrix: matrix.MATRIX, voorbeeld: matrix.voorbeeld((a && a.btwProfiel) || 'nl-21'),
      afspraak: a ? { versie: a.versie, at: a.at, door: a.door, land: a.land, btwBekend: !!a.btwProfiel } : null,
      factuur: a ? { gegevens: a.factuurgegevens || null, wachtOp: kern.zaakAbonnement.verkoopcommissie.wachtOp(code),
        lijst: kern.facturatie.voorSupplier(code).gekocht.filter(f => f.verkoperCode === VERKOPER).slice(0, 12)
          .map(f => ({ id: f.id, nummer: f.nummer, datum: f.datum, totaal: f.totaal, credit: f.documentSoort === 'creditnota' })) } : null,
      maand: m ? { ...m, rijen: m.rijen.slice(0, 25) } : null };
  }

  app.post('/api/supplier/verkoopafspraak', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const maand = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.body.maand || '')) ? req.body.maand : null;
    res.json(beeld(req.supplier.code, maand));
  });

  app.post('/api/supplier/verkoopafspraak/aanvaard', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    if (req.body.akkoord !== true) return res.status(400).json({ error: 'Bevestig dat u namens de onderneming akkoord gaat.' });
    const r = kern.zaakAbonnement.verkoopafspraak.aanvaardAfspraak(req.supplier.code,
      { versie: req.body.versie, land: req.body.land, door: req.actor.name, bron: 'zaak' });
    if (r.error) return res.status(r.status).json({ error: r.error, code: r.code });
    if (!r.herhaald) logActivity(req.supplier.code, req.actor, 'aanvaardde de verkoopafspraak ' + r.afspraak.versie);
    res.json(beeld(req.supplier.code));
  });

  app.post('/api/supplier/verkoopafspraak/factuurgegevens', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = kern.zaakAbonnement.verkoopafspraak.zetFactuurgegevens(req.supplier.code, req.body || {}, req.actor.name);
    if (r.error) return res.status(r.status).json({ error: r.error });
    if (!r.herhaald) logActivity(req.supplier.code, req.actor, 'legde de factuurgegevens voor RTG vast');
    res.json(beeld(req.supplier.code));
  });
};
