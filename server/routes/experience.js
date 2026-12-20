/* De dunne HTTP-laag van het Experience Platform. Alle mutaties gaan naar de
   Action Broker; projections blijven alleen-lezen. */
'use strict';

module.exports = (app, auth, experience, bedrijfVoor) => {
  const { principalVoorSession } = require('../kern/economie/principal');
  const lid = (req, res, next) => req.session.tier === 'guest'
    ? res.status(403).json({ error: 'Het persoonlijke Experience Platform is voor ingelogde leden.' })
    : next();
  const stuur = (res, r) => {
    if (!r || r.error) return res.status((r && r.status) || 400).json({
      error: (r && r.error) || 'Onbekende fout.', code: r && r.code
    });
    res.json(r);
  };
  const heeftWerkruimte = req => Object.hasOwn(req.body || {}, 'werkruimte');
  // Een medewerker werkt op het organisatiecontract, ook met een gratis
  // persoonlijk account. De zakelijke eigenaar controleert account, sessie,
  // werkruimte en actuele rollen opnieuw; dit verleent geen persoonlijke pas.
  const werkOfLid = (req, res, next) => heeftWerkruimte(req) &&
      /^user-\d+$/.test(req.session.key || '') && req.session.account
    ? next() : lid(req, res, next);
  async function zakelijk(req, res, methode) {
    res.set('Cache-Control', 'private, no-store');
    if (typeof req.documentAuthority !== 'function')
      return res.status(503).json({ error: 'De actuele sessiecontrole is niet beschikbaar.', code: 'WORK_AUTHORITY_UNAVAILABLE' });
    if (req.body.world && req.body.world !== 'work')
      return res.status(400).json({ error: 'Een werkruimte hoort bij WorkOS.', code: 'WORK_WORLD_REQUIRED' });
    try {
      if (typeof experience[methode] !== 'function') throw new Error('Zakelijke runtime ontbreekt');
      const uit = await experience[methode](req);
      return res.status(uit.status).json(uit.body);
    } catch (_) {
      // Geen terugval op een persoonlijke of oude bedrijfsroute. Bij een
      // onzekere uitvoeringsuitkomst blijft dezelfde idempotencysleutel nodig.
      return res.status(503).json({ error: 'De zakelijke uitkomst kon niet betrouwbaar worden bevestigd.',
        code: 'WORK_RESULT_UNCONFIRMED' });
    }
  }

  app.post('/api/experience/bootstrap', auth, lid, (req, res) =>
    stuur(res, experience.bootstrap({ key: req.session.key, world: req.body.world,
      contextId: req.body.contextId, economicPrincipalRef: principalVoorSession(req.session) })));

  app.post('/api/experience/projection', auth, werkOfLid, async (req, res) => {
    const args = { key: req.session.key, world: req.body.world,
      contextId: req.body.contextId, economicPrincipalRef: principalVoorSession(req.session) };
    if (Object.hasOwn(req.body, 'werkruimte')) {
      if (req.body.world !== 'work')
        return res.status(400).json({ error: 'Een werkruimte hoort bij WorkOS.' });
      const bedrijf = bedrijfVoor && bedrijfVoor();
      if (!bedrijf || typeof bedrijf.leesExperienceWerkruimte !== 'function')
        return res.status(503).json({ error: 'De zakelijke context is niet beschikbaar.' });
      try {
        return await bedrijf.leesExperienceWerkruimte(req, res, workspaceView =>
          stuur(res, experience.projection({ ...args, workspaceView })));
      } catch (_) {
        if (!res.headersSent) return res.status(503).json({ error: 'De zakelijke context kon niet actueel worden gelezen.' });
        return;
      }
    }
    stuur(res, experience.projection(args));
  });

  app.post('/api/experience/network', auth, lid, (req, res) => {
    stuur(res, experience.network({ key: req.session.key, body: req.body || {},
      economicPrincipalRef: principalVoorSession(req.session) }));
  });
  app.post('/api/living-world/view', auth, lid, (req, res) =>
    stuur(res, experience.livingWorldView(req.session.key, req.body || {})));

  app.post('/api/experience/resume', auth, lid, (req, res) =>
    stuur(res, experience.resumeZet(req.session.key, req.body || {}, principalVoorSession(req.session))));

  app.post('/api/experience/intent/preview', auth, werkOfLid, async (req, res) => {
    if (heeftWerkruimte(req)) return zakelijk(req, res, 'previewWerkruimte');
    if (req.body.intent === 'workos.command.execute')
      return res.status(400).json({ error: 'Kies eerst uw zakelijke werkruimte.', code: 'WORKOS_WORKSPACE_REQUIRED' });
    try { stuur(res, await experience.previewVastleggen(req.session.key, req.body || {}, principalVoorSession(req.session), req.routeBeleid)); }
    catch (_) { res.status(503).json({ error: 'Het voorstel kon niet betrouwbaar worden vastgelegd.' }); }
  });

  app.post('/api/experience/intent/execute', auth, werkOfLid, async (req, res) => {
    /* Alleen een eigen body: een body die als gewoon veld ERBIJ hangt aan
       Object.prototype, bij een verzoek zonder eigen body, is hier geen
       invoer: experience.execute krijgt dan {} en de zakelijke runtime wordt
       niet geroepen. De poort werkOfLid leest req.body nog via het prototype. */
    const body = (Object.hasOwn(req, 'body') && req.body) || {};
    if (Object.hasOwn(body, 'werkruimte')) return zakelijk(req, res, 'executeWerkruimte');
    try { stuur(res, await experience.execute(req.session.key, body, req.routeBeleid)); }
    catch (e) { res.status(500).json({ error: 'De actie kon niet betrouwbaar worden afgerond.' }); }
  });

  app.post('/api/experience/evidence', auth, werkOfLid, (req, res) => {
    if (heeftWerkruimte(req)) return zakelijk(req, res, 'evidenceWerkruimte');
    return stuur(res, experience.evidence(req.session.key, Number(req.body.limit) || 25));
  });
};
