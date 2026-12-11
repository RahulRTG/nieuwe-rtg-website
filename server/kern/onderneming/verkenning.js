/* Samenhangende ondernemingsverkenning: kans, simulatie, stress en plan.
   Ontbrekende uitkomsten blijven zichtbaar; de route hoeft de keten niet te bouwen. */
'use strict';
module.exports = ({ kans, sim, stress, plan, ondernemingBeeld }) => {
  /* ---- de verkenning in één keer ----
     De vier stappen leunen op elkaar (de stress test kan niets zonder de
     simulatie, het plan niets zonder allebei), en dat is precies waarom ze hier
     samen staan en niet los in de route. Een scherm dat ze zelf in de goede
     volgorde moet aanroepen, roept ze vroeg of laat in de verkeerde aan.

     Elke stap mag mislukken zonder de rest mee te nemen: een simulatie die niet
     kan rekenen levert een plan met een gat op die plek, en niet een leeg plan
     of een verzonnen getal. */
  function ondernemingVerkenning(o, over) {
    const i = o.intake || { persoon: {}, idee: {} };
    const branche = i.idee && i.idee.branche;
    const k = branche ? kans.kansVerkenning(branche, i.idee.plaats) : null;
    const s = sim.simuleer(o, over);
    const st = stress.stresstest(o, s, k && k.ok ? k : null);
    const p = plan.planBouw(o, k && k.ok ? k : null, s, st && st.ok ? st : null);
    return {
      ok: true,
      kans: k, simulatie: s, stress: st, plan: p,
      onderneming: ondernemingBeeld(o)
    };
  }

  return { ondernemingVerkenning };
};
