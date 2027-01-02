/* DE LOGREDACTIE TAK VOOR TAK (server/log-redactie.js).

   Wat dit bestand vasthoudt: welke geheimvormen geheimVrij wegschrijft (PEM,
   wachtwoord in een verbindings-URL, betaal- en AWS-sleutels, Basic en Bearer,
   Cookie, sleutel=waarde, lange hex, querytokens, codes en de twee adressen
   met een geheim pad), hoe veiligeWaarde door objecten en lijsten loopt (met
   een dieptegrens en geheime veldnamen), hoe veiligeFout een fout schoonmaakt,
   wat urlZonderGeheim van een URL overlaat, en dat bewaakConsole maar een keer
   aangaat. De console-bewaking draait op een nepdoel, nooit op de echte
   console van het toetsproces. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const PAD = require.resolve('../server/log-redactie');
const red = require('../server/log-redactie');

test('geheimVrij: null en undefined worden een lege tekst, een getal een tekst', () => {
  assert.equal(red.geheimVrij(null), '');
  assert.equal(red.geheimVrij(undefined), '');
  assert.equal(red.geheimVrij(42), '42');
  assert.equal(red.geheimVrij('gewone zin zonder geheim'), 'gewone zin zonder geheim');
});

/* De nepsleutels worden uit stukken opgebouwd: als letterlijke tekst zou de
   geheimscan (npm run secrets) ze terecht als lek melden. */
const PRIV = 'PRIVATE' + ' KEY';
test('geheimVrij: een PEM-sleutel verdwijnt, ook zonder slotregel', () => {
  const pem = 'voor -----BEGIN RSA ' + PRIV + '-----\nMIIabc\n-----END RSA ' + PRIV + '----- na';
  assert.equal(red.geheimVrij(pem), 'voor [GEHEIM] na');
  assert.equal(red.geheimVrij('x -----BEGIN ' + PRIV + '-----\nMIIabc afgekapt'), 'x [GEHEIM]');
});

test('geheimVrij: het wachtwoord in een verbindings-URL gaat weg, schema en host blijven', () => {
  assert.equal(red.geheimVrij('redis://gebruiker:Zomer2026@cache.intern:6379'), 'redis://[GEHEIM]@cache.intern:6379');
  assert.equal(red.geheimVrij('postgresql://u:ww@db:5432/rtg'), 'postgresql://[GEHEIM]@db:5432/rtg');
  /* Zonder wachtwoord is er niets weg te halen. */
  assert.equal(red.geheimVrij('https://rtg.nl/pad'), 'https://rtg.nl/pad');
});

test('geheimVrij: betaal-, webhook- en AWS-sleutels', () => {
  assert.equal(red.geheimVrij('sleutel sk_live_abcDEF123456'), 'sleutel [GEHEIM]');
  assert.equal(red.geheimVrij('rk_test_ZZZZZZZZ'), '[GEHEIM]');
  assert.equal(red.geheimVrij('whsec_abc+/=123'), '[GEHEIM]');
  assert.equal(red.geheimVrij('id ' + 'AKIA' + 'ABCDEFGHIJKLMNOP eind'), 'id [GEHEIM] eind');
  /* Te kort om een sleutel te zijn. */
  assert.equal(red.geheimVrij('sk_live_ab'), 'sk_live_ab');
});

test('geheimVrij: Basic, Bearer en Cookie in een kop', () => {
  assert.equal(red.geheimVrij('Authorization: Basic dXNlcjpwYXNz'), 'Authorization: [GEHEIM] [GEHEIM]');
  assert.equal(red.geheimVrij('kop Basic dXNlcjpwYXNz'), 'kop Basic [GEHEIM]');
  assert.equal(red.geheimVrij('Bearer abc.def'), 'Bearer [GEHEIM]');
  assert.equal(red.geheimVrij('x bearer tok123, verder'), 'x Bearer [GEHEIM], verder');
  assert.equal(red.geheimVrij('Cookie: rtg=abc; b=c\nvolgende'), 'Cookie: [GEHEIM]\nvolgende');
});

test('geheimVrij: sleutel=waarde onder een geheime naam, met of zonder aanhalingstekens', () => {
  assert.equal(red.geheimVrij('password=geheim1'), 'password=[GEHEIM]');
  assert.equal(red.geheimVrij('{"wachtwoord":"zomer"}'), '{"wachtwoord":"[GEHEIM]"}');
  assert.equal(red.geheimVrij('api_key: abc&x=1'), 'api_key: [GEHEIM]&x=1');
  assert.equal(red.geheimVrij('client-secret=q1'), 'client-secret=[GEHEIM]');
  assert.equal(red.geheimVrij('naam=jan'), 'naam=jan');
});

