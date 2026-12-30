/* Het kantoor in de Mall: de bestellingen van het eigen merk (RTG is daar zelf de
   verkoper) en de aanvragen waar geen enkele zaak op reageert. */
'use strict';
module.exports = ({ kern }) => {
  const { app, officeAuth, mall, commerce, sseToOffice } = kern;
  const beeld = () => ({ ...mall.winkelOrders.voorVerkoper(null), onbeantwoord: mall.mallAanvragen.kantoorbeeld(), retouren: commerce.retourVanKantoor() });

  app.post('/api/office/mall/bestellingen', officeAuth, (req, res) => res.json(beeld()));
  app.post('/api/office/mall/bestelling', officeAuth, (req, res) => {
    const b = req.body || {}, r = mall.winkelOrders.verkoperStap(null, b.id, b.actie, b.reden);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    if (!r.herhaald) sseToOffice('sync', { scope: 'mall' });
    res.json({ ...r, ...beeld() });
  });

  /* Een retour van het eigen merk: RTG is de verkoper, dus zet het kantoor de
     stappen. Er is niet via RTG Pay betaald; terugbetalen gaat dus ook buitenom. */
  app.post('/api/office/mall/retour', officeAuth, async (req, res) => {
    const b = req.body || {}, id = String(b.id || '').slice(0, 60);
    if (!commerce.retourVanKantoor().some(r => r.id === id)) return res.status(404).json({ error: 'Deze retour is er niet.' });
    const wie = 'Kantoor';
    const r = b.naar === 'terugbetaald' ? await commerce.retourVoerUit({ id, wie, buitenom: true })
      : commerce.retourZet({ id, naar: b.naar, door: 'verkoper', wie, staat: b.staat, uitkomst: b.uitkomst, bedragCenten: b.bedragCenten, reden: b.reden });
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    sseToOffice('sync', { scope: 'mall' });
    res.json({ ...r, ...beeld() });
  });
};
