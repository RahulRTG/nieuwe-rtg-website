/* De idemproef in de klas: lesmodules, inleveropdrachten en de aanpassing bij
   een toets. Hoort bij ./idemwereld.js (VOORZIENINGEN).

   Deze routes vragen een klas met LEERLINGEN erin, en de gedeelde wereld heeft
   alleen de sleutel van de ouder. Een ouder levert niets in, dus gaf elke
   leerlingroute terecht 403. Hier staat daarom een gezin met drie kinderen in de
   proefklas: drie, omdat klasgenoten elkaars werk pas vanaf drie inzendingen
   lezen. Alles gaat langs de gewone routes.

   Elke route krijgt een VERS onderwerp. Sluiten, weggooien en verdelen kunnen
   maar een keer, en een gedeeld onderwerp zou de volgende route laten meten dat
   het al op was. */
'use strict';
const F = '/api/foundation';
let teller = 0;
const vers = (wat) => 'Proef ' + wat + ' ' + Date.now().toString(36) + '-' + (++teller);

function maakVoorzieningen() {
  let klas = null;     // de drie kinderen, een keer per ronde
  let groep3 = null;   // de klas met een leerjaar, ook een keer

  /* Een oproep die mislukt, zegt welke en waarom; de proef legt dat als reden
     vast in plaats van een route stil ongemeten te laten. */
  const roep = async (post, pad, lijf) => {
    const r = await post(F + pad, Object.assign({ idem: vers('sleutel') }, lijf));
    if (!(r.status >= 200 && r.status < 300)) throw new Error(pad + ' gaf ' + r.status + ' ' + ((r.data && r.data.error) || ''));
    return r.data;
  };

  /* Een keer proberen en de uitkomst onthouden, ook een mislukking: elke nieuwe
     poging telt mee bij de rem op gezin/maak, en die remt dan andere routes af. */
  const leerlingen = (post, w) => (klas = klas || maakLeerlingen(post, w));
  async function maakLeerlingen(post, w) {
    const uit = [];
    // een gezin met drie kinderen: aanmaken zit achter een rem per adres
    const g = await roep(post, '/gezin/maak', { gezinsnaam: 'Proefklas', naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true });
    for (const [naam, pin] of [['Proefkind een', '2461'], ['Proefkind twee', '2462'], ['Proefkind drie', '2463']]) {
      const p = (await roep(post, '/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'kind', groep: 'kind', geboortedatum: '2016-05-05', pin })).profiel;
      const token = (await roep(post, '/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id, pin })).token;
      const kind = { code: g.code, token, klasCode: w.klasCode, sleutel: g.code + ':' + p.id };
      await roep(post, '/school/koppel', kind);
      uit.push(kind);
    }
    return uit;
  }

  const vak = (stappen) => async ({ post, w }) => {
    if (!w.klasCode || !w.personeelToken) return { fout: 'geen klas in de wereld' };
    const leraar = { klasCode: w.klasCode, personeelToken: w.personeelToken };
    try { return await stappen({ w, leraar, kinderen: () => leerlingen(post, w), roep: (pad, lijf) => roep(post, pad, lijf) }); }
    catch (e) { return { fout: e.message }; }
  };
  const opdracht = async ({ roep: r, leraar }) => (await r('/school/opdracht/maak', Object.assign({ titel: vers('opdracht'), uitleg: 'Schrijf iets.' }, leraar))).opdracht.id;
  const module = async ({ roep: r, leraar }) => (await r('/school/module/maak', Object.assign({ titel: vers('les'), zichtbaar: true,
    stukken: [{ soort: 'uitleg', titel: 'Lees dit', tekst: 'Een korte uitleg.' }] }, leraar))).module;
  const concept = async ({ roep: r, leraar }) => (await r('/school/module/maak', Object.assign({ titel: vers('les'),
    stukken: [{ soort: 'uitleg', titel: 'Lees dit', tekst: 'Een korte uitleg.' }] }, leraar))).module;
  const oefening = async (x, extra) => (await x.roep('/school/oefenbedrijf/maak', Object.assign({ titel: vers('bedrijf'), soort: 'webwinkel', weken: 2 }, extra, x.leraar))).oefening.id;
  const KEUZE = { prijs: 2420, inkoop: 10, uren: 5, reclame: 'geen', waarom: 'Voorzichtig beginnen.' };
  /* Hoe ver het bedrijf is: 0 begonnen, 1 een week gespeeld, 2 het geld op, 3 alle weken klaar. */
  const zaakje = async (x, ver) => {
    const oefeningId = await oefening(x, ver === 2 ? { startCenten: 50000 } : {}), kind = (await x.kinderen())[0];
    const wie = Object.assign({ oefeningId }, kind);
    let o = (await x.roep('/school/oefenbedrijf/begin', Object.assign({ naam: 'Proefzaak' }, wie))).oefening;
    for (let week = 1; week <= (ver === 3 ? 2 : ver ? 1 : 0); week++) {
      await x.roep('/school/oefenbedrijf/week', Object.assign({ week }, KEUZE, ver === 2 ? { inkoop: 0, uren: 17 } : {}, wie));
      if (ver > 1) o = (await x.roep('/school/oefenbedrijf/reken', Object.assign({ week, toon: true }, wie))).oefening;
    }
    const lijst = (await x.roep('/school/oefenbedrijf/lijst', x.leraar)).oefeningen.find(q => q.id === oefeningId);
    return { oefeningId, kind, bedrijfId: lijst.bedrijven[0].id, stand: o.bedrijf.stand.fase };
  };
  const ingeleverd = async (x) => {
    const opdrachtId = await opdracht(x), kinderen = await x.kinderen();
    for (const k of kinderen) await x.roep('/school/opdracht/inleveren', Object.assign({ opdrachtId, tekst: 'Werk van ' + k.sleutel }, k));
    return { opdrachtId, kinderen };
  };
  const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  // een Word-bestand van een alinea, gemaakt met de schrijver van RTG Office
  const OPNAME = 'data:audio/webm;base64,' + Buffer.from('1a45dfa380185380678a1654ae6b85ae83838102', 'hex').toString('base64'); // het kleinste geluidsspoor dat de keuring herkent
  const VRAGEN = 'data:text/xml;base64,' + Buffer.from('<quiz><question type="shortanswer"><questiontext><text>2 + 2 =</text></questiontext><answer fraction="100"><text>4</text></answer></question></quiz>').toString('base64');
  const WORD = 'data:application/zip;base64,' + require('../../server/kern/office/zip').pak({
    'word/document.xml': '<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Een korte uitleg.</w:t></w:r></w:p></w:body></w:document>' }).toString('base64');
  const bijlage = async (x) => {
    const kind = (await x.kinderen())[0];
    const { opdracht: o } = await x.roep('/school/opdracht/maak', Object.assign({ titel: vers('opdracht'), uitleg: 'Maak een foto.', magBijlagen: true }, x.leraar));
    const b = (await x.roep('/school/opdracht/bijlage/kies', Object.assign({ opdrachtId: o.id, dataUrl: FOTO }, kind))).bijlage;
    await x.roep('/school/opdracht/inleveren', Object.assign({ opdrachtId: o.id, tekst: '', bijlagen: [b.id] }, kind));
    return { kind, over: { opdrachtId: o.id, bijlageId: b.id } };
  };
  const vanKind = vak(async (x) => { const b = await bijlage(x); return Object.assign(b.over, b.kind); });
  const vanLeraar = vak(async (x) => (await bijlage(x)).over);
  // een leerlijn van de school met een les erin; `vast` geeft een vastgestelde
  const lijn = async (x, vast) => {
    const wie = { schoolCode: x.w.schoolCode, personeelToken: x.w.personeelToken }, m = await concept(x);
    const l = (await x.roep('/school/leerlijn/zet', Object.assign({ naam: vers('leerlijn'), blokken: [{ titel: 'Blok 1' }] }, wie))).leerlijn;
    const over = Object.assign({ leerlijnId: l.id, blokId: l.opzet.blokken[0].id, moduleId: m.id }, wie, x.leraar);
    if (vast === null) return over;
    const na = (await x.roep('/school/leerlijn/les', over)).leerlijn;
    const besluit = { schoolCode: x.w.schoolCode, beheerToken: x.w.schoolBeheerToken, leerlijnId: l.id, naar: 'vastgesteld', rev: na.rev };
    if (vast) await x.roep('/school/leerlijn/stand', besluit);
    return { over, besluit };
  };
  const verdeeld = async (x) => {
    const v = await ingeleverd(x);
    await x.roep('/school/opdracht/peer-verdeel', Object.assign({ opdrachtId: v.opdrachtId }, x.leraar));
    return v;
  };

  // een opdracht waar gereageerd mag worden, met zo nodig een reactie erbij
  const metReactie = async (x, stuur) => {
    const opdrachtId = await opdracht(x), kind = (await x.kinderen())[0];
    await x.roep('/school/opdracht/reacties-zet', Object.assign({ opdrachtId, aan: true }, x.leraar));
    if (!stuur) return { opdrachtId, kind };
    await x.roep('/school/opdracht/reactie', Object.assign({ opdrachtId, tekst: vers('reactie') }, kind));
    const o = (await x.roep('/school/opdracht/mijn', kind)).opdrachten.find(q => q.id === opdrachtId);
    return { opdrachtId, kind, reactieId: o.reacties.mijn[0].id };
  };
  const metLeerjaar = async (x) => ({ klasCode: groep3 = groep3 || (await x.roep('/school/leraar/klas/maak',
    { schoolCode: x.w.schoolCode, personeelToken: x.w.personeelToken, naam: vers('groep 3'), trap: 'po', fase: 'po-g3' })).code });

  const p = (naam) => F + '/school/' + naam;
  return {
    [p('opdracht/maak')]: vak(async () => ({ titel: vers('opdracht'), uitleg: 'Schrijf iets.' })),
    [p('opdracht/uitstel')]: vak(async (x) => ({ opdrachtId: await opdracht(x), leerling: (await x.kinderen())[0].sleutel, deadline: '2099-01-01' })),
    [p('opdracht/sluit')]: vak(async (x) => ({ opdrachtId: await opdracht(x) })),
    [p('opdracht/inleveren')]: vak(async (x) => Object.assign({ opdrachtId: await opdracht(x), tekst: 'Mijn werk.' }, (await x.kinderen())[0])),
    [p('opdracht/bijlage/kies')]: vak(async (x) => Object.assign({ dataUrl: FOTO, opdrachtId: (await x.roep('/school/opdracht/maak',
      Object.assign({ titel: vers('opdracht'), uitleg: 'Maak een foto.', magBijlagen: true }, x.leraar))).opdracht.id }, (await x.kinderen())[0])),
    [p('directie/bijlagetermijn')]: vak(async (x) => ({ schoolCode: x.w.schoolCode, beheerToken: x.w.schoolBeheerToken, dagen: 365 })),
    [p('watals')]: vak(async (x) => ({ schoolCode: x.w.schoolCode, beheerToken: x.w.schoolBeheerToken, soort: 'leerlingen', procent: 10 })),
    [p('opdracht/bijlage/weg')]: vanKind,
    [p('opdracht/bijlage/toon')]: vanKind,
    [p('opdracht/bijlage/wis')]: vanLeraar,
    [p('opdracht/bijlage/lees')]: vanLeraar,
    [p('opdracht/feedback-opname')]: vak(async (x) => {
      const { opdrachtId } = await ingeleverd(x);
      const o = (await x.roep('/school/opdracht/lijst', x.leraar)).opdrachten.find(q => q.id === opdrachtId);
      return { opdrachtId, inzendingId: o.inzendingen[0].id, over: 'Ik zeg dat het goed is.', dataUrl: OPNAME };
    }),
    [p('opdracht/beoordeel')]: vak(async (x) => {
      const { opdrachtId } = await ingeleverd(x);
      const o = (await x.roep('/school/opdracht/lijst', x.leraar)).opdrachten.find(q => q.id === opdrachtId);
      return { opdrachtId, inzendingId: o.inzendingen[0].id, cijfer: 7, feedback: 'Goed gedaan.' };
    }),
    [p('opdracht/peer-verdeel')]: vak(async (x) => ({ opdrachtId: (await ingeleverd(x)).opdrachtId, aantal: 1 })),
    [p('opdracht/peer-vrijgeven')]: vak(async (x) => ({ opdrachtId: (await verdeeld(x)).opdrachtId, gelezen: true })),
    [p('opdracht/peer-geef')]: vak(async (x) => {
      const { opdrachtId, kinderen } = await verdeeld(x);
      const o = (await x.roep('/school/opdracht/mijn', kinderen[0])).opdrachten.find(q => q.id === opdrachtId);
      return Object.assign({ opdrachtId, peerId: o.teLezen[0].id, sterk: 'Duidelijk.', tip: 'Noem je bron.' }, kinderen[0]);
    }),
    [p('module/maak')]: vak(async () => ({ titel: vers('les'), stukken: [{ soort: 'uitleg', titel: 'Lees dit', tekst: 'Een korte uitleg.' }] })),
    [p('invoer/lees')]: vak(async () => ({ naam: 'les.docx', dataUrl: WORD })),
    [p('invoer/neem')]: vak(async () => ({ modules: [{ titel: vers('les'), stukken: [{ soort: 'uitleg', titel: 'Lees dit', tekst: 'Een korte uitleg.' }] }],
      gebruik: { grond: 'eigen-werk', houder: 'Juf Vos' } })),
    [p('tekst/lijst')]: vak(async () => ({})),
    [p('opdracht/reacties')]: vak(async (x) => { await metReactie(x, true); return {}; }),
    [p('opdracht/reacties-zet')]: vak(async (x) => ({ opdrachtId: await opdracht(x), aan: true })),
    [p('opdracht/reactie-besluit')]: vak(async (x) => { const r = await metReactie(x, true); return { opdrachtId: r.opdrachtId, reactieId: r.reactieId, besluit: 'door' }; }),
    [p('opdracht/reactie')]: vak(async (x) => { const r = await metReactie(x); return Object.assign({ opdrachtId: r.opdrachtId, tekst: vers('reactie') }, r.kind); }),
    [p('opdracht/reactie-terug')]: vak(async (x) => { const r = await metReactie(x, true); return Object.assign({ opdrachtId: r.opdrachtId, reactieId: r.reactieId }, r.kind); }),
    [p('ai-concept')]: vak(async () => ({ wat: 'les', doel: 'rekenen.g3.optellen-tot-20' })),
    [p('vraag/bewaar')]: vak(async () => ({ vragen: [{ doel: 'rekenen.g3.optellen-tot-20', vraag: vers('vraag'), antwoord: '4' }] })),
    [p('vraag/lees')]: vak(async () => ({ dataUrl: VRAGEN })),
    [p('vraag/deel')]: vak(async (x) => {
      await x.roep('/school/vraag/bewaar', Object.assign({ vragen: [{ doel: 'rekenen.g3.optellen-tot-20', vraag: vers('vraag'), antwoord: '4' }] }, x.leraar));
      const l = (await x.roep('/school/vraag/lijst', x.leraar)).vragen; return { vraagIds: [l[l.length - 1].id], gedeeld: true };
    }),
    [p('vraag/weg')]: vak(async (x) => {
      await x.roep('/school/vraag/bewaar', Object.assign({ vragen: [{ doel: 'rekenen.g3.optellen-tot-20', vraag: vers('vraag'), antwoord: '4' }] }, x.leraar));
      const l = (await x.roep('/school/vraag/lijst', x.leraar)).vragen; return { vraagId: l[l.length - 1].id };
    }),
    [p('module/zet')]: vak(async (x) => { const m = await module(x); return { moduleId: m.id, titel: vers('les'), zichtbaar: true, stukken: m.stukken }; }),
    [p('module/meelees-vraag')]: vak(async (x) => ({ moduleId: (await concept(x)).id })),
    [p('module/meelees-oordeel')]: vak(async (x) => {
      if (!x.w.collegaToken) throw new Error('geen tweede leraar in de wereld');
      const m = await concept(x), wie = { schoolCode: x.w.schoolCode, personeelToken: x.w.collegaToken };
      await x.roep('/school/module/meelees-vraag', Object.assign({ moduleId: m.id }, x.leraar));
      const l = (await x.roep('/school/module/meelees-lijst', wie)).modules.find(q => q.moduleId === m.id);
      return Object.assign({ klasCode: l.klasCode, moduleId: l.moduleId, merk: l.merk, akkoord: true }, wie);
    }),
    [p('directie/meelezen')]: vak(async (x) => ({ schoolCode: x.w.schoolCode, beheerToken: x.w.schoolBeheerToken, verplicht: false })),
    [p('leerlijn/zet')]: vak(async (x) => ({ schoolCode: x.w.schoolCode, personeelToken: x.w.personeelToken, naam: vers('leerlijn'), soort: 'leerlijn', blokken: [{ titel: 'Blok 1' }] })),
    [p('leerlijn/les')]: vak((x) => lijn(x, null)),
    [p('leerlijn/stand')]: vak(async (x) => (await lijn(x, false)).besluit),
    [p('leerlijn/start')]: vak(async (x) => ({ leerlijnId: (await lijn(x, true)).over.leerlijnId, klasCode: (await metLeerjaar(x)).klasCode })),
    [p('leerlijn/open')]: vak(async (x) => (await lijn(x, false)).over),
    [p('module/weg')]: vak(async (x) => ({ moduleId: (await module(x)).id })),
    [p('module/kopieer')]: vak(async (x) => ({ moduleId: (await module(x)).id, vanKlas: x.w.klasCode })),
    [p('module/stuk-af')]: vak(async (x) => { const m = await module(x); return Object.assign({ moduleId: m.id, stukId: m.stukken[0].id, af: true }, (await x.kinderen())[0]); }),
    [p('module/casus')]: vak(async (x) => {
      const m = (await x.roep('/school/module/maak', Object.assign({ titel: vers('casus'), zichtbaar: true, stukken: [{ soort: 'casus', titel: 'Aan de balie', casus: { begin: 'Er komt iemand binnen.',
        stappen: [{ vraag: 'Wat doe je?', keuzes: [{ tekst: 'Groeten', gevolg: 'Zij groet terug.', goed: true }, { tekst: 'Niets', gevolg: 'Zij loopt weg.' }] }] } }] }, x.leraar))).module;
      return Object.assign({ moduleId: m.id, stukId: m.stukken[0].id, keuzes: [0] }, (await x.kinderen())[0]);
    }),
    // het oefenbedrijf: elke route een verse oefening
    [p('oefenbedrijf/maak')]: vak(async () => ({ titel: vers('bedrijf'), soort: 'webwinkel', weken: 3 })),
    [p('oefenbedrijf/lijst')]: vak(async () => ({})),
    [p('oefenbedrijf/stel')]: vak(async (x) => ({ oefeningId: await oefening(x), open: 2, status: 'open' })),
    [p('oefenbedrijf/weg')]: vak(async (x) => ({ oefeningId: await oefening(x) })),
    [p('oefenbedrijf/bedrijf')]: vak(async (x) => { const b = await zaakje(x, 0); return { oefeningId: b.oefeningId, bedrijfId: b.bedrijfId }; }),
    [p('oefenbedrijf/leen')]: vak(async (x) => { const b = await zaakje(x, 2); return { oefeningId: b.oefeningId, bedrijfId: b.bedrijfId, centen: 200000 }; }),
    [p('oefenbedrijf/mijn')]: vak(async (x) => (await x.kinderen())[0]),
    [p('oefenbedrijf/begin')]: vak(async (x) => Object.assign({ oefeningId: await oefening(x), naam: 'Proefzaak' }, (await x.kinderen())[0])),
    [p('oefenbedrijf/week')]: vak(async (x) => { const b = await zaakje(x, 0); return Object.assign({ oefeningId: b.oefeningId, week: 1 }, KEUZE, b.kind); }),
    [p('oefenbedrijf/reken')]: vak(async (x) => { const b = await zaakje(x, 1); return Object.assign({ oefeningId: b.oefeningId, week: 1, toon: true }, b.kind); }),
    [p('oefenbedrijf/terugblik')]: vak(async (x) => { const b = await zaakje(x, 3); return Object.assign({ oefeningId: b.oefeningId, tekst: 'Volgende keer koop ik minder in.' }, b.kind); }),
    [p('toets/aanpassing')]: vak(async (x) => {
      const t = (await x.roep('/school/toets/maak', Object.assign({ soort: 'so', naam: vers('toets'), doelen: ['rekenen.g3.optellen-tot-20'], perDoel: 2, minuten: 10 }, x.leraar))).toets;
      return { toetsId: t.id, leerling: (await x.kinderen())[0].sleutel, extraMinuten: 5 };
    }),
    // de leesroutes die een sessie of een onderwerp nodig hebben
    [p('opdracht/mijn')]: vak(async (x) => (await x.kinderen())[0]),
    [p('module/mijn')]: vak(async (x) => (await x.kinderen())[0]),
    [p('opdracht/inzending')]: vak(async (x) => {
      const { opdrachtId } = await ingeleverd(x);
      const o = (await x.roep('/school/opdracht/lijst', x.leraar)).opdrachten.find(q => q.id === opdrachtId);
      return { opdrachtId, inzendingId: o.inzendingen[0].id };
    }),
    // het leerplan vraagt een klas met een leerjaar; die heeft de gedeelde wereld niet
    [p('leerplan/keur')]: vak(metLeerjaar),
    [p('leerplan/officieel')]: vak(metLeerjaar),
    [p('leerplan/raakt')]: vak(async (x) => Object.assign({ doel: 'rekenen.g3.optellen-tot-20' }, await metLeerjaar(x))),
    [p('leerplan/school')]: vak(async (x) => { await metLeerjaar(x); return {}; })
  };
}
module.exports = { schoolles: maakVoorzieningen() };
