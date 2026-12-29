/* Domein "supplier" (deelmodule van ./marketing.js): HET TEAMPOSTVAK VAN DE ZAAK
   (MARKETING.md par. 6.6a). De manager koppelt een RTMAIL-team waarvan HIJ met
   zijn eigen ledenaccount eigenaar is; een sessie zonder ledenaccount heeft
   geen teams en kan dus niets koppelen. Daarna beantwoordt Support ook dat
   postvak, en een goedgekeurd antwoord vertrekt vanaf het teamadres.

   Het team blijft van hem. Of de koppeling NU geldt, wordt daarom bij elke lezing
   en bij elk antwoord gevraagd (kern/marketing/teampost.js), en bij het koppelen
   ook: anders zegt het scherm "gekoppeld" terwijl er niets gelezen wordt. Geldt zij
   niet meer, dan zegt `lees` waarom, zonder naam.

   De uitgang kijkt bij goedkeuren opnieuw: is het team intussen ontkoppeld, of
   wacht de draad niet meer, dan gaat er niets de deur uit. De deuren zelf
   staan in ./marketing.js; hier staan de handlers. */
'use strict';
const { inDraad } = require('./marketing-uitgangen');

module.exports = (kern, marketing, uitgangen) => {
  const { managerOnly } = kern;
  const lidKey = (req) => (req.actor && req.actor.lidKey) || null;

  uitgangen.teampost = (code, v, aanroep) => {
    const team = marketing.teampost.team(code);
    const key = String((v.gastlijn || {}).key || '');
    if (!team || !key.startsWith('team:' + team + ':')) return { error: 'dit team is niet (meer) aan de zaak gekoppeld; er is niets gestuurd' };
    return inDraad(kern.zaakKanalen.teamdraden(code, team), v, 'als antwoord verstuurd vanuit het teampostvak',
      (draad) => kern.zaakKanalen.teamAntwoord(code, team, draad, v.concept, (aanroep && aanroep.actor && aanroep.actor.name) || null));
  };

  /* Help Docs (kern/marketing/support.js): een FAQ-pagina als voorstel op de balie. */
  const helpdocs = (req, res) => {
    if (!managerOnly(req, res)) return;
    const r = marketing.support.helpDocs(req.supplier.code);
    return r.error ? res.status(r.status || 400).json(r) : res.json(r);
  };
  const lees = (req, res) => {
    if (!managerOnly(req, res)) return;
    res.json({ ok: true, ...marketing.teampost.stand(req.supplier.code), teams: kern.zaakKanalen.eigenTeams(lidKey(req)),
      uitleg: lidKey(req) ? null : 'U bent niet met een ledenaccount ingelogd; alleen dan zijn er eigen teams om te koppelen.' });
  };
  const zet = (req, res) => {
    if (!managerOnly(req, res)) return;
    const teamId = (req.body || {}).team ? String(req.body.team) : null;
    if (teamId && !kern.zaakKanalen.teamIsVan(teamId, lidKey(req)))
      return res.status(403).json({ error: 'Alleen een team waarvan u zelf eigenaar bent, kan aan de zaak worden gekoppeld.' });
    if (teamId && !kern.zaakKanalen.teamNu(req.supplier.code, teamId).ok)
      return res.status(403).json({ error: 'U staat met uw eigen ledenaccount niet als beheerder bij deze zaak. Alleen dan kunt u een team koppelen.' });
    const r = marketing.teampost.zet(req.supplier.code, teamId, req.actor && req.actor.name);
    return r.error ? res.status(r.status || 400).json(r) : res.json(r);
  };
  return { helpdocs, lees, zet };
};

/* Wat Support leest (kern/marketing/support.js), door de smalle ingang. */
module.exports.bronnen = (kern) => {
  const zk = () => kern.zaakKanalen;
  return { gastchat: (c) => zk().gastchats(c), gastOpen: (c, key) => zk().gastOpen(c, key), postvak: (c) => zk().postdraden(c), tickets: (c) => zk().tickets(c),
    team: (c, id) => zk().teamdraden(c, id), teamNu: (c, id) => zk().teamNu(c, id) };
};
