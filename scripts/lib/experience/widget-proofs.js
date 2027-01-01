'use strict';
const {same,stable}=require('./artifact');
const {sha}=require('./evidence');
const instrument='test/edge-widget-owner.e2e.js';
const check='Native widgets behouden echte invoer op mobiel, begrenzen documenten en wissen bij sessiewissel';
const declaration={proof:'widget-vertaler-recovery',instrument,type:'widget-vertaler-recovery-v2',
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
const vertalerCases=[...cases,
 ['interruption-recovery:offline',{draftPreserved:true,localCheckpointConfirmed:true,translationResumed:true}],
 ['interruption-recovery:reconcile',{unknownRefused:true,ownerReadbackConfirmed:true,noRepeatedWrite:true}],
 ['interruption-recovery:reauthorize',{freshAccessChecked:true,restoreBlockedUntilGranted:true}]
];
function bindings(binding) {
  if(same(binding,foundationDeclaration))return foundationSubjects.flatMap(id=>foundationCases.map(([requirement,expected])=>({...binding,subjectType:'widget',subjectId:id,dimension:'continuity',requirement:'living-widget:'+requirement,scope:binding.scope+':'+id+':'+requirement,configuration:{...foundationConfiguration,owner:id},check:foundationCheck(id),expected,matrixCell:null})));
  if(!same(binding,declaration))throw new Error('Onbekend widget-herstelproducercontract');
  return vertalerCases.map(([id,expected])=>({...binding,subjectType:'widget',subjectId:'vertaler',
    dimension:'continuity',requirement:'living-widget:'+id,scope:binding.scope+':'+id,
    configuration,expected,matrixCell:null}));
}
function observe(t,actual,version,browser) {
  for(const [id,expected] of vertalerCases) if(!same(actual[id],expected))throw new Error('Widgetwaarneming ontbreekt: '+id);
  if(!process.env.RTG_EXPERIENCE_SOURCE)return;
  const config={...configuration,browser,browserVersion:version};
  const configurationHash=sha(JSON.stringify(stable(config)));
  t.diagnostic('RTG_EXPERIENCE_CONFIGURATION '+JSON.stringify(config));
  for(const [id,expected] of vertalerCases) {
    if(!same(actual[id],expected))throw new Error('Widgetwaarneming ontbreekt: '+id);
    t.diagnostic('RTG_EXPERIENCE_OBSERVATION '+JSON.stringify({version:1,instrument,
      subjectType:'widget',subjectId:'vertaler',dimension:'continuity',requirement:'living-widget:'+id,
      sourceHash:process.env.RTG_EXPERIENCE_SOURCE,commit:process.env.RTG_EXPERIENCE_COMMIT,
      configurationHash,method:'browser',checks:[{id:check,observed:actual[id],expected,passed:true}],result:'passed'}));
  }
}
const foundationCases=[...cases,
 ['interruption-recovery:offline',{draftPreserved:true,checkpointRefusedOffline:true,accessRechecked:true}],
 ['interruption-recovery:reconcile',{unknownRefused:true,ownerReadbackConfirmed:true,noRepeatedWrite:true}],
 ['interruption-recovery:reauthorize',{freshAccessChecked:true,restoreBlockedUntilGranted:true}]
];
const foundationSubjects=['foundation-cv','foundation-budget','foundation-presenteren'];
const foundationDeclaration={proof:'widget-foundation-recovery',instrument:'test/edge-foundation-work.e2e.js',
 type:'widget-foundation-recovery-v2',method:'browser',scope:'widget-foundation-chromium-mobile',
 check:'Foundation-widgets bewaren eigen werk, herstellen en respecteren profielisolatie'};
const foundationConfiguration={...configuration,viewport:{width:390,height:1000},persona:'rtf-profile',locale:'nl-NL'};
function foundationCheck(id){return id+': echt ownerwerk, checkpointweigering, hervatten en profielisolatie';}
function observeFoundation(t,subject,actual,version,browser){
 if(!foundationSubjects.includes(subject))throw new Error('Onbekende Foundation-eigenaar');
 for(const [id,expected] of foundationCases)if(!same(actual[id],expected))throw new Error('Widgetwaarneming ontbreekt: '+id);
 if(!process.env.RTG_EXPERIENCE_SOURCE)return;
 const config={...foundationConfiguration,owner:subject,browser,browserVersion:version},configurationHash=sha(JSON.stringify(stable(config)));
 t.diagnostic('RTG_EXPERIENCE_CONFIGURATION '+JSON.stringify(config));
 for(const [id,expected] of foundationCases)t.diagnostic('RTG_EXPERIENCE_OBSERVATION '+JSON.stringify({version:1,instrument:foundationDeclaration.instrument,
  subjectType:'widget',subjectId:subject,dimension:'continuity',requirement:'living-widget:'+id,
  sourceHash:process.env.RTG_EXPERIENCE_SOURCE,commit:process.env.RTG_EXPERIENCE_COMMIT,
  configurationHash,method:'browser',checks:[{id:foundationCheck(subject),observed:actual[id],expected,passed:true}],result:'passed'}));
}
module.exports={declaration,foundationDeclaration,bindings,observe,observeFoundation};
