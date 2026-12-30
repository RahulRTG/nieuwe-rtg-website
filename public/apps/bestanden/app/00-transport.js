/* Documents presentation and transport; lifecycle meaning belongs to the server. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var token = null;
  try { token = localStorage.getItem('rtg_member_token'); } catch (e) {}
  function sessieFout() { return { status: 401, body: { error: window.RTGDailyCopy.value('sessionChanged') } }; }
  var api = function (pad, body) {
    if (!token || token !== localStorage.getItem('rtg_member_token')) return Promise.resolve(sessieFout());
    if ((pad === 'weg' || pad === 'herstel') && stand) {
      var file = (stand.items || []).find(function (it) { return it.id === (body || {}).id; });
      if (file) return window.RTGDocumentCapability(api, pad === 'weg' ? 'documents.trash' : 'documents.restore', file);
    }
    if (pad === 'wijzig' && stand && (!body || body.expectedVersion === undefined)) {
      var editing = (stand.items || []).find(function (it) { return it.id === (body || {}).id; });
      if (editing) body = Object.assign({}, body, { expectedVersion: editing.documentVersion });
    }
    return window.RTGOperation.requestJson(window.fetch.bind(window), '/api/bestanden/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(body || {})
    }).then(function (r) {
      if (token !== localStorage.getItem('rtg_member_token')) return sessieFout();
      var b = r.body || {}, bevestigd = false;
      if (pad === 'upload' || pad === 'upklaar') bevestigd = /^b[a-f0-9]{12}$/.test(b.id || '');
      else if (pad === 'map') bevestigd = b.ok === true || /^b[a-f0-9]{12}$/.test(b.id || '');
      else if (pad === 'deel') bevestigd = Array.isArray(b.gedeeldMet);
      else if (['wijzig', 'versieterug', 'actie', 'weg', 'herstel', 'wis', 'leeg'].indexOf(pad) >= 0) bevestigd = b.ok === true;
      if (r.status === 200 && !b.error && bevestigd)
        document.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: 'bestanden' } }));
      return r;
    });
  };
