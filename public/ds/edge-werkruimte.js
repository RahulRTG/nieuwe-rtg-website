/* Edge-presentatie met één gedeelde gesprekseigenaar. */
(function (w, d) {
  'use strict';
  var R = w.RTGDs;
  if (!R) return;
  R.edgeWerkruimte = function (edge, sluit) {
    var h = R.hulp, el = h.el, sessie = R.sessie(), generatie = 0;
    var root = el('section', 'ds-edgewerk', { 'aria-label': 'Uw Edge', id: 'dsEdgeWerkruimte' });
    var kop = el('header', 'ds-edgewerk__kop'), titel = el('h2'), dicht = knop('Klap de Edge in', h.svg('<path d="m6 9 6 6 6-6"/>'), sluit);
    titel.textContent = 'RTG Edge'; kop.append(dicht, titel);
    var menu = knop('Menu', h.svg(h.ICONEN.menu), function () {
      R.edge.openMenu(root.querySelector('.ds-edgewerk__menu > summary') || menu);
    });
    kop.appendChild(menu);
    var standen = el('select', 'ds-edgewerk__standen', { 'aria-label': 'Edge stand' });
    [['balk', 'Horizontale balk'], ['paneel', 'Zijpaneel'], ['werkruimte', 'Volledig scherm']].forEach(function (x) { var o = el('option', '', { value: x[0] }); o.textContent = x[1]; standen.appendChild(o); });
    standen.addEventListener('change', function () { R.edgePresentatie.open(standen.value); }); kop.appendChild(standen);
    var sfeer = el('select', 'ds-edgewerk__thema', { 'aria-label': 'Kleurthema' });
    [['licht', 'Licht'], ['donker', 'Donker'], ['bordeaux', 'Bordeaux']].forEach(function (x) { var o = el('option', '', { value: x[0] }); o.textContent = x[1]; sfeer.appendChild(o); });
    function toonThema() { sfeer.value = d.documentElement.dataset.dsWeergave || 'licht'; }
    toonThema(); w.addEventListener('rtg-weergave', toonThema);
    sfeer.addEventListener('change', function () { if (R.weergave) R.weergave.zet(sfeer.value); }); kop.appendChild(sfeer);
    R.edgeActiviteit.voorkeur(kop); R.weergave.dichtheidskeuze(kop); R.weergave.menu(kop, menu);
    var inhoud = el('div', 'ds-edgewerk__inhoud'), widgets = el('section', 'ds-edgewerk__widgets ds-wereldwerkruimte', { 'aria-label': 'Uw widgets' });
    var widgetkop = el('div', 'ds-edgewerk__widgetkop'), wt = el('h3'); wt.textContent = 'Vandaag';
    var wijzig = knop('Wijzig widgets', 'Widgets wijzigen', function () { kiezer.hidden = !kiezer.hidden; wijzig.setAttribute('aria-expanded', String(!kiezer.hidden)); });
    wijzig.setAttribute('aria-expanded', 'false'); widgetkop.append(wt, wijzig);
    var kiezer = el('div', 'ds-edgewerk__kiezer'), rooster = el('div', 'ds-edgewerk__rooster'); kiezer.hidden = true;
    var werk = el('div', 'ds-edgewerk__werkstuk'); werk.hidden = true;
    widgets.append(widgetkop, kiezer, rooster, werk);
    var kaders = R.edgeKaders(werk, rooster, knop), openApp = function (app, actie) { if (edge.dataset.dsEdgeStand === 'werkruimte' && werelden.openApp(app, actie)) { mobiel.kies('wereld'); return; } kaders.open(app, actie); };
    var gesprek = el('section', 'ds-edgewerk__gesprek', { 'aria-label': 'Gesprek' }), wissel = el('div', 'ds-edgewerk__ontvanger');
    var label = el('label', '', { for: 'dsEdgeOntvanger' }); label.textContent = 'Praten met';
    var ontvanger = el('select', '', { id: 'dsEdgeOntvanger' });
    [['rahul', 'Rahul · Assistent'], ['contacten', 'Mijn contacten']].forEach(function (x) { var o = el('option', '', { value: x[0] }); o.textContent = x[1]; ontvanger.appendChild(o); });
    var avatar = el('span', 'ds-edgewerk__avatar', { 'aria-hidden': 'true' }); avatar.textContent = 'R';
    wissel.append(avatar, label, ontvanger);
    var rahul = el('div', 'ds-edgewerk__rahul'), log = el('div', 'ds-edgewerk__log', { role: 'log', 'aria-label': 'Gesprek met Rahul', 'aria-live': 'polite' });
    var welkom = R.edgeBegroeting(gesprek); log.appendChild(welkom);
    var vorm = el('form', 'ds-edgewerk__invoer'), veld = el('textarea', '', { rows: '1', maxlength: '300', placeholder: 'Vraag Rahul…', 'aria-label': 'Vraag Rahul' });
    var stuur = knop('Verstuur naar Rahul', h.svg(h.ICONEN.stuur)); stuur.type = 'submit'; stuur.classList.add('ds-edgewerk__stuur');
    var mic = knop('Spreek uw vraag in', '', function () {}); mic.hidden = true;
    vorm.append(veld, mic, stuur);
    var status = el('p', 'ds-edgewerk__status', { role: 'status' });
    rahul.append(log, vorm, status);
    var contacten = el('div', 'ds-edgewerk__contacten'); contacten.hidden = true;
    vorm.addEventListener('submit', function (ev) {
      ev.preventDefault(); var q = veld.value.trim();
      if (!q || stuur.disabled) return;
      if (!R.token() && !(w.RTGMetgezel && typeof w.RTGMetgezel.rahul === 'function')) { status.textContent = 'Meld u aan om Rahul te spreken. Uw vraag blijft staan.'; return; }
      if (R.sessie() !== sessie) { wis(); status.textContent = 'Uw account is veranderd. Stel uw vraag opnieuw.'; return; }
      var versie = generatie, antwoord = el('div', 'ds-edgewerk__bericht');
      var gedeeld = w.RTGMetgezel && typeof w.RTGMetgezel.inEdge === 'function';
      if (gedeeld) { welkom.hidden = true; w.RTGMetgezel.inEdge(log); log.removeAttribute('role'); }
      var vraag = el('p', 'ds-edgewerk__bericht ds-edgewerk__bericht--eigen'); vraag.textContent = q;
      root.setAttribute('data-ds-antwoord', ''); welkom.hidden = true; if (!gedeeld) log.append(vraag, antwoord); stuur.disabled = true; status.textContent = '';
      Promise.resolve(R.edge.vraag(q, stuur, gedeeld ? status : antwoord)).then(function (ok) {
        if (versie !== generatie) return;
        if (ok && veld.value.trim() === q) veld.value = '';
        if (!ok) status.textContent = 'Uw vraag blijft staan. U kunt het opnieuw proberen.';
      }).catch(function () { if (versie === generatie) status.textContent = 'Geen verbinding. Uw vraag blijft staan.'; }).finally(function () {
        if (versie !== generatie) return;
        stuur.disabled = false; log.scrollTop = log.scrollHeight;
      });
    });
    veld.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); vorm.requestSubmit(); } });
    var inzicht = knop('Context en besluiten', 'Context en besluiten', function () {
      var ja = root.toggleAttribute('data-ds-inzicht'); inzicht.setAttribute('aria-expanded', String(ja));
    }); inzicht.setAttribute('aria-expanded', 'false'); inzicht.classList.add('ds-edgewerk__inzicht');
    gesprek.append(wissel); R.edgeActiviteit.mount(gesprek); gesprek.append(inzicht, rahul, contacten); inhoud.append(widgets, gesprek); root.append(kop, inhoud); root.hidden = true; edge.prepend(root);
    var communicatie = R.edgeCommunicatie(gesprek, ontvanger, avatar, rahul, contacten, edge);
    var werelden = R.edgeWerelden(inhoud, gesprek, knop);
    var mobiel = R.edgeMobiel(root, werelden, knop);
    R.edgeGekozenContext = function () { return werelden.context(); };
    var begin = d.body.dataset.rtgWorld === 'foundation' ? ['foundation-agenda', 'foundation-leren', 'foundation-schrijven'] : ['agenda', 'notities', 'reisboek', 'bestanden'], gekozen = begin.slice(), gestart = false, leven = [];
    function knop(naam, html, doe) { var b = el('button', 'ds-edgewerk__knop', { type: 'button', 'aria-label': naam }); b.innerHTML = html; if (doe) b.addEventListener('click', doe); return b; }
    function wis() {
      generatie++; R.edgeActiviteit.wis(); sessie = R.sessie(); werelden.wis(); mobiel.reset(); root.removeAttribute('data-ds-antwoord'); veld.value = ''; status.textContent = ''; stuur.disabled = false;
      var eigenaar = log.querySelector('.ds-rahul');
      if (eigenaar) { eigenaar.hidden = true; d.body.appendChild(eigenaar); eigenaar.classList.remove('ds-rahul--edge'); }
      log.textContent = ''; log.setAttribute('role', 'log'); log.appendChild(welkom); welkom.hidden = false; communicatie.wis(); kaders.wis();
      leven.forEach(function (x) { x.destroy(); }); leven = []; rooster.textContent = ''; gestart = false;
      ontvanger.value = 'rahul'; ontvanger.dispatchEvent(new Event('change')); rahul.hidden = false; contacten.hidden = true; werk.hidden = true; rooster.hidden = false;
      if (R.edgeWidgets) R.edgeWidgets.wis();
    }
    function start() {
      if (sessie !== R.sessie()) wis();
      if (gestart) return; gestart = true;
      var versie = generatie; rooster.textContent = 'Uw widgets worden opgehaald…';
      R.edgeWidgets.laad().then(function (bron) {
        if (versie !== generatie) return;
        if (w.Spraak) w.Spraak.koppel(mic, { opTekst: function (zin) { if (versie === generatie) { veld.value = zin; veld.focus(); } }, nietVerstaan: function () { status.textContent = 'Niet verstaan. Probeer opnieuw of typ uw vraag.'; } });
        R.edgeWidgetvlak(bron, gekozen, rooster, kiezer, knop, openApp,
          function () { leven.forEach(function (x) { x.destroy(); }); leven = []; },
          function (x) { leven.push(x); });
      }).catch(function () { if (versie !== generatie) return; rooster.textContent = ''; rooster.appendChild(knop('Probeer widgets opnieuw', 'Probeer widgets opnieuw', function () { gestart = false; start(); })); });
    }
    root.addEventListener('click', function (ev) { if (sessie !== R.sessie()) { ev.preventDefault(); ev.stopImmediatePropagation(); wis(); sluit(); } }, true);
    w.addEventListener('rtf-session-changed', function () { wis(); sluit(); });
    w.addEventListener('storage', function () { if (sessie !== R.sessie()) wis(); });
    w.addEventListener('pagehide', wis);
    return { root: root, activiteit: function () { mobiel.kies('gesprek'); }, dienst: function (id) { mobiel.kies('gesprek'); communicatie.open(id); }, open: function (stand) { root.hidden = false; standen.value = stand; if (stand === 'werkruimte') werelden.open(); else werelden.sluit(); if (stand !== 'balk') start(); }, sluit: function () { root.hidden = true; werelden.sluit(); }, wis: wis };
  };
}(window, document));
