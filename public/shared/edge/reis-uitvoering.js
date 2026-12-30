/* The travel owner supplies the action. Edge prepares via the existing plan,
   then uses the existing one-time approval. No local authority or hidden retry. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.RTGEdgeReisUitvoering = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';
  function create(api, sameSession) {
    let generation = 0, proposal = null, preparing = false, inFlight = null;
    function invalidate() { generation++; const old=proposal; proposal=null;
      if(old) api('/api/member/doe/eap/revoke',{protocol:1,id:old.id}).catch(function(){}); }
    function valid(g) { return generation === g && sameSession(); }
    function error(message, status) { return Object.assign(new Error(message), { status: status || 409 }); }
    async function prepare(request) {
      if (preparing) throw error('Uw aanvraag wordt al gecontroleerd.');
      invalidate(); const g = generation, fixed = JSON.stringify(request); preparing = true;
      try {
        if (!valid(g)) throw error('Uw sessie is gewijzigd.', 401);
        const result = await api('/api/member/doe/plan', { doel: 'Reisaanvraag voorbereiden en ontvangst controleren', stappen: [
          { id: 'aanvragen', capability: '/api/reisbureau/boek', invoer: request, uitkomst: 'Reiswens aan het reisbureau voorleggen' },
          { id: 'controleren', capability: '/api/reisbureau/mijn', afhankelijkVan: ['aanvragen'], uitkomst: 'Ontvangst bij de bron controleren' }
        ] });
        if (!valid(g)) throw error('De reiscontext is gewijzigd. Controleer uw aanvraag opnieuw.');
        if (!result.ok || !result.plan || !result.plan.uitvoerbaar || !result.motor || !result.motor.geldig)
          throw error('Uw plan kon niet worden gecontroleerd.');
        const envelope = await api('/api/member/doe/eap/prepare', {protocol:1, action:'/api/reisbureau/boek', input:JSON.parse(fixed)});
        const pending = envelope.operation;
        if (!valid(g)) {
          if (pending && pending.id) api('/api/member/doe/eap/revoke',{protocol:1,id:pending.id}).catch(function(){});
          throw error('De reiscontext is gewijzigd. Controleer uw aanvraag opnieuw.');
        }
        if (!pending || pending.state !== 'prepared' || pending.action !== '/api/reisbureau/boek' ||
            !pending.id || !pending.binding || pending.expiresAt <= Date.now()) throw error('Geen geldig uitvoeringsvoorstel ontvangen.');
        const expected = JSON.parse(fixed);
        if (pending.input.tripId !== expected.tripId || pending.input.personen !== expected.personen ||
            (pending.input.reisboekId||'') !== (expected.reisboekId||'') ||
            (pending.input.vertrek||'') !== (expected.vertrek||'') || (pending.input.notitie||'') !== (expected.notitie||''))
          throw error('Het voorstel wijkt af van uw aanvraag.');
        proposal = { id:pending.id, binding:pending.binding, body:fixed, expires:pending.expiresAt, generation:g };
        return result;
      } finally { preparing = false; }
    }
    async function resume(tripId, reisboekId) {
      const g=generation;
      if(!sameSession())throw error('Uw sessie is gewijzigd.',401);
      const response=await api('/api/member/doe/eap/list',{protocol:1});
      if(!valid(g))throw error('De reiscontext is gewijzigd. Open uw reis opnieuw.',409);
      if(!response || !Array.isArray(response.operation) || response.operation.some(r=>
        !r || !r.id || !r.input || typeof r.input !== 'object' || !r.action || !r.state))
        throw error('Eerdere uitvoeringen konden niet betrouwbaar worden gelezen.',502);
      const rows=response.operation;
      const pending=rows.find(r=>r.action==='/api/reisbureau/boek' && r.input.tripId===tripId &&
        (r.input.reisboekId||'')===(reisboekId||'') &&
        ['executing','uncertain','needs_review'].indexOf(r.state)>=0);
      inFlight=pending?pending.id:null;
      return pending || null;
    }
    async function execute(path, body) {
      if(path==='/api/reisbureau/mijn' && inFlight) {
        const response=await api('/api/member/doe/eap/reconcile',{protocol:1,id:inFlight});
        if(!sameSession())throw error('Uw sessie is gewijzigd.',401);
        const operation=response.operation;
        return {aanvragen:operation && operation.state==='succeeded' && operation.result ? [operation.result.aanvraag]:[]};
      }
      if (path !== '/api/reisbureau/boek') return api(path, body);
      const p = proposal;
      if (!p || !valid(p.generation) || Date.now() >= p.expires || p.body !== JSON.stringify(body))
        throw error('Uw voorstel is gewijzigd of verlopen. Controleer de aanvraag opnieuw.');
      inFlight=p.id;
      proposal = null; // Never reuse, including on transport failure.
      try {
      const response = await api('/api/member/doe/eap/confirm', {protocol:1,id:p.id,binding:p.binding,consent:true});
      const operation = response.operation;
      if (!operation || operation.state !== 'succeeded') throw error('De uitkomst is nog onzeker. Controleer uw aanvragen.',502);
      const received = operation.result && operation.result.aanvraag;
      if (!received || !received.ref) throw error('Geen ontvangstbewijs. Controleer uw aanvragen.',502);
      const current = await api('/api/reisbureau/mijn');
      const request = JSON.parse(p.body);
      const found = current && Array.isArray(current.aanvragen) && current.aanvragen.find(a =>
        a.ref === received.ref && a.tripId === request.tripId && a.personen === request.personen &&
        (a.voorbereiding && a.voorbereiding.id || '') === (request.reisboekId || '') &&
        (a.vertrek || '') === (request.vertrek || '') && (a.notitie || '') === (request.notitie || ''));
      if (!found) throw error('Ontvangst nog niet bij de bron bevestigd. Controleer uw aanvragen.', 502);
      return { aanvraag: found };
      } catch (failure) {
        // Only authoritative terminal pre-execution state proves nothing started.
        // A transport/authorization error after commit is never that proof.
        let stopped = null;
        try {
          const checked = await api('/api/member/doe/eap/status', {protocol:1,id:p.id});
          const r = checked.operation;
          if (sameSession() && r && r.id === p.id && r.binding === p.binding &&
              ['revoked','expired'].indexOf(r.state) >= 0 && r.approvedAt == null && !r.result &&
              Array.isArray(r.history) && !r.history.some(h => ['authorized','executing','succeeded'].indexOf(h.state) >= 0))
            stopped = r.state;
        } catch (_) { /* Missing evidence leaves the outcome uncertain. */ }
        if (stopped) {
          inFlight = null;
          throw Object.assign(error(stopped === 'revoked' ?
            'Uw toestemming is ingetrokken. Deze aanvraag is niet uitgevoerd.' :
            'Uw toestemming is verlopen. Deze aanvraag is niet uitgevoerd.'), {notStarted:true});
        }
        throw error('De uitkomst is onbekend. We controleren uw aanvraag; verstuur deze niet opnieuw.',502);
      }
    }
    return { prepare, invalidate, resume, api: execute };
  }
  return { create };
});
