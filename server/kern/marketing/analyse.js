/* ============================================================================
   DE ANALYTICS LOOP -- wat een goedgekeurd voorstel opleverde (MARKETING.md
   par. 0.7, de Post Analyst).

   Per voorstel dat de balie naar buiten bracht: wat er sindsdien mee gebeurde,
   in aantallen. Een Salon-post: likes en reacties. Een draaiboekmail: aan
   hoeveel aangemelde leden hij werd bezorgd. De rest zegt eerlijk wat er niet
   te volgen valt: een concept in RTMAIL of op de site is aan de manager, en wat
   daarna gebeurt ziet de balie niet.

   WAT ER NIET IS, met opzet:
   - geen wie: wie er liket, reageert of een mail opent, staat nergens;
   - geen kliks in mails. Besluit 3.3 staat kliks per mail toe, maar RTMAIL
     toont nog geen links, dus er valt niets te tellen. Dat staat in
     `nietGemeten`, niet als nul.

   Deze module bezit niets en schrijft niets. De Salon-cijfers worden
   aangereikt (`salon`, uit de smalle ingang opzet/kanalentoegang.js). */
'use strict';

const MAX = 50;

const NIET_GEMETEN = Object.freeze([
  'wie er reageerde of likete',
  'kliks in mails: RTMAIL toont nog geen links, dus er is niets te tellen',
  'wat er gebeurde met een concept in RTMAIL of op de site nadat u het daar verder bracht'
]);

module.exports = ({ balie, salon }) => {
  function lees(code) {
    const uit = (balie.lijst(code).voorstellen || [])
      .filter((v) => v.status === 'goedgekeurd' && v.uitgevoerd).slice(0, MAX);
    const ids = uit.filter((v) => v.verwijzing && v.verwijzing.soort === 'salon').map((v) => v.verwijzing.id);
    const sc = ids.length && salon ? (salon(code, ids) || {}) : {};
    const resultaten = uit.map((v) => {
      const w = v.verwijzing || {};
      const basis = { id: v.id, uitgang: v.uitgang, soort: v.soort, agent: (v.bron && v.bron.agent) || null, op: (v.besluit && v.besluit.op) || v.op };
      if (w.soort === 'salon') {
        const c = sc[w.id];
        return c ? { ...basis, graad: 'gemeten', likes: c.likes, reacties: c.reacties,
          tekst: c.likes + (c.likes === 1 ? ' like' : ' likes') + ', ' + c.reacties + (c.reacties === 1 ? ' reactie' : ' reacties') + ' op De Salon.' }
          : { ...basis, graad: 'onbekend', tekst: 'De post staat niet meer op De Salon.' };
      }
      if (w.soort === 'zaakpost') {
        return { ...basis, graad: 'gemeten', bezorgd: w.bezorgd,
          tekst: 'Bezorgd aan ' + w.bezorgd + (w.bezorgd === 1 ? ' aangemelde klant.' : ' aangemelde klanten.') };
      }
      return { ...basis, graad: 'onbekend', tekst: v.uitkomst ? v.uitkomst.charAt(0).toUpperCase() + v.uitkomst.slice(1) + '; wat er daarna gebeurde, ziet de balie niet.' : 'Wat er daarna gebeurde, ziet de balie niet.' };
    });
    return { ok: true, resultaten, nietGemeten: NIET_GEMETEN };
  }
  return { lees, NIET_GEMETEN };
};
