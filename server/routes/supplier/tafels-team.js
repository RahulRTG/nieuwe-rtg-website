/* Supplier-submodule "tafels-team": Tafels en team: tafelstatussen en -beheer, de team-buzz, de security-knop
   en verlofbesluiten.
   Verbatim afgesplitst uit routes/supplier.js; alleen de routes, de helpers
   komen via het kern-object binnen. */
const { coord } = require('../../kern/util');
const logboekzicht = require('../../kern/leverancier/logboekzicht');
module.exports = (kern) => {
  const { TABLE_STATUSES, accounts, app, broadcastSync, crypto, db, logActivity, managerOnly,
          notifySupplier, payrollOS, save, sseClients, sseSend, sseToOffice, sseToSupplier, supplierAuth } = kern;



app.post('/api/supplier/table/status', supplierAuth, async (req, res) => {
  const t = (req.supplier.tables || []).find(x => x.id === req.body.id);
  if (!t) return res.status(404).json({ error: 'Tafel niet gevonden.' });
  const status = String(req.body.status || '');
  if (!TABLE_STATUSES.includes(status)) return res.status(400).json({ error: 'Onbekende status.' });
  t.status = status;
  // met de hand vrij: wie er zat is weg, en wat hij vooraf betaalde gaat terug (kern/ervaring/tafel-verrekenen.js)
  const geld = kern.reserveringUitzondering?.geld, weg = ['vrij', 'dicht'].includes(status) && geld ? geld.tafelVerlaten(req.supplier.code, t.name) : [];
  save();
  logActivity(req.supplier.code, req.actor, 'zette ' + t.name + ' op "' + status + '"');
  broadcastSync(['rtg', 'lifestyle', 'business'], 'orders');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'tables' });
  for (const id of weg) await geld.rondGeldAf(id);
  res.json({ ok: true, tables: req.supplier.tables });
});

app.post('/api/supplier/table/add', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const name = String(req.body.name || '').trim().slice(0, 40);
  const seats = Math.min(20, Math.max(1, parseInt(req.body.seats, 10) || 2));
  if (!name) return res.status(400).json({ error: 'Geef de tafel een naam.' });
  req.supplier.tables = req.supplier.tables || [];
  req.supplier.tables.push({ id: crypto.randomBytes(3).toString('hex'), name, seats, status: 'vrij' });
  save();
  logActivity(req.supplier.code, req.actor, 'voegde ' + name + ' toe (' + seats + ' pers.)');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'tables' });
  res.json({ ok: true, tables: req.supplier.tables });
});

app.post('/api/supplier/table/remove', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const i = (req.supplier.tables || []).findIndex(x => x.id === req.body.id);
  if (i >= 0) {
    logActivity(req.supplier.code, req.actor, 'verwijderde ' + req.supplier.tables[i].name);
    req.supplier.tables.splice(i, 1);
    save();
    sseToSupplier(req.supplier.code, 'sync', { scope: 'tables' });
  }
  res.json({ ok: true, tables: req.supplier.tables || [] });
});

app.post('/api/supplier/team/buzz', supplierAuth, (req, res) => {
  const all = req.body.all === true;
  const target = req.body.staffId == null ? null : Number(req.body.staffId);
  let name = 'Beheer';
  if (!all && target != null) {
    const st = accounts.getStaffById(target);
    if (!st || String(st.supplier_code).toUpperCase() !== req.supplier.code) return res.status(404).json({ error: 'Teamlid niet gevonden.' });
    name = st.name;
  }
  let reached = 0;
  for (const c of sseClients) {
    if (c.sup !== req.supplier.code) continue;
    if (all) {
      // iedereen behalve de oproeper zelf
      if (c.staffId === (req.actor.staffId != null ? req.actor.staffId : null)) continue;
      sseSend(c.res, 'buzz', { from: req.actor.name, all: true }); reached++;
    } else if (target == null ? c.staffId == null : c.staffId === target) {
      sseSend(c.res, 'buzz', { from: req.actor.name }); reached++;
    }
  }
  logActivity(req.supplier.code, req.actor, all ? 'riep het hele team op (tril)' : 'riep ' + name + ' op (tril)');
  /* Geen aantal toestellen: dat is een online-stip (besluit C1). Een manager
     hoort hooguit OF iemand het kreeg (ja/nee); een ander niets. */
  res.json(Object.assign({ ok: true, name: all ? 'het hele team' : name },
    logboekzicht.magKlokZien(req.actor) ? { reached: reached > 0 } : {}));
});

app.post('/api/supplier/security', supplierAuth, (req, res) => {
  const lat = coord(req.body.lat, 90), lng = coord(req.body.lng, 180);
  const loc = (Number.isFinite(lat) && Number.isFinite(lng)) ? { lat, lng }
    : (req.supplier.loc ? { lat: req.supplier.loc.lat, lng: req.supplier.loc.lng } : null);
  const alarm = {
    from: req.actor.name,
    company: req.supplier.name,
    note: String(req.body.note || '').trim().slice(0, 140),
    loc, label: req.supplier.loc ? req.supplier.loc.label : null,
    at: new Date().toISOString()
  };
  logActivity(req.supplier.code, req.actor, 'SECURITY-ALARM' + (alarm.note ? ': ' + alarm.note : '') + (loc ? ' (locatie gedeeld)' : ''));
  notifySupplier(req.supplier.code, { icon: 'megafoon', title: 'NOODOPROEP ' + req.actor.name, body: (alarm.note || 'Directe assistentie nodig.') + (alarm.label ? ' Locatie: ' + alarm.label : '') });
  for (const c of sseClients) if (c.sup === req.supplier.code) sseSend(c.res, 'alarm', alarm);
  sseToOffice('notify', { icon: 'megafoon', title: 'Noodoproep bij ' + req.supplier.name, body: req.actor.name + (alarm.note ? ': ' + alarm.note : ' vraagt directe assistentie.') + (loc ? ' Locatie: ' + (alarm.label || lat.toFixed ? loc.lat.toFixed(4) + ', ' + loc.lng.toFixed(4) : '') : '') });
  res.json({ ok: true, alarm });
});

