/* De gedeelde motorverbinding op het GELDPAD, in de AAN-stand.

   Waarom dit bestand er is. server/kern/pay/motorklant.js en
   server/kern/bank/motorklant.js waren twee bijna identieke bestanden; ze staan
   nu allebei op server/kern/motorverbinding.js. Toen ik dat samenvoegde bleek er
   maar een toets te bestaan die ze aanraakte (test/rust-noodstop.test.js), en
   die dekt uitsluitend de UIT-stand: alles staat af, er gaat geen netwerk uit.

   Dat is de helft die niets kan kosten. De andere helft -- motor AAN, er wordt
   echt geboekt -- had geen enkele toets, en dat is precies de code die ik
   verplaatste. Een samenvoeging op een geldpad zonder toets op de kant waar het
   geld loopt is geen samenvoeging maar een gok.

   Wat hier bewezen wordt, en het kan allemaal zakken:
     1. elke client praat met ZIJN eigen twee paden. Zou de samenvoeging ze
        verwisseld hebben, dan boekt de bank op het pay-grootboek -- de duurste
        denkbare fout, en aan de buitenkant onzichtbaar want beide antwoorden
        zien er hetzelfde uit;
     2. het poortwacht-token gaat mee als het gezet is;
     3. centen worden afgerond voor ze de deur uit gaan;
     4. een weigering van de motor komt terug als een FOUT met zijn statuscode,
        en nooit als ok -- de caller past dan niets toe op de spiegel;
     5. een antwoord dat ok zegt maar geen boeking meestuurt geldt als fout
        (half antwoord is geen bevestiging);
     6. een time-out en een dode motor worden vertaald, niet gegooid;
     7. motor-modus zonder URL faalt bij het OPBOUWEN, niet pas bij de eerste
        boeking.

   Draai los: node --experimental-sqlite --test test/motorverbinding.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const maakPay = require('../server/kern/pay/motorklant');
const maakBank = require('../server/kern/bank/motorklant');

/* Env zetten, werk doen, env exact terugzetten. Zelfde vorm als in
   test/rust-noodstop.test.js, zodat de twee bestanden elkaar niet tegenspreken. */
async function metEnv(waarden, werk) {
  const oud = {};
  for (const [naam, waarde] of Object.entries(waarden)) {
    oud[naam] = process.env[naam];
    if (waarde === null) delete process.env[naam];
    else process.env[naam] = String(waarde);
  }
  try { return await werk(); }
  finally {
    for (const [naam, waarde] of Object.entries(oud)) {
      if (waarde === undefined) delete process.env[naam];
      else process.env[naam] = waarde;
    }
  }
}

const AAN = {
  RTG_RUST_ALLES_UIT: null, RTG_MOTOR_GELD: 'motor',
  RTG_MOTOR_GELD_URL: 'http://127.0.0.1:3100', RTG_MOTOR_TOKEN: null
};

/* Een nep-motor die opschrijft wat hij kreeg en teruggeeft wat de toets wil. */
function nepMotor(antwoord) {
  const gezien = [];
  const oud = globalThis.fetch;
  globalThis.fetch = async (url, opties) => {
    gezien.push({ url, koppen: opties.headers, body: JSON.parse(opties.body || '{}') });
    const a = typeof antwoord === 'function' ? await antwoord(url) : antwoord;
    if (a instanceof Error) throw a;
    /* text() en een headers.get, want de client leest het antwoord sinds de
       zekering BEGRENSD uit (server/kern/motorverbinding.js): eerst kijken hoe
       groot het is, dan pas binnenhalen. Een nepmotor die alleen json() kan,
       modelleert dat pad niet meer. */
    return { status: a.status, headers: { get: () => null }, text: async () => JSON.stringify(a.body || {}) };
  };
  return { gezien, herstel: () => { globalThis.fetch = oud; } };
}

test('1. elke client praat met zijn eigen twee paden', async () => {
  await metEnv(AAN, async () => {
    const m = nepMotor({ status: 200, body: { ok: true, boeking: { id: 'b1' }, saldi: { a: 1 } } });
    try {
      const pay = maakPay(), bank = maakBank();
      await pay.boekGuard({ van: 'A', naar: 'B', centen: 100 });
      await bank.bankBoek({ van: 'A', naar: 'B', centen: 100 });
      await pay.saldiSnapshot();
      await bank.bankSaldiSnapshot();
      assert.deepEqual(m.gezien.map(g => g.url), [
        'http://127.0.0.1:3100/api/pay/boekguard',
        'http://127.0.0.1:3100/api/bank/boek',
        'http://127.0.0.1:3100/api/motor/saldi',
        'http://127.0.0.1:3100/api/bank/saldi'
      ], 'pay en bank hebben elk hun eigen grootboek; verwisselen is onzichtbaar en fataal');
    } finally { m.herstel(); }
  });
});

