/* De werkbalk, deel "uitvoering": wat een BEVESTIGD voornemen werkelijk doet.
   Naast ./handeling-lijst.js, dat zegt WELKE handelingen er zijn en welk recht
   ze vragen; dit zegt wat er dan gebeurt. Afgesplitst uit ./handeling.js, dat
   de deur bewaakt (plan, bevestigingscode, het recht opnieuw, de actiebon).
   Elke handeling schrijft in de bak waar dat soort al woonde -- geen tweede
   opslag naast de modules. */
'use strict';
const { HANDELINGEN } = require('./handeling-lijst');

module.exports = ({ rid, nu, zetWie, regelUitvoeren }) => {
  /* De uitvoering per handeling, in de bak waar dat soort al woonde. Een tabel;
     een onbekende handeling wordt ERBOVEN geweigerd (scripts/laatspoor.js). */
  const UITVOERINGEN = {
    'regel.zet': (g, plan) => regelUitvoeren(g, plan),
    'taak.maak': (g, plan) => {
      const T = (g.w.taken = g.w.taken || {});
      const t = { id: rid(5), titel: plan.velden.titel, projectId: null, ouderId: null,
        omschrijving: null, deadline: null, prioriteit: 'normaal', kolom: 'te doen',
        wachtOp: [], uren: 0, sprint: null, at: nu(), door: plan.door };
      zetWie(g.w, t, 'wie', plan.door);
      T[t.id] = t;
      return { ok: true, resultaat: t, verwijzing: { soort: 'taak', id: t.id, titel: t.titel } };
    },
    'ticket.maak': (g, plan) => {
      const S = (g.w.tickets = g.w.tickets || {});
      /* `onderwerp` is het veld dat ./service.js en elk scherm lezen; `titel` is
         het woord van de werkbalk en blijft voor de bon. Tot 22 december 2026
         stond alleen `titel` erop, en was zo'n ticket overal een ticket zonder
         onderwerp. */
      const t = { id: rid(5), onderwerp: plan.velden.titel, titel: plan.velden.titel, tekst: null,
        klantId: null, melder: null, wie: null, prioriteit: 'normaal', status: 'open', storingId: null,
        reacties: [], eersteReactieAt: null, at: nu(), door: plan.door };
      S[t.id] = t;
      return { ok: true, resultaat: t, verwijzing: { soort: 'ticket', id: t.id, titel: t.titel } };
    }
  };
  // Deze adapter is geen autorisatiepoort: de aanroeper haalt g vers op en
  // bewaakt bevestiging, commit en bon. Toch mag direct hergebruik geen ruwe
  // mutatiefunctie opleveren die elk object of een prototype-eigenschap uitvoert.
  const weiger = (status, reden) => ({ ok: false, status, reden, verwijzing: null });
  return (g, plan) => {
    if (!plan || typeof plan.handeling !== 'string' ||
        !Object.hasOwn(UITVOERINGEN, plan.handeling) || !Object.hasOwn(HANDELINGEN, plan.handeling))
      return weiger(409, 'Deze handeling heeft geen uitvoering.');
    if (!g || !g.w || !g.l || !Array.isArray(g.rechten) ||
        plan.lidId !== g.l.id || (!g.directie && !g.l.id))
      return weiger(403, 'Het voornemen hoort niet bij deze actuele werkcontext.');
    if (!g.w.code || plan.werkruimte !== g.w.code)
      return weiger(409, 'Het voornemen mist de juiste werkruimtebinding. Maak en beoordeel een nieuw plan.');
    if (g.alleenLezen || (!g.directie && !g.rechten.includes(HANDELINGEN[plan.handeling].recht)))
      return weiger(403, 'Deze werkcontext mag de handeling niet uitvoeren.');
    if (!plan.velden || typeof plan.velden !== 'object' || Array.isArray(plan.velden))
      return weiger(400, 'De handeling heeft geen geldige invoer.');
    if (plan.handeling !== 'regel.zet') {
      const titel = plan.velden.titel;
      if (typeof titel !== 'string' || !titel.trim() || titel.length > 120 ||
          /[\u0000-\u001f\u007f]/.test(titel) || Object.keys(plan.velden).some(k => k !== 'titel'))
        return weiger(400, 'Deze handeling vereist uitsluitend een geldige titel.');
    }
    return UITVOERINGEN[plan.handeling](g, plan);
  };
};
