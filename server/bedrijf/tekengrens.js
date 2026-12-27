/* RTG Werk OS (deellaag): de TEKENGRENS en de BETAALWIJZE van een uitgave.

   Twee besluiten van de eigenaar (23 september 2026), en dit bestand is de plek
   waar ze iets tegenhouden:

   1. DE STRENGSTE VAN TWEE GRENZEN. Een lid van de werkruimte kan een tekengrens
      dragen (hier gezet, zoals zijn rollen). Is de werkruimte gekoppeld aan een
      entiteit in de concerngraaf, en is dit lid daar bestuurder of gevolmachtigde
      op zijn RTG-codenaam, dan geldt ook de tekenlimiet uit die graaf -- en de
      laagste van de twee wint. Beide versmallen alleen; geen van beide verleent
      een recht. Een bestuurder met een vrije naam of als extern vastgelegd telt
      niet mee: vergelijken op een naam die niemand heeft gecontroleerd is raden.
   2. DE BETAALWIJZE kiest de werkruimte zelf: `extern` (standaard), `rekening` of
      `entiteit`. De tweede kan alleen als RTG die weg heeft aangezet
      (kern/werkbetaling.js), de derde alleen zolang de eigenaar van de gekoppelde
      entiteit hier beheerder is en er zelf voor koos (./entiteitkoppeling.js).
      Vervalt dat, dan valt de werkruimte terug op extern, met de reden.

   De koppeling aan een entiteit legt alleen een lid dat zelf eigenaar van die
   entiteit is (zijn RTG-sleutel), nooit het beheer-token: anders kan iemand zijn
   werkruimte aan andermans bedrijf hangen en diens tekenlimieten lenen. De
   koppeling opent niets naar de zaak of de rekening achter die entiteit; dat zijn
   eigen keuzes, en wie loslaat of omhangt kiest daar opnieuw. */
'use strict';

const EENHEID = require('../kern/geld/eenheid');

