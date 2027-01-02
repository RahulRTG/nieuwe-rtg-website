/* Kantoren, deel "moderatie": de wachtrij met meldingen van leden
   (kern/moderatie.js). Lezen mag elke kantoormedewerker; beslissen doet een
   mens op naam, met een reden. De naam komt uit de sessie, nooit uit de body.

   En de kant van de maker: het besluit over iets van hemzelf lezen, en een keer
   bezwaar maken (kern/moderatie-bezwaar.js). Hier, omdat het dezelfde zaak is. */
module.exports = (ctx, { salonPosts }) => {
  const { app, officeAuth, veilig, db, save, kern, afdelingen } = ctx;
  /* Een gezinslid leest de gewone meldingen niet; hij hoort het op het gezinsbord, alleen hijzelf
     (foundation/systeembericht.js). */
  const bericht = (k, m) => {
    const g = /^rtf:([A-Z0-9]+):(.+)$/.exec(String(k));
    return g ? kern.rtf.aanGezinslid({ code: g[1], profielId: g[2], tekst: m.title + '. ' + m.body }) : kern.notify(k, m);
  };
  const moderatie = require('../../kern/moderatie')({ db, save, salonPosts, notify: bericht,
    keyVanCodenaam: c => kern.keyVanCodenaam(c), maatregel: kern.gedragsmaatregel,
    gezin: { kring: h => kern.rtf.achttien.kring(h), aanKind: b => kern.rtf.aanGezinslid(b) } });
  const wie = (req) => String(req.kantoorKey || (req.eigenaar ? req.officeKey : '') || '');

  app.post('/api/office/moderatie', officeAuth, (req, res) => veilig(res, () => moderatie.wachtrij(String(req.kantoorKey || req.officeKey || ''))));

  const over = b => ({ soort: String((b || {}).soort || ''), id: String((b || {}).id || ''), tekst: (b || {}).tekst });
  app.post('/api/bezwaar/stand', kern.auth, (req, res) => veilig(res, () => moderatie.bezwaarStand(req.session.key, over(req.body))));
  app.post('/api/bezwaar', kern.auth, (req, res) => veilig(res, () => moderatie.bezwaarMaak(req.session.key, over(req.body))));

  app.post('/api/office/moderatie/beslis', kern.naamAuth, (req, res) => veilig(res, async () => {
    const b = req.body || {};
    const r = await moderatie.beslis({ soort: String(b.soort || ''), id: String(b.id || ''), besluit: String(b.besluit || ''),
      maatregel: b.maatregel && typeof b.maatregel === 'object' ? { soort: String(b.maatregel.soort || ''), dagen: b.maatregel.dagen } : null,
      betrokken: b.betrokken === true, reden: b.reden, door: wie(req) });
    if (r.ok && afdelingen && afdelingen.audit) afdelingen.audit(wie(req), 'Melding beoordeeld (' + r.soort + ' ' + r.id + '): ' + r.besluit);
    return r;
  }));
};
