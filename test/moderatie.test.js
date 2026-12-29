/* DE MODERATIEWACHTRIJ (server/kern/moderatie.js): wat leden melden komt bij
   een mens, een verborgen bericht kan terug, en drie accounts kunnen een
   beoordeeld bericht niet opnieuw laten verdwijnen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const maakModeratie = require('../server/kern/moderatie');

function tuig() {
  const db = { data: { posts: [], pulse: { posts: [] }, reports: [] } };
  const seintjes = [];
  const mod = maakModeratie({ db, salonPosts: () => db.data.posts, save() {}, notify: (k, m) => seintjes.push([k, m.title]) });
  const salonMeld = require('../server/kern/salon/reacties')({ db, save() {}, notify: (k, m) => seintjes.push([k, m.title]),
    salon: { S: () => ({ verborgen: {} }), postMet: id => db.data.posts.find(p => String(p.id) === String(id)) || null } }).meld;
  return { db, mod, seintjes, salonMeld };
}

test('drie meldingen verbergen een Salon-post, het kantoor zet hem terug, en daarna verdwijnt hij niet nog eens vanzelf', () => {
  const t = tuig();
  t.db.data.posts.push({ id: 7, author: 'Stille Reiger', authorKey: 'k-reiger', text: 'Zonsopgang boven het meer.' });
  for (const k of ['a', 'b', 'c']) t.salonMeld({ key: k }, 7, 'spam');
  assert.equal(t.db.data.posts[0].weg, true, 'drie melders verbergen de post');
  assert.ok(t.seintjes.some(s => s[0] === 'k-reiger' && /verborgen/.test(s[1])), 'en de schrijver hoort het');

  const rij = t.mod.wachtrij();
  // ZAKT OP: zonder kern/moderatie.js las niemand deze melding en bleef de post voor altijd weg
  assert.equal(rij.open, 1);
  assert.deepEqual([rij.wachtrij[0].soort, rij.wachtrij[0].melders, rij.wachtrij[0].verborgen], ['salon', 3, true]);
  assert.ok(!JSON.stringify(rij).includes('"key"'), 'wie meldde, staat er niet in');

  assert.equal(t.mod.beslis({ soort: 'salon', id: '7', besluit: 'terugzetten', reden: 'Gewone foto, niets mis mee.' }).status, 403, 'niet zonder naam');
  assert.equal(t.mod.beslis({ soort: 'salon', id: '7', besluit: 'terugzetten', reden: 'kort', door: 'k-mw' }).status, 400, 'niet zonder reden');
  const r = t.mod.beslis({ soort: 'salon', id: '7', besluit: 'terugzetten', reden: 'Gewone foto, niets mis mee.', door: 'k-mw' });
  assert.equal(r.ok, true);
  assert.equal(t.db.data.posts[0].weg, false, 'de post staat er weer');
  assert.ok(t.seintjes.some(s => s[0] === 'k-reiger' && /staat er weer/.test(s[1])));
  assert.equal(t.mod.wachtrij().open, 0);
  assert.equal(t.mod.beslis({ soort: 'salon', id: '7', besluit: 'weghalen', reden: 'Toch nog eens proberen.', door: 'k-mw' }).status, 409, 'zonder nieuwe melding valt er niets te beslissen');

  // drie NIEUWE accounts proberen het opnieuw
  for (const k of ['d', 'e', 'f']) t.salonMeld({ key: k }, 7, 'weg ermee');
  // ZAKT OP: zonder beoordeeldGoed() in salon/reacties.js verdwijnt de post hier opnieuw
  assert.equal(t.db.data.posts[0].weg, false, 'een beoordeelde post verdwijnt niet nog eens vanzelf');
  const opnieuw = t.mod.wachtrij();
  assert.equal(opnieuw.open, 1, 'maar de nieuwe meldingen komen wel bij een mens');
  assert.equal(opnieuw.wachtrij[0].melders, 3);
  assert.equal(opnieuw.wachtrij[0].eerderBesluit, 'terugzetten');
  assert.equal(t.mod.beslis({ soort: 'salon', id: '7', besluit: 'weghalen', reden: 'Bij nader inzien reclame voor een derde.', door: 'k-mw' }).ok, true);
  assert.equal(t.db.data.posts[0].weg, true, 'een mens kan hem alsnog weghalen');
});

test('een gemelde persoon en een gemeld Pulse-bericht staan in dezelfde wachtrij', () => {
  const t = tuig();
  t.db.data.reports.push({ door: 'h-a', doel: 'h-b', codenaamDoel: 'Wilde Gans', reden: 'Stuurt dreigende berichten', at: '2026-12-01T10:00:00.000Z' });
  t.db.data.pulse.posts.push({ id: 'p1', key: 'k-x', codenaam: 'Rode Vos', tekst: 'hoi', verborgen: true,
    melders: { a: { reden: 'pesten', at: '2026-12-02T10:00:00.000Z' }, b: { reden: '', at: '2026-12-02T10:01:00.000Z' }, c: { reden: '', at: '2026-12-02T10:02:00.000Z' } } });
  t.db.data.pulse.posts.push({ id: 'p2', key: 'k-y', codenaam: 'Zelf Weg', tekst: 'x', weg: true, melders: { a: { reden: '', at: '2026-12-02T10:00:00.000Z' } } });
  const voor = JSON.stringify(t.db.data);
  const rij = t.mod.wachtrij();
  // ZAKT OP: een id wegschrijven bij het lezen
  assert.equal(JSON.stringify(t.db.data), voor, 'de wachtrij bekijken verandert niets');
  assert.deepEqual(t.mod.wachtrij(), rij, 'twee keer kijken geeft hetzelfde');
  assert.deepEqual(rij.wachtrij.map(x => x.soort), ['persoon', 'pulse'], 'oudste eerst; wat de schrijver zelf weghaalde telt niet');
  assert.equal(rij.wachtrij[0].codenaam, 'Wilde Gans');
  assert.ok(!JSON.stringify(rij).includes('h-a'), 'de melder blijft buiten beeld');
  assert.equal(t.mod.beslis({ soort: 'persoon', id: rij.wachtrij[0].id, besluit: 'afgehandeld', reden: 'Lid gesproken en gewaarschuwd.', door: 'k-mw' }).ok, true);
  assert.equal(t.mod.beslis({ soort: 'persoon', id: rij.wachtrij[0].id, besluit: 'afgehandeld', reden: 'Lid gesproken en gewaarschuwd.', door: 'k-mw' }).status, 404, 'een tweede tik beslist niet nog eens');
  assert.equal(t.mod.beslis({ soort: 'pulse', id: 'p1', besluit: 'terugzetten', reden: 'Onschuldig bericht, geen pesten.', door: 'k-mw' }).ok, true);
  assert.equal(t.db.data.pulse.posts[0].verborgen, false);
  assert.equal(t.mod.wachtrij().open, 0);
});

test('de wachtrij hangt aan een route en aan een scherm', () => {
  const lees = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  assert.match(lees('server/routes/kantoren/moderatie.js'), /'\/api\/office\/moderatie\/beslis', kern\.naamAuth/, 'beslissen is op naam');
  assert.match(lees('server/routes/kantoren/index.js'), /require\('\.\/moderatie'\)\(ctx, \{ salonPosts \}\)/);
  assert.match(lees('public/apps/kantoren.html'), /RTGModeratie\(\{ api, meld, esc \}\)\.laad/);
  assert.match(lees('server/kern/pulse/index.js'), /beoordeeldGoed\(post\)/);
});

test('de routes: alleen het kantoor leest de wachtrij, en alleen een mens op naam beslist', async () => {
  const { startServer, stop, kantoorAlsPersoon } = require('./helper');
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-mod-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-MOD-1' } });
  const post = (pad, body, token) => fetch(base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  try {
    const lid = (await post('/api/auth/register', { name: 'Gewoon Lid', email: 'mod@x.nl', phone: '0612345611',
      password: 'geheim123', geboortedatum: '1990-01-01', pasApp: 'rtg' })).body.token;
    for (const token of ['', lid]) {
      assert.ok([401, 403].includes((await post('/api/office/moderatie', {}, token)).status), 'een lid leest de wachtrij niet');
      assert.ok([401, 403].includes((await post('/api/office/moderatie/beslis', { soort: 'pulse', id: 'x', besluit: 'weghalen', reden: 'zomaar een reden' }, token)).status), 'en beslist niet');
    }
    const gedeeld = (await post('/api/office/login', { code: 'KANTOOR-MOD-1' })).body.token;
    if (gedeeld) assert.ok([401, 403].includes((await post('/api/office/moderatie/beslis',
      { soort: 'pulse', id: 'x', besluit: 'weghalen', reden: 'zomaar een reden' }, gedeeld)).status), 'de gedeelde code is geen naam');
    const mens = await kantoorAlsPersoon(base);
    const rij = await post('/api/office/moderatie', {}, mens);
    assert.equal(rij.status, 200, JSON.stringify(rij.body));
    assert.ok(Array.isArray(rij.body.wachtrij));
    assert.equal((await post('/api/office/moderatie/beslis',
      { soort: 'pulse', id: 'bestaat-niet', besluit: 'weghalen', reden: 'Deze bestaat niet.' }, mens)).status, 404);
  } finally {
    stop(child);
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* opruimen mag falen */ }
  }
});
