/* School (deelmodule): lesmodules -- het lesmateriaal van een klas, in volgorde.

   De regels (wanneer is iets open, wanneer is iets af) staan in
   kern/lesroute.js. Hier staat de kant van de leraar; de leerling staat in
   ./lesmateriaal-leerling.js.

   Drie grenzen:

   1. EEN MODULE IS EERST EEN CONCEPT. Niets is zichtbaar tot de leraar dat
      zegt, ook een kopie niet.
   2. GEEN KIJKGEDRAG. De leraar ziet hoeveel leerlingen een module af hebben en
      niet wie, hoe lang of hoe laat. Wie vastloopt, zie je aan het werk en in
      het gesprek -- niet aan een kliklog.
   3. EEN KOPIE IS LEEG. Wie een module overneemt voor een andere klas, neemt
      geen enkel werk, geen groep en geen uitstel mee; dat is van die kinderen. */
const { DOELEN } = require('../kern/leerstof');
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');
const { SOORTEN, MAX_STUKKEN, moduleAf, kring } = require('../kern/lesroute');

const { leesEigen } = require('./lesmateriaal-herkomst');
const { nogNaTeKijken } = require('../kern/lesconcept');
const { kopieerStukken } = require('./lesmateriaal-kopie');
const maakMeelezen = require('./lesmateriaal-meelezen');

