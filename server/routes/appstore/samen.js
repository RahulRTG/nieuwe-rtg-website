'use strict';

/* De bevestiging en eigen uitgang zijn van RTG, nooit een brugmethode die
   derdencode kan aanroepen. Kantoorberoep vraagt een echte persoonsinlog. */
module.exports = ({ app, auth, officeAuth, appstore }) => {
  const antwoord = (res, r) => res.status(r.status || 200).json(r);
  /* mutatie: idempotent -- alleen het onveranderlijke eigen voorstel bevestigen */
  app.post('/api/appstore/samen/publiceer', auth, (req, res) => antwoord(res, req.session.tier === 'guest'
    ? { status: 403, error: 'Dit vraagt een actief ledenrecht.' }
    : appstore.samen.publiceer(req.session.key, req.body.sleutel, req.body.id)));
  /* mutatie: idempotent -- een geannuleerd eigen voorstel blijft afwezig */
  app.post('/api/appstore/samen/annuleer', auth, (req, res) => antwoord(res, appstore.samen.annuleer(req.session.key, req.body.sleutel, req.body.id)));
  /* mutatie: idempotent -- alleen eigen inhoud, ook na toegangsverlies */
  app.post('/api/appstore/samen/mijn', auth, (req, res) => antwoord(res, appstore.samen.mijn(req.session.key, req.body.sleutel)));
  /* mutatie: idempotent -- gewiste eigen inhoud blijft gewist */
  app.post('/api/appstore/samen/wis', auth, (req, res) => antwoord(res, appstore.samen.wis(req.session.key, req.body.sleutel, req.body.id)));
  /* mutatie: nietHerhaalbaar -- bezwaar tegen de gelezen besluitrevisie */
  app.post('/api/appstore/samen/bezwaar', auth, (req, res) => antwoord(res, appstore.samen.bezwaar(req.session.key, req.body.sleutel, req.body)));
  /* mutatie: idempotent -- alleen open meldingen en bezwaren, achter de kantoorpoort */
  app.post('/api/appstore/kantoor/samen', officeAuth, (req, res) => {
    if (!req.officeKey) return antwoord(res, { status: 403, error: 'Log in als kantoormedewerker op naam.' });
    const apps = Object.values(appstore.S().apps).filter(a => a.samen && (a.samen.meldingen.some(m => m.stand === 'open') || a.samen.bijdragen.some(b => b.bezwaar?.stand === 'open')));
    res.json({ apps: apps.map(a => ({ sleutel: a.sleutel, naam: a.naam, ...appstore.samen.beheer(a.org, a.sleutel) })) });
  });
  /* mutatie: nietHerhaalbaar -- onafhankelijke menselijke herbeoordeling */
  app.post('/api/appstore/kantoor/samen/besluit', officeAuth, (req, res) => {
    const a = appstore.app(req.body.sleutel);
    if (!a || !req.officeKey) return antwoord(res, { status: 403, error: 'Dit vraagt een kantoormedewerker op naam en een bestaande app.' });
    antwoord(res, appstore.samen.besluit(a.org, req.officeKey, a.sleutel, req.body));
  });
};
