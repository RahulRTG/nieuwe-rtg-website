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
   5. En de volgende bezoeker merkt er niets van: niet aan wat alle objecten delen, en
      ook niet in de eigen gegevens van het huis (een zaal in de Residence).

   WAT HIER NIET BEWEZEN WORDT: dat elke opzoeking in het huis eigenVeld gebruikt.
   Dat kan deze toets niet zien; daarvoor staat het slot er.

   Draai los: node --test test/voorouderslot.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const { startServer, stopNet, maakBetaaldRtgTestaccount, kantoorAlsPersoon } = require('./helper');
const { OWNER_EMAIL } = require('../server/eigenaar');
const { eigenVeld, kanSleutel, NAAM_KAN_NIET } = require('../server/kern/util');
const eersteDag = require('./lib/eerste-dag');

const NAMEN = ['__proto__', 'constructor'], ONBEKEND = 'zzonbekend', NERGENS = 'zznergens';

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
      vervangen: proef(() => { Object.assign = () => 'ingewikkeld'; const w = Object.assign(); Object.assign = assign; return [w, Object.assign({ a: 1 }, { b: 2 })]; })
    }));`], { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));
  assert.deepEqual(uit, {
    voor: { doorgang: true, open: true },       // zonder het slot staat het open: anders bewijst de rest niets
    gevonden: 'undefined',
    voorouder: 'TypeError', functie: 'TypeError', hulp: 'TypeError',
    bezoeker: ['undefined', 'undefined'],
    leegObject: true,
    uitJson: [['__proto__'], 'undefined', 'undefined'],
    vervangen: ['ingewikkeld', { a: 1, b: 2 }]
  });
});

test('de huisregel per opzoeking: niets gevonden, en er mag ook niets onder ontstaan', () => {
  for (const naam of [...NAMEN, 'prototype']) {
    assert.equal(eigenVeld({}, naam), undefined);
    assert.equal(kanSleutel(naam), false);
  }
  for (const naam of [ONBEKEND, '', null, 'toString']) assert.equal(kanSleutel(naam), true, String(naam));
  assert.equal(eigenVeld({ [ONBEKEND]: 1 }, ONBEKEND), 1);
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
  const shift = kern('fiscaal/shiftbeeld')({ dagrapport: () => ({ datum: at.slice(0, 10) }), ordersVoor: () => [], posVerkopenVan: () => verkoop,
    reserveringen: () => [], verblijven: () => [], rondEuro: x => x })({ code: 'PROEF' });
  assert.deepEqual([shift.toppers, shift.team], [[{ naam: WOORD, aantal: 3 }], [{ naam: WOORD, omzet: 12 }]]);
  assert.deepEqual(kern('retail/vloerbeeld')({ verkopenVanZaak: () => verkoop, vandaag: () => at.slice(0, 10), rond: x => x })
    .retailStats({ code: 'PROEF' }).bestsellers, [{ naam: WOORD, aantal: 3 }]);

  const bon = pickup => ({ pickup, at, table: WOORD, items: [{ id: WOORD, name: 'Soep', qty: 1 }] });
  const regels = kern('events/coach')({ sectiesForOrder: () => ['warm'], SECTIE_MIN: { warm: 8 } })
    .coachRules({ menu: [{ id: WOORD, sectie: 'warm' }] }, [bon('A1'), bon('A2')]);
  assert.ok(regels.some(r => /Maak 2× Soep/.test(r)) && regels.some(r => r.startsWith(WOORD + ' heeft 2 bonnen')), regels.join(' | '));

  const rit = { organisatie: 'PROEF', gemaakt: at, status: 'klaar', prijs: 900, km: 4, van: {}, naar: {}, kostenplaats: WOORD, medewerkerNaam: WOORD };
  const zakelijk = kern('mobiliteit/zakelijk')({ schoon: (t, n) => String(t).slice(0, n), nu: () => at, findSupplier: () => null,
    co2Van: () => ({ gram: 1 }), opslag: { bak: () => [rit, rit] } }).zakelijkOverzicht('PROEF');
  assert.deepEqual([zakelijk.perKostenplaats.map(k => [k.kostenplaats, k.aantal]), zakelijk.perMedewerker.map(m => m.aantal)], [[[WOORD, 2]], [2]]);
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
    ['/api/ov/regie/zet', { automaat: naam, aan: true }],
    ['/api/kantoorpakket/maak', { soort: 'tekst', sjabloon: naam }],
    ['/api/leerstof/vakken', { groep: naam }], ['/api/leerstof/vakken', { fase: naam }],
    ['/api/leerstof/oefen', { doel: naam }], ['/api/leerstof/herhaal', { doel: naam }], ['/api/leerstof/examen', { fase: naam }],
    ...['zet', 'toewijzen', 'staat', 'rahul', 'opgeven', 'kijk'].map(wat => ['/api/member/spel/' + wat, { id: naam }]),
    ['/api/member/magnaat/taak/start', { functieId: naam }],
    ...['start', 'rol', 'mijn', 'code', 'code/intrek', 'bedien', 'actie'].map(wat => ['/api/member/magnaat/teamkamer/' + wat,
      { id: naam, revisie: 1, commandoId: 'proef-1', rolId: 'x', actie: 'x' }]),
    ...['taak-zet', 'taak-maak', 'sessie-zet', 'sessie-staat', 'project-uitnodig', 'project-staat', 'project-antwoord', 'project-ai',
      'notitie'].map(wat => ['/api/member/leren/' + wat, { id: naam, tekst: 'Een regel', antwoord: 'x', akkoord: true, vrienden: ['x'] }])
  ],
  gezin: naam => [
    ['/api/foundation/gezin/geldschool/weekgeld', { pid: naam, centenPerWeek: 200 }],
    ['/api/foundation/gezin/ochtend/stap', { voor: naam, tekst: 'Een stap voor mezelf' }]
  ],
  kantoor: naam => [
    ['/api/command/alarm/stil', { id: naam, uren: 1, reden: 'een proef met een naam' }],
    ['/api/command/apipoort/intrekken', { id: naam, reden: 'een proef met een naam' }],
    ['/api/command/apipoort/roteer', { id: naam }],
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
    ['/api/office/stad/regime', { domein: naam, regime: 'x' }],
    ...['paspoort', 'sleutel', 'kalibreer'].map(wat => ['/api/office/stad/' + wat, { serial: naam, sens: 'x', offset: 0, factor: 1 }])
  ],
  overheid: naam => ['taken', 'taak/extra', 'ronde', 'overzicht', 'incident', 'ai'].map(wat =>
    ['/api/overheid/pda/' + wat, { locatie: naam, vraag: 'Hoe gaat het?', tekst: 'Een regel', wat: 'Een regel' }]),
  zaak: naam => [
    ['/api/supplier/horeca/gast/qr', { tafel: naam, intrek: true }],
    ['/api/supplier/horeca/haccp/batch/weg', { batchId: naam, reden: 'over de datum' }],
    ['/api/supplier/horeca/haccp/meting', { puntId: naam, waarde: 4 }],
    ['/api/supplier/horeca/haccp/afvinken', { naam, antwoorden: [] }],
    ['/api/supplier/horeca/werklijst', { modus: naam }],
    ...['akkoord', 'aanbetaling', 'nacalculatie'].map(wat => ['/api/supplier/horeca/event/' + wat, { eventId: naam, door: 'Een gast', bedrag: 5 }]),
    ['/api/supplier/horeca/arrival/promise', { arrivalId: naam, id: 'x' }],
    ['/api/supplier/zaak/functie', { id: naam, aan: true }],
    ['/api/supplier/kantoorpakket/maak', { soort: 'tekst', sjabloon: naam }],
    ...['zet', 'terug', 'geschiedenis'].map(wat => ['/api/supplier/command/beleid/' + wat, { id: naam, waarde: 5, reden: 'een proef met een naam' }])
  ]
};
// deze route zegt zelf 403 op een regie die niet bestaat; overal elders is 403 een dichte deur
const EIGEN_403 = ['/api/ov/regie/zet'];
// deze leggen iets vast onder de naam die zij krijgen
const MAAKT = {
  kantoor: naam => [
    ['/api/command/agent/hervat', { naam, reden: 'een proef met een naam' }],
    ['/api/command/agent/stop', { naam, reden: 'een proef met een naam' }],
    ['/api/command/agent/rechten', { naam, mag: [], reden: 'een proef met een naam' }],
    ['/api/office/gezondheid/quarantaine', { cap: naam, naam: 'Proef', reden: 'een proef met een naam' }]
  ],
  zaak: naam => [
    ['/api/supplier/horeca/gast', { naam }],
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
    zaak: await manager('KIKUNOI'), overheid: await manager('RIJK')
  };
  const extra = { gezin: { code: eerste.code, token: eerste.token } };
  const stel = (deur, [pad, body]) => post(pad, { ...body, ...(extra[deur] || {}) }, TOKEN[deur]);

  await t.test('waar een route iets aanmaakt onder een naam, weigert zij deze twee', async () => {
    const anders = [];
    for (const [deur, vragen] of Object.entries(MAAKT)) for (const [i, [pad]] of vragen(ONBEKEND).entries()) {
      assert.equal((await stel(deur, vragen(ONBEKEND)[i])).status, 200, pad + ' maakt onder een gewone naam wel iets aan');
      for (const naam of NAMEN) {
        const kreeg = await stel(deur, vragen(naam)[i]);
        if (kreeg.status !== 400 || kreeg.body.error !== NAAM_KAN_NIET) anders.push(pad + ' met ' + naam + ': ' + kreeg.status + ' ' + JSON.stringify(kreeg.body).slice(0, 80));
      }
    }
    assert.deepEqual(anders, []);
    // een zandbak schrijft zijn naam eerst schoon; wat dan nog bijzonder is, weigert hij
    const zandbak = naam => post('/api/command/zandbak/maak', { naam, waarvoor: 'een proef met een naam' }, TOKEN.kantoor);
    assert.equal((await zandbak('__proto__')).body.zandbak.naam, '-proto-');
    assert.deepEqual(await zandbak('constructor'), { status: 400, body: { error: NAAM_KAN_NIET } });
    // een meetpunt krijgt zijn nummer dan van het huis
    for (const naam of NAMEN) {
      const { punt } = await dag.stap('/api/supplier/horeca/haccp/punt', { id: naam, naam: 'Koeling', max: 7 }, TOKEN.zaak);
      assert.ok(punt.id && punt.id !== naam);
    }
  });

  await t.test('een bijzondere naam krijgt hetzelfde antwoord als een naam die niemand kent', async () => {
    const anders = [], zin = (r, naam) => String(r.body.error || '').replaceAll(naam, '…');   // sommige zinnen herhalen de naam
    for (const [deur, vragen] of Object.entries(ZOEKT)) for (const [i, [pad]] of vragen(NERGENS).entries()) {
      const hoort = await stel(deur, vragen(NERGENS)[i]);
      assert.ok(![401, 403].includes(hoort.status) || EIGEN_403.includes(pad), pad + ': de deur is open: ' + JSON.stringify(hoort.body).slice(0, 120));
      for (const naam of NAMEN) {
        const kreeg = await stel(deur, vragen(naam)[i]);
        if (kreeg.status !== hoort.status || zin(kreeg, naam) !== zin(hoort, NERGENS))
          anders.push(pad + ' met ' + naam + ': ' + kreeg.status + ' ' + (kreeg.body.error || 'gelukt') + ', en onbekend geeft ' + hoort.status);
      }
    }
    assert.deepEqual(anders, []);
  });

  await t.test('de volgende bezoeker merkt er niets van', async () => {
    const stappen = async g => (await vraag('GET', '/api/foundation/gezin/' + g.code + '/ochtend', null, g.token)).body.mijn.stappen.map(s => s.tekst);
    const [eigen, ander] = [await stappen(eerste), await stappen(tweede)];
    assert.deepEqual([eigen, ander], [['Een stap voor mezelf'], []], 'de stap staat op het bord van wie hem zette, en niet bij een ander gezin');
    const { gasten } = await dag.stap('/api/supplier/horeca/gasten', {}, TOKEN.zaak);
    assert.deepEqual(gasten.map(g => g.naam), [ONBEKEND]);
    const { leden } = await dag.stap('/api/residentie/huis', {}, TOKEN.lid);
    assert.deepEqual(leden, [], 'het huis is te lezen');
    assert.equal((await dag.stap('/api/residentie/betreed', { kamer: 'lobby' }, TOKEN.lid)).kamer.id, 'lobby');
  });

  await t.test('het slot zat dicht voordat er een module van het huis geladen was, en er is niets bijgekomen', async () => {
    await stopNet(srv.child);
    const { dicht, ervoor, erbij } = JSON.parse(fs.readFileSync(getuige, 'utf8'));
    assert.equal(dicht, true);
    assert.deepEqual(ervoor, ['./config/node-versie', './lib/voorouderslot']);
    assert.deepEqual(erbij, [], 'wat alle objecten delen is na al deze verzoeken nog wat het was');
  });
});
