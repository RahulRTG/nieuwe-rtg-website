/* RTG School: lesmodules, inleveropdrachten en de voorwaarden bij een toets.

   Wat hier hard wordt gemaakt:

   - het cijfer is van de leraar, en bijstellen vervangt in plaats van erbij;
   - anoniem is anoniem: geen naam en geen sleutel in het antwoord tot het
     oordeel er is, ook niet door wegstrepen;
   - feedback van een klasgenoot bereikt niemand zonder dat een leraar las;
   - groepswerk is geen bewijs van een leerling, eigen werk wel;
   - de tijd van een toets loopt op de server, en tijd om is ingeleverd;
   - een ouder levert niet in en een vreemde komt er niet bij;
   - dezelfde oproep twee keer laat een keer iets achter (de grond onder
     server/lib/mutatiecontracten-schoollesruimte.js).
   Draai los: node --test test/schoollesruimte.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, stopNet } = require('./helper');
const { leesRubric, leesScores, voorstel, concept } = require('../server/kern/rubric');
const vw = require('../server/kern/toetsvoorwaarden');
const { verdeel, kanInleveren } = require('../server/kern/opdracht');
const { leesLink, kring, toegang } = require('../server/kern/lesroute');

let srv, base, sch, juf, klas, klas2; const K = [];
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lesruimte-'));
const ENV = { SMTP_URL: '', RTG_DATA_DIR: TMP };
const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const fnd = (pad, body) => post(pad, body);
const kl = (pad, body) => fnd(pad, Object.assign({ klasCode: klas.code, personeelToken: juf.personeelToken }, body));
const kind = (i, pad, body) => fnd(pad, Object.assign({ code: K[i].code, token: K[i].token, klasCode: klas.code }, body));
const ouder = (i, pad, body) => fnd(pad, Object.assign({ code: K[i].code, token: K[i].ouder, klasCode: klas.code, profielId: K[i].id }, body));

test.before(async () => {
  srv = await startServer({ env: ENV }); base = srv.base;
  sch = (await fnd('/api/foundation/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' })).body;
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  await post('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  juf = (await fnd('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await fnd('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: juf.personeelId, akkoord: true });
  const maak = (naam) => fnd('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: juf.personeelToken, naam, trap: 'po', fase: 'po-g3' }).then(r => r.body);
  klas = await maak('3A'); klas2 = await maak('3B');
  for (const naam of ['Aya', 'Bram', 'Cem', 'Dina']) {
    const g = (await fnd('/api/foundation/gezin/maak', { gezinsnaam: 'Fam ' + naam, naam: 'Ouder ' + naam, pin: '1234' })).body;
    const p = (await fnd('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam, rol: 'kind', groep: 'kind' })).body.profiel;
    const token = (await fnd('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).body.token;
    const r = await fnd('/api/foundation/school/koppel', { code: g.code, token, klasCode: klas.code });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    K.push({ naam, code: g.code, token, ouder: g.token, id: p.id, sleutel: g.code + ':' + p.id });
  }
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

const RUBRIC = [{ naam: 'De bron klopt', niveaus: [{ naam: 'nee', punten: 0 }, { naam: 'ja', punten: 2 }] },
  { naam: 'Leesbaar', niveaus: [{ naam: 'nee', punten: 0 }, { naam: 'ja', punten: 1 }] }];
const DOEL = 'rekenen.g3.optellen-tot-20';
let nr = 0;
const opdracht = async (extra) => {
  const r = await kl('/api/foundation/school/opdracht/maak', Object.assign({ titel: 'Werkstuk ' + (++nr), uitleg: 'Schrijf iets.', rubric: RUBRIC }, extra));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.opdracht.id;
};
const inleveren = (i, opdrachtId, tekst) => kind(i, '/api/foundation/school/opdracht/inleveren', { opdrachtId, tekst });
const vind = async (id) => (await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.find(o => o.id === id);
const cijfersVan = async (i) => (await kind(i, '/api/foundation/school/mijn')).body.school[0].cijfers;

/* ---------- de rekenregels, los ---------- */
test('een rubric rekent pas een voorstel als alles is ingevuld', () => {
  const { rubric } = leesRubric(RUBRIC, x => String(x));
  assert.equal(voorstel(rubric, leesScores(rubric, { c1: 1 }).scores), null, 'een leeg criterium is geen nul');
  assert.equal(voorstel(rubric, { c1: 1, c2: 1 }).cijfer, 10);
  assert.equal(voorstel(rubric, { c1: 0, c2: 0 }).cijfer, 1);
  assert.equal(voorstel(rubric, { c1: 1, c2: 0 }).cijfer, 7);
  assert.ok(leesScores(rubric, { c1: 9 }).error);
  assert.ok(leesRubric([{ naam: 'x', niveaus: [{ naam: 'a', punten: 0 }, { naam: 'b', punten: 0 }] }], x => x).error, 'zonder punten valt er niet te delen');
  assert.ok(leesRubric(concept(null), x => x).rubric.length >= 3, 'het voorbeeld komt door zijn eigen keuring');
});

