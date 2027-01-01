/* EEN NAAM UIT EEN VERZOEK VINDT ALLEEN WAT ER ECHT STAAT.

   WAT HIER BEWEZEN WORDT
   1. Het slot zelf (server/lib/voorouderslot.js): een gewoon object heeft geen
      doorgang meer naar zijn voorouder, en aan wat alle objecten delen komt niets
      bij. Wat het met opzet openlaat blijft werken.
   2. De server gaat dicht vóór er een module van het huis geladen is. Een slot dat
      later valt, laat alles wat eerder een verwijzing pakte buiten beschouwing.
   3. Per adres: een bijzondere naam krijgt HETZELFDE antwoord als een naam die
      niemand kent. Dat is strenger dan "geen fout": een route die er een rij onder
      vindt, zegt 200 waar 404 hoort. Waar een route iets AANMAAKT onder de naam die
      zij krijgt, weigert zij deze namen met een gewone zin (NAAM_KAN_NIET).
   4. Een soort die niet op de lijst staat (een vergunning, een toeslag, een melding)
      wordt geweigerd, hoe hij ook heet.
   5. Een verzoek zonder leesbaar lijf en een sleutel van buiten krijgen ook gewoon hun
      eigen antwoord.
   6. En de volgende bezoeker merkt er niets van: niet aan wat alle objecten delen, en
      ook niet in de eigen gegevens van het huis (een zaal in de Residence).

   WAT HIER NIET BEWEZEN WORDT: dat elke opzoeking in het huis eigenVeld gebruikt. Twee
   vormen zijn aan de tekst te herkennen (zie VORMEN), en die komen niet meer voor. Een
   keuzelijst van het huis (in hoofdletters) valt daar buiten: die is zelf zonder voorouder
   gemaakt. Voor alles daarbuiten staat het slot er.

   Draai los: node --test test/voorouderslot.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startServer, stopNet, maakBetaaldRtgTestaccount, kantoorAlsPersoon } = require('./helper');
const { OWNER_EMAIL } = require('../server/eigenaar');
const { eigenVeld, kanSleutel, NAAM_KAN_NIET } = require('../server/kern/util');
const eersteDag = require('./lib/eerste-dag');

const HUIS = path.join(__dirname, '..');
const NAMEN = ['__proto__', 'constructor', 'prototype', 'toString'], ONBEKEND = 'zzonbekend', NERGENS = 'zznergens';
/* Voluit, en niet bij de taal opgevraagd: anders keurt de huisregel zichzelf goed. */
const ALLE_NAMEN = [...NAMEN, 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable',
  '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__'];

test('het slot: geen doorgang naar de voorouder, en er komt niets bij', () => {
  const uit = JSON.parse(execFileSync(process.execPath, ['-e', `
    'use strict';
    const proef = f => { try { return f(); } catch (e) { return e.name; } };
    const voor = { doorgang: '__proto__' in {}, open: Object.isExtensible(Object.prototype) };
    require('./server/lib/voorouderslot').sluit();
    const kaart = {}, assign = Object.assign;
    console.log(JSON.stringify({ voor,
      gevonden: typeof kaart['__proto__'],
      voorouder: proef(() => { Object.prototype.erbij = 1; return 'gelukt'; }),
      functie: proef(() => { kaart['constructor'].erbij = 1; return 'gelukt'; }),
      hulp: proef(() => { kaart['hasOwnProperty'].erbij = 1; return 'gelukt'; }),
      bezoeker: [typeof ({}).erbij, typeof Object.erbij],
      leegObject: proef(() => Object.getPrototypeOf({ __proto__: null }) === null),
      uitJson: proef(() => { const x = JSON.parse('{"__proto__":{"erbij":1}}'); return [Object.keys(x), typeof x.erbij, typeof ({}).erbij]; }),
      vervangen: [proef(() => { Object.assign = () => 'anders'; return 'gelukt'; }), Object.assign === assign],
      weghalen: proef(() => { delete Object.prototype.toString; return 'gelukt'; }),
      eigenTekst: proef(() => { const o = {}; o.toString = () => 'van mij'; return [String(o), String({})]; })
    }));`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
  assert.deepEqual(uit, {
    voor: { doorgang: true, open: true },       // zonder het slot staat het open: anders bewijst de rest niets
    gevonden: 'undefined',
    voorouder: 'TypeError', functie: 'TypeError', hulp: 'TypeError',
    bezoeker: ['undefined', 'undefined'],
    leegObject: true,
    uitJson: [['__proto__'], 'undefined', 'undefined'],
    vervangen: ['TypeError', true], weghalen: 'TypeError',
    eigenTekst: ['van mij', '[object Object]']   // verzegeld en niet bevroren: een object mag zijn eigen tekst hebben
  });
});

test('de huisregel per opzoeking: niets gevonden, en er mag ook niets onder ontstaan', () => {
  for (const naam of ALLE_NAMEN) {
    assert.equal(eigenVeld({}, naam), undefined, naam);
    assert.equal(kanSleutel(naam), false, naam);
  }
  for (const naam of [ONBEKEND, '', null, 'tostring', 'Constructor', 'to string']) assert.equal(kanSleutel(naam), true, String(naam));
  assert.equal(eigenVeld({ [ONBEKEND]: 1 }, ONBEKEND), 1);
});

test('twee vormen zoeken langs de voorouder, en ze komen niet meer voor', () => {
  const VORMEN = [
    // in wat een functie teruggeeft: kaart()[String(naam)]
    /[\w$]\((?:'[^']*'|[^()'])*\)\[String\((?:[^()]|\([^()]*\))+\)\](?!\s*=[^=])/,
    // met een veld van het verzoek zelf: kaart[req.body.naam], kaart[String(b.naam || '')]
    /(?<=[a-z\d)\]]|\?\.)\[(?:String\((?:\((?:req\.)?body \|\| \{\}\)|(?:req\.)?body|b|d|g|data|input|hand)(?:\.| \|\|)(?:[^()]|\([^()]*\))*\)|\(?req\.body\b[^\][]*)\](?!\s*=[^=])/
  ], raak = [], vindt = regel => VORMEN.some(v => v.test(regel.replace(/\bdelete [\w$.]+\[/g, 'weg(')));   // weghalen raakt alleen wat van het object zelf is
  const loop = map => { for (const e of fs.readdirSync(map, { withFileTypes: true })) {
    const pad = path.join(map, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'data'].includes(e.name)) loop(pad); continue; }
    if (e.name.endsWith('.js')) fs.readFileSync(pad, 'utf8').split('\n').forEach((regel, i) => { if (vindt(regel)) raak.push(path.relative(HUIS, pad) + ':' + (i + 1)); });
  } };
  for (const zoekt of ["const x = bak(e)[String(d.id || '')];", "eigen.kijk('kaart')[String(code)] || null", "const rek = h.rekeningen[String(b.rekeningId || '')];",
    'const wie = req.body.wie && s.g.profielen[req.body.wie] ? 1 : 0;', "(e.producten || {})[String((req.body || {}).product || '')]"]) assert.ok(vindt(zoekt), zoekt);
  for (const niet of ['kaart()[String(id)] = rij;', 'kaart[req.body.naam] = rij;', 'delete k.menu[req.body.datum];', "SOORTEN[String(b.soort || '')]", 'x[String(teller)]'])
    assert.ok(!vindt(niet), niet);
  loop(path.join(HUIS, 'server'));
  assert.deepEqual(raak, [], 'zoek met eigenVeld (server/kern/util.js)');
});

