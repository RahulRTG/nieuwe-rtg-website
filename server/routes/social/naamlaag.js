/* Sociale laag (deelmodule): de persoonlijke naamlaag. Een lid geeft een
   vriend in het EIGEN account een eigen naam (bijvoorbeeld de echte naam);
   die naam verschijnt daarna overal in het eigen account en Rahul begrijpt
   bij die naam nog steeds wie er bedoeld wordt. Het etiket verlaat het
   account nooit: andermans schermen en alle antwoorden aan derden blijven
   op codenaam. Gemount vanuit routes/social.js op de gedeelde kern. */
module.exports = (sctx) => {
  const { kern } = sctx;
  const { app, auth, geenGast, naamlaag, keyVanCodenaam } = kern;
  const { connectieTussen, verbActief } = kern.sociaalRoutes;
  const { contextGeldig, geweigerd } = require('../../kern/consent');

  // eigen naam zetten (lege naam = weghalen); alleen voor echte connecties,
  // zodat het etiket altijd bij een bestaande vriendschap hoort
  app.post('/api/member/naam/zet', auth, async (req, res) => {
    if (geenGast(req, res)) return;
    const codenaam = String(req.body.codenaam || '').trim();
    const naam = req.body.naam;
    if (naam && String(naam).trim()) {
      let doel = null;
      try { const t = await keyVanCodenaam(codenaam); doel = t && t.key; } catch (e) {}
      if (!contextGeldig({ authority: req.documentAuthority })) return res.status(401).json(geweigerd());
      if (!doel || !verbActief(connectieTussen(req.session.key, doel)))
        return res.status(403).json({ error: 'Een eigen naam kan alleen voor een verbonden vriend.' });
    }
    const r = naamlaag.zetNaam(req.session.key, codenaam, naam);
    if (r.error) return res.status(r.status).json({ error: r.error });
    res.json(r);
  });

  // de hele eigen kaart (codenaam -> eigen naam), voor alle schermen
  app.post('/api/member/naam/lijst', auth, (req, res) => {
    if (geenGast(req, res)) return;
    res.json({ ok: true, namen: naamlaag.kaartVoor(req.session.key) });
  });

  // wie bedoel ik? Van vrije tekst (eigen naam of codenaam) naar de codenaam
  // die het systeem kent -- dezelfde functie die Rahul gebruikt.
  app.post('/api/member/naam/wie', auth, (req, res) => {
    if (geenGast(req, res)) return;
    res.json({ ok: true, codenaam: naamlaag.resolveer(req.session.key, req.body.tekst) });
  });

  // Een gebonden toestel ontvangt alleen ciphertext voor zijn eigen sleutel.
  const delen = handeling => async (req, res, next) => {
      try {
        if (geenGast(req, res)) return;
        if (!req.session.account) return res.status(403).json({ error: 'Een eigen account is vereist.' });
        const context = { authority: req.documentAuthority }, key = req.session.key;
        const tid = req.session.sessieContext?.sleutelbinding?.keyRef;
        if (!tid || !contextGeldig(context)) return res.status(403).json(geweigerd());
        const d = naamlaag.delen, b = req.body;
        let r;
        if (handeling === 'bereid') r = await d.bereid(key, tid, String(b.naar || ''), context);
        if (handeling === 'activeer') r = await d.activeer(key, tid, String(b.id || ''), b.envelopes, context);
        if (handeling === 'lees') r = await d.lees(key, tid, context);
        if (handeling === 'intrek') r = await d.trekIn(key, String(b.id || ''), context);
        if (!contextGeldig(context)) return res.status(401).json(geweigerd());
        res.status(r.status || 200).json(r);
      } catch (e) { next(e); }
  };
  app.post('/api/member/naam/delen/bereid', auth, delen('bereid'));
  app.post('/api/member/naam/delen/activeer', auth, delen('activeer'));
  app.post('/api/member/naam/delen/lees', auth, delen('lees'));
  app.post('/api/member/naam/delen/intrek', auth, delen('intrek'));

};
