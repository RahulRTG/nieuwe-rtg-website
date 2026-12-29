/* LEZEN ZONDER SCHEPPEN -- de tegenproef van een hele klasse.

   scripts/lib/eigencollectie.js kent twee deuren naar de eigen opslag van een
   domein: bak() maakt de collectie aan als hij er nog niet is, kijk() geeft een
   bevroren lege terug zonder iets te scheppen. Wie een weigering (400/403/404)
   achter een bak() zet, laat meubilair achter dat de aanvrager nooit had mogen
   maken: db.data groeit door verzoeken die NIETS mochten. Op openbare routes is
   dat door een vreemde te sturen.

   Een bestand met een blok per module: de vorm is per module identiek (roep
   het weigerpad aan op een verse db en eis dat de collectie er daarna niet
   staat). Elk blok draait in het geheugen: geen server, geen db.json.

   Elk blok draagt ook de TEGENPROEF: het schrijfpad moet heel blijven. Wie een
   bak() te breed omzet, laat een net weggeschreven waarde in een vluchtig
   object verdwijnen -- en dat is erger dan het gebrek dat hier gerepareerd
   wordt, want het antwoord zegt dan nog steeds "gelukt".

   Draai los: node --test test/leeszonderscheppen.test.js */
process.env.RTG_MAGNAAT_TEST = '1';   // deze toets rekent op de voorbeeldwereld
const test = require('node:test');
const assert = require('node:assert/strict');

const heeft = (db, naam) => Object.prototype.hasOwnProperty.call(db.data, naam);
const geenMeubilair = (db, naam, wat) =>
  assert.equal(heeft(db, naam), false, wat + ' laat geen lege ' + naam + ' achter');

/* ------------------------------------------------------------------ algpin */
test('algpin: een pin opzoeken die er niet is, schept geen collectie', async () => {
  const { maakAlgPin } = require('../server/kern/algpin');
  const db = { data: {}, writable: true };
  const k = maakAlgPin({
    db, save: () => {}, crypto: require('node:crypto'),
    slot: { dicht: () => false, fout: () => {}, goed: () => {} },
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'json', db, save() {} }),
  });

  assert.equal(k.pinInfo('lid-1').gezet, false);
  geenMeubilair(db, 'algPin', 'pinInfo op een onbekend lid');

  const herstel = await k.pinHerstelZet('onzin', '1234');
  assert.equal(herstel.status, 400);
  geenMeubilair(db, 'algPinHerstel', 'een verlopen herstellink');

  assert.equal((await k.pinCheck('lid-1', '1234')).gezet, false);
  geenMeubilair(db, 'algPin', 'pinCheck zonder gezette pin');

  /* TEGENPROEF: het schrijfpad blijft heel. Wie rij() in zijn geheel omzet,
     krijgt hier {ok:true} terwijl er niets is bewaard. */
  assert.equal((await k.pinZet('lid-1', { pin: '2468' })).ok, true);
  assert.ok(db.data.algPin['lid-1'], 'de gezette pin staat echt in db.data');
  assert.equal((await k.pinCheck('lid-1', '2468')).ok, true);
  assert.equal((await k.pinCheck('lid-1', '1357')).status, 401);
});

/* ----------------------------------------------------------- beroepenbieb */
test('beroepenbieb: een app verwijderen die er niet staat, schept geen rij', () => {
  const { maakBeroepenBieb } = require('../server/kern/beroepenbieb');
  const db = { data: {} };
  let bewaard = 0;
  const { beroepenbieb } = maakBeroepenBieb({ db, save: () => { bewaard++; } });

  assert.equal(beroepenbieb.verwijder('handle-1', 'techniek-0').status, 404);
  geenMeubilair(db, 'beroepenInstallaties', 'een 404 op verwijder');
  assert.equal(bewaard, 0, 'en bewaart niets');

  assert.deepEqual(beroepenbieb.mijnApps('handle-1'), []);
  geenMeubilair(db, 'beroepenInstallaties', 'mijnApps op een leeg lid');

  /* TEGENPROEF: installeren schrijft nog in de echte rij, en verwijderen
     landt op diezelfde rij en niet op een vluchtige kopie. */
  assert.ok(beroepenbieb.installeer('handle-1', 'techniek-lasser').ok);
  assert.equal(beroepenbieb.mijnApps('handle-1').length, 1);
  assert.equal(beroepenbieb.verwijder('handle-1', 'techniek-lasser').aantal, 0);
  assert.deepEqual(db.data.beroepenInstallaties['handle-1'], []);
});

/* ------------------------------------------------------- commercie/voornemen */
test('voornemen: een onbekend voornemen staken schept geen lijst', () => {
  const { maakVoornemens } = require('../server/kern/commercie/voornemen');
  const db = { data: {} };
  const V = maakVoornemens({ db, save: () => {} });

  assert.equal(V.staak('VN-BESTAAT-NIET', 'toets').status, 404);
  geenMeubilair(db, 'voornemens', 'een 404 op staak');
  assert.equal(V.keur('VN-BESTAAT-NIET', {}).status, 404);
  geenMeubilair(db, 'voornemens', 'een 404 op keur');

  /* TEGENPROEF: een voornemen dat wel wordt aangemaakt, is daarna vindbaar
     -- de lezer geeft de ECHTE lijst zodra hij bestaat. */
  const gemaakt = V.stelOp({ actor: 'toets', handeling: 'toets.tegenproef',
    doel: 'een tegenproef', stappen: [{ wat: 'een tegenproef draaien', centen: 0 }] });
  assert.ok(gemaakt.voornemen, 'het voornemen is opgesteld: ' + (gemaakt.error || ''));
  assert.equal(V.staak(gemaakt.voornemen.id, 'toets').ok, true);
  assert.equal(db.data.voornemens[0].stand, 'GESTAAKT', 'de stand staat in db.data');
});

/* ---------------------------------------------------------------- care/zaak */
test('care: een onbekende pakketboeking betalen schept geen catalogus', async () => {
  const maakZaak = require('../server/kern/care/zaak.js');
  const db = { data: {} };
  const { carePakketBetaal } = maakZaak({
    db, save: () => {}, crypto: require('node:crypto'),
    nu: () => new Date().toISOString(), notify: () => {},
    betaalZaak: async () => ({ ok: true, boeking: 'bevestigd' }),
  });

  assert.equal((await carePakketBetaal({ key: 'k1' }, 'RTG-P-BESTAATNIET')).status, 404);
  geenMeubilair(db, 'carePakketBoekingen', 'een 404 op carePakketBetaal');
  geenMeubilair(db, 'carePakketten', 'een 404 op carePakketBetaal');

  /* TEGENPROEF: bestaat de boeking wel, dan schrijft de betaling in de ECHTE
     lijst -- de lezer levert geen vluchtige kopie op. */
  db.data.carePakketBoekingen = [{
    ref: 'R1', key: 'k1', paid: false, at: new Date().toISOString(), prijs: 995,
    naam: 'Herstel & Ontspan', nachten: 2, hotelNaam: 'Aguamarina', datum: '2026-09-07',
    tijd: '11:00', careRef: 'C1',
    // De prijsverdeling is al besloten; alleen bevestigde providerantwoorden betalen.
    verdeling: { zorgCode: 'ZORG', hotelCode: 'HOTEL', zorgCenten: 13500, hotelCenten: 86000 },
  }];
  assert.equal((await carePakketBetaal({ key: 'k1' }, 'R1')).ok, true);
  assert.equal(db.data.carePakketBoekingen[0].paid, true, 'de betaling staat in db.data');
  assert.equal((await carePakketBetaal({ key: 'k1' }, 'R1')).status, 409);
});

/* ------------------------------------------------------ fiscaal/btwaangifte */
test('btwaangifte: een aangifte indienen die niet bestaat, schept geen register', () => {
  const { maakBtwAangifte } = require('../server/kern/fiscaal/btwaangifte');
  const db = { data: { facturen: [] } };
  let bewaard = 0;
  const { btwAangifte } = maakBtwAangifte({
    db, save: () => { bewaard++; }, crypto: require('node:crypto'),
    nu: () => '2026-11-09T12:00:00.000Z',
  });

  assert.equal(btwAangifte.dienIn('btw_bestaatniet', 'Beheer', 'ABCD1234').status, 404);
  geenMeubilair(db, 'btwAangiftes', 'een 404 op dienIn');
  assert.deepEqual(btwAangifte.vanZaak('SAL'), []);
  geenMeubilair(db, 'btwAangiftes', 'vanZaak op een zaak zonder aangiftes');
  assert.equal(bewaard, 0);

  /* TEGENPROEF -- de belangrijkste van dit blok: een aangifte die WEL wordt
     gemaakt, moet in db.data landen. Deze regel zakt zodra iemand ook het
     schrijfpad op kijk() zet. */
  db.data.facturen = [{
    id: 'f1', nummer: '2026-001', code: 'SAL', datum: '2026-08-14', status: 'betaald',
    verkoper: { code: 'SAL', land: 'NL' }, klant: { naam: 'Klant' },
    regels: [{ omschrijving: 'werk', incl: 121, btw: 21 }],
    subtotaal: 100, btwBedrag: 21, totaal: 121,
  }];
  const g = btwAangifte.maak({ code: 'SAL', name: 'Sal', settings: { land: 'NL' } }, '2026K3', 'Beheer');
  assert.ok(g.ok, 'de aangifte is gemaakt: ' + (g.error || ''));
  assert.equal(db.data.btwAangiftes.length, 1, 'de aangifte staat in db.data');
});

/* --------------------------------------------------- fiscaal/gateway/index */
test('gateway: een zending opzoeken die niet bestaat, schept geen collectie', async () => {
  const { maakGateway } = require('../server/kern/fiscaal/gateway');
  const db = { data: {} };
  const { gateway } = maakGateway({
    db, save: () => {}, crypto: require('node:crypto'), nu: () => '2026-10-05T09:00:00.000Z',
    mandaat: { geldt: () => ({ ok: false, reden: 'geen mandaat' }) }, kanalen: {},
  });

  assert.equal(gateway.controleer('zdg_bestaatniet').status, 404);
  geenMeubilair(db, 'gatewayZendingen', 'een 404 op controleer');
  assert.deepEqual(gateway.vanZaak('KIKUNOI'), []);
  geenMeubilair(db, 'gatewayZendingen', 'vanZaak op een zaak zonder zendingen');
  assert.equal((await gateway.biedAan('zdg_x', 'Beheer')).status, 404);
  assert.equal(gateway.trekIn('zdg_x', 'Beheer', 'reden').status, 404);
  geenMeubilair(db, 'gatewayZendingen', 'een 404 op biedAan en trekIn');
});

/* -------------------------------------------------- fiscaal/gateway/mandaat */
test('mandaat: een mandaat opvragen dat er niet is, schept geen collectie', () => {
  const { maakMandaat } = require('../server/kern/fiscaal/gateway/mandaat');
  const db = { data: {} };
  const { mandaat } = maakMandaat({ db, save: () => {}, nu: () => '2026-10-05T09:00:00.000Z' });

  assert.equal(mandaat.trekIn('mnd_X_btw_2026-01-01', 'R. Sardjoe').status, 404);
  geenMeubilair(db, 'gatewayMandaten', 'een 404 op trekIn');
  assert.equal(mandaat.geldt('KIKUNOI', 'btw').ok, false);
  geenMeubilair(db, 'gatewayMandaten', 'een mandaatvraag die nee zegt');
  assert.equal(mandaat.vanZaak('KIKUNOI').length, 0);
  geenMeubilair(db, 'gatewayMandaten', 'vanZaak zonder mandaten');

  /* TEGENPROEF: verlenen schrijft wel, en intrekken landt daarna op de ECHTE
     rij -- zonder deze regel zou het blok ook slagen als er niets meer werkt. */
  /* `geverEffectief` is verplicht sinds de versmalling (kern/namens/versmalling.js):
     wie niet opgeeft wat deze gever zelf mag verlenen, krijgt geen mandaat maar
     een verklaarde weigering. Deze opstelling speelt de route na en geeft dus op
     wat een manager van de zaak mag. Zonder die regel zakt deze tegenproef, en
     dat is de bedoeling -- het is een aanroepcontract en geen detail. */
  const v = mandaat.verleen({ code: 'KIKUNOI', soort: 'btw', van: '2026-01-01', doorNaam: 'R. Sardjoe',
    geverEffectief: Object.keys(mandaat.SOORTEN) });
  assert.ok(v.mandaat && v.mandaat.id, 'het mandaat is verleend: ' + (v.error || ''));
  assert.ok(Object.prototype.hasOwnProperty.call(db.data, 'gatewayMandaten'));
  assert.ok(mandaat.trekIn(v.mandaat.id, 'R. Sardjoe').ok);
  assert.ok(db.data.gatewayMandaten[0].ingetrokkenOp, 'de intrekking staat in db.data');
});

