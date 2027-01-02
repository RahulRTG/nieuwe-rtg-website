/* WAAR DE BALIE STAAT: in de opslag, of even in een eigen handeling die meteen vaststaat
   (../eigenslot.js).

   WAAROM DIE HANDELING. Het eigen taalmodel denkt seconden na over elk voorstel
   (./proza.js). Met PostgreSQL hield het verzoek al die tijd zijn werk vast: keurde iemand
   intussen iets anders goed, dan botste het journaal en was al het geschrevene weg. En twee
   servers konden dezelfde gast allebei een voorstel geven. In een handeling staat het werk
   van de afdeling meteen vast, op de stand van dat moment.

   `inSlot(werk)` laat de balie en haar journaal, zolang het synchrone `werk` loopt, naar de
   werkkopie van die handeling wijzen (zoals `onder` in kern/concern/opslag.js). Een andere
   bak LEZEN kan dan ook; er een aanmaken niet, want die zou met de werkkopie verdwijnen.
   Zonder slot (een kerntoets in het geheugen) loopt `werk` gewoon. */
'use strict';

/* `marketinggewist` hoort erbij: wie zich intussen op een andere server liet vergeten, mag in
   deze handeling niet nog eens op de balie komen (./balie-vergeten.js `isGewist`). */
// Bronrevisie en afleiding worden onder hetzelfde slot beoordeeld.
const BAKKEN = Object.freeze({ marketingbalie: 'kaart', marketingjournaal: 'kaart', marketinggewist: 'kaart', merkdossiers: 'kaart' });

module.exports = ({ db, save, slot }) => {
  let nu = null;

  const zicht = (bakken) => new Proxy(bakken, {
    get: (t, k) => (Object.hasOwn(t, k) ? t[k] : db.data[k]),
    getOwnPropertyDescriptor: (t, k) => Reflect.getOwnPropertyDescriptor(t, k) ||
      (Object.hasOwn(db.data, k) ? { value: db.data[k], writable: true, enumerable: true, configurable: true } : undefined),
    set: (t, k, waarde) => {
      if (!Object.hasOwn(BAKKEN, k)) throw new Error('kern/marketing: "' + String(k) + '" hoort niet bij een handeling op de balie.');
      t[k] = waarde;
      return true;
    }
  });

  async function inSlot(werk) {
    if (typeof slot !== 'function') return werk();
    return slot((bakken) => {
      const vorig = nu;
      nu = zicht(bakken);
      try { return werk(); } finally { nu = vorig; }
    });
  }

  return {
    db: { get data() { return nu || db.data; } },
    /* Binnen een handeling legt de handeling zelf vast. */
    save: () => { if (!nu) save(); },
    inSlot
  };
};
module.exports.BAKKEN = BAKKEN;
