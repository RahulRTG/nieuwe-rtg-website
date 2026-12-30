/* Domein "member", deelmodule persoonlijk-care: Toren 4, RTG Care (kern/care.js).
   Zorg & welzijn: spa's, wellness en klinieken. Een behandeling boeken bij
   een behandelaar in een tijdslot; het zorgprofiel reist mee en een aparte,
   veilige intake kan uitdrukkelijk (en tijdelijk) met een aanbieder worden
   gedeeld. Betalen loopt via careBetaal (RTG Pay-punten via verdienPunten).
   Afgesplitst uit persoonlijk.js zodat elk deel klein blijft. */
module.exports = (kern) => {
  const {
    app, auth, liveCodename, careOverzicht, careBoek, careBetaal, careAnnuleer, careMijn, careIntakeDeel,
    careIntakeStop, carePakketOverzicht, carePakketBoek, carePakketBetaal, carePakketMijn, gegevensStop,
    vastleggingDeel, vastleggingStop, vastleggingenVan, wachtlijstZet, wachtlijstAf, wachtlijstVan,
    idGeverifieerd
  } = kern;
  const { verdienPunten } = kern.ervaringLid;
  /* Een intake delen met een zorgaanbieder hoort bij de universele bodem
     (SAMENLEVING.md, besluit 4c): open voor een gratis account na een
     paspoortcontrole. Een behandeling BOEKEN blijft een ledenfunctie. */
  const paspoortdeur = require('../../kern/onvervreemdbaar').maakPaspoortdeur({ idGeverifieerd });

  app.post('/api/care', auth, (req, res) => res.json(careOverzicht(req.session.key)));
  app.post('/api/care/boek', auth, (req, res) => {
    if (gegevensStop(req, res, 'reservering')) return;
    const r = careBoek(req.session, liveCodename(req.session), req.body);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/betaal', auth, async (req, res) => {
    const r = await careBetaal(req.session, req.body.ref, verdienPunten);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  // geeft bij een betaalde afspraak ook wat er met het geld gebeurt (kern/care/annuleren.js)
  app.post('/api/care/annuleer', auth, async (req, res) => {
    const r = await careAnnuleer(req.session.key, req.body.ref);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/mijn', auth, (req, res) => res.json(careMijn(req.session.key)));
  // de veilige, aparte intake-deling met een aanbieder (uitdrukkelijk, tijdelijk)
  app.post('/api/care/intake/deel', auth, (req, res) => {
    if (!paspoortdeur(req, res)) return;
    const r = careIntakeDeel(req.session.key, req.body.aanbiederId, req.body.medisch);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/intake/stop', auth, async (req, res) => {
    const r = await careIntakeStop(req.session.key, req.body.id);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  /* De TWEEDE toestemming rond een aanbieder, en met opzet niet dezelfde als de
     intake: hiermee mag de behandelaar iets in uw dossier VASTLEGGEN. De intake
     gaat de andere kant op (u deelt iets met hen). Wie die twee op een
     schakelaar zet, zegt het ene en doet het andere. */
  app.post('/api/care/vastleggen/deel', auth, (req, res) => {
    if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
    const r = vastleggingDeel(req.session.key, req.body.aanbiederId);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/vastleggen/stop', auth, async (req, res) => {
    const r = await vastleggingStop(req.session.key, req.body.id);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/vastleggen/mijn', auth, (req, res) => res.json(vastleggingenVan(req.session.key)));

  /* De wachtlijst: eerder aan de beurt als er iets vrijkomt. Er wordt niets
     voor u ingeboekt -- u krijgt bericht en boekt zelf. */
  app.post('/api/care/wachtlijst', auth, (req, res) => res.json(wachtlijstVan(req.session.key)));
  app.post('/api/care/wachtlijst/zet', auth, (req, res) => {
    if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
    const r = wachtlijstZet(req.session.key, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/wachtlijst/af', auth, (req, res) => {
    const r = wachtlijstAf(req.session.key, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* Herstel- & verblijfpakketten: een behandeling gekoppeld aan een hotelverblijf,
     als een pakket met een prijs. De behandeling boekt gewoon in de agenda. */
  app.post('/api/care/pakketten', auth, (req, res) => res.json(carePakketOverzicht()));
  app.post('/api/care/pakket/boek', auth, (req, res) => {
    if (gegevensStop(req, res, 'reservering')) return;
    const r = carePakketBoek(req.session, liveCodename(req.session), req.body);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/pakket/betaal', auth, async (req, res) => {
    const r = await carePakketBetaal(req.session, req.body.ref, verdienPunten);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/care/pakket/mijn', auth, (req, res) => res.json(carePakketMijn(req.session.key)));
};
