/* ============================================================================
   DE STAD EN HET HUIS VOOR DE HERSTELPROEF (./herstelwereld.js).

   Een paar families hangen aan iets wat een verse database niet heeft: een stadsafdeling
   (de beschermzaak, de maandgift), een klas (het oefenbedrijf) of een
   huis op Thuis. Elk daarvan ontstaat hier zoals bij een mens: langs de gewone routes,
   met hun eigen poort, en alleen als er een paar in de ronde zit dat erom vraagt. Het
   is dezelfde ingreep als de klas voor de lesmodule. Lukt een stap niet, dan ontbreekt
   de sleutel en heet het paar eerlijk `nietBeproefd`.

   De landelijke afdeling is een kantoorsessie OP NAAM (de eigenaar van de demostand,
   zelfde weg als `boardroom` in ./proefsleutels.js): een gedeelde kantoorcode opent
   geen stad, en dat hoort zo.
   ========================================================================== */
'use strict';
const { EIGENAAR_LOGIN, DEMO_PASS } = require('./proefsleutels');
const vers = () => Math.random().toString(36).slice(2, 10);
const dagNa = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

async function zetStad({ roep, tokens, aanmeld, tweede, vraagt }) {
  const sleutels = {}, gedaan = [];
  const data = async (...a) => { const r = await roep(...a); return (r && r.data) || {}; };
  if (vraagt('/api/thuis/') && tweede) {
    const h = await data('/api/thuis/huis', tweede.token, { huis: { titel: 'Proefhuis', plaats: 'Haarlem', type: 'appartement', prijs: 90, maxGasten: 2, instant: true } });
    if (h.huis) { sleutels.proefHuis = h.huis.id; gedaan.push('een huis van het tweede lid'); }
  }
  if (!vraagt('/api/rtfos/')) return { sleutels, gedaan };

  const eigenaar = await aanmeld('/api/auth/login', { login: EIGENAAR_LOGIN, password: DEMO_PASS });
  const land = eigenaar.token && (await data('/api/account/start', eigenaar.token, { rol: 'kantoor' })).token;
  if (!land) return { sleutels, gedaan };
  const stad = ((await data('/api/rtfos/stad/maak', land, { naam: 'RTF Herstelstad', land: 'Nederland' })).stad || {}).id;
  if (!stad) return { sleutels, gedaan };
  await roep('/api/rtfos/stad/status', land, { id: stad, status: 'actief' });
  for (const vlag of ['individual_cases', 'youth_programs'])
    await roep('/api/rtfos/stad/module', land, { id: stad, vlag, aan: true });
  Object.assign(sleutels, { proefStad: stad }); gedaan.push('een stadsafdeling');

  /* De giftstand staat in een verse database dicht. De eigenaar zet hem open met de
     naam van wie ontvangt, zonder ANBI-nummer: dat zou een verzonnen bewijs zijn. */
  if (vraagt('/api/rtfos/gift/maand/')) {
    await roep('/api/rtfos/gift/stand/zet', land, { ontvanger: { soort: 'wallet', code: 'RTF-WALLET' }, vormen: ['eenmalig'] });
    const g = await roep('/api/rtfos/gift/stand/zet', land, { stand: 'open' });
    if (g && g.status === 200) gedaan.push('giften open');
  }
  return { sleutels, gedaan, kantoor: land };
}

let dagTeller = 0;
const geenNaam = { naam: undefined, email: undefined };
const LIJVEN = {
  '/api/foundation/school/oefenbedrijf/maak': (k) => ({ klasCode: k.proefKlas, personeelToken: k.proefLeraar, titel: 'Proefbedrijf ' + vers(), soort: 'lunchroom', weken: 4 }),
  '/api/foundation/school/oefenbedrijf/weg': (k) => ({ klasCode: k.proefKlas, personeelToken: k.proefLeraar, oefeningId: k.id }),
  '/api/rtfos/gift/maand/zet': (k) => ({ stad: k.proefStad, euro: 10, houder: 'P. Lid', iban: 'NL91ABNA0417164300', max: 20, idem: 'herstelproef-' + vers() }),
  '/api/rtfos/gift/maand/stop': () => ({ idem: 'herstelproef-' + vers() }),
  /* De beschermzaak kent geen naam (kern/beschermzaak/klasse.js WEIGERT die velden). */
  '/api/rtfos/bescherming/open': (k) => ({ ...geenNaam, stad: k.proefStad, aanleiding: 'anders', wat: 'Proefzaak: een korte feitelijke omschrijving zonder namen.' }),
  '/api/rtfos/bescherming/sluit': (k) => ({ ...geenNaam, id: k.id, uitkomst: 'Proefzaak afgerond.', bewaarDagen: 30, bewaarWaarom: 'Proeftermijn van de herstelproef.' }),
  /* Elke poging eigen dagen: een geboekt huis is bezet. */
  '/api/thuis/boek': (k) => { dagTeller += 3; return { id: k.proefHuis, van: dagNa(30 + dagTeller), tot: dagNa(32 + dagTeller), gasten: 1, idem: 'herstelproef-' + vers() }; },
  '/api/thuis/annuleer': () => ({ id: undefined })
};
/* Wat een eigen account vraagt en geen demopas: scripts/herstelproef.js wisselt daar
   de sessie om. */
const EIGEN_ACCOUNT = /^\/api\/(member\/democratie|rtfos|thuis)\//;

module.exports = { zetStad, LIJVEN, EIGEN_ACCOUNT };
