/* School (deelmodule): foto's, pdf's en opnames bij een opdracht -- opslaan, tonen en
   wissen. De regels staan in ./bijlage-regels.js.

   De bytes staan in de privéopslag van het huis (media.js), versleuteld zodra
   RTG_ENC_KEY is gezet (kluis.js); zonder die sleutel staan ze er leesbaar. In de
   klas staat alleen een verwijzing, en die gaat nooit naar buiten. Elke keer
   tonen loopt langs dezelfde poort als het werk zelf; er bestaat geen link die
   iemand kan doorsturen.

   DE VERWIJZING STAAT ER EERDER DAN HET BESTAND. Valt de server ertussen uit,
   dan vindt de veeg de rest terug. Wissen is pas klaar als de opslag zegt dat
   het bestand weg is; lukt dat niet, dan blijft de opdracht staan en probeert
   de bewaarveger het elk uur opnieuw. Tot die tijd toont niemand hem meer. */
'use strict';
const { createHash } = require('node:crypto');
const { decodeer } = require('../kern/uploadquarantaine');
const { kanInleveren } = require('../kern/opdracht');
const { datumIn } = require('../kern/tijdzone');
const { datum } = require('../lib/klok');
const R = require('./bijlage-regels');
const { isOpname } = require('./bijlage-opname');

