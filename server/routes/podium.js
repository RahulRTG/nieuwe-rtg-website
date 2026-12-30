/* Domein "podium": RTG Podium, het eigen live-kanaal. Ledenkant (kanalen zien,
   kijken, chatten, cadeautjes en abonnementen via RTG Pay) achter de gewone
   leden-inlog; de goedkeuring van nieuwe kanalen en de meldingen achter de
   kantoor-inlog, want een mens beslist wie mag uitzenden. */
module.exports = (kern) => {
  const { app, auth, officeAuth, podiumKanalen, podiumKanaalMaak, podiumKanaalZet, podiumMijn,
    podiumLiveZet, podiumKijk, podiumWeg, podiumSignaal, podiumChatStuur, podiumCadeau,
    podiumAbonneer, podiumBlokkeer, podiumMeld, podiumOfficeLijst, podiumOfficeBeslis,
    podiumKaartje, podiumNodig, podiumWaarZet, podiumKoop, podiumNodigAf, podiumEvenementZet, podiumEvenementAf, podiumKaartjeTerug } = kern;
  /* Bij een weigering gaat er meer mee dan de tekst: `mag` (mag ik in deze
     wereld), `kaartje` (het ligt aan een kaartje en niet aan de deur) en de
     zonelijst. Zonder die velden moet het scherm de reden uit de zin raden, en
     dan staat dezelfde regel op twee plekken. */
  const stuur = (res, r) => r.error
    ? res.status(r.status || 400).json({ error: r.error, mag: r.mag, kaartje: r.kaartje, zone: r.zone, zones: r.zones })
    : res.json(r);
  const geenGast = (req, res) => {
    /* Een gratis account is een lid zonder betaalde pas. De zone bepaalt daarna
       zelf welke deur geldt; alleen de anonieme gastpersona blijft buiten. */
    if (req.session.tier === 'guest' && !req.session.account) { res.status(403).json({ error: 'Het Podium is voor accounts.' }); return true; }
    return false;
  };

  /* De zaal van EEN ZONE. Het Podium is geen lijst meer maar een aantal
     werelden op dezelfde motor (kern/podium/zones.js): open, creator, events,
     besloten, 18+ -- elk met een eigen deur, een eigen index en een eigen
     wachtrij bij het kantoor. Zonder zone krijgt u de open wereld. */
  app.post('/api/podium/kanalen', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumKanalen(req.session.key, String((req.body || {}).zone || '')));
  });
  app.post('/api/podium/mijn', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumMijn(req.session.key));
  });
  // een kanaal aanmelden; open pas na goedkeuring door RTG-kantoor
  app.post('/api/podium/kanaal/aanmeld', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumKanaalMaak(req.session.key, req.body || {}));
  });
  app.post('/api/podium/kanaal/zet', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumKanaalZet(req.session.key, req.body || {}));
  });
  // live aan/uit (alleen een goedgekeurd kanaal)
  app.post('/api/podium/live', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumLiveZet(req.session.key, req.body.aan === true, req.body));
  });
  // meekijken, weggaan en het WebRTC-doorgeefluik
  app.post('/api/podium/kijk', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumKijk(req.session.key, String(req.body.id || '')));
  });
  app.post('/api/podium/weg', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumWeg(req.session.key, String(req.body.id || '')));
  });
  app.post('/api/podium/signaal', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumSignaal(req.session.key, String(req.body.id || ''), req.body.doelKey, String(req.body.kind || ''), req.body.payload));
  });
  // de kanaalchat, cadeautjes en het maandabonnement (RTG Pay, idempotent)
  app.post('/api/podium/chat', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumChatStuur(req.session.key, String(req.body.id || ''), req.body.tekst, req.body.idem));
  });
  app.post('/api/podium/cadeau', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumCadeau(req.session.key, String(req.body.id || ''), String(req.body.cadeau || ''), req.body.idem));
  });
  app.post('/api/podium/abonneer', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumAbonneer(req.session.key, String(req.body.id || ''), req.body.idem));
  });
  /* Een kaartje voor een evenement: eenmalig, via RTG Pay, en het loopt vanzelf
     af. Geen abonnement dat doorloopt -- dat is een andere knop in een andere
     zone, en dat verschil hoort te blijven bestaan. */
  app.post('/api/podium/kaartje', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumKaartje(req.session.key, String(req.body.id || ''), req.body.idem));
  });
  /* De kraam van de verkoopwereld: de maker legt productkaarten klaar, een
     kijker rekent tijdens de uitzending af. Zelfde RTG Pay-route als een cadeau
     en een kaartje -- er is hier geen tweede betaalweg. */
  app.post('/api/podium/waar', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumWaarZet(req.session.key, req.body || {}));
  });
  app.post('/api/podium/koop', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumKoop(req.session.key, String(req.body.id || ''), String(req.body.waarId || ''), req.body.idem));
  });
  // uitnodigen voor een besloten kanaal (alleen de maker, op codenaam)
  app.post('/api/podium/nodig', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumNodig(req.session.key, String(req.body.id || ''), req.body.codenaam, req.body.aan !== false));
  });

  app.post('/api/podium/nodig/af', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumNodigAf(req.session.key, String(req.body.id || '')));
  });
  /* Het evenement: de maker plant het en last het af (dan gaat het geld terug); een
     koper vraagt zijn geld terug als het niet doorging (kern/podium/evenement.js). */
  app.post('/api/podium/evenement/zet', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumEvenementZet(req.session.key, req.body || {}));
  });
  app.post('/api/podium/evenement/af', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumEvenementAf(req.session.key));
  });
  app.post('/api/podium/kaartje/terug', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, await podiumKaartjeTerug(req.session.key, String(req.body.kaartje || '')));
  });

  // veiligheid in de zaal: de maker blokkeert, iedereen kan melden
  app.post('/api/podium/blokkeer', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumBlokkeer(req.session.key, String(req.body.id || ''), req.body.key, req.body.aan !== false));
  });
  app.post('/api/podium/meld', auth, (req, res) => {
    if (geenGast(req, res)) return;
    stuur(res, podiumMeld(req.session.key, String(req.body.id || ''), req.body.reden));
  });

  // de kantoorkant: wachtende kanalen goedkeuren of weigeren, meldingen zien
  /* De kantoorkant kijkt PER ZONE. Een 18+-aanmelding en een schoolstream
     horen niet in dezelfde rij: ze vragen een ander oordeel. Zonder zone komt
     alles, zoals het kantoor het altijd kreeg. */
  app.post('/api/office/podium', officeAuth, (req, res) => {
    res.json(podiumOfficeLijst(String((req.body || {}).zone || '')));
  });
  app.post('/api/office/podium/beslis', officeAuth, (req, res) => {
    stuur(res, podiumOfficeBeslis(String(req.body.id || ''), String(req.body.besluit || ''), req.body.reden));
  });
};
