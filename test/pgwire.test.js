/* Eigen PostgreSQL-client (server/pgwire.js), die het pakket `pg` verving. De
   ECHTE end-to-end-borging staat in de *.pg.test.js-integratietests (tegen een
   draaiende Postgres, met DATABASE_URL). Hier toetsen we de pure kern die altijd
   draait: type-decodering (zoals node-pg), parameter-tekstcodering en het
   ontleden van de connection string. Los: node --test test/pgwire.test.js */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const pg = require('../server/pgwire');

test('type-decodering matcht node-pg (int8 als string, int4 als getal, bool, json, null)', () => {
  assert.equal(pg._decodeer(16, 't'), true);            // bool
  assert.equal(pg._decodeer(16, 'f'), false);
  assert.equal(pg._decodeer(23, '42'), 42);             // int4 -> getal
  assert.strictEqual(pg._decodeer(20, '9007199254740993'), '9007199254740993'); // int8 -> string (precisie)
  assert.equal(pg._decodeer(701, '3.5'), 3.5);          // float8
  assert.strictEqual(pg._decodeer(1700, '9.99'), '9.99'); // numeric -> string
  assert.deepEqual(pg._decodeer(3802, '{"x":1}'), { x: 1 }); // jsonb -> object
  assert.ok(pg._decodeer(1184, '2026-07-20 12:00:00+00') instanceof Date); // timestamptz -> Date
  assert.equal(pg._decodeer(25, 'tekst'), 'tekst');     // text
  assert.equal(pg._decodeer(25, null), null);
});

test('parameter-tekstcodering: null/bool/getal/Date/Buffer/object/string', () => {
  assert.equal(pg._paramTekst(null), null);
  assert.equal(pg._paramTekst(undefined), null);
  assert.equal(pg._paramTekst(true), 't');
  assert.equal(pg._paramTekst(false), 'f');
  assert.equal(pg._paramTekst(1000000), '1000000');
  assert.equal(pg._paramTekst('hallo'), 'hallo');
  assert.equal(pg._paramTekst(new Date('2026-07-20T12:00:00Z')), '2026-07-20T12:00:00.000Z');
  assert.equal(pg._paramTekst(Buffer.from([0xab, 0xcd])), '\\xabcd');
  assert.equal(pg._paramTekst({ a: 1 }), '{"a":1}');
});

test('connection string wordt ontleed (host/port/user/password/database)', () => {
  const p = new pg.Pool({ connectionString: 'postgresql://u:p%40ss@db.host:5455/mijndb', max: 7 });
  assert.equal(p._cfg.host, 'db.host');
  assert.equal(p._cfg.port, 5455);
  assert.equal(p._cfg.user, 'u');
  assert.equal(p._cfg.password, 'p@ss', 'wachtwoord wordt url-gedecodeerd');
  assert.equal(p._cfg.database, 'mijndb');
  assert.equal(p.options.max, 7);
  // sslmode
  const s = new pg.Pool({ connectionString: 'postgresql://u@h:5432/d?sslmode=require' });
  assert.ok(s._cfg.ssl && s._cfg.ssl.rejectUnauthorized === false);
  const geen = new pg.Pool({ connectionString: 'postgres://u@h/d' });
  assert.equal(geen._cfg.ssl, false);
});

test('int16-teller is unsigned: 0..65535 zonder RangeError (batch-insert van 5000x9 params)', () => {
  // Het v3-protocol codeert het parameter-aantal als 16-bits teller. Postgres
  // staat tot 65535 params toe; een batch-insert van 5000 rijen x 9 kolommen =
  // 45000 > 32767. writeInt16BE zou daarop crashen -- dit borgt writeUInt16BE.
  assert.deepEqual([...pg._int16(0)], [0, 0]);
  assert.deepEqual([...pg._int16(1)], [0, 1]);
  assert.deepEqual([...pg._int16(32767)], [0x7f, 0xff]);      // grens signed int16
  assert.doesNotThrow(() => pg._int16(45000), 'geen RangeError meer boven 32767');
  assert.deepEqual([...pg._int16(45000)], [0xaf, 0xc8]);       // 45000 = 0xAFC8
  assert.deepEqual([...pg._int16(65535)], [0xff, 0xff]);       // maximum
});

test('SCRAM channel binding: PLUS bindt aan het cert, en zonder binding blijft c=biws', () => {
  const scram = require('../server/pgwire/scram');
  // Zonder channel binding: gewoon SCRAM-SHA-256, en c= = base64('n,,') = 'biws'.
  const s = scram.start();
  assert.equal(s.mech, 'SCRAM-SHA-256');
  assert.equal(s.gs2, 'n,,');
  const sf = 'r=' + s.nonce + 'srv,s=' + Buffer.from('zout').toString('base64') + ',i=4096';
  const vv = scram.vervolg({ password: 'x', nonce: s.nonce, clientFirstBare: s.clientFirstBare, serverFirst: sf, gs2: s.gs2, cbindData: s.cbindData });
  assert.equal(vv.clientFinal.toString().match(/c=([^,]+)/)[1], 'biws', 'geen binding -> biws (geen regressie)');
  // Met channel binding: SCRAM-SHA-256-PLUS en c= = base64(gs2-header + cert-hash).
  const cb = scram.kanaalBinding(Buffer.alloc(40, 7)); // nep-DER -> onbekende OID -> sha256
  assert.equal(cb.header, 'p=tls-server-end-point,,');
  assert.equal(cb.data.length, 32);                    // sha256
  const sp = scram.start(cb);
  assert.equal(sp.mech, 'SCRAM-SHA-256-PLUS');
  const vp = scram.vervolg({ password: 'x', nonce: sp.nonce, clientFirstBare: sp.clientFirstBare, serverFirst: 'r=' + sp.nonce + 'srv,s=' + Buffer.from('zout').toString('base64') + ',i=4096', gs2: sp.gs2, cbindData: sp.cbindData });
  const verwacht = Buffer.concat([Buffer.from('p=tls-server-end-point,,'), cb.data]).toString('base64');
  assert.equal(vp.clientFinal.toString().match(/c=([^,]+)/)[1], verwacht);
  assert.equal(scram.kanaalBinding(null), null, 'geen cert -> geen binding');
});

