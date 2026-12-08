'use strict';

// Alleen lopende uitvoeringen in deze brokerinstantie. Na vrijgave wordt de
// duurzame idempotentieregistratie herlezen; dit is geen tweede resultaatcache
// en geen database- of clustergrendel.
module.exports = ({ actor }) => {
  const actief = new Map();
  return async (key, invoer, uitvoeren) => {
    const b = invoer || {}, wie = actor(key);
    const idem = JSON.stringify([wie, 'idem', String(b.idempotencyKey || '')]);
    const preview = JSON.stringify([wie, 'preview', String(b.previewId || '')]);
    for (;;) {
      const bestaand = actief.get(preview) || actief.get(idem);
      if (!bestaand) break;
      if (bestaand.idem !== idem) return { status: 409, code: 'ACTION_IN_PROGRESS',
        error: 'Deze preview wordt nog verwerkt. Controleer later met de oorspronkelijke sleutel.' };
      // Dezelfde sleutel wacht op de commit; nooit voortijdig een succesreply.
      await bestaand.klaar;
    }
    let vrij;
    const bezig = { idem, klaar: new Promise(resolve => { vrij = resolve; }) };
    actief.set(preview, bezig); actief.set(idem, bezig);
    try { return await uitvoeren(); }
    finally { actief.delete(preview); actief.delete(idem); vrij(); }
  };
};
