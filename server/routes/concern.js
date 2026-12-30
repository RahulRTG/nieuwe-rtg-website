/* Routes "concern": RTG Concern -- het Company Launch & Workforce OS.
   Zie CONCERN.md voor de doctrine; dit bestand is alleen de deur.

   ALLES LOOPT LANGS `mijn()`. De entiteit moet bestaan EN van de ingelogde
   eigenaar zijn. Dat is een eigendomscontrole op het DOEL en niet op de
   aanvrager (LAT-regel 7): een id uit het lichaam is nooit een bewijs. Dezelfde
   vorm als routes/member/onderneming.js, en om dezelfde reden -- daar is die
   controle een keer vergeten en lekte het hele Ondernemers-OS erdoorheen.

   ÉÉN 404 VOOR "BESTAAT NIET" EN "NIET VAN JOU". Het verschil zou verklappen
   welke id's bestaan.

   De vestigingen staan in ./concern/vestiging.js, de juridische feiten en de
   tijdmachine in ./concern/feiten.js, de mensenkant (dienstverbanden, uitnodigen)
   in ./concern/mensen.js, de rechten en kwalificaties in ./concern/rechten.js, de veranderkant in
   ./concern/verandering.js, het duiden van een naam in ./concern/duiding.js, de
   rekening van een entiteit in ./concern/rekening.js en het losmaken van een
   werkruimte in ./concern/werkruimte.js: dit bestand ging over de 10 kB van het
   modulebeleid, en dat is de goede naad. */
const KETEN = require('../bedrijf/zaakketen');

