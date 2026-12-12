/* De gezins- en ouderkanalen van school. De bestaande sessie- en klasgrenzen
   blijven aan beide routes staan; kinderen krijgen geen toegang tot ouderpost. */
'use strict';
module.exports = ({ router, gezinSessie, eigenVeld, K, leerlingVan, schoon, nu, save, klasVan }) => {
  /* ---------- berichten: twee kanalen per leerling ----------
     1. 'gezin'  - de gezinsdraad: het kind leest en praat mee, de ouder ziet
        alles. Bewust GEEN privekanaal leraar-kind.
     2. 'ouders' - het privekanaal ouders <-> leraar, voor gevoelige zaken OVER
        het kind (gedrag, thuissituatie, zorg). Het kind kan hier niet bij;
        alleen een ouder/verzorger leest en schrijft mee. */
  function draad(k, sleutel, kanaal) {
    if (kanaal === 'ouders') { k.berichtenOuders = k.berichtenOuders || {}; return (k.berichtenOuders[sleutel] = k.berichtenOuders[sleutel] || []); }
    k.berichten = k.berichten || {};
    return (k.berichten[sleutel] = k.berichten[sleutel] || []);
  }
  const kanaalVan = (req) => (req.body.kanaal === 'ouders' ? 'ouders' : 'gezin');
  router.post('/school/bericht/gezin', (req, res) => {
    const s = gezinSessie(req, res); if (!s) return;
    const k = eigenVeld(K(), String(req.body.klasCode || '').trim().toUpperCase());
    if (!k) return res.status(404).json({ error: 'Klas niet gevonden.' });
    const kanaal = kanaalVan(req);
    // het privekanaal is alleen voor ouders/verzorgers; het kind komt er niet in
    if (kanaal === 'ouders' && !s.beheerder) return res.status(403).json({ error: 'Dit is het privekanaal van je ouders met de leraar.' });
    const profielId = s.beheerder && req.body.profielId ? String(req.body.profielId) : s.p.id;
    const l = leerlingVan(k, s.g, profielId);
    if (!l) return res.status(403).json({ error: 'Dit kind zit niet in deze klas.' });
    const d = draad(k, l.sleutel, kanaal);
    const tekst = schoon(req.body.tekst, 500);
    if (tekst) {
      d.push({ van: kanaal === 'ouders' ? 'ouder' : 'gezin', naam: schoon(s.p.naam, 60), tekst, at: nu() });
      if (d.length > 200) d.splice(0, d.length - 200);
      save();
    }
    res.json({ ok: true, kanaal, berichten: d.slice(-60), leraar: k.leraar });
  });
  router.post('/school/bericht/leraar', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const l = (k.leerlingen || []).find(x => x.sleutel === String(req.body.leerling || ''));
    if (!l) return res.status(404).json({ error: 'Deze leerling zit niet in jouw klas.' });
    const kanaal = kanaalVan(req);
    const d = draad(k, l.sleutel, kanaal);
    const tekst = schoon(req.body.tekst, 500);
    if (tekst) {
      d.push({ van: 'leraar', naam: k.leraar, tekst, at: nu() });
      if (d.length > 200) d.splice(0, d.length - 200);
      save();
    }
    res.json({ ok: true, kanaal, berichten: d.slice(-60) });
  });

};
