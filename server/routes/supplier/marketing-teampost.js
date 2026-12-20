/* Domein "supplier" (deelmodule van ./marketing.js): HET TEAMPOSTVAK VAN DE ZAAK
   (MARKETING.md par. 6.6a). De manager koppelt een RTMAIL-team waarvan HIJ met
   zijn eigen ledenaccount eigenaar is; een sessie zonder ledenaccount heeft
   geen teams en kan dus niets koppelen. Daarna beantwoordt Support ook dat
   postvak, en een goedgekeurd antwoord vertrekt vanaf het teamadres.

   De uitgang kijkt bij goedkeuren opnieuw: is het team intussen ontkoppeld, of
   wacht de draad niet meer, dan gaat er niets de deur uit. */
'use strict';

module.exports = (kern, marketing, uitgangen) => {
  const { app, supplierAuth, managerOnly } = kern;
  const lidKey = (req) => (req.actor && req.actor.lidKey) || null;

  uitgangen.teampost = (code, v, aanroep) => {
    const k = marketing.teampost.koppeling(code);
    const key = String((v.gastlijn || {}).key || '');
    if (!k || !key.startsWith('team:' + k.teamId + ':')) return { error: 'dit team is niet (meer) aan de zaak gekoppeld; er is niets gestuurd' };
    const r = kern.zaakKanalen.teamAntwoord(k.teamId, key, v.concept, (aanroep && aanroep.actor && aanroep.actor.name) || null);
    return r.error ? { error: r.error } : { ok: true, uitkomst: 'als antwoord verstuurd vanuit het teampostvak aan ' + ((v.gastlijn && v.gastlijn.gast) || 'de afzender') };
  };

  /* Help Docs (kern/marketing/support.js): een FAQ-pagina als voorstel op de balie. */
  app.post('/api/supplier/marketing/support/helpdocs', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = marketing.support.helpDocs(req.supplier.code);
    return r.error ? res.status(r.status || 400).json(r) : res.json(r);
  });
  app.post('/api/supplier/marketing/teampost', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const k = marketing.teampost.koppeling(req.supplier.code);
    res.json({ ok: true, koppeling: k, teams: kern.zaakKanalen.eigenTeams(lidKey(req)),
      uitleg: lidKey(req) ? null : 'U bent niet met een ledenaccount ingelogd; alleen dan zijn er eigen teams om te koppelen.' });
  });
  app.post('/api/supplier/marketing/teampost/zet', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const teamId = (req.body || {}).team ? String(req.body.team) : null;
    if (teamId && !kern.zaakKanalen.teamIsVan(teamId, lidKey(req)))
      return res.status(403).json({ error: 'Alleen een team waarvan u zelf eigenaar bent, kan aan de zaak worden gekoppeld.' });
    const r = marketing.teampost.zet(req.supplier.code, teamId, req.actor && req.actor.name);
    return r.error ? res.status(r.status || 400).json(r) : res.json(r);
  });
};
