/* Pdf en PowerPoint als lesmateriaal (SCHOOL.md par. 17). De pdf's hieronder
   schrijft de test zelf, teken voor teken: zo staat vast wat er in hoort te
   staan. De lezer is daarnaast met de hand vergeleken met twee echte uitgaven
   van SLO; die staan niet in deze map. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');
const { pak } = require('../server/kern/office/zip');
const { leesBestand } = require('../server/school/invoer-lezer');

const win = (t) => Buffer.from([...t].map(c => ({ '\u20AC': 0x80, '\u2019': 0x92, '\u2022': 0x95 }[c] || c.charCodeAt(0)))).toString('latin1').replace(/[\\()]/g, '\\$&');
/* Een pdf uit bladen van [x, y, maat, tekst, vet?], met y van onderaf. */
function pdf(bladen, o = {}) {
  const obj = [], zet = (t) => obj.push(t);
  zet('<</Type/Catalog/Pages 2 0 R>>');
  zet(`<</Type/Pages/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</B 5 0 R>>>>/Count ${bladen.length}/Kids[${bladen.map((_, i) => 6 + 2 * i + ' 0 R').join(' ')}]>>`);
  zet(o.f1 || '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>');
  zet('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
  zet(`<</Type/XObject/Subtype/Image/Width 9/Height 9/Filter/DCTDecode/Length 60000>>\nstream\n${'BEELD'.repeat(12000)}\nendstream`);
  for (const b of bladen) {
    const s = zlib.deflateSync(Buffer.from(typeof b === 'string' ? b : b.map(([x, y, m, t, vet]) => `BT /F${vet ? 2 : 1} ${m} Tf ${x} ${y} Td (${win(t)}) Tj ET`).join('\n'), 'latin1'));
    zet('<</Type/Page/Parent 2 0 R/Contents ' + (obj.length + 2) + ' 0 R>>');
    zet(`<</Length ${s.length}/Filter/FlateDecode>>\nstream\n${s.toString('latin1')}\nendstream`);
  }
  (o.extra || []).forEach(zet);
  return Buffer.from('%PDF-1.4\n' + obj.map((t, i) => `${i + 1} 0 obj\n${t}\nendobj\n`).join('') + `trailer\n<</Root 1 0 R${o.trailer || ''}>>\n%%EOF`, 'latin1');
}
const stukken = (b) => leesBestand(b, 'les.pdf').modules.flatMap(m => m.stukken).map(s => [s.titel, s.tekst]);
const vol = 'Water verdampt door de warmte van de zon en stijgt daarna langzaam omhoog'; // 500 per letter: tot x = 437 op maat 10

test('koppen, alinea\'s, opsommingen en een afgebroken woord komen er als lestekst uit', () => {
  const r = stukken(pdf([[
    [72, 760, 20, 'Water'], [72, 720, 10, vol], [72, 707, 10, 'in de lucht. Dat kost \u20AC 3 en het zijn foto\u2019s van een water-'], [72, 694, 10, 'druppel.'],
    [72, 668, 10, '\u2022 regen'], [72, 655, 10, '\u2022 sneeuw'],
    [72, 600, 20, 'Lucht'], [72, 570, 10, 'Lucht weegt ook iets.']]]));
  assert.deepEqual(r, [['Water', vol + ' in de lucht. Dat kost \u20AC 3 en het zijn foto\u2019s van een waterdruppel.\n\u2022 regen\n\u2022 sneeuw'], ['Lucht', 'Lucht weegt ook iets.']]);
});

test('een macht blijft een macht en wordt geen groter getal', () => {
  const [[, t]] = stukken(pdf([[[72, 700, 12, '10'], [84, 705, 7, '2'], [92, 700, 12, 'is honderd, H'], [170, 697, 7, '2'], [174, 700, 12, 'O is water']]]));
  assert.equal(t, '10^2 is honderd, H_2O is water');
});

test('twee kolommen worden na elkaar gelezen, ook onder een brede kop', () => {
  const links = 'links staat dit deel van de tekst regel', rechts = 'rechts staat het tweede deel, regel';
  const blad = [[72, 780, 18, 'Een kop over de volle breedte van het blad']];
  for (let i = 0; i < 8; i++) blad.push([72, 700 - 13 * i, 10, links + ' ' + i + '.'], [320, 700 - 13 * i, 10, rechts + ' ' + i + '.']);
  const t = stukken(pdf([blad]))[0][1];
  assert.ok(t.indexOf(links + ' 7') < t.indexOf(rechts + ' 0'), t);
  assert.ok(t.indexOf(links + ' 7') >= 0);
});

test('een tabel houdt zijn vakken, en kop- en voetregels verdwijnen niet stil', () => {
  const bladen = [1, 2, 3, 4].map(n => [[72, 815, 9, 'Natuur groep 7'], [72, 600, 10, 'Dit is de tekst van blad ' + n + '.'], [290, 20, 9, String(n)]]);
  bladen[0].push([72, 500, 10, 'Breuk'], [200, 500, 10, 'Procent'], [72, 487, 10, 'half'], [200, 487, 10, '50']);
  const r = leesBestand(pdf(bladen), 'x.pdf'), t = r.modules[0].stukken.map(s => s.tekst).join('\n');
  assert.match(t, /Breuk \| Procent\nhalf \| 50/);
  assert.doesNotMatch(t, /Natuur groep 7/);
  assert.equal(r.nietMee.find(x => x.wat.startsWith('Kop- en voetregels')).aantal, 8);
});

test('wat het bestand zelf een kopregel noemt, staat ook in het verslag', () => {
  const r = leesBestand(pdf(['/Artifact BMC BT /F1 9 Tf 72 815 Td (Natuur groep 7) Tj ET EMC BT /F1 10 Tf 72 700 Td (De les.) Tj ET']), 'x.pdf');
  assert.equal(r.modules[0].stukken[0].tekst, 'De les.');
  assert.deepEqual(r.nietMee.map(x => [x.wat, x.aantal]), [['Kop- en voetregels en paginanummers', 1]]);
});

test('de letters komen uit de omzettabel van het bestand, ook samengestelde', () => {
  const kaart = '1 begincodespacerange <0000> <FFFF> endcodespacerange 2 beginbfchar <0001> <00660069> <0002> <2260> endbfchar 1 beginbfrange <0010> <0012> <0061> endbfrange';
  const f1 = '<</Type/Font/Subtype/Type0/Encoding/Identity-H/ToUnicode 8 0 R/DescendantFonts[<</Subtype/CIDFontType2/DW 500/W[1[600]]>>]>>';
  const b = pdf(['BT /F1 10 Tf 72 700 Td <0001001000110012> Tj 32 0 Td <0002> Tj ET'], { f1, extra: [`<</Length ${kaart.length}>>\nstream\n${kaart}\nendstream`] });
  assert.equal(stukken(b)[0][1], 'fiabc \u2260');
});

test('wat wij niet kunnen lezen wordt geweigerd met een reden, en niet geraden', () => {
  assert.throws(() => leesBestand(pdf(['q 400 0 0 600 72 72 cm /B Do Q']), 'x.pdf'), /alleen beeld/);
  assert.throws(() => leesBestand(pdf([[[72, 700, 10, 'geheim']]], { trailer: '/Encrypt 9 0 R' }), 'x.pdf'), /beveiligd/);
  const f1 = '<</Type/Font/Subtype/Type0/Encoding/Identity-H/DescendantFonts[<</Subtype/CIDFontType2>>]>>';
  assert.throws(() => leesBestand(pdf(['BT /F1 10 Tf 72 700 Td <00010002> Tj ET'], { f1 }), 'x.pdf'), /niet terug te lezen/);
  assert.throws(() => leesBestand(Buffer.from('%PDF-1.4 en verder niets'), 'x.pdf'), /geen leesbare pagina/);
});

test('een vijandige pdf wordt snel geweigerd en brengt de server niet om', () => {
  const bom = zlib.deflateSync(Buffer.alloc(40 * 1024 * 1024, 32)).toString('latin1');
  const gevallen = [
    pdf([[[72, 700, 10, 'x']]]).toString('latin1').replace(/(8|7) 0 obj[\s\S]*?endobj/, `7 0 obj\n<</Length ${bom.length}/Filter/FlateDecode>>\nstream\n${bom}\nendstream\nendobj`),
    '%PDF-1.4\n1 0 obj ' + '['.repeat(200000),
    '%PDF-1.4\n1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj 2 0 obj <</Kids[2 0 R 2 0 R]>> endobj',
    '%PDF-1.4\n1 0 obj 1 0 R endobj trailer <</Root 1 0 R>>',
    '%PDF-1.4\n' + '1 0 obj <</Length 5 0 R>> stream '.repeat(20000),
    pdf(['/B Do '.repeat(3) + 'BT /F1 10 Tf 1 1 Td (x) Tj ' + '0 -9 Td (x) Tj '.repeat(30000) + 'ET']).toString('latin1')
  ];
  for (const g of gevallen) {
    const t = process.hrtime.bigint();
    assert.throws(() => leesBestand(Buffer.from(g, 'latin1'), 'x.pdf'), e => e.invoerFout === true);
    assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 4000, 'te traag');
  }
  // willekeurig beschadigd: een nette weigering of tekst, nooit een andere fout
  const heel = pdf([[[72, 760, 20, 'Water'], [72, 720, 10, vol]]]);
  let zaad = 7; const rnd = (n) => (zaad = (zaad * 1103515245 + 12345) % 2147483648) % n;
  for (let i = 0; i < 400; i++) {
    const b = Buffer.from(heel); for (let j = 0; j < 12; j++) b[8 + rnd(b.length - 8)] = rnd(256);
    try { leesBestand(b, 'x.pdf'); } catch (e) { assert.equal(e.invoerFout, true, e.stack); }
  }
});

