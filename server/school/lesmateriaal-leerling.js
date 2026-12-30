/* School (deelmodule): lesmodules, de kant van de LEERLING: wat staat er open,
   en dit heb ik gelezen. Hoort bij ./lesmateriaal.js, dat de grenzen opschrijft.
   Een ouder kijkt mee; afvinken doet het kind zelf. */
const { DOELEN } = require('../kern/leerstof');
const { ZELF_AF, stukAf, moduleAf, toegang, gebruikDicht } = require('../kern/lesroute');

const lijnen = require('./leerlijn-klas');
const { voorLeerling } = require('../kern/lescasus');

module.exports = (sctx, { zoek, vandaag, teksten }) => {
  require('./lesmateriaal-casus')(sctx, { zoek, vandaag });
  const { router, save, nu, klasLeerling } = sctx;

  router.post('/school/module/mijn', (req, res) => {
    const v = klasLeerling(req, res, false); if (!v) return;
    const { k, l } = v; const t = nu(), dag = vandaag();
    res.json({ ok: true, leerlijnen: lijnen.voorLeerling(k, m => moduleAf(k, m, l.sleutel, t)), modules: (k.modules || []).filter(m => m.zichtbaar).map(m => {
      const toe = toegang(k, m, l.sleutel, dag, t);
      // een dichte module laat zien DAT hij er is, niet wat erin staat
      return { id: m.id, titel: m.titel, intro: m.intro, open: toe.open, waarom: toe.waarom || null,
        stukken: !toe.open ? [] : m.stukken.map(s => Object.assign({}, s, teksten.erbij(k, s), gebruikDicht(s, dag) ? { url: null, tekst: null, dicht: gebruikDicht(s, dag) } : {}, { af: stukAf(k, m, s, l.sleutel, t),
          zelfAf: ZELF_AF.includes(s.soort) }, s.casus ? { casus: voorLeerling(s.casus) } : {},
        s.soort === 'doel' && DOELEN[s.ref] ? { tekst: DOELEN[s.ref].les, uitleg: (DOELEN[s.ref].uitleg || []).map(u => u.tekst) } : {})) };
    }) });
  });

  router.post('/school/module/stuk-af', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const { k, l } = v;
    const m = zoek(k, req.body.moduleId);
    const s = m && m.zichtbaar && m.stukken.find(x => x.id === String(req.body.stukId || ''));
    if (!s) return res.status(404).json({ error: 'Dit stuk staat niet in je les.' });
    if (!toegang(k, m, l.sleutel, vandaag(), nu()).open) return res.status(403).json({ error: 'Deze les is nog niet open.' });
    if (gebruikDicht(s, vandaag())) return res.status(410).json({ error: gebruikDicht(s, vandaag()) });
    if (!ZELF_AF.includes(s.soort)) return res.status(400).json({ error: s.soort === 'casus' ? 'Deze casus is vanzelf af als je hem hebt uitgespeeld.' : 'Dit stuk is vanzelf af als je het hebt ingeleverd.' });
    if (!m.gedaan) m.gedaan = {};
    const mijn = new Set(Object.hasOwn(m.gedaan, l.sleutel) ? m.gedaan[l.sleutel] : []);
    if (req.body.af === false) mijn.delete(s.id); else mijn.add(s.id);
    m.gedaan[l.sleutel] = [...mijn];
    save();
    res.json({ ok: true, af: mijn.has(s.id) });
  });
};
