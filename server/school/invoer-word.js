/* School (deelmodule): de tekst van een Word-bestand, geknipt op de koppen.
   Hoort bij ./invoer-lezer.js. Verwijderde tekst uit "wijzigingen bijhouden"
   gaat niet mee, en opmerkingen ook niet: die waren niet voor de klas. */
'use strict';
const { fout, alsTekst, boom, kinderen, eerste, tekstVan, netjes } = require('./invoer-xml');

const NIET = new Set(['del', 'moveFrom', 'instrText', 'delText', 'Fallback', 'pPr', 'rPr', 'sectPr', 'commentReference']);

// stijl-id -> kopniveau; de naam van de stijl telt, want het id verschilt per taal
function koppen(delen) {
  const uit = new Map(), bron = delen['word/styles.xml'];
  if (bron) for (const s of kinderen(eerste(boom(alsTekst(bron)), 'styles'), 'style')) {
    const m = /^(?:heading|kop) ?([1-9])$/i.exec((eerste(s, 'name') || { attr: {} }).attr.val || '');
    if (m) uit.set(s.attr.styleid, Number(m[1]));
  }
  return (id) => uit.get(id) || Number((/^(?:Heading|Kop)([1-9])$/i.exec(id || '') || [])[1]) || 0;
}

/* Regels { kop, t } worden stukken { titel, tekst }. Ook voor ./invoer-pdf.js. */
function knipOpKoppen(regels) {
  /* Knip op het hoogste niveau dat meer dan een keer voorkomt: een enkele kop
     bovenaan is de titel van het geheel en geen hoofdstuk. */
  const tel = {};
  for (const r of regels) if (r.kop) (tel[r.kop] = tel[r.kop] || new Set()).add(r.t);
  const aanwezig = Object.keys(tel).map(Number).sort((a, b) => a - b);
  const op = aanwezig.find(n => tel[n].size > 1) || aanwezig[0] || 0;
  const uit = [];
  for (const r of regels) {
    if (r.kop && r.kop <= op) { uit.push({ titel: r.t.replace(/^• /, ''), tekst: '' }); continue; }
    if (!uit.length) uit.push({ titel: '', tekst: '' });
    uit[uit.length - 1].tekst += (r.kop ? '\n' : '') + r.t + '\n';
  }
  // een kop zonder tekst eronder mag niet stil verdwijnen
  return uit.map(x => ({ titel: x.titel, tekst: netjes(x.tekst) || x.titel })).filter(x => x.tekst);
}

function leesWord(delen, mist) {
  const lijf = eerste(boom(alsTekst(delen['word/document.xml'])), 'document', 'body');
  if (!lijf) throw fout('Dit Word-bestand heeft geen leesbare tekst.');
  const niveau = koppen(delen);

  function tekst(k) {
    let t = '';
    for (const x of k.kind) {
      if (typeof x === 'string' || NIET.has(x.naam)) continue;
      if (x.naam === 't') t += tekstVan(x);
      else if (x.naam === 'tab') t += ' ';
      else if (x.naam === 'br' || x.naam === 'cr') t += '\n';
      else if (x.naam === 'oMath') { mist.bij('Formules in de tekst'); t += ' [formule] '; }
      else if (x.naam === 'drawing' || x.naam === 'pict') { mist.bij('Afbeeldingen in de tekst'); t += ' [afbeelding] '; }
      else if (x.naam === 'r') {
        const v = (eerste(x, 'rPr', 'vertAlign') || { attr: {} }).attr.val, binnen = tekst(x);
        t += (binnen.trim() && v === 'superscript' ? '^' : binnen.trim() && v === 'subscript' ? '_' : '') + binnen;
      } else t += tekst(x);
    }
    return t;
  }

  const regels = [];
  (function loop(k) {
    for (const x of k.kind) {
      if (typeof x === 'string' || NIET.has(x.naam)) continue;
      if (x.naam === 'p') {
        const p = eerste(x, 'pPr'), t = tekst(x).trim();
        if (t) regels.push({ kop: niveau((eerste(p, 'pStyle') || { attr: {} }).attr.val), t: (eerste(p, 'numPr') ? '• ' : '') + t });
      } else if (x.naam === 'tbl') for (const r of kinderen(x, 'tr')) {
        const cel = (c) => c.kind.map(q => typeof q === 'string' ? '' : tekst({ kind: [q] })).join(' ').replace(/\s+/g, ' ').trim();
        regels.push({ kop: 0, t: kinderen(r, 'tc').map(cel).join(' | ') });
      } else loop(x);
    }
  })(lijf);
  if (delen['word/footnotes.xml']) for (const f of kinderen(eerste(boom(alsTekst(delen['word/footnotes.xml'])), 'footnotes'), 'footnote')) if (tekstVan(f).trim()) mist.bij('Voetnoten');
  return knipOpKoppen(regels);
}

module.exports = { leesWord, knipOpKoppen };
