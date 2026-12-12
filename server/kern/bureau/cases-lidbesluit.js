/* Het lid geeft of weigert akkoord op een kantoorcase en kan intrekken.
   Deze toegang kan een opdracht nooit als geregeld bevestigen. */
'use strict';
module.exports = ({ lees, nu, stap, save, EINDSTATUS }) => {
  /* Het lid beslist. Dit is de enige plek waar een case van "wacht op uw
     akkoord" af komt, en het lid is de enige die hem mag aanroepen. */
  function caseBeslis(key, id, akkoord) {
    const c = lees(key).find(x => x.id === id);
    if (!c) return { status: 404, error: 'Deze zaak vinden wij niet terug.' };
    if (!c.beslissing.nodig || c.beslissing.gegeven) return { status: 400, error: 'Hier ligt geen besluit voor u klaar.' };
    c.beslissing.gegeven = akkoord ? 'akkoord' : 'afgewezen';
    c.beslissing.op = nu();
    c.beslissing.nodig = false;
    if (akkoord) stap(c, 'in uitvoering', 'U gaf akkoord. Wij pakken het op.', 'lid');
    else stap(c, 'ingetrokken', 'U besloot hiervan af te zien.', 'lid');
    save();
    return { status: 200, ok: true, zaak: c };
  }

  function caseIntrek(key, id) {
    const c = lees(key).find(x => x.id === id);
    if (!c) return { status: 404, error: 'Deze zaak vinden wij niet terug.' };
    if (EINDSTATUS.has(c.status)) return { status: 400, error: 'Deze zaak is al afgerond.' };
    c.beslissing.nodig = false;
    stap(c, 'ingetrokken', 'Op uw verzoek ingetrokken.', 'lid');
    save();
    return { status: 200, ok: true };
  }

  return { caseBeslis, caseIntrek };
};
