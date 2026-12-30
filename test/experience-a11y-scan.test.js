'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');
const { scan, BUDGET_MS } = require('../scripts/experience-a11y-scan');
const { procesStart, procesLeeft, zelfdeProces } = require('../scripts/lib/afbouw-afloop');

function wereld(t, meten, oordelen) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-a11y-orchestratie-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'scripts'));
  fs.writeFileSync(path.join(root, 'scripts/a11y.js'), `
    const fs=require('node:fs');
    const deel=process.argv.find(a=>a.startsWith('--deel=')).slice(7);
    const meting=process.argv.find(a=>a.startsWith('--meting=')).slice(9);
    ${meten}
  `);
  fs.writeFileSync(path.join(root, 'scripts/a11y-oordeel.js'), `
    const fs=require('node:fs'),path=require('node:path');
    const map=process.argv[2];
    const meting=process.argv.find(a=>a.startsWith('--meting=')).slice(9);
    ${oordelen || "throw Error('het oordeel mocht niet starten');"}
  `);
  return { root, metingUit: path.join(root, 'meting.json'), timeoutMs: 10000 };
}

test('a11ycoördinator meet alle drie delen vóór het bestaande gezamenlijke oordeel', async t => {
  const opties = wereld(t, 'fs.writeFileSync(meting,JSON.stringify({deel}));', `
    const delen=fs.readdirSync(map).filter(f=>f.endsWith('.json')).sort()
      .map(f=>JSON.parse(fs.readFileSync(path.join(map,f))));
    if(delen.length!==3)throw Error('onvolledige ronde');
    fs.writeFileSync(meting,JSON.stringify(delen));
  `);
  const uit = await scan(opties);
  assert.equal(uit.status, 0, uit.log);
  assert.deepEqual(JSON.parse(fs.readFileSync(opties.metingUit)),
    [{ deel: '1/3' }, { deel: '2/3' }, { deel: '3/3' }]);
  assert.ok(BUDGET_MS < 3600000, 'eigen diagnose en opruiming vallen binnen de executorgrens');
});

test('een ontbrekende deelmeting verwijdert oud bewijs en bewaart de foutstaart', async t => {
  const opties = wereld(t, `
    console.error('proefmarker '+deel);
    if(deel!=='2/3')fs.writeFileSync(meting,JSON.stringify({deel}));
  `);
  fs.writeFileSync(opties.metingUit, '{"oud":"bewijs"}');
  const uit = await scan(opties);
  assert.equal(uit.status, 1);
  assert.equal(fs.existsSync(opties.metingUit), false);
  assert.match(uit.log, /meting ontbreekt/);
  assert.match(uit.log, /proefmarker 2\/3/);
});

test('een rood gezamenlijk oordeel kan geen eerder geschreven bestand als bewijs achterlaten', async t => {
  const opties = wereld(t, 'fs.writeFileSync(meting,JSON.stringify({deel}));', `
    fs.writeFileSync(meting,'{}');console.error('budget afgekeurd');process.exitCode=1;
  `);
  const uit = await scan(opties);
  assert.equal(uit.status, 1);
  assert.match(uit.log, /budget afgekeurd/);
  assert.equal(fs.existsSync(opties.metingUit), false);
});

test('een hangend deel geeft een eindige fout en laat zijn serverkind niet draaien', async t => {
  const opties = wereld(t, `
    const child=require('node:child_process').spawn(process.execPath,
      ['-e','setInterval(()=>{},10000)'],{stdio:'ignore'});
    fs.writeFileSync('kind-'+deel[0]+'.pid',String(child.pid));
    console.error('hangende ronde '+deel);
    setInterval(()=>{},10000);
  `);
  const uit = await scan({ ...opties, timeoutMs: 1500 });
  assert.equal(uit.status, 1);
  assert.match(uit.log, /procesbudget overschreden/);
  assert.match(uit.log, /hangende ronde/);
  assert.equal(fs.existsSync(opties.metingUit), false);
  for (const naam of ['kind-1.pid', 'kind-2.pid', 'kind-3.pid']) {
    const pid = fs.readFileSync(path.join(opties.root, naam), 'utf8');
    let staat = '';
    try { staat = execFileSync('ps', ['-o', 'stat=', '-p', pid], { encoding: 'utf8' }).trim(); }
    catch (fout) { assert.equal(fout.status, 1); }
    assert.ok(!staat || staat.startsWith('Z'), 'serverkind bleef draaien: ' + pid);
  }
});