/* ------------------------------------------------------------------ fluister */
test('fluister: een weetje vergeten dat er niet is, schept geen profiel', () => {
  const stub = new Proxy(function () {}, { get: () => stub, apply: () => undefined });
  const db = { data: {} };
  let bewaard = 0;
  const f = require('../server/kern/fluister')({
    db, save: () => { bewaard++; }, anthropic: null, notify: () => {}, acties: {},
    schoon: (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : ''),
    reserveerTafel: stub, annuleerReservering: stub, assetGebruik: stub, zorgVoor: stub,
    pay: stub, verblijfBoek: stub, retailLegApart: stub, retailKlantProfiel: stub,
    gegevensStart: stub, gegevensZeg: stub,
  });

  assert.equal(f.fluisterVergeet('lid-1', '3').status, 404);
  geenMeubilair(db, 'fluister', 'een 404 op fluisterVergeet');
  assert.equal(bewaard, 0);

  /* En met het echte instrument, want dat is wat STAATPROEF.json meet. */
  const { vingerafdruk, verschil } = require('../server/lib/vingerafdruk');
  assert.equal(verschil(vingerafdruk({}), vingerafdruk(db.data)).aantal, 0,
    'de vingerafdruk van de opslag is niet veranderd');
});

/* ------------------------------------------------------------------ defensie */
test('defensie: iets opzoeken dat er niet is, schept geen zaak met zes lege vakken', () => {
  const mk = require('../server/kern/defensie');
  const db = { data: {} };
  const { defensie } = mk({ db, save: () => {}, crypto: require('node:crypto'), anthropic: null });

  assert.equal(defensie.paraatZet('XX', 'geen-id', 'beperkt', '').status, 404);
  geenMeubilair(db, 'defensie', 'een 404 op paraatZet');
  assert.equal(defensie.gewondeZet('XX', 'geen-id', 'stabiel').status, 404);
  geenMeubilair(db, 'defensie', 'een 404 op gewondeZet');

  /* DE ONVOLLEDIGE SEEDVORM. De demozaak krijgt maar vier van de zes vakken;
     een lezer die alleen de zaak controleert, maakt van deze 404 een
     TypeError op d.gewonden. */
  db.data.defensie = { G: { eenheden: [], materieel: [], bevoorrading: [], oefeningen: [] } };
  assert.equal(defensie.gewondeZet('G', 'x', 'stabiel').status, 404);
  assert.equal('gewonden' in db.data.defensie.G, false, 'en het vak blijft weg');

  /* TEGENPROEF: aanmaken schrijft nog wel, en is daarna vindbaar. */
  const e = defensie.eenheidMaak('XX', { naam: 'Alfa' });
  assert.ok(e.ok, 'de eenheid is gemaakt: ' + (e.error || ''));
  assert.equal(db.data.defensie.XX.eenheden.length, 1, 'de eenheid staat in db.data');
});

/* ---------------------------------------------------------------- gedachten */
test('gedachten: een notitie wegdoen die er niet is, schept geen lijst', () => {
  const { schoon } = require('../server/kern/util');
  const db = { data: {} };
  const k = require('../server/kern/gedachten')({ db, save: () => {}, schoon, crypto: require('node:crypto') });

  assert.equal(k.gedachteWeg('sleutel-a', 'bestaat-niet').status, 404);
  geenMeubilair(db, 'gedachten', 'een 404 op gedachteWeg');
  assert.deepEqual(k.gedachtenVan('sleutel-a').notities, []);
  geenMeubilair(db, 'gedachten', 'gedachtenVan zonder notities');

  /* TEGENPROEF: schrijven landt in db.data, een 404 van een ANDER lid laat de
     notitie staan, en de splice landt op db.data en niet op een kopie. */
  k.gedachteZet('sleutel-a', { tekst: 'iets' });
  assert.equal(db.data.gedachten.length, 1);
  const id = db.data.gedachten[0].id;
  assert.equal(k.gedachteWeg('sleutel-b', id).status, 404);
  assert.equal(db.data.gedachten.length, 1);
  k.gedachteWeg('sleutel-a', id);
  assert.equal(db.data.gedachten.length, 0, 'de splice landde op db.data');
});

/* ------------------------------------------------------------------- gemoed */
test('gemoed: een dag wissen die er niet is, schept geen dagrij', () => {
  const db = { data: {} };
  const g = require('../server/kern/gemoed')({
    db, save: () => {}, schoon: (s, n) => String(s == null ? '' : s).slice(0, n),
  });

  assert.equal(g.gemoedWeg('sleutel-a', {}).status, 404);
  geenMeubilair(db, 'gemoed', 'een 404 op gemoedWeg');
  g.gemoedVan('sleutel-b');
  geenMeubilair(db, 'gemoed', 'gemoedVan op een lid zonder rijen');

  /* TEGENPROEF: splice landt nog op de opgeslagen lijst. */
  g.gemoedZet('sleutel-a', { stemming: 'goed' });
  assert.equal(g.gemoedWeg('sleutel-a', {}).ok, true);
  assert.equal(db.data.gemoed['sleutel-a'].length, 0, 'de splice landde op db.data');
});

/* ---------------------------------------------------------------- gewoonten */
test('gewoonten: aftikken van een gewoonte die er niet is, schept geen lijst', () => {
  const db = { data: {} };
  const k = require('../server/kern/gewoonten')({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (s, n) => String(s == null ? '' : s).trim().slice(0, n),
  });

  assert.equal(k.gewoonteTik('lid-a', { id: 'bestaat-niet' }).status, 404);
  geenMeubilair(db, 'gewoonten', 'een 404 op gewoonteTik');
  assert.equal(k.gewoonteStop('lid-a', { id: 'bestaat-niet' }).status, 404);
  geenMeubilair(db, 'gewoonten', 'een 404 op gewoonteStop');

  /* TEGENPROEF: maken schrijft nog en is daarna vindbaar. */
  assert.ok(k.gewoonteMaak('lid-a', { naam: 'Wandelen' }).ok);
  assert.equal(db.data.gewoonten.length, 1);
  assert.equal(k.gewoontenVan('lid-a').gewoonten[0].naam, 'Wandelen');
});

/* ------------------------------------------------------------- handelsketen */
test('handelsketen: een handel opzoeken die er niet is, schept geen lijst', () => {
  const { maakHandelsketen } = require('../server/kern/handelsketen');
  const db = { data: {} };
  const ks = maakHandelsketen({
    db, save: () => {}, crypto: require('node:crypto'), findSupplier: () => null,
    notifySupplier: null, sseToSupplier: null, schoon: null, facturatie: null,
  });
  const zaak = { code: 'AAA', name: 'T', type: 'wasserij' };

  assert.equal(ks.betalen(zaak, 'bestaat-niet').status, 404);
  assert.equal(ks.gunnen(zaak, 'bestaat-niet', {}).status, 404);
  assert.equal(ks.intrekken(zaak, 'bestaat-niet').status, 404);
  assert.equal(ks.leveren(zaak, 'bestaat-niet', {}).status, 404);
  geenMeubilair(db, 'handel', 'vier 404-paden in de handelsketen');
  ks.mijn(zaak);
  geenMeubilair(db, 'handel', 'het overzicht van een zaak zonder handel');

  /* TEGENPROEF: een echte aanvraag legt de collectie wel aan. */
  db.data.supplierTypes = { wasserij: { label: 'Wasserij' }, horeca: { label: 'Horeca' } };
  db.data.suppliers = [];
  const a = ks.nieuweAanvraag({ code: 'AAA', name: 'T', type: 'horeca' },
    { genre: 'wasserij', titel: 'x', regels: [{ wat: 'servet', aantal: 1 }] });
  assert.ok(a.handel && a.handel.id, 'de aanvraag is aangemaakt: ' + (a.error || ''));
  assert.equal(db.data.handel.length, 1, 'de aanvraag staat in db.data');
});

/* ------------------------------------------------------------------ homekit */
test('homekit: een scene starten die er niet is, schept geen woning', () => {
  const db = { data: {} };
  let bewaard = 0;
  const { homekit } = require('../server/kern/homekit')({
    db, save: () => { bewaard++; }, crypto: require('node:crypto'),
    schoon: (s, n) => String(s == null ? '' : s).slice(0, n), anthropic: null,
  });

  assert.equal(homekit.sceneWeg('lid-1', 'sc-1').status, 404);
  assert.equal(homekit.sceneStart('lid-1', 'sc-1').status, 404);
  assert.equal(homekit.sceneBewaar('lid-1', {}).status, 400);
  geenMeubilair(db, 'homekit', 'drie weigeringen op de scenes');
  assert.equal(bewaard, 0, 'en er is niets bewaard');

  /* TEGENPROEF, en tegelijk de aliascontrole: het overzicht MOET de woning
     aanleggen, en zet() moet in diezelfde woning landen. */
  homekit.overzicht('lid-1');
  assert.ok(db.data.homekit['lid-1'].apparaten.length > 0, 'het overzicht legt de woning aan');
  homekit.zet('lid-1', 'lamp-woon', { aan: true });
  assert.equal(db.data.homekit['lid-1'].apparaten.find(a => a.id === 'lamp-woon').stand.aan, true);
});

/* ----------------------------------------------------------------- labfonds */
test('labfonds: stemmen op een voorstel dat er niet is, schept geen fonds', () => {
  const db = { data: {} };
  const { labfonds } = require('../server/kern/labfonds')({
    db, save: () => {}, crypto: require('node:crypto'), anthropic: null,
  });

  assert.equal(labfonds.stem('lid-1', 'bestaat-niet', 'voor').status, 404);
  geenMeubilair(db, 'labFonds', 'een 404 op stem');

  /* Het overzicht openen toont de drie startlocaties, maar legt ze niet aan (28
     december 2026): dat deed het zonder save(), en op een verse PostgreSQL-database
     gaf het fonds daardoor een 500 aan elk lid dat alleen keek. */
  assert.ok(labfonds.fonds('lid-1').locaties.length >= 3, 'het fondsoverzicht toont de locaties');
  geenMeubilair(db, 'labFonds', 'het fonds openslaan');

  /* TEGENPROEF: de eerste die iets doet, legt de startset aan -- anders is er
     niets om in te zamelen en niets om op te stemmen. */
  assert.equal(labfonds.doneer('lid-1', 'Rode Vos', 'ibiza', 10).ok, true);
  assert.ok(db.data.labFonds.locaties.amsterdam, 'de startset staat in db.data');
  assert.equal(db.data.labFonds.locaties.ibiza.pot, 1000, 'met de bijdrage erin');
  assert.equal(labfonds.fonds('lid-1').mijnBijdrage, 10, 'en het overzicht leest de echte pot');
});

/* ------------------------------------------------------------ journalistiek */
test('journalistiek: een krant lezen op een leeg adres, schept geen redactie', () => {
  const db = { data: {} };
  const j = require('../server/kern/journalistiek')({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (s, n) => String(s || '').slice(0, n),
    findSupplier: code => ({ code, name: 'Krant ' + code }), claude: null,
  });

  /* /api/krant/* vraagt geen sessie: dit is de kant die een vreemde raakt. */
  assert.equal(j.krant('NIET').status, 404);
  geenMeubilair(db, 'redacties', 'een 404 op krant');
  assert.equal(j.leesArtikel('NIET', 'x').status, 404);
  assert.equal(j.publiceer('NIET', 'x').status, 404);
  assert.equal(j.naarConcept('NIET', 'x').status, 404);
  assert.equal(j.artikelVol('NIET', 'x'), null);
  assert.equal(j.rubriekBewaar('NIET', '').status, 400);
  assert.deepEqual(j.krantGids(), []);
  geenMeubilair(db, 'redacties', 'zeven weigerpaden in de journalistiek');

  /* TEGENPROEF: de redactie schrijft nog, en de leesteller loopt op de ECHTE
     opslag -- die zakt zodra iemand ook het schrijfpad op kijk() zet. */
  const a = j.bewaarArtikel('EEN', { titel: 'Kop', inhoud: 'tekst', rubriek: 'Stad' });
  assert.ok(a.artikel && a.artikel.id, 'het artikel is bewaard: ' + (a.error || ''));
  assert.ok(j.publiceer('EEN', a.artikel.id).ok);
  j.leesArtikel('EEN', a.artikel.id);
  j.leesArtikel('EEN', a.artikel.id);
  assert.equal(j.artikelVol('EEN', a.artikel.id).gelezen, 2, 'de teller loopt op db.data');
});

