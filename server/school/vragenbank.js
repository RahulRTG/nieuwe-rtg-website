/* School (deelmodule): de eigen vragenbank van een klas. De regels staan in
   kern/vragenbank.js, het lezen van een bestand in ./vraag-lezer.js.

   Drie grenzen:

   1. ELKE VRAAG HOORT BIJ EEN LEERDOEL. Zonder leerdoel zegt een uitslag niet
      waar hij over gaat.
   2. WAT VAN BUITEN KOMT, IS VAN IEMAND. Bij ingevoerde vragen zegt de docent
      op welke grond hij ze gebruikt. Vervalt dat recht, dan komt de vraag in
      geen nieuwe toets meer, ook niet uit een toets die al klaarstond.
   3. DE ANTWOORDEN BLIJVEN BIJ DE LERAAR. Er is geen route hier voor een
      leerling; die ziet alleen de vraag, in een toets. */
'use strict';
const { DOELEN } = require('../kern/leerstof');
const { oefenbaar, GEEN_TOETS } = require('../kern/leerstof-fabric');
const { GRONDEN, gebruikDicht } = require('../kern/lesroute');
const { decodeer } = require('../kern/uploadquarantaine');
const { leesVragen, MAX_VRAGEN, MAX_OPTIES, MAX_OOK } = require('./vraag-lezer');

const MAX_BANK = 1000, MAX_BYTES = 4 * 1024 * 1024;
const DAG = /^\d{4}-\d{2}-\d{2}$/;
const hoekjes = (t) => String(t == null ? '' : t).replace(/</g, '‹').replace(/>/g, '›');

