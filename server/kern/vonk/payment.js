'use strict';

const trustRuntime = require('../bewijsvlak/runtime');
const trustExternal = require('../bewijsvlak/v3-external-hook');
/* Elk deel van een Vonk-date boekt precies een keer, op een sleutel uit de
   match, de deelnemer en het deel. Hier stond `'vonk:' + ...` als vrije tekst,
   en die vorm weigert de motor met 400 (db/economische-identiteit.js). */
const { maakSleutel } = require('../../db/economische-identiteit');
const { werkStaat } = require('../../db/blijvend');
const vonkSleutel = deel => maakSleutel('pay-vonk', [deel]);

module.exports = ({ d, save, nu, geblokkeerd, codenaamVan, pay, reserveerTafel, notify, partnerEligible,
  PRIJS_CENTEN, RTG_CENTEN }) => {
async function betaalIntern(key, mid) {
  const m=d().matches.find(x=>x.id===mid&&(x.a===key||x.b===key));
  if(!m)return {status:404,error:'Deze match bestaat niet.'};
  const ander=m.a===key?m.b:m.a;
  if(geblokkeerd(key,ander))return {status:403,error:'Dit contact is geblokkeerd.'};
  if(!m.tafel)return {status:409,error:'Er is geen tafel om te bevestigen; spreek zelf iets af in de chat.'};
  const boek=op=>pay.boekAsync(op);
  const deelname=()=>partnerEligible(m.tafel.supplierCode,{date:m.tafel.datum,time:m.tafel.tijd,service:m.tafel.soort||'diner'});
  const RTG='extern:vonk-rtg',ZAAK='partner:'+m.tafel.supplierCode,REST=PRIJS_CENTEN-RTG_CENTEN;
  /* EEN BETALING EN HAAR TERUGGAVE ZIJN SAMEN EEN BEURT, met eigen sleutels. Binnen een beurt boekt nog eens vragen
     niet nog eens. Is alles terug, dan is de volgende betaling een nieuwe beurt: op de oude sleutels zou zij als al
     betaald gelden terwijl het geld terug is. */
  const beurtVan=wie=>(m.betaalbeurt&&m.betaalbeurt[wie])||0;
  const refVan=(wie,deel)=>m.id+':'+wie+':'+deel+(beurtVan(wie)?':'+(beurtVan(wie)+1):'');
  const beurtRond=wie=>{m.betaalbeurt=m.betaalbeurt||{};m.betaalbeurt[wie]=beurtVan(wie)+1;delete m.betaald[wie];};
  /* Een deel terug naar het lid. Zegt of het lukte. */
  const geef=async(wie,van,centen,oms,deel)=>{
    const ref=refVan(wie,deel);
    const r=await boek({van,naar:'lid:'+codenaamVan(wie),centen,soort:'terug',oms,ref,economischeSleutel:vonkSleutel(ref)});
    return !(r&&r.error);
  };
  /* TERUG IS PAS TERUG ALS HET GELD TERUG IS. De zaak kan haar deel al hebben uitbetaald, dus dat gaat eerst:
     lukt het niet, dan blijft heel de betaling staan, blijft de match open en maakt een volgende poging het af. */
  const allesTerug=async(wie,oms,deel)=>await geef(wie,ZAAK,REST,oms,deel+'-partner')&&geef(wie,RTG,RTG_CENTEN,oms,deel+'-rtg');
  const terug=async wie=>{
    if(!m.betaald[wie])return true;
    if(!await allesTerug(wie,'Vonk-date vervallen: partner neemt niet meer deel','participation-refund'))return false;
    m.participationRefunded=m.participationRefunded||{};m.participationRefunded[wie]=nu();beurtRond(wie);
    return true;
  };
  const sluit=async zin=>{
    const alles=[await terug(m.a),await terug(m.b)].every(Boolean);
    if(alles){m.participationClosedAt=nu();m.status='wacht-op-betaling';m.halfweg={opties:[],waarom:{deelname:1},keuzes:{}};m.tafel=null;}
    save();werkStaat(); // het antwoord is een nee, en wat hier staat is waar: wie zijn geld terug heeft en wie nog niet
    return {status:409,code:'PARTNER_NOT_PARTICIPATING',error:zin+(alles?' De betaling is teruggedraaid.'
      :' Nog niet alles is teruggedraaid; probeer het over een paar minuten nog eens.')};
  };
  if(!m.reserveringId&&!deelname())return sluit('Deze partner neemt niet meer deel aan nieuwe Vonk-dates.');
  if(m.betaald[key])return {status:200,ok:true,al:true,status2:m.status};
  m.paymentInFlight=m.paymentInFlight||{};
  if(m.paymentInFlight[key])return {status:409,code:'PAYMENT_IN_PROGRESS',error:'Uw betaling wordt al verwerkt.'};
  m.paymentInFlight[key]=nu();save();
  const naam=codenaamVan(key);
  const basis={van:'lid:'+naam,soort:'vonk'};
  const betaalDeel=(naar,centen,oms,deel)=>boek({...basis,naar,centen,oms,ref:refVan(key,deel),economischeSleutel:vonkSleutel(refVan(key,deel))});
  try {
    const r1=await betaalDeel(RTG,RTG_CENTEN,'Vonk-date, deel RTG','rtg');
    if(r1&&r1.error)return {status:402,error:r1.error};
    if(!deelname()){
      if(!await geef(key,RTG,RTG_CENTEN,'Vonk-date vervallen: partner nam deelname in','participation-race-rtg'))throw Error('terug');
      beurtRond(key);
      return sluit('De partner heeft de deelname tijdens het betalen gepauzeerd.');
    }
    if(geblokkeerd(key,ander)){
      if(!await geef(key,RTG,RTG_CENTEN,'Vonk-date geblokkeerd, teruggeboekt','block-refund'))throw Error('terug');
      beurtRond(key);werkStaat(); // betaald en terug: ook al is het antwoord een nee, dat hoort te blijven staan
      return {status:409,error:'De verbinding is tijdens het betalen gesloten.'};
    }
    const r2=await betaalDeel(ZAAK,REST,'Vonk-date, aanbetaling zaak','partner');
    if(r2&&r2.error){
      if(!await geef(key,RTG,RTG_CENTEN,'Vonk-date niet doorgegaan, teruggeboekt','refund'))throw Error('terug');
      beurtRond(key);werkStaat();
      return {status:402,error:r2.error};
    }
    m.betaald[key]=nu();if(m.participationRefunded)delete m.participationRefunded[key];
    if(!deelname())return sluit('De partner heeft de deelname tijdens het betalen gepauzeerd.');
    if(geblokkeerd(key,ander)){
      const rond=await allesTerug(key,'Vonk-date geblokkeerd, teruggeboekt','block-refund');
      if(rond)beurtRond(key);
      werkStaat();
      return {status:409,error:'De verbinding is tijdens het betalen gesloten.'+(rond?'':' Uw betaling is nog niet teruggedraaid; neem contact op met RTG.')};
    }
    trustRuntime.observe({ capability:'payment.authorize', boundary:'connection:vonk',
      subjectRef:{domain:'connection',type:'match',id:m.id}, predicate:'payment.commitment.recorded',
      value:{participant:key===m.a?'a':'b',status:'paid'},
      evidence:{matchRef:m.id,participant:key===m.a?'a':'b',amountCents:PRIJS_CENTEN},
      policy:{id:'vonk-policy',version:1,decision:'SHADOW'} });
    if(m.betaald[ander]&&!m.reserveringId&&!m.reservationInFlight){
      m.reservationInFlight=nu();save();let r;
      const bewijsRef='vonk:'+m.id+':reservation';
      const commitmentId=null;
      m.reservationTrust={reservationRef:bewijsRef,commitmentEvidenceId:null};
      try{r=await Promise.resolve(reserveerTafel({key,tier:'rtg'},codenaamVan(m.a)+' & '+codenaamVan(m.b),{
        supplierCode:m.tafel.supplierCode,datum:m.tafel.datum,tijd:m.tafel.tijd,personen:2,
        notitie:'Vonk-date (aanbetaling voldaan)',idempotencyKey:'vonk:'+m.id+':reservation'}));}
      catch(e){r={error:'De reserveringsprovider reageerde niet.'};}
      const heeftReservering=!!(r&&r.ok&&r.reservering&&r.reservering.id);
      const aangevraagd=heeftReservering&&r.reservering.status==='aangevraagd';
      delete m.reservationInFlight;m.status=aangevraagd?'reservering-aangevraagd':'reservering-onbekend';
      m.reserveringId=heeftReservering?r.reservering.id:null;
      const claim=commitmentId?trustExternal.assess(bewijsRef,[commitmentId],nu()):null;
      m.reservationEvidence={state:aangevraagd?'PENDING':'UNKNOWN',
        finality:claim&&claim.claimId?claim.finality:'UNKNOWN',
        missing:claim&&claim.claimId?claim.completeness.missing.map(x=>x.requirementId):
          ['domain-commitment','provider-confirmation','operational-outcome']};
      if(aangevraagd)trustRuntime.observe({capability:'reservation.request',boundary:'connection:vonk',
        subjectRef:{domain:'hospitality',type:'reservation',id:r.reservering.id},predicate:'vonk.date.reservation_requested',
        value:{status:'PENDING'},evidence:{matchRef:m.id,reservationRef:r.reservering.id,
          supplierRef:m.tafel.supplierCode,providerConfirmation:false},
        policy:{id:'vonk-policy',version:1,decision:'SHADOW'}});
      if(aangevraagd)for(const wie of [m.a,m.b])try{notify(wie,{icon:'bar',title:'Tafel aangevraagd',
        body:m.tafel.supplierName+' beslist nog over '+m.tafel.datum+' '+m.tafel.tijd+'.'});}catch(e){}
    }
    return {status:200,ok:true,status2:m.status};
  } catch(e) { return {status:502,error:'De betaling kon niet veilig worden afgerond.'}; }
  finally { delete m.paymentInFlight[key];save(); }
}

return async function betaal(key, mid) {
  const timer=trustRuntime.timer({capability:'payment.authorize',boundary:'connection:vonk'});
  try {
    const result=await betaalIntern(key,mid),status=Number(result&&result.status)||500;
    const ok=!!(result&&result.ok&&status<400);
    timer.finish({outcome:ok?'SUCCEEDED':(status>=500||status===402?'FAILED':'DENIED'),
      domainOutcome:ok?'PAYMENT_AUTHORIZED':
        ((result&&result.code)||'PAYMENT_DENIED'),errorClass:ok?null:((result&&result.code)||'HTTP_'+status),
      measurementKey:ok?'vonk-payment:'+mid+':'+key:null,replay:!!(result&&result.al)});
    return result;
  } catch(e) {
    timer.finish({outcome:'FAILED',domainOutcome:'PAYMENT_FAILED',errorClass:'PAYMENT_EXCEPTION'});
    throw e;
  }
};
};
