/* The travel owner declares the contract. EAP does not create a second
   capability/authority catalogue. Existing route policy remains decisive. */
'use strict';
const assertRestoreReady=require('./stuur/eap/restore-guard');
const { canonical, assertClaim } = require('./stuur/eap/contract');
const ACTION = '/api/reisbureau/boek';
const contract = Object.freeze({ actionId: ACTION, version: 3, protocol: 1,
  inputSchema: { type:'object', additionalProperties:false, required:['tripId','personen','vertrek','notitie'],
    properties:{reisboekId:{type:'string',pattern:'^[a-f0-9]{8}$'},tripId:{type:'string',minLength:1,maxLength:100},personen:{type:'integer',minimum:1,maximum:20},
      vertrek:{type:'string',pattern:'^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$'},notitie:{type:'string',maxLength:300}} },
  outputSchema: { type:'object', required:['aanvraag'], properties:{aanvraag:{type:'object',required:['ref','status']}} },
  permissions:['authenticated-member','live-route-policy','reservering-gegevens'],
  preconditions:['reis-beschikbaar','geen-open-aanvraag-voor-dezelfde-reis'],
  risk:'external-request', sideEffects:['reisaanvraag','visumtaak-indien-nodig','reisdossier'],
  cost:{currency:'EUR',charge:0,meaning:'Alleen aanvraag, geen betaling of bevestigde boeking'},
  reversibility:'Domeinannulering; geen automatische compensatie', confirmation:'explicit-exact-input',
  verification:'Durable request plus owner readback of dossier and required agenda task; no automatic replay',
  qualification:{level:null,meaning:'Kandidaat; zie EAP conformance-resultaten'} });
function normalize(x) {
  const bad = () => { throw Object.assign(new Error('Ongeldige reisaanvraag; controleer de velden.'),{status:400}); };
  if (!x || Array.isArray(x) || Object.keys(x).some(k => !['tripId','personen','vertrek','notitie','reisboekId'].includes(k))) bad();
  const r={tripId:x.tripId,personen:x.personen,vertrek:x.vertrek || '',notitie:x.notitie || ''};
  if (typeof r.tripId !== 'string' || !r.tripId || r.tripId.length>100 || !Number.isInteger(r.personen) || r.personen<1 || r.personen>20 ||
      typeof r.vertrek !== 'string' || !/^(|\d{4}-\d{2}-\d{2})$/.test(r.vertrek) ||
      typeof r.notitie !== 'string' || r.notitie.length>300 || /[<>]/.test(r.notitie) || r.notitie.trim() !== r.notitie) bad();
  if(r.vertrek){const time=Date.parse(r.vertrek+'T00:00:00Z');
    if(!Number.isFinite(time) || new Date(time).toISOString().slice(0,10)!==r.vertrek)bad();}
  if (Object.hasOwn(x,'reisboekId')) {
    if (typeof x.reisboekId !== 'string' || !/^[a-f0-9]{8}$/.test(x.reisboekId)) bad();
    r.reisboekId=x.reisboekId;
  }
  return r;
}
module.exports = ({ bewerkCollectie, nevenbewijs }) => ({
  contract, normalize,
  // Catalogue, owned Reisboek source, claim and receipt share one transaction.
  async receive(shape, prepare, key, data) {
    assertRestoreReady();
    const stamp=data.eap;
    if(process.env.RTG_EAP_WITNESS_CLIENT_FILE && !stamp)
      throw Object.assign(new Error('Deze reisaanvraag vereist de gecontroleerde EAP-uitvoeringsroute.'),{status:403});
    const input=stamp ? normalize({tripId:data.tripId,personen:data.personen,vertrek:data.vertrek||'',notitie:data.notitie||'',
      ...(Object.hasOwn(data,'reisboekId')?{reisboekId:data.reisboekId}:{})}) : null;
    return bewerkCollectie({...shape,...(stamp?{edgeExecutions:'kaart'}:{})},v=>{
      assertRestoreReady();
      if(stamp) assertClaim(v.edgeExecutions,stamp,'member:'+key,ACTION,input,contract.version);
      const existing=stamp && v.reisAanvragen.find(a=>!a.keten && a.eap && a.eap.id===stamp.id);
      if(existing){
        if(existing.customerKey!==key || existing.eap.binding!==stamp.binding) throw new Error('Afwijkende domeinontvangst');
        return {existing:true,entry:JSON.parse(JSON.stringify(existing))};
      }
      const result=prepare(v);
      if(result.error) return result;
      if(stamp) result.entry.eap={id:stamp.id,binding:stamp.binding,ancillary:'pending',
        effects:nevenbewijs.plan(key,result.entry.bestemming)};
      return result;
    },{duurzaam:true,verzoekdeelnemers:true});
  },
  async complete(stamp) {
    if (!stamp) return;
    await bewerkCollectie({reisAanvragen:'lijst'},v=>{
      const a=v.reisAanvragen.find(a=>a.eap && a.eap.id===stamp.id && a.eap.binding===stamp.binding);
      if(!a)throw new Error('Domeinontvangst verdwenen');
      a.eap.ancillary='returned';
    },{duurzaam:true});
  },
  async reconcile(key, operation) {
    const read = () => bewerkCollectie({reisAanvragen:'lijst'},v=>{
      const a=v.reisAanvragen.find(a=>!a.keten && a.customerKey===key && a.eap && a.eap.id===operation.id);
      if (!a || a.eap.binding!==operation.binding ||
          canonical(normalize({tripId:a.tripId,personen:a.personen,vertrek:a.vertrek||'',notitie:a.notitie||'',...(a.voorbereiding?{reisboekId:a.voorbereiding.id}:{})}))!==canonical(operation.input))
        return null;
      return JSON.parse(JSON.stringify(a));
    },{duurzaam:true});
    const a = await read();
    if (!a || !nevenbewijs) return {verified:false};
    const effects = await nevenbewijs.verify(a);
    if (effects.verified !== true || canonical(await read()) !== canonical(a)) return {verified:false};
    const {lidPrijsbeeld}=require('./reisbureau-prijsgrond');
    return {verified:true,operationId:operation.id,binding:operation.binding,result:{aanvraag:lidPrijsbeeld(a)},
      evidence:{owner:'reisbureau',ref:a.ref,operationId:operation.id,binding:operation.binding,readAt:new Date().toISOString(),
        durable:true,scope:'reisaanvraag-with-owner-readback',effects}};
  }
});
