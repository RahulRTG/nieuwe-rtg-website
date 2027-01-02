/* De ontwerpbureaus van de werkplek (elk huis zijn eigen bord) plus de twee die het
   kantoor nog miste: Ontwerpstudio en Hardwarelab. Steeds een vers ontwerp, artikel of
   idee, want op een onbekend nummer zegt elke route alleen "niet gevonden". */
'use strict';
const { keten, moet } = require('./idemlus');
const HUIS = { bedrijf: 'rtg' };

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const zet = (als, pad, fn) => { uit[pad] = maak(async c => ({ als, ...(await fn(c)) })); };
  const ONTWERP = {
    architect: { discipline: 'villa', naam: 'Proefvilla', brief: 'Lichte villa aan het duin.' },
    atelier: { categorie: 'schoenen', naam: 'Proefschoen', brief: 'Handgemaakt, tijdloos.' },
    studio: { discipline: 'jacht', naam: 'Proefjacht', brief: 'Jacht van zestig meter, stil en licht.' },
    hardware: { discipline: 'apparaat', naam: 'Proeftoestel', brief: 'Compact toestel met een lange batterij.' }
  };
  const BLAD = { architect: 'bouwstaat', atelier: 'techpack', studio: 'specsheet', hardware: 'stuklijst' };
  const BUNDEL = { architect: ['project', 'portfolio'], atelier: ['collectie', null], studio: ['collectie', 'lookbook'], hardware: ['serie', 'productblad'] };

  function bureau(als, basis, soort, vast) {
    const ontwerp = async (c) => {
      const d = await c.doe(als, basis + 'maak', { ...vast, ...ONTWERP[soort] });
      return { ...vast, id: moet(d.ontwerp && d.ontwerp.id, 'het ontwerp') };
    };
    for (const pad of [BLAD[soort], 'concept', 'verwijder']) zet(als, basis + pad, ontwerp);
    zet(als, basis + 'kritiek', async c => ({ ...(await ontwerp(c)), q: 'Waar kan dit scherper?' }));
    zet(als, basis + 'zet', async c => ({ ...(await ontwerp(c)), naam: 'Hernoemd' }));
    const [bundel, blad] = BUNDEL[soort];
    if (blad) zet(als, basis + blad, async c => {
      const naam = 'Proeflijn ' + versSleutel('l').slice(-10);
      await c.doe(als, basis + bundel, { ...vast, naam, seizoen: '2028' });
      await c.doe(als, basis + 'zet', { ...(await ontwerp(c)), collectie: naam });
      return { ...vast, naam };
    });
    return ontwerp;
  }
  const W = '/api/werkplek/bureau/', O = '/api/office/';
  for (const soort of Object.keys(ONTWERP)) {
    const ontwerp = bureau('boardroom', W + soort + '/', soort, HUIS);
    if (soort === 'hardware') {
      const geprijsd = async (c) => ({ ...(await ontwerp(c)), prijs: { eenmalig: 249 } });
      zet('boardroom', W + 'hardware/plank', geprijsd);
      zet('boardroom', W + 'hardware/plank-af', async c => { const o = await geprijsd(c); await c.doe('boardroom', W + 'hardware/plank', o); return o; });
    }
  }
  bureau('office', O + 'studio/', 'studio', {});
  const toestel = bureau('office', O + 'hardware/', 'hardware', {});
  const teKoop = async (c) => ({ ...(await toestel(c)), prijs: { eenmalig: 249 } });
  zet('office', O + 'hardware/winkel', teKoop);
  zet('office', O + 'hardware/winkel-uit', async c => { const o = await teKoop(c); await c.doe('office', O + 'hardware/winkel', o); return o; });

  const R = W + 'redactie/', I = W + 'ideeen/', B = 'boardroom';
  const stuk = async (c) => {
    const d = await c.doe(B, R + 'artikel/maak', { ...HUIS, kop: 'Zeilseizoen geopend', rubriek: 'sport', tekst: 'De eerste boten liggen klaar in de haven.' });
    return { ...HUIS, id: moet(d.artikel && d.artikel.id, 'het artikel') };
  };
  const krant = async (c) => {
    const a = await stuk(c);
    for (const status of ['eindredactie', 'gepubliceerd']) await c.doe(B, R + 'artikel/status', { ...a, status });
    return { ...HUIS, titel: 'Proefeditie', soort: 'krant', oplage: 100, artikelIds: [a.id] };
  };
  const editie = async (c) => { const d = await c.doe(B, R + 'editie/maak', await krant(c)); return { ...HUIS, id: moet(d.editie && d.editie.id, 'de editie') }; };
  for (const pad of ['ai/redactie', 'artikel/verwijder']) zet(B, R + pad, stuk);
  zet(B, R + 'ai/schrijf', async () => ({ ...HUIS, onderwerp: 'het nieuwe strandpaviljoen', rubriek: 'lifestyle' }));
  zet(B, R + 'artikel/status', async c => ({ ...(await stuk(c)), status: 'eindredactie' }));
  zet(B, R + 'artikel/zet', async c => ({ ...(await stuk(c)), tekst: 'De haven is open.' }));
  zet(B, R + 'editie/maak', krant);
  zet(B, R + 'editie/status', async c => ({ ...(await editie(c)), status: 'ter-perse' }));
  zet(B, R + 'drukproef', editie);
  const idee = async (c) => {
    const d = await c.doe(B, I + 'maak', { ...HUIS, titel: 'Duinvilla', brief: 'Lichte villa aan het duin.', bureaus: ['architect'] });
    return { ...HUIS, id: moet(d.idee && d.idee.id, 'het idee') };
  };
  for (const pad of ['uitwerken', 'verwijder']) zet(B, I + pad, idee);
  zet(B, I + 'zet', async c => ({ ...(await idee(c)), brief: 'Lichte villa met een zwevend dak.' }));
  zet(B, I + 'reactie', async c => ({ ...(await idee(c)), tekst: 'Mooi, ik pak het dak.', door: 'Hardwarelab' }));
  zet(B, I + 'spinoff', async c => ({ ...(await idee(c)), bureau: 'architect' }));
  return uit;
};
