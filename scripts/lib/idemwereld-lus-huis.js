/* Een huishouden op de RTFoundation: klusjes, geldschool, dromen, spaardoelen, agenda,
   keuken, profielen, uitnodigingen en het hele gezin wissen. Zie ./idemhuis.js. */
'use strict';
const { eens, moet, dag } = require('./idemlus');

module.exports = (versSleutel) => {
  const { uit, thuis, sticht, huis, deur, als, zet, naam, nieuw } = require('./idemhuis')(versSleutel);

  /* ---- klusjes en geldschool ---- */
  const klus = async (c) => {
    const d = await thuis(c, 'klus', await als(c, 'mij', { titel: naam('Tafel dekken'), sterren: 3, voor: (await huis(c)).kind.id }));
    return moet((d.klus || {}).id, 'het klusje');
  };
  const gedaan = async (c) => { const klusId = await klus(c); await thuis(c, 'klus/gedaan', await als(c, 'kind', { klusId })); return klusId; };
  zet('klus/gedaan', async c => als(c, 'kind', { klusId: await klus(c) }));
  zet('klus/keur', async c => als(c, 'mij', { klusId: await gedaan(c), goed: true }));
  zet('klus/verwijder', async c => als(c, 'mij', { klusId: await klus(c) }));
  zet('geldschool/weekgeld', async c => als(c, 'mij', { pid: (await huis(c)).kind.id, centenPerWeek: 200 }));
  zet('geldschool/verzilver', async (c) => {
    await thuis(c, 'klus/keur', await als(c, 'mij', { klusId: await gedaan(c), goed: true }));
    return als(c, 'mij', { pid: (await huis(c)).kind.id, sterren: 1, centen: 50 });
  });

  /* ---- dromen en spaardoelen ---- */
  const droom = c => nieuw(c, 'kind', 'droom/maak', 'tekst', {});
  zet('droom/moedig', async c => als(c, 'mij', { droomId: await droom(c) }));
  zet('droom/behaald', async c => als(c, 'kind', { droomId: await droom(c) }));
  zet('droom/verwijder', async c => als(c, 'kind', { droomId: await droom(c) }));
  const doel = c => nieuw(c, 'mij', 'spaardoel/maak', 'naam', { doel: 100 });
  zet('spaardoel/maak', c => als(c, 'mij', { naam: naam('Een fiets'), doel: 100 }));
  zet('spaardoel/bijdrage', async c => als(c, 'mij', { doelId: await doel(c), bedrag: 5 }));
  zet('spaardoel/verwijder', async c => als(c, 'mij', { doelId: await doel(c) }));

  /* ---- agenda, chat, plek en bel ---- */
  const punt = c => nieuw(c, 'mij', 'agenda', 'titel', { datum: dag(3), tijd: '13:00', herhaal: 'geen' });
  zet('agenda/wijzig', async c => als(c, 'mij', { itemId: await punt(c), titel: 'Verzet', tijd: '14:00' }));
  zet('agenda/verwijder', async c => als(c, 'mij', { itemId: await punt(c) }));
  zet('chat', async c => als(c, 'mij', { naar: (await huis(c)).kind.id, tekst: 'Eten staat klaar.' }));
  zet('bel', async c => als(c, 'mij', { naar: (await huis(c)).kind.id, kind: 'ring', video: true }));
  zet('bericht/gelezen', async (c) => {
    await thuis(c, 'bericht', await als(c, 'mij', { naar: 'allen', tekst: 'Vanavond eten we vroeg.' }));
    return als(c, 'kind', {});
  });
  zet('locatie/stop', async c => { await thuis(c, 'locatie', await als(c, 'kind', { status: 'onderweg', lat: 52.1, lon: 5.1 })); return als(c, 'kind', {}); });

  /* ---- de keuken ---- */
  const KEUKEN = 'keuken/';
  const melk = c => nieuw(c, 'mij', KEUKEN + 'lijst', 'wat', {}, 'keuken');
  zet(KEUKEN + 'lijst', c => als(c, 'mij', { wat: naam('Melk') }));
  zet(KEUKEN + 'lijst/af', async c => als(c, 'mij', { itemId: await melk(c), af: true }));
  zet(KEUKEN + 'lijst/verwijder', async c => als(c, 'mij', { itemId: await melk(c) }));
  zet(KEUKEN + 'lijst/opruim', async (c) => {
    await thuis(c, KEUKEN + 'lijst/af', await als(c, 'mij', { itemId: await melk(c), af: true }));
    return als(c, 'mij', {});
  });
  zet(KEUKEN + 'menu', c => als(c, 'mij', { datum: dag(1), gerecht: 'Pasta' }));
  zet(KEUKEN + 'menu/wis', async c => { await thuis(c, KEUKEN + 'menu', await als(c, 'mij', { datum: dag(2), gerecht: 'Soep' })); return als(c, 'mij', { datum: dag(2) }); });
  zet(KEUKEN + 'vast', c => als(c, 'mij', { wat: naam('Brood') }));
  zet(KEUKEN + 'vast/verwijder', async c => { const wat = naam('Kaas'); await thuis(c, KEUKEN + 'vast', await als(c, 'mij', { wat })); return als(c, 'mij', { wat }); });

  /* ---- profielen en uitnodigingen ---- */
  const PROFIEL = { rol: 'kind' };
  /* Een tweede huis voor alles wat profielen of het gezin zelf weghaalt. Niet een per
     meting: gezinnen stichten heeft een rem per adres, en die blijft gewoon staan. */
  const eigen = async (c) => { const h = await eens(c.w, 'sloophuis', () => sticht(c)); return { h, d: deur(h.mij) }; };
  zet('maak', async () => ({ gezinsnaam: 'Proef', naam: 'Ouder', pin: '1357' }));
  zet('profiel/maak', async c => ({ ...(await eigen(c)).d, naam: naam('Kind'), ...PROFIEL }));
  zet('profiel/wijzig', async c => als(c, 'mij', { profielId: (await huis(c)).broer.id, naam: 'Sem' }));
  zet('profiel/verwijder', async (c) => {
    const { d } = await eigen(c);
    return { ...d, profielId: moet((await thuis(c, 'profiel/maak', { ...d, naam: naam('Kind'), ...PROFIEL })).profiel, 'het profiel').id };
  });
  const oppas = () => ({ naam: naam('Oppas'), rol: 'gast', relatie: 'oppas' });
  const nodig = async (c) => { const { d } = await eigen(c); return { d, u: await thuis(c, 'uitnodiging/maak', { ...d, ...oppas() }) }; };
  zet('uitnodiging/maak', async c => ({ ...(await eigen(c)).d, ...oppas() }));
  zet('uitnodiging/bekijk', async c => ({ uitnodiging: moet((await nodig(c)).u.uitnodiging, 'de sleutel') }));
  zet('uitnodiging/accepteer', async c => ({ uitnodiging: moet((await nodig(c)).u.uitnodiging, 'de sleutel'), pin: '8642', akkoord: true, privacyAkkoord: true }));
  zet('uitnodiging/intrek', async c => { const { d, u } = await nodig(c); return { ...d, id: moet(u.id, 'de uitnodiging') }; });

  /* ---- het hele gezin wissen: twee volwassenen, dus twee handtekeningen ---- */
  const verzoek = async (c) => { const { h, d } = await eigen(c); await thuis(c, 'wissen', { ...d, pin: '1357' }); return h; };
  zet('wissen', async c => ({ ...(await eigen(c)).d, pin: '1357' }));
  // dit huis is hierna weg, dus de volgende meting sticht een nieuw
  zet('wissen/bevestig', async c => { const h = await verzoek(c); delete c.w.lusKast.sloophuis; return deur(h.ouder2); });
  zet('wissen/intrekken', async c => ({ ...deur((await verzoek(c)).mij), pin: '1357' }));
  return uit;
};
