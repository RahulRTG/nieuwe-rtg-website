/* School (deelmodule): de leraar spreekt feedback in, met geluid of beeld. Hoort
   bij ./opdracht-bijlage.js, dat bewaart, toont en wist.

   - De leerling hoort hem pas als de leraar het oordeel vastlegt of het werk
     terugstuurt (./opdracht-oordeel.js). Tot die tijd kan de opname nog weg.
   - Er staat altijd in woorden bij wat er gezegd wordt. Zonder die zin heeft een
     dove leerling geen feedback.
   - Het is geen gesprek: een leerling kan er niet op terugspreken. */
'use strict';
const { createHash } = require('node:crypto');
const { decodeer } = require('../kern/uploadquarantaine');
const { keurOpname } = require('./bijlage-opname');
const R = require('./bijlage-regels');

const PER_WERK = 3;

module.exports = (sctx, { opdrachtVan, opslag, dicht, bewaar }) => {
  const { router, save, schoon, eigenVeld, klasVan } = sctx;

  function werkplek(req, res) {
    const x = opdrachtVan(klasVan(req, res), req, res); if (!x) return null;
    const w = eigenVeld(x.o.werk, String(req.body.inzendingId || ''));
    if (!w) { res.status(404).json({ error: 'Inzending niet gevonden.' }); return null; }
    if (w.stand === 'terug') { res.status(409).json({ error: 'U hebt dit werk teruggestuurd; wacht op de nieuwe versie.' }); return null; }
    return { k: x.k, o: x.o, w };
  }

  router.post('/school/opdracht/feedback-opname', async (req, res) => {
    let p = werkplek(req, res); if (!p) return;
    const over = schoon(req.body.over, 300);
    if (over.length < 5) return res.status(400).json({ error: 'Schrijf er kort bij wat u zegt, voor wie het niet kan horen.' });
    const s = opslag();
    if (!s) return dicht(res);
    let d;
    try { d = decodeer(req.body.dataUrl); } catch (e) { return res.status(400).json({ error: 'De opname mag hooguit 4 MB zijn.' }); }
    if (d.buf.length > R.MAX_BYTES) return res.status(400).json({ error: 'Deze opname is te groot. Maak hem korter.' });
    const scan = await s.scan('school:' + p.k.code, req.body.dataUrl);
    if (scan) return res.status(scan.status).json({ error: scan.error });
    p = werkplek(req, res); if (!p) return; // de scan duurde even
    const f = keurOpname(d.buf, 'video');
    if (f.error) return res.status(400).json({ error: f.error });
    const merk = createHash('sha256').update(f.bytes).digest('hex'), er = R.gesproken(p.o, p.w).filter(R.leeft);
    const zelfde = er.find(b => b.merk === merk);
    if (zelfde) {
      if (zelfde.over !== over) { zelfde.over = over; save(); }
      return res.json({ ok: true, bijlage: { id: zelfde.id, soort: zelfde.soort } });
    }
    if (er.length >= PER_WERK) return res.status(409).json({ error: 'Bij dit werk staan al ' + PER_WERK + ' opnames. Haal er eerst een weg.' });
    return bewaar(res, p.k, p.o, f, { door: 'leraar', voor: p.w.id, merk, over }, 'leraar');
  });
};
