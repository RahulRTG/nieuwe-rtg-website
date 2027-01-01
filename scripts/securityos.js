#!/usr/bin/env node
'use strict';
// SecurityOS kiest de domeinproeven. De bestaande voorbereiding bezit bron,
// hostlease en kindprocessen; deze lokale uitslag is geen vrijgaveautoriteit.
const fs = require('node:fs');
const path = require('node:path');
const P = require('./lib/pr-voorbereiding');
const slots = require('./lib/voorbereidingsslot');
const { schrijf } = require('./lib/voorbereidingsrapport');
const { inventaris } = require('./lib/securityos-inventaris');
const { lokaleOmgeving } = require('./lib/suite-pg');
const { duidUitslag } = require('./controls');
const ROOT = path.join(__dirname, '..');
const tests = Object.freeze(['test/securityos-beoordeling.test.js', 'test/securityos-meetgrenzen.test.js',
  'test/securityos-inventaris.test.js', 'test/securityos-privacycontracten.test.js', 'test/securityos-uitvoering.test.js', 'test/controls.test.js',
  'test/incidentcontrole-conflict.test.js', 'test/incidentcontrole.test.js', 'test/incidentcontrole-route.test.js',
  'test/beschermstand.test.js', 'test/kluis-rotatie.test.js', 'test/crypto-inventaris.test.js', 'test/rust.test.js']);
const GRENS = 'Gerichte lokale regressies en gedeeltelijke acceptatielogica; geen volledige T01-T54, browser-, Rust-, PostgreSQL- of containerkwalificatie.';

function controle(root) {
  const nu = inventaris(root);
  const opgeslagen = JSON.parse(fs.readFileSync(path.join(root, 'SECURITYOS.json'), 'utf8'));
  if (JSON.stringify(nu) !== JSON.stringify(opgeslagen))
    throw Error('SecurityOS-inventaris verouderd: voer npm run securityos:inventaris uit.');
  return nu;
}
function archiveer(map) {
  if (!fs.existsSync(path.join(map, 'verificatie.json'))) return;
  const historie = path.join(map, 'historie');
  fs.mkdirSync(historie, { recursive:true });
  const oud = fs.mkdtempSync(path.join(historie, 'ronde-'));
  for (const naam of ['verificatie.json', 'verificatie.tap']) {
    const p = path.join(map, naam);
    if (fs.existsSync(p)) fs.renameSync(p, path.join(oud, naam));
  }
}
async function toets(root, opties) {
  return slots.metHost(root, async () => {
    const bron = P.kandidaat(root), map = path.join(root, '.release/securityos');
    fs.mkdirSync(map, { recursive:true, mode:0o700 });
    archiveer(map);
    const rapportpad = path.join(map, 'verificatie.json'), tapPad = path.join(map, 'verificatie.tap');
    const gestart = Date.now(), selectie = opties.tests || tests;
    const rapport = { formaat:'rtg-securityos-lokale-verificatie-v2', kandidaat:bron,
      begonnen:new Date(gestart).toISOString(), stand:'BEZIG', geslaagd:false,
      tests:selectie, commando:'node scripts/securityos.js --toets',
      omgeving:{ soort:'geïsoleerde lokale testfixtures', NODE_ENV:'test', RTG_EXTERNE_AI_UIT:'1',
        verwijderd:['DATABASE_URL', 'PG_URL', 'REDIS_URL', 'RTG_STORE'] },
      grens:GRENS, productievrijgave:false };
    schrijf(rapportpad, rapport);
    try {
      const vroeg = await P.bronpoort(root, { stappen:opties.stappen, signaal:opties.signaal });
      P.zelfde(root, bron);
      rapport.voorbereiding = { pad:path.relative(root, vroeg.rapportPad),
        ronde:vroeg.ronde, rapportHash:vroeg.rapportHash, hergebruikt:vroeg.hergebruikt };
      controle(root);
      if (!Array.isArray(selectie) || !selectie.length || selectie.some(f =>
        typeof f !== 'string' || !fs.statSync(path.join(root, f)).isFile()))
        throw Error('De verplichte SecurityOS-toetsselectie is leeg of onvolledig.');
      const env = { ...lokaleOmgeving(process.env), NODE_ENV:'test', RTG_EXTERNE_AI_UIT:'1',
        DATABASE_URL:undefined, PG_URL:undefined, REDIS_URL:undefined, RTG_STORE:undefined,
        NODE_TEST_CONTEXT:undefined };
      P.zelfde(root, bron);
      const fd = fs.openSync(tapPad, 'wx', 0o600);
      let r;
      try {
        r = await slots.proces(process.execPath,
          ['--test', '--test-concurrency=1', '--test-reporter=tap', ...selectie],
          { cwd:root, env, stdio:['ignore', fd, fd], timeout:opties.timeoutMs || 300000, signaal:opties.signaal });
      } finally { fs.closeSync(fd); }
      const tap = fs.readFileSync(tapPad);
      rapport.uitslag = duidUitslag(tap.toString());
      rapport.exitcode = r.status; rapport.signaal = r.signal;
      rapport.artefact = { pad:path.relative(root, tapPad), sha256:P.hash(tap) };
      if (r.error) throw r.error;
      P.zelfde(root, bron);
      rapport.bronOngewijzigd = true;
      rapport.geslaagd = r.status === 0 && !r.signal && rapport.uitslag.staat === 'GROEN';
      rapport.stand = rapport.geslaagd ? 'GESLAAGD' : 'GEZAKT';
    } catch (e) {
      rapport.stand = 'GEBLOKKEERD'; rapport.fout = e.message;
      try { P.zelfde(root, bron); rapport.bronOngewijzigd = true; }
      catch (_) { rapport.bronOngewijzigd = false; }
    } finally {
      rapport.duurMs = Date.now() - gestart;
      schrijf(rapportpad, rapport);
    }
    return rapport;
  }, { hostslot:opties.hostslot, signaal:opties.signaal });
}
// Opties zijn uitsluitend de bestaande lokale fixturegrens. De CLI heeft
// geen bypass voor bronstappen, testselectie of hostslot.
async function hoofd(args, opties = {}) {
  if (args.length !== 1 || !['--inventaris', '--controle', '--toets', '--vrijgave'].includes(args[0]))
    throw Error('Gebruik --inventaris, --controle, --toets of --vrijgave.');
  const root = opties.root || ROOT;
  if (args[0] === '--vrijgave') {
    const nu = controle(root);
    return { geslaagd:false, productievrijgave:false, privacytelling:nu.privacytelling,
      privacyblokkades:nu.privacycontracten.map(c => ({ id:c.id, status:c.status, fouten:c.fouten })),
      fout:'RS-5 geblokkeerd: onafhankelijke bewijsverificatie, volledige aansluiting en praktijkbewijzen ontbreken.' };
  }
  if (args[0] === '--inventaris') { schrijf(path.join(root, 'SECURITYOS.json'), inventaris(root)); return { inventaris:true }; }
  if (args[0] === '--controle') { controle(root); return { gecontroleerd:true }; }
  return toets(root, opties);
}
if (require.main === module) hoofd(process.argv.slice(2)).then(r => {
  console.log(JSON.stringify(r));
  if (r.geslaagd === false) { if (r.fout) console.error(r.fout); process.exitCode = 1; }
}).catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { hoofd, tests };
