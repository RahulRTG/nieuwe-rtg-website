/* Steun leest de bestaande gezinssessie, profielen en leeftijdsbron.
   Een toestemmingsbewijs blijft alleen geldig voor dezelfde actuele personen.
   Dit kent geen eigen accounts, rollenregister of verificatieceremonie. */
'use strict';
const { leeftijdVan, AVG_TOESTEMMING_LEEFTIJD } = require('../lib/leeftijd');
const { dag } = require('./welzijn-steun-opslag').contract;
const rollen = ['kind', 'gezinslid', 'ouder', 'beheerder'];
const tekst = v => typeof v === 'string' && v.length > 0;
const eigen = s => !!(tekst(s?.g?.id) && tekst(s.g.code) && tekst(s.p?.id) && tekst(s.p.at) &&
  !s.gast && rollen.includes(s.p.rol) && Object.hasOwn(s.g.profielen || {}, s.p.id) && s.g.profielen[s.p.id] === s.p);
// Alleen de bestaande serververifier levert authenticatie. Geen huidige
// tokenuitgever kan zelfstandig=true afgeven; privé-Steun blijft dan dicht.
const priveToegang = s => eigen(s) && s.authenticatie?.zelfstandig === true;
const leeftijd = p => { const n = dag(p.geboren) ? leeftijdVan(p.geboren) : null; return n !== null && n >= 0 && n <= 120 ? n : null; };
const zelf = s => eigen(s) && leeftijd(s.p) !== null && leeftijd(s.p) >= AVG_TOESTEMMING_LEEFTIJD;
const ouder = s => eigen(s) && ['ouder', 'beheerder'].includes(s.p.rol) && leeftijd(s.p) !== null && leeftijd(s.p) >= 18;
const binding = p => JSON.stringify([p.id, p.at, p.rol, p.geboren]);
function kindVan(s, pid) {
  if (!ouder(s) || typeof pid !== 'string' || !Object.hasOwn(s.g.profielen, pid)) return null;
  const t = { g:s.g, p:s.g.profielen[pid] };
  return eigen(t) && t.p.rol === 'kind' && leeftijd(t.p) !== null && leeftijd(t.p) < AVG_TOESTEMMING_LEEFTIJD ? t : null;
}
function geldig(s, c) {
  if (!eigen(s) || !c || c.profiel !== binding(s.p)) return false;
  if (zelf(s)) return c.soort === 'zelf' && c.door === s.p.id && c.gever === binding(s.p);
  if (leeftijd(s.p) === null || c.soort !== 'ouder') return false;
  const p = Object.hasOwn(s.g.profielen, c.door) ? s.g.profielen[c.door] : null;
  return ouder({ g:s.g, p }) && c.gever === binding(p);
}
module.exports = { eigen, priveToegang, leeftijd, zelf, ouder, kindVan, geldig, binding };
