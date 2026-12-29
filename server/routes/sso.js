/* ============================================================================
   De publieke SSO-routes: de heenreis naar de provider van een klant en de
   terugreis met een code.

   Deze drie routes MOETEN zonder inlog werken -- inloggen is nu juist wat er
   gaat gebeuren. Ze staan daarom ook in de lijst van scripts/poortwacht.js, met
   dezelfde reden erbij.

   WAAROM ER GEEN SESSIETOKEN IN DE TERUGKEER-URL STAAT

   Het zou een regel schelen om de bezoeker terug te sturen naar
   /apps/app.html?token=<sessietoken>. Dat is precies wat je niet moet doen: een
   URL belandt in de browsergeschiedenis, in de Referer-kop naar elke volgende
   partij, en in de access log van elke proxy ertussen. Een sessietoken van
   dertig dagen op al die plekken is een lek dat je niet meer terugdraait.

   Daarom gaat er een OVERDRACHTSBEWIJS mee: een doelgebonden token van zestig
   seconden dat nergens anders voor deugt. De app ruilt dat via een POST om voor
   het echte sessietoken, en het bewijs wordt bij die ruil ingetrokken -- ook als
   het nog een halve minuut geldig was. Een tweede poging krijgt niets.
   ========================================================================== */
const rem = require('../rem');
const koppelingen = require('../sso/koppelingen');
const clientgeheim = require('../sso/clientgeheim');
const oidc = require('../sso/oidc');
const staat = require('../sso/staat');
const binnenkomst = require('../sso/binnenkomst');
const { log } = require('../log');
const instelling = require('../config/eigen-instelling');

/* Geen destructurering, en dat is geen stijl. scripts/grenzen.js telt elk
   `{ naam } = iets;` in een routebestand als een naam die uit de KERN wordt
   gepakt -- `const { OVERDRACHT } = binnenkomst;` liet kernBreedte met een
   stijgen voor een constante die niets met de kern te maken heeft. Een meter
   met een blinde vlek voed je niet met ruis. */
const OVERDRACHT = binnenkomst.OVERDRACHT;

const { legInlogVast } = require('../kern/identiteit/inlogherkomst');

