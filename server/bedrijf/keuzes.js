/* RTG Werk OS (deellaag): DE KEUZELIJST achter elk formulier dat naar iets bestaands wijst.

   Formulieren vroegen om een "Taak-id" of "Ticket-id" dat geen scherm toonde. Deze route
   geeft per soort de naam erbij, uit het OBJECTREGISTER (../kern/werkcommand/register.js).
   Daar zit de grens al in: een soort waar dit lid het recht niet voor heeft, staat niet in
   zijn register. Hier komt dus geen eigen rechtenregel bij, en geen tweede lijst soorten.

   EEN UITZONDERING: 'vertrokken'. IT rondt een uitdiensttreding af zonder het recht op
   mensen; die ziet hier alleen wie uit dienst is, precies wat /uitdienst hem al toont. */
'use strict';
const { maakWerkRegister } = require('../kern/werkcommand/register');

const HOOGSTENS = 300;

module.exports = (sctx) => {
  const { app, db, schoon, werkPoort } = sctx;

  function vertrokken(g) {
    return Object.values(g.w.leden || {}).filter(l => l.status === 'uit dienst')
      .map(l => ({ id: l.id, titel: l.naam, sub: 'laatste dag ' + l.laatsteDag, at: l.uitAt }));
  }
  function uitRegister(g, type) {
    const register = maakWerkRegister(g.w.code, g.rechten);
    const soort = register.OP_TYPE.get(type);
    if (!soort) return null;
    return register.rijen(db, soort).filter(r => type !== 'lid' || r.status === 'actief').map(r => {
      const k = register.kort(soort, r);
      return { id: k.id, titel: k.titel, sub: k.sub, at: r.at };
    });
  }

  app.post('/api/bedrijf/keuzes', (req, res) => {
    const g = werkPoort(req, res); if (!g) return;
    const type = schoon(req.body.type, 30);
    const alle = type === 'vertrokken' ? (g.rechten.includes('it') ? vertrokken(g) : null) : uitRegister(g, type);
    if (!alle) return res.status(404).json({ error: 'Die soort staat niet in uw register.' });
    alle.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    res.json({ ok: true, type, aantal: alle.length, meer: Math.max(0, alle.length - HOOGSTENS),
      keuzes: alle.slice(0, HOOGSTENS).map(({ id, titel, sub }) => ({ id, titel, sub })) });
  });
};
