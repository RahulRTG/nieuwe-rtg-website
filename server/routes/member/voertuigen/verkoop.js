/* Member-voertuigen (deelmodule): de autoshowroom: proefrit, koop, inruil en tekenen.
   Krijgt de gedeelde context een keer bij het opstarten vanuit
   routes/member/voertuigen.js. */
module.exports = (vctx) => {
  const { app, auth, crypto, db, eisAccount, express, findSupplier, geborenVan, leeftijdVan, liveCodename, notifySupplier, save, schoon, sseToOffice, sseToSupplier, salonZichtbaar, ontmoetZet, ontmoetPos, ontmoetKies, ontmoetTeken, ontmoetHier, ontmoetStop, ontmoetSignaalKantoor, ontmoetMijnState, zorgVoor, zorgContact, media, openLijn, gegevensStop, autoverkoopLid } = vctx;
  const { boekingMetRef, boekingenVanZaak, boekingenVoegToe } = vctx.transactiesLid;
/* ================== autoverkoop: de exclusieve showroom ==================
   Leden bekijken de showroom, vragen een proefrit aan, doen een bod (optioneel
   met inruil en concierge-aflevering) en tekenen het digitale koopcontract. */
app.post('/api/verkoop/showroom', auth, (req, res) => {
  res.json({ autos: autoverkoopLid.avShowroom({ zoek: req.body.zoek, brandstof: req.body.brandstof, maxPrijs: req.body.maxPrijs }),
    aanbevolen: autoverkoopLid.avAanbevolen(req.session.key) });
});
app.post('/api/verkoop/proefrit', auth, (req, res) => {
  if (gegevensStop(req, res, 'reservering')) return;
  const r = autoverkoopLid.avProefrit(req.session.key, liveCodename(req.session), String(req.body.supplierCode || ''), String(req.body.autoId || ''), req.body.wens, req.body.idem);
  if (r.error) return res.status(r.status).json({ error: r.error });
  openLijn(findSupplier(req.body.supplierCode), req);
  res.json({ ok: true, deal: r.deal });
});
app.post('/api/verkoop/koop', auth, (req, res) => {
  if (gegevensStop(req, res, 'bestelling')) return;
  const r = autoverkoopLid.avKoop(req.session.key, liveCodename(req.session), String(req.body.supplierCode || ''), String(req.body.autoId || ''),
    { bod: req.body.bod, inruil: req.body.inruil, concierge: req.body.concierge === true, adres: req.body.adres, idem: req.body.idem });
  if (r.error) return res.status(r.status).json({ error: r.error });
  openLijn(findSupplier(req.body.supplierCode), req);
  res.json({ ok: true, deal: r.deal });
});
app.post('/api/verkoop/inruil', auth, (req, res) => {
  if (gegevensStop(req, res, 'reservering')) return;
  const r = autoverkoopLid.avInruil(req.session.key, liveCodename(req.session), String(req.body.supplierCode || ''), String(req.body.autoId || ''), req.body.inruil);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, deal: r.deal });
});
app.post('/api/verkoop/teken', auth, (req, res) => {
  const r = autoverkoopLid.avTeken(req.session.key, String(req.body.ref || ''), req.body.naam);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, status: r.status2 });
});
app.post('/api/verkoop/mijn', auth, (req, res) => {
  res.json({ deals: autoverkoopLid.avMijnDeals(req.session.key) });
});
};
