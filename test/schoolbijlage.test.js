/* RTG School: foto's en pdf's bij een inleveropdracht.

   Wat hier hard wordt gemaakt:
   - de leraar zet het aan, en alleen echte foto's en eenvoudige pdf's komen erin;
   - de opgeslagen foto draagt geen locatie, en op de schijf staat hij versleuteld;
   - alleen de leerling, zijn ouder, zijn groep en zijn leraar kunnen hem openen;
   - klasgenoten die feedback geven, zien nooit een bijlage;
   - weg is weg: door de leerling, door de leraar, na de termijn en met het gezin;
     en lukt het wissen niet, dan wordt het opnieuw geprobeerd.
   Draai los: node --test test/schoolbijlage.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const R = require('../server/school/bijlage-regels');
const { verdeel } = require('../server/kern/opdracht');

const zlib = require('zlib');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const crcTabel = Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcTabel[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const stuk = (soort, data) => {
  const kop = Buffer.alloc(4), staart = Buffer.alloc(4), lijf = Buffer.concat([Buffer.from(soort), data]);
  kop.writeUInt32BE(data.length); staart.writeUInt32BE(crc(lijf));
  return Buffer.concat([kop, lijf, staart]);
};
/* Een geldige PNG van een punt: elke foto een eigen kleur, met een tekstblok
   eraan om te zien of wat eraan hangt eruit gaat. */
let kleur = 0;
function foto(tekst) {
  kleur++;
  return Buffer.concat([PNG.subarray(0, 33), stuk('tEXt', Buffer.from('Comment\0' + tekst)),
    stuk('IDAT', zlib.deflateSync(Buffer.from([0, kleur, 0, 0, 255]))), stuk('IEND', Buffer.alloc(0))]);
}
const url = (buf, mime) => 'data:' + mime + ';base64,' + buf.toString('base64');
const pdf = (extra) => Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog ' + (extra || '') + ' >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');

let srv, base, sch, juf, klas, klas2; const K = [];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bijlage-'));
const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const kl = (pad, body) => post(pad, Object.assign({ klasCode: klas.code, personeelToken: juf.personeelToken }, body));
const kind = (i, pad, body) => post(pad, Object.assign({ code: K[i].code, token: K[i].token, klasCode: klas.code }, body));
const ouder = (i, pad, body) => post(pad, Object.assign({ code: K[i].code, token: K[i].ouder, klasCode: klas.code, profielId: K[i].id }, body));
const bestanden = () => fs.readdirSync(TMP, { recursive: true }).map(String).filter(n => /prive-[a-f0-9]{32}/.test(n));

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_ENC_KEY: 'ab'.repeat(32) } }); base = srv.base;
  sch = (await post('/api/foundation/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  juf = (await post('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await post('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  const maak = (naam) => post('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam, trap: 'po', fase: 'po-g3' }).then(r => r.body);
  klas = await maak('3A'); klas2 = await maak('3B');
  for (const naam of ['Aya', 'Bram', 'Cem', 'Dina']) {
    const g = (await post('/api/foundation/gezin/maak', { gezinsnaam: 'Fam ' + naam, naam: 'Ouder ' + naam, pin: '1234' })).body;
    const p = (await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'kind', groep: 'kind' })).body.profiel;
    const token = (await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).body.token;
    assert.equal((await post('/api/foundation/school/koppel', { code: g.code, token, klasCode: klas.code })).status, 200);
    K.push({ code: g.code, token, ouder: g.token, id: p.id, sleutel: g.code + ':' + p.id });
  }
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

let nr = 0;
const opdracht = async (extra) => (await kl('/api/foundation/school/opdracht/maak', Object.assign({ titel: 'Werkstuk ' + (++nr), uitleg: 'Maak iets.', magBijlagen: true }, extra))).body.opdracht.id;
const kies = (i, opdrachtId, buf, mime) => kind(i, '/api/foundation/school/opdracht/bijlage/kies', { opdrachtId, dataUrl: url(buf, mime || 'image/png') });
const inleveren = (i, opdrachtId, tekst, bijlagen) => kind(i, '/api/foundation/school/opdracht/inleveren', { opdrachtId, tekst, bijlagen });
const mijn = async (i, id) => (await kind(i, '/api/foundation/school/opdracht/mijn')).body.opdrachten.find(o => o.id === id);
const toon = (i, opdrachtId, bijlageId) => kind(i, '/api/foundation/school/opdracht/bijlage/toon', { opdrachtId, bijlageId });
const lees = (opdrachtId, bijlageId, extra) => kl('/api/foundation/school/opdracht/bijlage/lees', Object.assign({ opdrachtId, bijlageId }, extra));

