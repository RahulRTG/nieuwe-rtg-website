/* Supplier-werving (deelmodule): vacatures plaatsen, wijzigen, sluiten en weghalen.
   Afgesplitst van ./sollicitaties.js. Gaat een vacature dicht, dan horen de openstaande
   sollicitanten het (kern/sollicitatiestand.js), langs dezelfde weg als een besluit. */
'use strict';
const { vulVacature } = require('./vacature');
const { vacatureDicht } = require('../../../kern/sollicitatiestand');
module.exports = (kern, werving) => {
  const { VAC_SOORTEN, app, crypto, logActivity, managerOnly, save, sseToSupplier, supplierAuth } = kern;
  const { notifyApplicant } = kern.werkZaak;
  const nu = () => new Date().toISOString();
  const dicht = (zaak, vac, weg) => vacatureDicht(werving.sollicitatiesVan(zaak.code), vac, { weg, at: nu(),
    meld: (a, bericht) => notifyApplicant(a, zaak, { bericht: { ...bericht, tekst: zaak.name + ': ' + bericht.tekst } }) });

app.post('/api/supplier/vacature', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const b = req.body || {};
  // Eerst keuren: een geweigerd formulier mag ook geen lege lijst opslaan.
  const list = werving.vacaturesVan(req.supplier.code);
  const bestaand = b.id ? list.find(v => v.id === b.id) : null;
  if (!bestaand && list.length >= 40) return res.status(409).json({ error: 'U heeft 40 vacatures. Haal er eerst een weg.' });
  const vac = bestaand || { id: crypto.randomBytes(4).toString('hex'), at: nu() };
  const wasOpen = !!(bestaand && bestaand.open);
  const ingevuld = vulVacature(vac, b, VAC_SOORTEN);
  if (ingevuld.error) return res.status(400).json({ error: ingevuld.error });
  if (!bestaand) { list.unshift(vac); }
  werving.zetVacatures(req.supplier.code, list);
  const gemeld = wasOpen && !vac.open ? dicht(req.supplier, vac, false) : 0;
  save();
  logActivity(req.supplier.code, req.actor, (bestaand ? 'wijzigde de vacature ' : 'plaatste een vacature ') + ingevuld.func);
  sseToSupplier(req.supplier.code, 'sync', { scope: 'team' });
  res.json({ ok: true, gemeld, vacatures: werving.vacaturesVan(req.supplier.code).slice(0, 40) });
});

app.post('/api/supplier/vacature/verwijder', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const list = werving.vacaturesVan(req.supplier.code);
  const i = list.findIndex(v => v.id === req.body.id);
  if (i < 0) return res.status(404).json({ error: 'Vacature niet gevonden.' });
  const vac = list[i], schakelt = req.body.action === 'sluit' || req.body.action === 'open';
  if (schakelt) { vac.open = req.body.action === 'open'; }
  else { list.splice(i, 1); }
  const gemeld = schakelt && vac.open ? 0 : dicht(req.supplier, vac, !schakelt);
  save();
  sseToSupplier(req.supplier.code, 'sync', { scope: 'team' });
  res.json({ ok: true, gemeld, vacatures: list.slice(0, 40) });
});
};
