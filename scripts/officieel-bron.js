#!/usr/bin/env node
/* De officiele onderwijseisen overnemen uit een publicatie van SLO, of nakijken
   of wat hier staat nog letterlijk hetzelfde is. Twee bronnen:

     node scripts/officieel-bron.js <map>   rekenen: een kloon van https://github.com/slonl/curriculum-kerndoelen
     node scripts/officieel-bron.js <pdf>   Nederlands: de bundel "Kerndoelen primair onderwijs" (vraagt pdftotext)

   Met --controle erachter schrijft hij niets en zakt hij bij verschil.

   LET OP DE JAARGANG. De open data van SLO bevat voor het basisonderwijs nog de
   kerndoelen uit 2006 (nummers 1 t/m 58); de kerndoelen uit de wet van augustus
   2026 staan alleen in de bundel. De nummers overlappen en betekenen iets anders.

   Er wordt niets herschreven, ingekort of aangevuld: wat de bron niet zegt, zoals
   de wettelijke status of een ingangsdatum, komt hier ook niet in te staan. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');

const DATA = path.join(__dirname, '..', 'server', 'kern', 'leerstof-data');
const VAK = 'Rekenen en wiskunde', REEKS = /^PO Kerndoel \d+$/;

function lees(map) {
  const git = (...a) => execFileSync('git', ['-C', map].concat(a), { encoding: 'utf8' }).trim();
  const data = (n) => JSON.parse(fs.readFileSync(path.join(map, 'data', n), 'utf8'));
  const doelen = new Map(data('kerndoelen.json').map(x => [x.id, x]));
  const domeinen = new Map(data('domeinen.json').map(x => [x.id, x]));
  const vak = data('vakleergebieden.json').find(x => x.title === VAK);
  const eisen = [];
  for (const d of vak.kerndoel_domein_id.map(id => domeinen.get(id))) for (const id of d.kerndoel_id) {
    const x = doelen.get(id);
    if (x && REEKS.test(x.prefix)) eisen.push({ id: x.id, code: x.prefix, kort: x.description, tekst: x.title, domein: d.title });
  }
  eisen.sort((a, b) => a.code.localeCompare(b.code));
  return { id: 'nl-po-rekenen@' + git('log', '-1', '--format=%s').replace(/^Release /, 'slo-'), land: 'NL', trap: 'po', vak: 'rekenen',
    naam: 'Kerndoelen basisonderwijs, ' + VAK, uitgever: 'SLO', bron: 'https://github.com/slonl/curriculum-kerndoelen',
    vastlegging: git('rev-parse', 'HEAD'), gepubliceerd: git('log', '-1', '--format=%cI').slice(0, 10), eisen };
}

/* ---------- de bundel ---------- */
const BUNDEL = { adres: 'https://www.slo.nl/publish/pages/23186/kerndoelen-primair-onderwijs-slo-juli-2026.pdf', eerste: 1, laatste: 9 };

/* Elk pdf-blad draagt twee bladzijden naast elkaar; daarom wordt links en rechts
   apart gelezen. Per bladzijde: het domein, een kernzin ("Kerndoel 2"), de
   doelzinnen ("2A") en daaronder waar het om gaat, een opsomming. */
function leesBundel(pdf) {
  const pdftotext = (...a) => execFileSync('pdftotext', a.concat(pdf, '-'), { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const bladen = pdftotext().split('\f').length - 1, eisen = [];
  for (let blad = 1; blad <= bladen; blad++) for (const x of [0, 595]) {
    const regels = pdftotext('-layout', '-f', String(blad), '-l', String(blad), '-x', String(x), '-y', '0', '-W', '595', '-H', '842')
      .normalize('NFKC').split('\n').map(r => r.trim()).filter(Boolean);
    const start = regels.findIndex(r => /^Kerndoel \d+ {2,}/.test(r));
    if (start < 1) continue;
    const domein = regels[start - 1];
    let kern = null, eis = null, punt = false;
    for (const r of regels.slice(start)) {
      const k = /^Kerndoel (\d+) {2,}(.+)$/.exec(r), d = /^(\d+[A-Z]) {2,}(.+)$/.exec(r);
      if (k) { kern = { nr: Number(k[1]), zin: k[2] }; eis = null; } else if (d) {
        eis = { id: 'slo-po-2026-07:' + d[1], code: 'PO Kerndoel ' + d[1], kort: kern.zin, tekst: d[2], domein, gaatOm: [] }; punt = false;
        if (kern.nr >= BUNDEL.eerste && kern.nr <= BUNDEL.laatste) eisen.push(eis);
      } else if (!eis || /^Het gaat hierbij om:$/.test(r)) continue;
      else if (r.startsWith('•')) { eis.gaatOm.push(r.slice(1).trim()); punt = true; }
      else if (punt) eis.gaatOm.push(eis.gaatOm.pop() + ' ' + r);
      else eis.tekst += ' ' + r;
    }
  }
  for (const e of eisen) e.gaatOm = e.gaatOm.map(t => t.replace(/[;.]$/, ''));
  const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8', env: Object.assign({}, process.env, { TZ: 'UTC' }), stdio: ['ignore', 'pipe', 'ignore'] });
  return { id: 'nl-po-taal@slo-2026-07', land: 'NL', trap: 'po', vak: 'taal', naam: 'Kerndoelen primair onderwijs, Nederlands', uitgever: 'SLO',
    bron: BUNDEL.adres, vastlegging: crypto.createHash('sha256').update(fs.readFileSync(pdf)).digest('hex'),
    gepubliceerd: new Date(/^ModDate:\s+(.+)$/m.exec(info)[1]).toISOString().slice(0, 10), eisen };
}

if (require.main === module) {
  const van = process.argv[2];
  if (!van) { console.error('Geef de map of de pdf met de SLO-publicatie op.'); process.exit(2); }
  const pdf = van.endsWith('.pdf'), doel = path.join(DATA, pdf ? 'officieel-nl-po-taal.json' : 'officieel-nl-po-rekenen.json');
  const nieuw = JSON.stringify((pdf ? leesBundel : lees)(path.resolve(van)), null, 1) + '\n';
  if (process.argv.includes('--controle')) {
    if (fs.readFileSync(doel, 'utf8') !== nieuw) { console.error('De vastgelegde eisen wijken af van deze publicatie.'); process.exit(1); }
    console.log('Letterlijk gelijk aan de publicatie.');
  } else { fs.writeFileSync(doel, nieuw); console.log('Geschreven: ' + path.basename(doel)); }
}
module.exports = { lees, leesBundel };