/* Modules die zelf een rij opzoeken of aanmaken met een naam van buiten. */
test('een bijzondere naam is geen reactie, geen nummer in het leerhuis en geen schaduwregel', () => {
  const kern = pad => require('../server/kern/' + pad), niet = () => assert.fail('hier wordt niets bewaard');
  const reactie = teken => kern('comm/deelnemer').maakDeelnemer({ eis: () => ({ id: 'g' }), B: () => ({ g: [{ id: 'b', van: 'x' }] }), save: niet }).reactie('user-1', 'g', 'b', teken);
  for (const naam of ALLE_NAMEN) {
    if (naam.length <= 8) assert.throws(() => reactie(naam), /Welke reactie/, naam);   // langer kapt een reactie zelf af
    assert.throws(() => kern('leerhuis/hulp').eisId(naam), { status: 400 }, naam);
    const regels = kern('commercie/schaduw').maakSchaduw({ db: { data: {} }, save: niet });
    for (const uit of [regels.zetModus(naam, 'SCHADUW', 'ik'), regels.stelVrij(naam, 'een reden van genoeg tekens', 'ik')])
      assert.deepEqual(uit, { status: 400, error: NAAM_KAN_NIET }, naam);
  }
  assert.equal(kern('leerhuis/hulp').eisId(ONBEKEND), ONBEKEND);
});

/* Een overzicht dat groepeert op wat een ander intypte (een stad, een menurubriek, een
   kostenplaats, een hashtag) telt een bijzonder woord gewoon mee. In een gewone kaart
   stond daar al iets, en dan viel het hele overzicht om: ook voor de anderen erin. */
