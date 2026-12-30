/* Het kantoor in de Mall: de bestellingen van het eigen merk (RTG is daar zelf de
   verkoper) en de aanvragen waar geen enkele zaak op reageert. */
'use strict';
module.exports = ({ kern }) => {
  const { app, officeAuth, mall, sseToOffice } = kern;
  const beeld = () => ({ ...mall.winkelOrders.voorVerkoper(null), onbeantwoord: mall.mallAanvragen.kantoorbeeld() });

  app.post('/api/office/mall/bestellingen', officeAuth, (req, res) => res.json(beeld()));
  app.post('/api/office/mall/bestelling', officeAuth, (req, res) => {
    const b = req.body || {}, r = mall.winkelOrders.verkoperStap(null, b.id, b.actie, b.reden);
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    if (!r.herhaald) sseToOffice('sync', { scope: 'mall' });
    res.json({ ...r, ...beeld() });
  });
};