for (const netjes of [true, false]) test('detached browserkind wordt opgeruimd bij ' +
  (netjes ? 'normale SIGTERM-afhandeling' : 'vastgelopen SIGTERM-afhandeling'), async t => {
  const opties = wereld(t, `
    const child=require('node:child_process').spawn(process.execPath,
      ['-e', 'process.on("SIGTERM",()=>{});setInterval(()=>{},10000)'],{detached:true,stdio:'ignore'});
    fs.writeFileSync('browser-'+deel[0]+'.pid',String(child.pid));
    process.on('SIGTERM',()=>{
      fs.writeFileSync('afsluiten-'+deel[0], 'ontvangen');
      ${netjes ? "process.kill(-child.pid,'SIGKILL');process.exit(1);" : ''}
    });
    setInterval(()=>{},10000);
  `);
  try {
    const uit = await scan({ ...opties, timeoutMs: 1500 });
    assert.equal(uit.status, 1);
    assert.match(uit.log, /procesbudget overschreden/);
    for (const nr of [1, 2, 3]) {
      assert.equal(fs.readFileSync(path.join(opties.root, 'afsluiten-' + nr), 'utf8'), 'ontvangen');
      const pid = fs.readFileSync(path.join(opties.root, 'browser-' + nr + '.pid'), 'utf8');
      let staat = '';
      try { staat = execFileSync('ps', ['-o', 'stat=', '-p', pid], { encoding: 'utf8' }).trim(); }
      catch (fout) { assert.equal(fout.status, 1); }
      assert.ok(!staat || staat.startsWith('Z'), 'detached browserkind bleef draaien: ' + pid);
    }
  } finally {
    for (const naam of ['browser-1.pid', 'browser-2.pid', 'browser-3.pid']) {
      try { process.kill(-Number(fs.readFileSync(path.join(opties.root, naam))), 'SIGKILL'); }
      catch (_) { /* het gemeten kind is al weg */ }
    }
  }
});

for (const afloop of ['geslaagd', 'mislukt', 'SIGKILL']) test(
  'launchbezit blijft behouden bij vroege shardexit: ' + afloop, async t => {
    const opties = wereld(t, `
      const cp=require('node:child_process');
      const server=cp.spawn(process.execPath,['-e',
        'const fs=require("node:fs"),cp=require("node:child_process");'+
        'const kind=cp.spawn(process.execPath,["-e","setInterval(()=>{},10000)"],{stdio:"ignore"});'+
        'fs.writeFileSync("kleinkind-'+deel[0]+'.pid",String(kind.pid));'+
        'process.on("SIGTERM",()=>{});setInterval(()=>{},10000);'
      ],{detached:true,stdio:'ignore'});
      fs.writeFileSync('server-'+deel[0]+'.pid',String(server.pid));
      setInterval(()=>{
        if(![1,2,3].every(n=>fs.existsSync('kleinkind-'+n+'.pid')))return;
        fs.writeFileSync(meting,JSON.stringify({deel}));
        ${afloop === 'SIGKILL' ? "process.kill(process.pid,'SIGKILL');" :
          'process.exit(' + (afloop === 'geslaagd' ? 0 : 1) + ');'}
      },20);
    `, "fs.writeFileSync(meting,'{}');");
    try {
      const uit = await scan(opties);
      assert.equal(uit.status, afloop === 'geslaagd' ? 0 : 1, uit.log);
      assert.equal(fs.existsSync(opties.metingUit), afloop === 'geslaagd');
      for (const nr of [1, 2, 3]) for (const soort of ['server', 'kleinkind']) {
        const pid = fs.readFileSync(path.join(opties.root, soort + '-' + nr + '.pid'), 'utf8');
        let staat = '';
        try { staat = execFileSync('ps', ['-o', 'stat=', '-p', pid], { encoding: 'utf8' }).trim(); }
        catch (fout) { assert.equal(fout.status, 1); }
        assert.ok(!staat || staat.startsWith('Z'), soort + ' bleef na vroege shardexit draaien: ' + pid);
      }
    } finally {
      for (const nr of [1, 2, 3]) for (const soort of ['server', 'kleinkind']) {
        try { process.kill(Number(fs.readFileSync(path.join(opties.root, soort + '-' + nr + '.pid'))), 'SIGKILL'); }
        catch (_) { /* uitsluitend eigen fixtureprocessen */ }
      }
    }
  });

