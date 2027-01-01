/* Routes van RTG Thuis (thuisverhuur, ons antwoord op Airbnb). Zoeken en
   kijken mag iedereen met een sessie (ook de gratis app); boeken, hosten,
   reviewen en berichten zijn voor leden (op codenaam -- privacy by design).
   De kern woont in kern/thuis/. */
module.exports = (kern) => {
  const { app, auth, liveCodename, thuisLid: thuis, gegevensStop } = kern;
  // bij een bedrag dat de gast nog moet bevestigen gaan het bedrag en de code mee
  const geef = (res, r) => r.error ? res.status(r.status || 400).json({ error: r.error, code: r.code, totaal: r.totaal, terug: r.terug }) : res.json(r);
  // een stap die de ander bericht stuurt is een belofte (kern/thuis/seinen.js)
  const stuur = (res, r) => (r && typeof r.then === 'function' ? r.then(x => geef(res, x)) : geef(res, r));
  const gast = (req, res) => { if (req.session.tier === 'guest') { res.status(403).json({ error: 'RTG Thuis boeken en hosten is voor leden.' }); return true; } return false; };
  const cn = req => liveCodename(req.session);

  // kijken: zoeken, detail (met prijsopbouw + reiswijzer), reviews, typen
  app.post('/api/thuis/zoek', auth, (req, res) => res.json(thuis.thuisZoek(req.session.tier === 'guest' ? null : cn(req), req.body || {})));
  app.post('/api/thuis/detail', auth, (req, res) => stuur(res, thuis.thuisDetail(String(req.body.id || ''), req.body.van, req.body.tot)));
  app.post('/api/thuis/reviews', auth, (req, res) => res.json(thuis.thuisHuisReviews(String(req.body.id || ''))));
  app.post('/api/thuis/typen', auth, (req, res) => res.json(thuis.thuisTypes()));

  // gast (lid): boeken, annuleren, check-in/uit, mijn reizen, wenslijst
  app.post('/api/thuis/boek', auth, async (req, res) => { if (gast(req, res)) return; if (gegevensStop(req, res, 'reservering')) return; await stuur(res, thuis.thuisBoek(cn(req), req.body || {})); });
  app.post('/api/thuis/betaal', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisBetaal(cn(req), { ref: req.body.ref, totaal: req.body.totaal })); });
  app.post('/api/thuis/annuleer', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisAnnuleer(cn(req), req.body.ref, req.body.terug)); });
  app.post('/api/thuis/checkin', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisCheckin(cn(req), req.body.ref)); });
  app.post('/api/thuis/checkuit', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisCheckuit(cn(req), req.body.ref)); });
  app.post('/api/thuis/mijn', auth, (req, res) => { if (gast(req, res)) return; res.json(thuis.thuisMijnReizen(cn(req))); });
  app.post('/api/thuis/wens', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisWensToggle(cn(req), String(req.body.id || ''))); });
  app.post('/api/thuis/wenslijst', auth, (req, res) => { if (gast(req, res)) return; res.json(thuis.thuisWensLijst(cn(req))); });

  // beide kanten: review en berichten op de boeking
  app.post('/api/thuis/review', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisReview(cn(req), req.body || {})); });
  app.post('/api/thuis/bericht', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisBericht(cn(req), req.body.ref, req.body.tekst)); });
  app.post('/api/thuis/berichten', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisBerichten(cn(req), req.body.ref)); });

  // host (lid): aanbod, kalender, co-hosts, prijsadvies, aanvragen, dashboard
  app.post('/api/thuis/huis', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisHuisZet(cn(req), req.body.huis || {}, req.body.id ? String(req.body.id) : null, req.body.idem)); });
  app.post('/api/thuis/huizen', auth, (req, res) => { if (gast(req, res)) return; res.json(thuis.thuisMijnHuizen(cn(req))); });
  app.post('/api/thuis/blokkeer', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisBlokkeer(cn(req), String(req.body.id || ''), req.body.van, req.body.tot, req.body.weg === true)); });
  app.post('/api/thuis/cohost', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisCoHost(cn(req), String(req.body.id || ''), req.body.wie, req.body.weg === true)); });
  app.post('/api/thuis/prijsadvies', auth, (req, res) => { if (gast(req, res)) return; stuur(res, thuis.thuisSlimmePrijs(cn(req), String(req.body.id || ''))); });
  app.post('/api/thuis/beslis', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisBeslis(cn(req), req.body.ref, req.body.akkoord === true)); });
  // een bevestigd verblijf afzeggen met reden, en een voorbij verblijf afronden
  app.post('/api/thuis/host/annuleer', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisHostAnnuleer(cn(req), req.body.ref, req.body.reden, req.body.ingehouden)); });
  app.post('/api/thuis/host/rondaf', auth, async (req, res) => { if (gast(req, res)) return; await stuur(res, thuis.thuisRondAf(cn(req), req.body.ref)); });
  app.post('/api/thuis/bord', auth, (req, res) => { if (gast(req, res)) return; res.json(thuis.thuisHostBord(cn(req))); });
  /* De commerciele tak is voor zaken; een lid dat het hier probeert krijgt
     een eerlijk nee met de reden erbij (en verhuurt gewoon prive verder). */
  app.post('/api/thuis/zakelijk', auth, (req, res) => { if (gast(req, res)) return;
    stuur(res, thuis.thuisZakelijkZet(cn(req), String(req.body.id || ''), req.body.zakelijk || {})); });
};