/* --------------------------------------------------------------- hulpdienst */
test('hulpdienst: zes weigerpaden laten de hulpkast onaangeroerd', () => {
  const db = { data: { suppliers: [
    { code: 'GUARDIA', name: 'Politie', type: 'politie' },
    { code: 'BOMBERS', name: 'Brandweer', type: 'brandweer' },
    { code: 'CANMISSES', name: 'Zkh', type: 'ziekenhuis' },
    { code: 'CONSULTA', name: 'HA', type: 'huisarts' },
  ] } };
  /* Exact wat initdata/deel6-diensten.js neerzet: vier van de zes vakken. */
  db.data.hulp = {
    eenheden: { GUARDIA: [{ id: 'he0', naam: 'NH11', soort: 'land', status: 'vrij' }] },
    bedden: { CANMISSES: { totaal: 24, bezet: 0 } },
  };
  const { hulpdienst } = require('../server/kern/hulpdienst')({
    db, save: () => {}, crypto: require('node:crypto'), anthropic: null,
    findSupplier: c => db.data.suppliers.find(s => s.code === c),
  });

  const voor = JSON.stringify(db.data.hulp);
  const weigeringen = [
    () => hulpdienst.eenheidZet('BOMBERS', 'x', 'vrij'),
    () => hulpdienst.meldingWijs('GUARDIA', 'x', 'he0'),
    () => hulpdienst.meldingStatus('GUARDIA', 'x', 'afgerond'),
    () => hulpdienst.bijstandVraag('GUARDIA', 'x', 'BOMBERS'),
    () => hulpdienst.opnameZet('CANMISSES', 'x', 'opgenomen'),
    () => hulpdienst.consultZet('CONSULTA', 'x', 'afgerond'),
  ];
  for (const w of weigeringen) assert.equal(w().status, 404);
  assert.equal(JSON.stringify(db.data.hulp), voor, 'zes 404-en veranderden niets aan db.data.hulp');
});

/* ------------------------------------------------------- ledenbalie-zetels */
test('ledenbalie-zetels: de baliepoort weigert zonder een lege la aan te leggen', () => {
  const db = { data: {} };
  const m = require('../server/kern/ledenbalie-zetels')({
    db, save: () => {}, accounts: { getUserById: id => (id === 1 ? { id: 1 } : null) },
    magBoardroom: () => false,
  });

  assert.equal(m.magBalie('user-9'), false);
  geenMeubilair(db, 'balieZetels', 'een geweigerde baliepoort');
  assert.deepEqual(m.balieZetels(), []);
  assert.equal(m.balieZetelWeg('user-9').ok, true);
  geenMeubilair(db, 'balieZetels', 'een zetel weghalen die er niet is');

  /* TEGENPROEF: inleggen schrijft nog en de poort ziet het. Zonder deze regel
     ziet een omzetting van lijst() zelf er groen uit terwijl de push in het
     niets verdwijnt. */
  m.balieZetelZet('user-1');
  assert.equal(db.data.balieZetels.length, 1);
  assert.equal(m.magBalie('user-1'), true);
});

/* ----------------------------------------------------------------- lesmaker */
test('lesmaker: een les openen die niet bestaat, schept geen lessenkaart', async () => {
  const { schoon } = require('../server/kern/util');
  const db = { data: {} };
  const { lesmaker } = require('../server/kern/lesmaker')({
    db, save: () => {}, crypto: require('node:crypto'), schoon,
    anthropic: null, leeftijdInstr: () => '',
  });

  assert.equal(lesmaker.leraar('ZZZZZZ', 'x').status, 403);
  geenMeubilair(db, 'lessen', 'een 403 op leraar');

  /* TEGENPROEF: een echte les komt er wel, en een antwoord landt in db.data. */
  const les = await lesmaker.maakLes({ onderwerp: 'De waterkringloop' });
  assert.ok(les.code, 'de les is gemaakt: ' + (les.error || ''));
  assert.equal(Object.keys(db.data.lessen).length, 1);
});

/* ------------------------------------------------------------ mall/aanvragen */
test('mall: een aanvraag sluiten die niet bestaat, schept geen lijst', async () => {
  const db = { data: {} };
  const recht = { actueel: () => true };
  const { mallAanvragen } = require('../server/kern/mall/aanvragen')({
    bewerkCollectie: (typen, werk) => {
      const w = Object.fromEntries(Object.entries(typen).map(([k, t]) => [k, structuredClone(db.data[k] || (t === 'lijst' ? [] : {}))]));
      const r = werk(w); if (!r.error) Object.assign(db.data, w); return r;
    },
    db, bijeen: async werk => werk(), save: () => {}, crypto: require('node:crypto'),
    plek: { plekVan: ({ stad }) => ({ stad }), bereikVan: () => ({}), bedient: () => true },
  });

  assert.equal((await mallAanvragen.sluit('k', 'bestaat-niet', {}, null, recht)).status, 404);
  assert.equal((await mallAanvragen.kies('k', 'x', 'Y', {}, null, recht)).status, 404);
  assert.equal((await mallAanvragen.plaats('k', 'Lid', { wat: 'ab' }, recht)).status, 400);
  geenMeubilair(db, 'mallAanvragen', 'drie weigeringen in de Mall');

  /* TEGENPROEF: een geldige aanvraag legt de lijst wel aan. */
  const ok = await mallAanvragen.plaats('k', 'Lid', {
    wat: 'Massage aan huis', verdieping: 'beauty', plek: 'Amsterdam' }, recht);
  assert.ok(ok.ok, 'de aanvraag staat: ' + (ok.error || ''));
  assert.equal(db.data.mallAanvragen.length, 1);
});

/* ------------------------------------------------------------- mediaos/smaak */
test('mediaos/smaak: bijsturen zonder doel schept geen smaakprofiel', () => {
  const { maakSmaak } = require('../server/kern/mediaos/smaak');
  const { schoon } = require('../server/kern/util');
  const db = { data: {} };
  let saves = 0;
  const m = maakSmaak({ db, save: () => saves++, schoon });

  assert.equal(m.smaakStuur('lid-1', { richting: 'meer' }).status, 400);
  geenMeubilair(db, 'mediaSmaak', 'bijsturen zonder maker of onderwerp');
  m.smaakVan('lid-1');
  geenMeubilair(db, 'mediaSmaak', 'een smaakprofiel lezen dat er niet is');
  assert.equal(saves, 0);

  /* TEGENPROEF: een echte zet landt in db.data en is terug te lezen. */
  assert.equal(m.smaakStuur('lid-1', { richting: 'meer', maker: 'Iemand' }).ok, true);
  assert.equal(db.data.mediaSmaak['lid-1'].makers.Iemand, 1);
  assert.equal(m.smaakVan('lid-1').makers.Iemand, 1);
});

/* ---------------------------------------------------------------- ketenchat */
test('ketenchat: een geweigerd gesprek legt geen ketenkast aan', () => {
  const db = { data: { hulp: { eenheden: {}, bedden: {} },
    suppliers: [{ code: 'GUARDIA', name: 'Politie', type: 'politie' }] } };
  const { ketenchat } = require('../server/kern/ketenchat')({
    db, save: () => {}, crypto: require('node:crypto'),
    findSupplier: c => db.data.suppliers.find(s => s.code === c),
  });
  const s = db.data.suppliers[0];
  const actor = { staffId: 1, manager: true, name: 'Chef' };
  const geenKeten = wat => {
    assert.equal(db.data.hulp.keten, undefined, wat + ' legt geen ketenkast aan');
    delete db.data.hulp.keten;   // en meet niet alleen het eerste geval
  };

  assert.equal(ketenchat.gesprek(s, actor, 'keten').status, 403);
  geenKeten('een gesprek zonder partners');
  assert.equal(ketenchat.gesprek(s, actor, 'zzz').status, 404);
  geenKeten('een kanaal dat niet bestaat');
  assert.equal(ketenchat.beslis('GUARDIA', 'URGENCIA', true).status, 404);
  geenKeten('beslissen over een verzoek dat er niet is');
  assert.equal(ketenchat.groepMaak('GUARDIA', actor, { naam: 'x', leden: [] }).status, 400);
  geenKeten('een groep zonder leden');

  /* TEGENPROEF: verbinden schrijft nog, en het gesprek opent daarna. */
  db.data.suppliers.push({ code: 'BOMBERS', name: 'Brandweer', type: 'brandweer' });
  assert.ok(ketenchat.verzoek('GUARDIA', 'BOMBERS').ok);
  assert.ok(ketenchat.beslis('BOMBERS', 'GUARDIA', true).ok);
  assert.equal(db.data.hulp.keten.links[0].status, 'akkoord');
  assert.equal(ketenchat.gesprek(s, actor, 'keten').ok, true);
});

/* ----------------------------------------------- navigatie/partner-events */
test('partner-events: de gebeurtenissen lezen schept geen lijst', () => {
  const db = { data: {} };
  const p = require('../server/kern/navigatie/partner-events')({
    db, save: () => {}, crypto: require('node:crypto'), haversine: () => 1e6,
  });

  p.navPartnerEvents('X');
  p.partnerEventsRond({ lat: 38.9, lng: 1.4 });
  geenMeubilair(db, 'navPartnerEvents', 'de gebeurtenissen lezen');

  /* TEGENPROEF: melden legt hem wel aan en is daarna leesbaar. */
  assert.equal(p.navPartnerEvent({ code: 'HOTEL-X' }, { soort: 'file', lat: 38.9, lng: 1.4 }).status, 200);
  assert.equal(p.navPartnerEvents('HOTEL-X').gebeurtenissen.length, 1);
  assert.ok(Object.prototype.hasOwnProperty.call(db.data, 'navPartnerEvents'));
});

/* ---------------------------------------------------------------------- oog */
test('oog: uitgifte loggen van een stuk dat er niet is, schept geen spullen', () => {
  const { maakOog } = require('../server/kern/oog');
  const db = { data: {} };
  const oog = maakOog({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (v, n) => String(v == null ? '' : v).slice(0, n),
    sseToSupplier: () => {}, logActivity: null,
  });
  const zaak = { code: 'Z1', fleet: [] };

  assert.equal(oog.oogUitgifteLog(zaak, { name: 'PDA' }, { itemId: 'sp-bestaatniet' }).status, 404);
  geenMeubilair(db, 'oogSpullen', 'een 404 op oogUitgifteLog');
  oog.oogSpullen(zaak);
  oog.oogNulmetingVan(zaak, 'v1');
  geenMeubilair(db, 'oogSpullen', 'de spullenlijst lezen');
  geenMeubilair(db, 'oogNulmeting', 'een nulmeting lezen die er niet is');

  /* TEGENPROEF: een stuk toevoegen legt de collectie wel aan en is vindbaar. */
  const sp = oog.oogLeer(zaak, { name: 'PDA' }, { naam: 'Zaklamp', sig: [1, 2, 3] });
  assert.ok(sp.ok, 'het stuk is aangeleerd: ' + (sp.error || ''));
  assert.equal(oog.oogSpullen(zaak).length, 1);
});

