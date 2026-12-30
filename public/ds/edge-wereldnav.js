/* Persoonlijke navigatie over de bestaande catalogus: appowners houden hun routes. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el;
  R.edgeWereldnav = function (host, world, apps, open, knop) {
    var voorkeur = R.edgeVoorkeur('edge-' + world), order = [], hidden = [], labels = {}, groups = {}, active = null, wijziging = 0;
    var defaults = {
      living: ['agenda', 'foodcourt', 'mall', 'wonen', 'uitgaan', 'notities'],
      travel: ['reisboek', 'reizen', 'reizen-veilig', 'agenda', 'bestanden'],
      work: ['project-room', 'werk', 'decision-room', 'rtmail', 'office'],
      foundation: ['foundation-leren', 'foundation-meedoen-ontdekken', 'foundation-hulpwijzer', 'foundation-agenda', 'foundation-vrienden']
    }[world];
    var byId = Object.create(null); apps.forEach(function (a) { byId[a.id] = a; });
    function begin() { order = defaults.filter(function (id) { return !!byId[id]; }); if (!order.length) order = apps.slice(0, 5).map(function (a) { return a.id; }); hidden = []; labels = {}; groups = {}; }
    begin();
    var nav = el('nav', 'ds-edgewereld__links', { 'aria-label': 'Navigatie ' + world }), edit = el('div', 'ds-edgewereld__editor'); edit.hidden = true;
    var status = el('p', 'ds-edgewereld__status', { role: 'status' });
    var pas = knop('Pas navigatie aan in ' + world, 'Pas aan', function () { edit.hidden = !edit.hidden; nav.hidden = !edit.hidden; pas.setAttribute('aria-expanded', String(!edit.hidden)); tekenEditor(); });
    pas.setAttribute('aria-expanded', 'false'); host.append(nav, pas, edit, status);
    function titel(id) { return labels[id] || byId[id].name; }
    function kies(id, herstel) { if (id && !byId[id]) return; if (!herstel) wijziging++; active = id || null; teken(); open(active ? byId[active] : null); }
    function teken() {
      nav.textContent = ''; var last = '';
      order.filter(function (id) { return byId[id] && hidden.indexOf(id) < 0; }).forEach(function (id) {
        if (groups[id] && groups[id] !== last) { var g = el('small'); g.textContent = groups[id]; nav.appendChild(g); last = groups[id]; }
        var b = knop(titel(id), '', function () { kies(id); }); b.textContent = titel(id); b.dataset.app = id;
        b.setAttribute('aria-current', id === active ? 'page' : 'false'); nav.appendChild(b);
      });
      if (!nav.firstChild) nav.textContent = 'Voeg onderdelen toe via Pas aan.';
    }
    function verplaats(id, doel) { var van = order.indexOf(id); if (van < 0 || doel < 0 || doel >= order.length) return; order.splice(van, 1); order.splice(doel, 0, id); wijziging++; teken(); tekenEditor(id); }
    function tekenEditor(focus) {
      edit.textContent = '';
      order.filter(function (id) { return byId[id]; }).forEach(function (id, index) {
        var rij = el('div', 'ds-edgewereld__editrij', { draggable: 'true', 'data-nav-id': id });
        var naam = el('input', '', { value: titel(id), maxlength: '60', 'aria-label': 'Naam voor ' + byId[id].name });
        naam.addEventListener('change', function () { labels[id] = naam.value.trim().slice(0, 60); wijziging++; teken(); });
        var groep = el('input', '', { value: groups[id] || '', maxlength: '40', placeholder: 'Groep', 'aria-label': 'Groep voor ' + byId[id].name });
        groep.addEventListener('change', function () { groups[id] = groep.value.trim().slice(0, 40); wijziging++; teken(); });
        var zichtbaar = el('label'), check = el('input', '', { type: 'checkbox' }); check.checked = hidden.indexOf(id) < 0;
        zichtbaar.append(check, d.createTextNode('Zichtbaar'));
        check.addEventListener('change', function () { hidden = hidden.filter(function (x) { return x !== id; }); if (!check.checked) hidden.push(id); wijziging++; teken(); });
        var op = knop('Verplaats ' + titel(id) + ' omhoog', '↑', function () { verplaats(id, index - 1); }); op.disabled = index === 0;
        var neer = knop('Verplaats ' + titel(id) + ' omlaag', '↓', function () { verplaats(id, index + 1); }); neer.disabled = index === order.length - 1;
        rij.append(naam, groep, zichtbaar, op, neer);
        rij.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', id); });
        rij.addEventListener('dragover', function (e) { e.preventDefault(); rij.setAttribute('data-drop', ''); });
        rij.addEventListener('dragleave', function () { rij.removeAttribute('data-drop'); });
        rij.addEventListener('drop', function (e) { e.preventDefault(); rij.removeAttribute('data-drop'); verplaats(e.dataTransfer.getData('text/plain'), index); });
        edit.appendChild(rij);
      });
      var toevoegen = el('select', '', { 'aria-label': 'Onderdeel toevoegen in ' + world });
      var leeg = el('option', '', { value: '' }); leeg.textContent = 'Onderdeel toevoegen…'; toevoegen.appendChild(leeg);
      apps.filter(function (a) { return order.indexOf(a.id) < 0; }).forEach(function (a) { var o = el('option', '', { value: a.id }); o.textContent = a.name; toevoegen.appendChild(o); });
      toevoegen.addEventListener('change', function () { if (!byId[toevoegen.value] || order.length >= 40) return; order.push(toevoegen.value); wijziging++; teken(); tekenEditor(); });
      var bewaar = knop('Bewaar navigatie in ' + world, 'Bewaar indeling', function () {
        bewaar.disabled = true; status.textContent = 'Opslaan…';
        voorkeur.bewaar({ order: order, hidden: hidden, active: hidden.indexOf(active) < 0 && order.indexOf(active) >= 0 ? active : null, labels: labels, groups: groups })
          .then(function () { status.textContent = 'Indeling opgeslagen.'; }).catch(function (e) { if (voorkeur.actueel()) status.textContent = e.message; })
          .finally(function () { bewaar.disabled = false; });
      });
      edit.append(toevoegen, bewaar, knop('Herstel standaard in ' + world, 'Herstel standaard', function () { begin(); wijziging++; teken(); tekenEditor(); status.textContent = 'Standaard hersteld; kies Bewaar indeling.'; }));
      if (focus) { var row = Array.prototype.find.call(edit.querySelectorAll('[data-nav-id]'), function (r) { return r.dataset.navId === focus; }); if (row) row.querySelector('input').focus(); }
    }
    teken();
    voorkeur.lees().then(function (p) {
      if (!voorkeur.actueel() || wijziging || !p || !p.updatedAt) return;
      order = p.order.filter(function (id) { return !!byId[id]; }); hidden = p.hidden; labels = p.labels || {}; groups = p.groups || {};
      var zichtbaar = order.filter(function (id) { return hidden.indexOf(id) < 0; });
      kies(zichtbaar.indexOf(p.active) >= 0 ? p.active : zichtbaar[0], true);
    }).catch(function () { if (voorkeur.actueel()) status.textContent = 'Bewaarde indeling niet bereikbaar. Uw wijzigingen blijven hier staan.'; });
    return { start: function () { if (order.length) kies(order[0], true); }, kies: kies };
  };
})(window, document);