test('een toets van voor deze laag houdt zijn oude gedrag', () => {
  const oud = { werk: { a: { klaar: true } } };
  assert.deepEqual(vw.voorLeerling(oud, 'a'), { minuten: null, pogingen: 1 });
  assert.equal(vw.magOpnieuw(oud, 'a'), false);
  assert.equal(vw.isKlaar({ klaar: false, eindigt: null }, '2999-01-01T00:00:00.000Z'), false);
});

test('de feedbackkring geeft nooit eigen werk en iedereen evenveel', () => {
  const werk = Object.fromEntries('abcde'.split('').map(x => [x, { id: x, leden: ['kind-' + x], stand: 'ingeleverd', versies: [{ tekst: 'werk' }] }]));
  const paren = verdeel({ werk }, 2, r => r);
  assert.equal(paren.length, 10);
  assert.ok(paren.every(p => p.van !== 'kind-' + p.voor));
  for (const x of 'abcde') assert.equal(paren.filter(p => p.voor === x).length, 2);
  assert.equal(verdeel({ werk: { a: werk.a, b: werk.b } }, 1, r => r), null, 'met twee weet je van wie het komt');
});

test('links zijn https zonder inlog, en modules wachten niet op elkaar', () => {
  assert.equal(leesLink('https://example.org/les'), 'https://example.org/les');
  for (const u of ['http://example.org', 'javascript:alert(1)', 'https://a:b@example.org', 'geen adres']) assert.equal(leesLink(u), null, u);
  assert.equal(kring([{ id: 'a', na: null }, { id: 'b', na: 'a' }], 'a', 'b'), true);
  const verborgen = { modules: [{ id: 'a', zichtbaar: false, stukken: [{ id: 's', soort: 'uitleg' }] }] };
  assert.equal(toegang(verborgen, { na: 'a' }, 'k', '2026-01-01', '').open, true, 'achter een verborgen module zou niemand ooit binnenkomen');
});

test('uitstel houdt de deur open, alleen voor die leerling', () => {
  const o = { status: 'dicht', werk: {}, uitstel: { a: '2026-05-10' } };
  assert.equal(kanInleveren(o, 'a', '2026-05-10').mag, true);
  assert.equal(kanInleveren(o, 'a', '2026-05-11').mag, false);
  assert.equal(kanInleveren(o, 'b', '2026-05-01').mag, false);
});

