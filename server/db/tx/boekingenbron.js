'use strict';
/* Beoordeel de volledige native boekingenbron; herstel niets. De fysieke
   eigenaar houdt beide bestaande SQLite-sloten vast tijdens iedere lezing.
   Dit verklaart uitsluitend de nu aanwezige ledgerrefs tegenover KV/RAM,
   geen verdwenen historie, latere externe write of PostgreSQL-bron. */
const { isDeepStrictEqual: gelijk } = require('node:util');
const kluis = require('../../kluis');
const { sleutelVan } = require('./collecties');
const fout = tekst => Object.assign(new Error('Boekingenbron vereist herstel: ' + tekst),
  { code: 'TX_BOEKINGEN_BRON_ONZEKER' });

function refVan(t) {
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw fout('ongeldige boekinginhoud');
  const ref = sleutelVan('boekingen', t);
  if (typeof ref !== 'string' || !ref.trim()) throw fout('ongeldige boekingref');
  return ref;
}
function leesKv(rij) {
  if (rij === null) return { aanwezig: false, inhoud: undefined, refs: new Set() };
  if (!Number.isSafeInteger(rij.ver) || rij.ver < 0 || ![0, 1].includes(rij.deleted))
    throw fout('ongeldige fysieke versie of grafsteen');
  if (rij.deleted) {
    if (rij.val !== null) throw fout('grafsteen bevat nog inhoud');
    return { aanwezig: false, inhoud: undefined, refs: new Set() };
  }
  const inhoud = JSON.parse(rij.val);
  if (!Array.isArray(inhoud)) throw fout('fysieke boekingen zijn geen lijst');
  const refs = new Set();
  for (const t of inhoud) {
    const ref = refVan(t);
    if (refs.has(ref)) throw fout('dubbele fysieke boekingref');
    refs.add(ref);
  }
  return { aanwezig: true, inhoud, refs };
}

module.exports = ({ db, achter, controleer }) => {
  const wortel = db.data;
  if (!wortel || typeof wortel !== 'object' || Array.isArray(wortel)) throw fout('werkkopie ontbreekt');
  let basis;
  function bewaak() {
    controleer();
    if (db.data !== wortel) throw fout('werkwortel is vervangen');
    if (basis && (Object.hasOwn(wortel, 'boekingen') !== basis.aanwezig ||
        !gelijk(wortel.boekingen, basis.inhoud))) throw fout('geladen boekingeninhoud is gewijzigd');
  }
  function lees() {
    bewaak();
    if (typeof achter.beoordeelBoekingenBron !== 'function') throw fout('fysieke bronbeoordeling ontbreekt');
    try {
      return achter.beoordeelBoekingenBron((rij, rijen) => {
        bewaak();
        const kv = leesKv(rij), gezien = new Set();
        if (Object.hasOwn(wortel, 'boekingen') !== kv.aanwezig || !gelijk(wortel.boekingen, kv.inhoud))
          throw fout('werkkopie vertegenwoordigt niet de huidige fysieke KV-basis');
        for (const r of rijen) {
          const t = JSON.parse(kluis.ontsleutel(r.data)), ref = refVan(t);
          if (r.ref !== ref || gezien.has(ref)) throw fout('ledgerref dubbel of ongelijk aan zijn payload');
          gezien.add(ref);
          // Een oudere ledgerstatus vervangt nooit huidige KV. Alleen een
          // canonieke collectiegrafsteen verklaart het ontbreken van alle refs.
          if (!rij?.deleted && !kv.refs.has(ref)) throw fout('ledgerref ontbreekt onverklaard in KV');
        }
        bewaak();
        if (Object.hasOwn(wortel, 'boekingen') !== kv.aanwezig || !gelijk(wortel.boekingen, kv.inhoud))
          throw fout('werkkopie wijzigde tijdens de fysieke beoordeling');
        return { rij, aanwezig: kv.aanwezig, inhoud: kv.inhoud };
      });
    } catch (e) {
      if (e.code === 'TX_BOEKINGEN_BRON_ONZEKER' || e.code === 'TX_START_ACHTERHAALD') throw e;
      throw Object.assign(fout('fysieke beoordeling mislukt: ' + e.message), { cause: e });
    }
  }
  basis = lees();
  return { controleer: bewaak, bevestig() {
    const nu = lees();
    if (!gelijk(nu.rij, basis.rij)) throw fout('fysieke KV-basis is gewijzigd');
    bewaak();
  } };
};
