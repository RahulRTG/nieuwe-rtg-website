#!/usr/bin/env node
/* De officiele onderwijseisen overnemen uit een publicatie van SLO, of nakijken
   of wat hier staat nog letterlijk hetzelfde is. Twee bronnen:

     node scripts/officieel-bron.js <map>   rekenen uit 2006: een kloon van https://github.com/slonl/curriculum-kerndoelen
     node scripts/officieel-bron.js <pdf>   Nederlands en rekenen uit 2026: de bundel "Kerndoelen primair onderwijs" (vraagt pdftotext)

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
const BUNDEL = 'https://www.slo.nl/publish/pages/23186/kerndoelen-primair-onderwijs-slo-juli-2026.pdf';
const DELEN = [{ vak: 'taal', naam: 'Nederlands', eerste: 1, laatste: 9, bestand: 'officieel-nl-po-taal.json' },
  { vak: 'rekenen', naam: 'Rekenen en wiskunde', eerste: 10, laatste: 18, bestand: 'officieel-nl-po-rekenen-2026.json' }];

/* Een gestapelde breuk valt in platte tekst uit elkaar: de tellers belanden een
   regel lager. Deze ene regel is met het oog overgenomen van bladzijde 36. Staat
   er in een volgende bundel iets anders, dan past de sleutel niet meer en stopt
   het script, in plaats van stil een oude lezing te bewaren. */
const BREUKEN = { van: /^stambreuken \( 3 \), echte breuken \( 5 \), gemengde getallen \(1 2 \) en onechte breuken \( 4 \); 1 +2 +1 +12$/,
  naar: 'stambreuken (1/3), echte breuken (2/5), gemengde getallen (1 1/2) en onechte breuken (12/4)' };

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
        eisen.push([kern.nr, eis]);
      } else if (kern && !eis) kern.zin += ' ' + r; // een kernzin kan over twee regels lopen
      else if (!eis || /^Het gaat hierbij om:$/.test(r)) continue;
      else if (r.startsWith('•')) { eis.gaatOm.push(r.slice(1).trim()); punt = true; }
      else if (punt) eis.gaatOm.push(eis.gaatOm.pop() + ' ' + r);
      else eis.tekst += ' ' + r;
    }
  }
  const af = eisen.find(([, e]) => !/\.$/.test(e.kort) || !/\.$/.test(e.tekst));
  if (af) throw new Error('Afgekapte zin bij ' + af[1].code + '; lees hem na in de pdf.');
  let breuk = 0;
  for (const [, e] of eisen) e.gaatOm = e.gaatOm.map(t => t.replace(/[;.]$/, '')).map(t => BREUKEN.van.test(t) ? (breuk++, BREUKEN.naar) : t);
  if (breuk !== 1) throw new Error('De regel met gestapelde breuken (10B) staat er anders dan bij het overnemen; lees hem na in de pdf.');
  const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8', env: Object.assign({}, process.env, { TZ: 'UTC' }), stdio: ['ignore', 'pipe', 'ignore'] });
  const vastlegging = crypto.createHash('sha256').update(fs.readFileSync(pdf)).digest('hex');
  const gepubliceerd = new Date(/^ModDate:\s+(.+)$/m.exec(info)[1]).toISOString().slice(0, 10);
  return DELEN.map(d => ({ id: 'nl-po-' + d.vak + '@slo-2026-07', land: 'NL', trap: 'po', vak: d.vak, naam: 'Kerndoelen primair onderwijs, ' + d.naam,
    uitgever: 'SLO', bron: BUNDEL, vastlegging, gepubliceerd, eisen: eisen.filter(([nr]) => nr >= d.eerste && nr <= d.laatste).map(([, e]) => e) }));
}

if (require.main === module) {
  const van = process.argv[2];
  if (!van) { console.error('Geef de map of de pdf met de SLO-publicatie op.'); process.exit(2); }
  const uit = van.endsWith('.pdf') ? leesBundel(path.resolve(van)).map((u, i) => [DELEN[i].bestand, u]) : [['officieel-nl-po-rekenen.json', lees(path.resolve(van))]];
  for (const [bestand, u] of uit) {
    const doel = path.join(DATA, bestand), nieuw = JSON.stringify(u, null, 1) + '\n';
    if (!process.argv.includes('--controle')) { fs.writeFileSync(doel, nieuw); console.log('Geschreven: ' + bestand); }
    else if (fs.readFileSync(doel, 'utf8') === nieuw) console.log('Letterlijk gelijk aan de publicatie: ' + bestand);
    else { console.error('De vastgelegde eisen wijken af van deze publicatie: ' + bestand); process.exitCode = 1; }
  }
}
module.exports = { lees, leesBundel };
