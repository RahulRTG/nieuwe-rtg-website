/* Vonk, deelbestand "payment": twee keer EUR 10, en daarna precies een tafelaanvraag. De teruggave staat in
   ./terugbetaling.js. */
'use strict';

const trustRuntime = require('../bewijsvlak/runtime');
const trustExternal = require('../bewijsvlak/v3-external-hook');
const { nuVast } = require('../../db/blijvend');
const Terugbetaling = require('./terugbetaling');
const { vonkSleutel, beurtVan, refVan, geenTafel } = Terugbetaling;

const RTG = 'extern:vonk-rtg';
const AANVRAAG_MS = 60000; // een aanvraag zonder uitkomst mag daarna opnieuw

module.exports = ({ d, save, nu, bewerkCollectie, geblokkeerd, codenaamVan, pay, reserveerTafel, notify, sseToOffice,
  partnerEligible, volgendeDatum, PRIJS_CENTEN, RTG_CENTEN }) => {
const REST=PRIJS_CENTEN-RTG_CENTEN,boek=op=>pay.boekAsync(op),bezig=new Set();
const vind=(v,mid)=>(v.matches||[]).find(x=>x.id===mid);
/* EEN STAP OP DE VERSE RIJ, meteen vastgelegd. Twee verzoeken tegelijk werken elk op een eigen kopie; alleen hier ziet
   de tweede wat de eerste deed. Daarna is elke eerdere verwijzing naar de rij oud: zoek hem opnieuw op. */
const stap=(mid,doe)=>{
  const werk=v=>doe(vind(v,mid),v);
  if(bewerkCollectie)return bewerkCollectie('vonk',werk);
  const uit=werk(d());save();return uit;
};
const vast=()=>nuVast(bewerkCollectie,{vonk:'kaart',reserveringen:'lijst',notifications:'kaart',supplierNotifications:'kaart'});
const {sluit,heelTerug,halfTerug}=Terugbetaling({stap,vast,boek,save,nu,codenaamVan,volgendeDatum,notify,sseToOffice,RTG,RTG_CENTEN,REST});

/* Hebben beiden betaald en is er nog geen tafel gevraagd, dan vraagt dit verzoek hem. In dezelfde stap als de betaling,
   dus precies een van de twee. Bleef het antwoord uit, dan stelt een volgende tik dezelfde vraag op dezelfde naam. */
const neemAanvraag=(m,key)=>{
  if(!m.betaald[m.a]||!m.betaald[m.b]||!m.tafel||m.reserveringId||m.sluit||m.status==='bevestigd')return false;
  if(m.reservationInFlight&&Date.parse(nu())-Date.parse(m.reservationInFlight)<AANVRAAG_MS)return false;
  m.reservationInFlight=nu();m.reservationBy=m.reservationBy||key;
  m.reservationTrust={reservationRef:'vonk:'+m.id+':reservation'+(m.tafelbeurt?':'+(m.tafelbeurt+1):''),commitmentEvidenceId:null};
  return true;
};

async function vraagTafel(mid) {
  const {a,b,tafel,reservationBy,reservationTrust:{reservationRef}}=vind(d(),mid);
  const commitmentId=null;let r=null;
  try{r=await reserveerTafel({key:reservationBy,tier:'rtg'},codenaamVan(a)+' & '+codenaamVan(b),{
    supplierCode:tafel.supplierCode,datum:tafel.datum,tijd:tafel.tijd,personen:2,
    notitie:'Vonk-date (aanbetaling voldaan)',idempotencyKey:reservationRef},{alBetaald:true});}
  catch(e){} // of er een tafel is, weten we niet; dat blijkt bij de volgende tik
  const res=r&&r.ok&&r.reservering&&r.reservering.id?r.reservering:null;
  /* Een duidelijk nee is geen onbekende uitkomst: het geld gaat terug en het paar kiest opnieuw. */
  if((r&&r.error&&!(r.status>=500))||(res&&['geweigerd','geannuleerd','verlopen'].includes(res.status)))return sluit(mid,geenTafel(tafel));
  const m=vind(d(),mid),aangevraagd=!!res&&res.status==='aangevraagd';
  if(!m)return {status:404,error:'Deze match bestaat niet.'};
  delete m.reservationInFlight;m.status=aangevraagd?'reservering-aangevraagd':'reservering-onbekend';
  m.reserveringId=res?res.id:null;
  const claim=commitmentId?trustExternal.assess(reservationRef,[commitmentId],nu()):null;
  m.reservationEvidence={state:aangevraagd?'PENDING':'UNKNOWN',
    finality:claim&&claim.claimId?claim.finality:'UNKNOWN',
    missing:claim&&claim.claimId?claim.completeness.missing.map(x=>x.requirementId):
      ['domain-commitment','provider-confirmation','operational-outcome']};
  if(aangevraagd)trustRuntime.observe({capability:'reservation.request',boundary:'connection:vonk',
    subjectRef:{domain:'hospitality',type:'reservation',id:res.id},predicate:'vonk.date.reservation_requested',
    value:{status:'PENDING'},evidence:{matchRef:mid,reservationRef:res.id,
      supplierRef:tafel.supplierCode,providerConfirmation:false},
    policy:{id:'vonk-policy',version:1,decision:'SHADOW'}});
  if(aangevraagd)for(const wie of [a,b])try{notify(wie,{icon:'bar',title:'Tafel aangevraagd',
    body:tafel.supplierName+' beslist nog over '+tafel.datum+' '+tafel.tijd+'.'});}catch(e){}
  const status2=m.status;
  save();await vast(); // de match en de reservering samen, ook als dit verzoek daarna nog botst
  return {status:200,ok:true,status2};
}

async function betaalIntern(key, mid) {
  const m=vind(d(),mid);
  if(!m||(m.a!==key&&m.b!==key))return {status:404,error:'Deze match bestaat niet.'};
  const ander=m.a===key?m.b:m.a;
  if(geblokkeerd(key,ander))return {status:403,error:'Dit contact is geblokkeerd.'};
  if(m.sluit)return sluit(mid);
  if(!m.tafel)return {status:409,error:'Er is geen tafel om te bevestigen; spreek zelf iets af in de chat.'};
  if(m.status==='reservering-geweigerd')return sluit(mid,geenTafel(m.tafel));
  const t=m.tafel,zaak=t.supplierCode,ronde=m.tafelbeurt||0,beurt=beurtVan(m,key);
  const deelname=()=>partnerEligible(zaak,{date:t.datum,time:t.tijd,service:t.soort||'diner'});
  const reden=(code,zin)=>({code,zin,zaak,naam:t.supplierName});
  /* Staat er een vraag uit zonder antwoord, dan kan de eigen aanvraag de plek al bezet houden: eerst het antwoord. */
  const gevraagd=m.betaald[key]&&m.betaald[ander]&&(m.status==='reservering-onbekend'||m.reservationInFlight);
  if(!m.reserveringId&&!gevraagd&&!deelname())
    return sluit(mid,reden('PARTNER_NOT_PARTICIPATING','Deze partner neemt niet meer deel aan nieuwe Vonk-dates.'));
  if(m.betaald[key]){
    const uit=await stap(mid,r=>r?{vraag:neemAanvraag(r,key),status:r.status}:{});
    save();
    return uit.vraag?vraagTafel(mid):{status:200,ok:true,al:true,status2:uit.status};
  }
  const slot=mid+'|'+key;
  if(bezig.has(slot))return {status:409,code:'PAYMENT_IN_PROGRESS',error:'Uw betaling wordt al verwerkt.'};
  bezig.add(slot);
  const betaalDeel=(naar,centen,oms,deel)=>{
    const ref=refVan(mid,key,deel,beurt);
    return boek({van:'lid:'+codenaamVan(key),soort:'vonk',naar,centen,oms,ref,economischeSleutel:vonkSleutel(ref)});
  };
  const pauze=reden('PARTNER_NOT_PARTICIPATING','De partner heeft de deelname tijdens het betalen gepauzeerd.');
  const dicht=reden('CONNECTION_CLOSED','De verbinding is tijdens het betalen gesloten.');
  const terug=rond=>rond?' De betaling is teruggedraaid.':' Uw betaling is nog niet teruggedraaid; neem contact op met RTG.';
  try {
    const r1=await betaalDeel(RTG,RTG_CENTEN,'Vonk-date, deel RTG','rtg');
    if(r1&&r1.error)return {status:402,error:r1.error};
    if(!deelname()){await halfTerug(mid,key,beurt);return await sluit(mid,pauze);}
    if(geblokkeerd(key,ander)){await halfTerug(mid,key,beurt);return {status:409,error:dicht.zin+terug(true)};}
    const r2=await betaalDeel('partner:'+zaak,REST,'Vonk-date, aanbetaling zaak','partner');
    if(r2&&r2.error){await halfTerug(mid,key,beurt);return {status:402,error:r2.error};}
    const mee=deelname(),open=!geblokkeerd(key,ander);
    const uit=await stap(mid,r=>{
      if(!r||beurtVan(r,key)!==beurt)return {weg:true};
      r.betaald[key]=nu();r.betaaldBij={...r.betaaldBij,[key]:zaak};if(r.participationRefunded)delete r.participationRefunded[key];
      const geldig=!r.sluit&&!!r.tafel&&(r.tafelbeurt||0)===ronde;
      return {geldig,vraag:geldig&&mee&&open&&neemAanvraag(r,key),status:r.status};
    });
    if(uit.weg){ // de ander sloot de match terwijl dit lid betaalde
      const uitkomst=await heelTerug(mid,key,beurt,zaak);
      return {status:409,error:dicht.zin+terug(uitkomst.rtg&&uitkomst.zaak)};
    }
    if(!uit.geldig)return await sluit(mid,reden('TABLE_NOT_AVAILABLE','Deze tafel is tijdens het betalen vervallen.'));
    if(!mee)return await sluit(mid,pauze);
    if(!open)return await sluit(mid,dicht);
    trustRuntime.observe({ capability:'payment.authorize', boundary:'connection:vonk',
      subjectRef:{domain:'connection',type:'match',id:mid}, predicate:'payment.commitment.recorded',
      value:{participant:key===m.a?'a':'b',status:'paid'},
      evidence:{matchRef:mid,participant:key===m.a?'a':'b',amountCents:PRIJS_CENTEN},
      policy:{id:'vonk-policy',version:1,decision:'SHADOW'} });
    return uit.vraag?await vraagTafel(mid):{status:200,ok:true,status2:uit.status};
  } catch(e) { return {status:502,error:'De betaling kon niet veilig worden afgerond.'}; }
  finally { bezig.delete(slot);save(); }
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