test('2. het poortwacht-token gaat mee, en alleen als het gezet is', async () => {
  await metEnv(Object.assign({}, AAN, { RTG_MOTOR_TOKEN: 'geheim-motortoken' }), async () => {
    const m = nepMotor({ status: 200, body: { ok: true, boeking: { id: 'b1' } } });
    try {
      await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 1 });
      assert.equal(m.gezien[0].koppen['x-rtg-motor-token'], 'geheim-motortoken');
      assert.equal(m.gezien[0].koppen['content-type'], 'application/json');
    } finally { m.herstel(); }
  });
  await metEnv(AAN, async () => {
    const m = nepMotor({ status: 200, body: { ok: true, boeking: { id: 'b1' } } });
    try {
      await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 1 });
      assert.equal('x-rtg-motor-token' in m.gezien[0].koppen, false, 'geen token gezet: ook geen kop');
    } finally { m.herstel(); }
  });
});

test('3. centen gaan afgerond de deur uit', async () => {
  await metEnv(AAN, async () => {
    const m = nepMotor({ status: 200, body: { ok: true, boeking: { id: 'b1' } } });
    try {
      await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 12.6 });
      await maakBank().bankBoek({ van: 'A', naar: 'B', centen: '99.4' });
      assert.equal(m.gezien[0].body.centen, 13, 'een halve cent bestaat niet op het grootboek');
      assert.equal(m.gezien[1].body.centen, 99, 'ook als hij als tekst binnenkomt');
    } finally { m.herstel(); }
  });
});

test('4. een weigering van de motor is een fout met zijn eigen statuscode', async () => {
  await metEnv(AAN, async () => {
    const m = nepMotor({ status: 402, body: { error: 'Onvoldoende saldo.' } });
    try {
      const r = await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 100 });
      assert.equal(r.ok, undefined, 'een weigering mag NOOIT als ok terugkomen');
      assert.equal(r.status, 402, 'de statuscode van de motor blijft staan');
      assert.equal(r.error, 'Onvoldoende saldo.', 'en zijn reden ook');
      assert.equal(r.boeking, undefined, 'er is niets geboekt om te spiegelen');
    } finally { m.herstel(); }
  });
});

test('5. ok zonder boeking is geen bevestiging', async () => {
  await metEnv(AAN, async () => {
    const m = nepMotor({ status: 200, body: { ok: true } });   // half antwoord
    try {
      const p = await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 100 });
      const b = await maakBank().bankBoek({ van: 'A', naar: 'B', centen: 100 });
      assert.equal(p.ok, undefined, 'pay: half antwoord telt niet als geboekt');
      assert.equal(p.error, 'Motor weigerde de boeking.');
      assert.equal(b.ok, undefined, 'bank: idem');
      assert.equal(b.error, 'Motor weigerde de bankboeking.', 'en de bank zegt bankboeking, zodat het log te lezen blijft');
    } finally { m.herstel(); }
  });
});

test('6. een dode motor en een time-out worden vertaald, niet gegooid', async () => {
  await metEnv(AAN, async () => {
    const stuk = new Error('connect ECONNREFUSED');
    const m = nepMotor(stuk);
    try {
      const r = await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 1 });
      assert.equal(r.status, 502);
      assert.match(r.error, /Motor onbereikbaar/, 'geen uitzondering het geldpad op');
      const s = await maakBank().bankSaldiSnapshot();
      assert.equal(s.status, 502, 'ook de saldi-kant vertaalt in plaats van te gooien');
    } finally { m.herstel(); }
  });
  await metEnv(AAN, async () => {
    const afgebroken = new Error('afgebroken'); afgebroken.name = 'AbortError';
    const m = nepMotor(afgebroken);
    try {
      const r = await maakPay().boekGuard({ van: 'A', naar: 'B', centen: 1 });
      assert.equal(r.error, 'Motor-time-out.', 'een time-out heeft een eigen, herkenbare tekst');
      assert.equal(r.status, 502);
    } finally { m.herstel(); }
  });
});

test('7. motor-modus zonder URL faalt bij het opbouwen, niet pas bij de eerste boeking', async () => {
  await metEnv({ RTG_RUST_ALLES_UIT: null, RTG_MOTOR_GELD: 'motor', RTG_MOTOR_GELD_URL: null, RTG_MOTOR_SHADOW: null }, async () => {
    /* Fail-closed op de configuratie. Zou dit pas bij de eerste boeking klappen,
       dan draait er een server die er gezond uitziet tot het moment dat er geld
       loopt -- en dan is het te laat om nog rustig te kijken. */
    assert.throws(() => maakPay(), /RTG_MOTOR_GELD=motor maar geen/, 'pay weigert te starten');
    assert.throws(() => maakBank(), /RTG_MOTOR_GELD=motor maar geen/, 'bank ook');
  });
});

