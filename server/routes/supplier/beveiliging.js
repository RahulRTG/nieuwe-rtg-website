/* Domein "supplier" (deelmodule): het beveiligings-commandocentrum. De manager
   plant het rooster (of laat de AI het overnemen), bewaakt het budget, beheert
   posten en handelt inzetaanvragen en incidenten af. De bewaker gebruikt de PDA
   (op staffId): eigen diensten, inklokken op post, patrouillerondes, incidenten
   melden en de SOS-noodknop. Draait op kern/beveiliging. */
const logboekzicht = require('../../kern/leverancier/logboekzicht');
const personeelzicht = require('../../kern/leverancier/personeelzicht');
module.exports = (kern) => {
  const {
    app, express, supplierAuth, managerOnly, beveiligingZaak
  } = kern;

  // alle endpoints gelden alleen voor een beveiligingsteam
  function eisBeveiliging(req, res) {
    if (beveiligingZaak.bevIsBeveiliging(req.supplier)) return true;
    res.status(409).json({ error: 'Deze functie is er voor beveiligingsteams.' });
    return false;
  }
  const foto = express.json({ limit: '3mb' }); // incidenten met bodycam-foto

  /* ---- commandocentrum ---- */
  app.post('/api/supplier/beveiliging/command', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const c = beveiligingZaak.bevCommand(req.supplier);
    /* Wie er op dienst is ziet iedereen; de in- en uitkloktijden en plekIn (besluit 1A) van een collega
       alleen een manager -- dezelfde bron als het rooster hieronder
       (kern/leverancier/logboekzicht.js, besluit 11 oktober 2026). */
    if (c && Array.isArray(c.opDienst))
      c.opDienst = c.opDienst.map((d) => logboekzicht.kloktijdenVoor(d, req.actor, d.guardId));
    res.json(Object.assign(c, { shifts: beveiligingZaak.BEVEILIGING_SHIFTS, ernsten: beveiligingZaak.BEVEILIGING_ERNST }));
  });
  app.post('/api/supplier/beveiliging/functie', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevZetFunctie(req.supplier, String(req.body.id || ''), req.body.aan !== false);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* ---- posten/objecten ---- */
  app.post('/api/supplier/beveiliging/post', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevZetPost(req.supplier, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/post/weg', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevVerwijderPost(req.supplier, String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* ---- budget ---- */
  app.post('/api/supplier/beveiliging/budget', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    if (req.body && (req.body.periodeUren != null || req.body.tariefUur != null)) {
      if (!managerOnly(req, res)) return;
      const r = beveiligingZaak.bevZetBudget(req.supplier, req.body);
      return res.json(r);
    }
    res.json({ ok: true, budget: beveiligingZaak.bevBudget(req.supplier, { maand: req.body && req.body.maand }) });
  });

  /* ---- rooster ---- */
  app.post('/api/supplier/beveiliging/rooster', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevRooster(req.supplier, req.body && req.body.van, req.body && req.body.dagen);
    /* Het rooster ziet iedereen; de in- en uitkloktijden en plekIn (besluit 1A) van een collega alleen
       een manager (kern/leverancier/logboekzicht.js, besluit 11 oktober 2026). */
    for (const dag of (r && r.dagen) || []) for (const p of dag.posten || []) for (const sh of p.shifts || [])
      sh.bezet = (sh.bezet || []).map((d) => personeelzicht.afwezigRedenVoor(
        logboekzicht.kloktijdenVoor(d, req.actor, d.guardId), req.actor, d.guardId));   // B1: geen verlofsoort voor een collega
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/dienst', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevZetDienst(req.supplier, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/dienst/weg', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevSchrapDienst(req.supplier, String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/planauto', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevPlanAuto(req.supplier, req.body && req.body.datum);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* ---- inzetaanvragen ---- */
  app.post('/api/supplier/beveiliging/aanvraag', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevAanvraag(req.supplier, req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/aanvragen', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    res.json(beveiligingZaak.bevAanvraagLijst(req.supplier));
  });
  app.post('/api/supplier/beveiliging/aanvraag/beslis', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevBeslisAanvraag(req.supplier, String(req.body.ref || ''), String(req.body.actie || ''), { autoPlan: req.body.autoPlan });
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/incident/beslis', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res) || !managerOnly(req, res)) return;
    const r = beveiligingZaak.bevBeslisIncident(req.supplier, String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  /* ---- PDA: de bewaker (op staffId) ---- */
  function gid(req) { return req.actor && req.actor.staffId != null ? req.actor.staffId : null; }
  app.post('/api/supplier/beveiliging/pda/diensten', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    res.json(beveiligingZaak.bevMijnDiensten(req.supplier.code, gid(req)));
  });
  app.post('/api/supplier/beveiliging/pda/inklok', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    /* lat/lng gaan hier NIET meer in: de kern bewaarde ze op de dienst en niemand
       las ze ooit (zie kern/beveiliging/pda/patrouille.js). Een client die ze
       nog meestuurt wordt gewoon genegeerd. */
    const r = beveiligingZaak.bevInklok(req.supplier.code, gid(req), String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/uitklok', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevUitklok(req.supplier.code, gid(req), String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/ronde/start', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevRondeStart(req.supplier.code, gid(req), String(req.body.postId || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/ronde/checkpoint', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevRondeCheckpoint(req.supplier.code, gid(req), String(req.body.id || ''), req.body.naam); // geen GPS: het controlepunt bewijst de ronde (N19)
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/ronde/klaar', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevRondeKlaar(req.supplier.code, gid(req), String(req.body.id || ''));
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/incident', supplierAuth, foto, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevMeldIncident(req.supplier.code, gid(req), req.body || {});
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
  app.post('/api/supplier/beveiliging/pda/sos', supplierAuth, (req, res) => {
    if (!eisBeveiliging(req, res)) return;
    const r = beveiligingZaak.bevSos(req.supplier.code, gid(req), req.body.lat, req.body.lng);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });
};
