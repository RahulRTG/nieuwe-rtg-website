/* Een huishouden op de RTFoundation: een beheerder, een tweede ouder, een kind en
   een broertje. Klusjes, agenda, keuken, dromen, spaardoelen, verjaardagen, het
   ochtendritme en de gezondheidskaart.

   Net als in ./idemwereld-lus-gezin.js reizen code en token in het lijf: een
   sessiekop zou winnen, en een ledensessie opent geen gezin. Veel routes geven
   alleen "ok" terug; het nummer leest de keten na via de gewone leesroute
   (w.kijk), met het token van het gezinslid zelf. */
'use strict';
const { keten, eens, moet, dag, metTekst, Ketenbreuk } = require('./idemlus');
const G = '/api/foundation/gezin/';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const uit = {};
  const thuis = async (c, pad, lijf) => {
    const r = await c.post(G + pad, { idem: versSleutel('huis'), ...lijf });
    if (!r || r.status !== 200 || !r.data || r.data.error) throw new Ketenbreuk(G + pad + ' gaf ' + (r && r.status) + ': ' + ((r && r.data && r.data.error) || 'geen antwoord'));
    return r.data;
  };
  const sticht = async (c) => {
    const g = await thuis(c, 'maak', { gezinsnaam: 'Proefhuis', naam: 'Ouder', pin: '1357' });
    const mij = { code: moet(g.code, 'de gezinscode'), token: moet(g.token, 'het gezinstoken') };
    const erbij = async (naam, rol) => {
      const p = moet((await thuis(c, 'profiel/maak', { ...mij, naam, rol })).profiel, 'het profiel');
      const k = await thuis(c, 'profiel/kies', { gezinscode: g.gezinscode, profielId: p.id });
      return { id: p.id, code: mij.code, token: moet(k.token, 'het token van ' + naam) };
    };
    return { mij, ouder2: await erbij('Tweede Ouder', 'ouder'), kind: await erbij('Noor', 'kind'), broer: await erbij('Sem', 'kind') };
  };
  const huis = c => eens(c.w, 'proefhuis', () => sticht(c));
  const deur = p => ({ code: p.code, token: p.token });
  const als = async (c, wie, lijf) => ({ ...deur((await huis(c))[wie]), ...lijf });
  const zet = (pad, fn) => { uit[G + pad] = maak(fn); };
  const naam = (wat) => (wat || 'Proef') + ' ' + versSleutel('h').slice(-7);
  const lees = async (c, wie, lijst, tekst) => {
    if (!c.w.kijk) throw new Ketenbreuk('geen leesroute in deze ronde');
    const p = (await huis(c))[wie];
    return moet((metTekst(await c.w.kijk(G + p.code + '/' + lijst, p.token), tekst) || {}).id, 'het nieuwe stuk in ' + lijst);
  };
  /* Zet iets neer en geef het nummer: uit het antwoord, anders uit de lijst. */
  const nieuw = async (c, wie, pad, veld, lijf, lijst) => {
    const n = naam(), d = await thuis(c, pad, await als(c, wie, { ...lijf, [veld]: n }));
    return lijst ? lees(c, wie, lijst, n) : moet((metTekst(d, n) || {}).id, 'het nieuwe stuk uit ' + pad);
  };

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

  /* ---- verjaardagen: de jarige ziet niet wie iets claimde ---- */
  const V = 'verjaardag/', JARIG = { dag: 12, maand: 4, jaar: 1955 };
  const opa = c => nieuw(c, 'mij', V + 'persoon', 'naam', JARIG);
  const wens = async c => nieuw(c, 'mij', V + 'wens', 'tekst', { voorId: await opa(c) });
  zet(V + 'persoon', c => als(c, 'mij', { naam: naam('Opa'), ...JARIG }));
  zet(V + 'persoon/verwijder', async c => als(c, 'mij', { persoonId: await opa(c) }));
  zet(V + 'wens', async c => als(c, 'mij', { voorId: await opa(c), tekst: 'Een nieuwe hengel' }));
  zet(V + 'wens/claim', async c => als(c, 'ouder2', { wensId: await wens(c) }));
  zet(V + 'wens/verwijder', async c => als(c, 'mij', { wensId: await wens(c) }));
  zet(V + 'potje/doel', async c => als(c, 'mij', { persoonId: await opa(c), doel: 100 }));
  zet(V + 'potje/bijdrage', async (c) => {
    const persoonId = await opa(c);
    await thuis(c, V + 'potje/doel', await als(c, 'mij', { persoonId, doel: 100 }));
    return als(c, 'mij', { persoonId, bedrag: 30 });
  });

  /* ---- ochtendritme: twintig stappen is het maximum, dus een vaste stap ---- */
  const stap = async (c, tekst) => { await thuis(c, 'ochtend/stap', await als(c, 'kind', { tekst })); return lees(c, 'kind', 'ochtend', tekst); };
  zet('ochtend/vink', async c => als(c, 'kind', { stapId: await stap(c, 'Tanden poetsen'), aan: true }));
  zet('ochtend/stap/verwijder', async c => als(c, 'kind', { stapId: await stap(c, naam('Stap')) }));

  /* ---- gezondheid: pas na een uitdrukkelijk ja (art. 9 AVG) ---- */
  const Z = 'gezondheid/';
  const metJa = c => eens(c.w, 'proefhuis-gezondheid', async () => { await thuis(c, 'toestemming/gezondheid', await als(c, 'mij', { aan: true })); return true; });
  const kaart = (pad, veld, lijf) => async (c) => { await metJa(c); return nieuw(c, 'mij', Z + pad, veld, lijf, 'gezondheid'); };
  const pil = kaart('medicijn', 'naam', { dosis: '1 per dag' }), dokter = kaart('afspraak', 'wat', { datum: dag(9), waar: 'de praktijk' });
  zet(Z + 'medicijn/gegeven', async c => als(c, 'mij', { medId: await pil(c), gegeven: true }));
  zet(Z + 'afspraak', async c => { await metJa(c); return als(c, 'mij', { wat: 'Controle', datum: dag(9) }); });
  zet(Z + 'afspraak/verwijder', async c => als(c, 'mij', { afspraakId: await dokter(c) }));
  zet(Z + 'meting', async c => { await metJa(c); return als(c, 'mij', { gewicht: 78, lengte: 181 }); });
  zet(Z + 'meting/verwijder', async (c) => {
    await metJa(c);
    const gewicht = 60 + (Date.now() % 300) / 10;
    await thuis(c, Z + 'meting', await als(c, 'mij', { gewicht, lengte: 181 }));
    return als(c, 'mij', { metingId: await lees(c, 'mij', 'gezondheid', gewicht) });
  });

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