module.exports = (kern) => {
  const { app, auth, db, accounts, ondernemingVind, concern } = kern;

  /* Zoals in routes/member/onderneming.js: een kernmodule mag een domeinstand in
     `status` zetten, en res.status() weigert een niet-numerieke code. Alleen een
     echte HTTP-code telt als code. */
  const httpCode = (v) => (Number.isInteger(v) && v >= 100 && v <= 599 ? v : 200);
  const stuur = (res, r) => res.status(httpCode(r && r.status)).json(r);

  const nietGevonden = { status: 404, error: 'Deze entiteit staat niet op uw naam.' };
  function mijn(req) {
    const e = concern.entiteitVind(String((req.body || {}).entiteit || ''));
    if (!e || e.eigenaar !== req.session.key) return null;
    return e;
  }
  /* De vestiging moet bij een entiteit van deze aanvrager horen. Zonder deze
     tweede stap zou een vestiging-id uit het lichaam genoeg zijn om aan
     andermans vestiging te komen -- dezelfde fout, een niveau lager. */
  function mijnVestiging(req) {
    const v = concern.vestigingVind(String((req.body || {}).vestiging || ''));
    if (!v) return null;
    const e = concern.entiteitVind(v.entiteit);
    if (!e || e.eigenaar !== req.session.key) return null;
    return v;
  }

  /* ---- het geheel ---- */
  app.post('/api/concern/overzicht', auth, (req, res) => {
    res.json(concern.concernOverzicht(req.session.key));
  });

  app.post('/api/concern/nieuw', auth, (req, res) => {
    stuur(res, concern.concernNieuw(req.session.key, req.body || {}));
  });

  app.post('/api/concern/boom', auth, (req, res) => {
    const b = req.body || {};
    /* De boom van een groep waar geen enkele entiteit van deze aanvrager in
       zit, is niet zijn boom. Zonder deze controle leest iedereen elke groep. */
    const eigen = concern.entiteitVanEigenaar(req.session.key).some(e => e.concern === String(b.concern || ''));
    if (!eigen) return stuur(res, { status: 404, error: 'Deze groep staat niet op uw naam.' });
    res.json(concern.concernBoom(String(b.concern), b.op));
  });

  /* ---- de entiteit ---- */
  app.post('/api/concern/entiteiten', auth, (req, res) => {
    res.json({ ok: true, entiteiten: concern.entiteitVanEigenaar(req.session.key).map(e => concern.entiteitBeeld(e)) });
  });

  app.post('/api/concern/entiteit/nieuw', auth, (req, res) => {
    stuur(res, concern.entiteitNieuw(req.session.key, Object.assign({}, req.body, { wie: req.session.key })));
  });

  app.post('/api/concern/entiteit', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    res.json({ ok: true, entiteit: concern.entiteitBeeld(e, (req.body || {}).op) });
  });

  app.post('/api/concern/entiteit/groep', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, concern.concernZet(e, (req.body || {}).concern ?? null));
  });

  app.post('/api/concern/entiteit/registratie', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, concern.entiteitRegistratie(e, Object.assign({}, req.body, { wie: req.session.key })));
  });

  /* De bestaande onderneming aanwijzen. Het bewijs komt uit de SESSIE en niet
     uit het lichaam: alleen de eigenaar van die onderneming mag hem onder zijn
     eigen entiteit hangen. */
  app.post('/api/concern/entiteit/onderneming', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    const magKoppelen = (id) => {
      const o = ondernemingVind(id);
      return !!(o && o.eigenaar === req.session.key);
    };
    stuur(res, concern.entiteitOnderneming(e, (req.body || {}).onderneming, magKoppelen));
  });

  /* Of er nog een werkruimte of een rekening aan hangt, geldt voor de stand van NU,
     tot en met het opslaan: een andere server kan er net een hebben geopend. */
  app.post('/api/concern/entiteit/verwijder', auth, async (req, res) => {
    if (typeof db.verversVerzoekCollectie === 'function')
      for (const bron of ['bankRekeningen', 'werkruimtes']) await db.verversVerzoekCollectie(bron, { bewaarLezing: true });
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    stuur(res, concern.entiteitVerwijder(e, concern.concernHangtAan));
  });

  /* De juridische feiten en de tijdmachine: ./concern/feiten.js. */
  require('./concern/feiten')(kern, { mijn, stuur, nietGevonden });

  /* ---- eigendom en bevoegdheid ---- */
  app.post('/api/concern/ubo', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    const b = req.body || {};
    res.json({ ok: true, ubo: concern.concernUbo(e.id, b.op), belangen: concern.concernBelangen(e.id, b.op),
      grens: 'Dit is de voorbereiding van uw UBO-opgave, niet de opgave zelf. Die doet u bij het handelsregister, met echte namen en identiteitsbewijzen.' });
  });

  app.post('/api/concern/tekenen', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    const b = req.body || {};
    res.json(Object.assign({ ok: true }, concern.concernMagTekenen(e.id, Number(b.bedrag), b.op)));
  });

  app.post('/api/concern/verloopt', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    res.json({ ok: true, verloopt: concern.concernGeraaktDoorVerloop(e.id, Number((req.body || {}).dagen) || 60) });
  });

  /* ---- readiness en livegang ---- */
  app.post('/api/concern/readiness', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    res.json(Object.assign({ ok: true }, concern.concernReadiness(e)));
  });

  app.post('/api/concern/launch', auth, (req, res) => {
    const e = mijn(req);
    if (!e) return stuur(res, nietGevonden);
    res.json(Object.assign({ ok: true }, concern.concernLaunch(e)));
  });

  const personeelVan = (code) => (accounts && accounts.listStaff ? accounts.listStaff(code) : []);
  /* Beheert dit lid de zaak NU? Dezelfde vraag als bij een onderneming
     (bedrijf/zaakketen.js), als hulp doorgegeven, zoals personeelVan. */
  const beheertZaak = (req, code) => KETEN.beheertZaak(accounts, code, req.session.key);
  require('./concern/vestiging')(kern, { mijn, mijnVestiging, stuur, nietGevonden, beheertZaak });
  const { meldEinde } = require('./concern/gelijkloop')(kern, { mijn, stuur, nietGevonden });
  require('./concern/mensen')(kern, { mijn, mijnVestiging, stuur, nietGevonden, personeelVan, meldEinde });
  require('./concern/rechten')(kern, { mijn, stuur, nietGevonden });
  require('./concern/verandering')(kern, { mijn, stuur, nietGevonden, meldEinde });
  require('./concern/duiding')(kern, { mijn, stuur, nietGevonden });
  require('./concern/rekening')(kern, { mijn, stuur, nietGevonden });
  require('./concern/werkruimte')(kern, { mijn, stuur, nietGevonden });
  require('./concern/voorstel')(kern, { mijn, stuur, nietGevonden });
};
