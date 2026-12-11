/* Domein "supplier" (deelmodule): content creator. Draait op de gedeelde kern.
   De carriere-app van een content creator: profiel, platforms, tarieven,
   portfolio, content-kalender en de AI content/script-helper. De logica zit in
   kern/creator.js. Samenwerkingen en financien lopen via de gedeelde lagen. */
module.exports = (kern) => {
  const { app, creator, logActivity, managerOnly, sseToSupplier, supplierAuth } = kern;

  function isCreator(s, res) {
    if (!creator.isCreator(s)) { res.status(409).json({ error: 'Dit is geen content-creator-account.' }); return false; }
    return true;
  }
  function sync(s) { sseToSupplier(s.code, 'sync', { scope: 'creator' }); }
  function overzicht(s, actor) {
    const o = creator.overzicht(s);
    if (actor && actor.manager) o.groei = creator.groeiOverzicht(s, actor);
    return o;
  }

  app.post('/api/supplier/creator/overzicht', supplierAuth, (req, res) => {
    const s = req.supplier; if (!isCreator(s, res)) return;
    res.json(overzicht(s, req.actor));
  });

  /* De paden staan voluit: een opgebouwd pad ziet scripts/schakelbaar.js niet,
     en wat die census niet ziet is vanuit de boardroom niet uit te zetten
     (scripts/check.js regel 45). De drie controles -- manager, creator-cap en
     het opslaan -- blijven op EEN plek staan. */
  const beheerDoe = (fn) => (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isCreator(s, res)) return;
    const r = creator[fn](s, req.body || {});
    if (r.error) return res.status(400).json(r);
    sync(s); res.json(overzicht(s, req.actor));
  };

  app.post('/api/supplier/creator/profiel', supplierAuth, beheerDoe('zetProfiel'));
  app.post('/api/supplier/creator/platform', supplierAuth, beheerDoe('zetPlatform'));
  app.post('/api/supplier/creator/tarief', supplierAuth, beheerDoe('zetTarief'));
  app.post('/api/supplier/creator/portfolio', supplierAuth, beheerDoe('zetPortfolio'));
  app.post('/api/supplier/creator/idee', supplierAuth, beheerDoe('zetIdee'));

  /* Manager en eigenaar komen uit de sessie, nooit uit het verzoek. Een
     antwoord volgt pas NA de duurzame mutatie; een opslagfout krijgt geen sync. */
  const groeiDoe = fn => async (req, res, next) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isCreator(s, res)) return;
    try {
      const r = await creator[fn](s, req.body || {}, req.actor);
      if (r.error) return res.status(r.status || 400).json(r);
      if (!r.herhaald) sync(s);
      res.json({ ...overzicht(s, req.actor), ontvangst: r.ontvangst, herhaald: r.herhaald });
    } catch (e) { next(e); }
  };
  app.post('/api/supplier/creator/doel', supplierAuth, groeiDoe('zetDoel'));
  app.post('/api/supplier/creator/proef', supplierAuth, groeiDoe('zetProef'));
  app.post('/api/supplier/creator/waarneming', supplierAuth, groeiDoe('zetWaarneming'));
  app.post('/api/supplier/creator/evaluatie', supplierAuth, groeiDoe('zetEvaluatie'));
  app.post('/api/supplier/creator/export', supplierAuth, (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isCreator(s, res)) return;
    const r = creator.exportGroei(s, req.actor);
    if (r.error) return res.status(r.status || 400).json(r);
    res.set('Cache-Control', 'no-store');
    res.json({ ...r, profiel: creator.overzicht(s) });
  });

  // de AI content/script-helper (manager)
  app.post('/api/supplier/creator/ai', supplierAuth, async (req, res) => {
    if (!managerOnly(req, res)) return;
    const s = req.supplier; if (!isCreator(s, res)) return;
    const r = await creator.contentHulp(s, String((req.body || {}).opdracht || ''), true);
    if (r.gedaan) { logActivity(s.code, req.actor, 'liet de AI content-helper iets doen'); sync(s); }
    res.json({ antwoord: r.antwoord, bron: r.bron, grens: r.grens, gedaan: !!r.gedaan, overzicht: overzicht(s, req.actor) });
  });
};
