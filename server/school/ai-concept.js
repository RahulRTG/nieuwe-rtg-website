/* School (deelmodule): een les of toetsvragen laten voorbereiden door AI
   (besluit van de eigenaar, 29 december 2026). Het model staat in
   ../kern/lesconcept.js.

   1. DE LERAAR BESLIST. Deze route bewaart niets. Een voorbereide les komt pas
      bij de klas als de leraar elk stuk nakeek; dat bewaakt ./lesmateriaal.js.
   2. ER GAAT NIETS OVER EEN KIND NAAR EEN MODEL. Staat er een naam uit de klas
      in de wens, dan gaat de aanvraag niet door.
   3. GEEN AI? DAN ZEGGEN WE DAT, en maakt de leraar de les zelf. */
'use strict';
const { DOELEN } = require('../kern/leerstof');
const { oefenbaar, GEEN_TOETS } = require('../kern/leerstof-fabric');
const { bereidLesVoor } = require('../kern/lesconcept');
const { bevoegdheidswacht } = require('../ai-context');

const NIET_NU = 'Er kwam nu geen bruikbaar voorstel. Maak de les zelf, of probeer het later opnieuw.';
const hoekjes = (t) => String(t == null ? '' : t).replace(/</g, '‹').replace(/>/g, '›');
const woorden = (t) => String(t || '').toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 2);

module.exports = (sctx) => {
  const { router, schoon, eigenVeld, klasVan, anthropic } = sctx;
  const net = (t, n) => schoon(hoekjes(t), n);

  function noemtLeerling(k, wens) {
    const staat = new Set(woorden(wens));
    return (k.leerlingen || []).some(l => woorden(l.naam).some(w => staat.has(w)));
  }

  router.post('/school/ai-concept', async (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    const wat = req.body.wat;
    if (wat !== 'les' && wat !== 'vragen') return res.status(400).json({ error: 'Kies: een les of toetsvragen.' });
    const doel = eigenVeld(DOELEN, String(req.body.doel || '').trim());
    if (!doel) return res.status(400).json({ error: 'Kies eerst het leerdoel.' });
    if (wat === 'vragen' && !oefenbaar(doel)) return res.status(400).json({ error: GEEN_TOETS });
    const wens = schoon(req.body.wens, 400);
    if (noemtLeerling(k, wens)) return res.status(400).json({ error: 'In uw wens staat een woord dat ook de naam van een leerling is. Schrijf hem zonder namen; er gaat niets over een leerling naar de AI.' });
    const controle = bevoegdheidswacht();
    let concept;
    try {
      controle();
      concept = await bereidLesVoor({ anthropic, net, doel, wat, wens });
      controle();
    } catch (e) {
      if (e.code === 'AI_BEVOEGDHEID_INGETROKKEN') return res.status(403).json({ error: 'Uw toegang tot deze klas is gewijzigd. Open de klas opnieuw.' });
      throw e;
    }
    if (!concept) return res.json({ ok: true, ai: false, uitleg: NIET_NU });
    res.json(Object.assign({ ok: true, ai: true, doel: doel.id,
      uitleg: 'Dit heeft AI voorbereid en kan fouten bevatten. Er is nog niets bewaard. Lees alles na voordat u het gebruikt.' }, concept));
  });
};
