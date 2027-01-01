#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {candidate,untrackedInputs} = require('./lib/experience/evidence');
const {build,validate,serializeRegistry} = require('./lib/experience/coverage');
const {selectie} = require('./lib/schermbronnen');

const ROOT = path.join(__dirname,'..');
const TARGET = path.join(ROOT,'EXPERIENCEWERKT.json');
const contract = JSON.parse(fs.readFileSync(path.join(ROOT,'experience-architecture/coverage-contract.json'),'utf8'));
const signatures = JSON.parse(fs.readFileSync(path.join(ROOT,'experience-architecture/signatures.json'),'utf8'));
const args = new Set(process.argv.slice(2));
if (['--write','--check','--gate'].filter(arg=>args.has(arg)).length > 1) {
  console.error('BLOCKED: kies één Experience-coverage-modus'); process.exit(2);
}
const evidencePath = process.env.RTG_EXPERIENCE_EVIDENCE;
const evidence = evidencePath && fs.existsSync(evidencePath) ? JSON.parse(fs.readFileSync(evidencePath,'utf8')) : {version:1,records:[]};
if (args.has('--write')) {
  const untracked = untrackedInputs(ROOT);
  if (untracked.length) {
    console.error('BLOCKED: Experience-register bevat onbekende broninvoer; voeg deze bewust toe of verwijder haar:\n' +
      untracked.map(file => ' - ' + file).join('\n'));
    process.exit(2);
  }
}
const clean = args.has('--gate') ? candidate(ROOT) : null;
if (clean && !clean.ok) { console.error('BLOCKED: ' + clean.reason); process.exit(2); }
const candidateCommit = clean ? clean.commit : null;
const report = build(ROOT,{contract,signatures,evidence,commit:candidateCommit});
const errors = validate(ROOT,report,contract,signatures);
const text = serializeRegistry(report);

if (errors.length) {
  for (const error of errors) console.error('NIET OK: ' + error);
  process.exit(1);
}
if (args.has('--write')) {
  fs.writeFileSync(TARGET,text);
  const widgets=report.widgetMaturity.summary;
  console.log('Widgets: '+widgets.sourcePreviews+' bronpreviews, '+widgets.ownerSurfaces+' native werkvlakken, '+widgets.unconnected+' niet aangesloten; '+widgets.qualified+'/'+widgets.entries+' volledig gekwalificeerd.');
  console.log('EXPERIENCEWERKT.json afgeleid: ' + report.summary.logicalApps.total + ' apps, ' + report.summary.screens.total + ' schermen.');
} else if (args.has('--check')) {
  if (!fs.existsSync(TARGET) || fs.readFileSync(TARGET,'utf8') !== text) {
    console.error('NIET OK: EXPERIENCEWERKT.json loopt achter op de bron. Draai npm run experience:coverage:write.');
    process.exit(1);
  }
  const bronnen = selectie('app-documenten', ROOT).verantwoording;
  console.log('OK: Experience-register klopt binnen het app-documentbereik (' + report.summary.logicalApps.total + ' apps, ' + report.summary.screens.total + ' schermen).');
  console.log('Bronbereik: ' + bronnen.geselecteerd + '/' + bronnen.totaal + ' fysieke HTML-bronnen; ' + bronnen.nietGeselecteerd.length + ' documenten buiten het appbereik blijven afzonderlijk te kwalificeren. Dit is geen gereedheidsbewijs.');
} else if (args.has('--gate')) {
  const after = candidate(ROOT);
  if (!after.ok || after.commit !== candidateCommit) { console.error('BLOCKED: kandidaat wijzigde tijdens de controle'); process.exit(2); }
  console.log(JSON.stringify(report.summary));
  if (report.status !== 'PROVEN') {
    console.error('NIET OK: Premium Ready is fail-closed; ontbrekend, vervallen, geblokkeerd of niet-menselijk bewijs telt niet als geslaagd.');
    process.exit(1);
  }
  console.log('OK: alle toepasselijke APPWERKT- en EXPERIENCEWERKT-voorwaarden moeten op dezelfde kandidaatversie worden samengesteld door de vrijgavepoort.');
} else process.stdout.write(text);
