/* Compacte weergave van de bestaande app-belowner. Geen transport, kopie van
   video of eigen klok: de owner meldt veranderingen en bezit alle knoppen. */
(function (w, d) {
  'use strict';
  if (w.RTGEdgeCommunication) return;
  var row, status, controls = {}, minimize, state = { kind: 'idle' };
  function action(name) {
    w.dispatchEvent(new w.CustomEvent('rtg-call-action', { detail: { action: name } }));
    var next = name === 'minimize' ? controls.show : minimize;
    if (next && next.focus) next.focus();
  }
  function original(id) { var node = d.getElementById(id); if (node) node.click(); }
  function button(label, fn) {
    var b = d.createElement('button'); b.type = 'button'; b.textContent = label;
    b.className = 'ds-edge-call-button'; b.addEventListener('click', fn); return b;
  }
  function render() {
    if (!row) return;
    var incoming = state.kind === 'incoming', active = state.kind === 'active';
    // DS bewaart de originele bediening in het gesprek; geen tweede knoppenrij.
    row.hidden = state.kind === 'idle' || d.documentElement.hasAttribute('data-ds'); row.dataset.kind = state.kind;
    var workspace = d.getElementById('rtgCommand');
    if (workspace) workspace.dataset.callOpen = String(!row.hidden);
    status.textContent = (state.name || 'Gesprek') + ' · ' + (incoming ? 'Inkomende oproep' : active ? (state.duration || 'Verbinden…') : 'Gesprek voorbereiden…');
    controls.accept.hidden = !incoming; controls.accept.disabled = !!state.pending;
    controls.decline.hidden = !incoming;
    controls.mute.hidden = !active; controls.camera.hidden = !active || !state.video;
    controls.mute.textContent = state.muted ? 'Microfoon aan' : 'Microfoon uit';
    controls.camera.textContent = state.cameraOff ? 'Camera aan' : 'Camera uit';
    controls.mute.setAttribute('aria-pressed', String(!!state.muted));
    controls.camera.setAttribute('aria-pressed', String(!!state.cameraOff));
    controls.show.hidden = !active || !state.minimized;

    controls.hangup.hidden = !active && state.kind !== 'starting';
    if (minimize) minimize.hidden = !active || !!state.minimized;
  }
  function mount() {
    var native = d.documentElement.hasAttribute('data-ds');
    var root = native ? d.getElementById('callScreen') : d.querySelector('.ds-edge-command');
    if (!root) return false;
    if (!row) {
      row = d.createElement('section'); row.className = 'ds-edge-call'; row.setAttribute('aria-label', 'Gespreksbediening');
      status = d.createElement('span'); status.className = 'ds-edge-call-status'; row.appendChild(status);
      var actions = d.createElement('div'); actions.className = 'ds-edge-call-actions'; row.appendChild(actions);
      [['accept','Opnemen','ciJa'],['decline','Weigeren','ciNee'],['mute','Microfoon uit','csMute'],['camera','Camera uit','csCam'],['hangup','Ophangen','csWeg']].forEach(function (spec) {
        controls[spec[0]] = button(spec[1], function () { original(spec[2]); }); actions.appendChild(controls[spec[0]]);
      });
      controls.show = button('Toon gesprek', function () { action('show'); }); actions.appendChild(controls.show);
    }
    if (row.parentNode !== root) root.appendChild(row);
    if (native) {
      var entrance = d.querySelector('.ds-edge__ingang');
      if (entrance && controls.show.parentNode !== entrance) entrance.appendChild(controls.show);
    }
    var screen = d.getElementById('callScreen');
    // The call owner stays intact, outside the click-through legacy shell.
    // Move before a call starts; never create a second media element/stream.
    if (screen && screen.parentNode !== d.body) d.body.appendChild(screen);
    var incoming = d.getElementById('callIncoming');
    if (incoming && incoming.parentNode !== d.body) d.body.appendChild(incoming);
    if (screen && !minimize) {
      minimize = button('Verkleinen', function () { action('minimize'); });
      minimize.classList.add('ds-edge-call-minimize'); screen.appendChild(minimize);
    }
    if (w.RTGSocial && w.RTGSocial.callState) state = w.RTGSocial.callState();
    render(); return true;
  }
  w.addEventListener('rtg-call-state', function (e) { state = e.detail || { kind: 'idle' }; mount(); render(); });
  w.addEventListener('rtg-edge-command-ready', mount);
  w.RTGEdgeCommunication = { mount: mount };
  mount();
})(window, document);
