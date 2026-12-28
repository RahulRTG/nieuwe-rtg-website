/* School (deelmodule): bestaand lesmateriaal invoeren. Hoort bij ./lesmateriaal.js;
   het lezen zelf staat in ./invoer-lezer.js.

   Drie grenzen:

   1. EERST KIJKEN, DAN NEMEN. `lees` geeft een voorstel en bewaart niets, ook
      het bestand niet. `neem` zet de gekozen modules in de klas, als concept.
   2. ZONDER GEBRUIKSRECHT KOMT ER NIETS IN. De docent zegt op welke grond hij
      dit gebruikt en van wie het is; dat hangt daarna aan elk stuk. Het is zijn
      verklaring en geen juridische toets door RTG.
   3. ALLES OF NIETS. Past een module niet, dan komt geen enkele erin: een half
      ingevoerde cursus ziet er compleet uit. */
'use strict';
const { decodeer } = require('../kern/uploadquarantaine');
const { leesBestand, MAX_MODULES } = require('./invoer-lezer');

const MAX_BYTES = 5.5 * 1024 * 1024, MAX_TEKENS = 600000;
/* Het huis haalt < en > uit alle tekst. In een som zou "3 < 5" dan "3 5" worden;
   deze tekens lijken erop en blijven staan. */
const hoekjes = (t) => String(t).replace(/</g, '‹').replace(/>/g, '›');

module.exports = (sctx, { leesModule, max }) => {
  const { router, save, rid, nu, schoon, klasVan, bijlageBrug } = sctx;

  router.post('/school/invoer/lees', async (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const s = bijlageBrug && bijlageBrug.opslag;
    if (!s) return res.status(503).json({ error: 'Bestanden controleren kan nu niet. Probeer het later opnieuw.' });
    let d;
    try { d = decodeer(req.body.dataUrl); } catch (e) { return res.status(400).json({ error: 'Kies een Word-bestand, PowerPoint, pdf of cursusexport.' }); }
    if (d.buf.length > MAX_BYTES) return res.status(400).json({ error: 'De tekst in dit bestand is samen te groot. Voer het in delen in.' });
    const scan = await s.scan('school:' + k.code, req.body.dataUrl);
    if (scan) return res.status(scan.status).json({ error: scan.error });
    let r;
    try { r = leesBestand(d.buf, schoon(req.body.naam, 120)); }
    catch (e) {
      if (!e.invoerFout) throw e;
      return res.status(400).json({ error: e.message });
    }
    let hoek = false;
    const net = (t, n) => { if (/[<>]/.test(t)) hoek = true; return schoon(hoekjes(t), n); };
    const modules = r.modules.map(m => ({ titel: net(m.titel, 100), stukken: m.stukken.map(x =>
      Object.assign({ soort: x.soort, titel: net(x.titel, 100) }, x.soort === 'link' ? { url: x.url } : { tekst: net(x.tekst, 8000) })) }));
    res.json({ ok: true, soort: r.soort, modules, nietMee: r.nietMee, rechten: schoon(r.rechten, 400),
      uitleg: 'Dit is een voorstel; er is nog niets bewaard. Kijk het na: opmaak, afbeeldingen en formules komen niet mee.' +
        (r.soort === 'Pdf' ? ' Een pdf bewaart geen alinea\'s of koppen; die leiden wij af uit de opmaak. Heeft u het originele Word- of PowerPoint-bestand, gebruik dan dat.' : '') +
        (hoek ? ' De tekens kleiner dan en groter dan staan er als ‹ en ›.' : '') });
  });

  router.post('/school/invoer/neem', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const rij = Array.isArray(req.body.modules) ? req.body.modules : [];
    if (!rij.length || rij.length > MAX_MODULES) return res.status(400).json({ error: 'Kies 1 tot ' + MAX_MODULES + ' modules om over te nemen.' });
    if (!req.body.gebruik) return res.status(400).json({ error: 'Zeg op welke grond u dit materiaal gebruikt en van wie het is.' });
    if ((k.modules || []).length + rij.length > max) return res.status(400).json({ error: 'Deze klas kan nog ' + Math.max(0, max - (k.modules || []).length) + ' modules hebben.' });
    const nieuw = [];
    let tekens = 0;
    for (const m of rij) {
      const stukken = Array.isArray(m && m.stukken) ? m.stukken : [];
      if (!stukken.length || !stukken.every(x => x && (x.soort === 'uitleg' || x.soort === 'link'))) return res.status(400).json({ error: 'Een ingevoerde module bestaat uit uitleg en links.' });
      const doel = String(m.doel || '').trim();
      const r = leesModule(k, { titel: m.titel, zichtbaar: false,
        stukken: stukken.map(x => ({ soort: x.soort, titel: x.titel, tekst: x.tekst, url: x.url, doel, gebruik: req.body.gebruik })) }, null);
      if (r.error) return res.status(400).json({ error: (schoon(m.titel, 60) || 'Module') + ': ' + r.error });
      for (const x of r.velden.stukken) tekens += (x.tekst || '').length;
      nieuw.push(Object.assign({ id: rid(5), at: nu(), gedaan: {}, ingevoerd: true }, r.velden));
    }
    if (tekens > MAX_TEKENS) return res.status(400).json({ error: 'Dit is te veel tekst voor een keer. Kies minder modules.' });
    k.modules = (k.modules || []).concat(nieuw);
    save();
    res.json({ ok: true, modules: nieuw.map(m => ({ id: m.id, titel: m.titel, stukken: m.stukken.length })),
      uitleg: nieuw.length + (nieuw.length === 1 ? ' module staat' : ' modules staan') + ' als concept in de klas. De klas ziet ze pas als u ze zichtbaar maakt.' });
  });
};
