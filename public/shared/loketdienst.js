/* DE DIENST ACHTER HET LOKET -- gemeenteloket en rijksloket melden zich op dezelfde manier
   aan, wisselen op dezelfde manier van collega en vragen Rahul op dezelfde manier iets.
   Een loket geeft alleen zijn zaakcode en zijn eigen suggesties.

   Altijd aangemeld op de werkvloer: de dienst blijft op dit toestel staan. Verloopt de
   sessie, dan val je DIRECT terug op het inlogscherm. Rahul voert niets zelf uit: een
   voorstel wordt pas gedaan na een uitdrukkelijk ja op precies die handeling.

   RTGLoketdienst({ code, leeg, start(), ververs(), suggesties() }) geeft { $, esc, api, meld, open }. */
(function () {
  'use strict';
  window.RTGLoketdienst = function (loket) {
    const $ = s => document.querySelector(s), SLEUTEL = 'rtg_werk_' + loket.code.toLowerCase();
    const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let token = null, klok;
    function meld(t) { const m = $('#melding'); m.textContent = t; m.style.opacity = '1'; clearTimeout(klok); klok = setTimeout(() => { m.style.opacity = '0'; }, 2800); }
    async function api(pad, body) {
      const r = await fetch(pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 && token) afgemeld();
      if (!r.ok) throw new Error(d.error || 'Er ging iets mis.');
      return d;
    }

    /* ---------- aanmelden en wisselen ---------- */
    const wissel = document.createElement('button');
    wissel.id = 'wissel'; wissel.type = 'button'; wissel.className = 'knop stil'; wissel.textContent = 'Wissel'; wissel.hidden = true;
    wissel.addEventListener('click', () => { afgemeld(); meld('Afgemeld; kies wie je bent.'); });
    /* Onder de tabs en niet in de kop: daar viel hij op de telefoon over het logo heen. */
    $('#app').appendChild(wissel);
    function binnen(ja) { wissel.hidden = !ja; $('#login').hidden = ja; $('#app').hidden = !ja; if (!ja) { $('#rahulFab').hidden = true; $('#rahulSheet').hidden = true; } }
    function afgemeld() { token = null; try { localStorage.removeItem(SLEUTEL); } catch (e) {} binnen(false); }
    function aan() { binnen(true); loket.start(); $('#rahulFab').hidden = false; }
    (async () => {
      try {
        const r = await api('/api/supplier/roster', { code: loket.code });
        $('#wie').innerHTML = (r.staff || []).map(m => '<option value="' + esc(m.id) + '">' + esc(m.name) + ' (' + esc(m.role) + ')</option>').join('') || '<option value="">Geen medewerkers</option>';
      } catch (e) { $('#wie').innerHTML = '<option value="">' + loket.leeg + '</option>'; }
    })();
    $('#loginGo').addEventListener('click', async () => {
      const staffId = $('#wie').value, pin = $('#pin').value.trim();
      if (!staffId || !pin) { meld('Kies wie je bent en vul je pincode in.'); return; }
      try {
        token = (await api('/api/supplier/login', { code: loket.code, staffId: Number(staffId), pin })).token;
        $('#pin').value = ''; try { localStorage.setItem(SLEUTEL, token); } catch (e) {}
        aan();
      } catch (e) { meld(e.message); }
    });

    /* ---------- Rahul, met jouw medewerker-inlog ---------- */
    async function vraag(q) {
      const uit = $('#rahulUit');
      $('#rahulIn').value = ''; uit.textContent = 'Rahul denkt na…';
      try {
        const d = await api('/api/supplier/ai', { q }), v = (d.goedkeuringen || [])[0];
        uit.textContent = d.reply || 'Ik kwam er niet uit.';
        if (!v) { if (d.did) loket.ververs(); return; }
        if (!confirm('Controleer deze exacte actie:\n\n' + (v.samenvatting || v.pad) + '\n\nWilt u dit eenmalige voorstel uitvoeren?')) return;
        const b = await api('/api/supplier/doe/bevestig', { goedkeuringId: v.id, akkoord: true });
        if (b.ok) { uit.textContent += ' Uitgevoerd na uw bevestiging.'; loket.ververs(); }
      } catch (e) { uit.textContent = e.message; }
    }
    $('#rahulFab').addEventListener('click', function () {
      $('#rahulSheet').hidden = false; this.hidden = true;
      const sug = $('#rahulSug'); sug.textContent = '';
      for (const s of loket.suggesties()) { const b = document.createElement('button'); b.type = 'button'; b.textContent = s; b.addEventListener('click', () => vraag(s)); sug.appendChild(b); }
      $('#rahulIn').focus();
      if (!$('#rahulUit').textContent) $('#rahulUit').textContent = 'Vraag me om een briefing, of tik een suggestie. Ik lees mee met de openstaande zaken.';
    });
    $('#rahulSluit').addEventListener('click', () => { $('#rahulSheet').hidden = true; $('#rahulFab').hidden = false; });
    $('#rahulForm').addEventListener('submit', e => { e.preventDefault(); const q = $('#rahulIn').value.trim(); if (q) vraag(q); });

    /* De bewaarde dienst van dit toestel: meteen naar binnen. Het loket roept dit aan als
       zijn eigen registers er staan. */
    function open() { try { token = localStorage.getItem(SLEUTEL); } catch (e) {} if (token) aan(); }
    return { $, esc, api, meld, open };
  };
})();
