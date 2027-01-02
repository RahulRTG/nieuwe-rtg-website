/* De schoolbalie: facturen en machtigingen, rapporten, het ouderportaal, peilingen,
   passen en incidenten, vestigingen en koppelingen. webhook/proef staat hier bewust
   niet: die belt naar buiten. De school eronder staat in ./idemschool.js. */
'use strict';
const { keten, eens, moet, dag } = require('./idemlus');

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const { op, school, collega, SCH } = require('./idemschool')(versSleutel);
  const uit = {};
  /* wie: 'dir' (de directie), 'juf' (eigen personeelsdeur) of 'ouder' */
  const deur = (s, wie) => (wie === 'juf' ? s.juf.deur : s[wie]);
  const zet = (pad, wie, fn) => { uit[SCH + pad] = maak(async c => { const s = await school(c); return { ...deur(s, wie), ...(fn ? await fn(c, s) : {}) }; }); };
  const naam = (wat) => wat + ' ' + versSleutel('b').slice(-7);
  const erbij = (c, s, rol) => collega(c, s.dir, naam('Collega'), rol);
  const mijn = s => ({ leerlingId: s.leerlingId });

  /* ---- geld ---- */
  const REKENING = { soort: 'schoolgeld', bedrag: 20, omschrijving: 'Werkboek', vervalt: dag(30) };
  const factuur = async (c, s) => ({ factuurId: moet((await op(c, 'factuur/maak', { ...s.dir, ...mijn(s), ...REKENING })).factuur, 'de factuur').id });
  const MACHTIGING = { houder: 'Ouder Proef', iban: 'NL91ABNA0417164300', max: 500, frequentie: 'maandelijks', getekendOp: dag(-2), kanaal: 'papier' };
  const machtiging = async (c, s) => ({ machtigingId: moet((await op(c, 'machtiging/zet', { ...s.dir, ...mijn(s), ...MACHTIGING })).machtiging, 'de machtiging').id });
  zet('factuur/maak', 'dir', async (c, s) => ({ ...mijn(s), ...REKENING }));
  zet('factuur/boek', 'dir', async (c, s) => ({ ...(await factuur(c, s)), bedrag: 20, wijze: 'bank' }));
  zet('factuur/herinner', 'dir', async (c, s) => ({ ...(await factuur(c, s)), tekst: 'Deze factuur staat nog open.' }));
  zet('machtiging/zet', 'dir', async (c, s) => ({ ...mijn(s), ...MACHTIGING }));
  zet('machtiging/intrek', 'dir', machtiging);
  zet('machtiging/stop', 'ouder', machtiging);
  zet('kantine/saldo', 'dir', async (c, s) => ({ ...mijn(s), bij: 10 }));
  zet('budget/zet', 'dir', async () => ({ naam: naam('Boeken'), bedrag: 1000 }));

  /* ---- rapport en voortgang ---- */
  const rapport = async (c, s) => {
    await op(c, 'cijfer/geef', { ...s.les, leerling: s.sleutel, vak: 'Rekenen', cijfer: 8, omschrijving: 'SO' });
    return { rapportId: moet((await op(c, 'rapport/maak', { ...s.dir, klasCode: s.klasCode, periode: naam('P') })).rapport, 'het rapport').id };
  };
  zet('rapport/maak', 'dir', async (c, s) => { await rapport(c, s); return { klasCode: s.klasCode, periode: naam('P') }; });
  zet('rapport/tekst', 'dir', async (c, s) => ({ ...(await rapport(c, s)), sleutel: s.sleutel }));
  zet('rapport/tekst/zet', 'dir', async (c, s) => ({ ...(await rapport(c, s)), sleutel: s.sleutel, tekst: 'Een mooi jaar.' }));
  zet('rapport/stel-vast', 'dir', async (c, s) => {
    const r = await rapport(c, s);
    await op(c, 'rapport/tekst/zet', { ...s.dir, ...r, sleutel: s.sleutel, tekst: 'Een mooi jaar.' });
    return { ...r, gelezen: true };
  });
  zet('voortgang', 'dir', async (c, s) => ({ klasCode: s.klasCode, sleutel: s.sleutel }));

  /* ---- ouderportaal en peiling ---- */
  const VRAAG = { titel: 'Foto op de schoolsite', uitleg: 'Alleen groepsfoto\'s.', soort: 'foto', tot: dag(60) };
  let minuut = 0;
  const MOMENT = s => ({ klasCode: s.klasCode, momenten: [{ datum: dag(7), tijd: '1' + (minuut % 9) + ':' + String(10 + (minuut++ % 49)), minuten: 10 }] });
  zet('toestemming/vraag', 'dir', async (c, s) => ({ ...VRAAG, klasCode: s.klasCode }));
  zet('toestemming/antwoord', 'ouder', async (c, s) => ({ toestemmingId: (await op(c, 'toestemming/vraag', { ...s.dir, ...VRAAG, klasCode: s.klasCode })).toestemming.id, profielId: s.profielId, antwoord: true }));
  zet('afspraak/momenten', 'juf', async (c, s) => MOMENT(s));
  zet('afspraak/boek', 'ouder', async (c, s) => {
    const d = await op(c, 'afspraak/momenten', { ...s.juf.deur, ...MOMENT(s) });
    return { momentId: moet((d.momenten || []).filter(m => !m.door && !m.bezet).slice(-1)[0], 'een vrij moment').id };
  });
  const PEILING = { titel: 'Hoe gaat het?', stellingen: ['Ik voel mij welkom', 'Ik weet waar ik terechtkan'], tot: dag(20) };
  const peiling = async (c, s, doelgroep) => ({ peilingId: moet((await op(c, 'peiling/maak', { ...s.dir, ...PEILING, doelgroep })).peiling, 'de peiling').id });
  zet('peiling/maak', 'dir', async () => ({ ...PEILING, doelgroep: 'ouders' }));
  zet('peiling/sluit', 'dir', (c, s) => peiling(c, s, 'ouders'));
  zet('peiling/antwoord', 'ouder', async (c, s) => ({ ...(await peiling(c, s, 'ouders')), scores: [5, 4] }));
  zet('peiling/antwoord-personeel', 'juf', async (c, s) => ({ ...(await peiling(c, s, 'personeel')), scores: [5, 4] }));

  /* ---- veiligheid ---- */
  const pas = async (c, s) => ({ pasId: moet((await op(c, 'pas/geef', { ...s.dir, soort: 'personeel', personeelId: (await erbij(c, s)).id })).pas, 'de pas').id });
  const incident = { wat: 'Ruzie op het plein.', ernst: 'licht' };
  zet('pas/geef', 'dir', async (c, s) => ({ soort: 'personeel', personeelId: (await erbij(c, s)).id }));
  zet('pas/passeer', 'dir', async (c, s) => ({ ...(await pas(c, s)), ingang: 'zij-ingang' }));
  zet('pas/blokkeer', 'dir', async (c, s) => ({ ...(await pas(c, s)), aan: false, reden: 'verloren' }));
  zet('bezoeker/uit', 'dir', async (c, s) => ({ bezoekerId: moet((await op(c, 'bezoeker/aanmeld', { ...s.dir, naam: 'Monteur', organisatie: 'Vakwerk', voor: 'Directie' })).bezoeker, 'de bezoeker').id }));
  zet('incident/meld', 'dir', async () => incident);
  zet('incident/handel-af', 'dir', async (c, s) => ({ incidentId: (await op(c, 'incident/meld', { ...s.dir, ...incident })).incident.id, afhandeling: 'Gesproken met beiden.' }));

  /* ---- organisatie, omroep en koppelingen ---- */
  const locatie = async (c, s) => eens(c.w, 'proefschool-locatie', async () => { await op(c, 'vestiging/zet', { ...s.dir, id: 'NOORD', naam: 'Locatie Noord' }); return 'NOORD'; });
  zet('vestiging/zet', 'dir', async () => ({ id: 'ZUID', naam: 'Locatie Zuid' }));
  zet('klas/vestiging', 'dir', async (c, s) => ({ klasCode: s.klasCode, vestiging: await locatie(c, s) }));
  zet('vakgroep', 'juf', async () => ({ vak: 'rekenen', tekst: 'Wie heeft nog breukenstokken?' }));
  zet('herinnering/verstuur', 'dir', async () => ({ soort: 'schoolgeld' }));
  zet('taalbeleid/zet', 'dir', async () => ({ beleid: {} }));
  zet('koppeling/zet', 'dir', async () => ({ soort: 'leermiddelen', velden: ['naam', 'klas'] }));
  const HAAK = { url: 'https://haak.example.org/school', gebeurtenissen: ['aanwezigheid.gezet'] };
  const haak = async (c, s) => ({ webhookId: moet((await op(c, 'webhook/zet', { ...s.dir, ...HAAK })).webhook, 'de webhook').id });
  zet('webhook/zet', 'dir', async () => HAAK);
  zet('webhook/wek', 'dir', haak);
  zet('webhook/weg', 'dir', haak);
  return uit;
};
