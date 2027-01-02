/* Het schoolbureau: personeel, inschrijving, verzuim en verlof,
   en de overgang naar een andere school of een nieuw jaar. De school eronder staat in ./idemschool.js.

   Niet hier: een collega uitnodigen per mail en de school activeren. Die hangen aan
   een link uit echte post. Ze blijven dus eerlijk
   ongemeten in plaats van langs een omweg. */
'use strict';
const { keten, eens, moet, dag, metTekst } = require('./idemlus');

module.exports = (versSleutel) => {
  const maak = keten(versSleutel);
  const { op, school, collega, SCH } = require('./idemschool')(versSleutel);
  const uit = {};
  /* wie: 'dir' (de directie), 'juf' (eigen personeelsdeur) of 'ouder' */
  const deur = (s, wie) => (wie === 'juf' ? s.juf.deur : s[wie]);
  const zet = (pad, wie, fn) => { uit[SCH + pad] = maak(async c => { const s = await school(c); return { ...deur(s, wie), ...(fn ? await fn(c, s) : {}) }; }); };
  const naam = (wat) => wat + ' ' + versSleutel('b').slice(-7);
  const REDEN = { reden: 'mentoroverleg' };

  /* ---- de school en haar mensen ---- */
  const P = 'personeel/';
  // eerst de proefschool zelf: stichten heeft een rem, en deze meting verbruikt hem
  uit[SCH + 'school/maak'] = maak(async c => { await school(c); return { naam: 'Proefschool', plaats: 'Delft' }; });
  const aangemeld = async (c, s) => (await op(c, P + 'aanmeld', { schoolCode: s.dir.schoolCode, naam: naam('Collega'), rol: 'leraar' })).personeelId;
  const erbij = (c, s, rol) => collega(c, s.dir, naam('Collega'), rol);
  zet(P + 'aanmeld', 'dir', async () => ({ beheerToken: undefined, naam: naam('Collega'), rol: 'leraar' }));
  zet(P + 'besluit', 'dir', async (c, s) => ({ personeelId: await aangemeld(c, s), akkoord: true }));
  zet(P + 'rollen', 'dir', async (c, s) => ({ personeelId: (await erbij(c, s, 'ondersteuning')).id, rollen: ['gebouw'] }));
  zet(P + 'toegang/intrek', 'dir', async (c, s) => ({ personeelId: (await erbij(c, s)).id }));
  zet('klas/leraar-koppel', 'les', async (c, s) => ({ personeelId: (await erbij(c, s)).id }));
  zet('klas/leraar-weg', 'les', async (c, s) => { const personeelId = (await erbij(c, s)).id; await op(c, 'klas/leraar-koppel', { ...s.les, personeelId }); return { personeelId }; });
  const inval = async (c, s) => { const p = await erbij(c, s); return { ...p.deur, klasCode: s.klasCode }; };
  uit[SCH + 'klas/overname'] = maak(async c => ({ ...(await inval(c, await school(c))), dagen: 5 }));
  uit[SCH + 'klas/overname-stop'] = maak(async c => { const d = await inval(c, await school(c)); await op(c, 'klas/overname', { ...d, dagen: 5 }); return d; });
  const ontvanger = (c, s) => eens(c.w, 'proefschool-post', async () => {
    const p = await op(c, P + 'aanmeld', { schoolCode: s.dir.schoolCode, naam: 'Collega Post', rol: 'leraar' });
    const d = await op(c, P + 'besluit', { ...s.dir, personeelId: p.personeelId, akkoord: true });
    return { adres: moet(d.rtgMail, 'het schooladres'), deur: { schoolCode: s.dir.schoolCode, personeelToken: p.personeelToken } };
  });
  const brief = async (c, s) => ({ naar: (await ontvanger(c, s)).adres, onderwerp: naam('Overleg'), tekst: 'Om vier uur?' });
  zet(P + 'mail/stuur', 'juf', brief);
  uit[SCH + P + 'mail/lees'] = maak(async (c) => {
    const s = await school(c), b = await brief(c, s), { deur: box } = await ontvanger(c, s);
    await op(c, P + 'mail/stuur', { ...s.juf.deur, ...b });
    return { ...box, id: moet(metTekst(await op(c, 'personeel/mail/inbox', box), b.onderwerp), 'de brief in de bus').id };
  });

  /* ---- hr ---- */
  const wie = s => ({ personeelId: s.juf.id });
  const WEG = { soort: 'verlof', van: dag(10), tot: dag(11), toelichting: 'verhuizing' };
  const GESPREK = { besproken: 'Het gaat goed in de klas.', afspraken: 'In mei weer.', op: dag(0) };
  zet('hr/mijn', 'juf');
  zet('hr/uren', 'juf', async () => ({ uren: 2, datum: dag(0), wat: 'nakijken' }));
  zet('hr/afwezig', 'juf', async () => WEG);
  zet('hr/verlof/besluit', 'dir', async (c, s) => ({ ...wie(s), verlofId: (await op(c, 'hr/afwezig', { ...s.juf.deur, ...WEG })).verlof.id, besluit: 'toegekend', reden: 'akkoord' }));
  zet('hr/dossier', 'dir', async (c, s) => ({ ...wie(s), ...REDEN }));
  zet('hr/zet', 'dir', async (c, s) => ({ ...wie(s), contract: { uren: 32, soort: 'vast' }, ...REDEN }));
  zet('hr/gesprek', 'dir', async (c, s) => ({ ...wie(s), ...GESPREK }));
  zet('hr/gesprek/reactie', 'juf', async (c, s) => ({ gesprekId: (await op(c, 'hr/gesprek', { ...s.dir, ...wie(s), ...GESPREK })).gesprek.id, reactie: 'Dat herken ik.' }));

  /* ---- de leerling ---- */
  const nieuwKind = async (c, s) => ({ leerlingId: moet((await op(c, 'leerling/aanmeld', { ...s.dir, naam: naam('Iris'), geboren: '2016-03-02' })).leerling, 'de leerling').id });
  const mijn = s => ({ leerlingId: s.leerlingId });
  zet('leerling/lijst', 'dir');
  zet('leerling/besluit', 'dir', async (c, s) => ({ ...(await nieuwKind(c, s)), besluit: 'wachtlijst', reden: 'de klas is vol' }));
  zet('leerling/uitschrijf', 'dir', async (c, s) => {
    const l = await nieuwKind(c, s);
    await op(c, 'leerling/besluit', { ...s.dir, ...l, besluit: 'plaatsen', klasCode: s.klasCode });
    return { ...l, reden: 'verhuisd' };
  });
  zet('dossier', 'dir', async (c, s) => ({ ...mijn(s), ...REDEN }));
  zet('document/voeg', 'dir', async (c, s) => ({ ...mijn(s), soort: 'diploma', titel: 'Zwemdiploma', nummer: 'P-1', instelling: 'Het zwembad' }));
  zet('zorg/sessie', 'dir', async (c, s) => ({ ...mijn(s), wat: 'Leesbegeleiding', vak: 'taal', minuten: 30 }));
  zet('zorg/deel', 'dir', async (c, s) => ({ ...mijn(s), personeelId: (await erbij(c, s, 'extern')).id }));

  /* ---- aanwezigheid en verlof ---- */
  let uur = 0;
  const VERLOF = { van: dag(20), tot: dag(21), reden: 'bruiloft', soort: 'bijzonder' };
  zet('aanwezigheid/zet', 'dir', async (c, s) => ({ klasCode: s.klasCode, datum: dag(0), uur: 1 + (uur++ % 8), vak: 'rekenen', regels: [{ leerling: s.sleutel, stand: 'aanwezig' }] }));
  zet('verlof/aanvraag', 'ouder', async (c, s) => ({ profielId: s.profielId, ...VERLOF }));
  zet('verlof/besluit', 'dir', async (c, s) => ({ verlofId: (await op(c, 'verlof/aanvraag', { ...s.ouder, profielId: s.profielId, ...VERLOF })).verlof.id, besluit: 'toegekend', reden: 'akkoord' }));

  /* ---- naar een andere school, en naar een nieuw jaar ---- */
  const pakket = async (c, s) => ({ ...(await nieuwKind(c, s)), naarSchool: s.buur.schoolCode, door: 'Juf Proef', doel: 'overstap', toestemmingDoor: 'Ouder Proef', toestemmingVelden: [] });
  zet('overdracht/inlezen', 'dir', async () => ({ standaard: 'oso', velden: { groepscode: '3A', naam: naam('Iris') } }));
  zet('overdracht/klaarzetten', 'dir', pakket);
  uit[SCH + 'overdracht/ophalen'] = maak(async (c) => {
    const s = await school(c), d = await op(c, 'overdracht/klaarzetten', { ...s.dir, ...(await pakket(c, s)) });
    return { ...s.buur, code: d.code, vanSchool: s.dir.schoolCode };
  });
  /* Een eigen klas: bevorderen verplaatst leerlingen, en de proefklas moet blijven. */
  const pad = async (c, s) => {
    const klas = async n => (await op(c, 'leraar/klas/maak', { ...s.juf.deur, naam: naam(n) })).code;
    const van = await klas('5A'), naar = await klas('6A');
    await op(c, 'leerling/besluit', { ...s.dir, ...(await nieuwKind(c, s)), besluit: 'plaatsen', klasCode: van });
    return { paden: [{ van, naar }] };
  };
  zet('schooljaar/voorstel', 'dir', pad);
  zet('schooljaar/voer-uit', 'dir', async (c, s) => ({ voorstelId: moet((await op(c, 'schooljaar/voorstel', { ...s.dir, ...(await pad(c, s)) })).voorstelId, 'het voorstel'), bevestig: 'OVERGANG' }));
  return uit;
};
