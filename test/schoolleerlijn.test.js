/* RTG School: eigen leerlijnen en cursussen van een school.

   - een docent maakt, alleen de directie stelt vast, en op precies wat zij zag;
   - een klas werkt met een vastgestelde versie; een later concept verandert niets;
   - er gaat geen werk van een leerling mee, en geen toets;
   - twee keer starten geeft geen dubbele lessen, een nieuwe versie komt ernaast;
   - de leerling ziet de blokken, en van een concept niets;
   - een andere school, een andere rol en een niet goedgekeurde collega: dicht.
   Draai los: node --test test/schoolleerlijn.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop } = require('./helper');

let srv, sch, vreemd, juf, meester, wachter, conc, buiten, klas, klasB, kind;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-leerlijn-'));
const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const F = '/api/foundation/school/';
const LIJST = '/api/foundation/school/leerlijn/lijst', OPEN = '/api/foundation/school/leerlijn/open', ZET = '/api/foundation/school/leerlijn/zet';
const LES = '/api/foundation/school/leerlijn/les', STAND = '/api/foundation/school/leerlijn/stand', KLAS = '/api/foundation/school/leerlijn/klas', START = '/api/foundation/school/leerlijn/start';
const D = 'rekenen.g3.optellen-tot-20';
const als = (wie, pad, body, s) => post(pad, Object.assign({ schoolCode: (s || sch).schoolCode, personeelToken: wie.personeelToken }, body));
const directie = (pad, body) => post(pad, Object.assign({ schoolCode: sch.schoolCode, beheerToken: sch.beheerToken }, body));
const kl = (k, wie, pad, body) => post(pad[0] === '/' ? pad : F + pad, Object.assign({ klasCode: k.code, personeelToken: wie.personeelToken }, body));
const goed = (r) => { assert.equal(r.status, 200, JSON.stringify(r.body).slice(0, 300)); return r.body; };

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
  const school = async (naam) => { const s = (await post(F + 'school/maak', { naam, plaats: 'Zwolle' })).body;
    await post('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor); return s; };
  const mens = async (s, naam, akkoord = true) => { const p = (await post(F + 'personeel/aanmeld', { schoolCode: s.schoolCode, naam, rol: 'leraar' })).body;
    if (akkoord) await post(F + 'personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true }); return p; };
  const maakKlas = async (wie, naam) => goed(await als(wie, F + 'leraar/klas/maak', { naam, trap: 'po', fase: 'po-g3' }));
  sch = await school('De Linde'); vreemd = await school('De Eik');
  juf = await mens(sch, 'Juf Noor'); meester = await mens(sch, 'Meester Sam'); wachter = await mens(sch, 'Nieuw', false); conc = await mens(sch, 'Balie');
  buiten = await mens(vreemd, 'Juf Ver');
  goed(await directie(F + 'personeel/rollen', { personeelId: conc.personeelId, rollen: ['administratie'] }));
  klas = await maakKlas(juf, '3A'); klasB = await maakKlas(meester, '3B');
  const g = goed(await post('/api/foundation/gezin/maak', { gezinsnaam: 'Bos', naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true }));
  const p = goed(await post('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Mila', rol: 'kind', groep: 'kind', geboortedatum: '2018-05-05', pin: '2461' })).profiel;
  const token = goed(await post('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id, pin: '2461' })).token;
  kind = { code: g.code, token, klasCode: klasB.code };
  goed(await post(F + 'koppel', kind));
});
test.after(() => { stop(srv && srv.child); fs.rmSync(TMP, { recursive: true, force: true }); });

const uitleg = (tekst, extra) => Object.assign({ soort: 'uitleg', titel: 'Lees dit', tekst }, extra);
const maakLes = async (titel, stukken) => goed(await kl(klas, juf, 'module/maak', { titel, stukken: stukken || [uitleg('De tekst van ' + titel)] })).module;
const maakLijn = async (naam, blokken, extra) => goed(await als(juf, ZET, Object.assign({ naam, soort: 'leerlijn', blokken }, extra))).leerlijn;
const zetLes = async (l, blokIx, m) => goed(await als(juf, LES, { leerlijnId: l.id, blokId: l.opzet.blokken[blokIx].id, klasCode: klas.code, moduleId: m.id })).leerlijn;
const stelVast = async (l) => goed(await directie(STAND, { leerlijnId: l.id, naar: 'vastgesteld', rev: l.rev })).leerlijn;
const modules = async (k, wie) => goed(await kl(k, wie, 'module/lijst')).modules;
const mijn = async () => goed(await post(F + 'module/mijn', kind));

test('van docent via de directie naar een klas en de leerling', async () => {
  const opd = goed(await kl(klas, juf, 'opdracht/maak', { titel: 'Maak een som', uitleg: 'Bedenk drie sommen.', doel: D, deadline: '2099-01-01' })).opdracht;
  const toets = goed(await kl(klas, juf, 'toets/maak', { soort: 'so', naam: 'Proefje', doelen: [D], perDoel: 2 })).toets;
  const a = await maakLes('Sommen tot 20', [uitleg('Tel verder.', { doel: D }), { soort: 'opdracht', ref: opd.id }, { soort: 'toets', ref: toets.id }]), b = await maakLes('Verhaaltjes');
  let l = await maakLijn('Rekenen door het jaar', [{ titel: 'Optellen', weken: 3, doelen: [D], eigen: ['Legt een som uit aan een ander'] }, { titel: 'Toepassen', weken: 2 }], { voor: 'groep 3', eind: 'Je rekent tot 20.' });
  assert.equal(l.stand, 'concept');
  const erbij = goed(await als(juf, LES, { leerlijnId: l.id, blokId: l.opzet.blokken[0].id, klasCode: klas.code, moduleId: a.id }));
  assert.equal(erbij.overgeslagen, 1, 'de toets blijft bij de klas');
  const nog = goed(await als(juf, LES, { leerlijnId: l.id, blokId: l.opzet.blokken[0].id, klasCode: klas.code, moduleId: a.id }));
  assert.equal(nog.ongewijzigd, true); assert.equal(nog.leerlijn.lessen, 1, 'twee keer is een les');
  l = await zetLes(l, 1, b);
  assert.deepEqual(l.nakijken.punten, []);
  assert.ok(l.nakijken.kerndoelen.eisen.length); assert.equal(l.nakijken.eigen, 1);

  assert.equal((await kl(klasB, meester, START, { leerlijnId: l.id })).status, 404, 'een concept komt in geen klas');
  assert.equal((await als(juf, STAND, { leerlijnId: l.id, naar: 'vastgesteld', rev: l.rev })).status, 403, 'een docent stelt niet vast');
  assert.equal((await directie(STAND, { leerlijnId: l.id, naar: 'vastgesteld', rev: l.rev - 1 })).status, 409, 'de directie keurt wat zij zag');
  await stelVast(l);
  assert.equal(goed(await directie(STAND, { leerlijnId: l.id, naar: 'vastgesteld', rev: l.rev })).ongewijzigd, true);
  assert.equal(goed(await directie(F + 'journaal', { wat: 'leerlijn' })).rijen.length, 1);

  const s = goed(await kl(klasB, meester, START, { leerlijnId: l.id, start: '2099-01-05', volgorde: true }));
  assert.equal(s.nieuw, 2);
  assert.equal(goed(await kl(klasB, meester, START, { leerlijnId: l.id, start: '2099-01-05', volgorde: true })).ongewijzigd, true);
  const m = (await modules(klasB, meester)).filter(x => x.lijn);
  assert.deepEqual(m.map(x => [x.titel, x.zichtbaar, x.vanaf, x.lijn]), [['Sommen tot 20', false, '2099-01-05', 'Rekenen door het jaar'], ['Verhaaltjes', false, '2099-01-26', 'Rekenen door het jaar']]);
  assert.equal(m[1].na, m[0].id); assert.deepEqual(m[0].stukken.map(x => x.soort), ['uitleg', 'opdracht']);
  const o = goed(await kl(klasB, meester, 'opdracht/lijst')).opdrachten.find(x => x.id === m[0].stukken[1].ref);
  assert.equal(o.deadline, null); assert.equal(o.inzendingen.length, 0);

  assert.deepEqual((await mijn()).leerlijnen, [], 'van een concept ziet een leerling niets');
  goed(await kl(klasB, meester, 'module/zet', { moduleId: m[1].id, titel: m[1].titel, zichtbaar: true, stukken: m[1].stukken }));
  const zie = (await mijn()).leerlijnen[0];
  assert.deepEqual(zie.blokken.map(x => [x.titel, x.lessen.length, x.af]), [['Optellen', 0, false], ['Toepassen', 1, false]]);
  assert.ok(zie.blokken[0].leert.includes('Legt een som uit aan een ander'));
  goed(await post(F + 'module/stuk-af', Object.assign({ moduleId: m[1].id, stukId: m[1].stukken[0].id, af: true }, kind)));
  assert.deepEqual((await mijn()).leerlijnen[0].blokken.map(x => x.af), [false, true]);
  const stand = goed(await kl(klasB, meester, KLAS)).leerlijnen.find(x => x.id === l.id);
  assert.equal(stand.nieuw, 0); assert.equal(stand.blokken[1].inKlas[0].af, 1);
});

test('een nieuwe versie: de klas houdt de oude les, de nieuwe komt ernaast', async () => {
  const a = await maakLes('Klokkijken');
  let l = await stelVast(await zetLes(await maakLijn('Tijd', [{ titel: 'De klok' }]), 0, a));
  // de klas waar de les vandaan komt, krijgt geen tweede exemplaar
  const eigen = goed(await kl(klas, juf, START, { leerlijnId: l.id })); assert.equal(eigen.nieuw, 0); assert.match(eigen.uitleg, /al van deze klas/);
  goed(await kl(klasB, meester, START, { leerlijnId: l.id }));
  goed(await kl(klas, juf, 'module/zet', { moduleId: a.id, titel: a.titel, stukken: [uitleg('Nu met een tekening.')] }));
  const r = goed(await als(juf, LES, { leerlijnId: l.id, blokId: l.opzet.blokken[0].id, klasCode: klas.code, moduleId: a.id }));
  assert.equal(r.wat, 'vervangen'); assert.equal(r.leerlijn.lessen, 1); assert.equal(r.leerlijn.stand, 'gewijzigd');
  assert.equal(goed(await kl(klasB, meester, START, { leerlijnId: l.id })).ongewijzigd, true, 'tot de directie het vaststelt, verandert er niets');
  l = await stelVast(r.leerlijn); assert.equal(l.versie, 2); assert.equal(l.versies.length, 2);
  assert.equal(goed(await kl(klas, juf, KLAS)).leerlijnen.find(x => x.id === l.id).nieuw, 0, 'wie hem verbeterde, heeft hem al');
  const s = goed(await kl(klasB, meester, START, { leerlijnId: l.id })); assert.equal(s.nieuw, 1); assert.equal(s.vernieuwd, 1);
  const twee = goed(await kl(klasB, meester, KLAS)).leerlijnen.find(x => x.id === l.id).blokken[0].inKlas;
  assert.deepEqual(twee.map(x => x.eerdere), [true, false]);
  // een verbetering uit een klas die de les uit de leerlijn had
  const kopie = (await modules(klasB, meester)).find(x => x.id === twee[1].moduleId);
  goed(await kl(klasB, meester, 'module/zet', { moduleId: kopie.id, titel: kopie.titel, stukken: [uitleg('Van meester Sam.')] }));
  const b = goed(await als(meester, LES, { leerlijnId: l.id, blokId: l.opzet.blokken[0].id, klasCode: klasB.code, moduleId: kopie.id }));
  assert.equal(b.wat, 'vervangen'); assert.equal(b.leerlijn.lessen, 1, 'ook dan geen tweede les');
});

test('samen aan een leerlijn werken en hem nakijken', async () => {
  const l = await maakLijn('Taal', [{ titel: 'Een', doelen: [D] }, { titel: 'Twee' }]);
  assert.deepEqual(l.nakijken.punten.map(x => x.soort), ['geen-les', 'geen-les']);
  assert.equal((await directie(STAND, { leerlijnId: l.id, naar: 'vastgesteld', rev: l.rev })).status, 400, 'leeg stelt niemand vast');
  const vol = await zetLes(l, 0, await maakLes('Zonder doel'));
  assert.deepEqual(vol.nakijken.punten.map(x => x.soort), ['doel-zonder-les', 'geen-les']);
  const op = (extra) => Object.assign({ leerlijnId: l.id, rev: vol.rev, naam: 'Taal', blokken: vol.opzet.blokken }, extra);
  assert.equal(goed(await als(meester, ZET, op())).ongewijzigd, true);
  const om = goed(await als(meester, ZET, op({ blokken: vol.opzet.blokken.slice().reverse() }))).leerlijn;
  assert.deepEqual(om.opzet.blokken.map(x => [x.titel, x.lessen.length]), [['Twee', 0], ['Een', 1]]);
  assert.equal((await als(juf, ZET, op({ naam: 'Anders' }))).status, 409, 'wie een oude stand bewaart, veegt niets weg');
  const fout = async (blokken) => (await als(juf, ZET, op({ rev: om.rev, blokken }))).status;
  assert.equal(await fout([{ titel: 'X', lessen: ['bestaat-niet'] }]), 400);
  assert.equal(await fout([om.opzet.blokken[1], Object.assign({}, om.opzet.blokken[1], { id: '' })]), 400, 'dezelfde les twee keer');
  assert.equal(await fout([{ titel: '' }]), 400); assert.equal(await fout([{ titel: 'X', weken: 80 }]), 400); assert.equal(await fout([{ titel: 'X', doelen: ['constructor'] }]), 400);
  assert.equal((await als(meester, STAND, { leerlijnId: l.id, naar: 'weg' })).status, 403, 'een concept is van de maker');
  assert.equal(goed(await als(juf, STAND, { leerlijnId: l.id, naar: 'weg' })).weg, true);
  assert.equal(goed(await als(juf, STAND, { leerlijnId: l.id, naar: 'weg' })).weg, false);
  const dag = await kl(klasB, meester, START, { leerlijnId: l.id }); assert.equal(dag.status, 404);
});

test('gesloten: geen nieuwe klas, en wie bezig is houdt zijn lessen', async () => {
  const l = await stelVast(await zetLes(await maakLijn('Avondcursus', [{ titel: 'Start' }], { soort: 'cursus' }), 0, await maakLes('Welkom')));
  assert.equal((await kl(klasB, meester, START, { leerlijnId: l.id, start: '2099-02-31' })).status, 400, 'een dag die niet bestaat');
  assert.equal((await kl(klasB, meester, START, { leerlijnId: l.id, blokId: 'nee' })).status, 404);
  goed(await kl(klasB, meester, START, { leerlijnId: l.id, blokId: l.opzet.blokken[0].id }));
  assert.equal((await directie(STAND, { leerlijnId: l.id, naar: 'weg' })).status, 409);
  goed(await directie(STAND, { leerlijnId: l.id, naar: 'gesloten' }));
  assert.equal(goed(await directie(STAND, { leerlijnId: l.id, naar: 'gesloten' })).ongewijzigd, true);
  assert.equal((await kl(klas, juf, START, { leerlijnId: l.id })).status, 409);
  assert.ok((await modules(klasB, meester)).some(m => m.lijn === 'Avondcursus'));
  assert.equal(goed(await kl(klas, juf, KLAS)).leerlijnen.some(x => x.id === l.id), false);
  assert.equal(goed(await kl(klasB, meester, KLAS)).leerlijnen.find(x => x.id === l.id).gesloten, true);
  goed(await directie(STAND, { leerlijnId: l.id, naar: 'open' })); goed(await kl(klas, juf, START, { leerlijnId: l.id }));
});

test('wie er niet bij hoort, komt er niet bij', async () => {
  const m = await maakLes('Van ons'), l = await maakLijn('Van ons', [{ titel: 'Een' }]), les = { leerlijnId: l.id, blokId: l.opzet.blokken[0].id, klasCode: klas.code, moduleId: m.id };
  for (const [wie, s] of [[wachter, sch], [conc, sch], [buiten, sch]]) for (const [pad, body] of [[LIJST, {}], [OPEN, { leerlijnId: l.id }], [ZET, { naam: 'X' }], [STAND, { leerlijnId: l.id, naar: 'weg' }], [LES, les]])
    assert.equal((await als(wie, pad, body, s)).status, 403, pad);
  assert.equal((await als(buiten, OPEN, { leerlijnId: l.id }, vreemd)).status, 404);
  assert.equal((await als(meester, LES, les)).status, 403, 'niet uit de klas van een ander');
  assert.deepEqual(goed(await als(buiten, LIJST, {}, vreemd)).leerlijnen, []);
  assert.ok(goed(await als(meester, LIJST)).leerlijnen.some(x => x.id === l.id));
  assert.equal(goed(await als(meester, OPEN, { leerlijnId: l.id })).leerlijn.magWeg, false);
  assert.equal((await kl(klasB, juf, START, { leerlijnId: l.id })).status, 403);
});