/* ---------- de regels, los ---------- */
test('alleen wat het werkelijk is, en geen pdf die meer doet dan tonen', () => {
  assert.equal(R.keurBytes(pdf(), 'application/pdf', false).soort, 'pdf');
  assert.match(R.keurBytes(pdf(), 'application/pdf', true).error, /anoniem/);
  assert.match(R.keurBytes(pdf(), 'image/png', false).error, /iets anders/);
  assert.match(R.keurBytes(pdf('/JavaScript 2 0 R'), 'application/pdf', false).error, /meer dan tekst/);
  assert.match(R.keurBytes(pdf('/Encrypt 2 0 R'), 'application/pdf', false).error, /wachtwoord/);
  assert.ok(R.keurBytes(Buffer.from('<svg/>'), 'image/png', false).error);
  assert.match(R.keurBytes(Buffer.alloc(R.MAX_BYTES + 1), 'image/png', false).error, /te groot/);
});

test('de termijn loopt vanaf het oordeel, en zonder oordeel vanaf het toevoegen', () => {
  const dag = 86400000, t = Date.parse('2026-06-01T00:00:00Z'), voor = (d) => new Date(t - d * dag).toISOString();
  const o = (at, beoordeling) => ({ werk: { w: { id: 'w', leden: ['k'], beoordeling, versies: [{ tekst: '', bijlagen: ['b'] }] } }, bijlagen: { b: { id: 'b', at } } });
  const op = (x) => R.verlopen(x, x.bijlagen.b, t);
  assert.equal(op(o(voor(364), null)), false); assert.equal(op(o(voor(366), null)), true);
  assert.equal(op(o(voor(500), { at: voor(179) })), false); assert.equal(op(o(voor(500), { at: voor(181) })), true);
  const los = (d) => ({ werk: {}, bijlagen: { b: { id: 'b', at: voor(d) } } });
  assert.equal(op(los(6)), false); assert.equal(op(los(8)), true, 'nooit ingeleverd verdwijnt na een week');
});

test('werk zonder tekst gaat niet langs klasgenoten', () => {
  const w = (id, tekst) => ({ id, leden: ['kind-' + id], stand: 'ingeleverd', versies: [{ tekst, bijlagen: ['x'] }] });
  assert.equal(verdeel({ werk: { a: w('a', 't'), b: w('b', 't'), c: w('c', '') } }, 1, r => r), null);
  const paren = verdeel({ werk: { a: w('a', 't'), b: w('b', 't'), c: w('c', 't'), d: w('d', '') } }, 1, r => r);
  assert.ok(paren.every(p => p.voor !== 'd'));
});

test('de school kiest uit een vaste rij, en iets anders telt als de standaard', () => {
  assert.equal(R.termijnVan(null), 180); assert.equal(R.termijnVan({ bijlageDagen: 9999 }), 180); assert.equal(R.termijnVan({ bijlageDagen: 30 }), 30);
  assert.ok(R.KEUZES.every(d => R.inWoorden(d)), 'elke keuze heeft woorden voor de leerling');
  const t = Date.parse('2026-06-01T00:00:00Z'), at = new Date(t - 40 * 86400000).toISOString();
  const o = { werk: { w: { id: 'w', leden: ['k'], beoordeling: { at }, versies: [{ tekst: '', bijlagen: ['b'] }] } }, bijlagen: { b: { id: 'b', at } } };
  assert.equal(R.verlopen(o, o.bijlagen.b, t, 30), true); assert.equal(R.verlopen(o, o.bijlagen.b, t, 90), false);
});

