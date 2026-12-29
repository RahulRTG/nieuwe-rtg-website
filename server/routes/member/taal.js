/* Member-submodule: de moedertaal van het account. Iedereen praat op het
   platform in de eigen taal en de ander leest alles in de zijne: deze vaste
   taal (uit de actieve wereldtalen van de Boardroom) is waarnaar de
   vriendenchat en de andere leespaden voor dit account vertalen, en de taal
   die aan elk verstuurd bericht wordt meegegeven als brontaal.
   Gemount vanuit routes/member.js. */
const opslag = (db) => require('../../kern/eigencollectie')({ db, domein: 'routes/member/taal', bezit: { memberTaal: 'kaart' } });

module.exports = (kern) => {
  const { app, auth, db, save, talen } = kern;
  const eigen = opslag(db);

  app.post('/api/member/taal', auth, (req, res) =>
    res.json({ ok: true, taal: eigen.kijk('memberTaal')[req.session.key] || null, talen: talen.actieve() }));

  app.post('/api/member/taal/zet', auth, (req, res) => {
    const code = String((req.body || {}).code || '').toLowerCase();
    if (!talen.isActief(code)) return res.status(400).json({ error: 'Kies een actieve taal; de Boardroom bepaalt welke wereldtalen aanstaan.' });
    eigen.bak('memberTaal')[req.session.key] = code;
    save();
    res.json({ ok: true, taal: code });
  });
};

/* De leesdeur voor andere leespaden: welke taal koos dit account? */
module.exports.taalVan = (db) => { const eigen = opslag(db); return (key) => eigen.kijk('memberTaal')[key] || null; };