module.exports = (sctx, { opdrachtVan }) => {
  const { router, save, rid, nu, schoon, eigenVeld, klasVan, klasLeerling, K, S, G, bijlageBrug } = sctx;
  const opslag = () => (bijlageBrug && bijlageBrug.opslag) || null;
  const dicht = (res) => res.status(503).json({ error: 'Bijlagen opslaan kan nu niet. Lever je tekst in, of probeer het later.' });
  // na elke wachttijd opnieuw opzoeken: intussen kan er iets zijn veranderd
  const vind = (plek) => {
    const k = eigenVeld(K(), plek.klas);
    const o = k && (k.opdrachten || []).find(x => x.id === plek.opdracht);
    return { o, b: o && eigenVeld(o.bijlagen || {}, plek.id) };
  };

  async function wis(plek, reden) {
    const { b } = vind(plek);
    if (!b) return true;
    if (!b.wissen) { b.wissen = reden; save(); }
    if (b.ref) {
      const s = opslag();
      if (!s) return false;
      try { await s.media.wisPrive(b.ref); }
      catch (e) { console.warn('[school] een bijlage is nog niet gewist en wordt opnieuw geprobeerd:', String(e.code || e.message)); return false; }
    }
    const nog = vind(plek);
    if (!nog.b) return true;
    /* In ingeleverd werk blijft staan DAT er iets was; een foto die nooit is
       ingeleverd laat niets achter behalve de telling voor de rem. */
    nog.b.ref = null; nog.b.merk = null; delete nog.b.over; nog.b.gewistOp = nog.b.gewistOp || nu();
    save();
    return true;
  }

  const bestaat = (sleutel) => {
    const [gezin, profiel] = String(sleutel).split(':'), g = eigenVeld(G(), gezin);
    return !!(g && eigenVeld(g.profielen || {}, profiel));
  };

  /* Alles wat weg moet: de termijn, een profiel of gezin dat er niet meer is,
     en wat eerder niet lukte. */
  async function veeg() {
    const t = datum().getTime(), weg = [];
    for (const [klas, k] of Object.entries(K())) for (const o of k.opdrachten || []) for (const b of R.alle(o)) {
      const termijn = R.termijnVan(k.schoolCode ? eigenVeld(S(), k.schoolCode) : null);
      if (!b.ref) continue;
      // feedback van de leraar hoort bij de leerlingen van dat werk, niet bij wie sprak
      const over = b.voor ? (R.werkBij(o, b) || { leden: [] }).leden : [b.door];
      const reden = b.wissen || (!over.some(bestaat) ? 'gezin' : R.verlopen(o, b, t, termijn) ? 'termijn' : null);
      if (reden) weg.push([{ klas, opdracht: o.id, id: b.id }, reden]);
    }
    let gewist = 0;
    for (const [plek, reden] of weg) if (await wis(plek, reden)) gewist++;
    return gewist;
  }
  if (bijlageBrug) bijlageBrug.veeg = veeg;

  require('./bijlage-termijn')(sctx); // de directie kiest hoe lang ze blijven staan

  // de leerling in zijn klas, met een opdracht waar nu iets bij mag
  function plaats(req, res) {
    const v = klasLeerling(req, res, true); if (!v) return null;
    const x = opdrachtVan(v.k, req, res); if (!x) return null;
    if (!R.magIets(x.o)) { res.status(409).json({ error: 'Bij deze opdracht lever je alleen tekst in.' }); return null; }
    const kan = kanInleveren(x.o, v.l.sleutel, datumIn(datum()));
    if (!kan.mag) { res.status(409).json({ error: kan.waarom }); return null; }
    return { k: v.k, o: x.o, l: v.l };
  }

  router.post('/school/opdracht/bijlage/kies', async (req, res) => {
    let p = plaats(req, res); if (!p) return;
    const s = opslag();
    if (!s) return dicht(res);
    let d;
    try { d = decodeer(req.body.dataUrl); } catch (e) { return res.status(400).json({ error: 'Kies een bestand van hooguit 4 MB.' }); }
    const scan = await s.scan(p.l.sleutel, req.body.dataUrl);
    if (scan) return res.status(scan.status).json({ error: scan.error });
    p = plaats(req, res); if (!p) return; // de scan duurde even
    const { k, o, l } = p;
    const f = R.keurVoor(o, d.buf, d.mime);
    if (f.error) return res.status(400).json({ error: f.error });
    /* Wie niet hoort of ziet, moet ook weten wat er gebeurt: bij een opname
       hoort een zin in woorden. */
    const over = isOpname(f.mime) ? schoon(req.body.over, 300) : '';
    if (isOpname(f.mime) && over.length < 5) return res.status(400).json({ error: 'Schrijf er kort bij wat er te horen of te zien is.' });
    // dezelfde foto nog een keer is dezelfde bijlage
    const merk = createHash('sha256').update(f.bytes).digest('hex');
    const eigen = R.alle(o).filter(b => b.door === l.sleutel);
    const zelfde = eigen.find(b => b.merk === merk && R.leeft(b));
    if (zelfde && over && zelfde.over !== over) { zelfde.over = over; save(); }
    if (zelfde) return res.json({ ok: true, bijlage: { id: zelfde.id, soort: zelfde.soort } });
    if (R.klaargezet(o, l.sleutel).length >= R.PER_VERSIE) return res.status(409).json({ error: 'Je hebt al ' + R.PER_VERSIE + ' bijlagen klaarstaan. Haal er eerst een weg.' });
    if (eigen.length >= R.PER_LEERLING) return res.status(409).json({ error: 'Je hebt bij deze opdracht al heel veel bijlagen gekozen. Vraag je leraar om hulp.' });

    return bewaar(res, k, o, f, Object.assign({ door: l.sleutel, merk }, over ? { over } : {}), 'leerling');
  });

  /* Keuren is dan al gebeurd. `wie` staat erbij als het schrijven mislukt. */
  async function bewaar(res, k, o, f, velden, wie) {
    const s = opslag();
    if (!s) return dicht(res);
    const b = Object.assign({ id: rid(8), soort: f.soort, mime: f.mime, ref: s.media.reserveerPrive(f.mime), at: nu(), klaar: false }, velden);
    const plek = { klas: k.code, opdracht: o.id, id: b.id };
    if (!o.bijlagen) o.bijlagen = {};
    o.bijlagen[b.id] = b;
    save();
    // op PostgreSQL bewaart een verzoek pas aan het eind: hier moet de verwijzing er al staan (zie de kop)
    if (bijlageBrug.vast) await bijlageBrug.vast();
    try { await s.media.schrijfPrive(b.ref, f.bytes); }
    catch (e) { await wis(plek, wie); return dicht(res); }
    const nog = vind(plek);
    if (!nog.b || nog.b.wissen) return res.status(409).json({ error: 'Deze bijlage is intussen weggehaald.' });
    nog.b.klaar = true;
    save();
    return res.json({ ok: true, bijlage: { id: b.id, soort: b.soort } });
  }

  /* Een vergissing moet weg kunnen, ook uit een eerdere versie, zolang er nog
     geen oordeel op rust. Weg is dan echt weg. */
  router.post('/school/opdracht/bijlage/weg', async (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const x = opdrachtVan(v.k, req, res); if (!x) return;
    const b = eigenVeld(x.o.bijlagen || {}, String(req.body.bijlageId || ''));
    if (!b || b.door !== v.l.sleutel) return res.status(404).json({ error: 'Bijlage niet gevonden.' });
    const w = R.werkMet(x.o, b.id);
    if (w && w.beoordeling) return res.status(409).json({ error: 'Dit werk is al beoordeeld. Je leraar kan de bijlage voor je weghalen.' });
    await wis({ klas: v.k.code, opdracht: x.o.id, id: b.id }, 'leerling');
    res.json({ ok: true });
  });

  router.post('/school/opdracht/bijlage/wis', async (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const x = opdrachtVan(k, req, res); if (!x) return;
    const b = eigenVeld(x.o.bijlagen || {}, String(req.body.bijlageId || ''));
    if (!b || !R.werkBij(x.o, b)) return res.status(404).json({ error: 'Bijlage niet gevonden.' });
    await wis({ klas: k.code, opdracht: x.o.id, id: b.id }, 'leraar');
    res.json({ ok: true });
  });

  require('./opdracht-gesproken')(sctx, { opdrachtVan, opslag, dicht, bewaar });
  require('./opdracht-bijlage-toon')(sctx, { opdrachtVan, opslag, dicht });
};
