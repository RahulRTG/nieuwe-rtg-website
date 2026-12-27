/* Domein "member", deelmodule winkel & identiteit: de retail/mode-catalogus
   (verlanglijst, apart leggen, styling) en het paspoort: het lid houdt de regie.
   Alleen routes; de logica woont in de kern-modules. */
const { agentVan } = require('../../kern/agentteken');

module.exports = (kern) => {
  const { app, auth, findSupplier, liveCodename, reisbureau, logies, uitgaan, gegevensStop, retailLid } = kern;
  const { voorkeurVan, zetVoorkeur } = kern.ervaringLid;
  const { PASPOORT_NIVEAUS, paspoortStatus, paspoortMijn, paspoortBeslis, paspoortTrekIn } = kern.paspoortLid;

// koop- en bibliotheekingangen van de Mall staan apart
require('./winkel-bieb')(kern);
// de vindlaag van de Mall: zoeken, plekken, lijsten en de vraagkant
require('./mall-vindlaag')(kern);
/* Post van zaken: de aanmelding waar de draaiboeken van een zaak aan hangen. */
require('./zaakpost')(kern);

/* ---- de losse verblijf-pagina: hotels, appartementen en villa's ---- */
// het overzicht van de overnachters met hun vrije kamers; boeken gaat via /api/verblijf
app.post('/api/hotels', auth, (req, res) => res.json(logies.overzicht()));

/* ---- de losse uitgaan-pagina: bars, clubs en beachclubs met hun avonden ---- */
// het overzicht van de nachtadressen met hun gepubliceerde events; aanmelden gaat via /api/event/rsvp
app.post('/api/uitgaan', auth, (req, res) => res.json(uitgaan.overzicht()));
// de avonden waar ik op de gastenlijst sta (annuleren gaat via /api/event/rsvp/annuleer)
app.post('/api/uitgaan/mijn', auth, (req, res) => res.json({ avonden: uitgaan.mijnAvonden(req.session.key) }));

/* ---- het RTG-reisbureau: samengestelde reizen, tegen de nettoprijs ---- */
// het overzicht van de reizen
app.post('/api/reisbureau', auth, (req, res) => res.json(reisbureau.overzicht()));
// een lid vraagt een reis aan (aangevraagd; een reisadviseur bevestigt)
app.post('/api/reisbureau/boek', auth, async (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  if (req.body && req.body.eap && agentVan(req) !== 'system:edge') return res.status(403).json({error:'Een EAP-claim vereist de interne uitvoeringspoort.'});
  if (gegevensStop(req, res, 'reservering')) return;
  const r = await reisbureau.boek(req.session, liveCodename(req.session), req.body || {});
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  // wie ergens naartoe gaat, krijgt meteen ALLE regels van dat land mee
  const wijzer = kern.reiswijzer(r.aanvraag.bestemming);
  if (!wijzer.error) r.reiswijzer = wijzer;
  res.json(r);
});
// mijn reisaanvragen. Leest Rahul ze (het stuur, herkend aan het agentteken),
// dan alleen de positieve veldlijst van de reisaanvraag: geen notitie, geen
// bericht van de adviseur, geen codenaam en geen customerKey (EDGE.md par. 14.6)
app.post('/api/reisbureau/mijn', auth, (req, res) => {
  const aanvragen = reisbureau.mijn(req.session.key);
  res.json({ aanvragen: agentVan(req) ? reisbureau.contextDomein.lijstVoorRahul(aanvragen) : aanvragen });
});
/* HET LID BETAALT EEN BEVESTIGDE REIS (kern/reisbureau-betaling.js).

   Dit is de weg die TRAVELCOMMERCE.md par. 9 als eerste van vier bevindingen
   noteerde en die er niet was: een verkochte reis kon nergens betaald worden.
   De route int de reissom op EEN boeking en splitst die in herkomstrijen uit de
   commerciele samenstelling -- het deel van het hotel, van de vervoerder, van de
   belastingdienst en van RTG zelf. Wat aan derden toekomt wordt KLAARGEZET en
   nooit uitgevoerd (GELD.md).

   Een reis zonder samenstelling wordt hier GEWEIGERD met de reden en niet
   geboekt met een onbekende herkomst: een geldrij die `onbekend` draagt terwijl
   de reis simpelweg niet is uitgesplitst, ziet er in de meter uit als een meting
   en is een gok. */
app.post('/api/reisbureau/betaal', auth, async (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = await kern.reisbetaling.betaal(req.session, liveCodename(req.session), String(req.body.ref || ''),
    () => kern.onboarding && kern.onboarding.payGate && kern.onboarding.payGate(req.session));
  if (r.error) return res.status(r.status || 400).json({ error: r.error, hoe: r.hoe || undefined, kyc: r.kyc || undefined });
  res.json(r);
});
// een eigen reisaanvraag intrekken zolang die openstaat
app.post('/api/reisbureau/annuleer', auth, async (req, res) => {
  const r = await reisbureau.annuleer(req.session.key, String(req.body.ref || ''));
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
/* WIJZIGEN EN AFZEGGEN VAN EEN BEVESTIGDE REIS (kern/reisbureau-nazorg.js).
   Tot 10 september 2026 hield het hier op: /annuleer hierboven werkt alleen
   zolang de aanvraag OPEN staat, en daarna kwam zowel het lid als het kantoor
   niet verder dan "Deze aanvraag is al bevestigd". Wijzigen is een VERZOEK en
   geen mutatie: het lid mag een toezegging niet zelf omschrijven, dus een mens
   van het kantoor beslist erover (routes/kantoren/reisbureau.js). */
// een wijziging vragen op een bevestigde reis (datum, personen of een toelichting)
app.post('/api/reisbureau/wijzig', auth, async (req, res) => {
  const r = await reisbureau.vraagWijziging(req.session.key, String((req.body || {}).ref || ''), req.body || {});
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
// een bevestigde reis afzeggen, met een reden -- het geld blijft mensenwerk
app.post('/api/reisbureau/afzeggen', auth, async (req, res) => {
  const b = req.body || {};
  const r = await reisbureau.zegAf({ ref: String(b.ref || ''), doorLid: true,
    key: req.session.key, reden: b.reden });
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
// de reis is voorbij en je bent terug (kern/reisbureau-thuis.js) -- alleen je eigen reis
app.post('/api/reisbureau/thuis', auth, async (req, res) => {
  const r = await reisbureau.markeerThuis({ ref: String((req.body || {}).ref || ''), doorLid: true, key: req.session.key });
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});
// Regeladvies: harde catalogusvoorwaarden vóór voorkeuren; dit boekt niets.
app.post('/api/reisbureau/advies', auth, async (req, res) => {
  const r = await reisbureau.advies(String(req.body.wens || ''), req.body.voorwaarden);
  if (r.error) return res.status(r.status || 400).json({ error: r.error });
  res.json(r);
});

/* ---- retail/mode: de catalogus van een modehuis, verlanglijst, apart en styling ---- */
// de catalogus van een merk (collecties + artikelen met ledenprijs, drops, wishlist)
app.post('/api/retail/catalogus', auth, (req, res) => {
  const s = findSupplier(req.body.supplierCode);
  if (!s || !retailLid.retailIsRetail(s)) return res.status(404).json({ error: 'Modepartner niet gevonden.' });
  res.json(retailLid.retailCatalogus(s, req.session.key, req.body.lang));
});
// een artikel op de verlanglijst zetten of eraf halen
app.post('/api/retail/wishlist', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const r = retailLid.wishlistToggle(String(req.body.supplierCode || ''), req.session.key, String(req.body.artikelId || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
// een maat naar een paskamer laten brengen (in de winkel, vanuit de app)
app.post('/api/retail/paskamer', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden.' });
  const s = findSupplier(req.body.supplierCode);
  if (!s || !retailLid.retailIsRetail(s)) return res.status(404).json({ error: 'Modepartner niet gevonden.' });
  const r = retailLid.vraagPaskamer(s, req.session.key, liveCodename(req.session), req.body);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
// wat er voor mij apart ligt, en de stylingvoorstellen die ik kreeg
app.post('/api/retail/mijn', auth, (req, res) => res.json({ apart: retailLid.mijnApart(req.session.key), styling: retailLid.mijnStyling(req.session.key) }));

/* ---- paspoort/identiteit: het lid houdt de regie (kern/paspoort.js) ---- */
// mijn verificatiestatus en de openstaande/afgehandelde identiteitsverzoeken
app.post('/api/paspoort/mijn', auth, (req, res) => {
  res.json({ status: paspoortStatus(req.session.key), verzoeken: paspoortMijn(req.session.key), niveaus: PASPOORT_NIVEAUS });
});
// een idkaart-/paspoortverzoek goedkeuren of weigeren
app.post('/api/paspoort/beslis', auth, (req, res) => {
  if (req.session.tier === 'guest') return res.status(403).json({ error: 'Alleen voor leden met een geverifieerd account.' });
  const r = paspoortBeslis(req.session.key, String(req.body.id || ''), req.body.akkoord === true);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});
// een eerder gegeven goedkeuring weer intrekken
app.post('/api/paspoort/trek-in', auth, (req, res) => {
  const r = paspoortTrekIn(req.session.key, String(req.body.id || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json(r);
});

// meldingsvoorkeuren: per scope aan of uit (afgedwongen in notify)
app.post('/api/meldingen/voorkeur', auth, (req, res) => {
  // demo-sessies hebben hun pas als sleutel, accounts hun eigen sleutel: notify
  // gebruikt dezelfde, dus de voorkeur landt automatisch op het juiste doel
  if (req.body.zet && typeof req.body.zet === 'object') return res.json({ voorkeur: zetVoorkeur(req.session.key, req.body.zet) });
  res.json({ voorkeur: voorkeurVan(req.session.key) });
});
};