test('een launchjournal met een andere starttijd raakt het huidige proces met dat PID niet', async t => {
  const controle = spawn(process.execPath, ['-e', 'setInterval(()=>{},10000)'], { stdio: 'ignore' });
  try {
    const start = procesStart(controle.pid);
    assert.ok(Number.isSafeInteger(start));
    const opties = wereld(t, `
      fs.appendFileSync(meting.replace('.json','.processen'),
        JSON.stringify({pid:${controle.pid},start:${start + 1}})+'\\n');
      fs.writeFileSync(meting,JSON.stringify({deel}));
    `, "fs.writeFileSync(meting,'{}');");
    const uit = await scan(opties);
    assert.equal(uit.status, 0, uit.log);
    assert.equal(procesLeeft(controle.pid), true, 'een hergebruikt PID is geen eigen launch');
  } finally { controle.kill('SIGKILL'); }
});

for (const kleinEnv of [false, true]) test('een gestopte detached leider laat geen levend kleinkind achter: ' +
  (kleinEnv ? 'expliciete kindomgeving' : 'geërfde kindomgeving'), async t => {
  const identiteitModule = require.resolve('../scripts/lib/afbouw-afloop');
  const opties = wereld(t, `
    const cp=require('node:child_process');
    const bron=${JSON.stringify(identiteitModule)};
    const leider=cp.spawn(process.execPath,['-e',
      'const fs=require("node:fs"),cp=require("node:child_process");'+
      'const {procesStart}='+'requ'+'ire('+JSON.stringify(bron)+');'+
      'const kind=cp.spawn(process.execPath,["-e","setInterval(()=>{},10000)"],{stdio:"ignore"});'+
      'fs.writeFileSync("grand-'+deel[0]+'.json",JSON.stringify({pid:kind.pid,start:procesStart(kind.pid)}));'+
      'process.exit(0);'
    ],{detached:true,stdio:'ignore'${kleinEnv ? ',env:{PATH:process.env.PATH}' : ''}});
    leider.once('exit',()=>fs.writeFileSync(meting,JSON.stringify({deel})));
  `, "fs.writeFileSync(meting,'{}');");
  try {
    const uit = await scan(opties);
    assert.equal(uit.status, 0, uit.log);
    for (const nr of [1, 2, 3]) {
      const p = JSON.parse(fs.readFileSync(path.join(opties.root, 'grand-' + nr + '.json')));
      assert.equal(zelfdeProces(p), false, 'kleinkind bleef na zijn leider leven: ' + p.pid);
    }
  } finally {
    for (const nr of [1, 2, 3]) {
      const bestand = path.join(opties.root, 'grand-' + nr + '.json');
      if (!fs.existsSync(bestand)) continue;
      const p = JSON.parse(fs.readFileSync(bestand));
      if (zelfdeProces(p)) process.kill(p.pid, 'SIGKILL');
    }
  }
});

