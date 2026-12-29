/* DE TWEEDE KANS (server/db/herkans.js). Twee verzoeken op hetzelfde moment: het ene staat vast, het andere botst. Dat
   andere loopt dan vanzelf nog een keer, van voren af aan en op de verse stand, alsof het een tel later was gekomen.

   Twee dingen moeten kloppen. De tweede ronde ziet niets meer van de eerste, en alles wordt opnieuw gekeurd: is de laatste
   plek net weg, dan zegt zij dat. En er komt geen tweede ronde als de eerste iets achterliet dat niet mee terugrolt.
   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js).
   Tegen een echte PostgreSQL, met echte servers en leden: ./tweede-kans.pg.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const { werkStaat } = require('../server/db/blijvend');
const { naAntwoord } = require('../server/lib/antwoord-einde');
const maakIdemPoort = require('../server/lib/idem-poort');
const { maakDubbeltik } = require('../server/lib/dubbeltik');
const { wachtOpWaarde } = require('./helper');

const even = ms => new Promise(r => setTimeout(r, ms));
const namen = n => Array.from({ length: n }, (_, i) => 'lid ' + (i + 1));
const niet = async (reden, doe) => { const voor = herkans.stand().niet[reden] || 0; const uit = await doe(); return [uit, (herkans.stand().niet[reden] || 0) - voor]; };
/* De database wijst de eerste `keer` vastleggingen af zoals zij een botsing afwijst. */
const botst = (motor, keer) => { motor.code = 'PG_REQUEST_CONFLICT'; motor.faal = () => keer-- > 0; };

/* Drie plekken. Rijen zonder eigen id: twee verzoeken die er een bij zetten, botsen altijd. */
const plekken = (app, { kans = true } = {}) => {
  if (kans) app.use(herkans.terugpunt);
  app.post('/api/plek', async (req, res) => {
    const lijst = state.db.data.plekken, vrij = 3 - lijst.length;
    await even(5);
    if (vrij < 1) return res.status(409).json({ error: 'Alles is bezet.' });
    lijst.push({ wie: req.body.wie }); save();
    return res.json({ ok: true, nr: lijst.length });
  });
};

test('vijf leden willen tegelijk een van de drie plekken: drie krijgen er een, en twee horen dat alles bezet is', async t => {
  const w = await opzet(t, { plekken: [] }, app => plekken(app)), voor = herkans.stand();
  w.motor.traag = 10;
  const uit = await Promise.all(namen(5).map(wie => w.post('/api/plek', { wie })));
  assert.deepEqual(uit.map(r => r.status).sort(), [200, 200, 200, 409, 409], JSON.stringify(uit));
  assert.deepEqual(uit.filter(r => r.status === 200).map(r => r.body.nr).sort(), [1, 2, 3]);
  assert.deepEqual(uit.filter(r => r.status === 409).map(r => r.body), [{ error: 'Alles is bezet.' }, { error: 'Alles is bezet.' }]);
  const wie = w.bewaard('plekken').map(p => p.wie);
  assert.equal(wie.length, 3); assert.equal(new Set(wie).size, 3, 'drie verschillende leden');
  assert.ok(herkans.stand().gegeven > voor.gegeven, 'er is echt opnieuw geprobeerd');
});

test('zonder terugpunt krijgt wie botst het oude antwoord', async t => {
  const w = await opzet(t, { plekken: [] }, app => plekken(app, { kans: false }));
  w.motor.traag = 10;
  const uit = await Promise.all(namen(2).map(wie => w.post('/api/plek', { wie })));
  assert.deepEqual(uit.map(r => [r.status, r.body.reden]).sort(), [[200, undefined], [409, 'opslag-botsing']]);
});

