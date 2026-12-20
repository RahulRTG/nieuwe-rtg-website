'use strict';
// Gedeelde PDF-schrijver; iedere pagina heeft een eigen contentstream.
// Alleen tekens die veilig in een PDF-tekststring staan; escape (, ) en \.
function escPdf(s) {
  return String(s == null ? '' : s)
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^\x20-\x7e]/g, ' ') // buiten ASCII: vervang door spatie (robuust)
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

const A4 = { b: 595, h: 842 };

/* Bouw een PDF uit een pagina of een lijst paginas met regels ({x, y (van boven), size, font:'F1'|'F2',
   text}) en lijnen ({x1, y1, x2, y2, w}). Geeft een Buffer terug. De xref-offsets
   worden exact meegeteld, zodat het bestand geldig is. */
function pdf({ regels = [], lijnen = [], paginas }) {
  const bladen = paginas || [{ regels, lijnen }];
  const fontId = 3 + bladen.length * 2;
  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[' + bladen.map((_, i) => (3 + i * 2) + ' 0 R').join(' ') + ']/Count ' + bladen.length + '>>'
  ];
  for (const { regels = [], lijnen = [] } of bladen) {
    let inhoud = '';
    for (const l of lijnen) {
      inhoud += (l.w || 0.6) + ' w ' + l.x1 + ' ' + (A4.h - l.y1) + ' m ' + l.x2 + ' ' + (A4.h - l.y2) + ' l S\n';
    }
    for (const r of regels) {
      const font = r.font === 'F2' ? 'F2' : 'F1';
      inhoud += 'BT /' + font + ' ' + (r.size || 10) + ' Tf ' + r.x + ' ' + (A4.h - r.y) + ' Td (' + escPdf(r.text) + ') Tj ET\n';
  }
  objs.push(
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + A4.b + ' ' + A4.h + ']/Resources<</Font<</F1 ' + fontId + ' 0 R/F2 ' + (fontId + 1) + ' 0 R>>>>/Contents ' + (objs.length + 2) + ' 0 R>>',
    '<</Length ' + Buffer.byteLength(inhoud, 'latin1') + '>>\nstream\n' + inhoud + '\nendstream'
  );
  }
  objs.push(
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>'
  );
  let doc = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 0; i < objs.length; i++) {
    offsets.push(Buffer.byteLength(doc, 'latin1'));
    doc += (i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n';
  }
  const xref = Buffer.byteLength(doc, 'latin1');
  doc += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
  for (const off of offsets) doc += String(off).padStart(10, '0') + ' 00000 n \n';
  doc += 'trailer\n<</Size ' + (objs.length + 1) + '/Root 1 0 R>>\nstartxref\n' + xref + '\n%%EOF';
  return Buffer.from(doc, 'latin1');
}

module.exports = pdf;
