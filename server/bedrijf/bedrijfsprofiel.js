/* Concern blijft eigenaar. Een werkruimtebeheerder ziet alleen de vestigingen
   die hij bezit of waarop Concern hem actueel het beheerrecht geeft. Beide
   domeinen autoriseren onafhankelijk; het profiel verleent geen rechten. */
'use strict';
module.exports = ({ app, kern, werkPoort }) => {
  const authEenmaal = (req, res, next) => req.session ? next() : kern.auth(req, res, next);
  app.post('/api/bedrijf/bedrijfsprofiel', authEenmaal, (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const sessie = req.session;
    if (!sessie || !sessie.account || !kern.accounts.isActief(sessie.account))
      return res.status(401).json({ error: 'Een actueel persoonlijk RTG-account is vereist.' });
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    if (g.directie || !g.l.rtgKey || g.l.rtgKey !== sessie.key)
      return res.status(403).json({ error: 'Open uw eigen gekoppelde werkruimtelidmaatschap.', recht: 'werkruimte' });
    if (!g.w.entiteitId) return res.json({ ok: true, gekoppeld: false, vestigingen: [],
      uitleg: 'Deze werkruimte is nog niet aan een Concern-entiteit gekoppeld.' });
    const e = kern.concernWerk.entiteitVind(g.w.entiteitId);
    if (!e) return res.status(404).json({ error: 'Geen toegankelijke bedrijfsstructuur gevonden.' });
    const eigenaar = e.eigenaar === sessie.key;
    const zichtbaar = kern.concernWerk.vestigingVanEntiteit(e.id).filter(v => eigenaar ||
      kern.concernWerk.scopeMag(sessie.key, 'werkruimte', { soort: 'vestiging', id: v.id }, { binnen: e.id }).ok === true);
    if (!eigenaar && !zichtbaar.length)
      return res.status(404).json({ error: 'Geen toegankelijke bedrijfsstructuur gevonden.' });
    const vestigingen = zichtbaar.map(v => {
      const beeld = kern.concernWerk.vestigingBeeld(v);
      return { id: beeld.id, naam: beeld.naam, bedrijfsprofiel: beeld.bedrijfsprofiel };
    });
    res.json({ ok: true, gekoppeld: true, werkruimte: g.w.code, inzage: eigenaar ? 'eigenaar' : 'scoped-beheer',
      entiteit: { id: e.id, naam: e.naam }, vestigingen, bevoegdheidsclaim: false,
      uitleg: 'Actuele activiteiten uit Concern. Dit verleent geen extra rechten en activeert geen bedrijfsproces.' });
  });
};
