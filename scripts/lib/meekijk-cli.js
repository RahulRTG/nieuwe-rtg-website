'use strict';
/* Opdracht en weergave van `codearchitect meekijk`. Het ophalen woont in
   codearchitect-meekijk.js en het oordeel in meekijk.js. */
const fs = require('node:fs');
const path = require('node:path');
const M = require('./meekijk');
const B = require('./codearchitect-meekijk');
const { REPORT } = require('./proof-envelope-candidate');

/** Het bestaande register zegt wat een generator heeft; er is hier geen eigen lijst. */
function afgeleidLezer(wortel) {
  const j = JSON.parse(fs.readFileSync(path.join(wortel, 'AFGELEID.json'), 'utf8'));
  const namen = new Set(j.artefacten.filter((a) => a.soort === 'AFGELEID' || a.soort === 'MOMENTOPNAME').map((a) => a.naam));
  return (pad) => pad === REPORT || namen.has(pad);
}

async function meet(o, { wortel = B.ROOT, lees, nu = Date.now(), lokaal = B.vanLokaal } = {}) {
  const begin = process.hrtime.bigint(), isAfgeleid = afgeleidLezer(wortel);
  const lezer = lees || B.ghLezer(o.repo || B.repoNaam(wortel));
  const ver = await B.vanGithub(lezer, { dagen: o.dagen, nu, isAfgeleid });
  const hier = o.lokaal ? lokaal(wortel, { bekend: new Set(ver.stukken.map((s) => s.kop)), isAfgeleid }) : { stukken: [], gemist: [] };
  const stukken = M.bundel([...ver.stukken, ...hier.stukken]);
  const tak = o.mijn ? B.git(wortel, ['branch', '--show-current']).trim() : null;
  if (o.mijn && !tak) throw new Error('--mijn vraagt een uitgecheckte tak.');
  const op = new Date(nu).toISOString();
  return { gemetenOp: op, duurMs: Number((process.hrtime.bigint() - begin) / 1000000n), vragenAanGithub: lezer.stand.vragen,
    tak, gemist: [...ver.gemist, ...hier.gemist],
    werk: stukken.map(({ bestanden, ...s }) => ({ ...s, bestanden: bestanden.size })),
    paren: M.paren(stukken, tak), snapshot: M.snapshot(stukken, op) };
}

const eerste = (l) => l.slice(0, 4).join(', ') + (l.length > 4 ? ', en nog ' + (l.length - 4) : '');
function druk(u, log) {
  log('\nWIE WERKT WAAR: ' + u.werk.length + ' stukken werk, gemeten in ' + (u.duurMs / 1000).toFixed(1) + ' s');
  for (const w of u.werk) log('  ' + w.naam.padEnd(38) + ' ' + String(w.bestanden).padStart(4) + (w.volledig ? '  ' : '+ ') +
    'bestanden  ' + (w.pr ? w.tak + ': ' : '') + w.titel + (w.ookAls.length ? '  (ook: ' + w.ookAls.join(', ') + ')' : ''));
  log('\nWAT VALT SAMEN' + (u.tak ? ' met ' + u.tak : ''));
  const versies = u.paren.filter((p) => p.dubbel.versie);
  for (const p of u.paren) {
    if (p.dubbel.versie) continue;
    log('  ' + p.a + '  en  ' + p.b);
    if (p.regels.length) log('    botst, zelfde regels     ' + p.regels.length + ': ' + eerste(p.regels));
    if (p.bestand.length) log('    zelfde bestand           ' + p.bestand.length + ': ' + eerste(p.bestand));
    if (p.gelijk.length) log('    exact dezelfde wijziging ' + p.gelijk.length + ': ' + eerste(p.gelijk));
    if (p.dubbel.vermoed) log('    vermoedelijk dubbel werk ' + p.dubbel.gedeeldeRegels + ' gelijke nieuwe regels (' +
      Math.round(p.dubbel.aandeel * 100) + '%)' + (p.dubbel.functies.length ? '; functies ' + eerste(p.dubbel.functies) : ''));
    if (p.onbekend.length) log('    niet vast te stellen     ' + p.onbekend.length + ': ' + eerste(p.onbekend));
    if (p.afgeleid.length) log('    opnieuw af te leiden     ' + p.afgeleid.length);
  }
  if (versies.length) log('\nHETZELFDE WERK, ANDERE VERSIE (niet allebei samenvoegen)');
  for (const p of versies) log('  ' + p.a + '  en  ' + p.b + ': ' + Math.round(p.dubbel.aandeel * 100) + '% gelijk, ' +
    p.regels.length + ' bestand(en) lopen uiteen');
  if (!u.paren.length) log('  niets gevonden; dat bewijst niet dat het werk los van elkaar staat');
  for (const g of u.gemist) log('  NIET GEMETEN ' + g.naam + ': ' + g.reden);
  log('\n  + = de lijst bestanden is afgekapt. Niet gepusht werk op een andere machine is hier niet te zien.');
}

/** 0 = gemeten, 2 = niet of niet volledig gemeten. Overlap is informatie en geen afkeuring. */
async function meekijk(args, { json = false, log = console.log, wortel = B.ROOT, ...rest } = {}) {
  try {
    const o = B.leesOpties(args), u = await meet(o, { wortel, ...rest });
    if (o.snapshot) {
      fs.mkdirSync(path.join(wortel, path.dirname(B.SNAPSHOT)), { recursive: true });
      fs.writeFileSync(path.join(wortel, B.SNAPSHOT), JSON.stringify(u.snapshot, null, 1) + '\n');
    }
    if (json) log(JSON.stringify(u, null, 1)); else druk(u, log);
    return u.gemist.length ? 2 : 0;
  } catch (e) {
    log(json ? JSON.stringify({ geldig: false, reden: e.message }) : 'Niet gemeten: ' + e.message);
    return 2;
  }
}

module.exports = { meekijk, meet, druk, afgeleidLezer };
