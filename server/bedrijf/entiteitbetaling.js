/* RTG Werk OS (deellaag): een goedgekeurde uitgave BETALEN vanaf de RTG-rekening
   van de gekoppelde entiteit (../kern/bank/entiteit.js). Besluit van de
   eigenaar, 24 september 2026.

   Dit is de enige weg waarlangs geld van de rekening van een entiteit gaat, en
   hij hangt aan alles wat al staat: de uitgave is ROND (de goedkeuringen, de
   tekengrens en samen tekenen uit ./regelpoort.js en ./samentekenen.js), de
   betaler is een ANDER dan de indiener (functiescheiding, net als bij betaald
   noteren), de eigenaar van de entiteit staat er NU nog voor in
   (./entiteitkoppeling.js, gevraagd bij elke druk), en een mens DRUKT -- er is
   geen ronde die uit zichzelf betaalt (GELD.md). De uitgave is de
   idempotentiesleutel: een tweede druk, of twee mensen tegelijk, betaalt niet
   twee keer.

   EERST DE START, DAN DE BANK. `betaalGestart` staat vast VOORDAT de bank de
   opdracht krijgt, ook op PostgreSQL (./eerstvast.js). Gaat er daarna iets mis --
   de server stopt, een ander wijzigde de rekening, de eigenaar vertrekt -- dan
   weet RTG nog dat er een betaling liep:
   - een nieuwe druk biedt dezelfde opdracht aan, met dezelfde sleutel; de bank
     voert haar niet nog eens uit;
   - mag er niet meer van deze rekening worden betaald, dan biedt een druk niets
     aan, maar VRAAGT hij de bank wat er van de betaling werd. Uitgevoerd: dat wordt
     alsnog genoteerd. Zeker niet uitgevoerd: de start vervalt. Onbekend: de start
     blijft staan;
   - noteert niemand intussen een tweede betaling (./uitgave.js).
   Zegt de bank zelf nee (te weinig saldo, een bevroren rekening), dan vervalt de
   start ook: er is dan niets gebeurd.

   De bank krijgt de opdracht sinds 1 januari 2027 pas nadat de boeking vaststaat
   (../kern/betaalopdracht/aanbieden.js). Botst de vastlegging, dan weet de bank dus van
   niets en blijft alleen de start over.

   WEIGERT DE BANK LATER ALSNOG, dan boekt de betaalopdracht het geld terug en laat
   ./uitgave-teruggekomen.js dat bij de uitgave zien; een mens heropent haar daar. */
'use strict';

/* Zo zegt de bank dat er NIETS is gebeurd. Al het andere, ook geen antwoord, is
   onbekend, en onbekend is geen nee. */
const geweigerd = (r) => !!r && !!r.error && ([400, 402, 404, 423].includes(r.status) || r.code === 'betalingen-uit');
/* Zo lang kan een poging op een andere server nog onderweg zijn. */
const WACHT_MS = 15 * 60 * 1000;
const NIET_VAST = 'De betaling is gestart, maar RTG kon de uitkomst nog niet vastleggen. Laad opnieuw en kies nog eens voor betalen: de bank voert dezelfde opdracht niet twee keer uit. Betaal deze uitgave intussen niet op een andere manier.';