/* ---------- opdrachten ---------- */
test('inleveren, terugsturen, opnieuw, beoordelen: een cijfer en een bewijs', async () => {
  const id = await opdracht({ doel: DOEL, vak: 'rekenen', deadline: '2020-01-01' });
  const vooraf = (await kind(0, '/api/foundation/school/opdracht/mijn')).body.opdrachten.find(o => o.id === id);
  assert.equal(vooraf.rubric.length, 2, 'de leerling ziet vooraf waarop wordt gelet');

  assert.equal((await inleveren(0, id, '')).status, 400);
  assert.equal((await inleveren(0, id, 'x'.repeat(20001))).status, 400, 'te lang wordt geweigerd en niet afgekapt');
  assert.equal((await inleveren(0, id, 'Mijn eerste versie')).status, 200, 'na de inleverdag komt het gewoon binnen');
  assert.equal((await inleveren(0, id, 'Mijn eerste versie')).body.ongewijzigd, true);
  let w = (await vind(id)).inzendingen[0];
  assert.equal(w.versies, 1); assert.equal(w.naDeadline, true);

  assert.equal((await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, terug: true })).status, 400, 'terug vraagt om uitleg');
  await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, terug: true, feedback: 'Noem je bron.' });
  assert.equal((await kind(0, '/api/foundation/school/opdracht/mijn')).body.opdrachten.find(o => o.id === id).terug, 'Noem je bron.');
  assert.equal((await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, cijfer: 8 })).status, 409);
  await inleveren(0, id, 'Tweede versie met bron');

  const oordeel = { opdrachtId: id, inzendingId: w.id, scores: { c1: 1, c2: 0 }, cijfer: 8, feedback: 'Mooi.' };
  const r = (await kl('/api/foundation/school/opdracht/beoordeel', oordeel)).body;
  assert.equal(r.voorstel.cijfer, 7); assert.equal(r.cijfer, 8, 'de leraar wint van het voorstel'); assert.equal(r.bewijs, true);
  const boek = async () => (await cijfersVan(0)).filter(c => c.omschrijving.endsWith('(opdracht)'));
  const eerst = await boek();
  assert.equal((await kl('/api/foundation/school/opdracht/beoordeel', oordeel)).body.ongewijzigd, true, 'twee keer tikken is geen tweede oordeel');
  assert.deepEqual(await boek(), eerst, 'de cijferregel blijft dezelfde, met hetzelfde tijdstip');
  await kl('/api/foundation/school/opdracht/beoordeel', Object.assign({}, oordeel, { cijfer: 9 }));
  const mijn = (await cijfersVan(0)).filter(c => c.omschrijving.endsWith('(opdracht)'));
  assert.deepEqual(mijn.map(c => c.cijfer), [9], 'bijstellen vervangt');
  assert.equal((await inleveren(0, id, 'Nog een')).status, 409, 'beoordeeld is dicht');
  const stevig = (await kl('/api/foundation/school/bewijs/leerling', { leerling: K[0].sleutel })).body.doelen.find(d => d.doel === DOEL);
  assert.equal(stevig.stukken, 1, 'een opdracht is een bewijs, ook na bijstellen');
});

test('het voorbeeld voor een rubric is meteen bruikbaar, bewaart niets en vraagt een klas', async () => {
  const voor = (await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.length;
  const r = await kl('/api/foundation/school/opdracht/rubric-concept', { doel: DOEL });
  assert.equal(r.status, 200); assert.ok(r.body.rubric.length >= 3);
  assert.equal((await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.length, voor, 'een voorbeeld is nog geen opdracht');
  await opdracht({ rubric: r.body.rubric });
  assert.equal((await fnd('/api/foundation/school/opdracht/rubric-concept', { klasCode: klas.code, personeelToken: 'fout' })).status, 403);
});

test('een leerling geeft zichzelf geen beoordeelde opdracht als bewijs', () => {
  const { maakBewijs } = require('../server/kern/onderwijs-bewijs');
  const kern = maakBewijs({ paspoort: () => ({ fase: 'po-g3', doelen: {} }), save() {}, nu: () => '2026-01-01', scho: x => x });
  assert.equal(kern.doelBehaald('k', { doel: DOEL, bewijs: { soort: 'opdracht' } }).status, 403);
});

test('anoniem: geen naam en geen sleutel tot het oordeel er is', async () => {
  const id = await opdracht({ anoniem: true, deadline: '2020-01-01' });
  await inleveren(1, id, 'Anoniem werk');
  const lijst = await vind(id), w = lijst.inzendingen[0];
  const open = (await kl('/api/foundation/school/opdracht/inzending', { opdrachtId: id, inzendingId: w.id })).body;
  for (const plat of [JSON.stringify(lijst), JSON.stringify(open)]) for (const k of K) {
    assert.ok(!plat.includes(k.naam), 'de naam ' + k.naam + ' lekt'); assert.ok(!plat.includes(k.sleutel), 'een sleutel lekt');
  }
  assert.equal(lijst.nogNiet, 3); assert.equal(w.naDeadline, null, 'te laat verraadt wie uitstel had');
  await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, cijfer: 7 });
  assert.equal((await vind(id)).inzendingen[0].naam, 'Bram');
});