/* Paarlezer: uitsluitend protocolfixtures. Financiële bron/snapshot en beide
   echte regels worden afzonderlijk in pay-motorbron.test.js beproefd. */
const paarVerwachting = () => ({
  genesisId: 'g-' + '12'.repeat(16), minRevisie: '9007199254740993',
  boekingen: [0, 1].map(i => ({ economischeSleutel: 'pay-stap:' + String(i + 1).repeat(64),
    van: 'partner:zaak', naar: i ? 'rtg:kosten' : 'lid:A', centen: i ? 25 : 250,
    soort: 'terug', ref: 'ref-1', boekingId: 'PB-' + i }))
});
function paarBody(p = paarVerwachting()) {
  return { ok: true, schema: 'rtg-pay-boekingpaar-v1',
    bron: { genesisId: p.genesisId, revisie: p.minRevisie || '2' },
    boekingen: p.boekingen.map(({ economischeSleutel, boekingId, ...beweging }) =>
      ({ economischeSleutel, boeking: { id: boekingId, ...beweging } })) };
}
const protocolAntwoord = (body, status = 200) => ({ status, text: async () => JSON.stringify(body) });

test('Motorpaar protocol: valideert alle callerbindingen vóór I/O, zonder coercie of getters', async () => {
  await metEnv({ ...AAN, RTG_MOTOR_EXPECT_GENESIS: paarVerwachting().genesisId }, async () => {
    let verzoeken = 0, getters = 0;
    const client = maakPay({ fetch: async () => { verzoeken++; return protocolAntwoord(paarBody()); } });
    const fout = [null, [], {}, { ...paarVerwachting(), onverwacht: true }];
    for (const waarde of [undefined, null, '', 'g-fout', 123]) fout.push({ ...paarVerwachting(), genesisId: waarde });
    for (const waarde of [1, 9007199254740992, 1n, '01', '-1', '+1', '1.0', '18446744073709551616', null])
      fout.push({ ...paarVerwachting(), minRevisie: waarde });
    for (const aantal of [0, 1, 3]) {
      const p = paarVerwachting(); p.boekingen = Array.from({ length: aantal }, () => p.boekingen[0]); fout.push(p);
    }
    const dubbel = paarVerwachting(); dubbel.boekingen[1].economischeSleutel = dubbel.boekingen[0].economischeSleutel; fout.push(dubbel);
    for (const veld of ['economischeSleutel', 'van', 'naar', 'centen', 'soort', 'ref']) {
      const p = paarVerwachting(); delete p.boekingen[0][veld]; fout.push(p);
    }
    for (const [veld, waarden] of Object.entries({ economischeSleutel: ['', 'vrije-sleutel', 1],
      van: ['', 1], naar: ['', 1, 'partner:zaak'], soort: ['', 1], ref: ['', 1], boekingId: ['', null, 1],
      centen: ['250', 250.5, 0, -1, 500001, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1] })) {
      for (const waarde of waarden) {
        const p = paarVerwachting(); p.boekingen[0][veld] = waarde; fout.push(p);
      }
    }
    const access = paarVerwachting(); Object.defineProperty(access.boekingen[0], 'centen', { enumerable: true, get() { getters++; return 250; } });
    fout.push(access, new Proxy(paarVerwachting(), {}));
    const erf = Object.create(paarVerwachting()); fout.push(erf);
    for (const p of fout) {
      const r = await client.boekPaarBekend(p);
      assert.equal(r.onbekend, true); assert.equal(r.status, 400); assert.notEqual(r.ok, true);
    }
    assert.equal(verzoeken, 0); assert.equal(getters, 0);
  });
});

