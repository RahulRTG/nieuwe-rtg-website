/* Bestaand lesmateriaal invoeren (SCHOOL.md par. 17). Een bestand van buiten
   wordt een voorstel, en pas met een gebruiksrecht een concept in de klas.

   De pakketten hieronder zijn zelf gemaakt volgens de openbare opbouw van
   Common Cartridge; er is geen echte export van een school gebruikt. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('node:vm');
const { startServer } = require('./helper');
const { pak, lees } = require('../server/kern/office/zip');
const { htmlNaarDocx } = require('../server/kern/office/docx-schrijf');
const { leesBestand, knip } = require('../server/school/invoer-lezer');
const { boom, htmlTekst } = require('../server/school/invoer-xml');

const bron = (id, type, href) => `<resource identifier="${id}" type="${type}" href="${href}"><file href="${href}"/></resource>`;
const cursus = (extra = {}, bronnen = '') => pak(Object.assign({
  'imsmanifest.xml': `<?xml version="1.0"?><manifest xmlns:lomimscc="x"><metadata><schema>IMS Common Cartridge</schema>
    <lomimscc:lom><lomimscc:general><lomimscc:title><lomimscc:string>Rekenen groep 5</lomimscc:string></lomimscc:title></lomimscc:general>
    <lomimscc:rights><lomimscc:copyrightAndOtherRestrictions><lomimscc:value>yes</lomimscc:value></lomimscc:copyrightAndOtherRestrictions>
    <lomimscc:description><lomimscc:string>CC BY &amp; naam noemen</lomimscc:string></lomimscc:description></lomimscc:rights></lomimscc:lom></metadata>
    <organizations><organization><item identifier="root"><item identifier="m1"><title>Week 1: breuken</title>
      <item identifierref="R1"><title>Wat is een breuk?</title></item><item identifierref="R2"><title>Filmpje</title></item>
      <item identifierref="R3"><title>Toets week 1</title></item><item identifierref="R4"><title>Praat mee</title></item>
      <item identifierref="R5"><title>Werkblad</title></item><item identifierref="R6"><title>Oude link</title></item></item></item></organization></organizations>
    <resources>${bron('R1', 'webcontent', 'wiki/breuk%201.html')}${bron('R2', 'imswl_xmlv1p1', 'link.xml')}${bron('R3', 'imsqti_xmlv1p2/imscc_xmlv1p1/assessment', 'qti.xml')}
      ${bron('R4', 'imsdt_xmlv1p1', 'praat.xml')}${bron('R5', 'webcontent', 'blad.pdf')}${bron('R6', 'imswl_xmlv1p1', 'oud.xml')}
      ${bron('R7', 'webcontent', 'wiki/vergeten.html')}${bronnen}</resources></manifest>`,
  'wiki/breuk 1.html': '<html><head><title>x</title></head><body><h2>De helft</h2><p>Een <b>halve</b> is &frac12;, en 3 &lt; 5.</p><ul><li>2<sup>3</sup></li></ul>' +
    '<script>alert("weg")</script><img src="a.png" alt="een taart"><math><mi>x</mi></math></body></html>',
  'link.xml': '<webLink><title>Film</title><url href="https://voorbeeld.nl/film"/></webLink>',
  'oud.xml': '<webLink><title>Oud</title><url href="http://voorbeeld.nl/oud"/></webLink>',
  'qti.xml': '<questestinterop/>', 'praat.xml': '<topic/>', 'wiki/vergeten.html': '<p>Los</p>'
}, extra));
const aantal = (r, wat) => (r.nietMee.find(x => x.wat.startsWith(wat)) || { aantal: 0 }).aantal;

test('een cursuspakket wordt een module, en alles wat niet meekomt staat in het verslag', () => {
  const r = leesBestand(cursus(), 'x.imscc');
  assert.deepEqual(r.modules.map(m => m.titel), ['Week 1: breuken']);
  const [pagina, link] = r.modules[0].stukken;
  assert.equal(r.modules[0].stukken.length, 2);
  assert.deepEqual(link, { soort: 'link', titel: 'Filmpje', url: 'https://voorbeeld.nl/film' });
  assert.equal(pagina.titel, 'Wat is een breuk?');
  assert.equal(pagina.tekst, 'De helft\n\nEen halve is ½, en 3 < 5.\n\n• 2^3\n\n[afbeelding: een taart] [formule]');
  for (const [wat, n] of [['Toetsen', 1], ['Discussies', 1], ['Losse bestanden', 1], ['Links zonder', 1], ['Pagina\'s buiten', 1], ['Afbeeldingen', 1], ['Formules', 1]])
    assert.equal(aantal(r, wat), n, wat);
  assert.match(r.rechten, /CC BY & naam noemen Er rusten rechten/);
});

test('Word wordt geknipt op de koppen, zonder verwijderde tekst', () => {
  const eigen = leesBestand(htmlNaarDocx({ titel: 'Les', html: '<h1>Een</h1><p>Eerste.</p><h2>Diep</h2><p>Meer.</p><h1>Twee</h1><p>Tweede.</p>' }).buffer, 'Les 3.docx');
  assert.equal(eigen.modules[0].titel, 'Les 3');
  assert.deepEqual(eigen.modules[0].stukken.map(s => [s.titel, s.tekst]), [['Een', 'Eerste.\n\nDiep\nMeer.'], ['Twee', 'Tweede.']]);
  const p = (t, stijl) => `<w:p>${stijl ? `<w:pPr><w:pStyle w:val="${stijl}"/></w:pPr>` : ''}${t}</w:p>`, r = (t, pr = '') => `<w:r>${pr}<w:t>${t}</w:t></w:r>`;
  const word = (lijf) => leesBestand(pak({ 'word/document.xml': `<w:document><w:body>${lijf}</w:body></w:document>`,
    'word/styles.xml': '<w:styles><w:style w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style></w:styles>' }), 'a.docx');
  const w = word(p(r('Vooraf')) + p(r('Kop'), 'berschrift1') + p(r('10') + r('2', '<w:rPr><w:vertAlign w:val="superscript"/></w:rPr>') +
    '<w:del><w:r><w:delText>geheim</w:delText></w:r></w:del><m:oMath><m:r><m:t>12</m:t></m:r></m:oMath>') +
    '<w:tbl><w:tr><w:tc>' + p(r('a')) + p(r('b')) + '</w:tc><w:tc>' + p(r('c')) + '</w:tc></w:tr></w:tbl>');
  assert.deepEqual(w.modules[0].stukken.map(s => [s.titel, s.tekst]), [['Inleiding', 'Vooraf'], ['Kop', '10^2 [formule]\na b | c']]);
  assert.equal(aantal(w, 'Formules'), 1);
});

test('lange tekst en veel stukken worden verdeeld en nooit weggegooid', () => {
  const lang = Array.from({ length: 3000 }, (_, i) => 'woord' + i).join(' ');
  assert.ok(knip(lang).every(s => s.length <= 8000));
  assert.equal(knip(lang).join(' '), lang);
  const n = 45, items = Array.from({ length: n }, (_, i) => `<item identifierref="P${i}"><title>P${i}</title></item>`).join('');
  const delen = { 'imsmanifest.xml': `<manifest><organizations><organization><item>${items}</item></organization></organizations><resources>${Array.from({ length: n }, (_, i) => bron('P' + i, 'webcontent', i + '.html')).join('')}</resources></manifest>` };
  for (let i = 0; i < n; i++) delen[i + '.html'] = '<p>Tekst ' + i + '</p>';
  const r = leesBestand(pak(delen), 'x.zip');
  assert.deepEqual(r.modules.map(m => m.stukken.length), [20, 20, 5]);
  assert.match(r.modules[1].titel, /\(deel 2\)$/);
});

test('wat wij niet lezen, wordt geweigerd met een reden', () => {
  const weiger = (buf, zin) => assert.throws(() => leesBestand(buf, 'x'), e => e.invoerFout === true && zin.test(e.message));
  weiger(Buffer.from([0x1f, 0x8b, 8, 0, 0]), /Moodle/);
  weiger(pak({ 'moodle_backup.xml': '<x/>' }), /gegevens van leerlingen/);
  weiger(pak({ 'los.txt': 'x' }), /geen Word-bestand/);
  weiger(Buffer.from('gewoon een zin die geen zip-bestand is'), /geen zip/);
  weiger(cursus({}, bron('B', 'resource/x-bb-document', 'res1.dat')), /Blackboard/);
  weiger(cursus({}, '<resource identifier="S" type="webcontent" adlcp:scormType="sco" href="s.html"/>'), /SCORM/);
  weiger(cursus({ 'imsmanifest.xml': '<!DOCTYPE a [<!ENTITY b "c">]><manifest>&b;</manifest>' }), /veiligheidsredenen/);
  weiger(cursus({ 'imsmanifest.xml': '<manifest><resources></manifest>' }), /beschadigd/);
  weiger(pak({ 'imsmanifest.xml': '<manifest/>' }), /geen tekst of link/);
});

test('een vijandig bestand legt de server niet stil', () => {
  const t = Date.now();
  assert.throws(() => boom('<a>'.repeat(200000)), /ingewikkeld/);
  assert.throws(() => boom('<a ' + 'x'.repeat(2e6)), /beschadigd/);
  for (const s of ['<', '<script>', '<!--']) htmlTekst(s.repeat(1e6 / s.length));
  for (const s of ['<a href="', '<svg', '<img alt=', '<a ']) assert.throws(() => htmlTekst(s.repeat(4e6 / s.length)), /beschadigd/);
  assert.equal(htmlTekst('<p>a <b c</p>').tekst, 'a');
  htmlTekst(' \n'.repeat(500000));
  assert.ok(Date.now() - t < 5000, 'duurde ' + (Date.now() - t) + ' ms');
  const p = boom('<__proto__ constructor="x"/>');
  assert.equal(p.kind[0].naam, '__proto__');
  assert.equal({}.constructor, Object);
});

test('de browser stuurt alleen de tekstdelen, en de server leest er hetzelfde uit', async () => {
  const w = { window: {}, Blob, DataView, Uint8Array, ArrayBuffer, TextDecoder, Error, Math };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/apps/schoolpartner/invoer-pakket.js'), 'utf8'), w);
  const { licht } = w.window.SPart.invoerPakket;
  const beeld = require('node:crypto').randomBytes(6 * 1024 * 1024);
  const heel = cursus({ 'web_resources/film.mp4': beeld, 'blad.pdf': beeld.subarray(0, 1000) });
  const klein = Buffer.from(await (await licht(new Blob([heel]))).arrayBuffer());
  assert.ok(klein.length < 10000 && heel.length > 6e6);
  assert.ok(!Object.keys(lees(klein)).some(k => /mp4|pdf/.test(k)));
  assert.deepEqual(leesBestand(klein, 'x'), leesBestand(cursus(), 'x'));
  await assert.rejects(licht(new Blob(['geen zip'])), /geen leesbaar/);
  await assert.rejects(licht(new Blob([Buffer.from([0x1f, 0x8b, 8, 0])])), /Moodle/);
});

test('van bestand naar concept, naar de klas, en weer dicht als het recht vervalt', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-invoer-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, tok) => { const r = await post(pad, body, tok); assert.equal(r.status, 200, pad + ' ' + JSON.stringify(r.body)); return r.body; };
  const F = '/api/foundation';
  try {
    const kantoor = (await goed('/api/office/login', { code: 'RTG-OFFICE' })).token;
    const s = await goed(F + '/school/school/maak', { naam: 'De Linde', plaats: 'Zwolle' });
    await goed('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
    const p = await goed(F + '/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf Vos', rol: 'leraar' });
    await goed(F + '/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: p.personeelId, akkoord: true });
    const klas = await goed(F + '/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: p.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
    const wie = { klasCode: klas.code, personeelToken: p.personeelToken };
    const modules = async () => (await goed('/api/foundation/school/module/lijst', wie)).modules;
    const dataUrl = 'data:application/zip;base64,' + cursus().toString('base64');

    assert.equal((await post('/api/foundation/school/invoer/lees', { klasCode: klas.code, personeelToken: 'fout', dataUrl })).status, 403);
    assert.equal((await post('/api/foundation/school/invoer/lees', Object.assign({ dataUrl: 'data:x' }, wie))).status, 400);
    const kapot = await post('/api/foundation/school/invoer/lees', Object.assign({ dataUrl: 'data:application/zip;base64,' + pak({ a: 'b' }).toString('base64') }, wie));
    assert.equal(kapot.status, 400); assert.match(kapot.body.error, /geen Word-bestand/);
    const v = await goed('/api/foundation/school/invoer/lees', Object.assign({ dataUrl, naam: 'cursus.imscc' }, wie));
    assert.match(v.modules[0].stukken[0].tekst, /3 ‹ 5/, 'een kleiner-dan-teken blijft herkenbaar');
    assert.match(v.uitleg, /‹ en ›/);
    assert.deepEqual(await modules(), [], 'lezen bewaart niets');

    const neem = (body) => post('/api/foundation/school/invoer/neem', Object.assign({ modules: v.modules }, wie, body));
    const gebruik = { grond: 'open-licentie', houder: 'Stichting Les' };
    assert.equal((await neem({ gebruik, personeelToken: 'fout' })).status, 403);
    for (const fout of [{}, { gebruik: { grond: 'zomaar', houder: 'X' } }, { gebruik: { grond: 'licentie', houder: 'X' } }, { gebruik: { grond: 'eigen-werk' } },
      { gebruik, modules: [] }, { gebruik, modules: [{ titel: 'T', stukken: [{ soort: 'toets', ref: 'x' }] }] },
      { gebruik, modules: [v.modules[0], { titel: '', stukken: v.modules[0].stukken }] }])
      assert.equal((await neem(fout)).status, 400, JSON.stringify(fout).slice(0, 80));
    assert.deepEqual(await modules(), [], 'alles of niets');

    const DOEL = 'rekenen.g3.optellen-tot-20';
    const mee = { gebruik, modules: [Object.assign({ doel: DOEL, zichtbaar: true }, v.modules[0])] };
    assert.equal((await neem(mee)).status, 200);
    assert.equal((await neem(mee)).status, 200);
    let [m, ...rest] = await modules();
    assert.equal(rest.length, 0, 'een dubbeltik geeft geen tweede');
    assert.equal(m.zichtbaar, false, 'altijd eerst een concept');
    assert.ok(m.stukken.every(x => x.gebruik.houder === 'Stichting Les' && x.doel === DOEL));

    const g = await goed(F + '/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
    const kind = (await goed(F + '/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind', geboortedatum: '2018-03-04' })).profiel;
    const token = (await goed(F + '/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).token;
    await goed(F + '/school/koppel', { code: g.code, token: g.token, klasCode: klas.code, profielId: kind.id });
    await goed(F + '/school/uitnodiging/antwoord', { code: g.code, token, klasCode: klas.code, akkoord: true });
    const mijn = async () => (await goed('/api/foundation/school/module/mijn', { code: g.code, token, klasCode: klas.code })).modules;
    assert.deepEqual(await mijn(), [], 'de klas ziet een concept niet');
    const zet = (stukken) => goed('/api/foundation/school/module/zet', Object.assign({ moduleId: m.id, titel: m.titel, zichtbaar: true, stukken }, wie));
    await zet(m.stukken);
    assert.match((await mijn())[0].stukken[0].tekst, /halve/);
    const { activiteiten } = require('../server/kern/leerplan');
    assert.deepEqual(activiteiten({ modules: [{ id: 'x', titel: 'x', zichtbaar: true, stukken: [m.stukken[0], Object.assign({}, m.stukken[0], { gebruik: { grond: 'eigen-werk' } })] }] }, '2026-01-01').map(a => a.maker), ['extern', 'docent']);
    await zet(m.stukken.map(x => Object.assign({}, x, { gebruik: Object.assign({}, x.gebruik, { ingetrokken: true }) })));
    const dicht = (await mijn())[0].stukken[0];
    assert.equal(dicht.tekst, null, 'ingetrokken tekst gaat niet meer naar de leerling');
    assert.match(dicht.dicht, /ingetrokken/);
  } finally { child.kill(); }
});