test('de tweede ronde ziet niets van de eerste: de invoer, de sessie, de status en de koppen zijn weer als bij binnenkomst', async t => {
  const zag = [];
  const w = await opzet(t, { boek: [] }, app => {
    app.use((req, res, next) => { req.vooraf = 'blijft'; res.setHeader('x-vooraf', 'een'); next(); });
    app.use(herkans.terugpunt);
    app.use('/api/map', (req, res, next) => { req.sessie = (req.sessie || 0) + 1; next(); });
    app.post('/api/map/:deel', (req, res) => {
      zag.push({ vooraf: req.vooraf, sessie: req.sessie, deel: req.params.deel, url: req.url, lijf: JSON.parse(JSON.stringify(req.body)),
        status: res.statusCode, koppen: [res.getHeader('x-vooraf'), res.getHeader('x-ronde')] });
      req.body.regels.push('erbij'); req.body.adres.stad = 'elders'; delete req.body.wie; req.vooraf = 'anders'; req.url = '/weg';
      res.setHeader('x-vooraf', 'twee');
      if (zag.length === 1) { res.setHeader('x-ronde', '1'); res.statusCode = 201; }
      state.db.data.boek.push({ zag: zag.length }); save();
      res.json({ ronde: zag.length });
    });
  });
  botst(w.motor, 1);
  const r = await fetch(w.adres + '/api/map/een?x=1', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ wie: 'lid', regels: ['a'], adres: { stad: 'Ibiza' } }) });
  assert.deepEqual([r.status, await r.json(), r.headers.get('x-ronde'), r.headers.get('x-vooraf')], [200, { ronde: 2 }, null, 'twee']);
  const begin = { vooraf: 'blijft', sessie: 1, deel: 'een', url: '/api/map/een?x=1', lijf: { wie: 'lid', regels: ['a'], adres: { stad: 'Ibiza' } }, status: 200, koppen: ['een', undefined] };
  assert.deepEqual(zag, [begin, begin]);
  assert.deepEqual(w.bewaard('boek'), [{ zag: 2 }], 'van de eerste ronde staat er niets');
});

test('wie na het antwoord iets opschrijft, hoort alleen het antwoord dat vertrok; de eerste ronde eindigt voor haar eigen naverwerkers als een botsing', async t => {
  const log = []; let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use((req, res, next) => { naAntwoord(res, () => log.push('spoor ' + res.statusCode)); res.on('close', () => log.push('dicht')); next(); });
    app.use(herkans.terugpunt);
    app.post('/api/iets', (req, res) => {
      const nr = ++ronde;
      naAntwoord(res, () => log.push('route ' + nr + ' ' + res.statusCode));
      res.once('close', () => log.push('plek ' + nr + ' vrij'));
      context.haakVoorCommit(() => { log.push('mee ' + nr); });
      context.haakNaCommit(() => log.push('bericht ' + nr));
      state.db.data.boek.push({ nr }); save(); res.json({ nr });
    });
  });
  botst(w.motor, 1);
  assert.deepEqual((await w.post('/api/iets')).body, { nr: 2 });
  await wachtOpWaarde(() => log.includes('dicht'), { wat: 'de verbinding is dicht' });
  assert.deepEqual(log.filter(x => !/dicht|vrij/.test(x)), ['mee 1', 'route 1 409', 'mee 2', 'bericht 2', 'spoor 200', 'route 2 200']);
  assert.deepEqual(log.filter(x => /dicht|vrij/.test(x)), ['plek 1 vrij', 'dicht', 'plek 2 vrij'], 'wat de eerste ronde bezet hield, komt vrij voor de tweede begint');
});

test('de tweede ronde begint pas als de eerste echt klaar is, en een laat antwoord van de eerste telt niet', async t => {
  const log = []; let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/staart', async (req, res) => {
      const nr = ++ronde; log.push('begin ' + nr);
      if (nr === 1) setTimeout(() => { log.push('laat'); res.status(500).json({ laat: true }); }, 60);
      else await even(120);
      state.db.data.boek.push({ nr }); save(); res.json({ nr });
      await even(20); log.push('eind ' + nr);
    });
  });
  botst(w.motor, 1);
  const r = await w.post('/api/staart');
  await wachtOpWaarde(() => log.includes('eind 2'), { wat: 'de tweede ronde is klaar' });
  assert.deepEqual([r.status, r.body, log], [200, { nr: 2 }, ['begin 1', 'eind 1', 'begin 2', 'laat', 'eind 2']]);
});

test('een herhaling met dezelfde sleutel krijgt het antwoord van de ronde die vaststond', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(maakIdemPoort()); app.use(maakDubbeltik().middleware()); app.use(herkans.terugpunt);   // zoals in de keten: ../server/opzet/poortwachters.js
    app.post('/api/koop', (req, res) => { ronde++; state.db.data.boek.push({ ronde }); save(); res.json({ nr: ronde }); });
  });
  const koop = (kop, idem) => fetch(w.adres + '/api/koop', { method: 'POST', headers: { 'Content-Type': 'application/json', ...kop }, body: JSON.stringify({ idem }) }).then(r => r.json());
  for (const [kop, idem] of [[{ 'Idempotency-Key': 'sleutel-in-de-kop' }], [{}, 'sleutel-in-het-lijf']]) {
    const nr = ronde + 2; botst(w.motor, 1);
    assert.deepEqual(await koop(kop, idem), { nr });
    assert.deepEqual(await koop(kop, idem), { nr, herhaald: true });
  }
  assert.deepEqual(w.bewaard('boek'), [{ ronde: 2 }, { ronde: 4 }]);
});

