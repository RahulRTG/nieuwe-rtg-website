/* De 9+-ronde: de app-gids dekt elke app-pagina met echte uitleg, en Rahul
   is er kindveilig voor het hele gezin in de RTFoundation.
   Draai los: node --test test/negenplus.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');
const { MERK: IJKMERK } = require('../scripts/lib/schonebron');

/* De app-gids hoort bij een ingelogd scherm (eigenaarsbesluit 19 oktober 2026):
   de gidsvragen reizen met een gratis account (`lid`, zie test.before). */
let lid = null;
function api(base, pad, body) {
  const kop = pad === '/api/gids/app' && lid ? { Authorization: 'Bearer ' + lid.token } : {};
  return fetch(base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, kop), body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
}

let srv, base, gezin, kind;
test.before(async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-negenplus-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  lid = await registreerGratis(base);
  gezin = (await api(base, '/api/foundation/gezin/maak', { gezinsnaam: 'Testgezin', naam: 'Ouder', pin: '1234' })).body;
  const kp = (await api(base, '/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam: 'Kim', rol: 'kind', groep: 'kind' })).body;
  kind = (await api(base, '/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: kp.profiel.id })).body;
  assert.ok(kind.token, 'het kind-profiel heeft een token');
});
test.after(() => stop(srv && srv.child));

test('1. de app-gids dekt ELKE app-pagina met een eigen uitleg (wat, doe, tip)', async () => {
  const wortel = path.join(__dirname, '..', 'public', 'apps');
  const paginas = [];
  (function loop(dir, pre) {
    for (const f of fs.readdirSync(dir)) {
      const vol = path.join(dir, f);
      if (f.includes(IJKMERK)) continue;              // een ijkrestant is geen scherm; zie scripts/lib/schonebron.js
      if (fs.statSync(vol).isDirectory()) loop(vol, pre + f + '/');
      else if (f.endsWith('.html')) paginas.push(pre + f);
    }
  })(wortel, '/apps/');
  assert.ok(paginas.length >= 115, 'alle app-pagina\'s gevonden (' + paginas.length + ')');
  for (const p of paginas) {
    const r = await api(base, '/api/gids/app', { pad: p });
    assert.equal(r.status, 200, p);
    const g = r.body.gids;
    assert.ok(g && g.wat && g.wat.length > 20, p + ': echte wat-uitleg');
    assert.ok(Array.isArray(g.doe) && g.doe.length >= 2, p + ': doe-stappen');
    assert.ok(g.tip && g.tip.length > 15, p + ': een leerzame tip');
    assert.ok(!g.algemeen, p + ': eigen uitleg, niet de terugval');
  }
});

test('2. de gids kent de werelden: RTF kindvriendelijk, en buiten /apps/ geen gids', async () => {
  const zonder = await fetch(base + '/api/gids/app', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pad: '/apps/mall.html' }) });
  assert.equal(zonder.status, 401, 'zonder sessie geen gids');
  const rtf = (await api(base, '/api/gids/app', { pad: '/apps/foundation/bieb.html' })).body.gids;
  assert.equal(rtf.wereld, 'rtf');
  assert.match(rtf.wat + rtf.tip, /gratis/i, 'de RTF-uitleg benadrukt dat alles gratis is');
  const onbekend = (await api(base, '/api/gids/app', { pad: '/apps/bestaat-niet.html' })).body.gids;
  assert.ok(onbekend.algemeen, 'een onbekende app-pagina krijgt nette terugval-hulp');
  assert.equal((await api(base, '/api/gids/app', { pad: '/site/index.html' })).status, 404);
  assert.equal((await api(base, '/api/gids/app', { pad: '../../etc/passwd' })).status, 404);
});

test('3. Rahul voor het gezin: no-model wordt een eerlijke handmatige route, ook bij zware onderwerpen', async () => {
  const r = await api(base, '/api/rtf/rahul', { code: gezin.code, token: kind.token, q: 'Hoe kan ik beter woordjes leren?' });
  assert.equal(r.status, 200);
  assert.equal(r.body.ai, false);
  assert.equal(r.body.handmatig, true);
  assert.equal(r.body.persoonlijkAntwoord, false);
  assert.equal(r.body.demo, undefined);
  assert.equal(r.body.werkkaart.uitvoering, 'handmatig');
  assert.match(r.body.antwoord, /Leren|School/i, 'de kaart wijst naar een bestaande leerroute');
  const zwaar = await api(base, '/api/rtf/rahul', { code: gezin.code, token: kind.token, q: 'Ik word gepest en ben bang' });
  assert.equal(zwaar.body.handmatig, true);
  assert.match(zwaar.body.antwoord, /grote|112/i, 'een zware vraag wijst naar een vertrouwde grote of noodhulp');
  assert.equal((await api(base, '/api/rtf/rahul', { code: gezin.code, token: kind.token, q: '' })).status, 400);
  assert.equal((await api(base, '/api/rtf/rahul', { code: gezin.code, token: 'fout', q: 'hoi' })).status, 403, 'zonder geldig profiel geen Rahul');
});

test('4. de uurgrens: na dertig vragen krijgt het kind vriendelijk pauze', async () => {
  let laatste = null;
  for (let i = 0; i < 31; i++) laatste = await api(base, '/api/rtf/rahul', { code: gezin.code, token: kind.token, q: 'vraag ' + i });
  assert.equal(laatste.status, 429);
  assert.match(laatste.body.error, /pauze/i);
});
