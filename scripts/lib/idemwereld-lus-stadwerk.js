/* Het werk IN een stadsafdeling: een hulpvraag, een vrijwilliger, een activiteit en een
   project. De stad zelf komt uit idemwereld-lus-stad.js; elk dossier is per meting nieuw. */
'use strict';
const { keten, moet, dag } = require('./idemlus');
const { werkstad } = require('./idemwereld-lus-stad');
const LAND = 'boardroom', R = '/api/rtfos/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (pad, fn) => { uit[R + pad] = maak(async c => ({ als: LAND, ...(await fn(c)) })); };
  const nieuw = (pad, veld, lijf) => async (c) => {
    const d = await c.doe(LAND, R + pad, { stad: await werkstad(c), ...lijf });
    return { id: moet((d[veld] && d[veld].id) || d.id, veld) };
  };
  const casus = nieuw('casus/maak', 'casus', { soort: 'voedsel', urgentie: 'middel', wijk: 'Noord', vraag: 'Zoekt een maaltijd voor het weekend.' });
  const hulp = nieuw('vrijwilliger/maak', 'vrijwilliger', { volwassen: true, naam: 'Begeleider Proef' });
  const dagje = nieuw('activiteit/maak', 'activiteit', { naam: 'Sportdag', soort: 'sportdag', capaciteit: 12, wanneer: dag(14), locatie: 'gymzaal' });
  const plan = nieuw('project/maak', 'project', { naam: 'Taalcafe', soort: 'taal', budget: 100, doel: 'Elke week samen Nederlands spreken.' });

  const jaar = dag(365);
  /* Begeleiden mag pas met een getekende gedragscode en, bij kinderen, een geldige VOG. */
  const bevoegd = async (c) => { const v = await hulp(c); await c.doe(LAND, R + 'vrijwilliger/zet', { ...v, status: 'actief', gedragscode: true, vogGeldigTot: jaar }); return v; };
  const gekoppeld = async (c) => { const v = await bevoegd(c), projectId = (await plan(c)).id; await c.doe(LAND, R + 'vrijwilliger/koppel', { ...v, projectId }); return { ...v, projectId }; };

  const metCode = (groep, fn) => async (c) => { const x = await fn(c); await c.doe(LAND, R + groep + '/code', x); return x; };
  for (const [groep, fn] of [['casus', casus], ['vrijwilliger', hulp]]) {
    zet(groep + '/code', fn);
    zet(groep + '/code/roteren', async c => ({ ...(await metCode(groep, fn)(c)), reden: 'telefoon kwijt' }));
    zet(groep + '/code/intrekken', async c => ({ ...(await metCode(groep, fn)(c)), reden: 'dossier overgedragen' }));
  }
  zet('casus/contact', casus);
  zet('casus/stap', async c => ({ ...(await casus(c)), soort: 'contact', tekst: 'gebeld, afspraak gemaakt voor donderdag' }));
  zet('casus/status', async c => ({ ...(await casus(c)), status: 'intake' }));
  zet('casus/toestemming-weg', async c => {
    const h = await casus(c);
    for (const status of ['intake', 'toestemming']) await c.doe(LAND, R + 'casus/status', { ...h, status, toestemming: 'Naam en wijk aan de voedselbank, voor een pakket.' });
    return { ...h, reden: 'hulpvrager wil het niet meer' };
  });

  zet('vrijwilliger/zet', async c => ({ ...(await hulp(c)), volwassen: true }));
  zet('vrijwilliger/evaluatie', async c => ({ ...(await hulp(c)), tekst: 'goed met de groep' }));
  zet('vrijwilliger/uren', async c => ({ ...(await gekoppeld(c)), uren: 4 }));
  zet('vrijwilliger/koppel', async c => ({ ...(await bevoegd(c)), projectId: (await plan(c)).id }));

  const open = async (c) => {
    const a = await dagje(c);
    await c.doe(LAND, R + 'activiteit/zet', { ...a, veiligheidsplan: 'twee begeleiders, gereedschap achter slot' });
    await c.doe(LAND, R + 'activiteit/begeleiders', { ...a, ids: [(await bevoegd(c)).id] });
    await c.doe(LAND, R + 'activiteit/open', a);
    return a;
  };
  const ingeschreven = async (c) => {
    const a = await open(c), d = await c.doe(LAND, R + 'activiteit/inschrijven', { ...a, codenaam: 'HV-PROEF1' });
    return { a, i: moet(d.inschrijving, 'de inschrijving') };
  };
  zet('activiteit/zet', async c => ({ ...(await dagje(c)), veiligheidsplan: 'twee begeleiders' }));
  zet('activiteit/begeleiders', async c => ({ ...(await dagje(c)), ids: [(await bevoegd(c)).id] }));
  zet('activiteit/status', async c => ({ ...(await dagje(c)), status: 'afgelast' }));
  zet('activiteit/open', async c => {
    const a = await dagje(c);
    await c.doe(LAND, R + 'activiteit/zet', { ...a, veiligheidsplan: 'twee begeleiders' });
    await c.doe(LAND, R + 'activiteit/begeleiders', { ...a, ids: [(await bevoegd(c)).id] });
    return a;
  });
  zet('activiteit/inschrijven', async c => ({ ...(await open(c)), codenaam: 'HV-PROEF1' }));
  zet('activiteit/afmelden', async c => { const { a, i } = await ingeschreven(c); return { ...a, inschrijvingId: i.id }; });
  zet('activiteit/incheck', async c => { const { a, i } = await ingeschreven(c); return { ...a, checkinCode: moet(i.checkinCode, 'de incheckcode') }; });

  zet('project/zet', async c => ({ ...(await plan(c)), budget: 80 }));
  zet('project/status', async c => ({ ...(await plan(c)), status: 'aanvraag' }));
  zet('project/deelnemers', async c => ({ ...(await plan(c)), uniek: 12, herhaald: 4 }));
  zet('project/indicator', async c => ({ ...(await plan(c)), naam: 'mensen begeleid', doel: 40, bereikt: 0 }));
  zet('project/activiteit', async c => ({ ...(await plan(c)), tekst: 'Kennismaking met de groep', wanneer: dag(10) }));
  zet('project/bewijs', async c => ({ ...(await plan(c)), soort: 'verslag', titel: 'Verslag van de eerste avond', naam: 'Verslag', tekst: 'Er kwamen twaalf mensen.' }));
  zet('project/rapportage', async c => ({ ...(await plan(c)), periode: 'januari', gedaan: 'Twee avonden gehouden met twaalf mensen.', knelpunt: 'geen' }));
  return uit;
};
