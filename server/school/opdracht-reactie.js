/* School (deelmodule): reageren bij een opdracht (besluit van de eigenaar,
   29 december 2026).

   1. DE LERAAR ZET HET AAN, PER OPDRACHT. Uit is de beginstand.
   2. ELKE REACTIE GAAT EERST LANGS DE LERAAR, een voor een. Er is geen knop die
      alles tegelijk doorlaat, en geen kanaal van kind naar kind.
   3. HET IS GEEN FORUM. Geen prive-berichten, geen likes, geen tellers en geen
      melding dat er iets nieuws is.
   4. NAMEN ALLEEN IN DE KLAS. De klas ziet wie iets schreef; een ouder ziet
      alleen wat het eigen kind schreef.
   5. WAT IS TEGENGEHOUDEN, BLIJFT VOOR DE LERAAR STAAN. Anders wist een kind
      het bericht waar een ander kind last van had. */
'use strict';
const MAX_TEKST = 500, MAX_PER_KIND = 10;
const rij = (o) => (Array.isArray(o.reacties) ? o.reacties : []);
const kindVan = (k, sleutel) => (k.leerlingen || []).find(x => x.sleutel === sleutel) || null;

/* Wat dit kind, of zijn ouder, bij een opdracht mag zien. */
function reactiesVoor(k, o, l, ouder) {
  if (!o.magReacties) return null;
  const eigen = rij(o).filter(r => r.van === l.sleutel);
  return { open: o.status === 'open' && eigen.length < MAX_PER_KIND,
    mijn: eigen.map(r => ({ id: r.id, tekst: r.tekst, stand: r.stand, uitleg: r.stand === 'weg' ? r.uitleg || null : null })),
    // wie niet meer in de klas zit, staat hier ook niet meer
    klas: ouder ? [] : rij(o).filter(r => r.stand === 'door' && r.van !== l.sleutel && kindVan(k, r.van))
      .map(r => ({ van: kindVan(k, r.van).naam, tekst: r.tekst })) };
}

function maakReacties(sctx, { opdrachtVan }) {
  const { router, klasVan, klasLeerling, save, rid, nu, schoon } = sctx;

  router.post('/school/opdracht/reacties', (req, res) => {
    const k = klasVan(req, res); if (!k) return;
    res.json({ ok: true, opdrachten: (k.opdrachten || []).map(o => ({ id: o.id, titel: o.titel, open: o.status === 'open',
      anoniem: !!o.anoniem, aan: !!o.magReacties,
      reacties: rij(o).map(r => ({ id: r.id, van: (kindVan(k, r.van) || {}).naam || 'oud-leerling', tekst: r.tekst, stand: r.stand, uitleg: r.uitleg || null, at: r.at })) })) });
  });

  router.post('/school/opdracht/reacties-zet', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const aan = req.body.aan === true;
    if (aan && v.o.anoniem) return res.status(400).json({ error: 'Bij anoniem beoordelen kan dit niet: een reactie met naam kan verraden wie welk werk maakte.' });
    v.o.magReacties = aan;
    save();
    res.json({ ok: true, aan, uitleg: aan ? 'De klas kan reageren. U leest elke reactie voordat de klas hem ziet.'
      : 'Reageren staat uit. De klas ziet de reacties niet meer; u wel.' });
  });

  router.post('/school/opdracht/reactie-besluit', (req, res) => {
    const v = opdrachtVan(klasVan(req, res), req, res); if (!v) return;
    const r = rij(v.o).find(x => x.id === String(req.body.reactieId || ''));
    if (!r) return res.status(404).json({ error: 'Deze reactie is er niet meer. De leerling kan hem hebben teruggenomen.' });
    const besluit = String(req.body.besluit || '');
    if (!['door', 'weg'].includes(besluit)) return res.status(400).json({ error: 'Kies: doorlaten of tegenhouden.' });
    r.stand = besluit; r.uitleg = besluit === 'weg' ? schoon(req.body.uitleg, 300) || null : null;
    save();
    res.json({ ok: true, stand: r.stand });
  });

  router.post('/school/opdracht/reactie', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const o = (v.k.opdrachten || []).find(x => x.id === String(req.body.opdrachtId || ''));
    if (!o) return res.status(404).json({ error: 'Opdracht niet gevonden.' });
    if (!o.magReacties) return res.status(409).json({ error: 'Bij deze opdracht kun je niet reageren.' });
    if (o.status !== 'open') return res.status(409).json({ error: 'Deze opdracht is gesloten.' });
    const ruw = String(req.body.tekst == null ? '' : req.body.tekst);
    if (ruw.length > MAX_TEKST) return res.status(400).json({ error: 'Je reactie is te lang (' + ruw.length + ' tekens; het mag tot ' + MAX_TEKST + ').' });
    const tekst = schoon(ruw, MAX_TEKST);
    if (!tekst) return res.status(400).json({ error: 'Schrijf eerst je reactie.' });
    const eigen = rij(o).filter(r => r.van === v.l.sleutel);
    if (eigen.some(r => r.tekst === tekst)) return res.json({ ok: true, ongewijzigd: true, uitleg: 'Deze reactie had je al gestuurd.' });
    if (eigen.length >= MAX_PER_KIND) return res.status(409).json({ error: 'Je hebt hier al ' + MAX_PER_KIND + ' reacties.' });
    o.reacties = rij(o).concat({ id: rid(6), van: v.l.sleutel, tekst, stand: 'wacht', uitleg: null, at: nu() });
    save();
    res.json({ ok: true, uitleg: 'Verstuurd. Je leraar leest het eerst; daarna ziet je klas het.' });
  });

  router.post('/school/opdracht/reactie-terug', (req, res) => {
    const v = klasLeerling(req, res, true); if (!v) return;
    const o = (v.k.opdrachten || []).find(x => x.id === String(req.body.opdrachtId || ''));
    if (!o) return res.status(404).json({ error: 'Opdracht niet gevonden.' });
    const r = rij(o).find(x => x.id === String(req.body.reactieId || '') && x.van === v.l.sleutel);
    if (!r) return res.json({ ok: true, ongewijzigd: true, uitleg: 'Deze reactie is al weg.' });
    if (r.stand === 'weg') return res.status(409).json({ error: 'Je leraar heeft deze reactie tegengehouden. Je klas ziet hem niet.' });
    o.reacties = rij(o).filter(x => x !== r);
    save();
    res.json({ ok: true, uitleg: 'Je reactie is weg.' });
  });
}
module.exports = maakReacties;
module.exports.reactiesVoor = reactiesVoor;
