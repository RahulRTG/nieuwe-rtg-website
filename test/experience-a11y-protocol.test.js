'use strict';

/* Echte Node-TAP en de echte producer/adapter, met een synthetische scan als
   protocolfixture. Deze toets meet geen browser en maakt geen releasebewijs. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const typed = require('../scripts/lib/experience/typed');
const contract = require('../experience-architecture/coverage-contract.json');
const signatures = require('../experience-architecture/signatures.json');
const sourceHash = '0'.repeat(64), commit = '0'.repeat(40);

function producer(t, body) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-a11y-protocol-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const preload = path.join(map, 'scanfixture.cjs');
  fs.writeFileSync(preload, `
    const fs=require('node:fs');
    require.cache[${JSON.stringify(require.resolve('../scripts/experience-a11y-scan'))}]=
      {exports:{scan:async({metingUit})=>{${body}}}};
  `);
  const env = { ...process.env, RTG_EXPERIENCE_SOURCE: sourceHash, RTG_EXPERIENCE_COMMIT: commit };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath,
    ['--require', preload, '--test', '--test-reporter=tap', path.join(__dirname, 'experience-a11y.proof.test.js')], {
      env, encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024
    });
}

test('een producentfout wordt één benoemde mislukte proef, geen nulmeting of vervolgcascade', t => {
  const run = producer(t, "return {status:1,log:'ONVOLLEDIG_DEEL_PROEFMARKER'};");
  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /^not ok 1 - volledige a11y-scan leverde een leesbare meting$/m);
  assert.match(run.stdout, /ONVOLLEDIG_DEEL_PROEFMARKER/);
  assert.match(run.stdout, /^# tests 1$/m);
  assert.doesNotMatch(run.stdout, /A11y desktop contrast:/);
});

test('de echte geneste producer-TAP bindt alle schermcellen zonder duplicaten of ontbrekende observaties te accepteren', t => {
  const run = producer(t, `
    const a11y=require(${JSON.stringify(require.resolve('../scripts/lib/experience/a11y'))});
    const coverage=require(${JSON.stringify(require.resolve('../scripts/lib/experience/coverage'))});
    const routes=coverage.screenInventory(${JSON.stringify(path.join(__dirname, '..'))}).map(s=>s.route).concat('/site/404.html');
    const row={
      states:Object.fromEntries(a11y.STATES.map(s=>[s,{measured:true,structural:0,contrast:0}])),
      themes:Object.fromEntries(a11y.THEMES.map(s=>[s,{measured:true,structural:0,contrast:0}])),
      mobile:Object.fromEntries(['rechts','links'].map(s=>[s,{measured:true,overflow:false,empty:false,barsOutside:0}])),
      touchTargets:Object.fromEntries(['mobile','tablet'].map(s=>[s,{measured:true,belowPremiumMinimum:0}])),
      tablet:{measured:true,overflow:false}
    };
    fs.writeFileSync(metingUit,JSON.stringify({schemaVersion:2,browser:{name:'chromium',version:'145.0.1'},
      paginas:routes.length,routes:Object.fromEntries(routes.map(r=>[r,row]))}));
    return {status:0,log:'synthetische protocolfixture, geen browserbewijs'};
  `);
  assert.equal(run.status, 0, (run.error?.message || '') + run.stderr + run.stdout.slice(-2000));
  assert.match(run.stdout, /^    # RTG_EXPERIENCE_OBSERVATION /m, 'native Node-TAP springt subtestdiagnostics in');
  const proof = { id: 'screen-accessibility', test: 'test/experience-a11y.proof.test.js', timeoutMs: 3600000 };
  const prepare = log => typed.prepare(contract, signatures, proof, log, sourceHash, commit);
  let cells;
  assert.doesNotThrow(() => { cells = prepare(run.stdout); },
    'de volledige echte Node-TAP moet als geldige protocolinvoer worden aanvaard');
  assert.equal(cells.length, 1540);
  assert.equal(new Set(cells.map(cell => cell.scope.id)).size, 1540);
  const observation = run.stdout.split('\n').find(line => line.includes('# RTG_EXPERIENCE_OBSERVATION '));
  assert.throws(() => prepare(run.stdout.replace(observation, '')), /EXACT_OBSERVATION_MISSING/);
  assert.throws(() => prepare(run.stdout + '\n' + observation), /EXACT_OBSERVATION_MISSING/);
});
