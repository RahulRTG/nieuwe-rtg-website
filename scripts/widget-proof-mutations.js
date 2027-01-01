#!/usr/bin/env node
'use strict';
// Alleen declaraties voor de bestaande gerichte mutatiemotor. De motor voert
// baseline, bronmutatie, assertiecontrole en herstel uit; dit levert geen bewijs.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
function declaration(directory) {
  const cases=[{
    test:'test/experience-widget-ci.test.js',module:'scripts/lib/experience/execution.js',
    find:'return proofs.filter(proof=>ids.has(proof.id));',
    replace:'return proofs.filter(proof=>ids.has(proof.id)).slice(0,1);',
    expectedFailure:'iedere geregistreerde widgetproducer moet worden uitgevoerd',
    rationale:'Bewijs dat een tweede of later aangesloten widgetproducer niet stil uit de selectie kan verdwijnen.'
  },{
    test:'test/experience-execution.test.js',module:'scripts/experience.js',
    find:"?selectionStatus:report.status)==='PROVEN_IN_SCOPE'",
    replace:"?'PROVEN_IN_SCOPE':report.status)==='PROVEN_IN_SCOPE'",
    expectedFailure:'ontbrekend of mislukt widgetbewijs mag niet slagen',
    rationale:'Bewijs dat een groene procesexit zonder volledig geldig deelbewijs wordt onderschept.'
  },{
    test:'test/vertaler-widget-work.test.js',module:'public/apps/vertaler/app/02-werk.js',
    find:'if (huidig === werkOnzeker)',replace:'if (false)',
    expectedFailure:'eigen teruglezing bevestigt de onbekende schrijf',
    rationale:'Bewijs dat een geslaagde lokale schrijf met onderbroken controle niet permanent geblokkeerd kan blijven.'
  },{
    test:'test/world-widget-owner.test.js',module:'public/shared/interface/world-widget-owner.js',
    find:'if(manager.inspect().some(function(e){return e.mounted;}))',replace:'if(false)',
    expectedFailure:'onbevestigde resume blijft meetellen',
    rationale:'Bewijs dat een achtergebleven document na een hervatfout niet uit het resourcebudget verdwijnt.'
  },{
    test:'test/edge-velocity.test.js',module:'public/ds/edge-appvlak.js',
    find:"if(dead||!beheer.inspect().some(function(e){return e.key===key&&e.state==='actief'&&e.mounted;}))return;",
    replace:"if(!beheer.inspect().some(function(e){return e.key===key&&e.state==='actief'&&e.mounted;}))return;",
    expectedFailure:'gesloten werkvlak mag geen vervolgactie starten',
    rationale:'Bewijs dat een laat hervatantwoord geen owneractie start vanuit een vernietigd wereldwerkvlak.'
  },{
    test:'test/edge-native-owner.test.js',module:'public/ds/edge-notities.js',
    find:'if(!frame||frame.contentWindow.location.pathname!==appPath)return null;',
    replace:'if(!frame)return null;',
    expectedFailure:'andere eigenaar mag geen checkpoint bevestigen',
    rationale:'Bewijs dat een achtergebleven API-object na navigatie geen geldig checkpoint van de oorspronkelijke app oplevert.'
  },{
    test:'test/appwerkt-deelmeting.test.js',module:'scripts/appwerkt.js',
    find:"const map = selectie ? path.join(wortel, 'artifacts', 'appwerkt',",
    replace:"const map = false ? path.join(wortel, 'artifacts', 'appwerkt',",
    expectedFailure:'deelmeting mag platformregister niet vervangen',
    rationale:'Bewijs dat een beperkte schermmeting niet als nieuwe platforminventaris kan worden opgeslagen.'
  },{
    test:'test/appwerkt-interne-ingang.test.js',module:'scripts/appwerkt.js',
    find:'? rij.ingang : rij.pad;',
    replace:"? rij.ingang.split('#')[0] : rij.pad;",
    expectedFailure:'aangeboden fragment mag niet verdwijnen',
    rationale:'Bewijs dat een aangeboden tab of stand niet stil als het algemene appdocument wordt gemeten.'
  },{
    test:'test/ds-edge-rahul.test.js',module:'public/shared/rahul-tab.js',
    find:"if(typeof window.RTGAppDirectoryCommand==='function'){",replace:'if(false){',
    expectedFailure:'lokale navigatie of weigering mag geen AI-uitwijk starten',
    rationale:'Bewijs dat de bestaande functiegids niet wordt overgeslagen door het gedeelde Rahul-gesprek.'
  },{
    test:'test/appwerkt-navigatielinks.test.js',module:'scripts/appwerkt.js',
    find:'Array.isArray(bediening.nietKlikbaar) && bediening.nietKlikbaar.length === 0 &&',replace:'true &&',
    expectedFailure:'mislukte bediening mag niet als volledig bewezen tellen',
    rationale:'Bewijs dat een volledige klikteller een geregistreerde bedieningsfout niet verbergt.'
  }];
  const hash=file=>createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
  return {schema:'RTG_DIRECTED_MUTATIONS/v1',
    commit:cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
    evidenceDirectory:path.resolve(directory,'evidence'),
    cases:cases.map(c=>({...c,sourceSha256:hash(c.module),testSha256:hash(c.test)}))};
}
if(require.main===module) {
  const directory=process.argv[2];
  if(!directory||!path.isAbsolute(directory))throw Error('Geef een absolute uitvoermap buiten de checkout.');
  fs.mkdirSync(directory,{recursive:true});
  const real=fs.realpathSync(directory);
  if(real===root||real.startsWith(root+path.sep)||fs.readdirSync(real).length)throw Error('Gebruik een lege uitvoermap buiten de checkout.');
  const spec=declaration(real);
  fs.writeFileSync(path.join(real,'cases.json'),JSON.stringify(spec,null,2)+'\n');
  console.log('Gerichte declaratie geschreven; uitvoeren met scripts/mutatie.js --gericht='+path.join(real,'cases.json'));
}
module.exports={declaration};