app.post('/api/supplier/leave/decide', supplierAuth, (req, res) => {
  if (!req.actor.manager) return res.status(403).json({ error: 'Alleen voor management.' });
  const v = (db.data.verlof[req.supplier.code] || []).find(x => x.id === req.body.id);
  if (!v) return res.status(404).json({ error: 'Aanvraag niet gevonden.' });
  if (v.status !== 'nieuw') return res.status(409).json({ error: 'Deze aanvraag is al behandeld.' });
  v.status = req.body.action === 'goedkeuren' ? 'goedgekeurd' : 'afgewezen';
  v.decidedBy = req.actor.name;
  /* PAS NU NAAR DE VERZUIMLAAG. De aanvraag (staff/dienst.js) meldde verlof
     vroeger meteen als vakantie, ook als het daarna werd afgewezen. Nu krijgt
     de payroll alleen goedgekeurd verlof te zien. Een ziekmelding komt hier
     niet langs (die heeft status 'gemeld' en is geen aanvraag). */
  if (v.status === 'goedgekeurd' && v.soort === 'verlof' && payrollOS && payrollOS.verzuim) {
    const m = payrollOS.verzuim.meld(req.supplier.code, v.staffId, { soort: 'vakantie', van: v.van, tot: v.tot }, req.actor.name);
    if (m && m.error) console.error('[verzuim] goedgekeurd verlof niet vastgelegd:', m.error, m.bezwaren || '');
  }
  notifySupplier.medewerkers(req.supplier.code, [[v.staffId, { icon: 'agenda', title: v.status === 'goedgekeurd' ? 'Verlof goedgekeurd' : 'Verlof afgewezen',
    body: v.van + ' t/m ' + v.tot + (v.status === 'goedgekeurd' ? '. U bent dan vrij.' : '. Overleg met ' + req.actor.name + ' over andere dagen.') }]], () => {});
  save();
  // besluit B1: de manager en wie het betreft (op zijn staffId), geen collega
  logActivity(req.supplier.code, { name: req.actor.name, staffId: v.staffId }, (v.status === 'goedgekeurd' ? 'keurde verlof goed van ' : 'wees verlof af van ') + v.name, 'afwezig');
  sseToSupplier(req.supplier.code, 'sync', { scope: 'verlof' }, { staffId: v.staffId }); // B1: manager en wie het betreft
  res.json({ ok: true, entry: v });
});

/* HET LOGBOEK VAN DE ZAAK -- geschreven sinds jaar en dag, tot nu toe door
   niemand te lezen.

   logActivity() (opzet/leverancierpoort.js) schrijft elke handeling van een
   medewerker naar db.data.supplierActivity[code] en stuurt er zelfs een
   sync-signaal met scope 'team' achteraan. Er was alleen geen enkele route die
   die bak teruggaf: niet aan de zaak, niet aan het kantoor. Een spoor dat
   nergens uitkomt is geen spoor.

   Gevonden door scripts/zaakliveproef.js, storing 6: "wie zette deze zaak
   online?" was na afloop niet te beantwoorden, terwijl het antwoord al die tijd
   in de opslag stond.

   MANAGER-ONLY, en dat is geen voorzichtigheid maar dezelfde regel als bij
   /api/supplier/finance: het logboek zet handelingen op NAAM van collega's, en
   dat is personeelsinformatie. De zaak leest hier uitsluitend haar EIGEN bak --
   de code komt uit de sessie en nooit uit het lichaam. */
app.post('/api/supplier/activity', supplierAuth, (req, res) => {
  if (!managerOnly(req, res)) return;
  const lijst = (db.data.supplierActivity && db.data.supplierActivity[req.supplier.code]) || [];
  /* Onzin valt terug op de standaard en niet op de ondergrens. `Math.max(n, 1)`
     alleen gaf bij `aantal: -3` precies EEN regel terug -- een antwoord dat
     eruitziet alsof er bijna niets gebeurd is, terwijl er niets mis was met de
     zaak maar met het verzoek. Gevonden door test/supplier-activity.test.js
     toets 4. Boven de bovengrens knippen we wel, want daar is de bedoeling
     duidelijk: de aanroeper wil zoveel mogelijk. */
  const gevraagd = Number(req.body && req.body.aantal);
  const n = Number.isFinite(gevraagd) && gevraagd >= 1 ? Math.min(gevraagd, 80) : 40;
  // managerOnly hierboven laat alles door; toch dezelfde bron als /state, zodat er een regel is
  const zicht = logboekzicht.logboekVoor(lijst, req.actor, n);
  res.json({ ok: true, activity: zicht.regels, totaal: zicht.totaal });
});

};
