/* De catalogus levert de deuren; geen verzonnen projecten, rechten of gegevens. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs, el = R.hulp.el;
  R.edgeVerversWidgets = function () {
    Array.prototype.forEach.call(d.querySelectorAll('.ds-edgewerk__widget[data-widget]'), function (card) {
      d.dispatchEvent(new CustomEvent('rtg-widget-changed', { detail: { id: card.dataset.widget } }));
    });
  };
  var catalogus;
  R.edgeCatalogus = function () {
    if (!catalogus) catalogus = fetch('/shared/interface/world-widget-catalog.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('catalogus'); return r.json(); })
      .catch(function (e) { catalogus = null; throw e; });
    return catalogus;
  };
  R.edgeIndelingBewaren = function (host, voorkeur, status, waarde, knop) {
    var bewaren = knop('Bewaar werkruimte', 'Indeling bewaren', function () {
      bewaren.disabled = true;
      voorkeur.bewaar(waarde()).then(function () { if (voorkeur.actueel()) status.textContent = 'Werkruimte opgeslagen.'; })
        .catch(function (e) { if (voorkeur.actueel()) status.textContent = e.message; }).finally(function () { bewaren.disabled = false; });
    });
    bewaren.classList.add('ds-edgewerk__bewaar'); host.closest('.ds-edgewerk').querySelector('.ds-edgewerk__instellingen').appendChild(bewaren);
  };
  R.edgeBegroeting = function (gesprek) {
    var box = el('div', 'ds-edgewerk__welkom'), title = el('h3'), voorstel = el('div', 'ds-edgewerk__voorstel');
    title.textContent = 'Goed voorbereid.';
    var kop = el('strong'), tekst = el('p'); kop.textContent = 'Waar wilt u mee verder?';
    tekst.textContent = 'Kies de appnamen en voeg uw toelichting toe. U bepaalt wat Rahul meekrijgt.'; voorstel.append(kop, tekst);
    var acties = el('div', 'ds-edgewerk__voorstelacties'), kies = el('button', 'ds-edgewerk__knop', { type: 'button' }), later = el('button', 'ds-edgewerk__knop', { type: 'button' });
    kies.textContent = 'Kies context'; later.textContent = 'Later';
    kies.addEventListener('click', function () { var context = gesprek.querySelector('.ds-edgewereld__context'); context.open = true; context.querySelector('summary').focus(); });
    later.addEventListener('click', function () { box.hidden = true; gesprek.querySelector('.ds-edgewerk__invoer textarea').focus(); });
    acties.append(kies, later); box.append(title, voorstel, acties); return box;
  };
  R.edgeWereldcontext = function (gesprek, wijzig) {
    var context = el('details', 'ds-edgewereld__context'), summary = el('summary'); summary.textContent = 'Context voor dit gesprek';
    var uitleg = el('p'); uitleg.textContent = 'Deel alleen de gekozen appnamen en uw toelichting. Gegevens uit de apps worden niet automatisch gelezen.';
    var keuzes = el('div'), notitie = el('textarea', '', { maxlength: '1000', rows: '2', 'aria-label': 'Toelichting voor Rahul', placeholder: 'Wat wilt u uit deze werelden bespreken?' });
    notitie.addEventListener('input', wijzig); context.append(summary, uitleg, keuzes, notitie); gesprek.querySelector('.ds-edgewerk__kanalen').after(context);
    return { keuzes: keuzes, notitie: notitie };
  };
  R.edgeWerkblad = function (root, kies, openApp, knop) {
    var side = el('aside', 'ds-edgewereld__zij'), nav = el('nav', '', { 'aria-label': 'Uw werkruimte' });
    var label = el('small'); label.textContent = 'UW WERKRUIMTE';
    var home = knop('Toon werkblad', 'Mijn werkblad', function () { kies(''); });
    var namen = { living: 'LivingOS', travel: 'TravelOS', work: 'WorkOS', foundation: 'FoundationOS' }, buttons = {};
    var title = el('small'); title.textContent = 'VERBONDEN WERELDEN'; nav.append(label, home, title);
    Object.keys(namen).forEach(function (id) {
      var b = knop('Open ' + namen[id], namen[id], function () { kies(id); }); b.dataset.world = id; b.dataset.publicWorld = id; buttons[id] = b; nav.appendChild(b);
    });
    var note = el('p'); note.textContent = 'Uw eigen apps. Eén plek om verder te werken.';
    side.append(nav, note); root.prepend(side);
    var search = el('details', 'ds-edgewereld__zoek'), sum = el('summary'); sum.textContent = 'Onderdeel openen';
    var input = el('input', '', { type: 'search', 'aria-label': 'Zoek in alle werelden', placeholder: 'Zoek een app…', maxlength: '100' });
    var results = el('div', 'ds-edgewereld__resultaten'), apps = [];
    var count = el('p', 'ds-edgewereld__status', { role: 'status' });
    search.append(sum, input, count, results); side.appendChild(search);
    function teken() {
      results.textContent = ''; var q = input.value.trim().toLocaleLowerCase();
      var found = apps.filter(function (a) { return !q || (a.name + ' ' + (namen[a.world] || '')).toLocaleLowerCase().includes(q); });
      count.textContent = found.length ? found.length + ' onderdelen' : 'Geen onderdelen gevonden.';
      found.slice(0, 30).forEach(function (a) {
        var b = knop('Open onderdeel ' + a.name, '', function () { if (openApp(a)) { search.open = false; root.querySelector('.ds-edgewereld__tools select').focus(); } });
        var name = el('span'), world = el('small'); name.textContent = a.name; world.textContent = namen[a.world] || ''; b.append(name, world); results.appendChild(b);
      });
    }
    input.addEventListener('input', teken);
    search.addEventListener('toggle', function () { if (search.open) input.focus(); });
    return {
      update: function (id) { root.closest('.ds-edgewerk').dataset.edgeSfeer = namen[id] ? id : (namen[d.body.dataset.rtgWorld] ? d.body.dataset.rtgWorld : 'living'); home.setAttribute('aria-current', id ? 'false' : 'page'); Object.keys(buttons).forEach(function (k) { buttons[k].setAttribute('aria-current', k === id ? 'page' : 'false'); }); },
      catalogus: function (list) { apps = list.filter(function (a) { return namen[a.world] && typeof a.url === 'string' && a.url.startsWith('/apps/') && !a.url.startsWith('//'); }); teken(); },
      wis: function () { apps = []; input.value = ''; results.textContent = ''; search.open = false; }
    };
  };
})(window, document);