test('een groep levert een werk in, krijgt samen een cijfer, en geen bewijs', async () => {
  const groep = [K[0].sleutel, K[1].sleutel];
  assert.equal((await kl('/api/foundation/school/opdracht/maak', { titel: 'x', groepen: [groep, [K[1].sleutel, K[2].sleutel]] })).status, 400);
  assert.equal((await kl('/api/foundation/school/opdracht/maak', { titel: 'x', groepen: [['vreemd:1', K[2].sleutel]] })).status, 400);
  const id = await opdracht({ groepen: [groep], doel: DOEL, vak: 'groepswerk' });
  await inleveren(0, id, 'Van ons samen'); await inleveren(1, id, 'Van ons samen, bijgewerkt');
  const o = await vind(id);
  assert.equal(o.inzendingen.length, 1); assert.equal(o.inzendingen[0].versies, 2);
  const r = (await kl('/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: o.inzendingen[0].id, cijfer: 8 })).body;
  assert.equal(r.bewijs, false, 'wie wat deed weten wij niet');
  for (const i of [0, 1]) assert.equal((await cijfersVan(i)).filter(c => c.vak === 'groepswerk').length, 1);
});

test('feedback van een klasgenoot gaat eerst langs de leraar', async () => {
  const id = await opdracht();
  await inleveren(0, id, 'werk 0'); await inleveren(1, id, 'werk 1');
  assert.equal((await kl('/api/foundation/school/opdracht/peer-verdeel', { opdrachtId: id })).status, 400);
  await inleveren(2, id, 'werk 2');
  assert.equal((await kl('/api/foundation/school/opdracht/peer-verdeel', { opdrachtId: id })).body.totaal, 3);
  assert.equal((await kl('/api/foundation/school/opdracht/peer-verdeel', { opdrachtId: id })).body.alVerdeeld, true);
  assert.equal((await inleveren(0, id, 'stiekem anders')).status, 409);

  const zicht = async (i) => (await kind(i, '/api/foundation/school/opdracht/mijn')).body.opdrachten.find(o => o.id === id);
  for (const i of [0, 1, 2]) {
    const z = await zicht(i);
    assert.equal(z.teLezen.length, 1); assert.notEqual(z.teLezen[0].tekst, 'werk ' + i);
    for (const k of K.filter((_, j) => j !== i)) assert.ok(!JSON.stringify(z).includes(k.naam), 'een naam van een klasgenoot lekt');
    assert.equal((await kind((i + 1) % 3, '/api/foundation/school/opdracht/peer-geef', { opdrachtId: id, peerId: z.teLezen[0].id, sterk: 'a', tip: 'b' })).status, 404);
    assert.equal((await kind(i, '/api/foundation/school/opdracht/peer-geef', { opdrachtId: id, peerId: z.teLezen[0].id, sterk: 'Sterk ' + i, tip: 'Tip ' + i })).status, 200);
  }
  for (const i of [0, 1, 2]) assert.deepEqual((await zicht(i)).vanKlasgenoten, [], 'niets gaat door voor de leraar las');
  const eerste = (await vind(id)).inzendingen[0];
  const f = (await kl('/api/foundation/school/opdracht/inzending', { opdrachtId: id, inzendingId: eerste.id })).body.feedback[0];
  assert.ok(f.van, 'de leraar ziet wel wie het schreef');
  assert.equal((await kl('/api/foundation/school/opdracht/peer-vrijgeven', { opdrachtId: id })).status, 400);
  const v = (await kl('/api/foundation/school/opdracht/peer-vrijgeven', { opdrachtId: id, gelezen: true, weg: [f.id] })).body;
  assert.deepEqual([v.doorgegeven, v.tegengehouden], [2, 1]);
  const nogEens = (await kl('/api/foundation/school/opdracht/peer-vrijgeven', { opdrachtId: id, gelezen: true, weg: [f.id] })).body;
  assert.deepEqual([nogEens.doorgegeven, nogEens.tegengehouden], [2, 1]);
  assert.equal((await kind(0, '/api/foundation/school/opdracht/peer-geef', { opdrachtId: id, peerId: 'weg', sterk: 'a', tip: 'b' })).status, 404);
  const aantallen = []; for (const i of [0, 1, 2]) aantallen.push((await zicht(i)).vanKlasgenoten.length);
  assert.equal(aantallen.reduce((a, b) => a + b), 2, 'het tegengehouden stuk bereikt niemand');
});

test('een ouder kijkt mee maar levert niet in; een andere klas en een ander gezin komen er niet bij', async () => {
  const id = await opdracht();
  assert.ok((await ouder(0, '/api/foundation/school/opdracht/mijn')).body.opdrachten.some(o => o.id === id));
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/inleveren', { opdrachtId: id, tekst: 'x' })).status, 403);
  assert.equal((await kind(0, '/api/foundation/school/opdracht/mijn', { klasCode: klas2.code })).status, 403);
  assert.equal((await ouder(0, '/api/foundation/school/opdracht/mijn', { profielId: K[1].id })).status, 403);
  // een kind dat een ander profiel meestuurt, krijgt zichzelf
  assert.equal((await kind(0, '/api/foundation/school/opdracht/mijn', { profielId: K[1].id })).status, 200);
  assert.equal((await fnd('/api/foundation/school/opdracht/lijst', { klasCode: klas.code, personeelToken: 'fout' })).status, 403);
  assert.equal((await kl('/api/foundation/school/opdracht/inzending', { opdrachtId: id, inzendingId: '__proto__' })).status, 404);
});

/* ---------- lesmodules ---------- */
test('modules: concept is onzichtbaar, de volgorde klopt, en de leraar ziet geen namen', async () => {
  const opd = await opdracht();
  const m1 = (await kl('/api/foundation/school/module/maak', { titel: 'Les 1', zichtbaar: false, stukken: [
    { soort: 'uitleg', titel: 'Lees dit', tekst: 'De uitleg' }, { soort: 'doel', ref: DOEL }, { soort: 'opdracht', ref: opd }] })).body.module;
  const m2 = (await kl('/api/foundation/school/module/maak', { titel: 'Les 2', zichtbaar: true, na: m1.id, stukken: [{ soort: 'link', titel: 'Kijk', url: 'https://example.org/' }] })).body.module;
  const mijn = async () => (await kind(3, '/api/foundation/school/module/mijn')).body.modules;
  assert.deepEqual((await mijn()).map(m => m.titel), ['Les 2'], 'een concept bestaat voor een leerling niet');

  const zet = (x) => kl('/api/foundation/school/module/zet', Object.assign({ moduleId: m1.id, titel: 'Les 1', zichtbaar: true, stukken: m1.stukken }, x));
  assert.equal((await zet({ na: m2.id })).status, 400, 'een kringetje');
  const na = (await zet({})).body.module;
  assert.deepEqual(na.stukken.map(s => s.id), m1.stukken.map(s => s.id), 'aanpassen maakt gedaan werk niet weer open');

  let l = await mijn();
  assert.equal(l[1].open, false); assert.deepEqual(l[1].stukken, [], 'een dichte les toont niet wat erin staat');
  assert.equal((await kind(3, '/api/foundation/school/module/stuk-af', { moduleId: m2.id, stukId: m2.stukken[0].id })).status, 403);
  assert.equal((await kind(3, '/api/foundation/school/module/stuk-af', { moduleId: m1.id, stukId: m1.stukken[2].id })).status, 400, 'een opdracht vink je niet zelf af');
  for (const s of m1.stukken.slice(0, 2)) assert.equal((await kind(3, '/api/foundation/school/module/stuk-af', { moduleId: m1.id, stukId: s.id })).body.af, true);
  assert.equal((await kind(3, '/api/foundation/school/module/stuk-af', { moduleId: m1.id, stukId: m1.stukken[0].id })).body.af, true);
  assert.equal((await mijn())[1].open, false);
  await inleveren(3, opd, 'klaar');
  l = await mijn();
  assert.ok(l[0].stukken.every(s => s.af)); assert.equal(l[1].open, true);

  const lijst = (await kl('/api/foundation/school/module/lijst')).body;
  assert.equal(lijst.modules[0].af, 1);
  for (const k of K) assert.ok(!JSON.stringify(lijst).includes(k.sleutel) && !JSON.stringify(lijst).includes(k.naam));
});

test('een kopie neemt geen werk, groep of uitstel van leerlingen mee', async () => {
  const opd = await opdracht({ groepen: [[K[0].sleutel, K[1].sleutel]] });
  await inleveren(2, opd, 'geheim werk'); await kl('/api/foundation/school/opdracht/uitstel', { opdrachtId: opd, leerling: K[3].sleutel, deadline: '2030-01-01' });
  const toets = (await kl('/api/foundation/school/toets/maak', { soort: 'so', doelen: [DOEL] })).body.toets.id;
  const m = (await kl('/api/foundation/school/module/maak', { titel: 'Kopieer mij', zichtbaar: true, stukken: [{ soort: 'opdracht', ref: opd }, { soort: 'toets', ref: toets }] })).body.module;
  const naar = { klasCode: klas2.code, vanKlas: klas.code, moduleId: m.id };
  assert.equal((await fnd('/api/foundation/school/module/kopieer', Object.assign({ leraarToken: klas2.token || 'x' }, naar))).status, 403, 'het token moet ook de bronklas openen');
  const antwoordKopie = await kl('/api/foundation/school/module/kopieer', naar); assert.equal(antwoordKopie.status, 200, JSON.stringify(antwoordKopie.body)); const r = antwoordKopie.body;
  assert.equal((await kl('/api/foundation/school/module/kopieer', naar)).status, 200); // de dubbeltik
  assert.equal(r.module.zichtbaar, false); assert.equal(r.overgeslagen, 1); assert.equal(r.module.stukken.length, 1);
  assert.equal((await kl('/api/foundation/school/module/lijst', { klasCode: klas2.code })).body.modules.length, 1, 'een dubbeltik kopieert een keer');
  const daar = (await kl('/api/foundation/school/opdracht/lijst', { klasCode: klas2.code })).body.opdrachten;
  assert.equal(daar.length, 1); assert.equal(daar[0].groepen, 0); assert.equal(daar[0].inzendingen.length, 0); assert.notEqual(daar[0].id, opd);
});

/* ---------- de rest van het huis ---------- */
test('de opdracht staat in dagplan, planner, agenda, aandacht en belasting', async () => {
  const over = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const titel = 'Overal te zien', id = await opdracht({ titel, deadline: over });
  assert.ok((await kind(0, '/api/foundation/school/dag')).body.stukken.some(s => s.opdrachtId === id));
  const planner = async () => (await kind(0, '/api/foundation/school/planner')).body.dagen.flatMap(d => d.items).some(x => x.id === id);
  assert.equal(await planner(), true);
  const { schoolPunten } = require('../server/school/planner');
  const o = { id, titel, status: 'open', deadline: over, werk: {}, uitstel: {} };
  const punten = schoolPunten({ klassen: { x: { naam: '3A', leerlingen: [{ gezinCode: 'G', profielId: 'p', sleutel: 'G:p', naam: 'A' }], opdrachten: [o] } } },
    { code: 'G', profielen: {} }, '2000-01-01', '2999-01-01');
  assert.equal(punten[0].titel, 'Inleveren: ' + titel);
  assert.ok((await kl('/api/foundation/school/belasting/klas')).body.dagen.some(d => d.soorten.opdracht >= 1));
  await inleveren(0, id, 'af');
  assert.equal(await planner(), false, 'ingeleverd is van de planner');
  assert.ok((await kl('/api/foundation/school/aandacht')).body.vandaag.some(x => x.waarheen === 'opdrachten'));
});

/* ---------- twee keer hetzelfde ---------- */
test('dezelfde oproep twee keer laat een keer iets achter', async () => {
  const tel = async () => [(await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten.length, (await kl('/api/foundation/school/module/lijst')).body.modules.length];
  const voor = await tel();
  const o = { titel: 'Dubbeltik' }, m = { titel: 'Dubbeltik', stukken: [] };
  await kl('/api/foundation/school/opdracht/maak', o); await kl('/api/foundation/school/opdracht/maak', o);
  const a = (await kl('/api/foundation/school/module/maak', m)).body.module; await kl('/api/foundation/school/module/maak', m);
  assert.deepEqual(await tel(), [voor[0] + 1, voor[1] + 1]);

  const id = (await kl('/api/foundation/school/opdracht/lijst')).body.opdrachten[0].id;
  await inleveren(0, id, 'een keer'); await inleveren(0, id, 'een keer');
  const w = (await vind(id)).inzendingen[0];
  const stand = async () => JSON.stringify([await vind(id), (await kl('/api/foundation/school/module/lijst')).body.modules, (await cijfersVan(0)).map(c => [c.vak, c.cijfer])]);
  for (const [pad, body] of [
    ['/api/foundation/school/opdracht/uitstel', { opdrachtId: id, leerling: K[1].sleutel, deadline: '2030-01-01' }],
    ['/api/foundation/school/opdracht/beoordeel', { opdrachtId: id, inzendingId: w.id, cijfer: 6 }],
    ['/api/foundation/school/opdracht/sluit', { opdrachtId: id }],
    ['/api/foundation/school/module/zet', { moduleId: a.id, titel: 'Nieuwe titel', stukken: [] }],
    ['/api/foundation/school/module/weg', { moduleId: a.id }]]) {
    assert.equal((await kl(pad, body)).status, 200, pad); const na = await stand();
    assert.equal((await kl(pad, body)).status, 200, pad); assert.equal(await stand(), na, pad + ' deed de tweede keer iets anders');
  }
});

/* ---------- toetsvoorwaarden, met een echt verzette klok (deze het laatst) ---------- */
test('tijd en pogingen: de server houdt de klok, en een nieuwe poging heeft verse vragen', async () => {
  const maak = async (x) => (await kl('/api/foundation/school/toets/maak', Object.assign({ soort: 'so', doelen: [DOEL], perDoel: 2 }, x))).body.toets.id;
  const tijd = await maak({ naam: 'Met tijd', minuten: 10 }), twee = await maak({ naam: 'Twee keer', pogingen: 2 });
  const mijn = async (i, id) => (await kind(i, '/api/foundation/school/toets/voor-mij')).body.toetsen.find(t => t.id === id);
  const start = (i, toetsId) => kind(i, '/api/foundation/school/toets/start', { toetsId });
  const antwoord = (i, toetsId) => kind(i, '/api/foundation/school/toets/antwoord', { toetsId, antwoord: '-' });
  const cijfer = (toetsId, c) => kl('/api/foundation/school/toets/cijfer', { toetsId, leerling: K[0].sleutel, cijfer: c });

  await start(0, twee); await antwoord(0, twee); await antwoord(0, twee);
  await cijfer(twee, 3);
  assert.equal((await mijn(0, twee)).opnieuw, true);
  assert.equal((await start(0, twee)).status, 200); await antwoord(0, twee); await antwoord(0, twee);
  assert.equal((await start(0, twee)).status, 409, 'twee is twee');
  await cijfer(twee, 6); await cijfer(twee, 6);
  assert.deepEqual((await cijfersVan(0)).filter(c => c.omschrijving.startsWith('Twee keer')).map(c => c.cijfer), [6], 'de herkansing vervangt');
  await kl('/api/foundation/school/toets/aanpassing', { toetsId: twee, leerling: K[0].sleutel, extraPogingen: 1 });
  assert.equal((await mijn(0, twee)).opnieuw, true);

  await kl('/api/foundation/school/toets/aanpassing', { toetsId: tijd, leerling: K[1].sleutel, extraMinuten: 30 });
  assert.equal((await kl('/api/foundation/school/toets/aanpassing', { toetsId: tijd, leerling: K[1].sleutel, extraMinuten: 30 })).body.geldt.minuten, 40, 'twee keer telt niet op');
  assert.ok((await start(0, tijd)).body.eindigt); await start(1, tijd);
  assert.equal((await mijn(0, tijd)).bezig, true);

  await stopNet(srv.child); // een nette stop schrijft eerst alles weg
  srv = await startServer({ env: Object.assign({ RTG_KLOK: '+17m' }, ENV) }); base = srv.base;
  const om = await mijn(0, tijd);
  assert.equal(om.klaar, true, 'tijd om is ingeleverd, ook zonder dat het kind terugkomt');
  assert.equal((await antwoord(0, tijd)).body.tijdOm, true);
  assert.equal((await start(0, tijd)).status, 409);
  assert.equal((await mijn(1, tijd)).bezig, true, 'extra tijd geldt voor wie hem kreeg');
  assert.equal((await antwoord(1, tijd)).body.klaar, false);
  assert.equal((await cijfer(tijd, 5)).status, 200, 'verlopen werk is te becijferen');
});
