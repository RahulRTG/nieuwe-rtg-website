/* School (deelmodule): eigen leerlijnen en cursussen van de school. De regels
   staan in ./leerlijn-regels.js, het gebruik in een klas in ./leerlijn-klas.js.

   1. LERAREN MAKEN, DE DIRECTIE STELT VAST. Een klas werkt alleen met een
      vastgestelde versie. Een wijziging daarna is weer een concept, en de vorige
      versie blijft tot dat moment gelden.
   2. EEN LES IS HIER EEN KOPIE. Hij komt uit een klas, zonder iets van een kind.
      Verandert de leraar daarna zijn eigen les, dan verandert de leerlijn niet
      vanzelf mee; hij stuurt hem opnieuw.
   3. WIE VASTSTELT, ZAG DEZE TEKST. Het nummer `rev` gaat mee; is er intussen
      iets gewijzigd, dan moet hij opnieuw kijken.
   4. DIT IS VAN DE SCHOOL. RTG keurt een eigen leerlijn niet en zegt niet dat
      een school ermee aan de wet voldoet. */
'use strict';
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');
const { kopieerStukken } = require('./lesmateriaal-kopie');
const R = require('./leerlijn-regels');

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, klasVan, poort, rollenVan, K, log } = sctx;
  const vandaag = () => datumIn(datum());
  const lijnen = (sch) => (Array.isArray(sch.leerlijnen) ? sch.leerlijnen : []);
  const zoek = (sch, id) => lijnen(sch).find(x => x.id === String(id || '')) || null;

  // leraren, mentoren en de directie; een andere rol heeft hier niets te doen
  function maker(req, res) {
    const g = poort(req, res); if (!g) return null;
    if (g.directie || rollenVan(g.p).some(r => r === 'leraar' || r === 'mentor')) return g;
    res.status(403).json({ error: 'Leerlijnen maken docenten en de directie.' });
    return null;
  }
  function lijnVan(g, req, res) {
    const x = zoek(g.sch, req.body.leerlijnId);
    if (!x) res.status(404).json({ error: 'Deze leerlijn bestaat niet (meer).' });
    return x;
  }
  const OUD = { error: 'Een collega heeft deze leerlijn intussen gewijzigd. Open hem opnieuw en kijk wat er veranderd is.' };

  const kort = (sch, x) => { const v = R.huidig(x); return { id: x.id, naam: x.opzet.naam, soort: x.opzet.soort, voor: x.opzet.voor, vak: x.opzet.vak,
    blokken: x.opzet.blokken.length, lessen: R.lessenIn(x.opzet.blokken).length, stand: R.standVan(x), versie: v ? v.versie : 0, vastgesteldOp: v ? v.at : null, door: x.door,
    klassen: Object.values(K()).filter(k => k.schoolCode === sch.code && (k.leerlijnen || []).some(y => y.id === x.id)).length }; };
  const vol = (g, x) => { const v = R.huidig(x); return Object.assign(kort(g.sch, x), { rev: x.rev, opzet: x.opzet, magWeg: !v && (g.directie || x.doorId === g.p.id),
    inhoud: Object.fromEntries(R.lessenIn(x.opzet.blokken).map(id => { const l = x.lessen[id]; return [id, { titel: l.titel, intro: l.intro, door: l.door,
      stukken: l.stukken.map(s => ({ soort: s.soort, titel: s.titel, tekst: s.tekst || (l.opdrachten.find(o => o.id === s.ref) || {}).uitleg, url: s.url, gebruik: s.gebruik })) }]; })),
    versies: x.versies.map(y => ({ versie: y.versie, at: y.at, blokken: y.opzet.blokken.length, lessen: R.lessenIn(y.opzet.blokken).length })).reverse(),
    nakijken: R.nakijk(x.opzet, x.lessen, vandaag()) }); };

  router.post('/school/leerlijn/lijst', (req, res) => {
    const g = maker(req, res); if (!g) return;
    res.json({ ok: true, directie: g.directie, leerlijnen: lijnen(g.sch).map(x => kort(g.sch, x)).sort((p, q) => p.naam.localeCompare(q.naam)), doelen: R.doelenKeuze() });
  });

  router.post('/school/leerlijn/open', (req, res) => {
    const g = maker(req, res); if (!g) return;
    const x = lijnVan(g, req, res); if (!x) return;
    res.json({ ok: true, leerlijn: vol(g, x) });
  });

  router.post('/school/leerlijn/zet', (req, res) => {
    const g = maker(req, res); if (!g) return;
    const x = req.body.leerlijnId ? lijnVan(g, req, res) : null;
    if (req.body.leerlijnId && !x) return;
    const r = R.leesOpzet(req.body, x, sctx);
    if (r.error) return res.status(400).json({ error: r.error });
    if (!x) {
      if (lijnen(g.sch).length >= R.MAX.lijnen) return res.status(400).json({ error: 'Uw school zit aan het maximum van ' + R.MAX.lijnen + ' leerlijnen.' });
      const n = { id: rid(5), at: nu(), door: g.p.naam, doorId: g.p.id || null, rev: 1, gesloten: false, opzet: r.opzet, lessen: {}, versies: [] };
      g.sch.leerlijnen = lijnen(g.sch).concat([n]);
      save();
      return res.json({ ok: true, leerlijn: vol(g, n) });
    }
    if (R.zelfde(x.opzet, r.opzet)) return res.json({ ok: true, ongewijzigd: true, leerlijn: vol(g, x) });
    if (Number(req.body.rev) !== x.rev) return res.status(409).json(OUD);
    x.opzet = r.opzet; x.rev++; R.ruimOp(x);
    save();
    res.json({ ok: true, leerlijn: vol(g, x) });
  });

  /* Een les uit een klas in een blok zetten. Zit een eerdere versie van dezelfde
     les er al in, dan komt deze ervoor in de plaats. */
  router.post('/school/leerlijn/les', (req, res) => {
    const g = maker(req, res); if (!g) return;
    const k = klasVan(req, res); if (!k) return;
    const x = lijnVan(g, req, res); if (!x) return;
    const m = k.schoolCode === g.sch.code && (k.modules || []).find(y => y.id === String(req.body.moduleId || ''));
    if (!m) return res.status(404).json({ error: 'Deze les staat niet in de klas.' });
    const blok = x.opzet.blokken.find(y => y.id === String(req.body.blokId || ''));
    if (!blok) return res.status(404).json({ error: 'Dit blok bestaat niet (meer). Bewaar de leerlijn eerst.' });
    const c = kopieerStukken(m.stukken, k.opdrachten, sctx);
    if (!c.stukken.length) return res.status(400).json({ error: 'Er zit niets in deze les dat mee kan. Een toets blijft bij de klas.' });
    /* `bron` is de les waar het ooit mee begon. Zo herkennen we een verbetering,
       ook als die uit een klas komt die de les uit de leerlijn had. */
    const eigen = m.lijn && m.lijn.id === x.id, bron = eigen ? m.lijn.bron : m.id;
    const les = { id: rid(5), at: nu(), door: g.p.naam, bron, titel: m.titel, intro: m.intro, stukken: c.stukken, opdrachten: c.opdrachten };
    les.merk = R.merkVan(les);
    const nuIn = R.lessenIn(x.opzet.blokken);
    const oud = nuIn.find(id => x.lessen[id].bron === bron);
    const klaar = (wat, status) => res.json(Object.assign({ ok: true, wat, overgeslagen: c.overgeslagen, leerlijn: vol(g, x) }, status));
    if (oud && x.lessen[oud].merk === les.merk) return klaar('stond-er-al', { ongewijzigd: true });
    if (!oud && nuIn.length >= R.MAX.lessen) return res.status(400).json({ error: 'Een leerlijn heeft hoogstens ' + R.MAX.lessen + ' lessen. Maak er twee van.' });
    const tekens = nuIn.filter(id => id !== oud).reduce((n, id) => n + JSON.stringify(x.lessen[id]).length, JSON.stringify(les).length);
    if (tekens > R.MAX.tekens) return res.status(400).json({ error: 'Er staat te veel tekst in deze leerlijn. Maak er twee van.' });
    x.lessen[les.id] = les;
    for (const y of x.opzet.blokken) if (oud) y.lessen = y.lessen.map(id => (id === oud ? les.id : id));
    if (!oud) blok.lessen = blok.lessen.concat([les.id]);
    if (eigen) m.lijn.les = les.id; // deze klas heeft de nieuwe al
    x.rev++; R.ruimOp(x);
    save();
    klaar(oud ? 'vervangen' : 'erbij');
  });

  /* vastgesteld, gesloten of weer open: de directie. Weg: alleen wat nog nooit
     is vastgesteld, door de maker of de directie. */
  router.post('/school/leerlijn/stand', (req, res) => {
    const g = maker(req, res); if (!g) return;
    const naar = String(req.body.naar || '');
    if (!['vastgesteld', 'gesloten', 'open', 'weg'].includes(naar)) return res.status(400).json({ error: 'Kies: vastgesteld, gesloten, open of weg.' });
    if (naar === 'weg' && !zoek(g.sch, req.body.leerlijnId)) return res.json({ ok: true, weg: false });
    const x = lijnVan(g, req, res); if (!x) return;
    if (naar === 'weg') {
      if (x.versies.length) return res.status(409).json({ error: 'Deze leerlijn is al vastgesteld. Sluit hem; dan komt hij in geen nieuwe klas meer.' });
      if (!g.directie && x.doorId !== g.p.id) return res.status(403).json({ error: 'Alleen de maker of de directie haalt dit concept weg.' });
      g.sch.leerlijnen = lijnen(g.sch).filter(y => y !== x);
      save();
      return res.json({ ok: true, weg: true });
    }
    if (!g.directie) return res.status(403).json({ error: 'De directie stelt een leerlijn vast en sluit hem.' });
    if (naar === 'vastgesteld') {
      if (Number(req.body.rev) !== x.rev) return res.status(409).json(OUD);
      if (!R.lessenIn(x.opzet.blokken).length) return res.status(400).json({ error: 'Er zit nog geen les in deze leerlijn.' });
      if (R.standVan(x) === 'vastgesteld') return res.json({ ok: true, ongewijzigd: true, leerlijn: vol(g, x) });
      const v = R.huidig(x);
      if (!v || !R.zelfde(v.opzet, x.opzet)) x.versies = x.versies.concat([{ versie: v ? v.versie + 1 : 1, at: nu(), opzet: JSON.parse(JSON.stringify(x.opzet)) }]).slice(-R.MAX.versies);
      x.gesloten = false; R.ruimOp(x);
    } else {
      if (!x.versies.length) return res.status(400).json({ error: 'Dit is nog een concept. Stel het vast of haal het weg.' });
      if (x.gesloten === (naar === 'gesloten')) return res.json({ ok: true, ongewijzigd: true, leerlijn: vol(g, x) });
      x.gesloten = naar === 'gesloten';
    }
    log(g.sch, g.p, 'leerlijn', x.opzet.naam, naar + (naar === 'vastgesteld' ? ', versie ' + R.huidig(x).versie : ''));
    save();
    res.json({ ok: true, leerlijn: vol(g, x) });
  });

  require('./leerlijn-klas')(sctx, { lijnen });
};
