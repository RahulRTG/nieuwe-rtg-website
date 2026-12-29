/* School (deelmodule): inleveropdrachten, de kant van de LERAAR.

   Een toets meet leerdoelen; een opdracht is werk dat een leerling MAAKT: een
   verslag, een plan, een uitleg. Dat kon hier nergens heen. Nu wel: klaarzetten
   met een rubric die de leerling vooraf ziet, inleveren (alleen of in een
   groep), beoordelen, terugsturen voor een tweede versie, en feedback van
   klasgenoten.

   Vijf grenzen:

   1. HET CIJFER IS VAN DE LERAAR. De rubric rekent een voorstel; pas zijn
      besluit komt in het cijferboek. Feedback zonder cijfer mag ook.
   2. ANONIEM BEOORDELEN IS ECHT ANONIEM. Tot het oordeel er is stuurt de server
      geen naam en geen sleutel mee -- ook geen lijst van wie er nog mist, want
      door wegstrepen weet je dan alsnog van wie het laatste werk is.
   3. FEEDBACK VAN EEN KLASGENOOT GAAT EERST LANGS DE LERAAR. Er is geen kanaal
      van kind naar kind waar geen volwassene bij kan.
   4. GROEPSWERK IS GEEN BEWIJS VAN EEN LEERLING. Een eigen, voldoende opdracht
      op een leerdoel landt als bewijs in het leerpaspoort; een groepscijfer
      niet, want wie wat deed weten wij niet.
   5. ER GAAT GEEN WERK DOOR EEN MODEL. Er is geen plagiaatscore en geen
      AI-oordeel; een getal over eerlijkheid is een beschuldiging. */
const { DOELEN } = require('../kern/leerstof');
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');
const { eisGrondslag } = require('../kern/leerstof-officieel');
const { leesRubric, concept } = require('../kern/rubric');
const { inzendingen, inzendingVan, deadlineVoor } = require('../kern/opdracht');
const { toonbaar, gesproken } = require('./bijlage-regels');
const { OPNAMES } = require('./bijlage-opname');

