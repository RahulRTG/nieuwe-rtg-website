/* RTG iD, deel "vergeten": WAT ER GEBEURT MET EEN LID DAT ZIJN GEGEVENS LAAT VERWIJDEREN (AVG
   art. 17), gevraagd door ./vergeten/eigenladen.js.

   ZIJN LOG GAAT WEG, met de diensten waar hij inlogde: niemand anders kon het lezen. EEN
   MACHTIGING GAAT WEG AAN BEIDE KANTEN. Zij bleef tot negentig dagen geldig, en al die tijd kon
   de ander nog inloggen namens iemand die er niet meer is. Wat er op zo'n machtiging openstaat
   gaat dicht.

   HET LOG VAN EEN ANDER IS VAN DIE ANDER. Daar blijft staan dat een gemachtigde voor hem
   inlogde, zonder diens naam. */
'use strict';
const doorgang = require('./vergeten/doorgang');
const heelnaam = require('../lib/heelnaam');
const { WEG } = heelnaam;

const rijen = (x) => (x && typeof x === 'object' ? Object.values(x) : []).filter((r) => r && typeof r === 'object');

module.exports = ({ db }) => function rtgidVergeet(key, codenaam) {
  const tak = doorgang(db);
  const s = tak('rtgid'), naam = heelnaam(codenaam);
  if (!s) return;
  const eruit = (lijst, vanHem) => { for (let i = lijst.length - 1; i >= 0; i--) if (lijst[i] && vanHem(lijst[i])) lijst.splice(i, 1); };

  if (s.logs) delete s.logs[key];
  const samen = new Set(rijen(s.machtigingen).filter((m) => m.vanKey === key || m.naarKey === key).map((m) => m.id));
  if (Array.isArray(s.machtigingen)) eruit(s.machtigingen, (m) => samen.has(m.id));
  if (Array.isArray(s.sessies)) eruit(s.sessies, (x) => x.memberKey === key || samen.has(x.machtigingId));
  for (const log of rijen(s.logs)) for (const r of rijen(log)) if (naam.noemt(r.soort)) r.soort = naam.zonder(r.soort, WEG);
};
