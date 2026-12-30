/* Domein "mobiliteit" (deelmodule): ANNULEREN, BETALEN EN GELD TERUG, en de
   factuur van zakenritten. Het rekenwerk staat in kern/mobiliteit/ritgeld.js en
   zakenfactuur.js; hier staat alleen wie er mag.

   EEN RIT UIT DE LEDENAPP heeft zijn betaling op de rit en niet op de opdracht.
   Annuleert het lid hem hier, dan gaat dat dus langs de bestaande annulering van
   de rit (eerst het geld terug), en volgt de opdracht daarna. */
module.exports = (kern, { stuur, eigenStop }) => {
  const { app, auth, supplierAuth, managerOnly } = kern;
  const { mobAnnuleer, mobMijn, ritBetaal } = kern.mobiliteitLid;
  const { dispatchZegAf, ritGeldTerug, zakenritOpen, zakenritFactuur } = kern.mobiliteitZaak;
  const naam = req => req.actor && req.actor.name;

  app.post('/api/mob/annuleer', auth, async (req, res) => {
    if (eigenStop(req, res)) return;
    const r = mobAnnuleer(req.session, req.body || {});
    if (r.code !== 'APP_RIT') return stuur(res, r);
    const rit = await kern.ervaringLid.annuleerItem(req.session, 'ride', r.appRit);
    if (rit.error) return stuur(res, rit);
    kern.appbrug.standDoor({ opdrachtRef: String(req.body.ref) }, 'geweigerd');
    res.json({ ok: true, kosten: 0, kostenUitleg: rit.terugbetaald ? 'Geannuleerd. Uw betaling is teruggedraaid.' : 'Geen annuleringskosten.',
      opdracht: (mobMijn(req.session).ritten || []).find(o => o.ref === String(req.body.ref)) || null });
  });
  app.post('/api/mob/betaal', auth, async (req, res) => {
    if (eigenStop(req, res)) return;
    stuur(res, await ritBetaal(req.session, req.body || {}));
  });

  /* ---------------- de vervoerder ---------------- */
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