/* WANNEER ER GEEN TWEEDE RONDE KOMT: de klant krijgt dan het antwoord dat hij altijd al kreeg, en de route liep een keer. */
const eenKeer = (naam, reden, doe, { basis = {}, pad = '/api/achter' } = {}) => test(naam, async t => {
  let ronde = 0, buiten;
  const w = await opzet(t, { boek: [], claims: {}, ...basis }, (app, stap) => {
    app.use(herkans.terugpunt);
    app.post(pad, async (req, res) => { ronde++; await doe({ req, res, stap, buiten: buiten.url }); state.db.data.boek.push({ ronde }); save(); if (!res.finished) res.json({ ronde }); });
  });
  buiten = await new Promise(r => { const s = http.createServer((q, a) => a.end('{}')); s.listen(0, '127.0.0.1', () => r({ s, url: 'http://127.0.0.1:' + s.address().port + '/' })); });
  t.after(() => new Promise(r => { buiten.s.closeAllConnections(); buiten.s.close(r); }));
  botst(w.motor, 1);
  const [r, keer] = await niet(reden, () => w.post(pad, { wie: 'lid' }));
  assert.deepEqual([r.status, r.body.reden, ronde, keer], [409, 'opslag-botsing', 1, 1], JSON.stringify(r.body));
  assert.deepEqual(w.bewaard('boek'), []);
  botst(w.motor, 0);
  assert.equal((await w.post(pad, { wie: 'lid' })).status, 200, 'en daarna gaat alles gewoon door');
});
eenKeer('een stap die meteen vastlag', 'vastgelegd', ({ stap, req }) => stap('claims', c => { c[req.body.wie] = 1; }));
eenKeer('een aanroep naar buiten', 'buiten', ({ buiten }) => fetch(buiten).then(r => r.text()));
eenKeer('een aanroep naar buiten met de oude http-weg', 'buiten', ({ buiten }) => new Promise((ja, nee) => http.get(buiten, r => { r.resume(); r.on('end', ja); }).on('error', nee)));
eenKeer('een ander programma', 'buiten', () => new Promise(r => require('node:child_process').execFile('true', () => r())));
eenKeer('een account dat meteen in de lokale tabel staat', 'account', () => require('../server/accounts/duurzaamheid').eisMutatie('proef'));

test('een antwoord dat in stukken wordt geschreven, wacht ook op de opslag: alleen de stukken van de ronde die vaststaat vertrekken', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/lijst.csv', (req, res) => {
      const nr = ++ronde;
      res.writeHead(200, { 'content-type': 'text/csv', ['x-ronde-' + nr]: 'ja' }); res.write('nr;wie\n'); res.write(nr + ';lid\n');
      state.db.data.boek.push({ nr }); save(); res.end('eind');
    });
  });
  botst(w.motor, 1);
  const r = await fetch(w.adres + '/api/lijst.csv', { method: 'POST' });
  assert.deepEqual([r.status, await r.text(), r.headers.get('content-type'), r.headers.get('x-ronde-1'), r.headers.get('x-ronde-2')],
    [200, 'nr;wie\n2;lid\neind', 'text/csv', null, 'ja']);
});

test('een stap die niets veranderde houdt de tweede ronde niet tegen', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [], claims: { lid: 1 } }, (app, stap) => {
    app.use(herkans.terugpunt);
    app.post('/api/kijk', async (req, res) => { ronde++; await stap('claims', c => c.lid); state.db.data.boek.push({ ronde }); save(); res.json({ ronde }); });
  });
  botst(w.motor, 1);
  assert.deepEqual((await w.post('/api/kijk')).body, { ronde: 2 });
});

test('is iets eenmaligs in de eerste ronde opgebruikt, dan hoort de klant dat het botste en niet dat hij niet mag', async t => {
  const bewijs = new Set(['een-keer']);
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/zwaar', (req, res) => {
      if (!bewijs.delete(req.body.bewijs)) return res.status(401).json({ error: 'Bevestig eerst dat jij het bent.' });
      state.db.data.boek.push({ ja: 1 }); save(); return res.json({ ok: true });
    });
  });
  assert.equal((await w.post('/api/zwaar', { bewijs: 'geen' })).status, 401, 'zonder botsing blijft een 401 een 401');
  botst(w.motor, 1);
  const [r, keer] = await niet('opgebruikt', () => w.post('/api/zwaar', { bewijs: 'een-keer' }));
  assert.deepEqual([r.status, r.body.reden, keer], [409, 'opslag-botsing', 1]);
});

