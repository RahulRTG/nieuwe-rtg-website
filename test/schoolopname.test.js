/* RTG School: geluid en video bij een inleveropdracht.

   De bestanden hieronder zijn kleine echte opnames (een toon, een testbeeld),
   gemaakt met ffmpeg, met een titel, een opmerking en een plaats erin verstopt.
   Draai los: node --test test/schoolopname.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');
const { keurOpname } = require('../server/school/bijlage-opname');
const R = require('../server/school/bijlage-regels');

const B = Object.fromEntries(Object.entries({
  geluidMp4: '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',
  geluidWebm: 'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwEAAAAAAAWbEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHkTbuMU6uEElTDZ1OsggFOTbuMU6uEHFO7a1OsggWF7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmvirXsYMPQkB7qYlHZWhlaW1BeWFNgI1MYXZmNjAuMTYuMTAxV0GNTGF2ZjYwLjE2LjEwMUSJiEBzQAAAAAAAFlSua+WuAQAAAAAAAFzXgQFzxYhPV/WeAB6EOJyBACK1nIN1bmSIgQCGhkFfT1BVU1aqg2MuoFa7hATEtACDgQLhkZ+BAbWIQOdwAAAAAABiZIEQY6KTT3B1c0hlYWQBATgBgLsAAAAAABJUw2dAuXNz3GPAgGfIoEWjiExPQ0FUSU9ORIeSKzUyLjUxNjgrMDA2LjA4MzAvZ8iWRaOHQ09NTUVOVESHiUdlaGVpbUF5YWfImkWjh0VOQ09ERVJEh41MYXZmNjAuMTYuMTAxc3PXY8CLY8WIT1f1ngAehDhnyKJFo4dFTkNPREVSRIeVTGF2YzYwLjMxLjEwMiBsaWJvcHVzZ8ihRaOIRFVSQVRJT05Eh5MwMDowMDowMC4zMDgwMDAwMDAAH0O2dUNy54EAo8mBAACAeIIBt2x+QOYAAAq+mqe+/7aF1wpx4N1roOPGxcMyxmQebmNSOkUMilOPRBiwjGSr7JiWeWxUUzBVToLkFspZSdjHCV1Zo7GBABWAeKM/96yYhQNXT87RdhOWMcBhIADljOWvRwG3yk4vJSlREI+/RaSsh9kQ7WtYo7aBACmAeJujElbOI3Zy7VwMi1FYKOC3Yyms8LQkMLRb6RxW5MPSGPauymCNjqjDwNEAajoH5KKjwIEAPYB4m6MRtBy/qJsXXiNPnr9GzZckLc+Jz2CjeH3WwgHthCJeCsyop2zEabgZ+MjghX8ta64nWNdc7ZoASR+juoEAUYB4m6NfdZz8RdDFUbT6kaMotq0p6sqjHczN8oiYv611hGlsdJ080oVJ/Z0w+TEyKJrzScsWBlqju4EAZYB4m6MXS92wD3/8QjKLKNSBwzuf03iLcm6ii9AubZXFFA5dU1dw1fXGavKO3hpDV/JrMlSPjX/Xo7KBAHmAeJujX3Wc/ElKInG42Ndh7/CPUXDOJsR/fkuRDu4SOE7Z8i+Z4xhvFfBIQjp4VKO5gQCNgHiboxJWziN2e1nAgo0Rb0nhqGenIa9NYjRf6IeXhVuNlcy8aOTuZ5JfhSZ1JfY5RoBKlwDFo7GBAKGAeJujElbOH+oRGfqhW3ZnP1IP6JeWDd3jiYbRmpzxBjRZn/wmm1aJMwfJsKoWo7CBALWASJsrH3Wc/EXQxgIu6a2ysk6R7UubVnps4Cr7zKwHgfX3cIIfDmUVX1yA3ECjtIEAyYBImyrSU6pEuBwNISx9S86IFNDYJrPULMz/z2Sa/GYUQtpP3wtOgRWsqHP0bg8M8oCjsIEA3YBImysfdZz8STK9AXj9Fqtsdb7H93ih5DrW2KWhhgK17ksJUYawUu16RkwcYKOvgQDxgEibKtJTqkhOoOMCOBoZ17rRO0qu63gm4a3L1xNzy8agBw4hBa5QghGw47ijtIEBBYBImyrRtBy/UiiHlAV6srteMUouM4/fxjyf0LCc9SR/B9W+O2ZrTDrL5KHTddhYR6CjsIEBGYBImysfdZz8RdCzkrj29pplk3vujCFELCt7/yS3351GpZuWpybcK+I1ZR8rnqCnoZ6BAS0ASAXRRzou/+CWQLundGEAxQDav4J6bkAFIip1ooQAzf5gHFO7a5G7j7OBALeK94EB8YICDfCBAw==',
  videoWebm: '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'
}).map(([k, v]) => [k, Buffer.from(v, 'base64')]));
const url = (buf, mime) => 'data:' + mime + ';base64,' + buf.toString('base64');

test('de inhoud beslist wat het is, en naam en plaats gaan eruit zonder iets te verschuiven', () => {
  const PLAATS = /52\.5|GeheimAya/;
  for (const [k, soort, mime] of [['geluidMp4', 'geluid', 'audio/mp4'], ['geluidWebm', 'geluid', 'audio/webm'], ['videoWebm', 'video', 'video/webm']]) {
    assert.match(B[k].toString('latin1'), PLAATS, k + ' draagt vooraf een naam');
    const r = keurOpname(B[k], 'video');
    assert.deepEqual([r.soort, r.mime], [soort, mime]);
    assert.doesNotMatch(r.bytes.toString('latin1'), PLAATS, k);
    assert.equal(r.bytes.length, B[k].length);
    assert.ok(keurOpname(r.bytes, 'video').bytes.equals(r.bytes), 'schoon is schoon');
    assert.match(B[k].toString('latin1'), PLAATS, 'het origineel blijft ongemoeid');
  }
  assert.match(keurOpname(B.videoWebm, 'geluid').error, /geen beeld/);
});

test('wat we niet helemaal kunnen lezen, komt er niet in, en niets laat de server vastlopen', () => {
  for (const b of Object.values(B)) {
    assert.ok(keurOpname(b.subarray(0, b.length - 20), 'video').error, 'afgekapt');
    assert.ok(keurOpname(Buffer.concat([b, Buffer.from('extra')]), 'video').error, 'met iets erachter');
    for (let i = 0; i < b.length; i += 7) { // een willekeurige kapotte byte: een oordeel, nooit een fout
      const k = Buffer.from(b); k[i] ^= 0xff;
      const r = keurOpname(k, 'video');
      assert.ok(r.error || r.bytes.length === b.length);
    }
  }
  for (const b of [Buffer.alloc(0), Buffer.alloc(64), Buffer.from('<html><script>alert(1)</script></html>'), Buffer.from('0000001c667479706d703432', 'hex')])
    assert.ok(keurOpname(b, 'video').error);
});

test('per opdracht telt de keuze van de leraar', () => {
  const k = (o, b, mime) => R.keurVoor(o, b, mime);
  assert.match(k({ magBijlagen: true }, B.geluidWebm, 'audio/webm').error, /geen opname/);
  assert.match(k({ magOpname: 'geluid' }, Buffer.from('%PDF-1.4'), 'application/pdf').error, /geen foto of pdf/);
  assert.equal(k({ magOpname: 'geluid' }, B.geluidWebm, 'audio/webm').soort, 'geluid');
  assert.match(k({ magOpname: 'geluid' }, B.videoWebm, 'audio/webm').error, /geen beeld/, 'ook als het zich geluid noemt');
  assert.match(k({ magOpname: 'video', anoniem: true }, B.geluidWebm, 'audio/webm').error, /geen opname/);
  assert.equal(R.magIets({ magOpname: 'video', anoniem: true }), false);
  assert.match(k({ magOpname: 'video' }, Buffer.alloc(R.MAX_BYTES + 1), 'video/webm').error, /te groot/);
});

let srv, base, sch, juf, klas, klas2; const K = [];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-opname-'));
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
  for (const naam of ['Aya', 'Bram']) {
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


test('van opnemen tot nakijken: versleuteld bewaard, alleen voor wie erbij hoort, en weg is weg', async () => {
  const maak = (x) => kl('/api/foundation/school/opdracht/maak', Object.assign({ titel: 'Lees voor', uitleg: 'Lees de bladzijde voor.' }, x));
  assert.equal((await maak({ magOpname: 'film' })).status, 400);
  assert.match((await maak({ magOpname: 'geluid', anoniem: true })).body.error, /Anoniem/);
  const opdrachtId = (await maak({ magOpname: 'video' })).body.opdracht.id;
  const mijn = async () => (await kind(0, '/api/foundation/school/opdracht/mijn')).body.opdrachten.find(o => o.id === opdrachtId);
  assert.deepEqual([(await mijn()).magOpname, (await mijn()).magBijlagen], ['video', false]);

  const kies = (i, buf, mime, over = 'Ik lees bladzijde 3 voor.') => kind(i, '/api/foundation/school/opdracht/bijlage/kies', { opdrachtId, dataUrl: url(buf, mime), over });
  assert.match((await kies(0, B.geluidWebm, 'audio/webm', '')).body.error, /te horen of te zien/, 'zonder woorden is er voor een dove lezer niets');
  const a = await kies(0, B.geluidWebm, 'audio/webm'), v = await kies(0, B.videoWebm, 'video/webm');
  assert.deepEqual([a.body.bijlage.soort, v.body.bijlage.soort], ['geluid', 'video'], JSON.stringify([a.body, v.body]));
  assert.equal((await kies(0, B.geluidWebm, 'audio/webm')).body.bijlage.id, a.body.bijlage.id, 'dezelfde opname is dezelfde bijlage');
  assert.equal((await kies(0, Buffer.from('geen opname, maar tekst'), 'audio/webm')).status, 400);
  assert.equal(bestanden().length, 2);
  for (const b of bestanden()) assert.equal(fs.readFileSync(path.join(TMP, b)).includes(Buffer.from('webm')), false, 'op de schijf onleesbaar');

  const ids = [a.body.bijlage.id, v.body.bijlage.id];
  assert.equal((await kind(0, '/api/foundation/school/opdracht/inleveren', { opdrachtId, tekst: '', bijlagen: ids })).status, 200, 'een opname zonder tekst is ook werk');
  const lees = (bijlageId, extra) => kl('/api/foundation/school/opdracht/bijlage/lees', Object.assign({ opdrachtId, bijlageId }, extra));
  const r = await lees(ids[1]);
  assert.equal(r.body.soort, 'video'); assert.match(r.body.dataUrl, /^data:video\/webm;base64,/);
  assert.equal(Buffer.from(r.body.dataUrl.split(',')[1], 'base64').includes('GeheimAya'), false);
  assert.equal((await kind(1, '/api/foundation/school/opdracht/bijlage/toon', { opdrachtId, bijlageId: ids[0] })).status, 404, 'een klasgenoot niet');
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/bijlage/toon', { opdrachtId, bijlageId: ids[0] })).status, 200);
  assert.equal((await lees(ids[0], { klasCode: klas2.code })).status, 404);

  assert.equal((await kl('/api/foundation/school/opdracht/bijlage/wis', { opdrachtId, bijlageId: ids[1] })).status, 200);
  assert.equal(bestanden().length, 1);
  assert.match((await mijn()).bijlagen[1].weg, /leraar/);
  assert.deepEqual((await mijn()).bijlagen.map(b => b.over), ['Ik lees bladzijde 3 voor.', undefined], 'de beschrijving gaat met de opname weg');
});

test('gesproken feedback: pas te horen met het oordeel, altijd met woorden, en alleen voor wie erbij hoort', async () => {
  const opdrachtId = await opdracht({ magBijlagen: false });
  assert.equal((await inleveren(0, opdrachtId, 'Mijn werk.')).status, 200);
  const inz = async () => (await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.find(o => o.id === opdrachtId).inzendingen[0].id;
  const inzendingId = await inz(), voor = bestanden().length;
  const spreek = (buf, mime, over, extra) => kl('/api/foundation/school/opdracht/feedback-opname', Object.assign({ opdrachtId, inzendingId, dataUrl: url(buf, mime), over }, extra));
  const zin = 'Ik zeg dat je inleiding sterk is.';
  assert.match((await spreek(B.geluidWebm, 'audio/webm', '')).body.error, /niet kan horen/);
  assert.equal((await spreek(Buffer.from('geen opname, maar tekst'), 'audio/webm', zin)).status, 400);
  assert.equal((await spreek(B.geluidWebm, 'audio/webm', zin, { klasCode: klas2.code })).status, 404);
  assert.equal((await kind(0, '/api/foundation/school/opdracht/feedback-opname', { opdrachtId, inzendingId, dataUrl: url(B.geluidWebm, 'audio/webm'), over: zin })).status, 403, 'een leerling spreekt niets in');
  const a = await spreek(B.geluidWebm, 'audio/webm', zin), v = await spreek(B.videoWebm, 'video/webm', 'Ik wijs je tweede alinea aan.');
  assert.deepEqual([a.body.bijlage && a.body.bijlage.soort, v.body.bijlage && v.body.bijlage.soort], ['geluid', 'video'], JSON.stringify([a.body, v.body]));
  assert.equal((await spreek(B.geluidWebm, 'audio/webm', zin)).body.bijlage.id, a.body.bijlage.id, 'dezelfde opname is dezelfde');
  assert.equal(bestanden().length, voor + 2);

  const id = a.body.bijlage.id;
  assert.deepEqual((await mijn(0, opdrachtId)).gesproken, [], 'nog niet vastgelegd');
  assert.equal((await toon(0, opdrachtId, id)).status, 404);
  assert.equal((await lees(opdrachtId, id)).status, 200, 'de leraar luistert terug');
  assert.equal((await kind(0, '/api/foundation/school/opdracht/bijlage/weg', { opdrachtId, bijlageId: id })).status, 404, 'de leerling haalt hem niet weg');

  const beoordeel = (extra) => kl('/api/foundation/school/opdracht/beoordeel', Object.assign({ opdrachtId, inzendingId }, extra));
  assert.equal((await beoordeel({ terug: true })).status, 200, 'gesproken uitleg is ook uitleg');
  assert.deepEqual((await mijn(0, opdrachtId)).gesproken.map(b => [b.soort, b.over]), [['geluid', zin], ['video', 'Ik wijs je tweede alinea aan.']]);
  assert.match((await toon(0, opdrachtId, id)).body.dataUrl, /^data:audio\/webm;base64,/);
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/bijlage/toon', { opdrachtId, bijlageId: id })).status, 200);
  assert.equal((await toon(1, opdrachtId, id)).status, 404, 'een klasgenoot niet');
  assert.equal((await spreek(B.geluidMp4, 'audio/mp4', zin)).status, 409, 'het werk ligt nu bij de leerling');

  // later alsnog iets inspreken: bij hetzelfde oordeel gaat het ook door
  await inleveren(0, opdrachtId, 'Mijn betere werk.');
  assert.equal((await beoordeel({ cijfer: 8, feedback: 'Mooi.' })).status, 200);
  assert.equal((await spreek(B.geluidMp4, 'audio/mp4', zin)).status, 200);
  assert.equal((await mijn(0, opdrachtId)).gesproken.length, 2);
  assert.equal((await spreek(B.videoWebm, 'video/webm', 'Een andere zin hierbij.')).status, 200, 'dezelfde opname telt niet mee voor de grens');
  assert.equal((await beoordeel({ cijfer: 8, feedback: 'Mooi.' })).body.ongewijzigd, false);
  assert.equal((await mijn(0, opdrachtId)).gesproken.length, 3);
  assert.equal((await kl('/api/foundation/school/opdracht/bijlage/wis', { opdrachtId, bijlageId: id })).status, 200);
  assert.match((await mijn(0, opdrachtId)).gesproken[0].weg, /leraar/);
  assert.equal(bestanden().length, voor + 2);
});

test('gesproken feedback verloopt na het oordeel, en wat nooit doorging veel eerder', () => {
  const dag = 86400000, t = Date.parse('2027-06-01'), iso = (n) => new Date(t - n * dag).toISOString();
  const o = { bijlagen: { b: { id: 'b', voor: 'w', vrij: true, klaar: true, ref: 'x', at: iso(20) } }, werk: { w: { id: 'w', versies: [], beoordeling: { at: iso(100) } } } };
  assert.equal(R.verlopen(o, o.bijlagen.b, t, 180), false);
  assert.equal(R.verlopen(o, o.bijlagen.b, t, 90), true);
  o.bijlagen.b.vrij = false;
  assert.equal(R.verlopen(o, o.bijlagen.b, t, 180), true, 'na een week stil gewist');
});