const DAG = /^\d{4}-\d{2}-\d{2}$/;
const MAX_MODULES = 100;

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, eigenVeld, klasVan } = sctx;
  const vandaag = () => datumIn(datum());
  const zoek = (k, id) => (k.modules || []).find(m => m.id === String(id || '')) || null;
  const teksten = require('./lestekst')(sctx); // uit LibraryOS: alleen de verwijzing
  const meelezen = maakMeelezen(sctx, { zoek, teksten }); // een collega kijkt eerst, als de school dat wil

  /* Geeft { stukken } of { error }. Een bestaand stuk houdt zijn id, anders is
     alles wat een leerling had afgevinkt na een tikfoutcorrectie weer open. */
  function leesStukken(k, invoer, oud) {
    const rij = Array.isArray(invoer) ? invoer : [];
    if (rij.length > MAX_STUKKEN) return { error: 'Een module heeft hoogstens ' + MAX_STUKKEN + ' stukken. Maak er twee van.' };
    const stukken = [];
    for (const x of rij) {
      const soort = String((x && x.soort) || '');
      if (!SOORTEN.includes(soort)) return { error: 'Kies een soort: ' + SOORTEN.join(', ') + '.' };
      const bekend = (oud || []).find(s => s.id === x.id && s.soort === soort && !stukken.some(y => y.id === s.id));
      const s = { id: bekend ? bekend.id : rid(4), soort, titel: schoon(x.titel, 100) };
      if (['uitleg', 'link', 'casus'].includes(soort)) { const fout = leesEigen(s, x, schoon, bekend); if (fout) return { error: fout }; }
      if (soort === 'doel') {
        const d = eigenVeld(DOELEN, String(x.ref || ''));
        if (!d) return { error: 'Dit leerdoel staat niet in de leerlijn.' };
        s.ref = d.id; s.titel = s.titel || d.naam;
      }
      if (soort === 'opdracht' || soort === 'toets') {
        const bron = (soort === 'opdracht' ? k.opdrachten : k.toetsen) || [];
        const b = bron.find(y => y.id === String(x.ref || ''));
        if (!b) return { error: 'Deze ' + soort + ' staat niet in deze klas.' };
        if (b.soort === 'mo') return { error: 'Een mondelinge toets neemt u zelf af; die hoort niet in een module.' };
        s.ref = b.id; s.titel = s.titel || b.titel || b.naam;
      }
      if (soort === 'tekst') {
        s.ref = String(x.ref || '');
        const t = teksten.haal(k, s.ref);
        // wat al in de les stond, mag blijven staan; het is dan dicht voor de klas
        if (t.dicht && !(bekend && bekend.ref === s.ref)) return { error: t.dicht };
        s.titel = s.titel || t.titel;
      }
      if (!s.titel) return { error: 'Geef elk stuk een titel.' };
      stukken.push(s);
    }
    return { stukken };
  }

  /* De vaste velden, voor maken en bijwerken. Geeft { velden } of { error }. */
  function leesModule(k, d, oud) {
    const titel = schoon(d.titel, 100);
    if (!titel) return { error: 'Geef de module een titel.' };
    const vanaf = String(d.vanaf || '').trim();
    if (vanaf && !DAG.test(vanaf)) return { error: 'Schrijf de dag als JJJJ-MM-DD.' };
    const na = String(d.na || '').trim() || null;
    if (na && !zoek(k, na)) return { error: 'De module die eerst af moet, bestaat niet in deze klas.' };
    if (na && oud && kring(k.modules, oud.id, na)) return { error: 'Zo wachten deze modules op elkaar en komt niemand erin.' };
    const st = leesStukken(k, d.stukken, oud && oud.stukken);
    if (st.error) return st;
    const zichtbaar = d.zichtbaar === true;
    if (zichtbaar && !st.stukken.length) return { error: 'Zet er eerst iets in; een lege module hoeft niemand te zien.' };
    const ai = zichtbaar ? nogNaTeKijken(st.stukken) : [];
    if (ai.length) return { error: 'Lees eerst na wat AI voorbereidde: ' + ai.map(s => s.titel).join(', ') + '. Bewaar de module zolang als concept.' };
    const velden = { titel, intro: schoon(d.intro, 600), vanaf: vanaf || null, na, zichtbaar, stukken: st.stukken };
    const dicht = meelezen.magOpen(k, oud, velden);
    return dicht ? { error: dicht } : { velden };
  }
  // uit welke leerlijn van de school een module komt, met de naam zoals de klas hem kreeg
  const lijnNaam = (k, m) => (m.lijn && ((k.leerlijnen || []).find(x => x.id === m.lijn.id) || {}).naam) || null;
  const vol = (k) => (k.modules || []).length >= MAX_MODULES;

  router.post('/school/module/maak', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const r = leesModule(k, req.body, null);
    if (r.error) return res.status(400).json({ error: r.error });
    if (vol(k)) return res.status(400).json({ error: 'Deze klas zit aan het maximum van ' + MAX_MODULES + ' modules.' });
    const m = Object.assign({ id: rid(5), at: nu(), gedaan: {} }, r.velden);
    k.modules = (k.modules || []).concat([m]);
    save();
    res.json({ ok: true, module: m });
  });

  router.post('/school/module/zet', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const m = zoek(k, req.body.moduleId);
    if (!m) return res.status(404).json({ error: 'Module niet gevonden.' });
    const r = leesModule(k, req.body, m);
    if (r.error) return res.status(400).json({ error: r.error });
    Object.assign(m, r.velden);
    save();
    res.json({ ok: true, module: Object.assign({}, m, { gedaan: undefined, meelees: undefined }) });
  });

  router.post('/school/module/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const t = nu();
    res.json({ ok: true, leerlingen: (k.leerlingen || []).length, school: !!k.schoolCode, meelezenMoet: meelezen.moet(k),
      modules: (k.modules || []).map(m => ({ id: m.id, titel: m.titel, intro: m.intro, vanaf: m.vanaf, na: m.na,
        zichtbaar: m.zichtbaar, stukken: m.stukken.map(s => Object.assign({}, s, teksten.erbij(k, s))), lijn: lijnNaam(k, m), meelees: maakMeelezen.standVan(m),
        af: m.stukken.length ? (k.leerlingen || []).filter(l => moduleAf(k, m, l.sleutel, t)).length : 0 })),
      uitleg: 'U ziet hoeveel leerlingen een module af hebben, niet wie of hoe lang ze keken.' });
  });

  router.post('/school/module/weg', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const id = String(req.body.moduleId || '');
    const was = !!zoek(k, id);
    if (was) {
      k.modules = k.modules.filter(m => m.id !== id);
      for (const m of k.modules) if (m.na === id) m.na = null; // anders wacht hij op iets wat niet meer bestaat
      save();
    }
    res.json({ ok: true, weg: was });
  });

  /* Overnemen uit een andere klas: het token moet ook DIE klas openen. */
  router.post('/school/module/kopieer', (req, res) => {
    const naar = klasVan(req, res); if (!naar) return;
    const van = klasVan({ body: Object.assign({}, req.body, { klasCode: req.body.vanKlas }) }, res); if (!van) return;
    const m = zoek(van, req.body.moduleId);
    if (!m) return res.status(404).json({ error: 'Module niet gevonden in die klas.' });
    if (vol(naar)) return res.status(400).json({ error: 'Deze klas zit aan het maximum van ' + MAX_MODULES + ' modules.' });
    const { stukken, opdrachten, overgeslagen } = kopieerStukken(m.stukken, van.opdrachten, sctx);
    const nieuw = { id: rid(5), at: nu(), gedaan: {}, titel: m.titel, intro: m.intro, vanaf: null, na: null, zichtbaar: false, stukken };
    naar.opdrachten = opdrachten.concat(naar.opdrachten || []);
    naar.modules = (naar.modules || []).concat([nieuw]);
    save();
    res.json({ ok: true, module: nieuw, overgeslagen,
      uitleg: 'Overgenomen als concept, zonder werk van leerlingen.' + (overgeslagen ? ' ' + overgeslagen + ' toets(en) zijn niet meegekomen; zet die in deze klas zelf klaar.' : '') });
  });

  require('./lesmateriaal-leerling')(sctx, { zoek, vandaag, teksten });
  require('./ai-concept')(sctx); // AI bereidt voor, de leraar kijkt na
  require('./vragenbank')(sctx); // eigen toetsvragen, ook uit een ander systeem
  require('./invoer')(sctx, { leesModule, max: MAX_MODULES });
};