test('geheimVrij: lange hex (ook met voorvoegsel), querytokens en codes', () => {
  const hex = 'a'.repeat(32);
  assert.equal(red.geheimVrij('k ' + hex), 'k [GEHEIM]');
  assert.equal(red.geheimVrij('GS.' + 'B'.repeat(32)), '[GEHEIM]');
  assert.equal(red.geheimVrij('GS%2e' + 'C'.repeat(40)), '[GEHEIM]');
  assert.equal(red.geheimVrij('/x?token=abc&y=1'), '/x?token=[GEHEIM]&y=1');
  assert.equal(red.geheimVrij('/x#kassacode=99'), '/x#kassacode=[GEHEIM]');
  assert.equal(red.geheimVrij('kamercode: ABC12'), 'kamercode=[GEHEIM]');
  assert.equal(red.geheimVrij('uitnodigingscode=Q9'), 'uitnodigingscode=[GEHEIM]');
  assert.equal(red.geheimVrij('code=77'), 'code=[GEHEIM]');
});

test('geheimVrij: een werkplekcode en een projectiecredential in een pad', () => {
  assert.equal(red.geheimVrij('GET /werken/ABCD-1234?x'), 'GET /werken/:code?x');
  assert.equal(red.geheimVrij('/api/projectie/zz9/scherm'), '/api/projectie/:credential/scherm');
});

test('urlZonderGeheim: alleen schema, host, poort en een echt pad', () => {
  assert.equal(red.urlZonderGeheim('redis://u:ww@cache:6379'), 'redis://cache:6379');
  assert.equal(red.urlZonderGeheim('postgres://u:ww@db:5432/rtg?ssl=1'), 'postgres://db:5432/rtg');
  assert.equal(red.urlZonderGeheim('https://rtg.nl/'), 'https://rtg.nl');
  assert.equal(red.urlZonderGeheim('geen url met u:ww@'), '[onleesbare url]');
  assert.equal(red.urlZonderGeheim(undefined), '[onleesbare url]');
});

test('veiligeWaarde: tekst wordt geredigeerd, getallen en null blijven', () => {
  assert.equal(red.veiligeWaarde('password=x1'), 'password=[GEHEIM]');
  assert.equal(red.veiligeWaarde(7), 7);
  assert.equal(red.veiligeWaarde(null), null);
  assert.equal(red.veiligeWaarde(undefined), undefined);
  assert.equal(red.veiligeWaarde(true), true);
});

test('veiligeWaarde: een geheime veldnaam maakt de waarde geheim, welke vorm hij ook heeft', () => {
  const uit = red.veiligeWaarde({ wachtwoord: 'zomer2026', Pin: '1234', naam: 'jan', token: '', otp: 5,
    nieuwwachtwoord: 'x', herstelcode: 'y', kop: 'Bearer q' });
  assert.deepEqual(uit, { wachtwoord: '[GEHEIM]', Pin: '[GEHEIM]', naam: 'jan', token: '', otp: '[GEHEIM]',
    nieuwwachtwoord: '[GEHEIM]', herstelcode: '[GEHEIM]', kop: 'Bearer [GEHEIM]' });
});

test('veiligeWaarde: lijsten worden afgekapt op 100 en lopen door', () => {
  const lijst = Array.from({ length: 150 }, (_, i) => i === 0 ? 'secret=a' : i);
  const uit = red.veiligeWaarde(lijst);
  assert.equal(uit.length, 100);
  assert.equal(uit[0], 'secret=[GEHEIM]');
  assert.equal(uit[99], 99);
});

test('veiligeWaarde: de dieptegrens kapt het restant af zonder ongeredigeerde uitvoer', () => {
  const diep = { a: { b: { c: { d: { e: 'password=x' } } } } };
  const uit = red.veiligeWaarde(diep);
  /* Diepte 0..3 wordt gekopieerd; daaronder mag niets ongeredigeerd ontsnappen. */
  assert.notEqual(uit.a, diep.a);
  assert.equal(uit.a.b.c.d, '[AFGEKAPT]');
  assert.ok(!JSON.stringify(uit).includes('password=x'));
  assert.equal(diep.a.b.c.d.e, 'password=x', 'de bron blijft intact');
  const ondiep = red.veiligeWaarde({ a: { b: 'password=y' } });
  assert.equal(ondiep.a.b, 'password=[GEHEIM]');
});

test('veiligeFout: bericht, stapel en code worden geredigeerd; naam blijft', () => {
  const e = new TypeError('verbinding redis://u:geheim@h:1 mislukt');
  e.code = 'token=abc';
  const v = red.veiligeFout(e);
  assert.ok(v instanceof Error);
  assert.equal(v.name, 'TypeError');
  assert.equal(v.message, 'verbinding redis://[GEHEIM]@h:1 mislukt');
  assert.ok(!v.stack.includes('geheim@'));
  assert.equal(v.code, 'token=abc');
  const metQuery = new Error('x'); metQuery.code = '/p?token=z';
  assert.equal(red.veiligeFout(metQuery).code, '/p?token=[GEHEIM]');
});

