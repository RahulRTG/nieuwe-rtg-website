/* Payroll OS, routes (deelbestand): IEMAND ANDERS TEKENT VOOR DE ZAAK.

   De enige manager staat zelf in de loonrun. Wie er dan mag tekenen en waarom staat in
   kern/payroll/vervangtekenaar.js; hier staan de drie deuren daarnaartoe: de zaak wijst
   aan, de eigenaar of accountant opent met zijn code, en RTG tekent op naam. */
'use strict';

module.exports = (kern, { antwoord, tekenaar, invoer }) => {
  const { app, auth, supplierAuth, managerOnly, naamAuth, payrollOS, schoon, findSupplier, notifySupplier, sseToOffice, codenaamVan, meldKantoor } = kern;
  const seinKantoor = () => { try { sseToOffice('sync', { scope: 'payroll' }); } catch (e) { /* de stand staat op de run */ } };
  const lidVan = (req) => (req.session && req.session.account ? req.session.account.id : null);

  /* De zaak wijst iemand aan of trekt dat in. Bij RTG hoort het bedrag dat op het
     scherm stond; klopt dat niet meer, dan wordt er niets gevraagd. */
  app.post('/api/supplier/payroll/vervanger', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const b = req.body || {}, r = payrollOS.run.haal(String(b.runId || ''));
    if (!r || r.code !== req.supplier.code) return res.status(404).json({ error: 'Deze loonrun kennen we niet.' });
    const uit = b.intrekken === true ? payrollOS.vervanger.trekAanwijzingIn(r)
      : payrollOS.vervanger.wijsAan(r, { soort: String(b.soort || ''), akkoordCenten: b.akkoordCenten, door: req.actor.name,
        staffId: req.actor.staffId, profiel: invoer.dienstBtw(req.supplier) });
    if (uit.ok && !uit.herhaald) seinKantoor();
    // RTG moet tekenen: dat bericht blijft staan tot een medewerker het leest
    if (uit.ok && !uit.herhaald && !b.intrekken && r.vervanger && r.vervanger.soort === 'rtg')
      meldKantoor({ icon: 'cijfers', title: 'Loonrun wacht op uw handtekening', link: '/apps/payroll.html',
        body: r.zaak + ' vraagt RTG om de loonrun van ' + r.periode + ' te tekenen. Open Payroll OS en kies de zaak.' });
    antwoord(res, uit);
  });

  /* De eigenaar of accountant: eerst lezen, dan tekenen of terugsturen. De code gaat
     elke keer mee; er blijft geen toegang achter op zijn account. */
  const metLid = (fn) => (req, res) => {
    const lid = lidVan(req);
    if (!lid) return res.status(403).json({ error: 'Meld u aan met uw eigen RTG-account.' });
    return fn(req, res, lid, schoon((req.body || {}).code, 80));
  };
  app.post('/api/member/loonrun/open', auth, metLid((req, res, lid, code) => {
    const g = payrollOS.vervanger.loonrunMetCode(code, lid);
    antwoord(res, g.error ? g : { ok: true, run: payrollOS.vervanger.leesbeeld(g.r, payrollOS.controles.van(g.r.id)) });
  }));
  app.post('/api/member/loonrun/teken', auth, metLid(async (req, res, lid, code) => {
    const b = req.body || {}, door = codenaamVan(req.session.key);
    const terug = b.terug === true;
    const u = terug ? payrollOS.vervanger.stuurTerugMetCode({ code, lid, door, reden: schoon(b.reden, 300) })
      : await payrollOS.vervanger.tekenMetCode({ code, lid, door });
    if (u.error) return antwoord(res, u);
    const wie = u.run.vervanger.soort === 'eigenaar' ? 'De eigenaar' : 'Uw accountant';
    notifySupplier(u.run.code, { icon: 'cijfers', title: terug ? 'Loonrun teruggestuurd' : 'Loonrun getekend', alleenVoor: { staffId: null },
      body: wie + (terug ? ' heeft de loonrun van ' + u.run.periode + ' teruggestuurd naar het loonkantoor.' : ' heeft de loonrun van ' + u.run.periode + ' getekend.') });
    seinKantoor();
    res.json({ ok: true, getekend: !terug, periode: u.run.periode });
  }));

  /* RTG tekent namens de zaak, op naam. Daarna moet een ander nog als administrateur. */
  app.post('/api/office/payroll/run/namens', naamAuth, async (req, res) => {
    const runId = String((req.body || {}).runId || ''), r = payrollOS.run.haal(runId), zaak = r && findSupplier(r.code);
    const m = /^user-(\d+)$/.exec(String(req.kantoorKey || req.officeKey || ''));
    const u = await payrollOS.vervanger.tekenAlsRtg(runId, { door: tekenaar(req), lid: m ? Number(m[1]) : null,
      facturatie: kern.facturatie, zaaknaam: zaak && zaak.name });
    if (u.ok) notifySupplier(r.code, { icon: 'cijfers', title: 'Loonrun getekend door RTG', alleenVoor: { staffId: null },
      body: 'RTG heeft de loonrun van ' + r.periode + ' namens uw zaak getekend.' + (u.factuur ? ' De factuur staat bij uw facturen.' : '') });
    antwoord(res, u);
  });
};