const DAG = /^\d{4}-\d{2}-\d{2}$/;
const MAX_OPDRACHTEN = 200;

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, eigenVeld, klasVan } = sctx;
  const vandaag = () => datumIn(datum());
  const lijstVan = (k) => { if (!Array.isArray(k.opdrachten)) k.opdrachten = []; return k.opdrachten; };
  const naamVan = (k, sleutel) => ((k.leerlingen || []).find(l => l.sleutel === sleutel) || {}).naam || 'oud-leerling';

  /* De klas komt van buiten, zodat in elke route te lezen staat wie er bewaakt. */
  function opdrachtVan(k, req, res) {
    if (!k) return null;
    const o = (k.opdrachten || []).find(x => x.id === String(req.body.opdrachtId || ''));
    if (!o) { res.status(404).json({ error: 'Opdracht niet gevonden.' }); return null; }
    return { k, o };
  }
  /* Een inzending zoals de leraar hem mag zien. Het volgnummer volgt het
     willekeurige id en niet het moment van inleveren: de volgorde van
     binnenkomst verraadt anders alsnog wie het was. */
  function beeld(k, o, w) {
    const nr = inzendingen(o).map(x => x.id).sort().indexOf(w.id) + 1;
    const dicht = o.anoniem && !w.beoordeling;
    const laatste = w.versies[w.versies.length - 1];
    return { id: w.id, naam: dicht ? 'Inzending ' + nr : w.leden.map(s => naamVan(k, s)).join(', '), anoniem: dicht,
      stand: w.stand, versies: w.versies.length, naDeadline: dicht ? null : !!laatste.naDeadline,
      cijfer: w.beoordeling ? w.beoordeling.cijfer : null };
  }

  router.post('/school/opdracht/rubric-concept', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const doel = eigenVeld(DOELEN, String(req.body.doel || '').trim()) || null;
    const maken = (doel && doel.maken) || {};
    res.json({ ok: true, rubric: concept(doel), titel: doel ? doel.naam : '', vak: doel ? doel.vak : '',
      opdracht: maken.opdracht || '', let: maken.let || null,
      uitleg: 'Een vaste vorm om mee te beginnen, zonder AI gemaakt. Pas hem aan; hij staat pas vast als u de opdracht klaarzet.' });
  });

  router.post('/school/opdracht/maak', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const titel = schoon(req.body.titel, 80);
    if (!titel) return res.status(400).json({ error: 'Geef de opdracht een titel.' });
    const doel = String(req.body.doel == null ? '' : req.body.doel).trim();
    if (doel && !eigenVeld(DOELEN, doel)) return res.status(400).json({ error: 'Dit leerdoel staat niet in de leerlijn.' });
    const deadline = String(req.body.deadline || '').trim();
    if (deadline && !DAG.test(deadline)) return res.status(400).json({ error: 'Schrijf de inleverdag als JJJJ-MM-DD.' });
    const r = leesRubric(req.body.rubric, schoon);
    if (r.error) return res.status(400).json({ error: r.error });
    const groepen = (Array.isArray(req.body.groepen) ? req.body.groepen : [])
      .map(g => [...new Set((Array.isArray(g) ? g : []).map(String))]).filter(g => g.length > 1);
    const alle = groepen.flat();
    if (new Set(alle).size !== alle.length) return res.status(400).json({ error: 'Een leerling zit in hoogstens een groep.' });
    if (alle.some(s => !(k.leerlingen || []).some(l => l.sleutel === s)))
      return res.status(400).json({ error: 'Een van deze leerlingen zit niet in jouw klas.' });
    const opname = req.body.magOpname || null;
    if (opname && !OPNAMES.includes(opname)) return res.status(400).json({ error: 'Kies: geen opname, geluid, of geluid en beeld.' });
    if (opname && req.body.anoniem === true) return res.status(400).json({ error: 'Aan een stem of gezicht herkent u de leerling. Anoniem beoordelen kan niet samen met een opname.' });
    const lijst = lijstVan(k);
    // vol is vol: stilletjes de oudste laten vallen zou werk van leerlingen wissen
    if (lijst.length >= MAX_OPDRACHTEN) return res.status(400).json({ error: 'Deze klas zit aan het maximum van ' + MAX_OPDRACHTEN + ' opdrachten.' });
    const o = { id: rid(5), titel, uitleg: schoon(req.body.uitleg, 4000), vak: schoon(req.body.vak, 40) || (doel ? DOELEN[doel].vak : ''),
      doel: doel || null, deadline: deadline || null, weging: Math.min(10, Math.max(1, Number(req.body.weging) || 1)),
      anoniem: req.body.anoniem === true, magBijlagen: req.body.magBijlagen === true, magOpname: opname, bijlagen: {}, rubric: r.rubric, groepen, uitstel: {}, werk: {}, peer: null, status: 'open', at: nu(),
      grondslag: doel ? eisGrondslag([doel], sctx.nakijkStand) : null }; // tegen welke officiele uitgave; verandert daarna niet meer
    lijst.unshift(o);
    save();
    res.json({ ok: true, opdracht: { id: o.id, titel: o.titel, deadline: o.deadline, rubric: o.rubric } });
  });

  router.post('/school/opdracht/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    res.json({ ok: true, opdrachten: (k.opdrachten || []).map(o => {
      const mist = (k.leerlingen || []).filter(l => !inzendingVan(o, l.sleutel));
      return { id: o.id, titel: o.titel, vak: o.vak, doel: o.doel, deadline: o.deadline, status: o.status, weging: o.weging,
        anoniem: o.anoniem, groepen: o.groepen.length, inzendingen: inzendingen(o).map(w => beeld(k, o, w)).sort((a, b) => a.naam.localeCompare(b.naam)),
        nogNiet: mist.length, nogNietNamen: o.anoniem ? null : mist.map(l => l.naam),
        peer: o.peer ? { gegeven: o.peer.paren.filter(p => p.at).length, totaal: o.peer.paren.length, vrij: o.peer.vrij } : null };
    }) });
  });

  router.post('/school/opdracht/inzending', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const w = eigenVeld(v.o.werk, String(req.body.inzendingId || ''));
    if (!w) return res.status(404).json({ error: 'Inzending niet gevonden.' });
    const kort = beeld(v.k, v.o, w);
    res.json({ ok: true, titel: v.o.titel, rubric: v.o.rubric, inzending: Object.assign(kort, {
      werk: w.versies.map(x => ({ tekst: x.tekst, bijlagen: toonbaar(v.o, x.bijlagen), at: kort.anoniem ? null : x.at })), beoordeling: w.beoordeling, terug: w.terug || null,
      gesproken: toonbaar(v.o, gesproken(v.o, w).map(b => b.id)) }),
    /* De leraar ziet WEL wie de feedback schreef: daar is hij verantwoordelijk
       voor. Bij een anonieme opdracht wacht ook dat tot het oordeel er is, want
       wie hier staat, is niet de schrijver van dit werk. */
    feedback: v.o.peer ? v.o.peer.paren.filter(p => p.voor === w.id && p.at)
      .map(p => ({ id: p.id, van: kort.anoniem ? null : naamVan(v.k, p.van), sterk: p.sterk, tip: p.tip, weg: !!p.weg })) : [] });
  });

  router.post('/school/opdracht/uitstel', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const l = (v.k.leerlingen || []).find(x => x.sleutel === String(req.body.leerling || ''));
    if (!l) return res.status(404).json({ error: 'Deze leerling zit niet in jouw klas.' });
    const tot = String(req.body.deadline || '').trim();
    if (tot && !DAG.test(tot)) return res.status(400).json({ error: 'Schrijf de dag als JJJJ-MM-DD.' });
    if (!v.o.uitstel) v.o.uitstel = {};
    if (tot) v.o.uitstel[l.sleutel] = tot; else delete v.o.uitstel[l.sleutel];
    save();
    res.json({ ok: true, deadline: deadlineVoor(v.o, l.sleutel),
      uitleg: 'Alleen deze leerling ziet zijn eigen inleverdag. De reden leggen we niet vast.' });
  });

  router.post('/school/opdracht/sluit', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    v.o.status = 'dicht'; save();
    res.json({ ok: true, openMetUitstel: Object.values(v.o.uitstel || {}).filter(d => d >= vandaag()).length });
  });

  require('./opdracht-oordeel')(sctx, { opdrachtVan, naamVan });
  require('./opdracht-leerling')(sctx);
  require('./opdracht-bijlage')(sctx, { opdrachtVan });
};
