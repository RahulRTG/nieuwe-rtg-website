/* Twee servers die tegelijk een rechtstreekse betaling vastleggen (kern/directpay).

   directBetalingen: elke betaling heeft een eigen `ref`; twee nieuwe betalingen
   raken elkaar niet. directOntvangsten: per zaak een teller die alleen oploopt,
   dus twee ontvangsten tellen allebei. Bij een gelijk bedrag kwamen beide servers
   op dezelfde eindstand uit en telde er maar een.

   Streng blijft: dezelfde betaling aan twee kanten anders, een teller die daalt,
   en `uitbetaald` -- twee uitbetalingen tegelijk rekenen allebei met hetzelfde
   saldo, dus die moeten opnieuw lezen. */
'use strict';
const { voegVeilig, conflict } = require('./verzoekmerge');

const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TELT = new Set(['som', 'aantal']);

function betalingen(basis, ons, hun) {
  const kaart = lijst => {
    const m = new Map();
    for (const rij of lijst) {
      if (!rij || typeof rij.ref !== 'string' || !rij.ref || m.has(rij.ref)) return null;
      m.set(rij.ref, rij);
    }
    return m;
  };
  if (![basis || [], ons, hun].every(Array.isArray)) return null;
  const b = kaart(basis || []), o = kaart(ons), h = kaart(hun);
  if (!b || !o || !h) return null; // zonder eigen nummer geldt de gewone, strenge regel
  const uit = [];
  // nieuwste eerst, zoals de betaallaag zelf bijschrijft
  for (const ref of new Set([...[...o.keys()].filter(r => !b.has(r)), ...h.keys(), ...o.keys()])) {
    const rij = voegVeilig(b.get(ref), o.get(ref), h.get(ref), 'directBetalingen[' + ref + ']');
    if (rij !== undefined) uit.push(rij);
  }
  return uit;
}

function ontvangsten(basis, ons, hun) {
  const b = basis || {}, uit = {};
  for (const zaak of new Set([...Object.keys(b), ...Object.keys(hun), ...Object.keys(ons)])) {
    const pad = 'directOntvangsten.' + zaak, bz = b[zaak], oz = ons[zaak], hz = hun[zaak];
    if (!oz || !hz || gelijk(oz, bz) || gelijk(hz, bz)) {
      const rij = voegVeilig(bz, oz, hz, pad);
      if (rij !== undefined) uit[zaak] = rij;
      continue;
    }
    const rij = uit[zaak] = {};
    for (const veld of new Set([...Object.keys(hz), ...Object.keys(oz)])) {
      const van = bz?.[veld] ?? 0;
      if (!TELT.has(veld)) { rij[veld] = voegVeilig(bz ? bz[veld] : 0, oz[veld], hz[veld], pad + '.' + veld); continue; }
      if (![van, oz[veld], hz[veld]].every(Number.isSafeInteger) || oz[veld] < van || hz[veld] < van) conflict(pad + '.' + veld);
      rij[veld] = oz[veld] + hz[veld] - van;
    }
  }
  return uit;
}

module.exports = { betalingen, ontvangsten };
