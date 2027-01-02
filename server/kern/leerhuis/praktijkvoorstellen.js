/* Praktijkvoorstellen in het Leerhuis: indiening, onafhankelijk besluit
   en pas uitgevoerd na een verwijzende actieve kennisversie. */
'use strict';
const { overgang } = require('./standen');
const { relatieActief, heeftBestuur } = require('./oordeel');
const { weiger, eisBestuur, eisNiet, eisOrg, eigenId } = require('./hulp');
const voorstelTekst = (x, n) => String(x == null ? '' : x).slice(0, n || 200);
/* Een les uit een gestopte poging als herkomst van een voorstel (VERDER.md par. 3).
   De tekst en de graad komen uit de bron en niet uit het verzoek. Het voorstel
   loopt daarna de gewone weg: een ander beslist, en pas een ACTIVE versie met
   een eigen bron maakt er kennis van. */
function lesVan(vraag, ctx) {
  const l = (ctx.lessen ? ctx.lessen() : []).find(x => x.soort === vraag.soort && x.id === vraag.id);
  if (!l) weiger('die les hoort niet bij dit leerhuis', 404);
  return { soort: l.soort, id: l.id, naam: voorstelTekst(l.naam, 120), reden: voorstelTekst(l.reden, 600),
    oorzaak: l.oorzaak ? voorstelTekst(l.oorzaak, 600) : null, graad: l.graad };
}
module.exports = {
  /* Praktijk mag officiele kennis ter discussie stellen (grondwet 11). Iedereen
     met een lopende relatie mag een voorstel doen; niemand hoeft daarvoor een
     rol te hebben. */
  voorstelIndienen(st, i, door, ctx) {
    eisOrg(st);
    if (!relatieActief(st, door)) weiger('alleen wie hier werkt of meedoet kan een voorstel indienen', 403);
    for (const veld of ['probleem', 'voorstel', 'reden']) if (!i[veld]) weiger('een voorstel noemt ' + veld, 400);
    if (i.kennis && !st.kennis[i.kennis]) weiger('kennisitem ' + i.kennis + ' bestaat niet', 404);
    if (i.verificationOf) {
      const ref=i.verificationOf;
      if (!ref || ref.domain!=='leerhuis' || ref.type!=='change-receipt' || ref.version!==1 ||
          !st.loopReceipts[ref.id]) weiger('het te verifiëren wijzigingsbewijs bestaat niet in dit leerhuis',404);
    }
    const les = i.les ? lesVan(i.les, ctx) : null;
    const kennisVersie=i.kennis && st.kennis[i.kennis] ? st.kennis[i.kennis].actief : null;
    return [{ soort: 'voorstel', data: { id: eigenId(st.voorstellen, i.id, ctx), kennis: i.kennis || null, kennisVersie,
      probleem: voorstelTekst(i.probleem, 800),
      huidigeRegel: voorstelTekst(i.huidigeRegel, 800), voorstel: voorstelTekst(i.voorstel, 1600), reden: voorstelTekst(i.reden, 800),
      bewijs: voorstelTekst(i.bewijs, 800), voorbeelden: voorstelTekst(i.voorbeelden, 800), risico: voorstelTekst(i.risico, 300),
      domein: voorstelTekst(i.domein, 60),verwachting:voorstelTekst(i.verwachting,1200),
      succescriteria:Array.isArray(i.succescriteria) ? i.succescriteria.slice(0,8).map(x=>voorstelTekst(x,300)) : [],
      purpose:voorstelTekst(i.purpose || 'academy-practice-improvement',120),verificationOf:i.verificationOf || null,les,
      assessment:i.assessment ? voorstelTekst(i.assessment,40) : null } }];
  },

  voorstelStand(st, i, door) {
    eisBestuur(st, door, ['KNOWLEDGE_OWNER', 'QUALITY_AUTHORITY'], 'een voorstel behandelen');
    const v = st.voorstellen[i.id]; if (!v) weiger('voorstel bestaat niet', 404);
    const o = overgang('voorstel', v.stand, i.naar); if (!o.ok) weiger(o.reden, 409);
    if (i.naar === 'APPROVED' || i.naar === 'REJECTED') {
      eisNiet(door, v.indiener, 'wie een voorstel indient, beslist er niet zelf over');
      if (!heeftBestuur(st, door, 'KNOWLEDGE_OWNER')) weiger('goedkeuren of afwijzen vraagt KNOWLEDGE_OWNER', 403);
    }
    let kennisVersie = null;
    if (i.naar === 'IMPLEMENTED') {
      const k = v.kennis && st.kennis[v.kennis];
      const actief = k && k.actief && k.versies[k.actief];
      if (!actief || actief.voorstel !== v.id)
        weiger('een voorstel is pas uitgevoerd als er een ACTIVE kennisversie naar verwijst', 409, 'schrijf de nieuwe versie met voorstel=' + v.id + ' en laat hem goedkeuren');
      kennisVersie = { id: k.id, versie: k.actief };
    }
    if (i.naar === 'MEASURED' && !i.meting) weiger('gemeten zonder meting bestaat niet', 400);
    return [{ soort: 'voorstelStand', data: { id: v.id, naar: i.naar, notitie: voorstelTekst(i.notitie, 600), kennisVersie, meting: i.meting ? voorstelTekst(i.meting, 800) : null } }];
  }
};