test('de browser houdt beeld op de computer en de tekst blijft gelijk', async () => {
  const raam = { window: {}, TextDecoder, Blob };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/apps/schoolpartner/invoer-pdf.js'), 'utf8'), raam);
  const heel = pdf([[[72, 760, 20, 'Water'], [72, 720, 10, vol]]]), P = raam.window.SPart.invoerPdf;
  assert.equal(await P.is(new Blob([heel])), true);
  assert.equal(await P.is(new Blob(['PK'])), false);
  const licht = Buffer.from(await (await P.licht(new Blob([heel]))).arrayBuffer());
  assert.ok(licht.length < heel.length - 59000);
  assert.equal(licht.includes('BEELD'), false);
  assert.deepEqual(stukken(licht), stukken(heel));
});

const dia = (lijf, attr = '') => `<p:sld xmlns:p="p" xmlns:a="a"${attr}><p:cSld><p:spTree>${lijf}</p:spTree></p:cSld></p:sld>`;
const vak = (soort, ...ps) => `<p:sp><p:nvSpPr><p:nvPr>${soort === null ? '' : `<p:ph${soort ? ` type="${soort}"` : ''}/>`}</p:nvPr></p:nvSpPr><p:txBody>${ps.join('')}</p:txBody></p:sp>`;
const p = (t, pr = '') => `<a:p>${pr}<a:r><a:t>${t}</a:t></a:r></a:p>`;
const rels = (rij) => `<Relationships>${rij.map(([id, soort, doel]) => `<Relationship Id="${id}" Type="http://x/${soort}" Target="${doel}"/>`).join('')}</Relationships>`;

