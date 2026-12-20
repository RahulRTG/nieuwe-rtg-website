/* Domein "supplier" (deelmodule): HET MARKETINGTEAM van een zaak.

   De motor staat in kern/marketing/ (MARKETING.md par. 1); hier staan alleen de
   deuren. Twee grenzen die hier gelden en niet in de motor:

   DE ZAAK KOMT UIT HET TOKEN, nooit uit het verzoek (zoals ./btw.js): anders
   herschrijft elke manager het merk van de buurman.

   ALLEEN DE MANAGER: de balie spreekt namens de zaak naar buiten, en dat is het
   besluit van de gemachtigde (zoals ./agent.js). Een medewerker krijgt 403. */
'use strict';

module.exports = (kern, deuren) => {
  const { app, db, save, schoon, supplierAuth, managerOnly } = kern;
  /* De uitgangen (De Salon, RTMAIL, de website) worden hier aangereikt; zie ./marketing-uitgangen.js. */
  const uitgangen = require('./marketing-uitgangen')(kern, deuren);
  /* De draaiboeken lezen het klantenboek door de smalle ingang (opzet/kanalentoegang.js). */
  const marketing = require('../../kern/marketing')({ db, save, schoon, uitgangen, klanten: (code) => kern.zaakKanalen.klanten(code),
    /* Search: de eigen site en de zoektellingen. */
    web: { stand: (code) => kern.zaakKanalen.vindbaarheid(code), leeg: () => kern.zaakKanalen.leegZoekwoorden() },
    /* Analytics Loop: dagcijfers en Salon-tellingen, alleen aantallen. */
    cijfers: (code, dag) => kern.zaakKanalen.dagcijfers(code, dag),
    salon: (code, ids) => kern.zaakKanalen.salonCijfers(code, ids),
    /* Finance: open facturen en inkomende boekingen. */
    finance: (code) => kern.zaakKanalen.financeStand(code),
    /* Support leest gastchats, draden in het zaakpostvak en Werk OS-tickets
       waarin de ander het laatste woord heeft. */
    support: { gastchat: (c) => kern.zaakKanalen.gastchats(c), postvak: (c) => kern.zaakKanalen.postdraden(c),
      tickets: (c) => kern.zaakKanalen.tickets(c), team: (id) => kern.zaakKanalen.teamdraden(id) },
    /* Pipeline leest de offertes, het klantenboek en de open facturen van de zaak. */
    pipeline: { offertes: (c, nu) => kern.zaakKanalen.offertes(c, nu), klanten: (c) => kern.zaakKanalen.klanten(c),
      facturen: (c) => kern.zaakKanalen.financeStand(c).open },
    /* Delivery leest de lopende klussen (akkoord of ingepland) van de zaak. */
    delivery: { klussen: (c, nu) => kern.zaakKanalen.klussen(c, nu) },
    /* Month-End Close en Spend Tracking in de ochtend: alleen lezen. */
    financeOchtend: { afsluiting: (c, nu) => kern.zaakKanalen.afsluiting(c, nu), uitgaven: (c, nu) => kern.zaakKanalen.uitgaven(c, nu) } });

  const antwoord = (res, r) => (r && r.error) ? res.status(r.status || 400).json(r) : res.json(r);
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
    /* De marketingochtend rijdt mee: een lezing op dezelfde balie, zonder eigen deur. */
    const l = marketing.balie.lijst(req.supplier.code);
    antwoord(res, l.error ? l : { ...l, ochtend: marketing.ochtend.lees(req.supplier.code) });
  });

  app.post('/api/supplier/marketing/balie/voorstel', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.balie.voorstel(req.supplier.code, req.body, wie(req)));
  });

  app.post('/api/supplier/marketing/balie/beslis', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, await marketing.balie.beslis(req.supplier.code, req.body, wie(req), { supplier: req.supplier, actor: req.actor }));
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

  /* De Finance-afdeling (kern/marketing/finance.js): voorstellen op de balie, niets uitgevoerd. */
  app.post('/api/supplier/marketing/finance/herinneringen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.herinneringen(req.supplier.code));
  });
  app.post('/api/supplier/marketing/finance/koppelen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.koppelen(req.supplier.code));
  });

  /* De Invoice Writer: de opdracht van de manager wordt een factuurvoorstel op de balie; geboekt na goedkeuren. */
  app.post('/api/supplier/marketing/finance/factuur', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.finance.factuurVoorstel(req.supplier.code, schoon((req.body || {}).opdracht, 400)));
  });
  /* De Pipeline-afdeling (kern/marketing/pipeline.js): opvolgen legt voorstellen op
     de balie; de voorbereiding is een lezing en bewaart niets. */
  app.post('/api/supplier/marketing/pipeline/opvolgen', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.pipeline.opvolgen(req.supplier.code));
  });
  app.post('/api/supplier/marketing/pipeline/voorbereiding', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.pipeline.belvoorbereiding(req.supplier.code, (req.body || {}).klant));
  });
  /* De Delivery-afdeling (kern/marketing/delivery.js): voorstellen op de balie, niets verstuurd. */
  app.post('/api/supplier/marketing/delivery/kickoff', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.delivery.kickoffs(req.supplier.code));
  });
  app.post('/api/supplier/marketing/delivery/updates', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.delivery.updates(req.supplier.code));
  });
  /* De Support-afdeling (kern/marketing/support.js): antwoorden op de balie, niets verstuurd. */
  app.post('/api/supplier/marketing/support/antwoorden', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.support.antwoordVoorstellen(req.supplier.code));
  });

  /* Teampostvak en Help Docs (./marketing-teampost.js); Outreach en Research (./marketing-buiten.js). */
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
  /* Een agent legt een opzet op de balie; hij publiceert niets (kern/marketing/agents.js). */
  app.post('/api/supplier/marketing/agent', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    antwoord(res, marketing.agents.schrijf(req.supplier.code, req.body, wie(req)));
  });
};