module.exports = (sctx) => {
  const { router, save, rid, nu, schoon, eigenVeld, klasVan, bijlageBrug } = sctx;
  const bankVan = (k) => { if (!Array.isArray(k.vragenbank)) k.vragenbank = []; return k.vragenbank; };
  const net = (t, n) => schoon(hoekjes(t), n);

  function leesGebruik(g) {
    if (!g) return { gebruik: null };
    if (!GRONDEN.includes(g.grond)) return { error: 'Kies een grond: ' + GRONDEN.join(', ') + '.' };
    const houder = schoon(g.houder, 120), tot = String(g.tot || '').trim();
    if (!houder) return { error: 'Noem de maker of uitgever van deze vragen.' };
    if (tot && !DAG.test(tot)) return { error: 'Schrijf de einddatum als JJJJ-MM-DD.' };
    if (g.grond === 'licentie' && !tot) return { error: 'Een licentie heeft een einddatum nodig.' };
    return { gebruik: { grond: g.grond, houder, tot: tot || null, ingetrokken: g.ingetrokken === true } };
  }

  // geeft { vraag } of { error }
  function leesVraag(x) {
    const doel = eigenVeld(DOELEN, String((x && x.doel) || '').trim());
    if (!doel) return { error: 'Kies het leerdoel waar deze vraag bij hoort.' };
    if (!oefenbaar(doel)) return { error: GEEN_TOETS };
    const v = net(x.vraag, 1000), a = net(x.antwoord, 200);
    if (!v) return { error: 'Schrijf de vraag op.' };
    if (!a) return { error: 'Vul het goede antwoord in.' };
    let opties = null, ook = [];
    if (Array.isArray(x.opties) && x.opties.length) {
      opties = x.opties.map(o => net(o, 200));
      if (opties.length < 2 || opties.length > MAX_OPTIES || opties.some(o => !o)) return { error: 'Geef 2 tot ' + MAX_OPTIES + ' keuzes, allemaal ingevuld.' };
      if (new Set(opties).size !== opties.length) return { error: 'Twee keuzes zijn precies gelijk.' };
      if (!opties.includes(a)) return { error: 'Het goede antwoord staat niet tussen de keuzes.' };
    } else ook = [...new Set((Array.isArray(x.ook) ? x.ook : []).map(o => net(o, 200)).filter(o => o && o !== a))].slice(0, MAX_OOK);
    return { vraag: { doel: doel.id, v, a, opties, ook } };
  }

  router.post('/school/vraag/lees', async (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const s = bijlageBrug && bijlageBrug.opslag;
    if (!s) return res.status(503).json({ error: 'Bestanden controleren kan nu niet. Probeer het later opnieuw.' });
    let d;
    try { d = decodeer(req.body.dataUrl); } catch (e) { return res.status(400).json({ error: 'Kies een bestand met toetsvragen: QTI of Moodle XML.' }); }
    if (d.buf.length > MAX_BYTES) return res.status(400).json({ error: 'De tekst in dit bestand is samen groter dan 4 MB. Voer het in delen in.' });
    const scan = await s.scan('school:' + k.code, req.body.dataUrl);
    if (scan) return res.status(scan.status).json({ error: scan.error });
    let r;
    try { r = leesVragen(d.buf); } catch (e) { if (!e.invoerFout) throw e; return res.status(400).json({ error: e.message }); }
    res.json({ ok: true, nietMee: r.nietMee,
      vragen: r.vragen.map(q => ({ vraag: net(q.vraag, 1000), antwoord: net(q.antwoord, 200), opties: q.opties && q.opties.map(o => net(o, 200)), ook: q.ook.map(o => net(o, 200)) })),
      uitleg: 'Dit is een voorstel; er is nog niets bewaard. Lees elke vraag en het antwoord na voordat u ze overneemt.' });
  });

  /* Nieuwe vragen, of met `vraagId` een bestaande bijwerken. Alles of niets. */
  router.post('/school/vraag/bewaar', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const rij = Array.isArray(req.body.vragen) ? req.body.vragen : [];
    if (!rij.length || rij.length > MAX_VRAGEN) return res.status(400).json({ error: 'Bewaar 1 tot ' + MAX_VRAGEN + ' vragen per keer.' });
    if (req.body.ingevoerd === true && !req.body.gebruik) return res.status(400).json({ error: 'Zeg op welke grond u deze vragen gebruikt en van wie ze zijn.' });
    const g = leesGebruik(req.body.gebruik);
    if (g.error) return res.status(400).json({ error: g.error });
    const bank = bankVan(k), klaar = [];
    const id = String(req.body.vraagId || ''), oud = id ? bank.find(q => q.id === id) : null;
    if (id && !oud) return res.status(404).json({ error: 'Deze vraag staat niet meer in de vragenbank.' });
    if (id && rij.length !== 1) return res.status(400).json({ error: 'Wijzig een vraag tegelijk.' });
    for (let i = 0; i < rij.length; i++) {
      const r = leesVraag(rij[i]);
      if (r.error) return res.status(400).json({ error: (rij.length > 1 ? 'Vraag ' + (i + 1) + ': ' : '') + r.error });
      klaar.push({ oud, velden: Object.assign(r.vraag, { gebruik: req.body.gebruik ? g.gebruik : oud ? oud.gebruik : null }) });
    }
    /* Wat er al precies zo staat, komt er niet nog eens in: anders kan een
       leerling in een toets twee keer dezelfde vraag loten. */
    const zoals = (q) => JSON.stringify([q.doel, q.v, q.a, q.opties]), gezien = new Set(bank.filter(q => q !== oud).map(zoals));
    const nieuw = klaar.filter(x => { const z = zoals(x.velden), dubbel = gezien.has(z); gezien.add(z); return !dubbel; });
    if (oud && !nieuw.length) return res.status(409).json({ error: 'Deze vraag staat al precies zo in de vragenbank.' });
    if (bank.length + nieuw.filter(x => !x.oud).length > MAX_BANK) return res.status(400).json({ error: 'De vragenbank van deze klas heeft plaats voor ' + MAX_BANK + ' vragen.' });
    for (const x of nieuw) if (x.oud) Object.assign(x.oud, x.velden); else bank.push(Object.assign({ id: rid(5), at: nu() }, x.velden));
    save();
    res.json({ ok: true, bewaard: nieuw.length, alAanwezig: klaar.length - nieuw.length, totaal: bank.length });
  });

  router.post('/school/vraag/lijst', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const dag = nu().slice(0, 10);
    res.json({ ok: true, vragen: (k.vragenbank || []).map(q => ({ id: q.id, doel: q.doel, doelNaam: (DOELEN[q.doel] || {}).naam || q.doel,
      vraag: q.v, antwoord: q.a, opties: q.opties, ook: q.ook, gebruik: q.gebruik, dicht: gebruikDicht(q, dag) })) });
  });

  router.post('/school/vraag/weg', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const id = String(req.body.vraagId || ''), was = (k.vragenbank || []).some(q => q.id === id);
    if (was) { k.vragenbank = k.vragenbank.filter(q => q.id !== id); save(); }
    res.json({ ok: true, weg: was, uitleg: 'Een toets die al klaarstaat, houdt zijn eigen kopie van de vraag.' });
  });
};
