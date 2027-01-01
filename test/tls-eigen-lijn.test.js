'use strict';
/* TUSSEN EIGEN MACHINES: de ankerpost, de anker-sink, de motor en de Zaakdoos. Beide
   kanten zijn van RTG, dus hier geldt het profiel `intern` van server/lib/tls-beleid.js:
   een hybride sleuteluitwisseling of geen verbinding. De noodserver, de vijfde eigen
   lijn, heeft een eigen toets (nood.test.js). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { INTERN, naam } = require('./lib/tls-bellers');
const { KETENS } = require('./lib/tls-doos');
const { overkant } = require('./lib/tls-overkant');
const { luister, sluit } = require('./lib/handdruk');
const { ec, inKind } = require('./lib/tls-kind').vertrouwen(Object.keys(INTERN).map(naam));

const KLASSIEK = [{ minVersion: 'TLSv1.3', ecdhCurve: 'X25519:prime256v1:secp384r1' }, { maxVersion: 'TLSv1.2' }];
async function belAlle(tlsOpties, env) {
  const o = await overkant({ ...ec, ...tlsOpties });
  try {
    return await inKind(poorten => { const b = require('./test/lib/tls-bellers'); return b.belAlle(poorten, b.INTERN); }, o.poorten, env);
  } finally { await o.sluit(); }
}

test('elke eigen lijn komt hybride tot stand, en dan is er niets te melden', async () => {
  const { uit, regels } = await belAlle({ minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' });
  for (const [k, r] of Object.entries(uit)) assert.deepEqual([k, r.ok, r.tekst], [k, true, undefined]);
  assert.deepEqual(regels, []);
});

test('kan de eigen overkant het niet, dan is er geen verbinding, en elke beller zegt waarom', async () => {
  for (const tls of KLASSIEK) {
    const { uit, regels } = await belAlle(tls);
    for (const [k, r] of Object.entries(uit)) {
      assert.equal(r.ok, false, k + ' viel terug op ' + JSON.stringify(tls));
      assert.match(r.tekst, /geen TLS 1\.3 met een hybride groep.*RTG_TLS_INTERN_VOORKEUR/, k);
    }
    assert.equal(regels.filter(r => /\[doos\] GEEN CLOUD/.test(r)).length, 1, 'de doos meldt het zelf ook:\n' + regels.join('\n'));
  }
});

test('alleen een met name genoemde host mag terugvallen, en dat staat in het log', async () => {
  const { uit, regels } = await belAlle(KLASSIEK[0], { RTG_TLS_INTERN_VOORKEUR: Object.keys(INTERN).filter(k => k !== 'sink').map(naam).join(',') });
  for (const [k, r] of Object.entries(uit)) assert.equal(r.ok, k !== 'sink', k + ' ' + r.tekst);
  for (const k of Object.keys(INTERN)) assert.equal(regels.filter(r => r.includes('[tls] ' + naam(k) + ' koos')).length, k === 'sink' ? 0 : 1, k);
});

test('de motor en een buurdoos mogen op het eigen netwerk zonder TLS, en nooit naar een openbaar adres', async () => {
  /* Elke lijn uit deze toets draagt een naam (motor, buurdoos.local, ...). Komt er iets binnen op het kale
     127.0.0.1, dan is dat een andere toets: die prikt tijdens het opstarten op een poort die hij net had
     losgelaten (vrijePoort in ./helper.js) en die deze server intussen kreeg (CI, 29 december 2026). */
  const gezien = [];
  const plat = http.createServer((q, a) => {
    if (!/^127\.0\.0\.1(:|$)/.test(q.headers.host)) gezien.push(q.headers.host + q.url);
    q.resume(); a.end('{"ok":true,"som":0}');
  });
  const poort = await luister(plat);
  try {
    const { uit, regels } = await inKind(async poort => {
      const S = './server/', uit = {}, wacht = ms => new Promise(r => setTimeout(r, ms));
      for (const host of ['motor', 'motor.toetsbedrijf.nl']) {
        const url = 'http://' + host + ':' + poort;
        Object.assign(process.env, { RTG_MOTOR_REKEN_URL: url, RTG_MOTOR_SHADOW: url, RTG_MAGNAAT_RUST: 'motor' });
        const geld = await require(S + 'kern/motorzekering')({ url, koppen: () => ({}), timeoutMs: 4000 }).verstuur('/geld', {});
        const spiegel = require(S + 'kern/pay/schaduw')();
        const schaduw = await spiegel.stand(0);
        spiegel.spiegel({ van: 'a', naar: 'b', centen: 1 });
        await wacht(400);                          // de spiegel stuurt elke 200 ms wat er ligt
        const reken = await require(S + 'kern/magnaat-motorklant')().markt({}).catch(e => ({ fout: e.message }));
        uit[host] = [geld.fout ? geld.fout.error : geld.http, schaduw.fout || schaduw.gelijk, reken.fout || reken.ok];
      }
      // de cloud is weg, dus de doos geeft zijn melding af bij de buren
      const doos = require('./test/lib/tls-bellers').maakDoos({ RTG_DOOS_NETWERK: '1', RTG_DOOS_CLOUD: 'http://cloud.local:' + poort,
        RTG_DOOS_BUREN: 'http://buur.toetsbedrijf.nl:' + poort + ',http://buurdoos.local:' + poort });
      await doos.tik(); await doos.tik();
      await wacht(300);
      uit.doos = doos.status();
      // en het anker alleen als de beheerder dat zelf heeft gezegd
      const post = () => require(S + 'lib/ankerpost').maakAnkerpost({ ankerdienst: { blok: () => ({ zegel: 'z' }) },
        omgeving: { RTG_ANKERPOST_URL: 'http://anker.local:' + poort } }).post();
      uit.anker = [(await post()).reden];
      process.env.RTG_ANKERPOST_ONVEILIG = '1';
      uit.anker.push((await post()).ok);
      return uit;
    }, poort);
    assert.deepEqual(uit.motor, [200, true, true]);
    for (const reden of uit['motor.toetsbedrijf.nl']) assert.match(String(reden), /motor\.toetsbedrijf\.nl:\d+ staat als http ingesteld/);
    assert.equal(uit.doos.modus, 'lokaal');
    assert.match(uit.doos.lijnGeweigerd, /cloud\.local:\d+ staat als http ingesteld/, 'de cloud mag ook op het eigen netwerk niet in platte tekst');
    assert.deepEqual(gezien.map(g => g.replace(/:\d+/, '')), ['motor/geld', 'motor/api/motor/status', 'motor/api/pay/boekbatch', 'motor/api/reken/magnaat/markt',
      'buurdoos.local/api/doos/buurmelding', 'anker.local/anker']);
    assert.match(uit.anker[0], /onversleuteld/);
    assert.equal(uit.anker[1], true);
    assert.equal(regels.filter(r => /GEEN CLOUD/.test(r)).length, 1, 'een keer, en niet bij elke tik');
    assert.ok(regels.some(r => /buurdoos overgeslagen: buur\.toetsbedrijf\.nl/.test(r)), regels.join('\n'));
  } finally { await sluit(plat); }
});

