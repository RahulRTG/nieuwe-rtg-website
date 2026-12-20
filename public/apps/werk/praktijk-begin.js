(function () {
  'use strict';
  const K = window.RTGWerk, UI = window.RTGPraktijkUI;
  if (/^#(?:(gast|leverancier)=|betaling-terug$)/.test(location.hash)) return;
  const begin = document.createElement('details'); begin.className = 'praktijk';
  begin.innerHTML = '<summary>Begin zonder bestaande software</summary><form id="prBegin">' + UI.veld('naam','Naam van uw organisatie') + UI.knop('Eigen werkruimte maken') + '<p role="status"></p></form>';
  document.querySelector('#inlog').prepend(begin);
  begin.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault(); const f = ev.target, k = f.querySelector('button'), uit = f.querySelector('[role=status]'); if (k.disabled) return;
    k.disabled = true; f._idem = f._idem || crypto.randomUUID();
    try {
      const r = await K.api('/werkruimte/maak',{ naam:new FormData(f).get('naam'), idem:f._idem });
      if (!r.isActueel()) return;
      if (!r.body.ok) throw new Error(r.body.error || 'De werkruimte is niet gemaakt.');
      K.bewaar(r.body.beheerToken ? { werkruimte:r.body.werkruimte, beheerToken:r.body.beheerToken } : { werkruimte:r.body.werkruimte });
      K.poort(); await window.RTGPraktijk.laad(); window.RTGWerkStart.laad();
    } catch (err) { uit.textContent = err.message; } finally { k.disabled = false; }
  });
})();