test('een vrij woord bederft geen gedeeld overzicht', () => {
  const WOORD = 'constructor', at = new Date().toISOString(), kern = pad => require('../server/kern/' + pad);
  const bron = { crypto: require('node:crypto'), save: () => assert.fail('een overzicht bewaart niets') };

  assert.equal(kern('avond/keuzeweging').prijsPP({ menu: [{ cat: WOORD, price: 9 }, { cat: 'Hoofdgerecht', price: 20 }] }), 2000);

  const club = (id, stad) => ({ id, code: id, naam: id, stad, sport: 'voetbal', status: 'actief' });
  assert.deepEqual(kern('rtfclubs')({ ...bron, db: { data: { rtfClubs: [club('een', 'Gent'), club('twee', WOORD), club('drie', WOORD)] } } })
    .rtfclubs.overzicht().steden.map(s => [s.stad, s.clubs.length]), [['Gent', 1], [WOORD, 2]]);

  const pulse = { data: { pulse: { posts: [1, 2].map(id => ({ id, key: 'lid-' + id, at, tekst: '#' + WOORD, tags: [WOORD], likes: {}, reacties: [], melders: [] })) } } };
  assert.deepEqual(kern('pulse')({ ...bron, db: pulse }).pulseFeed('lid-1', 'ontdek').trending, [{ tag: WOORD, n: 2 }]);
  assert.match(kern('redactie/hoofdredacteur')({ db: pulse, RUBRIEKEN: [] }).nieuwstips().tips[0].tip, /#constructor .*2 berichten/);

  const verkoop = [{ at, total: 12, actor: WOORD, items: [{ name: WOORD, qty: 3 }] }];
  const shift = kern('fiscaal/shiftbeeld')({ dagrapport: () => ({ datum: at.slice(0, 10) }), dagVanBon: (s, x) => String(x).slice(0, 10), ordersVoor: () => [], posVerkopenVan: () => verkoop,
    reserveringen: () => [], verblijven: () => [], rondEuro: x => x })({ code: 'PROEF' });
  assert.deepEqual([shift.toppers, shift.team], [[{ naam: WOORD, aantal: 3 }], [{ naam: WOORD, omzet: 12 }]]);
  assert.deepEqual(kern('retail/vloerbeeld')({ verkopenVanZaak: () => verkoop, vandaag: () => at.slice(0, 10), rond: x => x })
    .retailStats({ code: 'PROEF' }).bestsellers, [{ naam: WOORD, aantal: 3 }]);

  const bon = pickup => ({ pickup, at, table: WOORD, items: [{ id: WOORD, name: 'Soep', qty: 1 }] });
  const regels = kern('events/coach')({ sectiesForOrder: () => ['warm'], SECTIE_MIN: { warm: 8 } })
    .coachRules({ menu: [{ id: WOORD, sectie: 'warm' }] }, [bon('A1'), bon('A2')]);
  assert.ok(regels.some(r => /Maak 2× Soep/.test(r)) && regels.some(r => r.startsWith(WOORD + ' heeft 2 bonnen')), regels.join(' | '));

  const kamer = { at, actor: WOORD, room: WOORD, method: 'kamer', total: 5 };
  const kassa = kern('leverancier/zaak')({ ...bron, db: { data: { posSales: { PROEF: [kamer, kamer] }, rides: [] } }, ordersVanZaak: () => [] }).posDay('PROEF');
  assert.deepEqual([kassa.byActor[WOORD], kassa.openRooms[WOORD]], [10, { total: 10, count: 2 }]);

  const weefsel = kern('stadsweefsel/kansen')({ ...bron, nu: () => at, d: () => ({}), obj: {}, zkn: {}, werk: {}, ond: {}, sim: {}, geo: {
    plaats: () => ({ binnenStad: true, gebiedId: 'g', zone: { id: 'z', naam: 'Haven' } }), pad: () => [{ niveau: 'wijk', id: 'w', naam: WOORD }] } });
  weefsel.bronnenKoppel({ vacatures: () => [1, 2].map(() => ({ func: WOORD, bedrijf: 'Proef', loc: { lat: 38.9, lng: 1.4 } })) });
  assert.deepEqual(weefsel.werkKaart().map(w => [w.wijk, w.vacatures, w.functies[WOORD]]), [[WOORD, 2, 2]]);

  const rit = { organisatie: 'PROEF', gemaakt: at, status: 'klaar', prijs: 900, km: 4, van: {}, naar: {}, kostenplaats: WOORD, medewerkerNaam: WOORD };
  // sinds de zakenritfactuur leest dit overzicht de stand van de factuur uit het buurdeel, zoals in mobiliteit/index.js
  const mob = { schoon: (t, n) => String(t).slice(0, n), nu: () => at, findSupplier: () => null,
    co2Van: () => ({ gram: 1 }), opslag: { bak: () => [rit, rit] } };
  const zakelijk = kern('mobiliteit/zakelijk')(Object.assign(mob, kern('mobiliteit/zakenfactuur')(mob))).zakelijkOverzicht('PROEF');
  assert.deepEqual([zakelijk.perKostenplaats.map(k => [k.kostenplaats, k.aantal]), zakelijk.perMedewerker.map(m => m.aantal)], [[[WOORD, 2]], [2]]);

  const stad = { projecten: [], vrijwilligers: [], bronnen: [], uitgaven: [], incidenten: [], partners: [], casussen: [1, 2].map(() => ({ stad: 's', soort: 'zorg', wijk: WOORD })) };
  assert.equal(kern('rtfos/rapport')({ euro: x => x, S: () => stad }).cijfersVan('s').hulpvragen.perWijk[WOORD], 2);
});

/* Een looncomponent of een rol die niemand kent, is onbekend: hij telt niet als gevonden. */
test('een bijzondere naam is geen looncomponent en geen rol', () => {
  const invoer = require('../server/kern/payroll/motor-invoer'), { teamGereed } = require('../server/kern/leerhuis/gereedheid');
  for (const naam of [ONBEKEND, ...ALLE_NAMEN]) {
    assert.deepEqual(invoer({ invoer: [{ component: naam, centen: 500 }], contract: {}, componenten: { loon: { naam: 'Loon', soort: 'bruto' } } }),
      { regels: [], stappen: [], onbekend: [naam] }, naam);
    const [regel] = teamGereed({ rollen: {}, personen: {} }, { [naam]: 1, ['rol-' + naam]: 1 }, Date.now()).regels.filter(r => r.rol === naam);
    if (naam !== '__proto__') assert.deepEqual([regel.bestaat, regel.bron], [false, 'rol ' + naam + ' (onbekend)'], naam);   // die naam is in zo'n lijst geen rol maar een voorouder
  }
});

/* Per deur: het adres en wat er in het verzoek staat, met de naam op de plek waarmee de
   route zoekt. */
const ZOEKT = {
  lid: naam => [
    ['/api/labfonds/doneer', { locId: naam, bedrag: 5 }],
    ...['stand', 'plattegrond', 'momenten', 'sponsors'].map(wat => ['/api/member/sport/' + wat, { club: naam }]),
    ['/api/member/sport/sponsor', { club: naam, id: 'x' }],
    ['/api/member/sport/ticket/koop', { club: naam, wedstrijdId: 'x', vak: 'x' }],
    ['/api/residentie/betreed', { kamer: naam }],
    ['/api/flits/meld', { soort: naam, lat: 38.9, lng: 1.4 }],
    ['/api/gemeente/vergunning', { soort: naam, omschrijving: 'Een terras aan de kade', locatie: 'Kade 1' }],
    ['/api/overheid/subsidie', { regeling: naam, project: 'Een groen dak', bedrag: 100 }],
    ['/api/overheid/toeslag', { soort: naam, inkomen: 20000 }],
    ['/api/overheid/uitkering', { soort: naam }],
    ['/api/foundation/registratie/aanvragen', { type: naam, naam: 'Een huis', email: 'huis@voorbeeld.test' }],
    // dezelfde opzoeking, en de route struikelde over wat zij vond
    ...['theater/reacties', 'clips/reacties', 'muziek/uitgave/reacties', 'mediaos/aanwezig', 'mediaos/aanwezig/volg',
      'appstore/context/geef'].map(wat => ['/api/' + wat, { id: naam }]),
    ...['berichten', 'berichten/gelezen'].map(wat => ['/api/appstore/' + wat, { sleutel: naam }]),
    ...['nodig', 'start'].map(wat => ['/api/gegevens/' + wat, { soort: naam }]),
    ...['', '/pagina'].map(wat => ['/api/sociaal/object' + wat, { soort: naam, id: 'x' }]),
    ['/api/mediaos/wereld', { modus: naam }],
    ['/api/metingen/weg', { onderwerp: naam }],
    ['/api/plaats/hekken', { doel: naam }],
    ['/api/mall/bestel', { slug: naam, naam: 'Een lid', email: 'lid@voorbeeld.test', aantal: 1 }],
    ['/api/stad/melding', { zone: 'Oud-West', soort: naam, tekst: 'Een lantaarn is stuk' }],
    ['/api/beraad/hulp', { taak: naam }],
    ['/api/ov/regie/zet', { automaat: naam, aan: true }],
    ['/api/kantoorpakket/maak', { soort: 'tekst', sjabloon: naam }],
    ['/api/leerstof/vakken', { groep: naam }], ['/api/leerstof/vakken', { fase: naam }],
    ['/api/leerstof/oefen', { doel: naam }], ['/api/leerstof/herhaal', { doel: naam }], ['/api/leerstof/examen', { fase: naam }],
    ...['zet', 'toewijzen', 'staat', 'rahul', 'opgeven', 'kijk'].map(wat => ['/api/member/spel/' + wat, { id: naam }]),
    // een vaste keuzelijst: wat er niet op staat is geen keuze
    ['/api/member/ai/beleid', { beleid: naam }], ['/api/member/ai/bundel', { bundel: naam }],
    ['/api/review', { soort: naam, ref: 'x', score: 5 }],
    ['/api/mob/kaart/koop', { product: naam, vervoerder: 'x', lijnId: 'x' }],
    ...['nieuw', 'arcade-bord', 'arcade-score'].map(wat => ['/api/member/spel/' + wat, { soort: naam, spel: naam, score: 5 }]),
    ['/api/wereld/lijst', { soort: naam }], ['/api/wereld/lijst/zet', { soort: naam, codenaam: 'x' }], ['/api/wereld/rahul', { lens: naam }],
    ['/api/connection/vonk/call/start', { type: naam }],
    ['/api/nav/route', { van: { lat: 38.905, lng: 1.42 }, naar: { lat: 38.915, lng: 1.44 }, modus: naam }],
    ['/api/experience/intent/preview', { intent: naam, input: {} }],
    ['/api/gids/app', { pad: naam }],
    // een rij die een ander bewaarde
    ['/api/appstore/context/lees', { id: naam }], ['/api/commerce/overdracht/lees', { id: naam }],
    ['/api/festival/gast/passen', { festival: naam, editie: naam }], ['/api/festival/groep/mijn', { festival: naam, editie: naam }],
    ...['in', 'nodig', 'zet'].map(wat => ['/api/mediaos/samen/' + wat, { id: naam }]),
    ['/api/onderwijs/bewijs', { doel: naam }],
    ['/api/member/connect', { key: naam }],
    ['/api/thuis/wens', { id: naam }], ['/api/thuis/huis', { id: naam, huis: { titel: 'Een huis' } }],
    ['/api/member/magnaat/taak/start', { functieId: naam }],
    ...['start', 'rol', 'mijn', 'code', 'code/intrek', 'bedien', 'actie'].map(wat => ['/api/member/magnaat/teamkamer/' + wat,
      { id: naam, revisie: 1, commandoId: 'proef-1', rolId: 'x', actie: 'x' }]),
    ...['taak-zet', 'taak-maak', 'sessie-zet', 'sessie-staat', 'project-uitnodig', 'project-staat', 'project-antwoord', 'project-ai',
      'notitie'].map(wat => ['/api/member/leren/' + wat, { id: naam, tekst: 'Een regel', antwoord: 'x', akkoord: true, vrienden: ['x'] }]),
    ['/api/member/leren/schrijf-opdracht', { groep: naam }], ['/api/member/spel/sudoku-nieuw', { niveau: naam }],
    ['/api/avond/pols', { zaken: [naam] }]
  ],
  gezin: naam => [
    ['/api/foundation/gezin/geldschool/weekgeld', { pid: naam, centenPerWeek: 200 }],
    ['/api/foundation/gezin/ochtend/stap', { voor: naam, tekst: 'Een stap voor mezelf' }]
  ],
  kantoor: naam => [
    ['/api/command/alarm/stil', { id: naam, uren: 1, reden: 'een proef met een naam' }],
    ['/api/command/apipoort/intrekken', { id: naam, reden: 'een proef met een naam' }],
    ['/api/command/apipoort/roteer', { id: naam }],
    ['/api/command/stad', { naam }],
    ...[['architect', 'discipline'], ['studio', 'discipline'], ['hardware', 'discipline'], ['atelier', 'categorie']].map(([bureau, veld]) =>
      ['/api/office/' + bureau + '/maak', { [veld]: naam, naam: 'Een proef' }]),
    ['/api/office/bank/regels/update', { landen: { NL: { [naam]: 1 } }, versie: 'proef' }],
    ['/api/office/afdelingshotel/zet', { kamer: naam, naam: 'Een ander huis' }],
    ['/api/office/bank/rekening/bevries', { iban: naam, aan: true }],
    ['/api/office/beslisgeheugen/intrek', { id: naam, reden: 'een proef met een naam' }],
    ['/api/office/boardroom/genre', { functie: 'dom-sport', genre: naam, aan: true }],
    ['/api/office/boardroom/genre', { functie: naam, genre: 'hotel', aan: true }],
    ['/api/office/sport/kampen', { club: naam }],
    ['/api/office/sport/kamp/beslis', { club: naam, id: 'x', akkoord: true }],
    ['/api/office/weefsel/oefening', { soort: naam }],
    ['/api/office/weefsel/terugval/zet', { soort: naam, terugval: 'met de hand' }],
    ['/api/office/weefsel/voorziening/zet', { id: naam, open: true }],
    ...['zet', 'terug', 'geschiedenis'].map(wat => ['/api/command/beleid/' + wat, { id: naam, waarde: 5, reden: 'een proef met een naam' }]),
    ['/api/command/simulatie/beleid', { id: naam, waarde: 5 }],
    ['/api/command/recht/geef', { recht: naam, aan: 'Een collega', reden: 'een proef met een naam' }],
    ['/api/command/recht/nood', { recht: naam, reden: 'een proef met een naam' }],
    ...['voorstel', 'afbeelden'].map(wat => ['/api/command/overname/' + wat, { id: naam, afbeelding: {} }]),
    ['/api/command/gezondheid/controleer', { id: naam }],
    ['/api/command/canary/start', { id: naam, deel: 0.1 }],
    ['/api/office/kantoorpakket/maak', { soort: 'tekst', sjabloon: naam }],
    ...['kamer', 'kamer/ai'].map(wat => ['/api/office/' + wat, { id: naam, q: 'Hoe gaat het?' }]),
    ...['kamer', 'kamer/advies'].map(wat => ['/api/rtfkantoor/' + wat, { id: naam, vraag: 'Hoe gaat het?' }]),
    ...['gebruiker', 'vooruitblik'].map(wat => ['/api/office/kosten/' + wat, { drager: naam }]),
    ['/api/office/mob/module/zet', { id: naam, aan: true }], ['/api/office/mob/proef', { id: naam }],
    ...['verklaar', 'definitief'].map(wat => ['/api/office/payroll/run/' + wat, { runId: naam, soort: 'x', verklaring: 'een proef met een naam' }]),
    ['/api/office/service/foutsignaal/koppel', { signaal: naam, zaak: 'KIKUNOI' }],
    ['/api/office/stad/regime', { domein: naam, regime: 'x' }], ['/api/office/stad/scenario', { scenario: naam }],
    ['/api/office/stad/node/aanmeld', { zone: 'Oud-West', sensoren: [naam], doosNaam: 'Proef' }],
    ['/api/office/bank/partnerrail', { rail: naam, aan: false }],
    ['/api/office/bank/rekening/open', { soort: naam, codenaam: 'x', idem: 'proef-rekening-' + naam }],
    ['/api/office/bank/vergunning', { soort: naam, nummer: 'x', entiteit: 'x' }],
    ['/api/office/beleidsmotor/afdwingen/zet', { deur: naam }], ['/api/office/beleidsmotor/huis/zet', { entiteit: naam }],
    ['/api/office/betalingen/controle/afrond', { betalingId: naam, id: naam, reden: 'een proef met een naam' }],
    ['/api/office/boardroom/schakel-fijn', { functie: 'dom-sport', as: naam, sleutel: 'x', aan: true }],
    ['/api/office/doos/netwerk-zet', { doos: naam, instellingen: {} }],
    ['/api/office/geld/korting', { genre: naam, pct: 900 }],
    ['/api/office/kosten/beleid/zet', { pas: naam, stand: 'x', reden: 'een proef met een naam' }],
    ['/api/office/opvang/locatie', { id: naam, locatie: {} }],
    ['/api/office/pas/gast/regels/zet', { regel: naam }],
    ['/api/office/rendezvous/circle/gathering', { circleId: naam }],
    ['/api/office/weefsel/energie/opdracht', { maatregel: naam, gebied: 'x', reden: 'een proef met een naam' }],
    ['/api/office/weefsel/relatie/maak', { van: 'x', naar: 'y', soort: naam }],
    ...['keten', 'object', 'object/zet', 'uitval'].map(wat => ['/api/office/weefsel/' + wat, { id: naam }]),
    ...['paspoort', 'sleutel', 'kalibreer'].map(wat => ['/api/office/stad/' + wat, { serial: naam, sens: 'x', offset: 0, factor: 1 }]),
    ['/api/office/routedossier', { schakel: naam }]
  ],
  verzekeraar: naam => [['/api/supplier/zorgpolis/inschrijf', { codenaam: 'x', pakket: naam }]],
  luchthaven: naam => [['/api/lucht/lounge/in', { lounge: naam, code: 'x' }]],
  overheid: naam => [...['taken', 'taak/extra', 'ronde', 'overzicht', 'incident', 'ai'].map(wat =>
    ['/api/overheid/pda/' + wat, { locatie: naam, vraag: 'Hoe gaat het?', tekst: 'Een regel', wat: 'Een regel' }]),
    ['/api/overheid/pda/ai', { locatie: 'rechtbank', rol: naam, vraag: 'Hoe gaat het?' }]],
  zaak: naam => [
    ['/api/supplier/horeca/gast/qr', { tafel: naam, intrek: true }],
    ['/api/supplier/horeca/haccp/batch/weg', { batchId: naam, reden: 'over de datum' }],
    ['/api/supplier/horeca/haccp/meting', { puntId: naam, waarde: 4 }],
    ['/api/supplier/horeca/haccp/afvinken', { naam, antwoorden: [] }],
    ['/api/supplier/horeca/werklijst', { modus: naam }],
    ['/api/supplier/horeca/pols/zet', { standen: { [naam]: 'x' } }],
    ['/api/supplier/pay/budget', { klasse: naam, aan: 'x', centen: 500, idem: 'proef-budget-' + naam }],
    ['/api/supplier/gateway/mandaat', { soort: naam }],
    ['/api/supplier/kassa/derving', { soort: naam }],
    ['/api/supplier/horeca/loonkosten', { datum: naam }],
    ['/api/supplier/horeca/wijk/laat', { wijkId: naam }], ['/api/supplier/horeca/wijk/tafel-terug', { tafel: naam }],
    ...['', '/weg'].map(wat => ['/api/supplier/magnaat/studio/bouwsteen' + wat, { soort: naam }]),
    ...['antwoord', 'chat', 'deal/betaal', 'deal/hier', 'deal/voorstel'].map(wat => ['/api/supplier/markt/' + wat, { chatId: naam, tekst: 'Een regel', bedrag: 5 }]),
    ['/api/supplier/thuis/huis', { id: naam, huis: { titel: 'Een huis' } }],
    ['/api/supplier/tijd/beoordeel', { id: naam }], ['/api/staff/tijd/intrekken', { id: naam }],
    ...['akkoord', 'aanbetaling', 'nacalculatie'].map(wat => ['/api/supplier/horeca/event/' + wat, { eventId: naam, door: 'Een gast', bedrag: 5 }]),
    ['/api/supplier/horeca/arrival/promise', { arrivalId: naam, id: 'x' }],
    ['/api/supplier/zaak/functie', { id: naam, aan: true }], ['/api/supplier/uitgifte/start', { bron: naam, ogen: 4 }],
    ['/api/supplier/kantoorpakket/maak', { soort: 'tekst', sjabloon: naam }],
    ...['zet', 'terug', 'geschiedenis'].map(wat => ['/api/supplier/command/beleid/' + wat, { id: naam, waarde: 5, reden: 'een proef met een naam' }])
  ]
};
// Deze routes weigeren een onbekende regie of verwerkingsdoel ook na geldige inlog.
const EIGEN_403 = ['/api/ov/regie/zet', '/api/gegevens/nodig', '/api/gegevens/start'];
/* Deze leggen iets vast onder de naam die zij krijgen. Achter sommige staat welke namen zij
   eerst zelf tot een gewoon woord maken ('toString' wordt 'tostring'); die gaan gewoon door. */
const MAAKT = {
  lid: naam => [['/api/labfonds/locatie/maak', { naam, land: 'NL' }, ['__proto__', 'toString']]],
  kantoor: naam => [
    ['/api/office/kosten/grens/zet', { drager: naam, plafondCenten: 500 }],
    ['/api/office/handhaving/zet', { id: naam, modus: 'schaduw' }],
    ['/api/command/agent/hervat', { naam, reden: 'een proef met een naam' }],
    ['/api/command/agent/stop', { naam, reden: 'een proef met een naam' }],
    ['/api/command/agent/rechten', { naam, mag: [], reden: 'een proef met een naam' }],
    ['/api/office/gezondheid/quarantaine', { cap: naam, naam: 'Proef', reden: 'een proef met een naam' }]
  ],
  zaak: naam => [
    ['/api/supplier/horeca/gast', { naam }, ['toString']],
    ['/api/supplier/horeca/gast/qr', { tafel: naam }],
    ['/api/supplier/horeca/haccp/lijst', { naam, vragen: ['Is de koeling dicht?'] }]
  ]
};

test('op een echte server', { timeout: 120000 }, async t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-voorouder-')), getuige = path.join(tmp, 'getuige.json');
  const srv = await startServer({ env: { RTG_DATA_DIR: tmp, RTG_DEMO: '1', SMTP_URL: '', RTG_AI_UIT: '1', RTG_PROEF_SLOT: getuige,
    NODE_OPTIONS: ((process.env.NODE_OPTIONS || '') + ' -r ' + path.join(__dirname, 'lib', 'voorouder-getuige.js')).trim() } });
  t.after(async () => { await stopNet(srv.child); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  const vraag = async (methode, pad, body, token) => {
    const kop = { 'Content-Type': 'application/json' };
    if (token) kop.Authorization = 'Bearer ' + token;
    const r = await fetch(srv.base + pad, { method: methode, headers: kop, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const post = (pad, body, token) => vraag('POST', pad, body, token), dag = eersteDag(post);

  const email = 'voorouder@voorbeeld.test';
  await dag.lid('Voor Ouder', email);
  maakBetaaldRtgTestaccount(tmp, email);
  const gezin = async naam => dag.stap('/api/foundation/gezin/maak', { gezinsnaam: naam, naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true });
  const eerste = await gezin('Eerste'), tweede = await gezin('Tweede');
  const manager = async code => {
    const { staff } = await dag.stap('/api/supplier/roster', { code });
    return (await dag.stap('/api/supplier/login', { code, staffId: staff.find(x => x.role === 'manager').id, pin: '1234' })).token;
  };
  const TOKEN = {
    lid: (await dag.stap('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).token,
    gezin: eerste.token,
    kantoor: await kantoorAlsPersoon(srv.base, null, OWNER_EMAIL),
    zaak: await manager('KIKUNOI'), overheid: await manager('RIJK'), verzekeraar: await manager('SEGUR'), luchthaven: await manager('LUCHT')
  };
  const extra = { gezin: { code: eerste.code, token: eerste.token } };
  const stel = (deur, [pad, body]) => post(pad, { ...body, ...(extra[deur] || {}) }, TOKEN[deur]);

  await t.test('waar een route iets aanmaakt onder een naam, weigert zij deze namen', async () => {
    const anders = [];
    for (const [deur, vragen] of Object.entries(MAAKT)) for (const [i, [pad]] of vragen(ONBEKEND).entries()) {
      assert.equal((await stel(deur, vragen(ONBEKEND)[i])).status, 200, pad + ' maakt onder een gewone naam wel iets aan');
      for (const naam of NAMEN) {
        const kreeg = await stel(deur, vragen(naam)[i]), gewoon = (vragen(naam)[i][2] || []).includes(naam);
        if (gewoon ? kreeg.status !== 200 : kreeg.status !== 400 || kreeg.body.error !== NAAM_KAN_NIET) anders.push(pad + ' met ' + naam + ': ' + kreeg.status + ' ' + JSON.stringify(kreeg.body).slice(0, 80));
      }
    }
    assert.deepEqual(anders, []);
    // een zandbak schrijft zijn naam eerst schoon; wat dan nog bijzonder is, weigert hij
    const zandbak = naam => post('/api/command/zandbak/maak', { naam, waarvoor: 'een proef met een naam' }, TOKEN.kantoor);
    assert.equal((await zandbak('__proto__')).body.zandbak.naam, '-proto-');
    assert.deepEqual(await zandbak('constructor'), { status: 400, body: { error: NAAM_KAN_NIET } });
    // een bezorgdag telt tien tekens, dus alleen een korte naam blijft over; en dat is geen dag
    await dag.stap('/api/supplier/horeca/bezorg/sloten', { sloten: { '19:00': 60 } }, TOKEN.zaak);
    const bezorg = datum => post('/api/supplier/horeca/bezorg/reserveer-slot', { datum, tijd: '19:00', minuten: 5 }, TOKEN.zaak);
    assert.equal((await bezorg(ONBEKEND)).status, 200);
    for (const naam of NAMEN.filter(n => n.length <= 10)) assert.equal((await bezorg(naam)).body.code, 'dag-onbekend', naam);
    // een winkel: onder zo'n naam woont geen klant, en de verkoop zelf gaat gewoon door
    const winkel = await manager('MAISON'), klant = (key, wat, meer) => post('/api/supplier/retail/klant/' + wat, { key, ...meer }, winkel);
    const [{ vsku }] = (await dag.stap('/api/supplier/retail/zoek', {}, winkel)).resultaten.filter(v => v.voorraad > NAMEN.length);
    assert.equal((await klant(ONBEKEND, 'notitie', { tekst: 'Houdt van linnen' })).status, 200);
    for (const naam of NAMEN) {
      for (const [wat, meer] of [['notitie', { tekst: 'Houdt van linnen' }], ['maten', { maten: { taille: '38' }, voorkeuren: 'linnen' }]])
        assert.deepEqual(await klant(naam, wat, meer), { status: 404, body: { error: 'Deze klant is er niet meer.' } }, wat + ' ' + naam);
      assert.equal((await dag.stap('/api/supplier/retail/verkoop', { regels: [{ vsku, aantal: 1 }], klantKey: naam }, winkel)).ok, true, naam);
    }
    // een meetpunt krijgt zijn nummer dan van het huis
    for (const naam of NAMEN) {
      const { punt } = await dag.stap('/api/supplier/horeca/haccp/punt', { id: naam, naam: 'Koeling', max: 7 }, TOKEN.zaak);
      assert.ok(punt.id && punt.id !== naam);
    }
  });

  await t.test('een bijzondere naam krijgt hetzelfde antwoord als een naam die niemand kent', async () => {
    const anders = [], zin = (r, naam) => String(r.body.error || '').replaceAll(naam, '…').replaceAll(naam.slice(0, 10), '…');   // sommige zinnen herhalen de naam
    // wie bij een onbekende keuze stil zijn eigen standaard neemt, legt ook hier niet de naam zelf vast
    const noemt = (r, naam) => JSON.stringify(r.body).includes(naam);
    for (const [deur, vragen] of Object.entries(ZOEKT)) for (const [i, [pad]] of vragen(NERGENS).entries()) {
      const hoort = await stel(deur, vragen(NERGENS)[i]);
      if (['/api/gegevens/nodig', '/api/gegevens/start'].includes(pad)) assert.equal(hoort.status, 403, 'onbekend doel blijft geweigerd');
      assert.ok(![401, 403].includes(hoort.status) || EIGEN_403.includes(pad), pad + ': de deur is open: ' + JSON.stringify(hoort.body).slice(0, 120));
      for (const naam of NAMEN) {
        const kreeg = await stel(deur, vragen(naam)[i]);
        if (kreeg.status !== hoort.status || zin(kreeg, naam) !== zin(hoort, NERGENS) || (noemt(kreeg, naam) && !noemt(hoort, NERGENS)))
          anders.push(pad + ' met ' + naam + ': ' + kreeg.status + ' ' + (kreeg.body.error || 'gelukt') + ', en onbekend geeft ' + hoort.status);
      }
    }
    assert.deepEqual(anders, []);
  });

  /* Deze zoeken pas nadat de rest van het verzoek klopt: een echte dag, een echt terrein. Met een
     half verzoek geeft elke naam dezelfde fout, en dan bewijst de ronde hierboven niets. */
  await t.test('ook als de rest van het verzoek klopt, vindt zo\'n naam niets', async () => {
    const baas = await manager('ESVEDRA'), maak = (wat, body) => dag.stap('/api/festival/' + wat, body, baas);
    const festival = (await maak('nieuw', { naam: 'Kadefeest' })).festival.id;
    const bij = { festival, editie: (await maak('editie', { festival, jaar: 2027 })).editie.id };
    const open = (await maak('dag', { ...bij, datum: '2027-07-02', open: '12:00', sluit: '02:00', curfew: '01:00' })).dag.id;
    const plek = (await maak('plek', { ...bij, naam: 'Terrein', soort: 'terrein', capaciteit: 9000 })).plek.id;
    const podium = (await maak('plek', { ...bij, naam: 'Podium', soort: 'podium', ouder: plek, capaciteit: 3000 })).plek.id;
    const uur = { van: '14:00', tot: '15:00' }, recht = { soort: 'festival.entree', dagen: [open] };
    const vragen = id => [
      ['norm', { id, plek, ...uur, vast: 2 }], ['norm', { plek: id, ...uur, vast: 2 }],
      ['dienst', { id, dag: open, plek, wie: 'Een kracht', ...uur }], ['dienst', { dag: open, plek: id, wie: 'Een kracht', ...uur }],
      ['boeking', { id, dag: open, podium, artiest: 'Een band', ...uur }], ['boeking', { dag: open, podium: id, artiest: 'Een band', ...uur }],
      ['control', { id, naam: 'Water', groep: 'veiligheid', eis: 'Drie punten' }],
      ['plek', { naam: 'Een hoek', soort: 'podium', ouder: id, capaciteit: 3 }],
      ['product', { naam: 'Bundel', prijs: 50, rechten: [recht], onderdelen: [id] }],
      ['pas', { drager: 'Een gast', productId: id }], ['pas/intrek', { id }], ['ruimte', { product: id }], ['verkoop', { product: id, koper: 'Een gast' }]
    ];
    const anders = [];
    for (const [i, [wat, body]] of vragen(NERGENS).entries()) {
      const hoort = await post('/api/festival/' + wat, { ...bij, ...body }, baas);
      assert.ok([404, 409].includes(hoort.status), wat + ' zoekt echt: ' + JSON.stringify(hoort.body));
      for (const naam of NAMEN) {
        const kreeg = await post('/api/festival/' + wat, { ...bij, ...vragen(naam)[i][1] }, baas);
        if (kreeg.status !== hoort.status || kreeg.body.error !== hoort.body.error) anders.push(wat + ' ' + i + ' met ' + naam + ': ' + kreeg.status + ' ' + JSON.stringify(kreeg.body).slice(0, 90));
      }
    }
    // een product met zo'n nummer bestaat nog niet, en krijgt dan zijn nummer van het huis
    for (const id of [NERGENS, ...NAMEN]) assert.match((await maak('product', { ...bij, id, naam: 'Dagkaart', prijs: 50, rechten: [recht] })).product.id, /^prod[0-9a-f]+$/, id);
    for (const naam of [NERGENS, ...NAMEN]) {
      const [uitkomst] = (await dag.stap('/api/supplier/horeca/offline/handelingen', { handelingen: [{ clientId: 'proef-' + naam, soort: 'gangvrij', rekeningId: naam, gang: 1 }] }, TOKEN.zaak)).uitkomsten;
      if (uitkomst.stand !== 'geweigerd') anders.push('offline met ' + naam + ': ' + uitkomst.stand);
    }
    assert.deepEqual(anders, []);
    for (const taakId of NAMEN) assert.deepEqual(await post('/api/supplier/puls/plan/klaar', { taakId }, TOKEN.zaak), { status: 400, body: { error: 'Welke taak vink je af?' } }, taakId);
    // een stad en een looncomponent bewaren zich onder hun naam; na het schoonschrijven blijft dit woord over
    assert.deepEqual(await post('/api/command/stad/start', { naam: 'constructor', land: 'NL' }, TOKEN.kantoor), { status: 400, body: { error: NAAM_KAN_NIET } });
    const component = { naam: 'Een toeslag', soort: 'bruto', belast: true, grondslagen: ['x'], invoerbron: 'handmatig', goedkeuring: 'geen' };
    assert.deepEqual((await post('/api/office/payroll/component', { ...component, sleutel: 'constructor' }, TOKEN.kantoor)).body.bezwaren, [NAAM_KAN_NIET]);
    assert.equal((await post('/api/office/payroll/component', { ...component, sleutel: ONBEKEND }, TOKEN.kantoor)).status, 200);
  });

  await t.test('een sleutel van buiten met zo\'n naam is een onbekende sleutel', async () => {
    for (const naam of ['constructor', 'toString', NERGENS])
      assert.deepEqual(await vraag('GET', '/api/extern/v1/bestellingen', null, 'RTG-' + naam + '.x'), { status: 401, body: { error: 'onbekende sleutel' } }, naam);
  });

  await t.test('een lijf dat niet te lezen is, krijgt het eigen antwoord van de route', async () => {
    const anders = [];
    for (const [pad, status] of [['/api/auth/login', 401], ['/api/supplier/login', 401], ['/api/office/login', 401], ['/api/foundation/gezin/maak', 400]])
      for (const soort of ['text/plain', 'application/xml']) {
        const r = await fetch(srv.base + pad, { method: 'POST', headers: { 'Content-Type': soort }, body: 'x' });
        if (r.status !== status) anders.push(pad + ' met ' + soort + ': ' + r.status);
      }
    assert.deepEqual(anders, []);
  });

  await t.test('de volgende bezoeker merkt er niets van', async () => {
    const stappen = async g => (await vraag('GET', '/api/foundation/gezin/' + g.code + '/ochtend', null, g.token)).body.mijn.stappen.map(s => s.tekst);
    const [eigen, ander] = [await stappen(eerste), await stappen(tweede)];
    assert.deepEqual([eigen, ander], [['Een stap voor mezelf'], []], 'de stap staat op het bord van wie hem zette, en niet bij een ander gezin');
    const { gasten } = await dag.stap('/api/supplier/horeca/gasten', {}, TOKEN.zaak);
    assert.deepEqual(gasten.map(g => g.naam).sort(), ['toString', ONBEKEND]);
    const dienst = { naam: 'Een kok', uren: 8, uurloon: 15, afdeling: 'constructor' };
    const loon = await dag.stap('/api/supplier/horeca/loonkosten', { datum: '2027-01-04', diensten: [dienst, dienst] }, TOKEN.zaak);
    assert.deepEqual(loon.perAfdeling, { constructor: 24000 }, 'een afdeling met een bijzonder woord telt mee in de loonkosten');
    // een vaardigheid en een kassa heten zoals iemand ze noemt; het profiel en het dagrapport blijven leesbaar
    const pro = (await dag.stap('/api/auth/login', { login: OWNER_EMAIL, password: 'Imran', pasApp: 'business' })).token;
    const { profiel } = await dag.stap('/api/zakelijk/profiel/zet', { kop: 'Kok', vaardigheden: ['constructor', ONBEKEND] }, pro);
    assert.deepEqual(profiel.vaardigheden.map(v => [v.naam, v.aanbevolen]), [['constructor', 0], [ONBEKEND, 0]]);
    for (const total of [12, 5]) await dag.stap('/api/supplier/pos/sale', { total, method: 'contant', kassa: 'constructor' }, TOKEN.zaak);
    assert.equal((await dag.stap('/api/supplier/kassa/dagrapport', {}, TOKEN.zaak)).perKassa.constructor, 17);
    const { leden } = await dag.stap('/api/residentie/huis', {}, TOKEN.lid);
    assert.deepEqual(leden, [], 'het huis is te lezen');
    assert.equal((await dag.stap('/api/residentie/betreed', { kamer: 'lobby' }, TOKEN.lid)).kamer.id, 'lobby');
    for (const spel of [NERGENS, ...NAMEN])
      assert.deepEqual(await post('/api/residentie/spel/daag', { spel }, TOKEN.lid), { status: 400, body: { error: 'Dit spel kent het huis niet.' } }, spel);
  });

  await t.test('het slot zat dicht voordat er een module van het huis geladen was, en er is niets bijgekomen', async () => {
    await stopNet(srv.child);
    const { dicht, ervoor, erbij, weg, vervangen } = JSON.parse(fs.readFileSync(getuige, 'utf8'));
    assert.equal(dicht, true);
    assert.deepEqual(ervoor, ['./config/node-versie', './lib/voorouderslot']);
    assert.deepEqual([erbij, vervangen], [[], []], 'wat alle objecten delen is na al deze verzoeken nog wat het was');
    assert.deepEqual(weg.filter(naam => !naam.startsWith('voorouder.__proto__')), []);
  });
});
