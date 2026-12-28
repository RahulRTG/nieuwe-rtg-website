/* School (deelmodule): de tekst van een PowerPoint, dia voor dia. Hoort bij
   ./invoer-lezer.js.

   Notities van de spreker gaan NIET mee: daar staan antwoorden en aantekeningen
   voor de docent in, en die horen niet stil bij de klas te komen. Verborgen
   dia's ook niet. Beide staan in het verslag. */
'use strict';
const { fout, alsTekst, boom, kinderen, eerste, tekstVan, netjes } = require('./invoer-xml');

const alle = (k, naam, uit = []) => { for (const x of k.kind) if (typeof x !== 'string') { if (x.naam === naam) uit.push(x); alle(x, naam, uit); } return uit; };
const vindt = (k, naam) => alle(k, naam)[0];
// kopregel, voetregel, datum en dianummer horen bij het blad en niet bij de les
const RAND = new Set(['dt', 'ftr', 'sldNum', 'hdr']);

function relaties(delen, pad) {
  const i = pad.lastIndexOf('/'), map = pad.slice(0, i + 1), bron = delen[map + '_rels/' + pad.slice(i + 1) + '.rels'], uit = new Map();
  if (bron) for (const r of kinderen(eerste(boom(alsTekst(bron)), 'Relationships'), 'Relationship')) {
    const doel = String(r.attr.target || ''), stukken = doel.startsWith('/') ? [] : map.split('/').filter(Boolean);
    for (const d of doel.split('/')) { if (d === '..') stukken.pop(); else if (d && d !== '.') stukken.push(d); }
    uit.set(r.attr.id, { pad: stukken.join('/'), soort: String(r.attr.type || '').split('/').pop() });
  }
  return uit;
}

function leesPowerPoint(delen, mist) {
  const top = eerste(boom(alsTekst(delen['ppt/presentation.xml'])), 'presentation'), rel = relaties(delen, 'ppt/presentation.xml');
  const uit = [];
  kinderen(eerste(top, 'sldIdLst'), 'sldId').forEach((s, i) => {
    const r = rel.get(s.attr['r:id']) || [...Object.entries(s.attr)].filter(([k]) => /(^|:)id$/.test(k)).map(([, v]) => rel.get(v)).find(Boolean);
    const dia = r && delen[r.pad] && eerste(boom(alsTekst(delen[r.pad])), 'sld'), nr = 'dia ' + (i + 1);
    if (!dia) { mist.bij('Dia\'s die niet in het bestand zitten', nr); return; }
    if (dia.attr.show === '0' || dia.attr.show === 'false') { mist.bij('Verborgen dia\'s', nr); return; }
    for (const x of relaties(delen, r.pad).values()) if (x.soort === 'notesSlide' && delen[x.pad]) {
      const n = alle(boom(alsTekst(delen[x.pad])), 'sp').filter(sp => (vindt(sp, 'ph') || { attr: {} }).attr.type === 'body').map(tekstVan).join('').trim();
      if (n) mist.bij('Notities van de spreker', nr);
    }
    let titel = ''; const blokken = [];

    function alinea(p) {
      let t = '';
      for (const x of p.kind) {
        if (typeof x === 'string') continue;
        if (x.naam === 'br') t += '\n';
        else if (x.naam === 'r' || x.naam === 'fld') {
          const hoogte = Number((eerste(x, 'rPr') || { attr: {} }).attr.baseline) || 0, b = tekstVan(eerste(x, 't'));
          t += (b.trim() && hoogte > 0 ? '^' : b.trim() && hoogte < 0 ? '_' : '') + b;
        } else if (alle({ kind: [x] }, 'oMath').length) { mist.bij('Formules in de tekst', nr); t += ' [formule] '; }
      }
      return t.trim();
    }
    const lijf = (k, lijst) => kinderen(k, 'p').map(p => {
      const t = alinea(p), pr = eerste(p, 'pPr'), lvl = Math.min(8, Number((pr || { attr: {} }).attr.lvl) || 0);
      const punt = pr && eerste(pr, 'buNone') ? false : lijst || (pr && (eerste(pr, 'buChar') || eerste(pr, 'buAutoNum')));
      return t && (punt ? '  '.repeat(lvl) + '• ' : '') + t;
    }).filter(Boolean).join('\n');

    (function loop(k) {
      for (const x of k.kind) {
        if (typeof x === 'string') continue;
        if (x.naam === 'AlternateContent') { loop({ kind: [eerste(x, 'Choice') || eerste(x, 'Fallback')].filter(Boolean) }); continue; }
        if (x.naam === 'pic') { mist.bij(alle(x, 'videoFile').length || alle(x, 'audioFile').length ? 'Video of geluid' : 'Afbeeldingen', nr); continue; }
        if (x.naam === 'graphicFrame') {
          const tabel = vindt(x, 'tbl');
          if (tabel) blokken.push(kinderen(tabel, 'tr').map(rij => kinderen(rij, 'tc').map(c => lijf(eerste(c, 'txBody') || { kind: [] }).replace(/\s+/g, ' ')).join(' | ')).join('\n'));
          else mist.bij('Grafieken en schema\'s', nr);
          continue;
        }
        if (x.naam !== 'sp') { loop(x); continue; }
        const ph = vindt(eerste(x, 'nvSpPr') || { kind: [] }, 'ph'), soort = ph ? ph.attr.type || 'body' : '';
        if (RAND.has(soort)) continue;
        const body = eerste(x, 'txBody'); if (!body) continue;
        const t = lijf(body, soort === 'body' || soort === 'obj');
        if (!t) continue;
        if (!titel && /^(title|ctrTitle)$/i.test(soort)) titel = t.replace(/\s+/g, ' '); else blokken.push(t);
      }
    })(eerste(dia, 'cSld', 'spTree') || { kind: [] });

    const tekst = netjes(blokken.join('\n\n'));
    if (!tekst && !titel) { mist.bij('Dia\'s zonder tekst', nr); return; }
    /* Dezelfde titel op de volgende dia is in een presentatie een vervolg en
       geen nieuw onderwerp. Een titeldia houdt zijn eigen tekst. */
    const vorige = uit[uit.length - 1];
    if (vorige && titel && vorige.titel === titel) { if (tekst) vorige.tekst = vorige.tekst === titel ? tekst : vorige.tekst + '\n\n' + tekst; return; }
    uit.push({ titel: titel || 'Dia ' + (i + 1), tekst: tekst || titel });
  });
  if (!uit.length) throw fout('In deze presentatie staat geen tekst die wij kunnen overnemen.');
  return uit;
}

module.exports = { leesPowerPoint };
