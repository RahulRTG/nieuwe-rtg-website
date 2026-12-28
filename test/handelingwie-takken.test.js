/* WIE HANDELT ER, EN WAT IS DE AFDRUK? -- server/lib/handelingwie.js tak voor tak.

   Toetst de afdruk van een verzoeklijf (een HMAC onder de doelsleutel, met een
   merk ervoor; gesorteerd, zonder idem-sleutel en vrije tekst, en leeg zonder
   sleutel of als het lijf niet te lezen is), de WIE-regel (de sessiesleutel,
   anders een eerlijke categorie en nooit een verzonnen naam), en de
   regelbouwer: een burgerpad krijgt alleen de dag, geen afdruk en geen
   verzoek-id; een geheim pad geen afdruk; de release staat er alleen in als hij
   bekend is.

   De verwachting is op 22 december 2026 gewijzigd omdat de EIS wijzigde: hier
   stond een SHA-256 zonder sleutel, en die was na te rekenen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const hw = require('../server/lib/handelingwie');
const burger = require('../server/lib/burgerpad');
const releaseidentiteit = require('../server/lib/releaseidentiteit');

const LEEG = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-handelingwie-'));
test.after(() => {
  releaseidentiteit.release({ vers: true });   // de gedeelde cache terug naar de echte stand
  fs.rmSync(LEEG, { recursive: true, force: true });
});

const SLEUTEL = crypto.randomBytes(32), ANDERE = crypto.randomBytes(32);
const verwacht = (obj, sleutel = SLEUTEL) =>
  'v2:' + crypto.createHmac('sha256', sleutel).update(JSON.stringify(obj)).digest('hex').slice(0, 32);
// de afdruk zoals hij tot 22 december 2026 was: na te rekenen zonder sleutel
const oudeAfdruk = obj => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 16);

test('afdrukVan: geen object is geen afdruk', () => {
  for (const b of [null, undefined, '', 'tekst', 42, true]) assert.equal(hw.afdrukVan(b, SLEUTEL), '', String(b));
});

test('afdrukVan: gesorteerde sleutels, en idem-sleutel en vrije tekst tellen niet mee', () => {
  const a = hw.afdrukVan({ b: 2, a: 1, idem: 'k1', notitie: 'hoi', omschrijving: 'x', oms: 'y', toelichting: 'z', idempotentieSleutel: 'q' }, SLEUTEL);
  assert.equal(a, verwacht({ a: 1, b: 2 }));
  assert.match(a, /^v2:[0-9a-f]{32}$/);
  assert.equal(hw.afdrukVan({ a: 1, b: 2 }, SLEUTEL), a, 'dezelfde handeling, dezelfde afdruk');
  assert.notEqual(hw.afdrukVan({ a: 1, b: 3 }, SLEUTEL), a);
  assert.equal(hw.afdrukVan({}, SLEUTEL), verwacht({}));
  for (const k of ['idem', 'idempotentieSleutel', 'notitie', 'omschrijving', 'oms', 'toelichting'])
    assert.equal(hw.BUITEN_AFDRUK.has(k), true, k);
});

test('afdrukVan: zonder sleutel geen afdruk, en nooit alsnog een kale hash', () => {
  for (const s of [null, undefined, '', 0, false]) assert.equal(hw.afdrukVan({ a: 1 }, s), '', String(s));
  const a = hw.afdrukVan({ a: 1 }, SLEUTEL);
  assert.ok(!a.includes(oudeAfdruk({ a: 1 })), 'de afdruk is na te rekenen zonder sleutel');
  assert.notEqual(a, hw.afdrukVan({ a: 1 }, ANDERE), 'de sleutel doet er niet toe');
});

test('afdrukVan: een lijf dat niet te serialiseren is geeft een lege afdruk in plaats van een fout', () => {
  assert.equal(hw.afdrukVan({ bedrag: 10n }, SLEUTEL), '');
  const rond = {}; rond.zelf = rond;
  assert.equal(hw.afdrukVan(rond, SLEUTEL), '');
});

test('isOud: alleen een afdruk zonder merk is van voor de sleutel', () => {
  assert.equal(hw.isOud({ afdruk: oudeAfdruk({ a: 1 }) }), true);
  assert.equal(hw.isOud({ afdruk: hw.afdrukVan({ a: 1 }, SLEUTEL) }), false);
  for (const r of [{ afdruk: '' }, {}, null, undefined]) assert.equal(hw.isOud(r), false, JSON.stringify(r));
});

test('naarBuiten: geen afdruk en geen vorige, en van een oude regel ook geen hash', () => {
  const regel = { at: 'nu', wie: 'user-1', methode: 'POST', pad: '/api/x', status: 200, vorige: 'aa', nr: 3, hash: 'bb' };
  const nieuw = Object.freeze({ ...regel, afdruk: hw.afdrukVan({ a: 1 }, SLEUTEL) });
  const oud = Object.freeze({ ...regel, afdruk: oudeAfdruk({ a: 1 }) });
  const { vorige, hash, ...rest } = regel;
  assert.deepEqual(hw.naarBuiten(nieuw), { ...rest, hash });
  assert.deepEqual(hw.naarBuiten(oud), rest);
  assert.deepEqual(hw.naarBuiten({ ...rest, afdruk: '' }), rest, 'een regel zonder keten krijgt er geen verzonnen hash bij');
});

test('wieVan: de sessiesleutel, afgekapt op 60 tekens', () => {
  assert.equal(hw.wieVan({ session: { key: 'LID-001' } }), 'LID-001');
  assert.equal(hw.wieVan({ session: { key: 'K'.repeat(80) } }), 'K'.repeat(60));
  assert.equal(hw.wieVan({ session: { key: 12345 } }), '12345');
});

test('wieVan: zonder sleutel een categorie naar het pad, en anders anoniem', () => {
  assert.equal(hw.wieVan({ path: '/api/office/leden' }), 'kantoor (gedeelde code)');
  assert.equal(hw.wieVan({ url: '/api/command/besluit?x=1' }), 'kantoor (gedeelde code)');
  assert.equal(hw.wieVan({ session: {}, path: '/api/supplier/x' }), 'partner (niet herleid)');
  assert.equal(hw.wieVan({ path: '/api/partner/boeking' }), 'partner (niet herleid)');
  assert.equal(hw.wieVan({ path: '/api/member/profiel' }), 'anoniem');
  assert.equal(hw.wieVan({}), 'anoniem');
});

test('regelVan: velden worden begrensd en een ontbrekende waarde krijgt een eerlijke standaard', () => {
  releaseidentiteit.release({ env: {}, root: LEEG, vers: true });   // geen release bekend
  const { regelVan } = hw.maakRegel(() => Date.parse('2026-10-12T08:30:00.000Z'));
  const r = regelVan({});
  assert.deepEqual(r, { at: '2026-10-12T08:30:00.000Z', wie: 'anoniem', methode: '', pad: '', status: 0, afdruk: '' },
    'zonder release: geen verzonnen versie');
  const lang = regelVan({ wie: 'W'.repeat(70), methode: 'PROPFINDXYZ', pad: '/p'.repeat(150), status: '201', afdruk: 'ab',
    stand: 'toegestaan-en-nog-veel-meer', verzoek: 'V'.repeat(50), collecties: ['leden', 'boekingen'] });
  assert.equal(lang.wie.length, 60);
  assert.equal(lang.methode, 'PROPFINDXY');
  assert.equal(lang.pad.length, 200);
  assert.equal(lang.status, 201);
  assert.equal(lang.stand, 'toegestaan-en-nog-ve');
  assert.equal(lang.verzoek, 'V'.repeat(40));
  assert.equal(lang.collecties, 'leden,boekingen');
  assert.equal(regelVan({ status: 'onzin' }).status, 0);
  assert.equal('collecties' in regelVan({ collecties: [] }), false, 'een lege lijst laat geen veld achter');
  assert.equal(regelVan({ collecties: 'een' }).collecties, 'een');
});

test('regelVan: een grove regel draagt alleen de dag en nooit een verzoek-id', () => {
  const { regelVan } = hw.maakRegel(() => Date.parse('2026-10-12T23:59:59.000Z'));
  const r = regelVan({ grof: true, verzoek: 'req-1', wie: burger.PSEUDONIEM });
  assert.equal(r.at, '2026-10-12T00:00:00.000Z');
  assert.equal('verzoek' in r, false);
});

test('regelVan: een bekende release staat in de regel', () => {
  releaseidentiteit.release({ env: { RTG_RELEASE_COMMIT: 'ABCDEF1234567' }, root: LEEG, vers: true });
  const { regelVan } = hw.maakRegel(() => 0);
  assert.equal(regelVan({}).release, 'abcdef1234567');
  releaseidentiteit.release({ env: {}, root: LEEG, vers: true });
  assert.equal('release' in regelVan({}), false);
});

test('regelVoorVroegeCommit: een gewoon pad houdt wie, afdruk en verzoek', () => {
  const gevraagd = [];
  const { regelVoorVroegeCommit } = hw.maakRegel(() => Date.parse('2026-10-12T10:00:00.000Z'), doel => { gevraagd.push(doel); return SLEUTEL; });
  const r = regelVoorVroegeCommit({ session: { key: 'LID-9' }, method: 'POST', path: '/api/member/boek',
    body: { a: 1, notitie: 'weg' }, id: 'req-77' }, ['boekingen']);
  assert.equal(r.wie, 'LID-9');
  assert.equal(r.methode, 'POST');
  assert.equal(r.pad, '/api/member/boek');
  assert.equal(r.status, 0);
  assert.equal(r.stand, 'vastgelegd');
  assert.equal(r.afdruk, verwacht({ a: 1 }));
  assert.equal(r.verzoek, 'req-77');
  assert.equal(r.collecties, 'boekingen');
  assert.equal(r.at, '2026-10-12T10:00:00.000Z');
  assert.deepEqual(gevraagd, [hw.DOEL], 'de sleutel wordt voor dit doel gevraagd en voor geen ander');
});

test('regelVoorVroegeCommit: een geheim pad houdt wie en verzoek, en krijgt geen afdruk', () => {
  const { regelVoorVroegeCommit } = hw.maakRegel(() => Date.parse('2026-10-12T10:00:00.000Z'), () => SLEUTEL);
  const vraag = (pad, body) => regelVoorVroegeCommit({ session: { key: 'LID-9' }, method: 'POST', path: pad, body, id: 'req-79' }, ['accounts']);
  const r = vraag('/api/auth/password', { huidig: 'geheim123', nieuw: 'geheim456' });
  assert.equal(r.afdruk, '');
  assert.equal(r.wie, 'LID-9');
  assert.equal(r.verzoek, 'req-79');
  assert.equal(vraag('/api/member/boek', { a: 1, password: 'geheim123' }).afdruk, '', 'een wachtwoordveld op een ander pad');
  assert.equal(vraag('/api/member/boek', { a: 1 }).afdruk, verwacht({ a: 1 }), 'tegenproef: hetzelfde pad zonder dat veld');
});

test('maakLeg: een regel met een naam draagt wie, waar en waarom, en verder niets uit het verzoek', () => {
  const regels = []; let bewaard = 0;
  const { regelVan } = hw.maakRegel(() => Date.parse('2026-10-12T10:00:00.000Z'), () => SLEUTEL);
  const leg = hw.maakLeg({ noteer: o => regels.push(regelVan(o)), bewaar: () => { bewaard++; } });
  leg({ session: { key: 'LID-9' }, method: 'POST', path: '/api/mijn/toestel/bind', id: 'req-80', body: { huidig: 'geheim123' } },
    'toestel-binding-geweigerd', { reden: 'herbevestiging', sid: 'SESSIE-1', toestelId: 'TOESTEL-1' });
  leg({ session: { key: 'LID-9' }, method: 'POST', url: '/api/mijn/tweefactor/uit', id: 'req-81' }, 'tweefactor-uit');
  assert.equal(regels.length, 2);
  assert.equal(bewaard, 2, 'elke regel hoort ook bewaard te worden');
  const { release, ...r } = regels[0];
  assert.deepEqual(r, { at: '2026-10-12T10:00:00.000Z', wie: 'LID-9', methode: 'POST', pad: '/api/mijn/toestel/bind',
    status: 0, afdruk: '', wat: 'toestel-binding-geweigerd', reden: 'herbevestiging', verzoek: 'req-80' });
  assert.equal(regels[1].wat, 'tweefactor-uit'); assert.equal(regels[1].pad, '/api/mijn/tweefactor/uit');
  assert.equal('reden' in regels[1], false);
  const lang = regelVan({ wat: 'w'.repeat(90), reden: 'r'.repeat(90) });
  assert.equal(lang.wat.length, 40); assert.equal(lang.reden.length, 40);
  assert.equal('wat' in regelVan({ pad: '/api/x' }), false, 'een gewone regel heeft geen naam');
});

test('regelVoorVroegeCommit: zonder sleutel staat er geen afdruk', () => {
  for (const sleutel of [undefined, () => null]) {
    const { regelVoorVroegeCommit } = hw.maakRegel(() => 0, sleutel);
    assert.equal(regelVoorVroegeCommit({ method: 'POST', path: '/api/member/boek', body: { a: 1 } }).afdruk, '');
  }
});

test('regelVoorVroegeCommit: een burgerpad is een pseudoniem, zonder afdruk, verzoek of tijd van de dag', () => {
  const { regelVoorVroegeCommit } = hw.maakRegel(() => Date.parse('2026-10-12T10:00:00.000Z'), () => SLEUTEL);
  const r = regelVoorVroegeCommit({ session: { key: 'LID-9' }, method: 'POST', url: '/api/member/democratie/stem',
    body: { kwestie: 'KW-1' }, id: 'req-78' });
  assert.equal(r.wie, burger.PSEUDONIEM);
  assert.equal(r.afdruk, '');
  assert.equal('verzoek' in r, false);
  assert.equal('collecties' in r, false);
  assert.equal(r.at, '2026-10-12T00:00:00.000Z');
  const kaal = regelVoorVroegeCommit({});
  assert.equal(kaal.wie, 'anoniem');
  assert.equal(kaal.pad, '');
});
