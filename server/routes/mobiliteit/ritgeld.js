/* Domein "mobiliteit" (deelmodule): ANNULEREN, BETALEN EN GELD TERUG, en de
   factuur van zakenritten. Het rekenwerk staat in kern/mobiliteit/ritgeld.js en
   zakenfactuur.js; hier staat alleen wie er mag.

   EEN RIT UIT DE LEDENAPP heeft zijn betaling op de rit en niet op de opdracht.
   Annuleert het lid hem hier, dan gaat dat dus langs de bestaande annulering van
   de rit (eerst het geld terug), en volgt de opdracht daarna. */
module.exports = (kern, { stuur, eigenStop }) => {
  const { app, auth, supplierAuth, managerOnly } = kern;
  const { mobAnnuleer, mobMijn, ritBetaal, ritKostenBetaal } = kern.mobiliteitLid;
  const { dispatchZegAf, ritGeldTerug, ritKostenVervalt, ritKostenInstelling, zakenritOpen, zakenritFactuur } = kern.mobiliteitZaak;
  const naam = req => req.actor && req.actor.name;

  app.post('/api/mob/annuleer', auth, async (req, res) => {
    if (eigenStop(req, res)) return;
    const r = await mobAnnuleer(req.session, req.body || {});
    if (r.code !== 'APP_RIT') return stuur(res, r);
    const rit = await kern.appbrug.annuleerAppRit(req.session, r.appRit, String(req.body.ref), { centen: Number(req.body.centen) || 0 });
    if (rit.error) return stuur(res, rit);
    const bedrag = b => '\u20AC\u00A0' + b.toFixed(2).replace('.', ',');
    res.json({ ok: true, kosten: rit.kosten || 0, kostenUitleg: 'Geannuleerd. ' + (rit.kosten ? 'Dat kostte ' + bedrag(rit.kosten / 100) + ', zoals bij het boeken getoond. ' : '') +
      (rit.terugbetaald ? bedrag(rit.terugbetaald) + ' staat terug op uw RTG-saldo.' : rit.kosten ? '' : 'U betaalt niets.'),
      opdracht: (mobMijn(req.session).ritten || []).find(o => o.ref === String(req.body.ref)) || null });
  });
  app.post('/api/mob/betaal', auth, async (req, res) => {
    if (eigenStop(req, res)) return;
    stuur(res, await ritBetaal(req.session, req.body || {}));
  });

  // een openstaand bedrag voor te laat annuleren of niet komen opdagen
  app.post('/api/mob/ritkosten/betaal', auth, async (req, res) => {
    if (eigenStop(req, res)) return;
    stuur(res, await ritKostenBetaal(req.session, req.body || {}));
  });

  /* ---------------- de vervoerder ---------------- */
  app.post('/api/supplier/mob/ritkosten', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = ritKostenInstelling(req.supplier.code, naam(req), req.body || {});
    stuur(res, r.error ? r : Object.assign(r, { ingehouden: (await kern.appbrug.appRitKosten('rit-kosten-lijst', null, { zaak: req.supplier.code })).lijst }));
  });
  app.post('/api/supplier/mob/ritkosten/vervalt', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const body = req.body || {};
    // een rit uit de ledenapp is vooraf betaald; daar is het bedrag ingehouden
    const app = await kern.appbrug.appRitKosten('rit-kosten-terug', body.ref, { zaak: req.supplier.code, reden: body.reden });
    stuur(res, app.status === 404 ? await ritKostenVervalt(req.supplier.code, naam(req), body) : app);
  });
  app.post('/api/supplier/mob/zegaf', supplierAuth, (req, res) => {
    stuur(res, dispatchZegAf(req.supplier.code, naam(req), req.body || {}));
  });
  app.post('/api/supplier/mob/terugbetaal', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return; // geld teruggeven is een besluit van de leiding
    stuur(res, await ritGeldTerug(req.supplier.code, naam(req), req.body || {}));
  });
  app.post('/api/supplier/mob/rekening', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    stuur(res, zakenritOpen(req.supplier.code));
  });
  app.post('/api/supplier/mob/rekening/factuur', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    stuur(res, await zakenritFactuur(req.supplier.code, naam(req), req.body || {},
      () => req.zaakAuthority({ manager: true })));
  });
};