/* ---------- de keten ---------- */
test('alleen de directie zet de termijn, en de leerling leest hem terug', async () => {
  const zet = (extra) => post('/api/foundation/school/directie/bijlagetermijn', Object.assign({ schoolCode: sch.schoolCode, beheerToken: sch.beheerToken }, extra));
  assert.equal((await zet({ dagen: 30, beheerToken: juf.personeelToken })).status, 403, 'een leraar niet');
  for (const dagen of [31, '30', 0, null]) assert.equal((await zet({ dagen })).status, 400, String(dagen));
  const id = await opdracht();
  assert.equal((await mijn(0, id)).bijlagenBlijven, 'een half jaar');
  assert.equal((await zet({ dagen: 90 })).body.dagen, 90);
  assert.equal((await zet({ dagen: 90 })).body.ongewijzigd, true);
  assert.equal((await mijn(0, id)).bijlagenBlijven, '3 maanden');
  const cockpit = (await post('/api/foundation/school/directie/cockpit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken })).body;
  assert.equal(cockpit.bijlagen.dagen, 90);
  const boek = (await post('/api/foundation/school/journaal', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, wat: 'bijlagetermijn' })).body.rijen;
  assert.deepEqual(boek.map(r => r.over), ['180 naar 90 dagen'], 'een keer, en de herhaling niet');
  assert.equal((await zet({ dagen: 180 })).status, 200);
});


test('standaard staat het uit, en een ouder voegt niets toe', async () => {
  const uit = await opdracht({ magBijlagen: undefined });
  assert.equal((await kies(0, uit, foto('uit'))).status, 409);
  const id = await opdracht();
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/bijlage/kies', { opdrachtId: id, dataUrl: url(PNG, 'image/png') })).status, 403);
  assert.equal((await kies(0, id, Buffer.from('geen foto'))).status, 400);
  assert.equal((await kies(0, id, Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'))).status, 422, 'de virusscanner staat ervoor');
  assert.equal(bestanden().length, 0);
});

test('een foto inleveren zonder tekst: schoon, versleuteld en alleen voor wie erbij hoort', async () => {
  const id = await opdracht();
  const beeld = foto('GPS 52.51 6.09'), eerste = await kies(0, id, beeld);
  assert.equal(eerste.status, 200, JSON.stringify(eerste.body));
  const b = eerste.body.bijlage.id;
  assert.deepEqual(Object.keys(eerste.body.bijlage), ['id', 'soort'], 'de opslagverwijzing gaat niet naar buiten');
  assert.equal((await kies(0, id, beeld)).body.bijlage.id, b, 'dezelfde foto is dezelfde bijlage');
  assert.equal(bestanden().length, 1);
  const schijf = fs.readFileSync(path.join(TMP, bestanden()[0]));
  assert.equal(schijf.includes(Buffer.from('IHDR')), false, 'op de schijf staat geen leesbare foto');

  assert.equal((await lees(id, b)).status, 404, 'wat klaarstaat is nog niet van de leraar');
  assert.equal((await inleveren(1, id, 'van mij', [b])).status, 400, 'andermans foto meesturen kan niet');
  assert.equal((await inleveren(0, id, '', [])).status, 400);
  assert.equal((await inleveren(0, id, '', [b])).status, 200);
  assert.equal((await inleveren(0, id, '', [b])).body.ongewijzigd, true);
  assert.deepEqual((await mijn(0, id)).bijlagen, [{ id: b, soort: 'foto', weg: null }]);

  const r = await toon(0, id, b);
  assert.equal(r.status, 200);
  assert.equal(Buffer.from(r.body.dataUrl.split(',')[1], 'base64').includes(Buffer.from('GPS')), false, 'wat eraan hing is eruit');
  assert.equal((await lees(id, b)).body.soort, 'foto');
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/bijlage/toon', { opdrachtId: id, bijlageId: b })).status, 200);
  assert.equal((await toon(1, id, b)).status, 404, 'een klasgenoot niet');
  assert.equal((await lees(id, b, { klasCode: klas2.code })).status, 404, 'een andere klas niet');
  assert.equal((await lees(id, b, { personeelToken: 'fout' })).status, 403);
});

test('de groep kijkt mee, en bij feedback van klasgenoten is er geen foto', async () => {
  const groep = await opdracht({ groepen: [[K[0].sleutel, K[1].sleutel]] });
  const g = (await kies(0, groep, foto('groep'))).body.bijlage.id;
  assert.equal((await toon(1, groep, g)).status, 404, 'nog niet ingeleverd');
  await inleveren(0, groep, 'samen', [g]);
  assert.equal((await toon(1, groep, g)).status, 200);

  const id = await opdracht();
  for (const i of [0, 1, 2]) await inleveren(i, id, 'Tekst ' + i, [(await kies(i, id, foto('peer ' + i))).body.bijlage.id]);
  assert.equal((await kl('/api/foundation/school/opdracht/peer-verdeel', { opdrachtId: id, aantal: 1 })).status, 200);
  assert.deepEqual(Object.keys((await mijn(0, id)).teLezen[0]).sort(), ['id', 'tekst']);
});

test('anoniem: wel een foto, geen pdf; en een pdf die wel mag', async () => {
  const anoniem = await opdracht({ anoniem: true });
  assert.equal((await kies(0, anoniem, pdf(), 'application/pdf')).status, 400);
  assert.equal((await kies(0, anoniem, foto('a'))).status, 200);
  const id = await opdracht();
  const b = (await kies(0, id, pdf(), 'application/pdf')).body.bijlage;
  assert.equal(b.soort, 'pdf');
  assert.match((await toon(0, id, b.id)).body.dataUrl, /^data:application\/pdf;base64,/);
});

test('er is een rem: vijf tegelijk, en een andere klas krijgt geen kopie', async () => {
  const id = await opdracht();
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push((await kies(0, id, foto('rem ' + i))).body.bijlage.id);
  assert.equal((await kies(0, id, foto('rem 6'))).status, 409);
  await inleveren(0, id, 'alles', ids);
  assert.equal((await inleveren(0, id, 'alles', ids.concat('zes'))).status, 400);

  const m = (await kl('/api/foundation/school/module/maak', { titel: 'Les', zichtbaar: true, stukken: [{ soort: 'opdracht', titel: 'Doe', ref: id }] })).body;
  assert.ok(m.module, JSON.stringify(m));
  const kopie = await kl('/api/foundation/school/module/kopieer', { klasCode: klas2.code, vanKlas: klas.code, moduleId: m.module.id });
  assert.equal(kopie.status, 200, JSON.stringify(kopie.body));
  const daar = (await kl('/api/foundation/school/opdracht/lijst', { klasCode: klas2.code })).body.opdrachten[0];
  assert.equal((await lees(daar.id, ids[0], { klasCode: klas2.code })).status, 404);
});

test('weghalen: door de leerling tot het oordeel, daarna door de leraar', async () => {
  const id = await opdracht(), voor = bestanden().length;
  const [a, b] = [(await kies(0, id, foto('w1'))).body.bijlage.id, (await kies(0, id, foto('w2'))).body.bijlage.id];
  await inleveren(0, id, 'met twee', [a, b]);
  assert.equal(bestanden().length, voor + 2);
  const weg = (i, bijlageId) => kind(i, '/api/foundation/school/opdracht/bijlage/weg', { opdrachtId: id, bijlageId });
  assert.equal((await weg(1, a)).status, 404, 'niet andermans');
  assert.equal((await weg(0, a)).status, 200); assert.equal((await weg(0, a)).status, 200);
  assert.equal(bestanden().length, voor + 1);
  assert.equal((await toon(0, id, a)).status, 404);
  const w = (await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.find(o => o.id === id).inzendingen[0];
  await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, cijfer: 7, feedback: 'Goed.' });
  assert.equal((await weg(0, b)).status, 409);
  const wis = () => kl('/api/foundation/school/opdracht/bijlage/wis', { opdrachtId: id, bijlageId: b });
  assert.equal((await wis()).status, 200); assert.equal((await wis()).status, 200);
  assert.equal(bestanden().length, voor);
  const stand = (await kl('/api/foundation/school/opdracht/inzending', { opdrachtId: id, inzendingId: w.id })).body.inzending;
  assert.deepEqual(stand.werk[0].bijlagen.map(x => x.weg), ['weggehaald door de leerling', 'weggehaald door de leraar']);
  assert.equal(stand.werk[0].tekst, 'met twee'); assert.equal(stand.beoordeling.cijfer, 7);
});

test('met het gezin gaan ook de foto\'s', async () => {
  const id = await opdracht(), voor = bestanden().length;
  const b = (await kies(3, id, foto('dina'))).body.bijlage.id;
  await inleveren(3, id, '', [b]);
  assert.equal(bestanden().length, voor + 1);
  const r = await post('/api/foundation/gezin/wissen', { code: K[3].code, token: K[3].ouder, pin: '1234' });
  assert.equal(r.body.verwijderd, true, JSON.stringify(r.body));
  for (let i = 0; i < 40 && bestanden().length > voor; i++) await new Promise(ok => setTimeout(ok, 50));
  assert.equal(bestanden().length, voor);
});

/* ---------- de veeg, met een opslag die niet meewerkt ---------- */
test('mislukt wissen wordt onthouden en later afgemaakt', async () => {
  let stuk = true; const gewist = [];
  const brug = { veeg: null, opslag: { media: { wisPrive: async (ref) => { if (stuk) throw new Error('schijf weg'); gewist.push(ref); } } } };
  const b = (id, at, door) => ({ id, at, door, soort: 'foto', klaar: true, ref: 'ref-' + id });
  const oud = '2020-01-01T00:00:00.000Z', nieuw = new Date().toISOString();
  const o = { id: 'o', werk: {}, bijlagen: { oud: b('oud', oud, 'g:p'), wees: b('wees', nieuw, 'g:weg'), blijft: b('blijft', nieuw, 'g:p') } };
  require('../server/school/opdracht-bijlage')({ router: { post() {} }, save() {}, nu: () => nieuw, rid: () => 'x', bijlageBrug: brug,
    eigenVeld: (x, k) => (Object.hasOwn(x, k) ? x[k] : null), K: () => ({ k: { opdrachten: [o] } }), G: () => ({ g: { profielen: { p: {} } } }) }, {});
  assert.equal(await brug.veeg(), 0);
  assert.equal(o.bijlagen.oud.ref, 'ref-oud', 'de verwijzing blijft, anders vindt niemand het bestand terug');
  assert.equal(R.leeft(o.bijlagen.oud), false, 'maar tonen doen we hem niet meer');
  stuk = false;
  assert.equal(await brug.veeg(), 2);
  assert.deepEqual(gewist.sort(), ['ref-oud', 'ref-wees']);
  assert.deepEqual([o.bijlagen.oud.wissen, o.bijlagen.wees.wissen], ['termijn', 'gezin']);
  assert.equal(o.bijlagen.blijft.ref, 'ref-blijft');
  assert.equal(await brug.veeg(), 0);
});

test('korter zetten zegt eerst hoeveel er verdwijnt, en alleen van de eigen school', async () => {
  const at = (d) => new Date(Date.now() - d * 86400000).toISOString();
  const klasMet = (schoolCode, id) => ({ schoolCode, opdrachten: [{ id, werk: { w: { id: 'w', leden: ['g:p'], beoordeling: { at: at(60) }, versies: [{ tekst: '', bijlagen: ['b'] }] } },
    bijlagen: { b: { id: 'b', at: at(61), door: 'g:p', soort: 'foto', klaar: true, ref: 'ref-' + id } } }] });
  const S = { A: { code: 'A' }, B: { code: 'B' } }, KL = { a: klasMet('A', 'a'), b: klasMet('B', 'b') };
  const gewist = [], routes = {}, brug = { opslag: { media: { wisPrive: async (r) => { gewist.push(r); } } } };
  require('../server/school/opdracht-bijlage')({ router: { post: (p, f) => { routes[p] = f; } }, save() {}, log() {}, nu: () => at(0), rid: () => 'x', bijlageBrug: brug,
    eigenVeld: (x, k) => (Object.hasOwn(x, k) ? x[k] : null), K: () => KL, S: () => S, G: () => ({ g: { profielen: { p: {} } } }), schoolVan: () => S.A }, {});
  const zet = (body) => { const uit = { status: 200 }; const res = { status(s) { uit.status = s; return res; }, json(b) { uit.body = b; } }; routes['/school/directie/bijlagetermijn']({ body }, res); return uit; };
  const eerst = zet({ dagen: 30 });
  assert.equal(eerst.status, 409); assert.equal(eerst.body.wist, 1, 'alleen de eigen school telt');
  assert.equal(zet({ dagen: 30, akkoord: true }).status, 409, 'akkoord op het aantal, niet op een knop');
  assert.equal(S.A.bijlageDagen, undefined); assert.equal(await brug.veeg(), 0);
  assert.equal(zet({ dagen: 30, akkoord: 1 }).status, 200);
  assert.equal(await brug.veeg(), 1);
  assert.deepEqual(gewist, ['ref-a'], 'de andere school houdt zijn eigen termijn');
});

test('de bewaarveger roept de veeg van school aan', async () => {
  let keer = 0;
  const { maakBewaarveger } = require('../server/bewaarveger');
  const veger = maakBewaarveger({ db: { data: {} }, save() {}, accounts: { allUsers: () => [], listUsers: () => [] }, log: () => {}, bijlageVeeg: async () => { keer++; } });
  try { await (veger.veeg || veger.ronde || veger.draai || veger)(); } catch (e) { /* de rest van de ronde heeft hier geen wereld */ }
  assert.equal(keer, 1);
});