module.exports = (sctx) => {
  const { app, save, schoon, werkPoort, log, eigenVeld, kern } = sctx;
  const euro = (c) => (Number(c || 0) / 100).toFixed(2);

  /* Wie de werkruimte beheert, zet de grens -- maar nooit zijn EIGEN grens: een
     versmalling die de versmalde zelf kan weghalen, versmalt niets. */
  app.post('/api/bedrijf/lid/tekengrens', (req, res) => {
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    const w = g.w;
    const l = eigenVeld(w.leden, String(req.body.lidId || ''));
    if (!l) return res.status(404).json({ error: 'Dat lid kennen we niet.' });
    if (!g.directie && l.id === g.l.id) return res.status(409).json({
      error: 'Uw eigen tekengrens zet een ander. Een grens die u zelf kunt weghalen, begrenst niets.' });
    const leeg = req.body.bedrag == null || req.body.bedrag === '';
    const centen = leeg ? null : EENHEID.naarCenten(Number(req.body.bedrag));
    if (!leeg && !(centen >= 0)) return res.status(400).json({ error: 'Een tekengrens is een bedrag in euro, of leeg om hem weg te halen.' });
    l.tekengrensCenten = centen;
    log(w, g.directie ? null : g.l, 'tekengrens', l.id, leeg ? 'weg' : euro(centen));
    save();
    res.json({ ok: true, lidId: l.id, tekengrens: leeg ? null : euro(centen),
      let: leeg ? 'Geen tekengrens in de werkruimte. Is de werkruimte aan een entiteit gekoppeld, dan kan de concerngraaf nog een grens geven.'
        : 'Dit lid keurt namens geld.goedkeuren niets goed boven ' + euro(centen) + ' euro. Een grens versmalt alleen; hij geeft geen recht.' });
  });

  app.post('/api/bedrijf/werkruimte/entiteit', (req, res) => {
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    /* Het beheer-token is geen gezicht (403); een lid zonder RTG-account heeft een
       goede sleutel maar geen entiteit om te bezitten (409, en dus niet uitgelogd). */
    if (g.directie || !g.l.rtgKey) return res.status(g.directie ? 403 : 409).json({
      error: 'Een werkruimte koppelt u aan een entiteit met een lid dat aan zijn eigen RTG-account hangt, niet met het beheer-token.' });
    /* Niets gekozen is geen loskoppeling. Losmaken is een lege tekst die er met opzet staat:
       anders haalt wie op de knop drukt zonder te kiezen de tekenlimieten en het meelezen eraf. */
    if (typeof req.body.entiteitId !== 'string') return res.status(400).json({ error: 'Kies aan welke entiteit deze werkruimte hangt.' });
    const id = schoon(req.body.entiteitId, 40);
    /* Loskoppelen doet ook alleen de eigenaar van wat er NU hangt: anders is
       loskoppelen de weg om de tekenlimieten en het bestuur te ontlopen. */
    const huidig = g.w.entiteitId ? kern.concernWerk.entiteitVind(g.w.entiteitId) : null;
    if (huidig && huidig.eigenaar !== g.l.rtgKey) return res.status(404).json({ error: 'De gekoppelde entiteit staat niet op uw naam.' });
    if (!id) {
      sctx.entiteitLos(g.w); log(g.w, g.l, 'entiteit-los', null); save();
      return res.json({ ok: true, entiteitId: null, let: 'Losgekoppeld: alleen de tekengrens van de werkruimte telt nog. ' +
        'Betalen vanaf de entiteit, de tekenwijze en het meelezen van de zaak zijn met de koppeling vervallen.' });
    }
    const e = kern.concernWerk.entiteitVind(id);
    if (!e || e.eigenaar !== g.l.rtgKey) return res.status(404).json({ error: 'Deze entiteit staat niet op uw naam.' });
    const omgehangen = !!g.w.entiteitId && g.w.entiteitId !== e.id;
    if (g.w.entiteitId !== e.id) sctx.entiteitLos(g.w);
    g.w.entiteitId = e.id;
    log(g.w, g.l, 'entiteit-gekoppeld', e.id);
    save();
    res.json({ ok: true, entiteitId: e.id,
      let: 'Gekoppeld. Wie in deze werkruimte ook bestuurder of gevolmachtigde van de entiteit is op zijn codenaam, keurt voortaan binnen de laagste van twee grenzen. De zaak achter de entiteit leest hierdoor niet mee; dat zet u apart aan.' +
        (omgehangen ? ' Wat bij de vorige entiteit was gekozen (betalen, tekenwijze, meelezen), geldt niet meer.' : '') });
  });

  app.post('/api/bedrijf/werkruimte/betaalwijze', (req, res) => {
    const g = werkPoort(req, res, 'werkruimte'); if (!g) return;
    const wijze = String(req.body.wijze || '');
    if (!['extern', 'rekening', 'entiteit'].includes(wijze)) return res.status(400).json({ error: 'Kies extern, rekening of entiteit.' });
    const nee = wijze === 'entiteit' ? sctx.entiteitKeuzeNee(g) : null;
    if (nee) return res.status(nee.status).json({ error: nee.error, recht: nee.recht });
    const rtg = kern.werkBankpadStand();
    if (wijze === 'rekening' && !rtg.aan) return res.status(409).json({
      error: 'RTG heeft betalen via RTG Rekening voor werkruimtes (nog) niet aangezet.', uitleg: rtg.uitleg });
    sctx.betaalwijzeZet(g, wijze);
    log(g.w, g.l, 'betaalwijze', null, wijze);
    save();
    res.json(Object.assign({ ok: true }, betaalwijze(g.w, g.l)));
  });

  /* Welke weg geldt NU: de keuze van de werkruimte, tenzij RTG de weg dicht heeft of
     de eigenaar van de entiteit er niet meer voor instaat. `lid` is wie het leest. */
  function betaalwijze(w, lid) {
    if (w.betaalwijze === 'entiteit') return sctx.entiteitWeg(w, lid);
    if (w.betaalwijze !== 'rekening') return { wijze: 'extern', gekozen: w.betaalwijze || 'extern', reden: null };
    const rtg = kern.werkBankpadStand();
    return rtg.aan ? { wijze: 'rekening', gekozen: 'rekening', reden: null }
      : { wijze: 'extern', gekozen: 'rekening', reden: 'RTG heeft betalen via RTG Rekening uitgezet; tot het weer aan staat, wordt buiten RTG betaald.' };
  }

  /* Aan welke entiteit deze werkruimte hangt, en uit welke wie er kijkt kan kiezen: alleen die op
     ZIJN naam. Van een entiteit van een ander zegt dit dat hij er hangt, en niet hoe hij heet. */
  function entiteitKeuze(g) {
    const key = g.directie ? null : g.l.rtgKey, keuzes = key ? kern.concernWerk.entiteitKeuzes(key) : [];
    const eigen = keuzes.find(x => x.id === g.w.entiteitId) || null;
    return { gekoppeld: !!g.w.entiteitId, huidig: eigen ? eigen.id : null, naam: eigen ? eigen.naam : null, keuzes,
      uitleg: eigen ? 'Deze werkruimte hangt aan uw entiteit ' + eigen.naam + '.'
        : g.w.entiteitId ? sctx.wieMaaktLos(g.w) || 'Deze werkruimte hangt aan een entiteit van een ander. Alleen de eigenaar daarvan kan haar omhangen of losmaken.'
        : !key ? 'Niet gekoppeld. Koppelen doet een lid dat aan zijn eigen RTG-account hangt.'
        : keuzes.length ? 'Niet gekoppeld. Kies hieronder uw entiteit.'
        : 'Niet gekoppeld, en u heeft nog geen entiteit. Die maakt u in Concern.' };
  }

  /* De grendel op het bedrag. Null is door; een object is de weigering. */
  function tekengrensWeigering(g, obj, recht) {
    if (recht !== 'geld.goedkeuren') return null;
    const bedrag = Number(obj.waardeCenten || 0);
    const eigen = g.l.tekengrensCenten;
    if (eigen != null && bedrag > eigen) return { status: 403,
      error: 'Dit bedrag (' + euro(bedrag) + ' euro) ligt boven uw tekengrens van ' + euro(eigen) + ' euro in deze werkruimte. Een lid met een hogere grens keurt dit goed.' };
    if (!g.w.entiteitId || !g.l.rtgCodenaam) return null;
    const m = kern.concernWerk.concernMagTekenen(g.w.entiteitId, bedrag / 100);
    const ik = (m.teLaag || []).find(x => x.herkend && x.wie === g.l.rtgCodenaam);
    if (ik) return { status: 403,
      error: 'Dit bedrag (' + euro(bedrag) + ' euro) ligt boven uw tekenlimiet van ' + Number(ik.limiet).toFixed(2) +
        ' euro als bestuurder of gevolmachtigde van de gekoppelde entiteit. De strengste van de twee grenzen geldt.' };
    return null;
  }

  return { tekengrensWeigering, betaalwijze, entiteitKeuze };
};
