/* Sociale laag (deelmodule van ./leden.js): iemand vinden, een verzoek sturen of beantwoorden,
   en een verzoek of vriendschap weer loslaten. Alles op codenaam. */
module.exports = (kern) => {
  const { app, auth, geenGast } = kern;
  const { contextGeldig, geweigerd } = require('../../kern/consent');
  const { socialZoek, socialVerbind, socialAntwoord, socialIntrek, socialBeeindig } = kern.sociaalRoutes;

// leden en RTF-gezinsleden zoeken op codenaam (nooit op echte naam).
// De eigen naamlaag zoekt mee: wie zijn vriend een eigen naam gaf, vindt
// hem ook onder die naam -- alleen in het eigen account.
app.post('/api/member/find', auth, async (req, res) => {
  if (geenGast(req, res)) return;
  const q = String(req.body.q || '');
  const viaEigen = kern.naamlaag ? kern.naamlaag.aliasNaar(req.session.key, q) : null;
  const context = { authority: req.documentAuthority };
  const results = await socialZoek(req.session.key, viaEigen || q, context);
  if (!contextGeldig(context)) return res.status(401).json(geweigerd());
  res.json({ results: kern.naamlaag ? kern.naamlaag.verrijk(req.session.key, results, 'codename') : results });
});

// verzoek sturen (mag ook naar een RTF-codenaam); wachtende bestaanscheck,
// dus de route wacht mee (zie codeBestaat in kern/sociaal.js)
app.post('/api/member/connect', auth, async (req, res) => {
  if (geenGast(req, res)) return;
  const r = await socialVerbind(req.session.key, String(req.body.key || ''), false, null, { authority: req.documentAuthority });
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, status: r.st });
});

// verzoek beantwoorden
app.post('/api/member/connect/respond', auth, (req, res) => {
  if (geenGast(req, res)) return;
  const r = socialAntwoord(req.session.key, String(req.body.key || ''), req.body.action);
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, status: r.st });
});

/* Een verzoek dat IK stuurde weer intrekken. Het spiegelbeeld van /respond
   hierboven: die weigert wat aan jou gericht is, deze haalt weg wat jij zelf in
   gang zette. Kwam er met "mijn koppelingen" (LINK.md stap 6): daar staat per
   regel wat je er nog aan kunt doen, en voor een verstuurd verzoek was het
   antwoord "niets" -- niet als besluit, maar omdat er geen deur voor bestond. */
app.post('/api/member/connect/intrek', auth, (req, res) => {
  if (geenGast(req, res)) return;
  const r = socialIntrek(req.session.key, String(req.body.key || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, status: r.st });
});

// de vriendschap beeindigen zonder te blokkeren; de ander krijgt er geen bericht van
app.post('/api/member/connect/beeindig', auth, (req, res) => {
  if (geenGast(req, res)) return;
  const r = socialBeeindig(req.session.key, String(req.body.key || ''));
  if (r.error) return res.status(r.status).json({ error: r.error });
  res.json({ ok: true, status: r.st });
});
};
