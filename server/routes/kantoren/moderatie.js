/* Kantoren, deel "moderatie": de wachtrij met meldingen van leden
   (kern/moderatie.js). Lezen mag elke kantoormedewerker; beslissen doet een
   mens op naam, met een reden. De naam komt uit de sessie, nooit uit de body. */
module.exports = (ctx, { salonPosts }) => {
  const { app, officeAuth, veilig, db, save, kern, afdelingen } = ctx;
  const moderatie = require('../../kern/moderatie')({ db, save, salonPosts, notify: (k, m) => kern.notify(k, m) });
  const wie = (req) => String(req.kantoorKey || (req.eigenaar ? req.officeKey : '') || '');

  app.post('/api/office/moderatie', officeAuth, (req, res) => veilig(res, () => moderatie.wachtrij()));

  app.post('/api/office/moderatie/beslis', kern.naamAuth, (req, res) => veilig(res, () => {
    const b = req.body || {};
    const r = moderatie.beslis({ soort: String(b.soort || ''), id: String(b.id || ''), besluit: String(b.besluit || ''),
      reden: b.reden, door: wie(req) });
    if (r.ok && afdelingen && afdelingen.audit) afdelingen.audit(wie(req), 'Melding beoordeeld (' + r.soort + ' ' + r.id + '): ' + r.besluit);
    return r;
  }));
};