test('geen enkel verzoek van de Zaakdoos valt terug, ook niet als de cloud onderweg verandert', async () => {
  const { uit } = await inKind(cert => require('./test/lib/tls-doos').alleKetens(cert), ec);
  for (const [k, { paden }] of Object.entries(KETENS)) {
    assert.deepEqual([uit[k].heel.gezien, uit[k].heel.geweigerd], [paden, 0], k);
    uit[k].terug.forEach((r, i) => {
      assert.deepEqual(r.gezien, paden.slice(0, i), k + ': ' + paden[i] + ' ging over een klassieke lijn');
      assert.ok(r.geweigerd >= 1, k + ': ' + paden[i] + ' is niet geprobeerd');
    });
  }
  // wie een ping kwijtraakt aan het beleid, houdt de reden vast tot er weer een lijn is
  assert.equal(uit.kloon.heel.status.lijnGeweigerd, null);
  assert.match(uit.kloon.terug[0].status.lijnGeweigerd, /geen TLS 1\.3 met een hybride groep/);
});

test('het paneel van de doos noemt een geweigerde lijn anders dan een lijn die weg is', async () => {
  const code = fs.readFileSync(path.join(__dirname, '..', 'public', 'apps', 'doos.js'), 'utf8');
  const tekst = async status => {
    const el = {}, maak = () => ({ appendChild() {}, addEventListener() {}, setAttribute() {} });
    let start;
    vm.runInNewContext(code, { Promise, Date, String, Number, Math, setInterval() {},
      document: { getElementById: id => (el[id] = el[id] || maak()), createElement: maak, addEventListener: (n, f) => { start = f; } },
      fetch: async u => ({ ok:true, json: async () => (/status/.test(u) ? { doos: true, clouds: 1, ...status } : null) }) });
    start();
    for (let i = 0; i < 20; i++) await null;
    return el.badgeTekst.textContent;
  };
  assert.equal(await tekst({ modus: 'lokaal' }), 'Lokaal · de lijn is weg, de zaak werkt door');
  assert.equal(await tekst({ modus: 'lokaal', lijnGeweigerd: 'de cloud kan het niet' }), 'Lokaal · geen veilige lijn: de cloud kan het niet');
  assert.equal(await tekst({ modus: 'cloud', lijnGeweigerd: null }), 'Online · doorgeefluik naar de cloud');
});
