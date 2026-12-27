/* RTG Werk OS (deellaag): WAT DE KOPPELING AAN EEN ENTITEIT NU NOG WAARD IS.

   De eigenaar van een entiteit hangt een werkruimte aan haar (./tekengrens.js).
   Tot 22 december 2026 bleef dat gelden als hij uit dienst was: wie achterbleef
   kon kiezen voor "betalen vanaf de entiteit" en betaalde van ZIJN rekening.
   Losmaken kon hij niet, want hij kwam de werkruimte niet meer in; en verwijderde
   hij de entiteit, dan liepen de betalingen door. Daarom staat hier:

   1. OF ER VAN HAAR REKENING MAG WORDEN BETAALD, gevraagd bij het kiezen en bij
      ELKE betaling (./entiteitbetaling.js). Een koppeling is een aantekening van
      toen; bevoegdheid is van nu (./zaakketen.js). De entiteit bestaat, haar
      eigenaar is hier nu precies een keer een actief lid met het recht
      `werkruimte`, en zijn account staat open. Zo niet, dan betaalt de werkruimte
      buiten RTG, met de reden erbij.
   2. WIE DAARVOOR KIEST: alleen de eigenaar zelf. Een medebeheerder of het
      beheer-token wijst geen rekening van een ander aan, en ziet haar IBAN niet.
      Ervan AF mag iedereen die de betaalwijze mag zetten. De werkruimte onthoudt
      WIE koos, voor welke entiteit en wanneer (`betaalKeuze`), want de keuze
      geldt zolang hij hier beheerder bleef (./rollen-beleid.js `keuzeGeldt`): wie
      wegging en later weer wordt toegelaten, kiest opnieuw. Een keuze van voor
      22 december 2026 zegt niet wie haar maakte, en wordt dus ook opnieuw gemaakt.
   3. HOE ZIJ LOSKOMT, ook van buiten: de eigenaar doet dat vanuit zijn concern
      (routes/concern/werkruimte.js), en het journaal van de werkruimte meldt het.
      De betaalwijze, de tekenwijze en het meelezen waren ZIJN keuzes over DEZE
      entiteit; die gaan mee weg. Wie daarna een andere entiteit koppelt, kiest
      opnieuw. Kan wie er nu werkt niets losmaken, dan zegt `wieMaaktLos` wie wel. */
'use strict';

const KETEN = require('./zaakketen');
const { keuzeGeldt } = require('./rollen-beleid');
const BUITEN = ' Zolang dat zo is, wordt buiten RTG betaald.';