test('PowerPoint volgt de volgorde van de presentatie en houdt notities en verborgen dia\'s apart', () => {
  const r = leesBestand(pak({
    'ppt/presentation.xml': '<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/><p:sldId id="258" r:id="rId3"/><p:sldId id="259" r:id="rId4"/></p:sldIdLst></p:presentation>',
    'ppt/_rels/presentation.xml.rels': rels([['rId1', 'slide', 'slides/slide1.xml'], ['rId2', 'slide', 'slides/slide2.xml'], ['rId3', 'slide', '/ppt/slides/slide3.xml'], ['rId4', 'slide', 'slides/slide4.xml']]),
    'ppt/slides/slide2.xml': dia(vak('title', p('Breuken')) + vak('', p('Een deel'), p('de helft', '<a:pPr lvl="1"/>'),
      '<a:p><a:r><a:t>10</a:t></a:r><a:r><a:rPr baseline="30000"/><a:t>2</a:t></a:r></a:p>') + vak('sldNum', p('1')) + '<p:pic/>'),
    'ppt/slides/_rels/slide2.xml.rels': rels([['rId1', 'notesSlide', '../notesSlides/notesSlide1.xml']]),
    'ppt/notesSlides/notesSlide1.xml': `<p:notes><p:cSld><p:spTree>${vak('body', p('ANTWOORD 42'))}</p:spTree></p:cSld></p:notes>`,
    'ppt/slides/slide1.xml': dia(vak('title', p('Breuken')) + '<p:graphicFrame><a:graphic><a:graphicData><a:tbl>' +
      '<a:tr><a:tc><a:txBody>' + p('half') + '</a:txBody></a:tc><a:tc><a:txBody>' + p('50%') + '</a:txBody></a:tc></a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>'),
    'ppt/slides/slide3.xml': dia(vak('title', p('GEHEIM')), ' show="0"'),
    'ppt/slides/slide4.xml': dia(vak(null, p('Los vak')))
  }), 'Les.pptx');
  assert.equal(r.soort, 'PowerPoint');
  assert.deepEqual(r.modules.map(m => m.titel), ['Les']);
  assert.deepEqual(r.modules[0].stukken.map(s => [s.titel, s.tekst]), [['Breuken', '\u2022 Een deel\n\u2022 de helft\n\u2022 10^2\n\nhalf | 50%'], ['Dia 4', 'Los vak']]);
  assert.doesNotMatch(JSON.stringify(r), /ANTWOORD|GEHEIM/);
  assert.deepEqual(r.nietMee.map(x => [x.wat, x.aantal]), [['Notities van de spreker', 1], ['Afbeeldingen', 1], ['Verborgen dia\'s', 1]]);
});
