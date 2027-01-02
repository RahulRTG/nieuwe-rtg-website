/* Het dagelijks werk van een stadsafdeling van de RTFoundation. De gedeelde
   kantoorcode heeft in een stad terecht geen bevoegdheid (kern/rtfos/basis.js), en
   dus mat de proef hier alleen die weigering. Wie aanklopt is het landelijk bestuur,
   met een eigen stad: die van ./wereld-rtfos.js en ./idemwereld-lus-rtf.js blijven
   van hun eigen proeven. */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');
const LAND = 'boardroom';
const { VLAGGEN } = require('../../server/kern/rtfos/basis');

const werkstad = (c) => eens(c.w, 'werkstad', async () => {
  const o = (pad, lijf) => c.doe(LAND, '/api/rtfos/' + pad, lijf);
  const d = await o('stad/maak', { naam: 'Werkstad', land: 'Nederland' });
  const id = moet(d.stad && d.stad.id, 'de stadsafdeling');
  await o('stad/status', { id, status: 'actief' });
  for (const vlag of VLAGGEN) await o('stad/module', { id, vlag, aan: true });
  return id;
});

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const stad = werkstad;
  const LEZEN = ['activiteiten', 'casussen', 'geld', 'gemeenten', 'meldcodes', 'ondernemers', 'partners', 'projecten', 'rapport',
    'subsidies', 'uitleen', 'voorraad', 'vrijwilligers'];
  const MAKEN = {
    'activiteit/maak': { naam: 'Sportdag', soort: 'sportdag', capaciteit: 12, wanneer: dag(14), locatie: 'gymzaal' },
    'bericht/maak': { doelgroep: 'vrijwilligers', kanaal: 'app', onderwerp: 'Zaterdag', tekst: 'We beginnen om negen uur bij de gymzaal.' },
    'bron/maak': { soort: 'donatie', gever: 'Buurtfonds Proef', bedrag: 250 },
    'casus/maak': { soort: 'voedsel', urgentie: 'middel', wijk: 'Noord', vraag: 'Zoekt een maaltijd voor het weekend.' },
    'gemeente/maak': { naam: 'Gemeente Werkstad' },
    'inkoop/maak': { wat: 'schoolspullenpakketten', eenheid: 'pakketten', indicatie: 12.5, leverancier: 'Groothandel Proef', sluitDatum: dag(30) },
    'meldcode/open': { aard: 'kindermishandeling', betreft: 'een verzonnen kind in de proefronde' },
    'ondernemer/maak': { naam: 'Restaurant Proef', branche: 'horeca' },
    'partner/maak': { naam: 'Stichting Proef', kvk: '87654321', rsin: '123456789', doel: 'jongeren in de buurt', werkgebied: 'Noord' },
    'risico/meld': { titel: 'Gladde vloer', categorie: 'financieel', kans: 2, impact: 2, omschrijving: 'De vloer bij de ingang is glad.' },
    'subsidie/maak': { naam: 'Jeugdfonds Proef', soort: 'fonds', verstrekker: 'Jeugdfonds', bedrag: 2000, risico: 'middel' },
    'vergadering/maak': { orgaan: 'bestuur', datum: dag(7), titel: 'Stadsoverleg' },
    'voorraad/binnen': { soort: 'schoolspullen', wat: 'schriften', aantal: 20 },
    'vrijwilliger/maak': { volwassen: true, naam: 'Begeleider Proef' }
  };
  const uit = {};
  for (const pad of LEZEN) uit['/api/rtfos/' + pad] = maak(async c => ({ als: LAND, stad: await stad(c) }));
  for (const [pad, lijf] of Object.entries(MAKEN)) uit['/api/rtfos/' + pad] = maak(async c => ({ als: LAND, stad: await stad(c), ...lijf }));
  return uit;
};
module.exports.werkstad = werkstad;