/* DE DELEN VAN ANDERE MACHINES. De proef mag een aanlevering alleen gebruiken
   als alle drie delen er precies een keer zijn en bij deze kandidaat en deze
   CI-ronde horen. Elke andere aanlevering zakt, en er wordt nooit alsnog zelf
   gemeten: dan zou een kapotte overdracht onzichtbaar blijven. */
const { meetDeel } = require('../scripts/experience-a11y-deel');
const { schrijf } = require('../scripts/lib/experience/a11y-delen');
const KANDIDAAT = { commit: 'a'.repeat(40), sourceHash: 'b'.repeat(64), run: 'ronde-7' };
const NIET_METEN = "fs.writeFileSync('gemeten-'+deel[0],'ja');process.exit(1);";
const TEL = `
  const delen=fs.readdirSync(map).filter(f=>f.endsWith('.json')).sort()
    .map(f=>JSON.parse(fs.readFileSync(path.join(map,f))));
  if(process.argv[3]!=='--delen=3')throw Error('zonder deelgetal');
  fs.writeFileSync(meting,JSON.stringify(delen));`;
function lever(root, aanpassen = {}) {
  const map = path.join(root, 'delen');
  for (const nummer of [1, 2, 3]) {
    const a = aanpassen[nummer];
    if (a === null) continue;
    schrijf(path.join(map, 'experience-a11y-deel-' + nummer, 'deel.json'),
      { nummer, delen: 3, ...KANDIDAAT, meting: { deel: nummer + '/3' }, ...a });
  }
  return map;
}

test('drie passende delen van andere machines gaan naar het ene gezamenlijke oordeel, zonder nieuwe meting', async t => {
  const opties = wereld(t, NIET_METEN, TEL);
  const uit = await scan({ ...opties, aangeleverd: lever(opties.root), kandidaat: KANDIDAAT });
  assert.equal(uit.status, 0, uit.log);
  assert.deepEqual(JSON.parse(fs.readFileSync(opties.metingUit)), [{ deel: '1/3' }, { deel: '2/3' }, { deel: '3/3' }]);
  assert.deepEqual(fs.readdirSync(opties.root).filter(f => f.startsWith('gemeten-')), []);
});

for (const [wat, aanpassen, reden] of [
  ['een ontbrekend deel', { 2: null }, /A11Y_DEEL_ONTBREEKT: 2\/3/],
  ['een deel van een andere commit', { 2: { commit: 'c'.repeat(40) } }, /ANDERE_COMMIT/],
  ['een deel van andere bron', { 3: { sourceHash: 'c'.repeat(64) } }, /ANDERE_BRON/],
  ['een deel uit een andere CI-ronde', { 1: { run: 'ronde-6' } }, /ANDERE_RONDE/],
  ['tweemaal hetzelfde deel', { 2: { nummer: 1, meting: { deel: '1/3' } } }, /DEEL_DUBBEL: 1\/3/],
  ['een andere verdeling', { 2: { delen: 4, meting: { deel: '2/4' } } }, /NUMMER_ONGELDIG/],
  ['een envelop met de meting van een ander deel', { 2: { meting: { deel: '3/3' } } }, /NUMMER_ONGELDIG/]
]) test('aanlevering geweigerd: ' + wat, async t => {
  const opties = wereld(t, NIET_METEN);
  fs.writeFileSync(opties.metingUit, '{"oud":"bewijs"}');
  const uit = await scan({ ...opties, aangeleverd: lever(opties.root, aanpassen), kandidaat: KANDIDAAT });
  assert.equal(uit.status, 1);
  assert.match(uit.log, reden);
  assert.equal(fs.existsSync(opties.metingUit), false, 'oud bewijs blijft niet staan');
  assert.deepEqual(fs.readdirSync(opties.root).filter(f => f.startsWith('gemeten-')), [], 'geen stille eigen meting');
});

