/* Composition root: resolve existing domain-owned capabilities. Not a new
   action catalogue, permission source or alternative business server. */
'use strict';
const { compileer } = require('../plan');
const { dragersVanVerzoek } = require('../../isolatie/sessiedragers');
module.exports = ({ kern, bewerkCollectie }) => {
  const motor = require('../edge-planmotor')();
  const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
  const travel = () => kern.reisbureau && kern.reisbureau.eap;
  const adapter = {
    get contract() { return travel().contract; },
    normalize: input => travel().normalize(input),
    async authorize(actor) {
      if (!actor.req.session || actor.req.session.tier === 'guest' || actor.id !== 'member:'+actor.req.session.key) return false;
      let isolation = null;
      if(kern.isolatie) isolation=kern.isolatie.context(dragersVanVerzoek(actor.req).sleutels);
      return kern.stuurPaden(kern.app,'member',isolation).includes('/api/reisbureau/boek');
    },
    async check(actor,r) {
      if(!kern.reisbureau.tripVan(r.input.tripId))fail(404,'Reis niet beschikbaar.');
      const p=compileer({doel:'Reisaanvraag',stappen:[{id:'aanvragen',capability:r.action}]},'member');
      const result=await motor(p);
      if(!result.geldig)fail(503,'De uitvoeringscontrole is niet beschikbaar.');
    },
    async execute(actor,r) {
      const p=await kern.stuurRoep(actor.req,r.action,{...r.input,eap:{id:r.id,binding:r.binding}},
        {wereld:'member',alleenVoorbereiden:true});
      if(!p.bevestigNodig || !p.goedkeuring)fail(p.status||409,'Actie is niet meer toegestaan.');
      const result=await kern.stuurBevestiging.bevestig(actor.req,p.goedkeuring.id,'member','edge');
      if(result.error || result.status>=400 || !result.antwoord || !result.antwoord.aanvraag)
        fail(502,'Uitkomst niet bevestigd; reconciliatie vereist.');
    },
    reconcile: (actor,r) => travel().reconcile(actor.req.session.key,r),
    validateResult(result) {
      if(!result.aanvraag || typeof result.aanvraag.ref!=='string' || typeof result.aanvraag.status!=='string')
        fail(502,'Ongeldig domeinbewijs.');
    }
  };
  return require('./protocol')({bewerkCollectie,witness:require('./witness')(),resolve: id => id==='/api/reisbureau/boek' && travel() ? adapter : null});
};
