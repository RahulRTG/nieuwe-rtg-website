/* De klas: cijfers, toetsen, huiswerk, berichten, de hulplijn, de excursie en wat de
   ouder en het kind daar zelf doen. De school eronder staat in ./idemschool.js. */
'use strict';
const { keten, moet, dag, metTekst } = require('./idemlus');
const DOEL = 'rekenen.g7.procenten', OEFEN = 'rekenen.g5.tafels-tot-10';

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const { op, school, SCH } = require('./idemschool')(versSleutel);
  const uit = {};
  /* wie: 'les' (de leraar), 'ouder' of 'kind'. fn krijgt de school en geeft de rest. */
  const zet = (pad, wie, fn) => { uit[SCH + pad] = maak(async c => { const s = await school(c); return { ...s[wie], ...(fn ? await fn(c, s) : {}) }; }); };
  const naam = (wat) => wat + ' ' + versSleutel('k').slice(-7);

  /* ---- verzuim, cijfers en bewijs ---- */
  const LAAT = { soort: 'te-laat', notitie: '10 minuten' };
  zet('absentie/meld', 'les', async (c, s) => ({ leerling: s.sleutel, ...LAAT }));
  zet('absentie/afhandelen', 'les', async (c, s) => {
    await op(c, 'absentie/meld', { ...s.les, leerling: s.sleutel, ...LAAT });
    const k = await op(c, 'klas', s.les);
    return { id: moet(((k.absenties || []).find(a => !a.afgehandeld) || {}).id, 'de melding') };
  });
  // een kind is maar een keer per dag ziek te melden: eerst afhandelen wat openstaat
  zet('ziekmelden', 'ouder', async (c, s) => {
    for (const a of ((await op(c, 'klas', s.les)).absenties || []).filter(x => !x.afgehandeld)) await op(c, 'absentie/afhandelen', { ...s.les, id: a.id });
    return { profielId: s.profielId, reden: 'griep' };
  });
  zet('cijfer/geef', 'les', async (c, s) => ({ leerling: s.sleutel, vak: 'Rekenen', cijfer: 8, omschrijving: 'SO' }));
  zet('bewijs/leerling', 'les', async (c, s) => ({ leerling: s.sleutel }));
  zet('bewijs/observatie', 'les', async (c, s) => ({ leerling: s.sleutel, doel: OEFEN, notitie: 'Rekent het uit het hoofd.' }));

  /* ---- toetsen ---- */
  const TOETS = { soort: 'so', doelen: [DOEL], datum: dag(0) };
  const toets = async (c, s, lijf) => moet((await op(c, 'toets/maak', { ...s.les, ...TOETS, naam: naam('SO'), ...lijf })).toets, 'de toets').id;
  const begonnen = async (c, s) => { const toetsId = await toets(c, s); await op(c, 'toets/start', { ...s.kind, toetsId }); return toetsId; };
  zet('toets/maak', 'les', async () => ({ ...TOETS, naam: naam('SO') }));
  zet('toets/keuring', 'les', async () => ({ doelen: [DOEL], perDoel: 2 }));
  zet('toets/spiegel', 'les', async (c, s) => ({ toetsId: await toets(c, s) }));
  zet('toets/sluit', 'les', async (c, s) => ({ toetsId: await toets(c, s) }));
  zet('toets/voor-mij', 'kind');
  zet('toets/start', 'kind', async (c, s) => ({ toetsId: await toets(c, s) }));
  zet('toets/antwoord', 'kind', async (c, s) => ({ toetsId: await begonnen(c, s), antwoord: '-' }));
  zet('toets/cijfer', 'les', async (c, s) => {
    const toetsId = await begonnen(c, s);
    for (let i = 0; i < 40; i++) if ((await op(c, 'toets/antwoord', { ...s.kind, toetsId, antwoord: '-' })).klaar) break;
    return { toetsId, leerling: s.sleutel };
  });
  zet('toets/mo', 'les', async (c, s) => ({ toetsId: await toets(c, s, { soort: 'mo' }), leerling: s.sleutel }));
  zet('toets/mo-invoer', 'les', async (c, s) => {
    const mo = { toetsId: await toets(c, s, { soort: 'mo' }), leerling: s.sleutel };
    await op(c, 'toets/mo', { ...s.les, ...mo });
    return { ...mo, goed: 3 };
  });

  /* ---- huiswerk, de dag en de les ---- */
  const huiswerk = async (c, s) => {
    const titel = naam('Tafels');
    const d = await op(c, 'huiswerk/maak', { ...s.les, titel, vak: 'rekenen', deadline: dag(4), doel: OEFEN });
    return moet((metTekst(d, titel) || {}).id, 'het huiswerk');
  };
  zet('huiswerk/af', 'kind', async (c, s) => ({ profielId: s.profielId, huiswerkId: await huiswerk(c, s), af: true }));
  zet('huiswerk/oefen', 'kind', async (c, s) => ({ huiswerkId: await huiswerk(c, s) }));
  zet('huiswerk/oefen-antwoord', 'kind', async (c, s) => { await op(c, 'huiswerk/oefen', { ...s.kind, huiswerkId: await huiswerk(c, s) }); return { antwoord: '12' }; });
  /* Een patroon staat pas open als het kind de fout ook echt maakte: 7 x 8 = 15. */
  zet('denkfout/besproken', 'les', async (c, s) => {
    for (let ronde = 0; ronde < 12; ronde++) {
      const v = await op(c, 'huiswerk/oefen', { ...s.kind, huiswerkId: await huiswerk(c, s) });
      const m = /(\d+) x (\d+)/.exec(v.vraag || '');
      if (!m || (m[1] === '2' && m[2] === '2')) continue;
      await op(c, 'huiswerk/oefen-antwoord', { ...s.kind, antwoord: String(Number(m[1]) + Number(m[2])) });
      break;
    }
    return { doel: OEFEN, denkfout: 'maal.plus-in-plaats-van-maal' };
  });
  zet('dag', 'kind', async (c, s) => ({ profielId: s.profielId }));
  zet('les/rond-af', 'les', async () => ({ doelen: [OEFEN], door: 'Juf Proef', bevestigd: true }));
  zet('les/stop', 'les');

  /* ---- taal ---- */
  const TAAL = { profielId: null, taal: 'en' };
  const thuistaal = (c, s) => op(c, 'taal', { ...s.ouder, ...TAAL, profielId: s.profielId });
  zet('taal', 'ouder', async (c, s) => ({ ...TAAL, profielId: s.profielId }));
  const check = async (c, s) => { await thuistaal(c, s); return { leerling: s.sleutel }; };
  zet('taalcheck/start', 'les', async (c, s) => ({ ...(await check(c, s)), doel: DOEL }));
  zet('taalcheck/antwoord', 'les', async (c, s) => {
    const l = await check(c, s);
    await op(c, 'taalcheck/start', { ...s.les, ...l, doel: DOEL });
    return { ...l, antwoord: '12' };
  });

  /* ---- berichten en bellen ---- */
  zet('bericht/leraar', 'les', async (c, s) => ({ leerling: s.sleutel, kanaal: 'gezin', tekst: 'Goed gewerkt vandaag.' }));
  zet('bericht/gezin', 'ouder', async (c, s) => ({ profielId: s.profielId, kanaal: 'gezin', tekst: 'Dank voor het bericht.' }));
  zet('bericht/verstuur', 'les', async () => ({ door: 'Juf Proef', bevestigd: true, tekst: 'Morgen om 8 uur.', vertaling: 'Tomorrow at 8.', verschillen: [] }));
  zet('bel', 'ouder', async () => ({ naar: 'leraar', kind: 'ring' }));

  /* ---- de hulplijn: van melding tot afgerond, op naam ---- */
  const H = 'hulplijn', melding = async (c, s) => moet((await op(c, H, { ...s.kind, tekst: 'Ik wil iemand spreken.', acuut: false })).melding, 'de melding').id;
  zet(H, 'kind', async () => ({ tekst: 'Ik wil iemand spreken.', acuut: false }));
  zet(H + '/wens', 'kind', async (c, s) => ({ id: await melding(c, s), wanneer: 'deze-week', vanWie: 'mentor' }));
  zet(H + '/toewijzen', 'les', async (c, s) => ({ id: await melding(c, s), mentor: 'Mentor Vera' }));
  zet(H + '/oppakken', 'les', async (c, s) => ({ id: await melding(c, s), notitie: 'gebeld' }));
  const gezien = async (c, s) => { const id = await melding(c, s); await op(c, H + '/oppakken', { ...s.les, id }); return id; };
  zet(H + '/afspraak', 'les', async (c, s) => ({ id: await gezien(c, s), wanneer: 'morgen', metWie: 'Vera' }));
  zet(H + '/afronden', 'les', async (c, s) => ({ id: await gezien(c, s), door: 'Mentor Vera' }));

  /* ---- de excursie: geen plek van een kind zonder toestemming van thuis ---- */
  const X = 'excursie/';
  const reis = async (c, s) => moet((await op(c, X + 'maak', { ...s.les, titel: naam('Museum'), bestemming: 'Amsterdam', van: dag(0), tot: dag(0) })).excursie, 'de excursie').id;
  const ja = async (c, s) => { const excursieId = await reis(c, s); await op(c, X + 'toestemming', { ...s.ouder, excursieId, profielId: s.profielId, akkoord: true }); return { excursieId }; };
  const onderweg = async (c, s) => { const e = await ja(c, s); await op(c, X + 'start', { ...s.les, ...e }); return e; };
  zet(X + 'mijn', 'ouder');
  zet(X + 'toestemming', 'ouder', async (c, s) => ({ excursieId: await reis(c, s), profielId: s.profielId, akkoord: true }));
  zet(X + 'start', 'les', ja);
  zet(X + 'kaart', 'les', onderweg);
  zet(X + 'gps', 'kind', async (c, s) => ({ ...(await onderweg(c, s)), lat: 52.36, lng: 4.88 }));
  zet(X + 'stop', 'les', onderweg);

  /* ---- vrijwillige bijdrage en telefoonboom ---- */
  const bijdrage = async (c, s) => moet((await op(c, 'bijdrage/maak', { ...s.les, titel: naam('Museum'), bedrag: 12.5 })).bijdrage, 'de bijdrage').id;
  zet('bijdrage/mijn', 'ouder');
  zet('bijdrage/betaal', 'ouder', async (c, s) => ({ bijdrageId: await bijdrage(c, s), profielId: s.profielId }));
  const T = 'telefoonboom/', NR = { nummer: '+31 6 11111111' }, ALARM = { bericht: 'Morgen begint school een uur later.' };
  // de leraar maakt de boom; wie erin staat geeft zelf zijn nummer
  const boom = async (c, s) => { await op(c, T + 'maak', s.les); await op(c, T + 'nummer', { ...s.ouder, ...NR }); };
  zet(T + 'mijn', 'ouder', async (c, s) => { await boom(c, s); return {}; });
  zet(T + 'nummer', 'ouder', async () => NR);
  zet(T + 'start', 'les', async (c, s) => { await boom(c, s); return ALARM; });
  zet(T + 'doorgegeven', 'ouder', async (c, s) => { await boom(c, s); await op(c, T + 'start', { ...s.les, ...ALARM }); return {}; });
  return uit;
};