module.exports = (kern) => {
  const { app, accounts, appUrl, stateFor, logInlog } = kern;

  /* Het adres waar de provider naartoe terugstuurt. Dit moet BIT VOOR BIT
     gelijk zijn aan wat er bij de provider is geregistreerd, en het moet uit
     onze eigen configuratie komen -- niet uit een kop van het verzoek. Wie de
     Host-kop mag verzinnen, zou anders de terugkeer naar zijn eigen server
     kunnen laten wijzen, en dan levert de provider de code daar af. */
  const terugAdres = (req) => appUrl(req) + '/api/sso/terug';

  /* DICHT MET DE REDEN (besluit B16): zonder geldig clientgeheim -- nooit gezet,
     verlopen, onleesbaar of zonder sleutel -- gaat er geen tokenruil naar de
     provider, ook geen lege. De reden zegt niets over de klant, alleen wat de
     beheerder moet doen. */
  const dicht = (res, k, ruil) => {
    log.warn('sso.geheim dicht', { org: k.org, code: ruil.code });
    return res.status(503).json({ error: 'Inloggen via deze organisatie staat dicht: ' + ruil.reden + '.',
      code: 'SSO_GEHEIM_' + ruil.code });
  };

  /* ---------- 1. waar hoort dit adres thuis? ----------
     Het inlogscherm vraagt dit zodra iemand zijn werkmail typt. Het antwoord
     zegt hoogstens "dit domein logt in via zijn eigen provider" -- geen namen,
     geen aantallen, geen bevestiging dat een account bestaat. */
  app.post('/api/sso/waarheen', rem({ windowMs: 60000, limit: 20 }), (req, res) => {
    const k = koppelingen.vindVoorEmail(req.body && req.body.email);
    if (!k) return res.json({ sso: false });
    res.json({ sso: true, org: k.org, naam: k.naam, start: '/api/sso/start?org=' + encodeURIComponent(k.org) });
  });

  /* Hoort deze installatie bij een instelling, dan toont Werk OS haar knop. */
  app.get('/api/sso/instelling', rem({ windowMs: 60000, limit: 60 }), (req, res) => {
    const org = instelling.org(), k = org && koppelingen.vind(org);
    res.set('Cache-Control', 'no-store').json(!org ? { eigen: false } : { eigen: true, naam: k ? k.naam : null,
      start: k && k.actief ? '/api/sso/' + (require('../sso/saml').samlVan(org) ? 'saml/' : '') + 'start?org=' + encodeURIComponent(org) : null });
  });

  /* ---------- 2. de heenreis ---------- */
  app.get('/api/sso/start', rem({ windowMs: 60000, limit: 30 }), async (req, res) => {
    const k = koppelingen.vind(req.query.org);
    if (!k || !k.actief) return res.status(404).json({ error: 'Onbekende of uitgezette SSO-koppeling.' });
    const ruil = koppelingen.geheimenVoorRuil(k.org);
    if (!ruil.geheimen.length) return dicht(res, k, ruil);
    try {
      const doc = await oidc.ontdek(k.issuer);
      const verifier = staat.maakVerifier();
      const nonce = staat.maakNonce();
      const state = staat.inpakken({ org: k.org, nonce, verifier, terug: req.query.terug });
      const adres = oidc.startAdres(doc, {
        clientId: k.clientId, redirectUri: terugAdres(req), state, nonce,
        challenge: staat.challengeVan(verifier),
        // alleen als hint; we geloven straks uitsluitend het ondertekende token
        hint: typeof req.query.hint === 'string' ? req.query.hint.slice(0, 120) : null
      });
      res.redirect(302, adres);
    } catch (e) {
      log.warn('sso.start mislukt', { org: k.org, fout: e.message });
      res.status(502).json({ error: 'De identiteitsprovider is nu niet bereikbaar.' });
    }
  });

  /* ---------- 3. de terugreis ----------
     Alles wat hier binnenkomt is door de browser van de bezoeker gegaan en is
     dus onbetrouwbaar, inclusief de code. De state pakken we eerst uit: klopt
     die niet, dan is er niets om verder te doen. */
  app.get('/api/sso/terug', rem({ windowMs: 60000, limit: 30 }), async (req, res) => {
    const fout = (bericht, code) => res.status(code || 400).json({ error: bericht });

    if (req.query.error) {
      // de provider zelf wees het af (gebruiker klikte "nee", of geen toegang)
      log.info('sso.terug afgewezen door provider', { fout: String(req.query.error).slice(0, 80) });
      return fout('De identiteitsprovider heeft de inlog afgewezen.', 401);
    }
    const s = staat.uitpakken(req.query.state);
    if (!s) return fout('Deze inlogpoging is verlopen of niet geldig. Probeer opnieuw.', 400);
    if (!req.query.code) return fout('De provider stuurde geen code mee.', 400);

    const k = koppelingen.vind(s.org);
    if (!k || !k.actief) return fout('Deze SSO-koppeling bestaat niet meer.', 404);
    const ruil = koppelingen.geheimenVoorRuil(k.org);
    if (!ruil.geheimen.length) return dicht(res, k, ruil);

    try {
      const doc = await oidc.ontdek(k.issuer);
      // het nieuwste geheim eerst; het vorige alleen binnen de overlap en na invalid_client
      const { claims } = await clientgeheim.probeer(ruil.geheimen, (geheim) => oidc.wisselCode(doc, {
        clientId: k.clientId, clientSecret: geheim,
        redirectUri: terugAdres(req), code: req.query.code, verifier: s.verifier
      }, { nonce: s.nonce }));

      /* Alles wat hierna gebeurt -- aanmelden, loggen, de identiteitsbrug, het
         overdrachtsbewijs, de terugreis -- staat in sso/binnenkomst.js, omdat
         de SAML-deur er precies dezelfde vijf dingen moet doen. Twee kopieen
         lopen uiteen, en dan hangt iemands rol af van welke knop hij gebruikte
         (LAT-regel 4). */
      await binnenkomst.binnen(kern, k, claims, req, res, s.terug, 'oidc');
    } catch (e) {
      /* De reden gaat het logboek in, niet het antwoord: "dit adres valt buiten
         de domeinen van deze koppeling" vertelt een buitenstaander meer over
         onze inrichting dan hij hoort te weten. */
      log.warn('sso.terug mislukt', { org: k.org, fout: e.message });
      if (typeof logInlog === 'function') logInlog('sso', false, k.org, req);
      const antwoord = binnenkomst.foutAntwoord(e);
      if (antwoord.retryAfter) res.set('retry-after', antwoord.retryAfter);
      if (antwoord.code) return res.status(antwoord.status).json({ error: antwoord.bericht, code: antwoord.code, hoe: antwoord.hoe });
      return fout(antwoord.bericht, antwoord.status);
    }
  });

  /* ---------- 4. het bewijs omruilen voor een echt sessietoken ----------
     Een POST, zodat hij niet in de geschiedenis of een Referer belandt. */
  app.post('/api/sso/wissel', rem({ windowMs: 60000, limit: 30 }), async (req, res, next) => {
    try {
    const bewijs = req.body && req.body.sso;
    const user = bewijs ? accounts.verifyActionToken(bewijs, OVERDRACHT) : null;
    if (!user) return res.status(401).json({ error: 'Dit overdrachtsbewijs is verlopen of al gebruikt.' });
    // meteen intrekken: een bewijs is voor een keer, niet voor zestig seconden
    await accounts.trekInActie(bewijs, OVERDRACHT);
    if (accounts.wachtIntrekkingen) await accounts.wachtIntrekkingen();
    const token = accounts.issueToken(user.id, undefined, undefined, 'instelling');
    const sess = { tier: user.tier, key: 'user-' + user.id, account: user };
    /* MIJN RTG blok 1, en hier ligt de eerlijkheid het gevoeligst: wij hebben
       de OORSPRONKELIJKE inlog niet gezien. Wat wij controleerden is een
       eenmalig overdrachtsbewijs met onze eigen handtekening. De methode is dus
       `afgeleid` en de graad die daaruit volgt is `vermoed` -- niet omdat de
       overdracht zwak is, maar omdat wij niet weten of daar een passkey of een
       wachtwoord aan vooraf ging. Dat als `gemeten` opschrijven zou bewijs
       claimen dat aan de andere kant van de naad ligt. */
    legInlogVast({ sessieregister: kern.sessieregister, accounts, token, lidKey: sess.key,
      type: 'overdracht', assurance: 'overgedragen', methode: 'afgeleid', bron: 'sso/overdracht' });
    res.json({ token, state: stateFor(sess, req.body.lang) });
    } catch (e) { next(e); }
  });
};
