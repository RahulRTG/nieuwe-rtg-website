/* School (deelmodule): het oefenbedrijf, de kant van de LEERLING. Een ouder
   kijkt mee en beslist niet: het bedrijf is van het kind.

   Een groep deelt een bedrijf. Wie als eerste beslist, beslist voor de groep; de
   ander krijgt te lezen dat de week al gespeeld is. Een leerling ziet alleen het
   eigen bedrijf, en nergens hoe een ander het doet. */
'use strict';
const { nieuwBedrijf, bedrijfVan, ledenVoor, stand, speelWeek } = require('../kern/oefenbedrijf');
const { regels, bedrijfBeeld, reken } = require('../kern/oefenbedrijf-beeld');

module.exports = (sctx, { zoek, naamVan }) => {
  const { router, save, rid, schoon, klasLeerling } = sctx;

  function beeld(k, o, l) {
    const b = bedrijfVan(o, l.sleutel);
    return { id: o.id, titel: o.titel, uitleg: o.uitleg, status: o.status, regels: regels(o.spel),
      samen: (b ? b.leden : ledenVoor(o, l.sleutel)).filter(s => s !== l.sleutel).map(s => naamVan(k, s)),
      bedrijf: b ? bedrijfBeeld(o.spel, b) : null };
  }
  /* Alles wat iets verandert, vraagt een open oefening en het kind zelf. */
  function werk(req, res, metBedrijf) {
    const v = klasLeerling(req, res, true); if (!v) return null;
    const o = zoek(v.k, req.body.oefeningId);
    if (!o) { res.status(404).json({ error: 'Deze oefening staat niet in je klas.' }); return null; }
    if (o.status !== 'open') { res.status(409).json({ error: 'Je leraar heeft deze oefening gesloten. Je kunt alles nog teruglezen.' }); return null; }
    const b = bedrijfVan(o, v.l.sleutel);
    if (metBedrijf && !b) { res.status(409).json({ error: 'Begin eerst je bedrijf.' }); return null; }
    return { k: v.k, l: v.l, o, b };
  }

  router.post('/school/oefenbedrijf/mijn', (req, res) => {
    const v = klasLeerling(req, res, false); if (!v) return;
    res.json({ ok: true, oefeningen: (v.k.oefenbedrijven || []).map(o => beeld(v.k, o, v.l)) });
  });

  router.post('/school/oefenbedrijf/begin', (req, res) => {
    const v = werk(req, res, false); if (!v) return;
    if (v.b) return res.json({ ok: true, al: true, oefening: beeld(v.k, v.o, v.l) });
    const naam = schoon(req.body.naam, 40);
    if (naam.length < 2) return res.status(400).json({ error: 'Geef je bedrijf een naam.' });
    v.o.bedrijven.push(Object.assign({ id: rid(6) }, nieuwBedrijf(v.o.spel, naam, ledenVoor(v.o, v.l.sleutel))));
    save();
    res.json({ ok: true, oefening: beeld(v.k, v.o, v.l) });
  });

  router.post('/school/oefenbedrijf/week', (req, res) => {
    const v = werk(req, res, true); if (!v) return;
    const { o, b } = v, week = req.body.week, vorige = b.weken[b.weken.length - 1], s = stand(o.spel, b);
    const zelfde = vorige && vorige.week === week && ['prijs', 'inkoop', 'uren', 'reclame'].every(x => vorige.keuze[x] === req.body[x]);
    if (zelfde) return res.json({ ok: true, al: true, oefening: beeld(v.k, o, v.l) });
    if (vorige && vorige.week === week) return res.status(409).json({ error: 'Deze week is al gespeeld. Iemand uit je groep was je voor.', oefening: beeld(v.k, o, v.l) });
    if (s.fase === 'rekenen') return res.status(409).json({ error: 'Reken eerst de winst van week ' + s.week + ' uit.' });
    if (s.fase === 'klaar') return res.status(409).json({ error: 'Alle weken zijn gespeeld.' });
    if (s.fase === 'wacht') return res.status(409).json({ error: 'Week ' + s.week + ' is nog niet open. Je leraar opent hem.' });
    if (s.fase === 'geldop') return res.status(409).json({ error: 'Er is te weinig geld om open te gaan. Vraag je leraar om een lening.' });
    if (week !== s.week) return res.status(409).json({ error: 'Je bedrijf is bij week ' + s.week + '.' });
    const waarom = schoon(req.body.waarom, 400);
    if (waarom.length < 5) return res.status(400).json({ error: 'Schrijf kort op waarom je dit kiest.' });
    const r = speelWeek(o.spel, b, week, { prijs: req.body.prijs, inkoop: req.body.inkoop, uren: req.body.uren, reclame: req.body.reclame, waarom });
    if (r.error) return res.status(400).json({ error: r.error });
    save();
    res.json({ ok: true, oefening: beeld(v.k, o, v.l) });
  });

  router.post('/school/oefenbedrijf/reken', (req, res) => {
    const v = werk(req, res, true); if (!v) return;
    const r = reken(v.b, req.body.week, { winstCenten: req.body.winstCenten, toon: req.body.toon });
    if (r.error) return res.status(r.status).json({ error: r.error });
    if (r.goed !== false) save();
    res.json(Object.assign({ ok: true, oefening: beeld(v.k, v.o, v.l) }, r));
  });

  router.post('/school/oefenbedrijf/terugblik', (req, res) => {
    const v = werk(req, res, true); if (!v) return;
    if (stand(v.o.spel, v.b).fase !== 'klaar') return res.status(409).json({ error: 'Terugkijken doe je na de laatste week.' });
    const tekst = schoon(req.body.tekst, 2000);
    if (tekst.length < 5) return res.status(400).json({ error: 'Schrijf op wat je een volgende keer anders zou doen.' });
    v.b.terugblik = tekst;
    save();
    res.json({ ok: true, oefening: beeld(v.k, v.o, v.l) });
  });
};
