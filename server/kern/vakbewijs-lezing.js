/* Vragen over ingediende, afgetekende en verlopen vakbewijzen.
   De bestaande bak-eigenaar verzorgt een eventuele historische migratie. */
'use strict';
module.exports = ({ geldigeSleutel, bak, toon, geldigOp, vandaag }) => {
  const vakbewijzenVan = (sleutel, d) => !geldigeSleutel(sleutel) ? []
    : bak().filter(v => v.sleutel === sleutel).map(v => toon(v, d));

  /* DE VRAAG WAAR ALLES OP UITKOMT: heeft deze mens dit stuk, nu, en telt het?
     `aftekening` zegt of een gezien stuk vereist is; dat besluit hoort bij de
     eis (kern/persoonseis.js) en niet hier, want het verschilt per genre.
     Antwoord altijd MET reden -- een poort die alleen "nee" zegt, leert mensen
     dingen stapelen tot het werkt. */
  function vakbewijsHeeft(sleutel, wat, opties) {
    const o = opties || {};
    const d = o.datum || vandaag();
    if (!geldigeSleutel(sleutel)) return { ok: false, reden: 'geen-persoon' };
    const treffers = bak().filter(v => v.sleutel === sleutel &&
      (v.wat === wat || (v.opent || []).includes(wat)));
    if (!treffers.length) return { ok: false, reden: 'ontbreekt' };
    const geldig = treffers.filter(v => geldigOp(v, d));
    if (!geldig.length) {
      const ingetrokken = treffers.some(v => v.ingetrokken);
      return { ok: false, reden: ingetrokken ? 'ingetrokken' : 'verlopen',
        tot: treffers.map(v => v.tot).filter(Boolean).sort().pop() || null };
    }
    if (o.aftekening !== false) {
      const gezien = geldig.filter(v => v.afgetekend);
      if (!gezien.length) return { ok: false, reden: 'niet-gezien' };
      return { ok: true, vakbewijs: toon(gezien[0], d) };
    }
    return { ok: true, vakbewijs: toon(geldig[0], d) };
  }

  /* Wat er binnen `dagen` verloopt. Zonder vooruitkijken merkt een zaak het pas
     op de ochtend dat er iemand niet meer naar binnen kan. */
  function vakbewijzenVerlopend(sleutels, dagen) {
    const grens = new Date(Date.now() + (Number(dagen) || 60) * 86400000).toISOString().slice(0, 10);
    const d = vandaag();
    const set = Array.isArray(sleutels) ? new Set(sleutels) : null;
    return bak().filter(v => !v.ingetrokken && v.tot && v.tot >= d && v.tot <= grens &&
      (!set || set.has(v.sleutel))).map(v => toon(v, d));
  }

  return { vakbewijzenVan, vakbewijsHeeft, vakbewijzenVerlopend };
};
