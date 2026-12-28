/* School (deelmodule): waar de vragen van een toets vandaan komen. Hoort bij
   ./toets.js. Vers uit de motor, of geloot uit de vragenbank van de klas, of die van de school erbij;
   de regels van het loten staan in ./vraag-regels.js. */
'use strict';
const { DOELEN } = require('../kern/leerstof');
const { opgave } = require('../kern/leerstof-gen');
const { aantalVan } = require('../kern/toetsvoorwaarden');
const { voorraadVoor, loot } = require('./vraag-regels');
const maakBank = require('./vraag-bank');

const TE_WEINIG = 'Deze toets kan nu niet: van te veel vragen is het gebruiksrecht verlopen. De leraar kan een nieuwe toets klaarzetten.';

module.exports = (sctx) => {
  const { nu } = sctx, B = maakBank(sctx);
  const vandaag = () => nu().slice(0, 10);

  /* De vragen voor een leerling: vers uit de motor, of geloot uit de eigen
     vragenbank. Null als er te weinig eigen vragen gebruikt mogen worden. */
  const maakWerk = (k, t) => {
    const vragen = [];
    if (t.voorraad) for (const doel of t.doelen) {
      const rij = loot(t.voorraad, B.alles(k), doel, aantalVan(t, doel), vandaag());
      if (!rij) return null;
      vragen.push(...rij);
    } else for (const doel of t.doelen) for (let i = 0; i < aantalVan(t, doel); i++) {
      const o = opgave(DOELEN[doel].gen, i);
      vragen.push({ doel, v: o.v, a: o.a, opties: o.opties || null });
    }
    return { vragen, ix: 0, goed: 0, perDoel: {}, klaar: false, at: nu() };
  };

  /* Wat een toets uit de bank bij zich draagt: { voorraad }, { error }, of niets
     als de motor de opgaven maakt. */
  function voorraadUit(k, bron, t) {
    if (bron !== 'bank' && bron !== 'school') return {};
    const r = voorraadVoor(B.bankVoor(k, bron), t.doelen, d => aantalVan(t, d), vandaag());
    if (!r.tekort) return { voorraad: r.voorraad };
    return { error: 'Er zijn te weinig ' + (bron === 'school' ? '' : 'eigen ') + 'vragen: ' + r.tekort.map(x => DOELEN[x.doel].naam + ' (' + x.zijn + ' van ' + x.nodig + ')').join(', ') + '.' };
  }
  return { maakWerk, voorraadUit };
};
module.exports.TE_WEINIG = TE_WEINIG;
