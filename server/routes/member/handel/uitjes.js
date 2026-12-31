/* Member-handel (deelmodule): verblijven, reserveren, reviews, favorieten, agenda, splitsen, wachtlijst en punten.
   Gemount vanuit routes/member/handel.js op de gedeelde kern. */
module.exports = (hctx) => {
  const { kern, openLijn } = hctx;
  const {
    DOOR_RELOCK_MS, app, auth, liveCodename, logActivity, optieAan, save, unlockDoor, verblijfBoek,
    mijnVerblijven, verblijfAnnuleer, gastDeur, zorgMee, idGeverifieerd, gegevensStop
  } = kern;
  const {
    reserveerTafel, mijnReserveringen, annuleerReservering, annuleerItem, plaatsReview, reviewsVoor,
    toggleFavoriet, favorietenVan, agendaVoor, maakSplits, mijnSplitsen, betaalSplits, zetOpWachtlijst,
    mijnWachtlijst, rsvpAnnuleer, puntenVan, verzilverPunten
  } = kern.ervaringLid;
  const U = kern.reserveringUitzondering, geld = U.geld;   // vooraf betalen voor een tafel
  const campagnes = require('../../../kern/marketing/campagnes')({ db: kern.db, save });
app.post('/api/verblijf', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  // een verblijf staat op uw naam bij een derde: de receptie moet u kunnen bereiken
  if (gegevensStop(req, res, 'reservering')) return;
  const r = verblijfBoek(req.session, liveCodename(req.session), req.body);
  if (r.error) return res.status(r.status).json({ error: r.error });
  // het zorgprofiel reist mee (alleen met toestemming): de receptie weet het meteen
  const zorg = zorgMee(req.session.key, { zaak: r.verblijf.supplierCode,
    reden: 'zorgprofiel meegegeven bij een verblijf' });
  if (zorg) { r.verblijf.zorg = zorg; save(); }
  res.json(r);
});
app.post('/api/verblijf/mijn', auth, (req, res) => res.json({ verblijven: mijnVerblijven(req.session.key) }));
app.post('/api/verblijf/annuleer', auth, (req, res) => {
  const r = verblijfAnnuleer(req.session.key, String(req.body.id || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
/* Keyless: de ingecheckte gast opent met de app zijn kamerdeur of de entree.
   De zaak-optie (digitale gastsleutel) blijft de baas; alles wordt gelogd. */
app.post('/api/verblijf/deur', auth, (req, res) => {
  const r = gastDeur(req.session.key, String(req.body.supplierCode || ''), req.body.welke === 'kamer' ? 'kamer' : 'entree');
  if (r.error) return res.status(r.status).json({ error: r.error });
  if (!optieAan(r.supplier, 'deurenGast')) return res.status(409).json({ error: r.supplier.name + ' heeft de digitale gastsleutel op dit moment uitstaan. Meld u bij de receptie.' });
  unlockDoor(r.supplier, r.door, r.verblijf.codenaam);
  logActivity(r.supplier.code, { name: r.verblijf.codenaam }, 'opende "' + r.door.name + '" met de digitale sleutel');
  res.json({ ok: true, door: { name: r.door.name, relockSec: DOOR_RELOCK_MS / 1000 } });
});

// tafel reserveren: het lid vraagt aan, de zaak beslist. Een gratis account
// mag wel (mee)bestellen, maar pas reserveren als het ID geverifieerd is.
app.post('/api/reserveer', auth, (req, res) => {
  if (req.session.tier === 'guest' && !idGeverifieerd(req.session))
    return res.status(403).json({ error: 'Reserveren kan zodra uw identiteit geverifieerd is. Eten bestellen en meebestellen kan wel gewoon.' });
  if (gegevensStop(req, res, 'reservering')) return;
  const r = reserveerTafel(req.session, liveCodename(req.session), req.body);
  if (r.error) return res.status(r.status).json({ error: r.error, code: r.code, aanbetaling: r.aanbetaling });
  // het zorgprofiel reist mee (alleen met toestemming): de zaak weet het al bij het dekken
  const zorgR = zorgMee(req.session.key, { zaak: r.reservering.supplierCode,
    reden: 'zorgprofiel meegegeven bij een tafelreservering' });
  if (zorgR) { r.reservering.zorg = zorgR; save(); }
  // Call Tracker: alleen een totaal per campagne (kern/marketing/campagnes.js)
  campagnes.campagneTel(r.reservering.supplierCode, req.body.campagne, 'reservering');
  res.json({ ...r, reservering: geld.voorGast(r.reservering) });
});
/* Wat de zaak vooraf vraagt, met RTG Pay (kern/ervaring/tafel-aanbetaling.js). Het bedrag
   dat het lid zag gaat mee; klopt het niet, dan wordt er niets afgeschreven. */
app.post('/api/reservering/betaal', auth, async (req, res) => {
  if (gegevensStop(req, res, 'reservering')) return;
  const r = await geld.betaalTafel(req.session.key, String(req.body.id || ''), req.body.centen);
  if (r.error) return res.status(r.status).json({ error: r.error, code: r.code, centen: r.centen });
  res.json({ ...r, reservering: geld.voorGast(r.reservering) });
});
app.post('/api/reserveringen/mijn', auth, (req, res) => res.json({ reserveringen: mijnReserveringen(req.session.key) }));
app.post('/api/reservering/annuleer', auth, async (req, res) => {
  const r = annuleerReservering(req.session.key, String(req.body.id || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  await geld.werkTerugAf([r.reservering]);   // op tijd geannuleerd: het geld gaat meteen terug
  res.json({ ...r, reservering: geld.voorGast(r.reservering) });
});
// de gast antwoordt op een tegenvoorstel van de zaak (kern/ervaring/tafeluitzondering.js)
app.post('/api/reservering/tegenvoorstel', auth, async (req, res) => {
  if (gegevensStop(req, res, 'reservering')) return;
  const r = U.antwoord(req.session.key, String(req.body.id || ''), req.body.akkoord === true);
  if (r.error) return res.status(r.status).json({ error: r.error });
  await geld.werkTerugAf([r.reservering]);
  res.json({ ...r, reservering: geld.voorGast(r.reservering) });
});

// annuleren door het lid: bestelling, rit of boeking (incl. tickets)
app.post('/api/annuleer', auth, async (req, res) => {
  const r = await annuleerItem(req.session, String(req.body.soort || ''), String(req.body.ref || ''),
    { centen: Number(req.body.centen) || 0, actueel: () => typeof req.lidAuthority === 'function' && req.lidAuthority('/api/annuleer') });
  if (r.error) return res.status(r.status).json({ error: r.error, code: r.code, centen: r.centen });
  // de vervoersopdracht volgt, anders blijft een geannuleerde rit op het bord van de vervoerder staan
  if (r.opdrachtRef && kern.appbrug) { kern.appbrug.standDoor({ opdrachtRef: r.opdrachtRef }, 'geweigerd'); delete r.opdrachtRef; }
  res.json(r);
});

// reviews: 1-5 sterren na een afgeronde dienst; publiek per partner opvraagbaar
app.post('/api/review', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = plaatsReview(req.session, liveCodename(req.session), req.body);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
app.post('/api/reviews', auth, (req, res) => res.json(reviewsVoor(req.body.supplierCode)));

// favorieten: mijn adressen
app.post('/api/favoriet', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = toggleFavoriet(req.session.key, req.body.supplierCode);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
app.post('/api/favorieten', auth, (req, res) => res.json({ favorieten: favorietenVan(req.session.key) }));

// de reisagenda: alles met een datum, per dag gegroepeerd
app.post('/api/agenda/mijn', auth, (req, res) => res.json(agendaVoor(req.session.key)));

// rekening splitsen met verbonden vrienden (betaalverzoeken)
app.post('/api/splits', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = maakSplits(req.session.key, liveCodename(req.session), String(req.body.ref || ''), req.body.metKeys);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
app.post('/api/splitsen/mijn', auth, (req, res) => res.json({ splitsen: mijnSplitsen(req.session.key) }));
app.post('/api/splits/betaal', auth, (req, res) => {
  const r = betaalSplits(req.session.key, String(req.body.id || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});

// wachtlijst voor een vol event of tijdslot
app.post('/api/wachtlijst', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = zetOpWachtlijst(req.session, liveCodename(req.session), req.body);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
app.post('/api/wachtlijst/mijn', auth, (req, res) => res.json({ wachtlijst: mijnWachtlijst(req.session.key) }));

// aanmelding voor een event intrekken (maakt de plek vrij voor de wachtlijst)
app.post('/api/event/rsvp/annuleer', auth, (req, res) => {
  const r = rsvpAnnuleer(req.session.key, req.body.supplierCode, req.body.eventId);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});

// RTG-punten: saldo en historie, verzilveren naar tegoed
app.post('/api/punten', auth, (req, res) => res.json(puntenVan(req.session.key)));
app.post('/api/punten/verzilver', auth, async (req, res) => {
  const r = await verzilverPunten(req.session.key, req.body.punten);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
};
