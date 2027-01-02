/* De mailpoorten verwerken regels een voor een, op volgorde, en laten zich niet volgooien. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const net = require('node:net');
const regelknip = require('../server/lib/regelknip');
const hoogstens = require('../server/lib/hoogstens');
const { wachtOpWaarde } = require('./helper');

function knip(opties) {
  const sok = { stil: 0, pause() { this.stil++; }, resume() { this.stil--; } };
  return { sok, data: regelknip({ sok, teLang() {}, ...opties }) };
}

test('een trage regel wordt niet ingehaald door het volgende pakket', async () => {
  // elke regel blijft open tot de toets hem loslaat; intussen mag er geen tweede beginnen
  const begonnen = [], gezien = [], los = {};
  const k = knip({ regel: async r => { begonnen.push(r); await new Promise(res => { los[r] = res; }); gezien.push(r); } });
  k.data('een\r\ntw'); k.data('ee\r\n'); k.data('drie\r\n');
  for (const [i, r] of ['een', 'twee', 'drie'].entries()) {
    await wachtOpWaarde(() => los[r], { wat: 'regel ' + r });
    assert.equal(begonnen.length, i + 1, 'er begon een regel terwijl de vorige nog liep');
    los[r]();
  }
  await wachtOpWaarde(() => gezien.length === 3 && k.sok.stil === 0, { wat: 'alle regels klaar en de socket loopt weer' });
  assert.deepEqual(gezien, ['een', 'twee', 'drie']);
});

test('na het afscheid wordt er niets meer verwerkt', async () => {
  const gezien = [], k = knip({ regel: async r => { gezien.push(r); return r === 'dag' ? regelknip.STOP : undefined; } });
  await k.data('dag\nnog iets\n'); await k.data('en nog\n');
  assert.deepEqual(gezien, ['dag']);
});

test('veel gewone regels mag, een regel zonder einde niet', async () => {
  let n = 0, lang = 0; const k = knip({ max: 100, regel: async () => { n++; }, teLang: () => { lang++; } });
  await k.data('hallo\n'.repeat(500)); assert.deepEqual([n, lang], [500, 0]);
  await k.data('x'.repeat(101)); assert.equal(lang, 1);
});

test('IMAP weigert een regel zonder einde en blijft daarna bereikbaar', async () => {
  const srv = await require('../server/imap-server')({ poort: 0, host: '127.0.0.1', post: {}, accounts: {} }).start().catch(e => e);
  assert.ok(srv.address, String(srv));
  try {
    const praat = tekst => new Promise((res, rej) => { let uit = ''; const c = net.connect(srv.address().port, '127.0.0.1', () => c.write(tekst));
      c.on('data', d => { uit += d; }); c.on('close', () => res(uit)); c.on('error', () => res(uit)); setTimeout(() => rej(new Error('blijft open: ' + uit)), 4000).unref(); });
    assert.match(await praat('a'.repeat(70000)), /BYE Regel te lang/);
    assert.match(await praat('a1 LOGOUT\r\n'), /klaar[\s\S]*BYE/);
  } finally { srv.close(); }
});

test('hoogstens: nooit meer dan n tegelijk, antwoord op volgorde', async () => {
  let nu = 0, top = 0;
  const uit = await hoogstens(3, [5, 1, 4, 2, 3, 6], async x => { top = Math.max(top, ++nu);
    for (let i = 0; i < x; i++) await new Promise(setImmediate); nu--; return x * 2; });
  assert.deepEqual(uit, [10, 2, 8, 4, 6, 12]); assert.equal(top, 3);
  assert.deepEqual(await hoogstens(3, [], async () => 1), []);
});
