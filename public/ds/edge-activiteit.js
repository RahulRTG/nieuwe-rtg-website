/* Alleen werkelijk aangeroepen widgetacties, zonder dossierinhoud of AI-claims. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el, generation = 0, entries = [], render = function () {}, signaal = function () {}, stil = function () {}, activiteit, gezien = new Set(), annuleer = function () {}, zichtbaar = function () { return false; };
  var lopend = new Map();
  var sleutel = 'rtg.ds.edge-meldingen', voorkeur = 'belangrijk';
  try { voorkeur = w.localStorage.getItem(sleutel) || voorkeur; } catch (e) { /* Lokale voorkeur is optioneel. */ }
  if (['belangrijk', 'alles', 'stil'].indexOf(voorkeur) < 0) voorkeur = 'belangrijk';
  R.edgeActiviteit = {
    zichtbaar: function (id) { return zichtbaar(id); },
    meld: function (m) {
      if (!m || typeof m.id !== 'string' || !m.id || typeof m.text !== 'string' || !m.text.trim()) return false;
      if (m.id.length > 256) return false;
      if (gezien.has(m.id)) return true;
      gezien.add(m.id); if (gezien.size > 200) gezien.delete(gezien.values().next().value);
      var epoch = generation, item = { id: m.id, text: m.text.slice(0, 240), kort: String(m.kort || m.text).slice(0, 80),
        state: m.bellen ? 'incoming' : 'received', bellen: !!m.bellen, belangrijk: !!m.belangrijk, soort: m.soort,
        open: typeof m.open === 'function' ? function () { if (epoch === generation) m.open(); } : null };
      entries.unshift(item); entries = entries.slice(0, 40); render(); signaal(item); return true;
    },
    annuleer: function (id) {
      gezien.delete(id);
      entries.forEach(function (item) { if (item.id === id) { item.open = null; item.bellen = false; item.text = 'Oproep beëindigd'; item.state = 'completed'; } });
      annuleer(id); render();
    },
    voorkeur: function (host) {
      var keuze = el('select', '', { 'aria-label': 'Edge meldingen' });
      [['belangrijk', 'Alleen belangrijk'], ['alles', 'Alle updates'], ['stil', 'Stil']].forEach(function (x) {
        var optie = el('option', '', { value: x[0] }); optie.textContent = x[1]; keuze.appendChild(optie);
      });
      keuze.value = voorkeur;
      keuze.addEventListener('change', function () {
        voorkeur = keuze.value; stil();
        try { w.localStorage.setItem(sleutel, voorkeur); } catch (e) { /* Sessie blijft bruikbaar. */ }
      });
      w.addEventListener('storage', function (e) {
        if (e.key !== sleutel) return;
        voorkeur = ['belangrijk', 'alles', 'stil'].indexOf(e.newValue) >= 0 ? e.newValue : 'belangrijk';
        keuze.value = voorkeur; stil();
      }); host.appendChild(keuze);
    },
    moment: function (edge, lippen, openActiviteit) {
      var box = el('div', 'ds-edge__moment', { hidden: '' }), bericht = el('button', 'ds-edge__momentbericht', { type: 'button' });
      var icoon = el('span', 'ds-edge__momenticoon', { 'aria-hidden': 'true' }), tekst = el('span');
      var dicht = el('button', 'ds-edge__momentdicht', { type: 'button', 'aria-label': 'Melding sluiten' });
      dicht.innerHTML = R.hulp.svg('<path d="m7 7 10 10M17 7 7 17"/>');
      bericht.append(icoon, tekst); box.append(bericht, dicht); lippen.parentNode.appendChild(box);
      var live = el('span', 'ds-verborgen', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }); edge.appendChild(live);
      var huidig, timer, zweeft = false;
      function pauze() { w.clearTimeout(timer); }
      function verwijder() {
        pauze(); huidig = null; box.hidden = true; edge.removeAttribute('data-ds-moment'); live.textContent = '';
        if (box.contains(d.activeElement)) lippen.focus({ preventScroll: true });
      }
      function plan() {
        pauze();
        if (!box.hidden && !zweeft && !box.contains(d.activeElement) && !d.hidden && !huidig.bellen) timer = w.setTimeout(verwijder, 10000);
      }
      function toon() {
        var zichtbaar = huidig && edge.dataset.dsEdgeStand === 'gesloten' && edge.hasAttribute('data-ds-ingeklapt') && !lippen.hidden && !d.hidden;
        if (!!zichtbaar === !box.hidden) return;
        box.hidden = !zichtbaar; edge.toggleAttribute('data-ds-moment', !!zichtbaar);
        if (zichtbaar) { live.textContent = huidig.text; plan(); } else { pauze(); live.textContent = ''; }
      }
      signaal = function (item) {
        if (voorkeur === 'stil' || (voorkeur === 'belangrijk' && !item.bellen && !item.belangrijk && item.state !== 'failed' && item.state !== 'unknown')) return;
        var prioriteit = function (x) { return x.bellen ? 3 : x.belangrijk || (x.state === 'failed' || x.state === 'unknown') ? 2 : 1; };
        if (huidig && prioriteit(huidig) > prioriteit(item)) return;
        // Geen wisselende tekst onder een vinger of toetsenbordfocus.
        if (!box.hidden && (zweeft || box.contains(d.activeElement))) return;
        huidig = item;
        tekst.textContent = item.kort || (item.state === 'unknown' ? 'Uitkomst nog onbekend' : item.state === 'failed' ? 'Taak niet opgeslagen' : 'Taak opgeslagen');
        bericht.setAttribute('aria-label', tekst.textContent + (item.open ? ' · Openen' : ' · Bekijk activiteit'));
        icoon.innerHTML = R.hulp.svg(item.soort === 'mail' ? '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>' : item.soort === 'bericht' ? '<path d="M4 4h16v13H9l-5 4V4Z"/>' : item.bellen ? '<path d="M6 3H3v4c0 8 6 14 14 14h4v-3l-5-3-2 2c-3-1-6-4-7-7l2-2-3-5Z"/>' : (item.state === 'failed' || item.state === 'unknown') ? '<path d="M12 7v6M12 16v1"/><circle cx="12" cy="12" r="9"/>' : '<path d="m5 12 4 4L19 6"/>');
        toon(); plan();
      };
      zichtbaar = function (id) { return !!huidig && huidig.id === id && !box.hidden; };
      stil = verwijder; annuleer = function (id) { if (huidig && huidig.id === id) verwijder(); };
      dicht.addEventListener('click', verwijder);
      bericht.addEventListener('click', function () { var item = huidig; verwijder(); if (item && item.open) { item.open(); return; } openActiviteit(); if (activiteit) { activiteit.open = true; activiteit.querySelector('summary').focus(); } });
      box.addEventListener('pointerenter', function () { zweeft = true; pauze(); });
      box.addEventListener('pointerleave', function () { zweeft = false; plan(); });
      box.addEventListener('focusin', pauze); box.addEventListener('focusout', function () { w.setTimeout(plan, 0); });
      box.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); verwijder(); } });
      new MutationObserver(toon).observe(edge, { attributes: true, attributeFilter: ['data-ds-edge-stand', 'data-ds-ingeklapt'] });
      new MutationObserver(toon).observe(lippen, { attributes: true, attributeFilter: ['hidden'] });
      d.addEventListener('visibilitychange', toon);
    },
    mount: function (host) {
      var box = el('details', 'ds-edgewerk__activiteit'), title = el('summary'), list = el('ol', '', { 'aria-label': 'Activiteit in deze sessie', 'aria-live': 'polite' });
      activiteit = box; box.append(title, list); host.appendChild(box);
      render = function () {
        title.textContent = 'Activiteit' + (entries.length ? ' · ' + entries.length : ''); list.textContent = '';
        if (!entries.length) { var empty = el('li'); empty.textContent = 'Hier verschijnen echte updates van uw widgets en diensten.'; list.appendChild(empty); }
        entries.forEach(function (x) { var row = el('li'); row.textContent = x.text; row.dataset.state = x.state; if (x.open) { var actie = el('button', 'ds-edgewerk__knop', { type: 'button', 'aria-label': 'Open: ' + x.text }); actie.textContent = 'Openen'; actie.addEventListener('click', x.open); row.appendChild(actie); } list.appendChild(row); });
      }; render();
    },
    run: function (run, action, data) {
      if (action !== 'desktop.task.check') return run(action, data);
      var key = JSON.stringify([data.id, data.index, data.af]);
      if (lopend.has(key)) return lopend.get(key);
      var epoch = generation, item = { text: 'Taakwijziging opslaan…', state: 'pending' };
      entries.unshift(item); entries = entries.slice(0, 40); render();
      var promise = Promise.resolve().then(function () { return run(action, data); }).then(function (result) {
        if (!result || result.ok !== true || result.error) throw new Error('task-outcome-unknown');
        if (epoch === generation) { item.state = 'completed'; item.text = data.af ? 'Taak afgevinkt · opgeslagen in Notities & Taken' : 'Taak heropend · opgeslagen in Notities & Taken'; render(); signaal(item); }
        return result;
      }).catch(function (e) { if (epoch === generation) { item.state = e.outcome === 'blocked' ? 'failed' : 'unknown'; item.text = item.state === 'unknown' ? 'De uitkomst van uw taakwijziging is nog onbekend. Controleer de taak in Notities & Taken voordat u opnieuw handelt.' : 'Taakwijziging niet uitgevoerd. Controleer de taak in Notities & Taken.'; render(); signaal(item); } throw e; }).finally(function () { if (lopend.get(key) === promise) lopend.delete(key); });
      lopend.set(key, promise); return promise;
    },
    wis: function () { generation++; entries = []; gezien.clear(); lopend.clear(); stil(); render(); }
  };
})(window, document);
