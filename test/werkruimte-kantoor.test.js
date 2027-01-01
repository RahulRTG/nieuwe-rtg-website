'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const bron=fs.readFileSync(path.join(__dirname,'../public/apps/werkruimte.html'),'utf8');
const personeel=fs.readFileSync(path.join(__dirname,'../public/apps/personeel.html'),'utf8');
const personeelJs=fs.readFileSync(path.join(__dirname,'../public/apps/personeel.js'),'utf8');
const office=fs.readFileSync(path.join(__dirname,'../public/apps/office.html'),'utf8');
const agenda=fs.readFileSync(path.join(__dirname,'../public/apps/agenda.html'),'utf8');
const notities=fs.readFileSync(path.join(__dirname,'../public/apps/notities.html'),'utf8');
const bestanden=fs.readFileSync(path.join(__dirname,'../public/apps/bestanden.html'),'utf8');
const klok=fs.readFileSync(path.join(__dirname,'../public/shared/klok.js'),'utf8');
const cookie=fs.readFileSync(path.join(__dirname,'../public/shared/cookie.js'),'utf8');
const werelden=fs.readFileSync(path.join(__dirname,'../public/shared/rtg-edge-worlds.js'),'utf8');

test('RTG Work OS opent de echte kantoorsoftware als zelfstandige surfaces',()=>{
  for(const url of ['/apps/kantoor.html','/apps/kantoren.html','/apps/personeel.html?kantoor=1',
    '/apps/office.html?werk=kantoor','/apps/agenda.html','/apps/rtmail.html',
    '/apps/bestanden.html','/apps/backoffice.html','/apps/command.html'])assert.ok(werelden.includes(url),url);
  assert.match(bron,/gebied.*kantoor/);
  assert.match(bron,/appsVan\('work'\)/);
  assert.match(bron,/RTGEdgeWorlds\[wereld\]\.all/);
  assert.match(bron,/data-rtg-schil="standaard"/);
});

test('de kantoorstand blijft een meubelplan en maakt AI niet verplicht',()=>{
  assert.match(bron,/alle[\s\S]*handelingen blijven zonder AI volledig bruikbaar/);
  assert.doesNotMatch(bron,/anthropic|openai|claude/i);
  assert.match(bron,/RTGSchil\.open/);
});

test('de originele personeelsklok blijft volledig binnen een Work OS-paneel',()=>{
  assert.match(personeel,/window\.self!==window\.top/);
  assert.match(personeel,/data-rtg-oppervlak="1"[\s\S]*--rtg-klok-maat:min\(12\.75rem,45vh,66vw\)/);
  assert.match(personeel,/data-rtg-oppervlak="1"[\s\S]*justify-content:flex-start/);
  assert.match(personeel,/data-rtg-oppervlak="1"\] #gateStep\{margin-top:\.65rem;/);
  assert.match(personeel,/data-rtg-oppervlak="1"\] #gate \.badge\{display:none;/);
  assert.doesNotMatch(personeel,/data-rtg-oppervlak="1"\][^}]*\.rr-naam/);
  assert.match(klok,/naam\.textContent = 'RAHUL TRAVEL GROUP'/);
});

test('de kantooraccount-ingang kan niet dubbel worden toegevoegd',()=>{
  assert.match(personeelJs,/if \(\$\('#kaAccountVerder'\)\) return;/);
  assert.match(personeelJs,/b\.id = 'kaAccountVerder'/);
});