test('Motorpaar protocol: eigen kopie, sleutelvolgorde, exacte u64 en expliciete oorspronkelijke IDs', async () => {
  await metEnv({ ...AAN, RTG_MOTOR_TOKEN: 'paar-token' }, async () => {
    const p = paarVerwachting(), origineel = structuredClone(p);
    let los, gezien;
    const wacht = new Promise(r => { los = r; });
    const client = maakPay({ fetch: async (url, opties) => {
      gezien = { url, koppen: opties.headers, body: JSON.parse(opties.body) };
      await wacht;
      const antwoord = paarBody(origineel); antwoord.boekingen.reverse();
      antwoord.bron.revisie = '18446744073709551615';
      return protocolAntwoord(antwoord);
    } });
    const werk = client.boekPaarBekend(p);
    p.genesisId = 'g-' + '34'.repeat(16); p.boekingen[0].centen = 1; p.boekingen.reverse();
    los(); const r = await werk;
    assert.equal(r.ok, true); assert.equal(r.bron.revisie, '18446744073709551615');
    assert.deepEqual(r.boekingen.map(x => x.boeking.id), ['PB-0', 'PB-1']);
    assert.deepEqual(gezien.body, { paar: origineel });
    assert.equal(gezien.url, AAN.RTG_MOTOR_GELD_URL + '/api/pay/boekbekend');
    assert.equal(gezien.koppen['x-rtg-motor-token'], 'paar-token');
    assert.deepEqual(Object.keys(r).sort(), ['boekingen', 'bron', 'ok', 'schema']);
    assert.deepEqual(Object.keys(r.boekingen[0].boeking).sort(), ['centen', 'id', 'naar', 'ref', 'soort', 'van']);

    const zonder = paarVerwachting(); delete zonder.minRevisie;
    for (const b of zonder.boekingen) { delete b.boekingId; b.ref = null; }
    const a = paarBody(zonder); a.boekingen.forEach((b, i) => { b.boeking.id = 'actueel-' + i; });
    const actueel = await maakPay({ fetch: async () => protocolAntwoord(a) }).boekPaarBekend(zonder);
    assert.equal(actueel.ok, true, 'zonder historische IDs alleen actuele aanwezigheid in de expliciet verwachte bron');
  });
});

test('Motorpaar protocol: afwijking van één regel of de gezamenlijke envelop weigert het hele paar', async () => {
  await metEnv(AAN, async () => {
    const wijzigingen = [
      b => { b.ok = false; }, b => { b.ok = 'true'; }, b => { delete b.ok; },
      b => { b.schema = 'oud'; }, b => { delete b.bron; }, b => { b.bron.genesisId = 'g-' + '34'.repeat(16); },
      b => { b.bron.revisie = '9007199254740992'; }, b => { b.bron.revisie = 9007199254740994; },
      b => { b.bron.revisie = '01'; }, b => { b.bron.revisie = '18446744073709551616'; },
      b => { b.boekingen.pop(); }, b => { b.boekingen.push(b.boekingen[0]); },
      b => { b.boekingen[1] = structuredClone(b.boekingen[0]); },
      b => { b.boekingen[1].boeking.id = b.boekingen[0].boeking.id; },
      b => { b.boekingen[1].economischeSleutel = 'pay-stap:' + 'f'.repeat(64); },
      b => { b.boekingen[0].boeking.id = 'ander-id'; }, b => { delete b.boekingen[1].boeking.id; },
      b => { b.boekingen[0].boeking.centen = '250'; }, b => { b.boekingen[0].boeking.centen = 250.1; },
      b => { b.saldoVan = 10; }, b => { b.bron.saldi = {}; }, b => { b.boekingen[0].boeking.saldo = 10; }
    ];
    for (const veld of ['van', 'naar', 'centen', 'soort', 'ref']) {
      wijzigingen.push(b => { b.boekingen[1].boeking[veld] = veld === 'centen' ? 26 : 'afwijkend'; });
      wijzigingen.push(b => { delete b.boekingen[1].boeking[veld]; });
    }
    for (const wijzig of wijzigingen) {
      const b = paarBody(); wijzig(b);
      const r = await maakPay({ fetch: async () => protocolAntwoord(b) }).boekPaarBekend(paarVerwachting());
      assert.equal(r.onbekend, true); assert.notEqual(r.ok, true); assert.equal(r.boekingen, undefined);
    }
    for (const status of [201, 202, 204, 400, 401, 404, 409, 500, 503]) {
      const r = await maakPay({ fetch: async () => protocolAntwoord(paarBody(), status) }).boekPaarBekend(paarVerwachting());
      assert.equal(r.onbekend, true); assert.equal(r.status, status); assert.equal(r.boekingen, undefined);
    }
  });
});

test('Motorpaar protocol: malformed, netwerkfout, echte abort en uitstand blijven onbevestigd', async () => {
  await metEnv({ ...AAN, RTG_MOTOR_GELD_TIMEOUT: '5' }, async () => {
    const fixtures = [
      async () => ({ status: 200, text: async () => '{stuk' }),
      async () => { throw Error('verbinding verbroken'); },
      async (_, { signal }) => new Promise((ok, fout) => signal.addEventListener('abort', () => {
        const e = Error('afgebroken'); e.name = 'AbortError'; fout(e);
      }, { once: true }))
    ];
    for (const fetch of fixtures) {
      const r = await maakPay({ fetch }).boekPaarBekend(paarVerwachting());
      assert.equal(r.onbekend, true); assert.equal(r.status, 502); assert.notEqual(r.ok, true);
    }
  });
  await metEnv({ ...AAN, RTG_MOTOR_GELD: 'schaduw' }, async () => {
    const r = await maakPay({ fetch: () => assert.fail('uitstand doet geen I/O') }).boekPaarBekend(paarVerwachting());
    assert.equal(r.onbekend, true); assert.equal(r.status, 503);
  });
});
