'use strict';
const {same,stable}=require('./artifact');
const {sha}=require('./evidence');
const instrument='test/edge-widget-owner.e2e.js';
const check='Native widgets behouden echte invoer op mobiel, begrenzen documenten en wissen bij sessiewissel';
const declaration={proof:'widget-vertaler-recovery',instrument,type:'widget-vertaler-recovery-v1',
  method:'browser',scope:'widget-vertaler-chromium-mobile',check};
const configuration={browser:'chromium',viewport:{width:390,height:844},reducedMotion:true,
  serviceWorkers:'block',persona:'rtg-member',network:'local-test-server'};
const cases=[
  ['unfinished-work:surface-switch',{sameDocument:true,inputPreserved:true}],
  ['unfinished-work:durable-checkpoint',{acknowledged:true,stored:true,disposed:true}],
  ['unfinished-work:save-failure',{checkpointRefused:true,documentRetained:true,draftRetained:true}],
  ['unfinished-work:owner-isolation',{draftHidden:true,savedContentHidden:true}],
  ['interruption-recovery:restart',{restoredInput:true}]
];
function bindings(binding) {
  if(!same(binding,declaration))throw new Error('Onbekend widget-herstelproducercontract');
  return cases.map(([id,expected])=>({...binding,subjectType:'widget',subjectId:'vertaler',
    dimension:'continuity',requirement:'living-widget:'+id,scope:binding.scope+':'+id,
    configuration,expected,matrixCell:null}));
}
function observe(t,actual,version,browser) {
  for(const [id,expected] of cases) if(!same(actual[id],expected))throw new Error('Widgetwaarneming ontbreekt: '+id);
  if(!process.env.RTG_EXPERIENCE_SOURCE)return;
  const config={...configuration,browser,browserVersion:version};
  const configurationHash=sha(JSON.stringify(stable(config)));
  t.diagnostic('RTG_EXPERIENCE_CONFIGURATION '+JSON.stringify(config));
  for(const [id,expected] of cases) {
    if(!same(actual[id],expected))throw new Error('Widgetwaarneming ontbreekt: '+id);
    t.diagnostic('RTG_EXPERIENCE_OBSERVATION '+JSON.stringify({version:1,instrument,
      subjectType:'widget',subjectId:'vertaler',dimension:'continuity',requirement:'living-widget:'+id,
      sourceHash:process.env.RTG_EXPERIENCE_SOURCE,commit:process.env.RTG_EXPERIENCE_COMMIT,
      configurationHash,method:'browser',checks:[{id:check,observed:actual[id],expected,passed:true}],result:'passed'}));
  }
}
module.exports={declaration,bindings,observe};