module.exports = (sctx) => {
  const { app, nu, werkPoort, log, kern } = sctx;
  const { stap, bewaar, productie, vers, laat } = require('./eerstvast')(sctx);
  const { vinger, uitgaveVan, waaromNiet, keur, opdracht, binding } = require('./entiteitbetaalkeur')(sctx);
  const onderweg = new Set();
  const euro = (c) => (Number(c || 0) / 100).toFixed(2);
  const oud = (s) => !(Date.parse(nu()) - Date.parse(s.laatst || s.at) < WACHT_MS);
  const loopt = (g, id) => { const u = uitgaveVan(g, id); return u && u.betaalGestart && !u.betaald ? u : null; };

  /* `open` telt de pogingen waarvan de uitkomst nog niet bekend is. Een start van
     voor 22 december 2026 heeft dat veld niet. Vaak was hij toen gewoon geweigerd, en
     naar buiten ging langs deze weg nog niets; na een kwartier telt hij niet meer mee. */
  function begin(g, u) {
    if (!u.betaalGestart) {
      u.betaalGestart = { entiteitId: g.w.entiteitId, door: g.l.id, at: nu(), open: 0 };
      u.betaalGestart.binding = binding(g, u);
      log(g.w, g.l, 'uitgave-betaalstart', u.id);
    }
    const s = u.betaalGestart;
    s.open = (Number.isInteger(s.open) ? s.open : oud(s) ? 0 : 1) + 1; s.laatst = nu();
    bewaar();
  }
  function vervalt(g, u) {
    delete u.betaalGestart;
    log(g.w, g.l, 'uitgave-betaalstart-vervallen', u.id); bewaar();
  }

  /* De bank voerde niets uit. Alleen een duidelijke nee sluit deze ene poging af. */
  async function mislukt(g, req, id, r) {
    if (geweigerd(r) && (productie || loopt(g, id))) await stap(g, req, (nuG) => {
      const u = loopt(nuG, id); if (!u) return;
      u.betaalGestart.open -= 1;
      if (u.betaalGestart.open < 1) vervalt(nuG, u); else bewaar();
    });
    return { status: (r && r.status) || 502, body: { error: (r && r.error) || 'De bank gaf geen antwoord.' } };
  }

  /* De bank boekt hier niets. Kan zij het niet vertellen, dan is het antwoord
     onbekend. */
  const vraagUitkomst = (b) => (kern.entiteitBetaal && typeof kern.entiteitBetaal.uitkomst === 'function' ? kern.entiteitBetaal.uitkomst(b) : null);
  async function nietBetaald(g, req, id, r) {
    const gestart = loopt(g, id);
    if (gestart && !oud(gestart.betaalGestart)) return 'De bank heeft de eerdere betaling nog niet bevestigd. Probeer het over een kwartier opnieuw, en betaal deze uitgave intussen niet op een andere manier.';
    if (gestart && !(r && r.nietGeboekt)) return 'Het is niet zeker of de eerdere betaling is uitgevoerd. Laat RTG dit nakijken voordat u deze uitgave op een andere manier betaalt.';
    if (gestart) await stap(g, req, (nuG) => { const u = loopt(nuG, id); if (u && oud(u.betaalGestart)) vervalt(nuG, u); });
    const na = vers(g), u = uitgaveVan(na, id), nog = u && waaromNiet(na, u);
    return 'De eerdere betaalpoging is niet uitgevoerd: er is niets betaald. ' + (nog ? nog.error : 'Kies opnieuw voor betalen als u dat nu wilt doen.');
  }

  function betaald(g, b, r, bezwaar) {
    const u = uitgaveVan(g, b.id);
    if (!u) return { ok: true, let: 'De bank heeft betaald, maar deze uitgave staat niet meer in de werkruimte. Noteer dit zelf.' };
    /* Wie tegelijk drukte, kreeg van de bank hetzelfde antwoord (idempotent); de
       notitie staat er dan al, en die blijft zoals hij was. */
    if (!u.betaald && u.betaalGestart && u.betaalGestart.binding && u.betaalGestart.binding !== binding(g, u))
      return { nee: { status: 409, body: { error: 'De betaalbron is gewijzigd terwijl de bank bezig was. Stem eerst de bankuitkomst af.' } } };
    if (!u.betaald) {
      const kenmerk = r.opdrachtId || r.boeking.id;
      u.betaald = { door: g.l.naam, lidId: g.l.id, kenmerk, via: 'entiteit', at: nu() };
      u.betaalBon = { vinger: vinger(g, b), antwoord: { ok: true, uitgave: { id: u.id, betaald: { ...u.betaald } },
        let: (bezwaar ? 'De bank had deze uitgave al betaald; dat is nu alsnog genoteerd' : 'Betaald vanaf de rekening van de entiteit') +
          (r.opdrachtId ? ' (SEPA-opdracht ' + r.opdrachtId + ', status ' + r.opdrachtStatus + ')' : '') + '.' +
          (['MISLUKT', 'TERUGGEBOEKT'].includes(r.opdrachtStatus) ? ' De bank heeft haar geweigerd; zie de stand van de uitgave.' : '') } };
      log(g.w, g.l, 'uitgave-betaald-entiteit', u.id, euro(u.waardeCenten) + ' ' + kenmerk);
      bewaar();
    }
    return u.betaalBon.antwoord;
  }

  /* De poging zelf: vastleggen, de bank, de uitkomst. `k` is wat ./entiteitbetaalkeur.js
     aan de deur zei; wie al een bezwaar had, start niets en vraagt alleen. */
  async function betaal(g, req, k) {
    const b = req.body, postgres = !productie && laat();
    if (!k || !k.bezwaar) k = await stap(g, req, (nuG) => {
      if (postgres && !(nuG.l && nuG.l.status === 'actief' && sctx.mag(nuG.l, 'geld')))
        return { nee: { status: 403, body: { error: 'Uw toegang tot deze werkruimte is zojuist gewijzigd. Er is niets betaald.', recht: 'geld' } } };
      const n = keur(nuG, b);
      if (n.nee) return n;
      if (!n.bezwaar) begin(nuG, n.u);
      return { g: productie ? { ...nuG, w: structuredClone(nuG.w) } : nuG, bezwaar: n.bezwaar, invoer: opdracht(nuG, n.u) };
    });
    if (k.nee) return k.nee;
    if (postgres) req.bijOpslagfout = NIET_VAST;
    g = k.g || g;
    const invoer = k.invoer || opdracht(g, k.u), vervolg = Object.assign(Object.create(req), { geenQuotum: true });
    const nuVan = () => (productie ? g : vers(g));
    const r = k.bezwaar ? await vraagUitkomst(invoer) : await kern.entiteitBetaal(invoer);
    if (!r || r.error) return k.bezwaar ? { status: 409, body: { error: await nietBetaald(nuVan(), vervolg, b.id, r) } } : mislukt(nuVan(), vervolg, b.id, r);
    if (!r.opdrachtId && !(r.boeking && r.boeking.id)) return { status: 502, body: { error: 'De bank bevestigde geen herleidbare opdracht of boeking.' } };
    let body;
    /* Verviel er intussen een goedkeuring of recht, dan noteert deze stap niets. De start blijft
       staan, en een nieuwe druk vraagt de bank en legt haar uitkomst alsnog vast. */
    if (productie) body = await stap(g, vervolg, (nuG) => {
      const u = uitgaveVan(nuG, b.id), nee = !k.bezwaar && u && !u.betaald && waaromNiet(nuG, u);
      return nee ? { nee: { status: 409, body: nee } } : betaald(nuG, b, r, k.bezwaar);
    });
    else await kern.bijeen(() => { body = betaald(vers(g), b, r, k.bezwaar); }, { duurzaam: true });
    return body.nee || { status: 200, body };
  }

  app.post('/api/bedrijf/uitgave/betaal', async (req, res) => {
    const antwoord = (x) => { res.status(x.status).json(x.body); };
    if (productie) return antwoord(await betaal(null, req, null));
    const g = werkPoort(req, res, 'geld'); if (!g) return;
    const k = keur(g, req.body);
    if (k.nee) return antwoord(k.nee);
    const sleutel = g.w.code + ':' + k.u.id;
    if (!laat()) return antwoord(await betaal(g, req, k));
    /* Op PostgreSQL staat de betaling pas vast na het antwoord. Wie intussen nog eens
       drukt, mag dus niet op het antwoord van de bank afgaan: hij leest het straks. */
    if (onderweg.has(sleutel)) return antwoord({ status: 409, body: { error: 'Deze betaling wordt op dit moment verwerkt. Laad over een paar tellen opnieuw: dan leest u of zij is uitgevoerd.' } });
    onderweg.add(sleutel);
    const klaar = new Promise((af) => { res.once('close', af); });
    try { antwoord(await betaal(g, req, k)); } finally { klaar.then(() => onderweg.delete(sleutel)); }
  });

  return {};
};
