/* De Beroepen-Bibliotheek van de RTFoundation: per beroep een echte les uit het
   vak. Deze toets bewaakt dat er niets verzonnen terugkomt.
   Draai los: node --test test/beroepenbieb.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');
const { BEROEPEN, maakBeroepenBieb, metLes } = require('../server/kern/beroepenbieb');
const { DOELEN } = require('../server/kern/leerstof');

function api(base, pad, body) {
  return fetch(base + '/api/rtf/beroepen' + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, sess, mini;
test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-beroepen-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then(r => r.json());
  const g = await post('/api/foundation/gezin/maak', { gezinsnaam: 'Vakgezin', naam: 'Mam', pin: '1234' });
  const kind = async (naam, groep) => {
    const kp = await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'kind', groep });
    return { code: g.code, token: (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kp.profiel.id })).token };
  };
  sess = await kind('Sem', 'tiener'); mini = await kind('Bo', 'mini');
  assert.ok(sess.token && mini.token, 'de kind-profielen zijn ingelogd');
});
test.after(() => stop(srv && srv.child));

test('1. elk beroep heeft een echte, eigen les en verwijst naar lessen die bestaan', () => {
  const { TECHNIEK_BEROEPEN, ZAKEN_BEROEPEN } = require('../server/kern/beroepenbieb/data');
  assert.deepEqual(BEROEPEN.map(b => b.naam).sort(), [...TECHNIEK_BEROEPEN, ...ZAKEN_BEROEPEN].sort(), 'elk beroep op de lijst heeft een les, en andersom');
  for (const b of BEROEPEN) {
    assert.ok(b.les.length > 200, b.naam + ': de les is te kort om een les te zijn');
    for (const veld of ['uitleg', 'vraag', 'antwoord', 'probeer']) assert.ok(b[veld].length > 15, b.naam + ' mist ' + veld);
    assert.ok(b.doelen.length && b.doelen.every(d => Object.hasOwn(DOELEN, d)), b.naam + ' wijst naar een onbekend leerdoel');
    for (const veld of ['sterren', 'versie', 'winkelwaardeCenten', 'grootteMB', 'niveau']) assert.ok(!(veld in b), 'verzonnen cijfer terug: ' + veld);
  }
  assert.equal(new Set(BEROEPEN.map(b => b.les)).size, BEROEPEN.length, 'geen les staat er twee keer in');
  assert.ok(metLes('Lasser')); assert.ok(!metLes('Astronaut'), 'wat er niet is, belooft hij niet');
});

test('2. het overzicht telt wat er is, en zoeken vindt het beroep zelf', async () => {
  const o = await api(base, '', sess);
  assert.equal(o.status, 200); assert.equal(o.body.totaal, BEROEPEN.length);
  assert.equal(o.body.werelden.reduce((n, w) => n + w.aantal, 0), BEROEPEN.length);
  const las = await api(base, '/catalogus', { ...sess, wereld: 'techniek', zoek: 'lasser' });
  assert.deepEqual(las.body.items.map(b => b.naam), ['Lasser']);
  const sector = o.body.werelden.find(w => w.id === 'zaken').sectoren[0];
  const per = await api(base, '/catalogus', { ...sess, wereld: 'zaken', sector });
  assert.ok(per.body.items.length && per.body.items.every(b => b.sector === sector && b.wereld === 'zaken'));
  for (const zoek of ['cooperatie', 'Coöperatie']) assert.ok((await api(base, '/catalogus', { ...sess, wereld: 'zaken', zoek })).body.items.some(b => b.naam === 'Coöperatiebestuurder'), zoek);
  const niks = await api(base, '/catalogus', { ...sess, wereld: 'techniek', zoek: 'qqqxyz' });
  assert.deepEqual([niks.body.totaal, niks.body.items.length], [0, 0]);
  const een = await api(base, '/catalogus', { ...sess, wereld: 'techniek', per: 24, pagina: 1 }), ids = een.body.items.map(b => b.id);
  assert.equal(een.body.totaal, 100);
  for (let p = 2; p <= een.body.paginas; p++) ids.push(...(await api(base, '/catalogus', { ...sess, wereld: 'techniek', per: 24, pagina: p })).body.items.map(b => b.id));
  assert.equal(new Set(ids).size, een.body.totaal, 'bladeren toont alles, en niets dubbel');
  assert.equal((await api(base, '/catalogus', { ...sess, wereld: 'bestaatniet' })).status, 404);
});

test('3. de schoollessen erbij volgen het niveau van het profiel', async () => {
  const vraag = { wereld: 'techniek', zoek: 'timmerman' };
  const tiener = (await api(base, '/catalogus', { ...sess, ...vraag })).body.items[0];
  assert.ok(tiener.doelen.some(d => d.id === 'wiskunde.vo.pythagoras' && d.naam));
  const klein = (await api(base, '/catalogus', { ...mini, ...vraag })).body.items[0];
  assert.deepEqual(klein.doelen, [], 'een kleuter krijgt geen link naar een les die nog dicht is');
});

test('4. bewaren en weghalen per profiel; oude nummers vallen weg; zonder profiel blijft alles dicht', async () => {
  const id = 'zaken-ondernemer';
  assert.equal((await api(base, '/installeer', { ...sess, id })).body.aantal, 1);
  assert.ok((await api(base, '/installeer', { ...sess, id })).body.alBewaard);
  assert.deepEqual((await api(base, '/mijn', sess)).body.apps.map(b => b.id), [id]);
  assert.deepEqual((await api(base, '/mijn', mini)).body.apps, []);
  assert.equal((await api(base, '/weg', { ...sess, id })).body.aantal, 0);
  assert.equal((await api(base, '/installeer', { ...sess, id: 'techniek-12' })).status, 404, 'een verzonnen app van vroeger bestaat niet');
  assert.equal((await api(base, '', { code: sess.code, token: 'fout' })).status, 403);
  const { beroepenbieb } = maakBeroepenBieb({ db: { data: { beroepenInstallaties: { h: ['techniek-12', id] } } }, save() {} });
  assert.deepEqual(beroepenbieb.mijnApps('h').map(b => b.id), [id]);
});
