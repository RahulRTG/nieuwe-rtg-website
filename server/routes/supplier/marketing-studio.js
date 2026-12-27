/* Domein "supplier" (deelmodule van ./marketing.js): DE REST VAN HET TEAM
   (kern/marketing/studio.js): de Scheduler, Comment & DM, de Trend Spotter, de
   Audience Researcher, de Graphic Designer en de Lead Magnet. De deuren staan in
   ./marketing.js; hier staan de handlers en de bronnen die zij alleen LEZEN. Wat er
   na goedkeuren op De Salon gebeurt staat in ./marketing-salon.js, die ook de
   Salon-deur aanreikt; hier wordt db.data niet aangeraakt. */
'use strict';

module.exports = (kern, marketing, uitgangen, deuren) => {
  const { db, save, managerOnly } = kern;
  const aanmelding = require('../../kern/marketing/aanmelding')({ db, save });
  const { posts, zaak, beeld, campagnes, moment } = require('./marketing-salon')(kern, uitgangen, deuren);
  const studio = require('../../kern/marketing/studio')({ dossier: marketing.dossier, balie: marketing.balie, bron: {
    zaakPosts: (code) => posts().filter((p) => p.partnerCode === code).slice(0, 50),
    // alleen wat iedereen mag lezen telt mee in een trend
    allePosts: () => posts().filter((p) => !p.publiek || p.publiek === 'iedereen'),
    klanten: (code) => kern.zaakKanalen.klanten(code),
    volgers: (code) => { const s = zaak(code); return (s && s.salon && Array.isArray(s.salon.volgers)) ? s.salon.volgers.length : 0; },
    aangemeld: (code) => aanmelding.stand(code),
    naam: (code) => { const s = zaak(code); return s ? s.name : null; },
    campagnes, moment,
    sitePlan: (code) => ((kern.zaakKanalen.vindbaarheid(code) || {}).site || {}).plan || null
  } });

  const stuur = (res, r) => (r && typeof r.then === 'function')
    ? r.then((x) => stuur(res, x), () => res.status(500).json({ error: 'Er ging iets mis bij het schrijven.' }))
    : (r && r.error ? res.status(r.status || 400).json(r) : res.json(r));
  /* Comment & DM krijgt het lokale model na zijn opzet (kern/marketing/proza.js). */
  const postTekst = (code, id) => { const p = posts().find((x) => x.partnerCode === code && String(x.id) === String(id)); return p ? String(p.text || p.caption || '').slice(0, 600) || null : null; };
  const reactiesMetModel = marketing.metModel((c) => studio.reactieVoorstellen(c), { post: postTekst });
  const alleen = (f) => (req, res) => { if (managerOnly(req, res)) stuur(res, f(req.supplier.code)); };
  return {
    planning: alleen((c) => studio.planOverzicht(c)),
    reacties: alleen((c) => reactiesMetModel(c)),
    trends: alleen((c) => studio.trendLezing(c)),
    publiek: alleen((c) => studio.publiekLezing(c)),
    beeld: alleen((c) => beeld.keuze(c)),
    leadmagnet: alleen((c) => studio.leadMagneet(c))
  };
};
