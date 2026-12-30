'use strict';
/* Een tekst vrijgeven om te LEZEN in de lessen van een school (besluit van de
   eigenaar, 29 december 2026). Leerlingen zijn een ander publiek dan een
   Academy-curriculum, dus dit is een eigen handeling met een eigen doel in de
   rechtenverlening: wie education.internal gaf, gaf dit niet.

   1. EEN SCHOOL PER VRIJGAVE. Een andere school krijgt hetzelfde antwoord als
      bij een vrijgave die niet bestaat.
   2. DE TEKST BLIJFT HIER. School krijgt hem bij elke keer openen opnieuw; na
      intrekking van de vrijgave, de editie of een recht komt hij niet meer.
   3. ER KOMT NIETS TERUG. Library hoort niet welke klas of leerling leest. */
const M=require('./model');
const {intact}=require('./editions');
const {maakRelease,requirements,activeVersion,ref}=require('./education');

const purpose=school=>'education.school:'+school;
const LANDEN=['WORLD','NL'];
function schoolCommand(ctx){
  const {data:d}=ctx;
  M.fields(d,['editionId','nodeIds','schoolCode','citation','attribution']);
  const schoolCode=M.text(d.schoolCode,20).toUpperCase();
  const e=M.get(ctx.w.editions,d.editionId);
  if(!LANDEN.includes(e.territory))M.fail('TERRITORY_DENIED','Deze editie geldt niet voor een Nederlandse school.',409);
  return maakRelease(ctx,purpose(schoolCode),{audience:{type:'school',schoolCode}});
}
const forSchool=(row,schoolCode)=>{const s=row.versions[0].snapshot;return !!schoolCode&&s.audience&&s.audience.type==='school'&&s.audience.schoolCode===schoolCode;};
/* Mag deze tekst nu? Gooit met de reden. Geeft de vastgelegde snapshot. */
function open(w,row,schoolCode,at){
  const v=activeVersion(row);if(!v)M.fail('RELEASE_WITHDRAWN','De maker heeft deze tekst teruggetrokken.',410);
  const e=M.get(w.editions,row.editionId);intact(e);
  if(e.status!=='released'||e.distribution.status!=='released')M.fail('SOURCE_UNAVAILABLE','Deze tekst wordt niet meer verspreid.',410);
  if(requirements(w,e,v.snapshot.contentNodes.map(x=>x.nodeId),purpose(schoolCode),at).missingRights.length)
    M.fail('EDUCATION_RIGHTS_REVOKED','Het recht om deze tekst te gebruiken is ingetrokken.',410);
  return {e,s:v.snapshot};
}
function schoolResolver({read,time}){
  const rows=(s,code)=>Object.values(s.works).flatMap(w=>Object.values(w.educationReleases||{}).filter(r=>forSchool(r,code)).map(row=>({w,row})));
  const fout=e=>e.library&&e.status<500?{ok:false,error:e.message}:{ok:false,error:'Deze tekst kan nu niet worden opgehaald.'};
  function lees(id,schoolCode){
    try{
      const x=rows(read(),schoolCode).find(y=>y.row.id===String(id||''));
      if(!x)M.fail('RELEASE_NOT_FOUND','Deze tekst is niet vrijgegeven voor deze school.',404);
      const {e,s}=open(x.w,x.row,schoolCode,time());
      return {ok:true,titel:x.w.title,bron:s.attribution+'. '+s.citation,
        delen:s.contentNodes.map(n=>{const r=e.snapshot.content.find(c=>c.nodeId===n.nodeId).revision;return {titel:r.title,tekst:r.content};})};
    }catch(e){return fout(e);}
  }
  function lijst(schoolCode){
    try{
      return {ok:true,teksten:rows(read(),schoolCode).flatMap(({w,row})=>{
        try{const {s}=open(w,row,schoolCode,time());return [{id:row.id,titel:w.title,van:s.attribution}];}catch(e){if(e.library)return [];throw e;}
      })};
    }catch(e){return fout(e);}
  }
  return {lees,lijst};
}
const summary=w=>Object.values(w.educationReleases||{}).filter(r=>r.versions[0].snapshot.audience).map(r=>({id:r.id,editionId:r.editionId,
  schoolCode:r.versions[0].snapshot.audience.schoolCode,active:!!activeVersion(r)}));
module.exports={command:schoolCommand,schoolResolver,summary,ref};
