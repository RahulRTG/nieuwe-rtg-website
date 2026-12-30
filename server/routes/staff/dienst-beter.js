/* Staff (deelmodule van ./dienst.js): je weer beter melden. */
module.exports = (actx) => {
  const { app, db, logActivity, notifySupplier, save, schoon, sseToSupplier, supplierAuth, payrollOS } = actx;
  const dienstOpslag = require('../../kern/dienst-opslag')({ db });

/* IK BEN WEER BETER. De ziekmelding had een begin en geen einde: de route
   hierboven zet `tot: null`, en niets kon dat ooit vullen. Voor de loonrun
   bleef iemand daardoor elke volgende maand ziek. De medewerker sluit zijn
   eigen melding; `laatsteDag` is de laatste dag dat hij ziek was (standaard
   gisteren, of vandaag als hij zich vandaag pas meldde). */
app.post('/api/staff/leave/beter', supplierAuth, (req, res) => {
  if (!req.actor.staffId) return res.status(403).json({ error: 'Alleen met een persoonlijke login.' });
  const lijst = dienstOpslag.verlof(req.supplier.code);
  const open = lijst.find(v => v.staffId === req.actor.staffId && v.soort === 'ziek' && !v.tot);
  if (!open) return res.status(404).json({ error: 'Je staat niet ziek gemeld.' });
  const vandaag = require('../../kern/tijdzone').datumIn();
  const gisteren = new Date(Date.parse(vandaag + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
  let tot = schoon(req.body.laatsteDag, 10) || (open.van < vandaag ? gisteren : vandaag);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tot) || tot < open.van || tot > vandaag)
    return res.status(400).json({ error: 'De laatste ziektedag ligt tussen ' + open.van + ' en vandaag.' });
  if (payrollOS && payrollOS.verzuim) {
    const v = payrollOS.verzuim.sluit(req.supplier.code, req.actor.staffId, tot, req.actor.name);
    // 404 = de loonlaag kende deze melding niet (van voor de koppeling); dan sluit alleen het rooster
    if (v && v.error && v.status !== 404) return res.status(v.status || 400).json({ error: v.error });
  }
  open.tot = tot; open.status = 'hersteld'; open.hersteldAt = new Date().toISOString();
  dienstOpslag.zetVerlof(req.supplier.code, lijst);
  save();
  logActivity(req.supplier.code, req.actor, 'meldde zich beter', 'afwezig');
  notifySupplier(req.supplier.code, { icon: 'zorg', title: 'Beter gemeld', body: req.actor.name + ' is weer beter (laatste ziektedag ' + tot + ').',
    beperkt: 'afwezig', alleenVoor: { staffId: req.actor.staffId } });
  sseToSupplier(req.supplier.code, 'sync', { scope: 'verlof' }, { staffId: req.actor.staffId });
  res.json({ ok: true, entry: open });
});
};
