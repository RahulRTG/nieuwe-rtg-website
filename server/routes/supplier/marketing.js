/* Domein "supplier" (deelmodule): HET MARKETINGTEAM van een zaak.

   De motor staat in kern/marketing/; hier staan de deuren. De zaak komt uit het
   token, nooit uit het verzoek, en alleen de manager mag (een medewerker 403). */
'use strict';

module.exports = (kern, deuren) => {
  const { app, db, save, schoon, supplierAuth, managerOnly } = kern;
  /* De uitgangen (De Salon, RTMAIL, de website) worden hier aangereikt; zie ./marketing-uitgangen.js. */
  /* De zuivere Finance-controle leest pas bij beslissen, na deze montage. */
  let marketing;
  const uitgangen = require('./marketing-uitgangen')(kern, deuren, (code, v) => marketing.finance.controleer(code, v));
  /* De draaiboeken lezen het klantenboek door de smalle ingang (opzet/kanalentoegang.js). */
  marketing = require('../../kern/marketing')({ db, save, schoon, model: kern.anthropic, uitgangen, klanten: (code) => kern.zaakKanalen.klanten(code),
    /* De Search-afdeling leest de eigen site en de zoektellingen door dezelfde ingang. */
    web: { stand: (code) => kern.zaakKanalen.vindbaarheid(code) },
    /* De Analytics Loop leest dagcijfers en Salon-tellingen door dezelfde ingang: alleen aantallen. */
    cijfers: (code, dag) => kern.zaakKanalen.dagcijfers(code, dag),
    salon: (code, ids) => kern.zaakKanalen.salonCijfers(code, ids),
    finance: (code) => kern.zaakKanalen.financeStand(code),
    gastToegang: (code, bron) => kern.zaakKanalen.gastToegang(code, bron),
    support: { gastchat: (c) => kern.zaakKanalen.gastchats(c), postvak: (c) => kern.zaakKanalen.postdraden(c),
      tickets: (c) => kern.zaakKanalen.tickets(c), team: (id) => kern.zaakKanalen.teamdraden(id) },
    pipeline: { offertes: (c, nu) => kern.zaakKanalen.offertes(c, nu), kansen: (c, nu) => kern.zaakKanalen.werkKansen(c, nu),
      klanten: (c) => kern.zaakKanalen.klanten(c), facturen: (c) => kern.zaakKanalen.financeStand(c).open },
    delivery: { klussen: (c, nu) => kern.zaakKanalen.klussen(c, nu), projecten: (c) => kern.zaakKanalen.werkProjecten(c) },
    financeOchtend: { afsluiting: (c, nu) => kern.zaakKanalen.afsluiting(c, nu), uitgaven: (c, nu) => kern.zaakKanalen.uitgaven(c, nu) } });

  /* Met een lokaal model geeft een afdeling een belofte (kern/marketing/proza.js). */
  const antwoord = (res, r) => (r && typeof r.then === 'function') ? r.then((x) => antwoord(res, x), () => res.status(500).json({ error: 'Er ging iets mis bij het schrijven.' }))
    : (r && r.error) ? res.status(r.status || 400).json(r) : res.json(r);
  const wie = (req) => (req.actor && req.actor.name) || 'manager';

  app.post('/api/supplier/marketing/dossier', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.dossier.lees(req.supplier.code));
  });

  app.post('/api/supplier/marketing/dossier/zet', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.dossier.zet(req.supplier.code, req.body, wie(req)));
  });

  app.post('/api/supplier/marketing/balie', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    /* De ochtend en de startgids rijden mee: lezingen op dezelfde balie, zonder eigen deur. */
    const l = marketing.balie.lijst(req.supplier.code);
    antwoord(res, l.error ? l : { ...l, ochtend: marketing.ochtend.lees(req.supplier.code), start: marketing.start.stand(req.supplier.code) });
  });

  app.post('/api/supplier/marketing/balie/voorstel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.balie.voorstel(req.supplier.code, req.body, wie(req)));
  });

  app.post('/api/supplier/marketing/balie/beslis', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.balie.beslis(req.supplier.code, req.body, wie(req), { supplier: req.supplier, actor: req.actor,
      actueel: () => typeof req.zaakAuthority === 'function' && req.zaakAuthority({ manager: true }) === true }));
  });

  /* De draaiboeken (kern/marketing/draaiboeken.js): de zaak ziet hoeveel leden in
     een regel vallen, nooit wie. Starten legt een voorstel op de balie; pas de
     goedkeuring daar verstuurt. */
  app.post('/api/supplier/marketing/draaiboek', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const b = req.body || {};
    antwoord(res, b.draaiboek ? marketing.draaiboeken.tel(req.supplier.code, b) : marketing.draaiboeken.lijst(req.supplier.code));
  });

  app.post('/api/supplier/marketing/draaiboek/start', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.draaiboeken.start(req.supplier.code, req.body, wie(req)));
  });

  /* De Repurposer (kern/marketing/hergebruik.js): een goedgekeurd stuk wordt
     voorstellen voor de andere uitgangen. Hij legt alleen voorstellen op de balie. */
  app.post('/api/supplier/marketing/hergebruik', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.repurposer.hergebruik(req.supplier.code, req.body, wie(req)));
  });

  /* Vindbaarheid in de RTG-browser (kern/marketing/vindbaar.js): lezen wat er
     staat en geteld is, en de SEO Writer een voorstel op de balie laten leggen. */
  app.post('/api/supplier/marketing/vindbaarheid', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.vindbaar.lees(req.supplier.code));
  });

  app.post('/api/supplier/marketing/vindbaarheid/voorstel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.vindbaar.seoVoorstel(req.supplier.code, wie(req)));
  });

  /* De Analytics Loop (kern/marketing/analyse.js): wat goedgekeurde voorstellen opleverden. */
  app.post('/api/supplier/marketing/analyse', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.analyse.lees(req.supplier.code));
  });

  /* Finance (kern/marketing/finance.js): voorstellen op de balie. */
  app.post('/api/supplier/marketing/finance/herinneringen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.herinneringen(req.supplier.code));
  });
  app.post('/api/supplier/marketing/finance/koppelen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.koppelen(req.supplier.code));
  });

  /* De Invoice Writer: een factuurvoorstel, geboekt na goedkeuren. */
  app.post('/api/supplier/marketing/finance/factuur', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.factuurVoorstel(req.supplier.code, schoon((req.body || {}).opdracht, 400)));
  });
  /* Pipeline (kern/marketing/pipeline.js): voorstellen op de balie; de voorbereiding bewaart niets. */
  app.post('/api/supplier/marketing/pipeline/opvolgen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.pipeline.opvolgen(req.supplier.code));
  });
  app.post('/api/supplier/marketing/pipeline/voorbereiding', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.pipeline.belvoorbereiding(req.supplier.code, (req.body || {}).klant));
  });
  /* Delivery (kern/marketing/delivery.js): voorstellen op de balie. */
  app.post('/api/supplier/marketing/delivery/kickoff', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.delivery.kickoffs(req.supplier.code));
  });
  app.post('/api/supplier/marketing/delivery/updates', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.delivery.updates(req.supplier.code));
  });
  /* Support (kern/marketing/support.js): antwoorden op de balie. */
  app.post('/api/supplier/marketing/support/antwoorden', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.support.antwoordVoorstellen(req.supplier.code));
  });

  /* Teampostvak en Help Docs (./marketing-teampost.js); Outreach en Research (./marketing-buiten.js);
     Scheduler, Comment & DM, Trend, Audience, Graphic en Lead Magnet (./marketing-studio.js). */
  const tp = require('./marketing-teampost')(kern, marketing, uitgangen);
  app.post('/api/supplier/marketing/teampost', supplierAuth, tp.lees);
  app.post('/api/supplier/marketing/teampost/zet', supplierAuth, tp.zet);
  app.post('/api/supplier/marketing/support/helpdocs', supplierAuth, tp.helpdocs);
  const bu = require('./marketing-buiten')(kern, marketing, uitgangen);
  app.post('/api/supplier/marketing/outreach/openers', supplierAuth, bu.openers);
  app.post('/api/supplier/marketing/research/markt', supplierAuth, bu.markt);
  app.post('/api/supplier/marketing/research/briefs', supplierAuth, bu.briefs);
  app.post('/api/supplier/marketing/analyse/mailkliks', supplierAuth, bu.mailkliks);
  app.post('/api/supplier/marketing/analyse/campagnes', supplierAuth, bu.campagnes);
  app.post('/api/supplier/marketing/analyse/campagnes/maak', supplierAuth, bu.campagneMaak);
  const st = require('./marketing-studio')(kern, marketing, uitgangen, deuren);
  app.post('/api/supplier/marketing/planning', supplierAuth, st.planning);
  app.post('/api/supplier/marketing/salon/reacties', supplierAuth, st.reacties);
  app.post('/api/supplier/marketing/research/trends', supplierAuth, st.trends);
  app.post('/api/supplier/marketing/research/publiek', supplierAuth, st.publiek);
  app.post('/api/supplier/marketing/beeld', supplierAuth, st.beeld);
  app.post('/api/supplier/marketing/leadmagnet', supplierAuth, st.leadmagnet);
  /* Een agent legt een opzet op de balie; hij publiceert niets (kern/marketing/agents.js). */
  app.post('/api/supplier/marketing/agent', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.agents.schrijf(req.supplier.code, req.body, wie(req)));
  });
};