test('RTG Office gebruikt in Work OS geen dubbele of uitgerekte bovenbalk',()=>{
  assert.match(office,/window\.self!==window\.top/);
  assert.match(office,/href="\/ds\/rtg-ds\.css"/);
  const ds=fs.readFileSync(path.join(__dirname,'../public/ds/rtg-ds.css'),'utf8');
  assert.ok(ds.includes('componenten/office-editor.css'));
  assert.match(fs.readFileSync(path.join(__dirname,'../public/ds/componenten/office-editor.css'),'utf8'),/\.ds-office\[data-ios-uit\] \.kop\{display:none;/);
  assert.match(office,/body\.setAttribute\('data-ios-uit',''\)/);
});

test('de standaard schil draagt navigatie over aan Edge System en geeft apps het hele werkvlak',()=>{
  const schilJs=fs.readFileSync(path.join(__dirname,'../public/shared/rtg-schil.js'),'utf8');
  const schilCss=fs.readFileSync(path.join(__dirname,'../public/shared/rtg-schil.css'),'utf8');
  assert.match(schilJs,/el\('nav', 'rtg-tabbar'/);
  assert.match(schilJs,/el\('nav', 'rtg-onderbalk'/);
  assert.match(schilJs,/if \(standaard\(\)\)[\s\S]*zet\(schil\.console, 0, 0, 0, 0\)/);
  assert.match(schilJs,/if \(schil\.tabs\) zet\(schil\.tabs, 0, 0, 0, 0\)/);
  assert.match(schilJs,/if \(schil\.onderbalk\) zet\(schil\.onderbalk, 0, 0, 0, 0\)/);
  assert.match(schilJs,/r === sr - 1 \? m\.h - r \* sh : sh/);
  assert.doesNotMatch(bron,/\.rtg-werkruimte\{display:none;\}/,
    'Work OS mag op mobiel niet verdwijnen');
  assert.match(schilJs,/Sluit ' \+ esc\(s\.naam\)/);
  assert.match(schilCss,/data-rtg-schil="standaard"[\s\S]*\.rtg-console/);
  assert.match(schilCss,/data-rtg-schil="standaard"[\s\S]*\.rtg-tab\[data-actief\]/);
  assert.match(schilCss,/data-rtg-schil="standaard"[\s\S]*\.rtg-onderbalk/);
  assert.match(cookie,/window\.self !== window\.top/,'surfaces mogen geen dubbele opslagmelding tonen');
  assert.match(cookie,/var BODEM = '--ds-cookie-bodem'/,
    'de opslagmelding mist de centrale variabele voor vaste schermlagen');
  assert.match(cookie,/getComputedStyle\(n\)\.position !== 'fixed'/,
    'de opslagmelding meet niet of een onderliggende balk werkelijk vast staat');
  assert.match(cookie,/Math\.ceil\(b\.height\) \+ 'px'/,
    'de opslagmelding gebruikt niet de werkelijke hoogte van de vaste schermlaag');
  const cookieCss=fs.readFileSync(path.join(__dirname,'../public/ds/componenten/cookie.css'),'utf8');
  assert.match(cookieCss,/var\(--ds-cookie-bodem, 0px\)/,
    'de centrale cookiecomponent gebruikt de gemeten veilige bodem niet');
});

test('Agenda, Notities en Bestanden dragen dezelfde editorial inhoud in en buiten Work OS',()=>{
  for(const [naam,pagina] of [['Agenda',agenda],['Notities',notities],['Bestanden',bestanden]]){
    assert.match(pagina,/<html[^>]*data-ds="1"/,naam+' staat niet op het centrale Design System');
    assert.match(pagina,/href="\/ds\/rtg-ds\.css"/,naam+' mist de centrale DS-uitvoerlaag');
    assert.match(pagina,/class="[^"]*ds-dagkamer/,naam+' mist het gedeelde dagkamerpatroon');
    assert.match(pagina,/data-rtg-editorial-room=/,naam+' mist zijn editorial identiteit');
    assert.match(pagina,/src="\/shared\/rtg-daily\.js"/,naam+' mist de gedeelde daily-runtime');
    assert.match(pagina,/data-kantoor-tool=/,naam+' mist zijn toolcontext');
    assert.match(pagina,/dataset\.rtgOppervlak='1'/,naam+' verbergt dubbele chrome niet');
    assert.match(pagina,/body\.setAttribute\('data-ios-uit',''\)/,naam+' mag geen tweede mobiele appbalk maken');
    assert.match(pagina,/id="dailyIntro"/,naam+' mist zijn inhoudelijke introductie');
    assert.doesNotMatch(pagina,/class="kantoor-intro"/,naam+' krijgt geen dubbele introductie');
  }
  const ds=fs.readFileSync(path.join(__dirname,'../public/ds/rtg-ds.css'),'utf8');
  assert.ok(ds.includes('componenten/office-workflow.css'));
  const workflow=fs.readFileSync(path.join(__dirname,'../public/ds/componenten/office-workflow.css'),'utf8');
  assert.match(workflow,/\.ds-office #presWrap\{grid-template-columns:12\.5rem minmax\(0,1fr\)/);
  assert.match(workflow,/@container rtg-office \(max-width:820px\)[^]*\.ds-office #presWrap\{grid-template-columns:1fr/);
  assert.doesNotMatch(office,/presentation-enterprise\.css/);
});