module.exports = (sctx) => {
  const { save, nu, log, kern, db, werkruimtesKijk, eigenVeld } = sctx;
  const rekeningVan = (id) => (typeof kern.entiteitRekening === 'function' ? kern.entiteitRekening(id) : null);

  /* KAN het nu, los van de vraag of iemand ervoor koos? `lid` is wie ervoor instaat. */
  function kan(w) {
    const zoek = KETEN.zoekers(kern, db), s = KETEN.entiteitAchter(w, zoek);
    if (!w.entiteitId) return { nee: 'De werkruimte hangt niet (meer) aan een entiteit.' };
    if (!s || !zoek.accountOpen(s.entiteit.eigenaar)) return { nee: 'De eigenaar van de gekoppelde entiteit is geen beheerder van deze werkruimte (meer), of de entiteit bestaat niet meer.' };
    const rekening = rekeningVan(s.entiteit.id);
    return rekening ? { lid: s.lid, rekening } : { nee: 'De gekoppelde entiteit heeft geen RTG-rekening.' };
  }

  /* En MAG het: `lid` is wie het antwoord leest; alleen de eigenaar krijgt het IBAN erbij. */
  function entiteitWeg(w, lid) {
    const k = kan(w), nee = k.nee || (keuzeGeldt(w, w.betaalKeuze, k.lid) ? null
      : 'De eigenaar van de gekoppelde entiteit moet (opnieuw) kiezen voor betalen vanaf haar rekening. Dat is ook nodig als de eigenaar tussendoor een tijd geen beheerder van deze werkruimte was.');
    if (nee) return { wijze: 'extern', gekozen: 'entiteit', reden: nee + BUITEN };
    return Object.assign({ wijze: 'entiteit', gekozen: 'entiteit', reden: null }, lid && lid.id === k.lid.id ? { iban: k.rekening.iban } : {});
  }

  /* Waarom deze mens er niet voor mag kiezen; null is: hij mag. Een weigering op
     wie u bent draagt `recht`, anders logt het scherm het lid uit (apps/werk/kern.js). */
  function entiteitKeuzeNee(g) {
    const e = g.w.entiteitId ? kern.concernWerk.entiteitVind(g.w.entiteitId) : null;
    if (!e) return { status: 409, error: 'Betalen vanaf de entiteit kan pas als de werkruimte aan een entiteit hangt die een RTG-rekening heeft.' };
    if (g.directie || !g.l.rtgKey || g.l.rtgKey !== e.eigenaar) return { status: 403, recht: 'werkruimte',
      error: 'Alleen de eigenaar van de entiteit kiest ervoor dat er van haar rekening wordt betaald.' };
    const { nee } = kan(g.w);
    return nee ? { status: 409, error: nee + BUITEN } : null;
  }

  /* De keuze zelf, nadat `entiteitKeuzeNee` haar doorliet. */
  function betaalwijzeZet(g, wijze) {
    g.w.betaalwijze = wijze;
    if (wijze === 'entiteit') g.w.betaalKeuze = { entiteit: g.w.entiteitId, lid: g.l.id, at: nu() };
    else delete g.w.betaalKeuze;
  }

  function entiteitLos(w) {
    w.entiteitId = null;
    delete w.zaakLeest; delete w.betaalKeuze; delete w.tekenwijze;
    if (w.betaalwijze === 'entiteit') w.betaalwijze = 'extern';
  }

  /* Wie deze koppeling kan losmaken als dat hier niet vanzelf spreekt; null is: de
     eigenaar werkt hier en doet het zelf. Zonder dit antwoord blijft een werkruimte
     met tekenwijze `bestuur` zitten met uitgaven die niemand kan afronden. */
  function wieMaaktLos(w) {
    if (!w.entiteitId || KETEN.entiteitAchter(w, KETEN.zoekers(kern, db))) return null;
    return kern.concernWerk.entiteitVind(w.entiteitId)
      ? 'De eigenaar van de gekoppelde entiteit is geen beheerder van deze werkruimte (meer). Alleen die eigenaar kan de werkruimte losmaken, vanuit RTG Concern.'
      : 'De gekoppelde entiteit bestaat niet meer. Een beheerder met een eigen RTG-account kan de werkruimte losmaken.';
  }

  /* Welke werkruimtes er aan deze entiteit hangen: alleen hun code en naam. */
  const entiteitRuimtes = (id) => Object.values(werkruimtesKijk() || {})
    .filter((w) => w && id && w.entiteitId === id)
    .map((w) => ({ code: w.code, naam: w.naam || null }))
    .sort((a, b) => (String(a.code) < String(b.code) ? -1 : 1));

  /* Los door de eigenaar zelf, zonder de deur van de werkruimte: daar komt hij niet
     meer door. Dus haalt deze weg zelf de verse stand op. De aanroeper heeft al
     bewezen dat de entiteit van de vrager is. */
  async function entiteitLosVanBuiten(e, code) {
    if (typeof db.verversVerzoekCollectie === 'function') await db.verversVerzoekCollectie('werkruimtes');
    const w = eigenVeld(werkruimtesKijk() || {}, String(code || '').trim().toUpperCase());
    if (!w || w.entiteitId !== e.id) return { status: 404, error: 'Deze werkruimte hangt niet aan uw entiteit.' };
    const lid = Object.values(w.leden || {}).find((l) => l && l.rtgKey === e.eigenaar);
    entiteitLos(w);
    log(w, lid || { id: null, naam: 'eigenaar van de entiteit' }, 'entiteit-los-van-buiten', e.id);
    save();
    return { ok: true, werkruimte: w.code, naam: w.naam || null,
      let: 'Losgemaakt. Deze werkruimte betaalt niet meer van de rekening van uw entiteit, uw tekenwijze geldt er niet meer en uw zaak leest er niet meer mee. In haar journaal staat dat u dit deed.' };
  }

  return { entiteitWeg, entiteitKeuzeNee, betaalwijzeZet, entiteitLos, wieMaaktLos, entiteitRuimtes, entiteitLosVanBuiten };
};