/* --------------------------------------------------------------- kletspraat */
test('kletspraat: een geweigerd gesprek schept geen kletsla', async () => {
  const maak = require('../server/kern/kletspraat');
  const basis = (vrienden, anthropic = null) => {
    const db = { data: {} };
    const k = maak({
      db, save: () => {}, crypto: require('node:crypto'),
      sociaal: { codenaamVan: h => h, zijnVrienden: () => vrienden },
      ordersVanKlant: () => [], boekingenVanKlant: () => [],
      anthropic, dagContext: () => ({ zin: '' }), sseToCustomer: () => {},
    });
    return { db, k };
  };

  let { db, k } = basis(true);
  assert.equal(k.kletsAan('u1'), false);
  k.kletsLijst('u1');
  assert.equal(k.kletsHaal('u1', 'bestaat-niet').status, 404);
  assert.equal((await k.kletsStart('u1', 'u1')).status, 400);
  geenMeubilair(db, 'klets', 'vier weigerpaden in de kletspraat');

  ({ db, k } = basis(false));
  assert.equal((await k.kletsStart('u1', 'u2')).status, 403);
  geenMeubilair(db, 'klets', 'kletsen met iemand die geen vriend is');

  // Zonder model ontstaat juist geen nagebootst gesprek of gedeeld archief.
  ({ db, k } = basis(true));
  k.kletsZet('u1', true);
  k.kletsZet('u2', true);
  const kaart = await k.kletsStart('u1', 'u2');
  assert.equal(kaart.handmatig, true);
  assert.deepEqual(kaart.beurten, []);
  assert.equal(db.data.klets.gesprekken.length, 0);

  /* TEGENPROEF met een expliciete providerfixture: een echte modeluitkomst
     moet het schrijfpad wel halen; een push naar een vluchtige leesbak faalt. */
  const aiStand = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  try {
  ({ db, k } = basis(true, { messages: { create: async () => ({ content: [{ type: 'text',
    text: JSON.stringify([{ wie: 'a', tekst: 'Vandaag was rustig.' }, { wie: 'b', tekst: 'Hier ook.' }]) }] }) } }));
  k.kletsZet('u1', true);
  k.kletsZet('u2', true);
  assert.ok(db.data.klets.aan.u1, 'de schakelaar staat in db.data');
  const g = await k.kletsStart('u1', 'u2');
  assert.ok(g.ok, 'het gesprek is gestart: ' + (g.error || ''));
  assert.equal(db.data.klets.gesprekken.length, 1, 'het gesprek staat in db.data');
  assert.equal(k.kletsLijst('u2').length, 1, 'de andere deelnemer kan het teruglezen');
  assert.equal(k.kletsLijst('vreemde').length, 0);
  } finally {
    if (aiStand === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = aiStand;
  }
});

/* -------------------------------------------------------------- ov/operatie */
test('ov: een operatie bevestigen die er niet is, schept geen lijst', () => {
  const db = { data: {} };
  const api = require('../server/kern/ov/operatie')({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (v, n) => String(v || '').replace(/[<>]/g, '').slice(0, n),
  });

  /* De tier hoort erbij: zonder 'business' valt er een 403 VOOR de opzoeking,
     en dan meet dit blok niets. */
  assert.equal(api.ovOperatieBevestig('k', 'business', { id: 'op-bestaatniet', code: 'X' }).status, 404);
  assert.equal(api.ovOperatieAnnuleer('k', 'business', { id: 'op-bestaatniet' }).status, 404);
  assert.equal(api.ovOperatieSegment('k', 'business', { id: 'op-bestaatniet' }).status, 404);
  assert.equal(api.ovOperatieOverzicht('k', 'business').status, 200);
  geenMeubilair(db, 'ovOperaties', 'vier paden zonder operaties');
});

/* -------------------------------------------------------------------- pulse */
test('pulse: een bericht dat er niet is, schept geen pulse-kaart', () => {
  const db = { data: {} };
  const p = require('../server/kern/pulse')({
    db, save: () => {}, crypto: require('node:crypto'),
    liveCodename: () => 'Lid', notify: null, stemmingVan: null, jarigVan: null,
  });

  assert.equal(p.pulseWeg('k', 'geen-id').status, 404);
  assert.equal(p.pulseLike('k', 'geen-id').status, 404);
  assert.equal(p.pulseReactie('k', 'Lid', 'geen-id', 'hoi').status, 404);
  assert.equal(p.pulseMeld('k', 'geen-id', 'reden').status, 404);
  assert.equal(p.pulseBewerk('k', 'geen-id', 'anders').status, 404);
  assert.equal(p.pulseVersies('k', 'geen-id').status, 404);
  geenMeubilair(db, 'pulse', 'zes 404-en in de Pulse');

  /* TEGENPROEF: posten legt de kaart wel aan en het bericht is bewerkbaar --
     dat zakt zodra iemand P() ook op kijk() zet. */
  const post = p.pulsePost('k', 'Lid', 'Een eerste bericht');
  assert.ok(post.post && post.post.id, 'het bericht staat: ' + (post.error || ''));
  assert.equal(db.data.pulse.posts.length, 1);
  assert.equal(p.pulseLike('ander', post.post.id).ok, true);
  assert.equal(Object.keys(db.data.pulse.posts[0].likes).length, 1, 'de like landde in db.data');
});

/* ----------------------------------------------------------------- reisbieb */
test('reisbieb: een gids verwijderen die er niet staat, schept geen rij', () => {
  const { maakReisBieb } = require('../server/kern/reisbieb');
  const db = { data: {} };
  let saves = 0;
  const { reisbieb } = maakReisBieb({ db, save: () => saves++ });

  assert.equal(reisbieb.verwijder('user-1', 'reis-londen').status, 404);
  geenMeubilair(db, 'reisInstallaties', 'een 404 op verwijder');
  assert.deepEqual(reisbieb.mijnApps('user-1'), []);
  geenMeubilair(db, 'reisInstallaties', 'mijnApps zonder installaties');
  assert.equal(saves, 0);

  /* TEGENPROEF: installeren schrijft nog, en verwijderen landt op die rij. */
  const eerste = reisbieb.catalogus().items[0];
  assert.ok(reisbieb.installeer('user-1', eerste.id).ok);
  assert.equal(reisbieb.mijnApps('user-1').length, 1);
  assert.equal(reisbieb.verwijder('user-1', eerste.id).aantal, 0);
});

/* ----------------------------------------------------------------- rtfclubs */
test('rtfclubs: een clubcode die niet bestaat, schept geen clubregister', () => {
  const db = { data: {} };
  let saves = 0;
  const { rtfclubs } = require('../server/kern/rtfclubs')({
    db, save: () => { saves++; }, crypto: require('node:crypto'),
  });

  assert.equal(rtfclubs.portaal('CLUB-BESTAATNIET').status, 404);
  geenMeubilair(db, 'rtfClubs', 'een onbekende clubcode');
  rtfclubs.overzicht();
  geenMeubilair(db, 'rtfClubs', 'het clubsoverzicht op een leeg register');
  assert.equal(saves, 0);

  /* TEGENPROEF: een club maken legt het register wel aan. */
  const m = rtfclubs.clubMaak({ naam: 'FC Proef', stad: 'Utrecht' });
  assert.ok(m.ok, 'de club is gemaakt: ' + (m.error || ''));
  assert.equal(db.data.rtfClubs.length, 1);
});

/* ----------------------------------------------------------- spellen/teams */
test('spelteams: antwoorden op een team dat er niet is, schept geen teamlijst', () => {
  const { schoon } = require('../server/kern/util');
  const db = { data: {} };
  const h = require('../server/kern/spellen/teams')({
    db, save() {}, rid: () => 't1', nu: () => '2026-08-09T12:00:00.000Z',
    codenaamVan: k => 'CN-' + k, isGeblokkeerd: () => false, zijnVrienden: () => false,
    klasgenotenVan: () => [], schoon, sociaalRate: () => true,
  });

  assert.equal(h.teamAntwoord('anna', 't9', true).status, 404);
  assert.equal(h.teamVerlaat('anna', 't9').status, 404);
  h.mijnTeams('anna');
  geenMeubilair(db, 'spelTeams', 'drie paden zonder teams');

  /* TEGENPROEF: een team maken legt de lijst wel aan en is terug te vinden. */
  const t = h.teamNieuw('anna', 'De Proef', []);
  assert.ok(t.team, 'het team is gemaakt: ' + (t.error || ''));
  assert.equal(db.data.spelTeams.length, 1);
  assert.equal(h.mijnTeams('anna').teams.length, 1);
});

/* ---------------------------------------------------------- spellen/zetten */
test('spelzetten: een replay van een potje dat er niet is, schept geen verloop', () => {
  const db = { data: {} };
  const z = require('../server/kern/spellen/zetten')({
    db, save() {}, nu: () => '2026-08-09T12:00:00.000Z', codenaamVan: x => x,
  });

  assert.equal(z.spelReplay('a', 'p1').status, 404);
  geenMeubilair(db, 'spelZetten', 'een replay zonder verloop');

  /* TEGENPROEF: noteren houdt bak(), dus daarna is er wel een replay. */
  z.noteerZet({ id: 'p1', soort: 'schaak', spelers: ['a', 'b'] }, 'a', { n: 1 });
  assert.ok(Array.isArray(db.data.spelZetten), 'noteerZet houdt bak()');
  assert.equal(z.spelReplay('a', 'p1').status, 200);
});

/* --------------------------------------------------------------- stadsraad */
test('stadsraad: vier weigerpaden laten het raadsregister ongemoeid', () => {
  const db = { data: {} };
  const { stadsraad } = require('../server/kern/stadsraad')({
    db, save: () => {}, crypto: require('node:crypto'),
  });

  assert.equal(stadsraad.stem('nep', 'rtg', 'x', true).status, 404);
  assert.equal(stadsraad.besluitSluit('nep').status, 404);
  assert.equal(stadsraad.partnerStop('nep').status, 404);
  assert.equal(stadsraad.portaal('RAAD-BESTAATNIET').status, 404);
  stadsraad.raad('rtg');
  geenMeubilair(db, 'stadsraad', 'vier weigeringen en het leesbord');

  /* TEGENPROEF: een partner toevoegen legt het register wel aan. */
  const p = stadsraad.partnerMaak({ stad: 'Utrecht', naam: 'Gemeente Utrecht' });
  assert.ok(p.ok, 'de partner staat: ' + (p.error || ''));
  assert.equal(db.data.stadsraad.partners.length, 1);
});

/* ---------------------------------------------------------------- synergie */
test('synergie: drie weigeringen laten de dealcollecties ongemoeid', async () => {
  const opzet = () => {
    const db = { data: {} };
    const { maakSynergie } = require('../server/kern/synergie');
    return { db, s: maakSynergie({
      db, save: () => {}, crypto: require('node:crypto'), schoon: null,
      findSupplier: code => ({ A: { code: 'A', name: 'Villa' }, B: { code: 'B', name: 'Sal' } })[code] || null,
      notifySupplier: () => {}, pay: { saldoVan: () => 100000, boekAsync: async () => ({}) },
    }).synergie };
  };

  let { db, s } = opzet();
  s.dealReageer('A', 'x', true);
  s.dealStop('A', 'x');
  await s.pakketKoop('LID', 'x', 'idem1');
  s.dealsVoorZaak('A');
  s.pakketten();
  assert.equal(Object.keys(db.data).length, 0, 'vijf paden lieten db.data leeg');

  /* TEGENPROEF: een deal maken legt de collectie wel aan. */
  ({ db, s } = opzet());
  const d = s.dealMaak('A', { naam: 'Proefdeal', prijsCenten: 1000,
    aandelen: [{ code: 'A', centen: 600 }, { code: 'B', centen: 400 }] });
  assert.ok(d.ok || d.deal, 'de deal is gemaakt: ' + (d.error || ''));
  assert.ok(Array.isArray(db.data.synergie) && db.data.synergie.length === 1);
});

/* -------------------------------------------------------- theater/kijkplicht */
test('kijkplicht: een regel afvinken die er niet is, schept geen kijkplichtlijst', () => {
  const db = { data: {} };
  const k = require('../server/kern/theater/kijkplicht')({
    db, save: () => {}, nu: () => '2026-09-06T00:00:00.000Z', id: () => 'r1',
    lijsten: () => {}, kanaalMet: () => null, videoMet: () => null,
    zakenVan: () => [{ code: 'X', naam: 'X bv', leiding: true }], personeelVan: () => [],
  });

  assert.equal(k.kijkplichtGedaan('user-1', {}).status, 404);
  geenMeubilair(db, 'theaterKijkplicht', 'een 404 op kijkplichtGedaan');
  assert.equal(k.kijkplichtZet('user-1', { zaakCode: 'X', weg: true, id: 'niets' }).status, 404);
  geenMeubilair(db, 'theaterKijkplicht', 'een regel weghalen die er niet is');
  k.kijkplichtStand('user-1', 'X');
  k.kijkplichtMijn('user-1');
  geenMeubilair(db, 'theaterKijkplicht', 'de stand en de eigen lijst zonder regels');
});

/* -------------------------------------------------------------- vakwerk/pro */
test('vakwerk: antwoorden op een offerte die er niet is, schept geen offertelijst', async () => {
  const db = { data: {}, capsVan: () => [] };
  let poorten = 0;
  const v = require('../server/kern/vakwerk/pro')({
    db, save: () => {}, findSupplier: () => ({ code: 'S1', name: 'Zaak', type: 'zzp', services: [] }),
    isVak: () => true, scho: (x, n) => String(x == null ? '' : x).trim().slice(0, n || 200),
    crypto: require('node:crypto'), notify: () => {}, notifySupplier: () => {},
    sseToCustomer: () => {}, sseToSupplier: () => {}, boekingenVoegToe: () => {},
    // Alleen de domeinbewerker: geen bewijs over publicatie door een echte
    // opslagpoort, die een bestaande lege collectie in RAM kan teruggeven.
    boekingsWerk: async (opties, werk, extra) => {
      assert.equal(opties.actueel(), true); assert.deepEqual(extra, { vakOffertes: 'lijst' });
      const waarden = { boekingen: [], suppliers: [], vakOffertes: [] };
      const voor = structuredClone(waarden); poorten++;
      const uit = werk(waarden);
      assert.deepEqual(waarden, voor, 'de geweigerde domeinbewerker initialiseert of muteert niets');
      return uit;
    },
  });

  assert.equal(v.offerteAntwoord('S1', { id: 'x' }).status, 404);
  assert.equal(v.offerteWeiger('S1', { id: 'x' }).status, 404);
  assert.equal((await v.offerteAkkoord('k', { id: 'x' }, { actueel: () => true })).status, 404);
  assert.equal(poorten, 1);
  assert.equal(v.offerteIntrek('k', { id: 'x' }).status, 404);
  v.offertesVanLid('k');
  v.offertesVanZaak('S1');
  geenMeubilair(db, 'vakOffertes', 'zes paden zonder offertes');
});

/* ---------------------------------------------------------------- zorgpolis */
test('zorgpolis: een onbekend pasnummer schept geen poliskaart', () => {
  const { maakZorgpolis } = require('../server/kern/zorgpolis');
  const { schoon } = require('../server/kern/util');
  const db = { data: {} };
  const { zorgpolis } = maakZorgpolis({
    db, save: () => {}, crypto: require('node:crypto'), schoon,
    keyVanCodenaam: async () => ({ key: 'mk1' }), walletVoeg: () => {}, walletWegBron: () => {},
  });

  assert.equal(zorgpolis.pasCheck('SEGUR', 'ZP-0000').status, 404);
  assert.equal(zorgpolis.stopZet('SEGUR', 'v-nietbestaand').status, 404);
  assert.equal(zorgpolis.declaratieBeslis('SEGUR', { id: 'd-nietbestaand' }, 'Wie').status, 404);
  assert.equal(zorgpolis.declaratieIn('SEGUR', { pas: 'ZP-0000' }).status, 409);
  zorgpolis.overzicht('SEGUR');
  geenMeubilair(db, 'zorgpolis', 'vijf paden zonder polissen');

  /* TEGENPROEF: inschrijven schrijft nog in de ECHTE kaart, en de pas is
     daarna te controleren -- die zakt zodra Z() ook op kijk() gaat. */
  return zorgpolis.schrijfIn('SEGUR', { codenaam: 'Lid', pakket: 'basis' }, 'Balie').then(r => {
    assert.ok(r.ok, 'de polis is aangemaakt: ' + (r.error || ''));
    assert.equal(db.data.zorgpolis.SEGUR.verzekerden.length, 1);
    assert.equal(zorgpolis.pasCheck('SEGUR', r.verzekerde.pas).status, 200);
  });
});

/* --------------------------------------------------------------- toestellen */
test('toestellen: een toestel intrekken dat er niet is, schept geen lijst', () => {
  const db = { data: {} };
  const k = require('../server/kern/toestellen')({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (w, n) => String(w == null ? '' : w).trim().slice(0, n),
    metingVanToestel: () => ({ ok: true, onderwerp: 'slaap', bron: 'apparaat' }),
  });

  assert.equal(k.toestelIntrek('lid1', { id: 'x' }).status, 404);
  assert.equal(k.toestelKoppel('lid1', {}).status, 400);
  assert.equal(k.toestelVanSleutel('a'.repeat(48)), null);
  k.toestellenVan('lid1');
  geenMeubilair(db, 'toestellen', 'vier paden zonder toestellen');

  /* TEGENPROEF: koppelen schrijft nog, en de sleutel vindt het toestel terug. */
  const t = k.toestelKoppel('lid1', { naam: 'Horloge', soort: 'horloge' });
  assert.ok(t.sleutel, 'het toestel is gekoppeld: ' + (t.error || ''));
  assert.equal(db.data.toestellen.length, 1);
  assert.ok(k.toestelVanSleutel(t.sleutel), 'en is via de sleutel te vinden');
});

/* ---------------------------------------------------------------------- wbw */
test('wbw: een lijstje openen dat er niet is, schept geen groepen', async () => {
  const db = { data: {} };
  const { maakWbw } = require('../server/kern/wbw');
  const w = maakWbw({
    db, save: () => {}, crypto: require('node:crypto'),
    schoon: (s, n) => String(s == null ? '' : s).slice(0, n),
    codenaamVan: k => 'cn-' + k, connectieTussen: () => ({}), verbActief: () => true,
    pay: { stuur: async () => ({ ok: true }), verzoekMaak: async () => ({ ok: true }) },
    notify: () => {},
  });

  assert.equal(w.wbwGroep('k1', 'bestaat-niet').status, 404);
  assert.equal((await w.wbwUitgave('k1', 'x', { centen: 100 })).status, 404);
  assert.equal(w.wbwMaak('k1', { naam: '' }).status, 400);
  w.wbwMijn('k1');
  geenMeubilair(db, 'wbwGroepen', 'vier paden zonder lijstjes');

  /* TEGENPROEF: een lijstje maken legt de collectie wel aan. */
  const g = w.wbwMaak('k1', { naam: 'Test', leden: ['k2'] });
  assert.ok(g.groep, 'het lijstje is gemaakt: ' + (g.error || ''));
  assert.equal(db.data.wbwGroepen.length, 1);
  assert.ok(w.wbwGroep('k1', g.groep.id).groep, 'en is terug te vinden');
});

/* ------------------------------------------------------------------- wallet */
test('wallet: iets weghalen dat er niet in zit, schept geen wallet', async () => {
  const { maakWallet } = require('../server/kern/wallet');
  const db = { data: {} };
  let saves = 0;
  const w = maakWallet({
    db, save: () => saves++, crypto: require('node:crypto'),
    schoon: (s, n) => String(s == null ? '' : s).slice(0, n).trim(),
    pay: { huisIn: async () => ({ status: 402, error: 'geen saldo' }) }, codenaamVan: k => k,
  });

  assert.equal(w.wallet.muntWissel('lid1', { id: 'x' }).status, 404);
  assert.equal(w.wallet.weg('lid1', 'x').status, 404);
  w.wallet.lijst('lid1');
  assert.equal((await w.wallet.muntKoop('lid1', { zaak: 'Feest', aantal: 2 })).status, 402);
  assert.equal(w.walletWegBron('lid1', 'zorgpolis'), 0);
  geenMeubilair(db, 'wallet', 'vijf paden zonder wallet');
  assert.equal(saves, 0);

  /* TEGENPROEF: erin leggen schrijft nog, en weghalen landt op die rij. */
  const it = w.walletVoeg('lid1', { soort: 'pas', titel: 'Zorgpas', code: 'ZP-1', bron: 'zorgpolis' });
  assert.ok(it && it.id, 'de pas ligt in de wallet');
  assert.equal(db.data.wallet.lid1.length, 1);
  assert.equal(w.walletWegBron('lid1', 'zorgpolis'), 1, 'en gaat er via de bron weer uit');
  assert.equal(db.data.wallet.lid1.length, 0);
});

/* ------------------------------------------------------------------ webmerk */
test('webmerk: een merk koppelen dat er niet is, schept geen merkenkaart', () => {
  const db = { data: {} };
  const W = require('../server/kern/webmerk')({
    db, save: () => {}, scho: (s, n) => String(s == null ? '' : s).slice(0, n),
    findSupplier: code => ({ ESVEDRA: { code: 'ESVEDRA', name: 'Es Vedra' } })[code] || null,
    webmaker: { mijn: () => [], bewaar: () => ({ ok: true, design: { id: 'd1' } }),
      publiceer: () => ({ adres: 'a' }), slug: s => s },
  });

  W.koppel('ZEIL', 'ESVEDRA', true);
  W.haal('ZEIL');
  W.lijst();
  geenMeubilair(db, 'webMerken', 'koppelen en lezen zonder merken');

  /* TEGENPROEF: een merk maken legt de kaart wel aan. */
  const m = W.maak('ZEIL', 'Zeilmerk');
  assert.ok(m.ok, 'het merk is gemaakt: ' + (m.error || ''));
  assert.ok(Object.prototype.hasOwnProperty.call(db.data, 'webMerken'));
  assert.ok(W.haal('ZEIL'), 'en is terug te vinden');
});

/* ------------------------------------------------------- ledenbalie-zaken */
test('ledenbalie-zaken: een klacht opzoeken die er niet is, schept geen zaken', () => {
  const hulp = {
    nu: () => 'T', rid: () => 'ID', kort: (v, n) => String(v == null ? '' : v).trim().slice(0, n),
    inhoud: s => String(s).replace(/[^\p{L}\p{N}]/gu, '').length, wie: () => 'balie',
    redenOf: r => (String(r || '').length >= 10 ? String(r) : null),
    lidOf: id => (id === 1 ? { id: 1, codename: 'CN', tier: 'rtg' } : null),
    pasVan: () => 'rtg', PASSEN: ['gratis', 'rtg', 'lifestyle', 'business'], REDEN_MIN: 10,
    geenReden: { status: 400 }, geenLid: { status: 404 },
  };
  const db = { data: {} };
  const b = require('../server/kern/ledenbalie-zaken')({
    db, save: () => {}, inzagelog: { noteer() {} }, hulp,
  });

  assert.equal(b.balieKlachtStatus('geen-id', 'opgelost', 'een geldige reden', 1).status, 404);
  geenMeubilair(db, 'balieKlachten', 'een 404 op balieKlachtStatus');
  b.klachtenVan(1);
  b.voorstellenVan(1);
  geenMeubilair(db, 'balieKlachten', 'de klachten van een lid zonder klachten');
  geenMeubilair(db, 'balieAboVoorstellen', 'en zonder abonnementsvoorstellen');
});

/* ---------------------------------------------------------------- leerstof */
test('leerstof: antwoorden zonder lopende sessie schept geen sessiekaart', () => {
  const { maakLeerstof } = require('../server/kern/leerstof');
  const db = { data: {} };
  const L = maakLeerstof({
    db, save: () => {},
    onderwijs: { mijn: () => ({ doelen: {} }), doelBehaald: () => ({}),
      herhalingen: () => ({ open: [], later: [], uitleg: '' }), noteerOphaling: () => null },
  });

  assert.equal(L.leerstofOefenAntwoord('niemand', { antwoord: 'x' }).status, 400);
  geenMeubilair(db, 'leerstofSessies', 'antwoorden zonder lopende sessie');
});

/* ------------------------------------------------------------ onderzoekslab */
test('onderzoekslab: vijf weigerpaden laten de projectenlijst ongemoeid', () => {
  const db = { data: {} };
  const lab = require('../server/kern/onderzoekslab')({
    db, save: () => {}, crypto: require('node:crypto'), anthropic: null,
  }).lab;

  assert.equal(lab.faseZet('bestaat-niet', 'onderzoek').status, 404);
  assert.equal(lab.teamZet('bestaat-niet', {}).status, 404);
  assert.equal(lab.veiligheidZet('bestaat-niet', {}).status, 404);
  assert.equal(lab.logMaak('bestaat-niet', {}).status, 404);
  assert.equal(lab.bevindingMaak('bestaat-niet', {}).status, 404);
  lab.overzichtVoor('rtg');
  geenMeubilair(db, 'labProjecten', 'vijf 404-en en het overzicht');

  /* TEGENPROEF: een project maken legt de lijst wel aan. */
  const p = lab.projectMaak({ titel: 'Zonneboer', veld: 'landbouw' });
  assert.ok(p.project, 'het project is gemaakt: ' + (p.error || ''));
  assert.equal(db.data.labProjecten.length, 1);
});

/* ----------------------------------------------------------------- rtfbieb */
test('rtfbieb: een app verwijderen die er niet staat, schept geen rij', () => {
  const { maakRtfBieb, APPS } = require('../server/kern/rtfbieb');
  const db = { data: {} };
  let bewaard = 0;
  const { rtfbieb } = maakRtfBieb({ db, save: () => { bewaard++; } });

  assert.equal(rtfbieb.verwijder('handle-1', 'rtf-bestaatniet').status, 404);
  geenMeubilair(db, 'rtfAppInstallaties', 'een 404 op verwijder');
  assert.deepEqual(rtfbieb.mijnApps('handle-1'), []);
  geenMeubilair(db, 'rtfAppInstallaties', 'mijnApps op een leeg lid');
  assert.equal(bewaard, 0);

  /* TEGENPROEF: installeren schrijft nog, en verwijderen landt op die rij. */
  const app = APPS[0];
  assert.ok(rtfbieb.installeer('handle-1', app.doelgroep, app.id).ok);
  assert.equal(rtfbieb.mijnApps('handle-1').length, 1);
  assert.equal(rtfbieb.verwijder('handle-1', app.id).status, 200);
});

/* -------------------------------------------------------- overheid/naheffing */
test('naheffing: een naheffing opzoeken die er niet is, schept geen register', () => {
  const { maakBtwTelling } = require('../server/kern/fiscaal/btwtelling');
  const db = { data: {} };
  const ctx = {
    db, save: () => {}, crypto: require('node:crypto'), nu: () => '2026-08-09T12:00:00.000Z',
    seed: () => {}, telPerZaak: maakBtwTelling({ db }).telPerZaak, ref: p => 'RTG-' + p + '-X',
    schoon: (v, n) => String(v == null ? '' : v).replace(/[<>]/g, '').trim().slice(0, n || 120),
    notifySupplier: () => {},
  };
  Object.assign(ctx, require('../server/kern/overheid/btwtoezicht')(ctx));
  const n = require('../server/kern/overheid/naheffing')(ctx);

  assert.equal(n.naheffingStelVast('nh-bestaatniet', 'Inspecteur').status, 404);
  geenMeubilair(db, 'rijkNaheffingen', 'een 404 op naheffingStelVast');
});

/* ---------------------------------------------------------------- uitgifte */
test('uitgifte: tekenen op een uitgifte die er niet is, schept geen lijst', () => {
  const { maakUitgifte } = require('../server/kern/uitgifte');
  const db = { data: {} };
  let bewaard = 0;
  const { uitgifte } = maakUitgifte({ db, save: () => { bewaard++; }, crypto: require('node:crypto') });

  assert.equal(uitgifte.teken('zaak', 'S1', 'geenid', 'Jan Jansen').status, 404);
  geenMeubilair(db, 'uitgiften', 'een 404 op teken');
  uitgifte.lijst('zaak', 'S1');
  geenMeubilair(db, 'uitgiften', 'de lijst van een zaak zonder uitgiften');
  assert.equal(bewaard, 0);

  /* TEGENPROEF, en dit is de plek waar een te brede omzetting stukgaat: start()
     roept U() twee keer aan (unshift, daarna zetBak). Met kijk() zouden dat
     twee vluchtige rijen zijn en verdween de uitgifte terwijl het antwoord
     nog "ok" zegt. */
  const u = uitgifte.start('zaak', 'S1', 'Jan Jansen',
    { bron: Object.keys(uitgifte.UITGIFTE_BRONNEN.zaak)[0], ogen: 4 });
  assert.ok(u.uitgifte && u.uitgifte.id, 'de uitgifte staat: ' + (u.error || ''));
  assert.equal(db.data.uitgiften.length, 1, 'en staat echt in db.data');
  assert.equal(uitgifte.lijst('zaak', 'S1').uitgiften.length, 1);
});

/* ---------------------------------------------------------- waarde/oormerk */
test('oormerk: een oormerk vrijgeven dat er niet is, schept geen collectie', () => {
  const { maakOormerk } = require('../server/kern/waarde/oormerk');
  const db = { data: {} };
  const o = maakOormerk({ db, save: () => {}, crypto: require('node:crypto') });

  assert.equal(o.oormerkVrij({ rek: 'partner:A', id: 'OMX' }).status, 404);
  assert.deepEqual(db.data, {}, 'een 404 laat de opslag volledig leeg');

  /* TEGENPROEF: de splice landt op de LEVENDE verzameling en niet op een kopie. */
  const z = o.oormerkZet({ rek: 'partner:A', naam: 'Btw', centen: 5000, saldo: 100000 });
  assert.ok(z.ok, 'het oormerk staat: ' + (z.error || ''));
  const id = db.data.waardeOormerken['partner:A'][0].id;
  const v = o.oormerkVrij({ rek: 'partner:A', id });
  assert.equal(v.ok, true);
  assert.equal(db.data.waardeOormerken['partner:A'].length, 0, 'de splice landde op db.data');
});

/* ------------------------------------------------------------- vakwerk/pro3 */
test('vakwerk/pro3: ritmes en wachtlijst lezen schept geen collecties', async () => {
  const db = { data: {} };
  let poorten = 0;
  const p = require('../server/kern/vakwerk/pro3')({
    db, save: () => {}, notify: () => {}, notifySupplier: () => {},
    sseToCustomer: () => {}, sseToSupplier: () => {}, boekingenVoegToe: () => {},
    boekingenVanZaak: () => [], crypto: require('node:crypto'), scho: x => x,
    vandaagStr: () => '2026-09-06', geldigeTijd: t => /^\d{2}:\d{2}$/.test(t),
    findSupplier: c => (c === 'S1'
      ? { code: 'S1', name: 'Kapper', services: [{ id: 'd1', name: 'Knippen', price: 30, duurMin: 30 }] }
      : null),
    isVak: () => true,
    // Dezelfde begrensde modulefixture als de offerte hierboven; geen
    // nabootsing van de fysieke opslag- of publicatiecontracten.
    boekingsWerk: async (opties, werk, extra) => {
      assert.equal(opties.actueel(), true); assert.deepEqual(extra, { vakRitmes: 'lijst' });
      const waarden = { boekingen: [], suppliers: [], vakRitmes: [] };
      const voor = structuredClone(waarden); poorten++;
      const uit = werk(waarden);
      assert.deepEqual(waarden, voor, 'de geweigerde domeinbewerker initialiseert of muteert niets');
      return uit;
    },
  });

  p.ritmesVanLid('k');
  p.ritmesVanZaak('S1');
  p.wachtVanZaak('S1');
  assert.equal((await p.ritmeStop({ key: 'k' }, 'geen-id', { actueel: () => true })).status, 404);
  assert.equal(poorten, 1);
  assert.equal(p.wachtUitnodig('S1', { id: 'geen-id' }).status, 404);
  geenMeubilair(db, 'vakRitmes', 'vijf paden zonder ritmes');
  geenMeubilair(db, 'vakWachtlijst', 'en zonder wachtlijst');
});

/* --------------------------------------------------- spellen/magnaat/leerkring */
test('leerkring: een weigering schept geen leerkast', () => {
  const db = { data: {} };
  const leren = require('../server/kern/spellen/magnaat/leerkring')({
    db, save: () => {}, crypto: require('node:crypto'),
  });

  assert.equal(leren.besluit('ML-X', 'naar-test', 'R').status, 404);
  assert.equal(leren.registreerHospitality({ potjeId: 'p', simulatie: { status: 'live' } }).status, 409);
  geenMeubilair(db, 'magnaatLeren', 'twee weigeringen in de leerkring');
  assert.equal(leren.overzicht().runs, 0);
  geenMeubilair(db, 'magnaatLeren', 'het overzicht op een lege leerkring');
});

/* ============================================================================
   DE VOLGORDE-VARIANT: de weigering stond ONDER de la.

   De blokken hierboven gaan over een opzoeking die achter bak() stond. Deze
   drie gaan over dezelfde klasse in een andere vorm: de collectie wordt op de
   eerste regel van de functie aangelegd, en de weigering op de INVOER valt
   daarna -- terwijl die weigering die eerste regel helemaal niet nodig had.
   Gevonden door een weerlegger op labfonds, daarna over de hele boom gemeten.
   ========================================================================== */

/* --------------------------------------------------------- labfonds/locatie */
test('labfonds: een locatie met een te korte naam legt geen fonds aan', () => {
  const db = { data: {} };
  let saves = 0;
  const { labfonds } = require('../server/kern/labfonds')({
    db, save: () => saves++, crypto: require('node:crypto'), anthropic: null,
  });

  /* Dit is geen leeg meubilair maar echte INHOUD: F() zet drie
     voorbeeldlocaties neer en roept save() aan, op een verzoek dat 400 krijgt. */
  assert.equal(labfonds.locatieMaak('x').status, 400);
  geenMeubilair(db, 'labFonds', 'een 400 op locatieMaak');
  assert.equal(saves, 0, 'en bewaart niets');

  /* TEGENPROEF: met een geldige naam ontstaat het fonds wel, met de startset. */
  const ok = labfonds.locatieMaak('Utrecht', 'NL');
  assert.ok(ok.ok, 'de locatie is gemaakt: ' + (ok.error || ''));
  assert.ok(db.data.labFonds.locaties.utrecht, 'en staat in db.data');
  assert.ok(db.data.labFonds.locaties.ibiza, 'naast de startset');
});

/* ------------------------------------------------------------ rahul/stemming */
test('stemming: een onbekende stemming vastzetten legt geen pot aan', () => {
  const db = { data: {} };
  const s = require('../server/kern/rahul/stemming')({
    db, save: () => {}, crypto: require('node:crypto'),
  });

  assert.equal(s.stemmingZet('bestaat-niet', true).status, 400);
  geenMeubilair(db, 'rahulStemming', 'een 400 op stemmingZet');

  /* TEGENPROEF: een stemming die WEL bestaat landt in db.data. */
  const echt = s.STANDEN[0].id;
  assert.ok(s.stemmingZet(echt, true).ok !== false, 'een bestaande stand mag');
  assert.equal(db.data.rahulStemming.id, echt, 'de stand staat in db.data');
});

/* --------------------------------------------------------- eigenaarherstel */
test('eigenaarherstel: zonder ingerichte herstelweg blijft de la dicht', async () => {
  const { db, save, bewerkCollectie } = require('./lib/los-geheugen')();
  const h = require('../server/kern/eigenaarherstel')({
    db, save, bewerkCollectie, log: null,
    beveiligVan: () => ({ meld: () => {} }),
    mailVan: () => ({ send: () => {} }),
    eigenaarEmail: () => 'eigenaar@x.nl',
    nu: () => Date.parse('2026-09-03T12:00:00Z'),
  });

  /* Fail-closed: op een platform zonder herstelquorum antwoordt elke route met
     404. Die 404 hoorde geen la achter te laten -- en dit is de herstelweg van
     het eigenaarsaccount zelf, dus dat weegt hier zwaarder dan elders. */
  assert.equal(h.ingericht(), false);
  assert.equal((await h.start('RTGH1-1-x', 'RTGH1-2-y')).status, 404);
  assert.equal((await h.voltooi('RTGH1-1-x', 'RTGH1-2-y')).status, 404);
  assert.equal(h.breekAf().status, 404);
  assert.equal(h.herstelvensterOpen(), false);
  assert.equal(h.stand().ingericht, false);
  geenMeubilair(db, 'eigenaarHerstel', 'vijf paden op een platform zonder herstelweg');

  /* TEGENPROEF: inrichten schrijft nog, en daarna staat de weg open. */
  const in1 = h.richtIn();
  assert.ok(in1.delen && in1.delen.length === 3, 'drie delen: ' + (in1.error || ''));
  assert.ok(db.data.eigenaarHerstel.verifier, 'de verifier staat in db.data');
  assert.equal(h.ingericht(), true);
  assert.equal(h.stand().log.length > 0, true, 'en het logboek loopt');
});

/* ------------------------------------------------------------- geldbeleid */
test('geldbeleid: grenzen, regels en potten lezen schept geen collectie', () => {
  /* /api/geld/grens is een LEZER, en hij legde `geldbeleid` aan voor elk lid
     dat keek. De idemproef zag die collectie bewegen en zette de route op de
     geldkaart; de schrijfproef las de verloren lege bak daarna als een vals
     succes (18 oktober 2026). */
  const db = { data: {} };
  const { geldbeleid: g } = require('../server/kern/geldbeleid')({ db, save: () => {} });
  assert.deepEqual(g.grenzen('Lid Een'), []);
  assert.deepEqual(g.regels('Lid Een'), []);
  assert.deepEqual(g.potten('Lid Een'), []);
  geenMeubilair(db, 'geldbeleid', 'grenzen, regels en potten van een lid zonder beleid');

  /* TEGENPROEF: een grens zetten schrijft nog, en daarna leest hij hem terug. */
  const z = g.grensZet('Lid Een', { periode: 'maand', centen: 50000 });
  assert.equal(z.ok, true, z.error || '');
  assert.equal(g.grenzen('Lid Een').length, 1);
  assert.ok(db.data.geldbeleid, 'de collectie staat er nu wel');
});

/* ----------------------------------------------------------------- punten */
test('punten: het saldo opvragen legt geen rekening aan', () => {
  /* /api/punten is een LEZER; puntenVan() maakte een lege rekening voor elk lid
     dat keek, en dat zag de idemproef als een schrijfactie op de geldkaart. */
  const db = { data: { punten: {} } };
  const p = require('../server/kern/ervaring/leden/punten')({ db, save: () => {}, nu: () => new Date().toISOString() });
  const nul = p.puntenVan('lid-1');
  assert.equal(nul.saldo, 0);
  assert.equal(nul.tegoedCenten, 0);
  assert.equal(Object.keys(db.data.punten).length, 0, 'opvragen legt geen rekening aan voor lid-1');

  /* TEGENPROEF: verdienen schrijft nog, en het saldo leest daarna terug. */
  assert.equal(p.verdienPunten('lid-1', 50, 'proef'), 5);
  assert.equal(p.puntenVan('lid-1').saldo, 5);
});

/* ------------------------------------------------------------- ai-tegoed */
test('ai-tegoed: de stand opvragen legt geen rij aan; verbruik wel', () => {
  const { maakTegoed } = require('../server/kern/commercie/tegoed');
  const db = { data: {}, writable: true };
  let saves = 0;
  const t = maakTegoed({ db, save: () => { saves++; } });
  const st = t.stand('lid-1', 'rtg');
  assert.equal(st.contractueel, false);
  assert.equal(st.verbruikt, 0, 'de stand rekent met een vluchtige verse rij');
  geenMeubilair(db, 'aiTegoed', 'de stand opvragen');
  assert.equal(saves, 0, 'en er is niets weggeschreven');
  /* TEGENPROEF: het schrijfpad blijft heel -- verbruik maakt de rij en de stand leest hem daarna. */
  t.verbruik('lid-1', 'rtg', 3);
  assert.ok(heeft(db, 'aiTegoed'), 'verbruik legt de rij aan');
  assert.equal(t.stand('lid-1', 'rtg').verbruikt, 3, 'en de stand toont het echte verbruik');
});

/* ------------------------------------------------------ labfonds (lezer) */
test('labfonds: mijn bijdragen lezen legt geen fonds aan', () => {
  const maakLabfonds = require('../server/kern/labfonds');
  const db = { data: {}, writable: true };
  const k = maakLabfonds({ db, save: () => {}, crypto: require('node:crypto') });
  assert.deepEqual(k.labfonds.mijnBijdragen('lid-1'), []);
  geenMeubilair(db, 'labFonds', 'mijn bijdragen lezen');
});

/* ------------------------------------------ reis: vervoer, invoer, kamers */
test('reis: het overzicht en een voorstel lezen op een lege opslag legt geen lijst aan', async () => {
  /* Op PostgreSQL is een leesverzoek dat een lege lijst aanlegt een 500, en na
     vijf daarvan gaat /api/member voor iedereen dicht. */
  const db = { data: { suppliers: [] } }, session = { key: 'lid-1', tier: 'rtg' }, stil = () => {}, crypto = require('node:crypto');
  const opslag = require('../server/kern/mobiliteit/opslag')({ db }), huis = { code: 'A', name: 'Huis A', type: 'hotel', city: 'Porto', rooms: [{ id: 'r', name: 'Kamer', price: 100, available: true }] };
  const ctx = { opslag, klok: () => Date.now(), lucht: () => ({ mijnOrders: async () => ({ orders: [] }), vluchtTijden: () => null }), opdrachtMet: () => null, kaartMet: () => null };
  Object.assign(ctx, require('../server/kern/mobiliteit/heelreis-volg')(ctx)); Object.assign(ctx, require('../server/kern/mobiliteit/heelreis-beeld')(ctx));
  assert.deepEqual(ctx.heelGevolg('lid-1', 'or1', null, 1), { regels: [], bijkomend: 0 }); assert.deepEqual(await ctx.heelMijn(session), { ok: true, reizen: [] });
  geenMeubilair(db, 'mobHeleReizen', 'het vervoer bij een vlucht opzoeken');
  const { invoer } = require('../server/kern/invoer').maakInvoer({ db, save: stil, crypto });
  assert.deepEqual([invoer.mijn('lid-1'), invoer.mijnRegels('lid-1')], [[], []]); geenMeubilair(db, 'reisInvoer', 'uw eigen onderdelen opvragen');
  const v = require('../server/kern/verblijf')({ db, save: stil, crypto, schoon: x => String(x || ''), findSupplier: c => (c === 'A' ? huis : null), notify: stil, notifySupplier: stil, sseToSupplier: stil, sseToCustomer: stil });
  const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  assert.deepEqual([v.mijnVerblijven('lid-1'), v.verblijfHerstel.eerder('lid-1', 'x'), v.verblijfVrij('A', 'r', dag(3), dag(5))], [[], null, true]);
  assert.equal(v.verblijfAnnuleer('lid-1', 'x').status, 404); assert.deepEqual(v.receptie(huis).aanvragen, []);
  geenMeubilair(db, 'verblijven', 'uw kamers opvragen');
  /* TEGENPROEF: het schrijfpad blijft heel, en lezen vindt daarna wat er staat. */
  const b = v.verblijfBoek(session, 'Zwaluw', { supplierCode: 'A', roomId: 'r', aankomst: dag(3), vertrek: dag(5) }); assert.equal(b.ok, true);
  assert.equal(db.data.verblijven[0].id, b.verblijf.id); assert.equal(v.mijnVerblijven('lid-1').length, 1);
  opslag.bak('mobHeleReizen').push({ id: 'h1' }); assert.equal(opslag.lees('mobHeleReizen')[0].id, 'h1'); assert.equal(opslag.lees('mobHeleReizen'), db.data.mobHeleReizen);
  db.data.mobHeleReizen = { stuk: true }; assert.throws(() => opslag.lees('mobHeleReizen'), /hoort een lijst te zijn/); assert.throws(() => opslag.lees('bestaatNiet'), /staat niet in het register/); assert.deepEqual(opslag.lees('mobFavorieten'), {});
});

test('reis: uw plekken en een open dag opvragen legt geen lijst aan', () => {
  const db = { data: { suppliers: [] } }, opslag = require('../server/kern/mobiliteit/opslag')({ db }), session = { key: 'lid-1', tier: 'rtg' };
  const p = require('../server/kern/mobiliteit/plekken')({ db, opslag, schoon: (x, n) => String(x == null ? '' : x).trim().slice(0, n), haversine: () => 0, id: x => x + '1', save: () => {} });
  assert.deepEqual([p.favLijst(session).favorieten, p.plekLijst(null, session).plekken], [[], []]); assert.equal(p.plekBepaal({ favoriet: 'fv1' }, session).error, 'Onbekende favoriete plek.');
  geenMeubilair(db, 'mobFavorieten', 'uw bewaarde plekken opvragen');
  const D = require('../server/kern/activiteitendicht'), zaak = { activiteiten: [{ id: 'a' }] };
  assert.equal(D.dichtOp(zaak, '2027-03-10', 'a'), null); assert.deepEqual(Object.keys(zaak), ['activiteiten'], 'kijken of een dag dicht is schrijft niets bij de zaak');
  /* TEGENPROEF: bewaren en sluiten schrijven nog, en lezen vindt het daarna. */
  assert.equal(p.favZet(session, { naam: 'Werk', plek: { lat: 1, lng: 2 } }).ok, true); assert.deepEqual(p.favLijst(session).favorieten.map(f => f.naam), ['Werk']);
  assert.equal(D.sluit(zaak, { datum: '2027-03-10', activiteitId: 'a' }).ok, true); assert.equal(D.dichtOp(zaak, '2027-03-10', 'a').datum, '2027-03-10');
});

/* ============================================================================
   DE MARKETINGBALIE EN WAT ZIJ LEEST (22 december 2026).

   Op PostgreSQL was het marketingscherm van een zaak een 500: het las sites,
   notities, aangiftes, post en werkruimtes, en elk daarvan legde bij de eerste
   blik een lege bak aan zonder save(). De lokale opslag liet dat zitten, dus
   geen enkele gewone toets zag het. Hieronder per eigenaar: alle lezers en alle
   weigeringen op een verse opslag, en daarna een schrijver die wel landt.
   ========================================================================== */
const niets = (db, wat) => assert.deepEqual(db.data, {}, wat + ' schept niets');
const schoonTekst = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

test('webmaker: sites, cijfers, versies, spoor en de browser lezen schept niets', () => {
  const db = { data: {} }; let bewaard = 0;
  const w = require('../server/kern/webmaker')({ db, save: () => { bewaard++; }, crypto: require('node:crypto'), schoon: schoonTekst, media: null });
  assert.deepEqual(w.mijn('lid'), []);
  assert.equal(w.haal('lid', 'x'), null);
  for (const f of ['cijfers', 'versies', 'spoorVan', 'publiceer', 'offline']) w[f]('lid', 'x');
  w.gids(); w.zoek('t'); w.open('taart.rtg'); w.zaakVanAdres('taart.rtg'); w.eigenaarVanAdres('taart.rtg'); w.idVanAdres('taart.rtg');
  w.adresVanZaak('KIK'); w.siteVanZaak('KIK'); w.siteVoorHost('taart.nl'); w.webOverzicht(); w.planVeeg(); w.fotos('lid');
  niets(db, 'elke lezer en elke weigering van de webmaker');
  assert.equal(bewaard, 0);
  w.verwijder('lid', 'x');
  niets(db, 'een site verwijderen die er niet is');
  /* Zoeken TELT met opzet (kern/webmaker-vindbaar.js), en bewaart dat dan ook. */
  bewaard = 0; w.zoek('taart');
  assert.equal(bewaard, 1, 'een getelde zoekopdracht wordt bewaard en blijft niet in het geheugen hangen');

  /* TEGENPROEF: bouwen schrijft nog, en de lezers vinden het daarna. */
  const uit = w.bewaar('lid', { titel: 'Taart', adres: 'taart', blokken: [] });
  assert.equal(uit.ok, true, uit.error || '');
  assert.equal(db.data.ledenSites.lijst.length, 1, 'de site staat echt in db.data');
  assert.equal(w.mijn('lid').length, 1);
  assert.ok(bewaard > 1);
});

test('webmaker: ook met een site die er AL is legt geen enkele lezer iets aan', () => {
  /* De toets hierboven vraagt naar een site die niet bestaat, en dan komen de lezers per
     site nooit aan de beurt. Een zaak met een nieuwe site, zonder trefwoorden, versies of
     tellingen, is juist de gewone stand van de eerste dag; op PostgreSQL was dat een 500. */
  const db = { data: {} };
  const w = require('../server/kern/webmaker')({ db, save: () => {}, crypto: require('node:crypto'), schoon: schoonTekst, media: null });
  assert.equal(w.bewaar('zaak:KIK', { titel: 'Taart', adres: 'taart', blokken: [] }).ok, true);
  const site = w.mijn('zaak:KIK')[0], id = site.id;
  /* Kaal: alleen de site zelf, zonder de bakken die een schrijver intussen kan hebben gemaakt. */
  db.data.ledenSites = { lijst: db.data.ledenSites.lijst };
  const voor = structuredClone(db.data);
  const lezers = {
    'eigen lijst': () => w.mijn('zaak:KIK'), 'een site openen': () => w.haal('zaak:KIK', id), cijfers: () => w.cijfers('zaak:KIK', id),
    versies: () => w.versies('zaak:KIK', id), spoor: () => w.spoorVan('zaak:KIK', id), 'alle sites': () => w.webOverzicht(), gids: () => w.gids(),
    beschrijving: () => w.vindbaar.van(id), verschenen: () => w.vindbaar.verschenen(id),
    'site van de zaak': () => w.siteVanZaak('KIK'), adres: () => w.adresVanZaak('KIK'), planklok: () => w.planVeeg()
  };
  for (const [wat, lees] of Object.entries(lezers)) { lees(); assert.deepEqual(db.data, voor, wat + ' schept niets bij een bestaande site'); }
  /* TEGENPROEF: elk van deze lezers kreeg de site echt te pakken, en schrijven landt nog. */
  assert.equal(w.haal('zaak:KIK', id).id, id);
  for (const f of ['cijfers', 'versies', 'spoorVan']) assert.equal(w[f]('zaak:KIK', id).status, undefined, f + ' bereikte de site');
  assert.equal(w.vindbaar.zet(id, { beschrijving: 'Taart op bestelling.', trefwoorden: ['taart'] }, 'mgr').ok, true);
  assert.equal(w.vindbaar.van(id).beschrijving, 'Taart op bestelling.');
});

test('klantenboek: het boek van een zaak zonder notities openen schept niets', () => {
  const db = { data: {} };
  const k = require('../server/kern/klantenboek')({ db, save: () => {}, scho: schoonTekst, ordersVanZaak: () => [],
    boekingenVanZaak: () => [{ customerCodename: 'Rode Vos', paid: true, price: 12, at: '2026-12-01' }] });
  assert.equal(k.klantenboek('KIK')[0].notitie, null);
  assert.equal(k.klantNotitie('KIK', {}).status, 400);
  niets(db, 'het klantenboek lezen');
  assert.equal(k.klantNotitie('KIK', { codenaam: 'Rode Vos', tekst: 'Zit graag bij het raam.' }).ok, true);
  assert.equal(k.klantenboek('KIK')[0].notitie, 'Zit graag bij het raam.', 'een notitie schrijven landt nog');
});

test('loonaangifte: teruglezen en een onbekende aangifte indienen schept geen lijst', () => {
  const db = { data: {} }, opslag = require('../server/kern/payroll/opslag')({ db });
  const a = require('../server/kern/payroll/aangifte').maakAangifte({ opslag, save: () => {}, nu: () => '2026-12-22T10:00:00Z' });
  assert.deepEqual(a.vanZaak('KIK'), []);
  assert.equal(a.haal('x'), null);
  assert.equal(a.dienIn('x', 'Iris', 'BD-2026').status, 404);
  niets(db, 'de aangiftelezers');
  opslag.bak('payrollAangiftes').push({ id: 'A1', code: 'KIK', periode: '2026-11', totalen: {} });
  assert.equal(a.vanZaak('KIK').length, 1, 'en een echte aangifte wordt gewoon gevonden');
});

test('rtmail: een lege inbox, de mappen, de gesprekken, de leidingsplek en de teams lezen schept niets', () => {
  const db = { data: {} }, crypto = require('node:crypto'), save = () => {};
  const rtmail = require('../server/kern/rtmail')({ db, save, crypto, integriteitSleutel: Buffer.alloc(32, 1) });
  const vak = require('../server/kern/rtmail-vak')({ db, save, rtmail });
  const draad = require('../server/kern/rtmail-draad')({ db, save, rtmail, vak });
  assert.deepEqual(rtmail.postvak('kik'), []);
  assert.deepEqual(rtmail.verzonden('kik'), []);
  assert.equal(rtmail.ongelezen('kik'), 0);
  assert.ok(rtmail.lees('kik', 'x').error);
  assert.ok(rtmail.workflow('kik', 'x', {}).error);
  assert.deepEqual(rtmail.leiding.post('kik'), []);
  assert.equal(rtmail.leiding.ongelezen('kik'), 0);
  assert.ok(rtmail.leiding.lees('kik', 'x').error);
  vak.lijst('kik', {}); vak.tellingen('kik'); vak.zoek('kik', 'iets');
  for (const f of ['verplaats', 'etiket', 'ster', 'sluimer']) vak[f]('kik', 'x', 'archief', true);
  draad.lijst('kik'); draad.draad('kik', 'x'); draad.draadVan('kik', 'x'); draad.beantwoord('kik', 'x', { tekst: 'Dag.' });
  const team = require('../server/kern/rtmail-team')({ db, save, crypto, rtmail, findSupplier: () => null, CODENAMES: [] });
  const ik = { key: 'user-1', soort: 'partner', codenaam: 'Rode Vos' };
  assert.deepEqual(team.mijn(ik).teams, []);
  assert.equal(team.teamMet('x'), null);
  assert.equal(team.teamOpAdres('balie@partner.rtg'), null);
  for (const r of [team.maak(ik, {}), team.hef(ik, 'x'), team.lidZet(ik, 'x', 'user-2', 'Uil', true), team.verlaat(ik, 'x')]) assert.ok(r.error);
  /* De concepten en de instellingen van een postvak: het tabblad Concepten van de zaak opent hier. */
  const schrijf = require('../server/kern/rtmail-schrijf')({ db, save, crypto, rtmail, vrij: null, teamOpAdres: team.teamOpAdres });
  assert.deepEqual([schrijf.concepten('kik@partner.rtg'), schrijf.losMaken('kik@partner.rtg', 'zaak')], [[], []]);
  schrijf.instellingen('kik@partner.rtg');
  for (const r of [schrijf.gooiWeg('kik@partner.rtg', 'x'), schrijf.verstuur('kik@partner.rtg', 'x'), schrijf.bewaar('kik@partner.rtg', { id: 'x', tekst: 'Dag.' })]) assert.ok(r.error);
  niets(db, 'de lezers en weigeringen van RTMAIL');

  /* TEGENPROEF: gewone post, een concept en beperkte post landen allemaal nog op hun plek. */
  const c = schrijf.bewaar('kik@partner.rtg', { onderwerp: 'Menu', tekst: 'Dag.' });
  assert.equal(c.ok, true, c.error || '');
  assert.deepEqual(schrijf.concepten('kik@partner.rtg').map((x) => [x.id, x.tekst]), [[c.concept.id, 'Dag.']]);
  assert.equal(schrijf.bewaar('kik@partner.rtg', { id: c.concept.id, tekst: 'Goedendag.' }).concept.tekst, 'Goedendag.');
  assert.equal(schrijf.gooiWeg('kik@partner.rtg', c.concept.id).ok, true);
  assert.deepEqual(db.data.rtmailSchrijf.concepten, [], 'weggooien haalt hem echt weg');
  rtmail.systeemStuur('kik', 'Welkom', 'Dag.', 'systeem');
  assert.equal(rtmail.postvak('kik').length, 1);
  assert.equal(db.data.rtmail.berichten.length, 1);
  const t = team.maak(ik, { naam: 'Balie' });
  assert.equal(t.ok, true, t.error || '');
  assert.equal(db.data.rtmailTeams.teams.length, 1, 'een team oprichten landt nog');
  assert.equal(team.hef(ik, t.team.id).ok, true);
  assert.deepEqual(db.data.rtmailTeams.teams, [], 'en opheffen haalt het echt weg');
});

test('werk os: een onbekende werkruimte openen schept geen werkruimtelijst', () => {
  const db = { data: {} };
  const { werkruimtes, werkruimtesKijk } = require('../server/kern/tenant/opslag')({ db });
  const { ruimteVan, beheerVan, lidVan } = require('../server/bedrijf/deuren')({ kern: {}, W: werkruimtesKijk,
    eigenVeld: (o, k) => (Object.hasOwn(o, k) ? o[k] : null), sleutels: { zoek: () => null } });
  const req = { body: { werkruimte: 'BESTAATNIET', beheerToken: 'x', lidToken: 'x' }, session: {} };
  assert.equal(ruimteVan(req), null);
  for (const deur of [beheerVan, lidVan]) {
    let status = 200;
    deur(req, { status(n) { status = n; return this; }, json() { return this; } });
    assert.ok(status >= 400, 'de deur weigert');
  }
  const KETEN = require('../server/bedrijf/zaakketen');
  assert.deepEqual(KETEN.ruimtesVanZaak(werkruimtesKijk(), 'KIK', KETEN.zoekers({}, db)), [], 'en een zaak zonder werkruimte vindt er geen');
  niets(db, 'een onbekende werkruimte');
  werkruimtes().W1 = { code: 'W1' };
  assert.deepEqual(Object.keys(db.data.werkruimtes), ['W1'], 'een werkruimte neerzetten landt nog');
});

test('werk os: elke route van de echte laag, met een code die niet bestaat, schept geen werkruimtelijst', async () => {
  /* Hierboven krijgen de deuren hun leestoegang van de toets. Hier krijgen ze die van de
     laag zelf (server/bedrijf/index.js), precies zoals de server hem ophangt. De
     opslagfuncties die een route verder nog kent, doen hier niets: het gaat om db.data. */
  const db = new Proxy({ data: {} }, { get: (doel, naam) => (naam in doel ? doel[naam] : () => undefined) }), routes = {};
  const app = new Proxy({}, { get: () => (pad, ...h) => { if (typeof pad === 'string' && h.length) routes[pad] = h[h.length - 1]; return app; } });
  require('../server/bedrijf')({ app, db, save: () => {}, crypto: require('node:crypto'), schoon: schoonTekst, bijeen: (werk) => werk(),
    auth: (q, s, verder) => verder && verder() });
  niets(db, 'de laag ophangen');
  const paden = Object.keys(routes).filter((p) => p !== '/api/bedrijf/werkruimte/maak');
  assert.ok(paden.length > 140, 'de laag hing echt op: ' + paden.length + ' routes');
  const geweigerd = [];
  for (const pad of paden) {
    let status = 200;
    const res = { status(n) { status = n; return this; }, json() { return this; }, set() { return this; }, setHeader() {}, end() {}, send() { return this; } };
    await routes[pad]({ body: { werkruimte: 'WAAAAA', beheerToken: 'x', lidToken: 'x' }, query: {}, params: {}, headers: {}, session: {}, get: () => '' }, res, () => {});
    if (status >= 400) geweigerd.push(pad);
    niets(db, pad);
  }
  assert.ok(geweigerd.length > 130, 'en de deuren weigerden echt: ' + geweigerd.length);
  await routes['/api/bedrijf/werkruimte/maak']({ body: { naam: 'Proef', idem: 'een-lange-sleutel-1' }, headers: {}, session: {}, get: () => '' },
    { status() { return this; }, json() { return this; } }, () => {});
  assert.equal(Object.keys(db.data.werkruimtes || {}).length, 1, 'tegenproef: een werkruimte maken landt');
});

test('onderneming en concern: zoeken naar wat er niet is schept geen lijst en geen tak', () => {
  const crypto = require('node:crypto'), db = { data: {} };
  const o = require('../server/kern/onderneming')({ db, save: () => {}, crypto, schoon: schoonTekst, findSupplier: () => null, beheertZaak: () => false,
    ordersVanZaak: () => [], boekingenVanZaak: () => [], staffLijst: () => [], codenaamVan: () => 'Rode Vos', tierVan: () => 'rtg' });
  assert.equal(o.ondernemingVind('x'), null);
  assert.deepEqual(o.ondernemingVanEigenaar('user-1'), []);
  assert.equal(o.ondernemingVanZaak('KIK'), null);
  assert.ok(o.ondernemingAchterZaak('KIK'));
  o.catalogusWensen();
  const c = require('../server/kern/concern')({ db, save: () => {}, crypto, schoon: schoonTekst, findSupplier: () => null, vandaag: () => '2026-12-22' });
  assert.equal(c.entiteitVind('x'), null);
  assert.deepEqual(c.entiteitVanEigenaar('user-1'), []);
  assert.deepEqual(c.entiteitAlle(), []);
  niets(db, 'zoeken in ondernemingen en entiteiten');

  const nieuw = o.ondernemingNieuw('user-1', { naam: 'Taart', land: 'NL', rechtsvorm: 'eenmanszaak' });
  assert.equal(nieuw.ok, true, nieuw.error || '');
  assert.equal(db.data.ondernemingen.length, 1, 'een onderneming aanmaken landt nog');
  const e = c.entiteitNieuw('user-1', { naam: 'Taart BV', land: 'NL', rechtsvorm: 'bv' });
  assert.ok(e.entiteit, e.error || '');
  assert.equal(c.entiteitAlle().length, 1, 'en een entiteit ook');
});

/* Op een verse PostgreSQL-database gaf het scherm Facturen elke zaak en elk lid een fout tot de eerste factuur van
   het hele huis er was, en Ondernemen in Werk OS tot de eerste betaling (tot 27 december 2026). */
test('facturen: een lijst, een zoekactie en een weigering scheppen geen register en geen teller', async () => {
  const db = { data: {} }, zaak = { code: 'KIK', name: 'Kikunoi', type: 'restaurant' };
  /* Factureren gaat door de fysieke collectiepoort; deze doet na wat de echte doet: het werk op een kopie, en pas na een ja vastleggen. */
  const LEEG = { facturen: () => [], factuurTeller: () => 0, suppliers: () => [zaak] };
  const bewerkCollectie = async (vorm, werk) => {
    const namen = Object.keys(vorm), bestaat = Object.fromEntries(namen.map((n) => [n, n === 'suppliers' || Object.hasOwn(db.data, n)]));
    const w = Object.fromEntries(namen.map((n) => [n, structuredClone(db.data[n] ?? LEEG[n]())]));
    const r = werk(w, { bestaat });
    for (const n of namen) if (n !== 'suppliers') db.data[n] = w[n];
    return r;
  };
  const f = require('../server/kern/facturatie').maakFacturatie({ db, save: () => {}, bewerkCollectie, crypto: require('node:crypto'), findSupplier: (c) => (c === 'KIK' ? zaak : null) });
  assert.deepEqual([f.voorSupplier('KIK').verkocht, f.voorSupplier('KIK').gekocht, f.voorLid('lid-1').facturen, f.vind('f1')], [[], [], [], null]);
  assert.match((await f.ai({ supplierCode: 'KIK' }, 'hoeveel btw is het dit jaar?')).antwoord, /0 facturen/);
  assert.match((await f.ai({ key: 'lid-1' }, 'hoeveel facturen heb ik?')).antwoord, /0 facturen/);
  assert.equal(f.classificeer('f1', 'lid-1', 'prive').status, 404);
  assert.equal(f.factuurBetaald('f1', 'KIK', true).status, 404);
  assert.ok((await f.boek({ verkoperCode: 'KIK', regels: [], totaal: 0 })).error, 'zonder bedrag komt er geen factuur');
  niets(db, 'facturen lezen en weigeren');

  const nieuw = (await f.boek({ verkoperCode: 'KIK', koper: { key: 'lid-1' }, omschrijving: 'Diner', totaal: 85 })).factuur;
  assert.match(nieuw.nummer, /-000001$/);
  assert.deepEqual([db.data.facturen.length, db.data.factuurTeller, f.voorSupplier('KIK').stats.omzet, f.voorLid('lid-1').telling], [1, 1, 85, 1], 'tegenproef: boeken landt');
  assert.equal(f.factuurBetaald(nieuw.id, 'KIK', true).ok, true);
  assert.equal(db.data.facturen[0].betaald, true, 'en afboeken gaat over de echte rij');
});

test('betaalwaarheid: een betaling opzoeken, tellen of nalopen die er niet is, schept geen kaart', async () => {
  const db = { data: {} };
  const w = require('../server/kern/betaalwaarheid')({ d: () => db.data, save: () => {}, crypto: require('node:crypto'), betaal: {} });
  assert.deepEqual([w.van('BW-1'), w.vanActor('BW-1', 'lid:1')], [null, null]);
  assert.equal(w.openstaand().aantal, 0);
  assert.equal((await w.controleAfronden({ betalingId: 'BW-1', door: 'Kantoor', reden: 'nagekeken bij de bank' })).status, 404);
  assert.equal((await w.ronde()).bekeken, 0);
  niets(db, 'een betaling zoeken');

  const r = w.maak({ actor: 'lid:1', idem: 'sleutel-1', centen: 1200, bronRef: 'factuur:1' });
  assert.deepEqual(Object.keys(db.data.betaalWaarheid), [r.id], 'tegenproef: een betaling aanmaken landt');
  assert.equal(w.van(r.id), r, 'en de lezer geeft daarna de echte rij');
  assert.equal(w.maak({ actor: 'lid:1', idem: 'sleutel-1', centen: 1200, bronRef: 'factuur:1' }), r, 'twee keer dezelfde sleutel is een betaling');
});
