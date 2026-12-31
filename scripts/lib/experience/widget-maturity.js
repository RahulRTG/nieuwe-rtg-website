/* De widgetuitsnede van dezelfde Experience-bewijslaag. Een bronpreview is
   aansluitwerk; alleen zeven gekwalificeerde proeven sluiten een ingang af. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {assessCells} = require('./dimensions');
const IDS = ['source-data','access-rights','direct-actions','unfinished-work',
  'interruption-recovery','rahul-context','resource-bounds'];
function build(root, {contract, evidence, source, candidate}) {
  const checks = contract.livingWidgetChecks;
  if (!Array.isArray(checks) || checks.length !== IDS.length ||
      checks.some((c, i) => c.id !== IDS[i] || !c.label || c.dimension !== (i === 6 ? 'fluidity' : 'continuity')))
    throw new Error('LIVING_WIDGET_CONTRACT_INCOMPLETE');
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
      return {id:check.id,label:check.label,status:result.status,...(result.reason?{reason:result.reason}:{})};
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
      provenProperties:entries.reduce((n,e)=>n+e.provenProperties,0),requiredProperties:entries.length*IDS.length},entries};
}
module.exports={build};