test('een lege of ontbrekende map, een vreemd bestand en een onbekende kandidaat zijn geen aanlevering', async t => {
  const opties = wereld(t, NIET_METEN);
  const probeer = async (aangeleverd, kandidaat = KANDIDAAT) => {
    const uit = await scan({ ...opties, aangeleverd, kandidaat });
    assert.equal(uit.status, 1);
    return uit.log;
  };
  assert.match(await probeer(''), /A11Y_DELEN_ONTBREKEN/);
  assert.match(await probeer(path.join(opties.root, 'weg')), /A11Y_DELEN_ONTBREKEN/);
  const map = lever(opties.root);
  assert.match(await probeer(map, {}), /KANDIDAAT_ONBEKEND/);
  fs.writeFileSync(path.join(map, 'z.json'), '{"deel":"1/3"}');
  assert.match(await probeer(map), /A11Y_DEEL_ONBEKEND/);
  fs.writeFileSync(path.join(map, 'z.json'), '{');
  assert.match(await probeer(map), /A11Y_DEEL_ONLEESBAAR/);
});

test('een los deel meet alleen zichzelf, oordeelt niet en bindt zijn meting aan de kandidaat', async t => {
  const opties = wereld(t, "fs.writeFileSync('gemeten-'+deel[0],'ja');fs.writeFileSync(meting,JSON.stringify({deel}));");
  const uit = path.join(opties.root, 'uit/deel-2.json');
  const bron = () => ({ commit: KANDIDAAT.commit, sourceHash: KANDIDAAT.sourceHash });
  const resultaat = await meetDeel({ deel: '2/3', uit, root: opties.root, bron, timeoutMs: 10000 });
  assert.equal(resultaat.status, 0, resultaat.log);
  assert.deepEqual(fs.readdirSync(opties.root).filter(f => f.startsWith('gemeten-')), ['gemeten-2']);
  const envelop = JSON.parse(fs.readFileSync(uit));
  assert.deepEqual([envelop.nummer, envelop.delen, envelop.commit, envelop.sourceHash, envelop.meting],
    [2, 3, KANDIDAAT.commit, KANDIDAAT.sourceHash, { deel: '2/3' }]);
  assert.deepEqual(fs.readdirSync(path.dirname(uit)), ['deel-2.json'], 'geen losse ruwe meting naast de envelop');
  for (const deel of ['', '0/3', '4/3', '1/4', '2']) {
    await assert.rejects(meetDeel({ deel, uit, root: opties.root, bron }), /--deel verwacht N\/3/);
  }
});

test('een deel dat zakt of waarvan de bron onderweg verandert, laat geen envelop achter', async t => {
  const opties = wereld(t, "fs.writeFileSync(meting,JSON.stringify({deel}));");
  const uit = path.join(opties.root, 'uit/deel-1.json');
  let keer = 0;
  const bron = () => ({ commit: KANDIDAAT.commit, sourceHash: String(keer++) });
  fs.mkdirSync(path.dirname(uit)); fs.writeFileSync(uit, '{"oud":"bewijs"}');
  await assert.rejects(meetDeel({ deel: '1/3', uit, root: opties.root, bron, timeoutMs: 10000 }), /veranderde tijdens de meting/);
  assert.deepEqual(fs.readdirSync(path.dirname(uit)), []);
  const kapot = wereld(t, "console.error('deel stuk');process.exit(1);");
  const weg = path.join(kapot.root, 'deel.json');
  const resultaat = await meetDeel({ deel: '1/3', uit: weg, root: kapot.root, bron: () => KANDIDAAT, timeoutMs: 10000 });
  assert.equal(resultaat.status, 1);
  assert.match(resultaat.log, /deel stuk/);
  assert.equal(fs.existsSync(weg), false);
});
