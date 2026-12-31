/* School (deelmodule): de eigen Rahul Bijles van elk kind (en van elke ouder
   die mee wil leren). Het niveau komt uit de klas (Groep ...) en de leerdoelen
   uit het nog open huiswerk; het gesprek is persoonlijk en blijft bewaard.
   De toon en de vaste regels (geduldig, positief, eerlijk) staan in
   kern/bijles.js -- een motor, twee werelden. */
const { sleutelUit } = require('../lib/dubbeltik');
const { maakBijles } = require('../kern/bijles');
const { FASEN } = require('../kern/onderwijs-ladder');
const { DOELEN } = require('../kern/leerstof-bibliotheek');

module.exports = (sctx) => {
  const { router, F, save, schoon, eigenVeld, K, gezinSessie, leerlingVan, anthropic } = sctx;
  const motor = maakBijles({
    winkel: () => { const f = F(); if (!f.bijles) f.bijles = {}; return f.bijles; },
    save, schoon, anthropic
  });

  // het niveau en de open leerdoelen van dit kind in deze klas (mag ontbreken)
  function context(s, req) {
    const kc = String(req.body.klasCode || '').trim().toUpperCase();
    const k = kc ? eigenVeld(K(), kc) : null;
    const l = k && leerlingVan(k, s.g, s.p.id);
    const doelen = l ? (k.huiswerk || [])
      .filter(h => h.doel && !(h.afDoor || []).includes(l.sleutel))
      .map(h => eigenVeld(DOELEN, h.doel)?.naam).filter(Boolean).slice(0, 5) : [];
    /* Het niveau komt van de ladder als de klas die kent; de vrije klasnaam
       ("3B", "Meester Jan") is een naam en geen niveau, en ging hier eerder
       rechtstreeks de AI-systeemprompt in. */
    const f = k && k.fase ? FASEN.find(x => x.id === k.fase) : null;
    return { niveau: l && f ? f.naam : null, doelen, taal: (l && l.taal) || null };
  }

  router.post('/school/bijles/vraag', async (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const c = context(s, req);
    const r = await motor.vraag({ sleutel: 'gezin:' + s.g.code + ':' + s.p.id,
      herhaal: sleutelUit(req), niveau: c.niveau, doelen: c.doelen, taal: c.taal, tekst: req.body.tekst });
    if (r.error) return res.status(r.status || 400).json({ error: r.error });
    res.json(r);
  });
  router.post('/school/bijles/gesprek', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    res.json(motor.gesprek('gezin:' + s.g.code + ':' + s.p.id));
  });
};
