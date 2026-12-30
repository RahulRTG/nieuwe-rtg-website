/* Compositie via de bestaande accountopslag; nooit brongegevens of tokens bewaren. */
(function (w) {
  'use strict';
  var R = w.RTGDs;
  R.edgeVoorkeur = function (scope) {
    var sessie = R.sessie(), t = R.token(), pending = null;
    function actueel() { return sessie === R.sessie(); }
    function request(pad, data) {
      if (!t) return Promise.reject(new Error('Meld u aan om uw indeling te bewaren.'));
      if (!actueel()) return Promise.reject(new Error('Uw account is veranderd.'));
      return fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().then(function (j) {
          if (!actueel()) throw new Error('Uw account is veranderd.');
          if (!r.ok || !j.ok || !j.workspace) throw new Error('Indeling niet opgeslagen. Probeer opnieuw.');
          return j.workspace;
        }); });
    }
    return {
      lees: function () { return t ? request('/api/ik/workspace', { scope: scope }) : Promise.resolve(null); },
      bewaar: function (workspace) {
        var text = JSON.stringify(workspace);
        if (!pending || pending.text !== text) pending = { text: text, idem: w.crypto.randomUUID() };
        return request('/api/ik/workspace/zet', { scope: scope, workspace: workspace, idem: pending.idem });
      }, actueel: actueel
    };
  };
})(window);
