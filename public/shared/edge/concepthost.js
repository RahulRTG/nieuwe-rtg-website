/* Eén conceptbediening voor Rahul Command en de DS-Edge. De host bepaalt
   waar hij staat; velden, versies en validatie blijven bij conceptwerk. */
(function (w) {
  'use strict';
  function toon(data, parent, auth, voor) {
    var c = data && data.taak && data.taak.concept, W = w.RTGEdgeConceptwerk;
    if (!c || !c.id || !c.bewerkbaar || !W || !parent || !auth) return null;
    var oud = parent.querySelector('.rtg-conceptwerk'); if (oud) oud.remove();
    function actueel() {
      try { return parent.isConnected && w.localStorage.getItem('rtg_member_token') === auth; }
      catch (e) { return false; }
    }
    var k = W.maak(c, parent.ownerDocument, { verstuur: async function (body) {
      if (!actueel()) return { status: 401, body: { error: 'Uw sessie is veranderd. Open uw werk opnieuw.' } };
      var r = await w.fetch('/api/fluister/concept', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth }, body: JSON.stringify(body) });
      var b = await r.json().catch(function () { return {}; });
      return actueel() ? { status: r.status, body: b } : { status: 401, body: { error: 'Uw sessie is veranderd.' } };
    } });
    parent.insertBefore(k.element, voor || null);
    if (w.RTGRahulReisbewaren) w.RTGRahulReisbewaren.bind(k, auth);
    return k;
  }
  w.RTGEdgeConcepthost = { toon: toon };
})(window);