test('zei de eerste ronde zelf ook nee, dan blijft dat het antwoord', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/niet', (req, res) => { ronde++; state.db.data.boek.push({ geweigerd: ronde }); save(); werkStaat(); res.status(403).json({ error: 'Dit mag u niet.' }); });
  });
  botst(w.motor, 1);
  assert.deepEqual(await w.post('/api/niet'), { status: 403, body: { error: 'Dit mag u niet.' } });
  assert.deepEqual([ronde, w.bewaard('boek')], [2, [{ geweigerd: 2 }]], 'en de regel over die weigering staat er');
});

test('blijft het botsen, dan houdt het na vijf nieuwe rondes op, en de volgende kan er weer door', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => { app.use(herkans.terugpunt); app.post('/api/vast', (req, res) => { ronde++; state.db.data.boek.push({ ronde }); save(); res.json({ ok: true }); }); });
  botst(w.motor, Infinity);
  const [r, keer] = await niet('kansen-op', () => w.post('/api/vast'));
  assert.deepEqual([r.status, r.body.reden, ronde, keer], [409, 'opslag-botsing', 6, 1]);
  botst(w.motor, 1);
  assert.equal((await w.post('/api/vast')).status, 200);
  assert.equal(w.bewaard('boek').length, 1);
});

test('een weigering van de route zelf is geen botsing, ook niet als zij die fout leent om alles terug te draaien', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [], claims: {} }, (app, stap) => {
    app.use(herkans.terugpunt);
    app.post('/api/nee', async (req, res) => {
      ronde++;
      const nee = await stap('claims', () => { throw Object.assign(new Error('al bezet'), { code: 'PG_REQUEST_CONFLICT', antwoord: { error: 'al bezet' } }); }).catch(e => e.antwoord);
      return res.status(409).json(nee);
    });
  });
  const [r, keer] = await niet('eigen-nee', () => w.post('/api/nee'));
  assert.deepEqual([r.status, ronde, keer], [409, 1, 1]);
});

test('is de klant weg, dan loopt er niets opnieuw', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => { app.use(herkans.terugpunt); app.post('/api/weg', async (req, res) => { ronde++; await even(60); state.db.data.boek.push({ ronde }); save(); res.json({ ronde }); }); });
  botst(w.motor, 1);
  const stop = new AbortController(), voor = herkans.stand().niet['klant-weg'] || 0;
  const r = fetch(w.adres + '/api/weg', { method: 'POST', signal: stop.signal }).then(() => 'antwoord', () => 'weg');
  await wachtOpWaarde(() => ronde === 1, { wat: 'de route loopt' }); stop.abort();
  assert.equal(await r, 'weg');
  await wachtOpWaarde(() => (herkans.stand().niet['klant-weg'] || 0) === voor + 1, { wat: 'de botsing is afgehandeld' });
  assert.equal(ronde, 1);
});

test('lezen loopt nooit opnieuw, en wat het huis zelf beheert ook niet', async t => {
  let ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use(herkans.terugpunt);
    const doe = (req, res) => { ronde++; state.db.data.boek.push({ ronde }); save(); res.json({ ronde }); };
    app.get('/api/lees', doe); app.post('/api/techniek/iets', doe); app.post('/api/scim/v2/Groups', doe); app.post('/ander', doe);
  });
  for (const [pad, method] of [['/api/lees', 'GET'], ['/api/techniek/iets', 'POST'], ['/api/scim/v2/Groups', 'POST'], ['/ander', 'POST']]) {
    ronde = 0; botst(w.motor, 1);
    const r = await fetch(w.adres + pad, { method });
    assert.deepEqual([pad, r.status, ronde], [pad, 409, 1]);
  }
});

test('zolang er een nieuwe ronde loopt, wacht een ander verzoek even met vastleggen', async t => {
  const log = []; let ronde = 0;
  const w = await opzet(t, { boek: [], stil: { n: 0 } }, app => {
    app.use(herkans.terugpunt);
    app.post('/api/traag', async (req, res) => { const nr = ++ronde; if (nr === 2) await even(80); state.db.data.boek.push({ nr }); save(); res.json({ nr }); });
    app.post('/api/vlug', (req, res) => { state.db.data.stil.n++; save(); res.json({ ok: true }); });
  });
  botst(w.motor, 1);
  const voor = herkans.stand().gewacht, traag = w.post('/api/traag').then(r => { log.push('traag'); return r; });
  await wachtOpWaarde(() => ronde === 2, { wat: 'de nieuwe ronde loopt' });
  const vlug = await w.post('/api/vlug'); log.push('vlug');
  assert.deepEqual([vlug.status, (await traag).body.nr, herkans.stand().gewacht - voor], [200, 2, 1]);
  assert.deepEqual(w.motor.commits, [['boek'], ['stil']], 'eerst de nieuwe ronde, dan de ander');
});
