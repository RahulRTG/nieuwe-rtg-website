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
    ['/api/foundation/registratie/aanvragen', { type: naam, naam: 'Een huis', email: 'huis@voorbeeld.test' }]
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
    ['/api/office/weefsel/voorziening/zet', { id: naam, open: true }]
  ],
  zaak: naam => [
    ['/api/supplier/horeca/gast/qr', { tafel: naam, intrek: true }],
    ['/api/supplier/horeca/haccp/batch/weg', { batchId: naam, reden: 'over de datum' }],
    ['/api/supplier/horeca/haccp/meting', { puntId: naam, waarde: 4 }],
    ['/api/supplier/horeca/haccp/afvinken', { naam, antwoorden: [] }]
  ]
};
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
  const { staff } = await dag.stap('/api/supplier/roster', { code: 'KIKUNOI' });
  const TOKEN = {
    lid: (await dag.stap('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).token,
    gezin: eerste.token,
    kantoor: await kantoorAlsPersoon(srv.base, null, OWNER_EMAIL),
    zaak: (await dag.stap('/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find(x => x.role === 'manager').id, pin: '1234' })).token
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
    // een meetpunt krijgt zijn nummer dan van het huis
    for (const naam of NAMEN) {
      const { punt } = await dag.stap('/api/supplier/horeca/haccp/punt', { id: naam, naam: 'Koeling', max: 7 }, TOKEN.zaak);
      assert.ok(punt.id && punt.id !== naam);
    }
  });

  await t.test('een bijzondere naam krijgt hetzelfde antwoord als een naam die niemand kent', async () => {
    const anders = [];
    for (const [deur, vragen] of Object.entries(ZOEKT)) for (const [i, [pad]] of vragen(NERGENS).entries()) {
      const hoort = await stel(deur, vragen(NERGENS)[i]);
      assert.ok(![401, 403].includes(hoort.status), pad + ': de deur is open: ' + JSON.stringify(hoort.body).slice(0, 120));
      for (const naam of NAMEN) {
        const kreeg = await stel(deur, vragen(naam)[i]);
        if (kreeg.status !== hoort.status || kreeg.body.error !== hoort.body.error)
          anders.push(pad + ' met ' + naam + ': ' + kreeg.status + ' ' + (kreeg.body.error || 'gelukt') + ', en onbekend geeft ' + hoort.status);
      }
    }
    assert.deepEqual(anders, []);
  });

  await t.test('de volgende bezoeker merkt er niets van', async () => {
    const bord = await vraag('GET', '/api/foundation/gezin/' + tweede.code + '/ochtend', null, tweede.token);
    assert.equal(bord.status, 200);
    assert.deepEqual(bord.body.mijn.stappen, [], 'het ochtendbord van een ander gezin is leeg');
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
