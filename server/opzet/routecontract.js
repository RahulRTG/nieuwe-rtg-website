/* Expliciete handelingen voor bestaande routers. De domeindoorkijk blijft de
   buitenste grens; deze projectie geeft geen algemene interface of bronobject
   door. Elke aanroep leest de actuele functie, zodat late binding blijft.
   Dit begrenst bedrading, niet onbetrouwbare JavaScript: autorisatie, inhoud
   en transacties blijven bij de bestaande handelingen en domeineigenaren. */
'use strict';

/* Alleen gewone gegevens verlaten een capability. Geen getters, services,
   gedeelde buffers of classinstanties; die vereisen een afzonderlijk contract.
   Kopieer vóór JSON-serialisatie zodat de router nooit opslagreferenties krijgt. */
function gegevens(waarde, ouders = new Set()) {
  if (waarde === null || ['undefined', 'string', 'boolean', 'number'].includes(typeof waarde)) return waarde;
  if (typeof waarde !== 'object' || ouders.has(waarde) ||
      (!Array.isArray(waarde) && ![Object.prototype, null].includes(Object.getPrototypeOf(waarde))))
    throw new TypeError('routecontract: resultaat is geen gewone gegevensstructuur');
  ouders.add(waarde);
  const kopie = Array.isArray(waarde) ? [] : {};
  for (const naam of Reflect.ownKeys(waarde)) {
    if (Array.isArray(waarde) && naam === 'length') continue;
    const veld = Object.getOwnPropertyDescriptor(waarde, naam);
    if (typeof naam !== 'string' || !Object.hasOwn(veld, 'value'))
      throw new TypeError('routecontract: resultaat bevat een verborgen handeling');
    const inhoud = gegevens(veld.value, ouders);
    if (veld.enumerable && naam !== '__proto__') kopie[naam] = inhoud;
    else Object.defineProperty(kopie, naam, { value: inhoud,
      enumerable: veld.enumerable, writable: true, configurable: true });
  }
  if (Array.isArray(waarde)) kopie.length = waarde.length;
  ouders.delete(waarde);
  return kopie;
}

module.exports = function routecontract(bron, domein, paden, zonderResultaat = []) {
  const verboden = new Set(['__proto__', 'prototype', 'constructor']);
  if (!bron || typeof bron !== 'object' || typeof domein !== 'string' || !domein.trim() ||
      !Array.isArray(paden) || !paden.length || new Set(paden).size !== paden.length)
    throw new TypeError('routecontract: bron, domein en unieke handelingen zijn verplicht');
  if (!Array.isArray(zonderResultaat) || zonderResultaat.some(p => !paden.includes(p)))
    throw new TypeError('routecontract: resultaatloze handeling ontbreekt in contract');
  const uit = Object.create(null);
  for (const pad of paden) {
    if (typeof pad !== 'string' || !pad.split('.').every(n => /^[A-Za-z_$][\w$]*$/.test(n) && !verboden.has(n)))
      throw new TypeError('routecontract: ongeldige handeling');
    const delen = pad.split('.');
    let doel = uit;
    for (const naam of delen.slice(0, -1)) {
      if (typeof doel[naam] === 'function') throw new TypeError('routecontract: overlappende handelingen');
      doel = doel[naam] || (doel[naam] = Object.create(null));
    }
    const naam = delen[delen.length - 1];
    if (Object.hasOwn(doel, naam)) throw new TypeError('routecontract: overlappende handelingen');
    function leesFunctie() {
      let eigenaar = bron;
      for (const deel of delen.slice(0, -1)) {
        if (!eigenaar || !Object.hasOwn(eigenaar, deel)) eigenaar = null;
        else eigenaar = eigenaar[deel];
      }
      const fn = eigenaar && Object.hasOwn(eigenaar, naam) ? eigenaar[naam] : null;
      if (typeof fn !== 'function') {
        const fout = new Error('routecontract: ' + domein + '.' + pad + ' is niet beschikbaar');
        fout.code = 'ROUTE_CONTRACT_ONBESCHIKBAAR';
        throw fout;
      }
      return { fn, eigenaar };
    }
    const handeling = function (...args) {
      const { fn, eigenaar } = leesFunctie();
      const resultaat = Reflect.apply(fn, eigenaar, args);
      const begrens = zonderResultaat.includes(pad) ? () => undefined : gegevens;
      return resultaat instanceof Promise ? resultaat.then(begrens) : begrens(resultaat);
    };
    /* Routermetingen gebruiken de echte bewakernaam; dispatch onderscheidt
       normale en foutmiddleware via arity. Geen verzonnen naam uit het pad. */
    Object.defineProperties(handeling, {
      name: { get: () => leesFunctie().fn.name },
      length: { get: () => leesFunctie().fn.length }
    });
    doel[naam] = Object.freeze(handeling);
  }
  function sluit(object) {
    for (const waarde of Object.values(object)) if (typeof waarde === 'object') sluit(waarde);
    return Object.freeze(object);
  }
  return sluit(uit);
};
