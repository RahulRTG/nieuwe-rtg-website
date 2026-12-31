/* De widgetuitsnede van dezelfde Experience-bewijslaag. Een bronpreview is
   aansluitwerk; alleen zeven gekwalificeerde proeven sluiten een ingang af. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {assessCells} = require('./dimensions');
const IDS = ['source-data','access-rights','direct-actions','unfinished-work',
  'interruption-recovery','rahul-context','resource-bounds'];
const SCENARIOS = [
  ['owner-read','freshness','empty-partial'],
  ['unauthenticated','wrong-principal','revocation'],
  ['owner-result','duplicate','rejected','unknown'],
  ['surface-switch','durable-checkpoint','save-failure','owner-isolation'],
  ['offline','restart','reconcile','reauthorize'],
  ['explicit-scope','minimal-payload','revoked-scope','execution-boundary'],
  ['idle','bounded-reads','owner-pause','dispose','measurement']
];
function worst(rows) { return ['FAILED','BLOCKED','STALE','NOT_TESTED'].find(s=>rows.some(r=>r.status===s)) || 'PROVEN'; }
function build(root, {contract, evidence, source, candidate}) {
  const checks = contract.livingWidgetChecks;
  if (!Array.isArray(checks) || checks.length !== IDS.length ||
      checks.some((c, i) => c.id !== IDS[i] || !c.label || c.dimension !== (i === 6 ? 'fluidity' : 'continuity')))
    throw new Error('LIVING_WIDGET_CONTRACT_INCOMPLETE');
  checks.forEach((check,i)=>{
    const cases=check.scenarios;
    if(!Array.isArray(cases)||cases.length<SCENARIOS[i].length||
      new Set(cases.map(s=>s.id)).size!==cases.length||
      SCENARIOS[i].some(id=>!cases.some(s=>s.id===id))||
      cases.some(s=>!s.acceptance||!/^[a-z][a-z-]+$/.test(s.id)))
      throw new Error('LIVING_WIDGET_SCENARIOS_INCOMPLETE:'+check.id);
  });
  const catalogPath=path.join(root,'public/shared/interface/world-widget-catalog.json');
  const dataPath=path.join(root,'public/shared/interface/world-widget-data.js');
  if (!fs.existsSync(catalogPath) || !fs.existsSync(dataPath)) return {version:1,
    candidateCommit:candidate,sourceHash:source,status:'BLOCKED',reason:'WIDGET_INVENTORY_MISSING',
    summary:{entries:null,sourcePreviews:null,qualified:0,provenProperties:0,requiredProperties:null},entries:[]};
  const catalog = JSON.parse(fs.readFileSync(catalogPath,'utf8'));
  if (!Array.isArray(catalog.apps) || !catalog.apps.length ||
      new Set(catalog.apps.map(a=>a.id)).size!==catalog.apps.length) throw new Error('WIDGET_INVENTORY_INVALID');
  // Alleen de repository-eigen allowlist inspecteren; dit start geen runtime,
  // verzoek, timer, authenticatie of domeinhandeling.
  const sandbox = {window:{location:{origin:'https://rtg.invalid'}},document:{},URL,Set};
  const ownerPath=path.join(root,'public/shared/interface/world-widget-owner.js');
  if(fs.existsSync(ownerPath)) vm.runInNewContext(fs.readFileSync(ownerPath,'utf8'),sandbox,{timeout:1000});
  vm.runInNewContext(fs.readFileSync(dataPath,'utf8'), sandbox, {timeout:1000});
  const data = sandbox.window.RTGWidgetData;
  const entries = catalog.apps.map(app => {
    const subject = {id:app.id};
    const properties = checks.map(check => {
      const requirement = 'living-widget:' + check.id;
      const matches = (evidence.records || []).filter(r => r && r.subjectType === 'widget' &&
        r.subjectId === app.id && r.dimension === check.dimension && r.requirement === requirement);
      const result = assessCells(root,'widget',subject,check.dimension,requirement,matches,evidence,source,candidate);
      const scenarios=check.scenarios.map(s=>{
        const key=requirement+':'+s.id;
        const records=(evidence.records||[]).filter(r=>r&&r.subjectType==='widget'&&r.subjectId===app.id&&r.dimension===check.dimension&&r.requirement===key);
        const assessment=assessCells(root,'widget',subject,check.dimension,key,records,evidence,source,candidate);
        return {id:s.id,acceptance:s.acceptance,status:assessment.status,
          ...(assessment.scopedProofs.length?{scopedProofs:assessment.scopedProofs}:{}),
          ...(assessment.reason?{reason:assessment.reason}:{})};
      });
      // Een oud totaalbewijs kan ontbrekende scenario's nooit groen maken.
      const status=worst(matches.length?[result,...scenarios]:scenarios);
      return {id:check.id,label:check.label,status,scenarios,
        provenScenarios:scenarios.filter(s=>s.status==='PROVEN').length,requiredScenarios:scenarios.length,
        ...(status!=='PROVEN'?{reason:result.reason||'REQUIRED_WIDGET_SCENARIOS_INCOMPLETE'}:{})};
    });
    const proven = properties.filter(p=>p.status==='PROVEN').length;
    const preview = data.supports(app.id);
    // Een groene import of één eigenaarbewijs mag geen andere ingang groen maken.
    const ownerSurface = !preview && !!sandbox.window.RTGWidgetOwner?.supports(app);
    const qualified = !!candidate && (preview || ownerSurface) && proven === IDS.length;
    return {id:app.id,url:app.url,owner:app.owner,sourcePreview:preview,ownerSurface,qualified,
      maturity:qualified?'QUALIFIED':proven?'IN_QUALIFICATION':preview?'SOURCE_PREVIEW':ownerSurface?'OWNER_SURFACE':'NOT_CONNECTED',
      provenProperties:proven,requiredProperties:IDS.length,properties};
  });
  const qualified = entries.filter(e=>e.qualified).length;
  return {version:1,candidateCommit:candidate,sourceHash:source,
    status:entries.length > 0 && qualified===entries.length?'PROVEN':'NOT_TESTED',
    summary:{entries:entries.length,ownerSurfaces:entries.filter(e=>e.ownerSurface).length,unconnected:entries.filter(e=>!e.sourcePreview&&!e.ownerSurface).length,sourcePreviews:entries.filter(e=>e.sourcePreview).length,qualified,
      provenProperties:entries.reduce((n,e)=>n+e.provenProperties,0),requiredProperties:entries.length*IDS.length,
      provenScenarios:entries.reduce((n,e)=>n+e.properties.reduce((s,p)=>s+p.provenScenarios,0),0),
      requiredScenarios:entries.length*checks.reduce((n,c)=>n+c.scenarios.length,0)},entries};
}
module.exports={build};
