/* De eigen vragenbank en het invoeren van toetsvragen (SCHOOL.md par. 17).

   De bestanden hieronder zijn zelf gemaakt volgens de openbare opbouw van QTI
   en Moodle XML; er is geen echte export van een school gebruikt.
   Draai los: node --test test/schoolvragenbank.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./helper');
const { pak } = require('../server/kern/office/zip');
const { leesVragen } = require('../server/school/vraag-lezer');
const { isGoed, voorraadVoor, loot } = require('../server/school/vraag-regels');

const lees = (xml) => leesVragen(Buffer.from(xml));
const mist = (r) => Object.fromEntries(r.nietMee.map(x => [x.wat, x.aantal]));

const stof = (t, html) => `<material><mattext texttype="${html ? 'text/html' : 'text/plain'}">${t}</mattext></material>`;
const label = (id, t) => `<response_label ident="${id}">${stof(t)}</response_label>`;
const punt = (v, n = 100, extra = '') => `<respcondition><conditionvar>${v}${extra}</conditionvar><setvar action="Set" varname="SCORE">${n}</setvar></respcondition>`;
const keuze = (o = {}) => `<item ident="a"><presentation>${stof(o.vraag || '&lt;p&gt;Wat is &lt;b&gt;2 + 2&lt;/b&gt;?&lt;/p&gt;', true)}
  <response_lid ident="r" rcardinality="${o.soort || 'Single'}"><render_choice>${label('x', '3')}${label('y', '4')}</render_choice></response_lid></presentation>
  <resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE"/></outcomes>${o.punten || punt('<varequal respident="r">y</varequal>')}</resprocessing></item>`;
const qti12 = (items) => `<?xml version="1.0"?><questestinterop><assessment ident="t"><section ident="s">${items}</section></assessment></questestinterop>`;

test('QTI 1.2: keuze en kort antwoord komen mee, de rest staat in het verslag', () => {
  const kort = `<item ident="k"><presentation>${stof('Hoofdstad van Nederland?')}<response_str ident="r" rcardinality="Single"><render_fib><response_label ident="a"/></render_fib></response_str></presentation>
    <resprocessing>${punt('<varequal respident="r">Amsterdam</varequal><varequal respident="r">A\'dam</varequal>')}</resprocessing></item>`;
  const open = `<item ident="o"><presentation>${stof('Leg uit.')}<response_str ident="r"><render_fib/></response_str></presentation></item>`;
  const r = lees(qti12(keuze() + kort + open + keuze({ soort: 'Multiple' }) +
    keuze({ vraag: '&lt;img src="a.png"&gt; Wat zie je?' }) +
    keuze({ punten: punt('<varequal respident="r">y</varequal>') + punt('<varequal respident="r">x</varequal>', 50) }) +
    keuze({ punten: punt('<not><varequal respident="r">y</varequal></not>') })));
  assert.deepEqual(r.vragen, [
    { vraag: 'Wat is 2 + 2?', opties: ['3', '4'], antwoord: '4', ook: [] },
    { vraag: 'Hoofdstad van Nederland?', opties: null, antwoord: 'Amsterdam', ook: ['A\'dam'] }]);
  assert.deepEqual(mist(r), { 'Open vragen die een mens nakijkt': 1, 'Vragen met meer goede antwoorden, koppelen of ordenen': 1,
    'Vragen met een afbeelding, geluid of formule': 1, 'Vragen met een eigen puntentelling': 2 });
});

test('QTI 2 en 3 lezen hetzelfde, ook uit een pakket', () => {
  const twee = `<assessmentItem identifier="i" xmlns="x"><responseDeclaration identifier="R" cardinality="single" baseType="identifier"><correctResponse><value>B</value></correctResponse></responseDeclaration>
    <itemBody><p>Welke is <em>even</em>?</p><choiceInteraction responseIdentifier="R" maxChoices="1"><prompt>Kies er een.</prompt><simpleChoice identifier="A">3</simpleChoice><simpleChoice identifier="B">10<sup>2</sup></simpleChoice></choiceInteraction></itemBody></assessmentItem>`;
  const drie = twee.replace(/<(\/?)(assessmentItem|responseDeclaration|correctResponse|itemBody|choiceInteraction|simpleChoice|value|prompt)/g, (_, s, n) => '<' + s + 'qti-' + n.replace(/[A-Z]/g, c => '-' + c.toLowerCase()))
    .replace('responseIdentifier=', 'response-identifier=').replace('maxChoices', 'max-choices');
  const verwacht = { vraag: 'Welke is even?\nKies er een.', opties: ['3', '10^2'], antwoord: '10^2', ook: [] };
  assert.match(drie, /<qti-choice-interaction response-identifier/);
  assert.deepEqual(lees(twee).vragen, [verwacht]);
  assert.deepEqual(lees(drie).vragen, [verwacht]);
  const invul = `<assessmentItem identifier="j"><responseDeclaration identifier="R" cardinality="single" baseType="string"><correctResponse><value>vier</value></correctResponse>
    <mapping><mapEntry mapKey="vier" mappedValue="1"/><mapEntry mapKey="4" mappedValue="1"/><mapEntry mapKey="5" mappedValue="0"/></mapping></responseDeclaration>
    <itemBody><p>2 + 2 = <textEntryInteraction responseIdentifier="R"/> samen</p></itemBody></assessmentItem>`;
  const r = leesVragen(pak({ 'imsmanifest.xml': '<manifest/>', 'a.xml': twee, 'b.xml': invul, 'c.xml': '<assessmentTest/>', 'd.xml': '<kapot' }));
  assert.deepEqual(r.vragen, [verwacht, { vraag: '2 + 2 = ___ samen', opties: null, antwoord: 'vier', ook: ['4'] }]);
  assert.deepEqual(mist(r), { 'Beschadigde bestanden in het pakket': 1 });
});

test('Moodle XML: vier soorten mee, foutmarge en sterretje niet', () => {
  const v = (soort, vraag, antw, extra = '') => `<question type="${soort}"><questiontext format="html"><text><![CDATA[<p>${vraag}</p>]]></text></questiontext>${extra}${antw}</question>`;
  const a = (deel, t, extra = '') => `<answer fraction="${deel}" format="moodle_auto_format"><text>${t}</text>${extra}</answer>`;
  const r = lees('<quiz><question type="category"><category><text>x</text></category></question>' +
    v('multichoice', 'Kies', a(0, 'een') + a(100, 'twee'), '<single>true</single>') + v('truefalse', 'Klopt dit?', a(0, 'true') + a(100, 'false')) +
    v('shortanswer', 'Kort', a(100, 'ja') + a(100, 'jawel') + a(0, 'nee')) + v('numerical', '6 x 7', a(100, '42', '<tolerance>0</tolerance>')) +
    v('numerical', 'pi', a(100, '3.14', '<tolerance>0.01</tolerance>')) + v('shortanswer', 'Ster', a(100, 'ja*')) +
    v('multichoice', 'Twee goed', a(50, 'a') + a(50, 'b'), '<single>false</single>') + v('matching', 'Koppel', '') + '</quiz>');
  assert.deepEqual(r.vragen.map(x => [x.vraag, x.opties, x.antwoord, x.ook]), [['Kies', ['een', 'twee'], 'twee', []], ['Klopt dit?', ['Waar', 'Niet waar'], 'Niet waar', []],
    ['Kort', null, 'ja', ['jawel']], ['6 x 7', null, '42', []]]);
  assert.deepEqual(mist(r), { 'Vragen met een foutmarge': 1, 'Vragen met een eigen puntentelling': 1, 'Vragen met meer goede antwoorden, koppelen of ordenen': 2 });
});

test('wat hier niet hoort, wordt geweigerd met een reden', () => {
  const weiger = (buf, zin) => assert.throws(() => leesVragen(Buffer.from(buf)), e => e.invoerFout === true && zin.test(e.message));
  weiger([0x1f, 0x8b, 8, 0], /Moodle/);
  weiger(pak({ 'moodle_backup.xml': '<x/>' }), /leerlingen/);
  weiger('<assessmentResult><itemResult/></assessmentResult>', /uitslagen van leerlingen/);
  weiger('<!DOCTYPE x [<!ENTITY a "b">]><quiz/>', /veiligheid/);
  weiger('<html></html>', /geen toetsvragen/);
  weiger(qti12(keuze().repeat(201)), /201 vragen/);
});

test('de bank: letterlijk bij keuzes, soepel bij typen, en eerlijk over tekort', () => {
  assert.ok(isGoed({ eigen: 'x', opties: ['amsterdam', 'Amsterdam'], a: 'Amsterdam' }, 'Amsterdam'));
  assert.ok(!isGoed({ eigen: 'x', opties: ['amsterdam', 'Amsterdam'], a: 'Amsterdam' }, 'amsterdam'));
  assert.ok(isGoed({ eigen: 'x', opties: null, a: 'Vier', ook: ['4'] }, ' vier '));
  assert.ok(isGoed({ eigen: 'x', opties: null, a: 'Vier', ook: ['4'] }, '4'));
  assert.ok(!isGoed({ a: 'Vier' }, undefined));
  const bank = Array.from({ length: 6 }, (_, i) => ({ id: 'q' + i, doel: 'd', v: 'v' + i, a: 'a', opties: null, ook: [], gebruik: i ? null : { grond: 'licentie', houder: 'X', tot: '2026-01-01' } }));
  assert.deepEqual(voorraadVoor(bank, ['d'], () => 6, '2026-02-01'), { tekort: [{ doel: 'd', zijn: 5, nodig: 6 }] });
  const { voorraad } = voorraadVoor(bank, ['d'], () => 5, '2026-02-01');
  const rij = loot(voorraad, bank, 'd', 5, '2026-02-01');
  assert.equal(new Set(rij.map(q => q.eigen)).size, 5, 'geen vraag twee keer');
  bank[1].gebruik = { grond: 'eigen-werk', houder: 'X', ingetrokken: true };
  assert.equal(loot(voorraad, bank, 'd', 5, '2026-02-01'), null, 'ingetrokken recht telt ook voor een klaarstaande toets');
  assert.equal(loot(voorraad, [], 'd', 5, '2026-02-01').length, 5, 'een verwijderde vraag blijft in de toets');
});

test('van bestand naar bank, naar toets, naar cijfer', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vraagbank-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, tok) => { const r = await post(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  const F = '/api/foundation', DOEL = 'rekenen.g3.optellen-tot-20';
  try {
    const kantoor = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const s = await goed(F + '/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
    await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
    const p = await goed(F + '/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf Vos', rol: 'leraar' });
    await goed(F + '/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    const klas = await goed(F + '/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
    const wie = { klasCode: klas.code, personeelToken: p.personeelToken };
    const g = await goed(F + '/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
    const kind = (await goed(F + '/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind', geboortedatum: '2018-03-04' })).profiel;
    const token = (await goed(F + '/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
    await goed(F + '/school/koppel', { code: g.code, token: g.token, klasCode: klas.code, profielId: kind.id });
    await goed(F + '/school/uitnodiging/antwoord', { code: g.code, token, klasCode: klas.code, akkoord: true });
    const ik = { code: g.code, token, klasCode: klas.code }, sleutel = g.code + ':' + kind.id;
    const lijst = async () => (await goed('/api/foundation/school/vraag/lijst', wie)).vragen;

    const dataUrl = 'data:text/xml;base64,' + Buffer.from(qti12(keuze({ vraag: 'Is 1 &amp;lt; 2? Kies 4.' }))).toString('base64');
    assert.equal((await post('/api/foundation/school/vraag/lees', { klasCode: klas.code, personeelToken: 'fout', dataUrl })).status, 403);
    assert.equal((await post('/api/foundation/school/vraag/lees', Object.assign({ dataUrl: 'x' }, wie))).status, 400);
    const v = await goed('/api/foundation/school/vraag/lees', Object.assign({ dataUrl }, wie));
    assert.equal(v.vragen[0].vraag, 'Is 1 ‹ 2? Kies 4.');
    assert.deepEqual(await lijst(), [], 'lezen bewaart niets');

    const bewaar = (body) => post('/api/foundation/school/vraag/bewaar', Object.assign({}, wie, body));
    const vraag = { doel: DOEL, vraag: 'Hoeveel is 2 + 2?', antwoord: '4' }, gebruik = { grond: 'open-licentie', houder: 'Stichting Les' };
    assert.equal((await bewaar({ vragen: [vraag], personeelToken: 'fout' })).status, 403);
    for (const fout of [{}, { vragen: [Object.assign({}, vraag, { doel: 'x' })] }, { vragen: [Object.assign({}, vraag, { antwoord: '' })] }, { vragen: [Object.assign({}, vraag, { vraag: '' })] },
      { vragen: [Object.assign({}, vraag, { opties: ['3', '5'] })] }, { vragen: [Object.assign({}, vraag, { opties: ['4', '4'] })] }, { vragen: [Object.assign({}, vraag, { opties: ['4'] })] },
      { vragen: [Object.assign({}, vraag, { doel: 'taal.g5.gesprek' })] }, { vragen: [vraag], ingevoerd: true }, { vragen: [vraag], gebruik: { grond: 'licentie', houder: 'X' } }, { vragen: [vraag, {}] }])
      assert.equal((await bewaar(fout)).status, 400, JSON.stringify(fout));
    assert.equal((await bewaar({ vraagId: 'weg', vragen: [vraag] })).status, 404);
    assert.deepEqual(await lijst(), [], 'alles of niets');
    const mee = { ingevoerd: true, gebruik, vragen: [Object.assign({ doel: DOEL }, v.vragen[0])] };
    assert.equal((await bewaar(mee)).status, 200);
    assert.equal((await bewaar(mee)).status, 200);
    assert.equal((await lijst()).length, 1, 'een dubbeltik geeft geen tweede');
    assert.equal((await lijst())[0].gebruik.houder, 'Stichting Les');

    const nogEens = await bewaar({ gebruik, vragen: mee.vragen.concat({ doel: DOEL, vraag: 'Tel 1 en 1 op', antwoord: '2' }) });
    assert.deepEqual([nogEens.body.bewaard, nogEens.body.alAanwezig], [1, 1], 'dezelfde vraag komt er geen tweede keer in');
    await goed('/api/foundation/school/vraag/weg', Object.assign({ vraagId: (await lijst()).find(q => q.vraag.startsWith('Tel')).id }, wie));

    const maak = (body) => post('/api/foundation/school/toets/maak', Object.assign({ soort: 'so', doelen: [DOEL], bron: 'bank', perDoel: 2, pogingen: 5 }, wie, body));
    const krap = await maak();
    assert.equal(krap.status, 400); assert.match(krap.body.error, /te weinig eigen vragen.*1 van 2/);
    await bewaar({ vragen: [Object.assign({ ook: ['vier'] }, vraag)] });
    const keur = await goed('/api/foundation/school/toets/keuring', Object.assign({ doelen: [DOEL], bron: 'bank', perDoel: 3 }, wie));
    assert.equal(keur.perDoel[0].vorm, 'gemengd');
    assert.ok(keur.opmerkingen.some(o => /staan 2 bruikbare/.test(o.wat)));
    const t = (await maak()).body.toets;
    assert.equal(t.vragen, 2);

    // een verbeterde vraag verandert de klaarstaande toets niet
    const eigen = (await lijst()).find(q => !q.opties);
    assert.equal((await bewaar({ vraagId: eigen.id, vragen: [vraag, vraag] })).status, 400);
    const drie = { vraagId: eigen.id, vragen: [{ doel: DOEL, vraag: 'Hoeveel is 3 + 3?', antwoord: '6' }] };
    for (const b of [drie, { vraagId: eigen.id, vragen: [vraag] }, drie]) assert.equal((await bewaar(b)).status, 200);
    assert.equal((await lijst()).find(q => q.id === eigen.id).antwoord, '6', 'heen, terug en weer heen is geen dubbeltik');
    assert.equal((await lijst()).length, 2);

    const maakToets = async () => {
      let r = await goed('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik));
      const gezien = [];
      while (!r.klaar) {
        gezien.push(r.vraag);
        assert.ok(!('antwoord' in r) && !('goed' in r));
        r = await goed('/api/foundation/school/toets/antwoord', Object.assign({ toetsId: t.id, antwoord: r.opties ? '4' : 'VIER' }, ik));
      }
      return { gezien, r };
    };
    const een = await maakToets();
    assert.deepEqual(een.gezien.sort(), ['Hoeveel is 2 + 2?', 'Is 1 ‹ 2? Kies 4.']);
    assert.equal(een.r.aantalGoed, 2);
    const overzicht = await post('/api/foundation/school/toets/lijst', wie);
    assert.ok(!JSON.stringify(overzicht.body).includes('voorraad'));
    assert.ok(!JSON.stringify((await goed('/api/foundation/school/toets/voor-mij', ik))).includes('Kies 4'));

    // het recht op de ingevoerde vraag vervalt: geen nieuwe poging, en de oude uitslag blijft
    const extern = (await lijst()).find(q => q.opties);
    await bewaar({ vraagId: extern.id, gebruik: Object.assign({ ingetrokken: true }, gebruik), vragen: [extern] });
    assert.ok((await lijst()).find(q => q.id === extern.id).dicht);
    const dicht = await post('/api/foundation/school/toets/start', Object.assign({ toetsId: t.id }, ik));
    assert.equal(dicht.status, 409); assert.match(dicht.body.error, /gebruiksrecht/);
    const c = await goed('/api/foundation/school/toets/cijfer', Object.assign({ toetsId: t.id, leerling: sleutel }, wie));
    assert.equal(c.cijfer.cijfer, 10);

    const mo = (await maak({ soort: 'mo', perDoel: 1 })).body.toets;
    assert.equal((await goed('/api/foundation/school/toets/mo', Object.assign({ toetsId: mo.id, leerling: sleutel }, wie))).vragen[0].a, '6');
    assert.equal((await goed('/api/foundation/school/vraag/weg', Object.assign({ vraagId: eigen.id }, wie))).weg, true);
    assert.equal((await goed('/api/foundation/school/vraag/weg', Object.assign({ vraagId: eigen.id }, wie))).ok, true);
    assert.equal((await post('/api/foundation/school/vraag/weg', { klasCode: klas.code, personeelToken: 'fout', vraagId: extern.id })).status, 403);
    assert.equal((await lijst()).length, 1);
  } finally { try { child.kill('SIGKILL'); } catch (e) {} fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('de toetsmatrijs: elk leerdoel zijn eigen aantal, in de vragen, de keuring, de spiegel en het bewijs', () => {
  const vw = require('../server/kern/toetsvoorwaarden');
  const { DOELEN } = require('../server/kern/leerstof');
  const A = 'rekenen.g3.optellen-tot-20', B = 'rekenen.g3.aftrekken-tot-20';
  assert.deepEqual(vw.leesAantallen({ [A]: 99, [B]: 0, vreemd: 3, __proto__: { x: 1 } }, [A, B]), { aantallen: { [A]: 10, [B]: 1 } });
  for (const leeg of [undefined, null, [], 'x', {}, { vreemd: 2 }]) assert.deepEqual(vw.leesAantallen(leeg, [A, B]), {});
  const t = { doelen: [A, B], perDoel: 3, aantallen: { [A]: 5 }, soort: 'so', naam: 'T' };
  assert.equal(vw.totaalVan(t), 8, 'wat niet genoemd is, krijgt het gewone aantal');
  assert.equal(vw.totaalVan({ doelen: [A, B], perDoel: 3 }), 6, 'een oude toets verandert niet');

  const { maakWerk } = require('../server/school/toets-vragen')({ nu: () => '2026-02-01T10:00:00.000Z' });
  const w = maakWerk({}, t);
  assert.deepEqual([A, B].map(d => w.vragen.filter(v => v.doel === d).length), [5, 3]);

  const { keur } = require('../server/kern/toetsbouw');
  const k = keur([DOELEN[A], DOELEN[B]], 3, {}, { aantallen: { [A]: 1, [B]: 6 } });
  assert.equal(k.aantalVragen, 7);
  assert.deepEqual(k.perDoel.map(p => [p.vragen, /genoeg/.test(p.meet)]), [[1, false], [6, true]]);

  const { spiegel } = require('../server/kern/toetsspiegel');
  const werken = Array.from({ length: 5 }, () => ({ klaar: true, goed: 8, vragen: w.vragen, perDoel: { [A]: 5, [B]: 3 } }));
  assert.deepEqual(spiegel(t, werken, DOELEN).perDoel.map(p => p.goedDeel), [1, 1]);

  const gaf = [];
  const bewijs = require('../server/school/toets-bewijs')({ rtfHandle: () => 'h', onderwijs: () => ({ doelBehaald: (h, x) => { gaf.push(x.bewijs.detail); return { ok: true }; } }) }, { so: 'SO' });
  assert.equal(bewijs({ leerlingen: [{ sleutel: 's', gezinCode: 'G', profielId: 'p' }] }, 's', t, { perDoel: { [A]: 2, [B]: 2 } }, 'juf'), 1, 'twee van vijf is te weinig, twee van drie niet');
  assert.match(gaf[0], /2 van 3 goed/);
});

test('de vragenbank van de school: delen, gebruiken, overnemen en terughalen', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schoolbank-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, tok) => { const r = await post(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  const F = '/api/foundation', DOEL = 'rekenen.g3.optellen-tot-20';
  try {
    const kantoor = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const school = async (naam) => {
      const s = await goed(F + '/school/school/maak', { naam, plaats: 'Zwolle' });
      await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
      return s;
    };
    const leraar = async (s, naam) => {
      const p = await goed(F + '/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam, rol: 'leraar' });
      await goed(F + '/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
      const k = await goed(F + '/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: 'Klas ' + naam, trap: 'po', fase: 'po-g3' });
      return { klasCode: k.code, personeelToken: p.personeelToken };
    };
    const linde = await school('De Linde'), eik = await school('De Eik');
    const a = await leraar(linde, 'Vos'), b = await leraar(linde, 'Bos'), c = await leraar(eik, 'Mos');
    const lijst = (wie) => goed('/api/foundation/school/vraag/lijst', Object.assign({ doel: DOEL }, wie));
    const deel = (wie, vraagIds, gedeeld) => post('/api/foundation/school/vraag/deel', Object.assign({ vraagIds, gedeeld }, wie));
    const bewaar = (wie, x) => post('/api/foundation/school/vraag/bewaar', Object.assign({}, wie, x));
    const maak = (wie, bron) => post('/api/foundation/school/toets/maak', Object.assign({ soort: 'so', naam: 'Proef', bron, doelen: [DOEL], perDoel: 2, minuten: 10 }, wie));

    const licentie = { grond: 'licentie', houder: 'Uitgeverij', tot: '2099-01-01' };
    await bewaar(a, { vragen: [{ doel: DOEL, vraag: 'Een?', antwoord: '1' }] });
    await bewaar(a, { ingevoerd: true, gebruik: licentie, vragen: [{ doel: DOEL, vraag: 'Twee?', antwoord: '2' }] });
    const ids = (await lijst(a)).vragen.map(v => v.id);
    assert.equal((await maak(b, 'school')).status, 400, 'nog niets gedeeld');

    assert.equal((await deel(b, ids, true)).status, 404, 'de vragen van een andere klas zijn onzichtbaar tot ze gedeeld zijn');
    assert.equal((await deel(a, ids)).status, 400);
    assert.equal((await deel(a, ids, true)).body.verplaatst, 2);
    assert.equal((await deel(a, ids, true)).body.verplaatst, 0);
    const bij = await lijst(b);
    assert.deepEqual([bij.vragen.length, bij.school[0].aantal, bij.schoolVragen.length], [0, 2, 2]);
    assert.ok(bij.schoolVragen.every(v => v.mag === false && /Vos/.test(v.van)));
    assert.deepEqual((await lijst(c)).school, [], 'een andere school ziet niets');
    assert.equal((await deel(c, ids, false)).status, 404);

    // gebruiken mag, wijzigen, terughalen en verwijderen niet
    assert.equal((await maak(b, 'bank')).status, 400);
    const keur = await goed('/api/foundation/school/toets/keuring', Object.assign({ bron: 'school', doelen: [DOEL], perDoel: 2 }, b));
    assert.ok(!keur.opmerkingen.some(o => /bruikbare vragen/.test(o.wat)));
    const toets = (await maak(b, 'school')).body.toets;
    assert.equal(toets.vragen, 2);
    assert.equal((await bewaar(b, { vraagId: ids[0], vragen: [{ doel: DOEL, vraag: 'Anders?', antwoord: '9' }] })).status, 403);
    assert.equal((await deel(b, ids, false)).status, 403);
    assert.equal((await post('/api/foundation/school/vraag/weg', Object.assign({ vraagId: ids[0] }, b))).status, 403);

    // overnemen neemt het gebruiksrecht mee; dezelfde vraag telt niet dubbel
    assert.equal((await bewaar(b, { overgenomenVan: ids[1], vragen: [{ doel: DOEL, vraag: 'Twee?', antwoord: '2' }] })).status, 200);
    assert.equal((await lijst(b)).vragen[0].gebruik.houder, 'Uitgeverij');
    assert.equal((await maak(b, 'school')).status, 200);
    assert.equal((await post('/api/foundation/school/toets/maak', Object.assign({ soort: 'so', naam: 'P', bron: 'school', doelen: [DOEL], perDoel: 3, minuten: 10 }, b))).status, 400);
    assert.equal((await bewaar(b, { overgenomenVan: 'weg', vragen: [{ doel: DOEL, vraag: 'X?', antwoord: '2' }] })).status, 404);

    // de klas van herkomst trekt het recht in: ook de klaarstaande toets van de collega stopt
    const mo = { toetsId: (await post('/api/foundation/school/toets/maak', Object.assign({ soort: 'mo', naam: 'M', bron: 'school', doelen: [DOEL], perDoel: 2 }, b))).body.toets.id };
    assert.ok(mo.toetsId);
    assert.equal((await bewaar(a, { vraagId: ids[0], gebruik: { grond: 'eigen-werk', houder: 'Vos', ingetrokken: true }, vragen: [{ doel: DOEL, vraag: 'Een?', antwoord: '1' }] })).status, 200);
    assert.ok((await lijst(b)).schoolVragen.find(v => v.id === ids[0]).dicht);

    // terughalen door de klas van herkomst; de directie mag bij elke gedeelde vraag
    assert.equal((await deel(a, [ids[0]], false)).body.verplaatst, 1);
    assert.equal((await lijst(b)).school[0].aantal, 1);
    assert.ok(!('klas' in (await lijst(a)).vragen[0]) && (await lijst(a)).vragen.length === 1);
    const directie = { klasCode: b.klasCode, beheerToken: linde.beheerToken };
    assert.equal((await lijst(directie)).schoolVragen[0].mag, true);
    assert.equal((await post('/api/foundation/school/vraag/weg', Object.assign({ vraagId: ids[1] }, directie))).body.weg, true);
    assert.deepEqual((await lijst(a)).school, []);
  } finally { try { child.kill('SIGKILL'); } catch (e) {} fs.rmSync(TMP, { recursive: true, force: true }); }
});

test('een klaarstaande toets volgt het gebruiksrecht, ook als de vraag naar de school verhuist', () => {
  const DOEL = 'rekenen.g3.optellen-tot-20';
  const s = { code: 'S1', vragenbank: [] }, k = { code: 'K1', schoolCode: 'S1', vragenbank: [{ id: 'q', doel: DOEL, v: 'Een?', a: '1', opties: null, ook: [], gebruik: null }] };
  const sctx = { nu: () => '2026-02-01T10:00:00.000Z', S: () => ({ S1: s }), eigenVeld: (o, x) => o[x] };
  const { maakWerk, voorraadUit } = require('../server/school/toets-vragen')(sctx);
  const t = { doelen: [DOEL], perDoel: 1 };
  Object.assign(t, voorraadUit(k, 'bank', t));
  s.vragenbank.push(k.vragenbank.pop());
  assert.equal(maakWerk(k, t).vragen.length, 1);
  s.vragenbank[0].gebruik = { grond: 'licentie', houder: 'X', tot: '2026-01-01' };
  assert.equal(maakWerk(k, t), null);
});