test('veiligeFout: een niet-fout wordt een fout; zonder code geen code, zonder naam Error, zonder stapel een eigen', () => {
  const v = red.veiligeFout('password=abc');
  assert.ok(v instanceof Error);
  assert.equal(v.message, 'password=[GEHEIM]');
  assert.equal('code' in v, false);
  const naamloos = new Error('m'); naamloos.name = ''; naamloos.stack = '';
  const w = red.veiligeFout(naamloos);
  assert.equal(w.name, 'Error');
  assert.ok(typeof w.stack === 'string' && w.stack.length > 0);
  const nulcode = new Error('n'); nulcode.code = 0;
  assert.equal(red.veiligeFout(nulcode).code, '0');
});

test('bewaakConsole: gaat een keer aan, redigeert argumenten en fouten, slaat ontbrekende methoden over', () => {
  delete require.cache[PAD];
  const vers = require(PAD);
  try {
    const gezien = [];
    const doel = {
      log: (...a) => gezien.push(['log', ...a]),
      error: (...a) => gezien.push(['error', ...a]),
      warn: 'geen functie'
    };
    assert.equal(vers.bewaakConsole(doel), true);
    assert.equal(vers.bewaakConsole(doel), false, 'een tweede keer wikkelt niet opnieuw');
    assert.equal(doel.warn, 'geen functie');
    assert.equal('info' in doel, false);
    doel.log('password=x', { secret: 'y' }, 3);
    doel.error(new Error('Bearer abc'));
    assert.equal(gezien.length, 2);
    assert.deepEqual(gezien[0], ['log', 'password=[GEHEIM]', { secret: '[GEHEIM]' }, 3]);
    assert.equal(gezien[1][0], 'error');
    assert.ok(gezien[1][1] instanceof Error);
    assert.equal(gezien[1][1].message, 'Bearer [GEHEIM]');
  } finally {
    delete require.cache[PAD];
    require(PAD);
  }
});

test('veiligeWaarde: geheime getallen, arrays en objecten blijven afgeschermd', () => {
  for (const waarde of [731947, ['kanarie'], { deel: 'kanarie' }, false]) {
    assert.deepEqual(red.veiligeWaarde({ token: waarde }), { token: '[GEHEIM]' });
  }
  assert.deepEqual(red.veiligeWaarde({ token: null }), { token: null });
});
test('veiligeWaarde: een kring en geneste lijsten lekken geen diep restant', () => {
  const bron = { veilig: 'diagnose' }; bron.volgende = bron;
  const uit = red.veiligeWaarde(bron);
  assert.doesNotThrow(() => JSON.stringify(uit));
  assert.equal(uit.volgende.volgende.volgende.volgende, '[AFGEKAPT]');
  assert.equal(red.veiligeWaarde([[[[{ password: 'kanarie' }]]]])[0][0][0][0], '[AFGEKAPT]');
});

test('console, logger en fouttracker ontvangen geen geheime waarden voorbij type- of dieptegrenzen', () => {
  const r = require('node:child_process').spawnSync(process.execPath, ['-e', `
    const { bewaakConsole } = require('./server/log-redactie');
    const { log } = require('./server/log');
    const bron = { event: 'diagnose-behouden', otp: 731947,
      token: ['synthetisch-token-kanarie'],
      a: { b: { c: { d: { password: 'synthetisch-diep-kanarie' } } } } };
    bewaakConsole();
    console.warn('console-proef', bron);
    log.info('logger-proef', bron);
    log.onError((err, context) => process.stdout.write('tracker-proef ' + JSON.stringify(context) + '\\n'));
    log.uitzondering(new Error('synthetische storing'), bron);
    if (bron.otp !== 731947 || bron.token[0] !== 'synthetisch-token-kanarie') process.exitCode = 1;
  `], { cwd: require('node:path').join(__dirname, '..'), encoding: 'utf8', timeout: 30000,
    env: { PATH: process.env.PATH, LOG_JSON: '1', LOG_LEVEL: 'info', NODE_ENV: 'test' } });
  assert.equal(r.error, undefined);
  assert.equal(r.status, 0, r.stderr);
  const uit = r.stdout + r.stderr;
  for (const teken of ['console-proef', 'logger-proef', 'tracker-proef', 'diagnose-behouden'])
    assert.ok(uit.includes(teken), 'de uitvoergrens is daadwerkelijk geraakt: ' + teken);
  for (const geheim of ['731947', 'synthetisch-token-kanarie', 'synthetisch-diep-kanarie'])
    assert.ok(!uit.includes(geheim), 'geheim bleef binnen: ' + geheim);
});