test('lege pool: tellers en options kloppen (geen verbinding nodig)', () => {
  const p = new pg.Pool({ connectionString: 'postgres://u@127.0.0.1:1/d', max: 3 });
  assert.equal(p.totalCount, 0);
  assert.equal(p.idleCount, 0);
  assert.equal(p.waitingCount, 0);
  assert.equal(p.options.max, 3);
  assert.equal(typeof p.query, 'function');
  assert.equal(typeof p.connect, 'function');
  assert.equal(typeof p.end, 'function');
});

test('pool meldt fouten van levende idle clients, niet van al afgestoten verbindingen', async t => {
  t.mock.method(pg.Client.prototype, 'connect', async () => {});
  const p = new pg.Pool({ idleTimeoutMillis: 0 });
  const c = await p.connect();
  c.release();
  const fout = new Error('late ECONNRESET');
  let melding;
  p.once('error', (e, client) => { melding = { e, client, aantal: p.totalCount }; });
  c.emit('error', fout);
  assert.deepEqual(melding, { e: fout, client: c, aantal: 0 }, 'een echte idle-fout blijft zichtbaar, na verwijdering');
  assert.equal(p.idleCount, 0);
  assert.doesNotThrow(() => c.emit('error', fout), 'dezelfde afgestoten verbinding kan niet opnieuw de pool laten vallen');
  const tweede = await p.connect();
  tweede.release();
  await p.end();
  assert.doesNotThrow(() => tweede.emit('error', fout), 'late socketfout na bewuste afsluiting is geen actieve poolfout');
  assert.equal(p.totalCount, 0);
  assert.equal(p.idleCount, 0);
});

test('query op een gesloten client faalt direct in plaats van eeuwig te wachten', async () => {
  const c = new pg.Client({ host: '127.0.0.1', port: 1, user: 'u', database: 'd' });
  c._dood = true;
  await assert.rejects(
    Promise.race([
      c.query('ROLLBACK'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('query bleef wachten')), 100))
    ]),
    /verbinding gesloten/
  );
  assert.equal(c.wachtrij.length, 0, 'een onuitvoerbare rollback blijft niet in de wachtrij staan');
});

/* --- de ontvangst: stukjes zeggen niets over berichten (server/pgwire/ontvangst.js) --- */
const maakOntvangst = require('../server/pgwire/ontvangst');
const bericht = (type, inhoud) => { const b = Buffer.from(inhoud), kop = Buffer.alloc(5); kop[0] = type.charCodeAt(0); kop.writeInt32BE(4 + b.length, 1); return Buffer.concat([kop, b]); };

test('elke verdeling in stukjes geeft dezelfde berichten', () => {
  const reeks = [['D', 'een'], ['C', ''], ['D', 'x'.repeat(70)], ['Z', 'I'], ['D', 'laatste']];
  const alles = Buffer.concat(reeks.map(([t, i]) => bericht(t, i)));
  for (let maat = 1; maat <= alles.length; maat++) {
    const kreeg = [], o = maakOntvangst((t, p) => kreeg.push([t, p.toString()]), assert.fail);
    for (let i = 0; i < alles.length; i += maat) o.neem(alles.subarray(i, i + maat));
    assert.deepEqual(kreeg, reeks, 'stukjes van ' + maat);
    assert.equal(o.wacht(), 0);
  }
});

test('een grote rij in honderden stukjes wordt een keer gekopieerd, niet bij elk stukje opnieuw', (t) => {
  const groot = bericht('D', 'r'.repeat(4 * 1024 * 1024)), kreeg = [];
  const o = maakOntvangst((type, p) => kreeg.push(p.length), assert.fail);
  let gekopieerd = 0; const echt = Buffer.concat;
  t.after(() => { Buffer.concat = echt; });
  Buffer.concat = (lijst, n) => { const uit = echt(lijst, n); gekopieerd += uit.length; return uit; };
  for (let i = 0; i < groot.length; i += 16384) o.neem(groot.subarray(i, i + 16384));
  assert.deepEqual(kreeg, [4 * 1024 * 1024]);
  assert.ok(gekopieerd <= 2 * groot.length, 'gekopieerd: ' + gekopieerd + ' van ' + groot.length);
});

test('een bericht dat niet te verwerken is meldt een fout, en het volgende stukje gaat gewoon verder', () => {
  const fouten = [], kreeg = [];
  const o = maakOntvangst((t) => { if (t === 'X') throw new Error('stuk'); kreeg.push(t); }, (e) => fouten.push(e.message));
  o.neem(Buffer.concat([bericht('A', '1'), bericht('X', '2'), bericht('B', '3')]));
  assert.deepEqual([kreeg, fouten], [['A'], ['stuk']]);
  o.neem(bericht('C', '4'));
  assert.deepEqual(kreeg, ['A', 'B', 'C']);
});
