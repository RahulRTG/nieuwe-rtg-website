/* De bureaus van het kantoor (architect, atelier, redactie, ideeen, onderzoekslab):
   een eigen ontwerp, artikel, idee of project per meting. Zonder onderwerp gaven deze
   routes alleen "niet gevonden". De veiligheidstoets van het lab zet een mens op naam,
   dus die vraagt een medewerker en niet de gedeelde code. */
'use strict';
const { keten, moet } = require('./idemlus');
const K = 'office';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const o = (c, pad, lijf) => c.doe(K, pad, lijf);
  const uit = {};
  const zet = (pad, fn, als = K) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const nieuw = (pad, lijf, veld) => async (c) => { const d = await o(c, pad, lijf); return { id: moet(d[veld] && d[veld].id, veld) }; };
  const AR = '/api/office/architect/', AT = '/api/office/atelier/', RE = '/api/office/redactie/', ID = '/api/office/ideeen/', LA = '/api/lab/project/';

  const huis = nieuw(AR + 'maak', { discipline: 'villa', naam: 'Proefvilla', brief: 'Lichte villa aan het duin.' }, 'ontwerp');
  for (const pad of ['bouwstaat', 'concept', 'verwijder']) zet(AR + pad, huis);
  zet(AR + 'kritiek', async c => ({ ...(await huis(c)), q: 'Waar kan dit scherper?' }));
  zet(AR + 'zet', async c => ({ ...(await huis(c)), status: 'maquette' }));
  zet(AR + 'portfolio', async c => {
    const naam = 'Proefdorp ' + versSleutel('p').slice(-10);
    await o(c, AR + 'project', { naam, seizoen: '2028' });
    await o(c, AR + 'zet', { ...(await huis(c)), collectie: naam });
    return { naam };
  });

  const schoen = nieuw(AT + 'maak', { categorie: 'schoenen', naam: 'Proefschoen', brief: 'Handgemaakt, tijdloos.' }, 'ontwerp');
  for (const pad of ['concept', 'techpack', 'verwijder']) zet(AT + pad, schoen);
  zet(AT + 'kritiek', async c => ({ ...(await schoen(c)), q: 'Waar kan dit scherper?' }));
  zet(AT + 'zet', async c => ({ ...(await schoen(c)), status: 'prototype' }));

  const stuk = nieuw(RE + 'artikel/maak', { kop: 'Zeilseizoen geopend', rubriek: 'sport', tekst: 'De eerste boten liggen klaar in de haven.' }, 'artikel');
  const gedrukt = async (c) => {
    const a = await stuk(c);
    await o(c, RE + 'artikel/status', { ...a, status: 'eindredactie' });
    await o(c, RE + 'artikel/status', { ...a, status: 'gepubliceerd' });
    return a;
  };
  const editie = async (c) => {
    const d = await o(c, RE + 'editie/maak', { titel: 'Proefeditie', soort: 'krant', oplage: 100, artikelIds: [(await gedrukt(c)).id] });
    return { id: moet(d.editie && d.editie.id, 'de editie') };
  };
  for (const pad of ['ai/redactie', 'artikel/verwijder']) zet(RE + pad, stuk);
  zet(RE + 'ai/schrijf', async () => ({ onderwerp: 'het nieuwe strandpaviljoen', rubriek: 'lifestyle' }));
  zet(RE + 'artikel/status', async c => ({ ...(await stuk(c)), status: 'eindredactie' }));
  zet(RE + 'artikel/zet', async c => ({ ...(await stuk(c)), tekst: 'De haven is open.' }));
  zet(RE + 'editie/maak', async c => ({ titel: 'Proefeditie', soort: 'krant', oplage: 100, artikelIds: [(await gedrukt(c)).id] }));
  zet(RE + 'editie/status', async c => ({ ...(await editie(c)), status: 'ter-perse' }));
  zet(RE + 'drukproef', editie);

  const idee = nieuw(ID + 'maak', { titel: 'Duinvilla', brief: 'Lichte villa aan het duin.', bureaus: ['architect'] }, 'idee');
  for (const pad of ['uitwerken', 'verwijder']) zet(ID + pad, idee);
  zet(ID + 'zet', async c => ({ ...(await idee(c)), brief: 'Lichte villa met een zwevend dak.' }));
  zet(ID + 'reactie', async c => ({ ...(await idee(c)), tekst: 'Mooi, ik pak het dak.', door: 'Hardwarelab' }));
  zet(ID + 'spinoff', async c => ({ ...(await idee(c)), bureau: 'architect' }));

  const PROEF = { titel: 'Zonne-waterpomp', veld: 'dorp', voorWie: 'samen', doel: 'Schoon water zonder dieselpomp', budget: 2500 };
  const pomp = nieuw(LA + 'maak', PROEF, 'project');
  zet(LA + 'maak', async () => PROEF);
  zet(LA + 'bevinding', async c => ({ ...(await pomp(c)), titel: 'Paneel op 30 graden wint', tekst: 'Gemeten over twee weken.' }));
  zet(LA + 'fase', async c => ({ ...(await pomp(c)), fase: 'onderzoek' }));
  zet(LA + 'log', async c => ({ ...(await pomp(c)), tekst: 'De eerste pomp draait.' }));
  zet(LA + 'team', async c => ({ ...(await pomp(c)), naam: 'Proefmedewerker', rol: 'onderzoeker' }));
  zet(LA + 'veiligheid', async c => ({ ...(await pomp(c)), status: 'akkoord', notitie: 'Waterkwaliteit dubbel getest' }), 'kantoor-op-naam');
  return uit;
};
