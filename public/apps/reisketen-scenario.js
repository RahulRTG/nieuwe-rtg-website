/* Het annuleringsvoorstel: de verkoper vult bedragen in, de reiziger aanvaardt ze en beide
   zien waar het geld staat. Geen standaardpercentage; de server bewaakt elke stap. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; if (tag === 'p') n.className = 'ds-meta'; return n; }
  function vinkje(tekst) {
    var l = node('label'), el = node('input'); l.className = 'ds-vinkregel'; el.type = 'checkbox'; l.append(el, node('span', tekst)); return { regel: l, vink: el };
  }
  function moment(at, uur) { return new Date(at).toLocaleString(document.documentElement.lang || navigator.language, uur ? { dateStyle: 'long', timeStyle: 'short' } : { dateStyle: 'long' }); }
  function geld(c) { return (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  function formulier(form, vraag, reis) {
    if (vraag.soort !== 'annulering') return function () { return {}; };
    if ((reis.leveringen || []).some(function (p) { return p.status === 'geleverd' && vraag.onderdelen.includes(p.id); })) {
      form.appendChild(node('p', 'Een van deze onderdelen is al geleverd en kan niet meer worden geannuleerd. Beantwoord de vraag met een toelichting.'));
      return function () { return {}; };
    }
    var keuze = vinkje('Doe een annuleringsvoorstel met bedragen.'), aan = keuze.vink; form.appendChild(keuze.regel);
    var vak = node('fieldset'); vak.className = 'ds-velden'; vak.disabled = true; vak.hidden = true;
    vak.setAttribute('aria-label', 'Annuleringsvoorstel, bedragen in euro');
    vak.append(node('p', (reis.betaling && reis.betaling.status === 'betaald'
      ? 'Na akkoord van de reiziger vervallen deze onderdelen en gaat het bedrag direct terug naar de reiziger, van het tegoed waarop u de reissom ontving.'
      : 'Deze reis is nog niet betaald. Vul bij de reiziger nul in; bij akkoord vervalt de hele reis.') +
      ' Het voorstel geldt zeven dagen. Uw leverancier beslist zelf of hij de lagere vergoeding aanvaardt; tot dan blijft u hem het hele bedrag schuldig.'));
    var regels = vraag.onderdelen.map(function (id) {
      var p = reis.offerte.onderdelen.find(function (x) { return x.id === id; });
      function veld(tekst, max) {
        var l = node('label'), el = node('input'); l.className = 'ds-veldlabel'; el.className = 'ds-invoer';
        el.type = 'number'; el.min = '0'; el.max = (max / 100).toFixed(2); el.step = '0.01'; el.inputMode = 'decimal'; el.required = true;
        l.append(node('span', p.wat + ': ' + tekst), el); vak.appendChild(l); return el;
      }
      return { id: id, terug: veld('terug aan reiziger, in euro', p.centen),
        minder: veld('lager bedrag voor leverancier, in euro', p.verschuldigdCenten) };
    });
    aan.addEventListener('change', function () { vak.disabled = !aan.checked; vak.hidden = !aan.checked; });
    form.appendChild(vak);
    return function () { return aan.checked ? { berekening: { uitvoerenNaAkkoord: true, regels: regels.map(function (r) {
      return { id: r.id, terugAanReizigerCenten: Math.round(Number(r.terug.value) * 100), verminderingLeverancierCenten: Math.round(Number(r.minder.value) * 100) };
    }) } } : {}; };
  }
  function knop(tekst) { var b = node('button', tekst); b.type = 'button'; b.className = 'ds-knop ds-knop--stil'; return b; }
  /* Waar staat het geld? Alleen wat de server heeft vastgelegd. */
  function terugstand(t, rol) {
    var bedrag = geld(t.centen), op = t.at ? ' op ' + moment(t.at) : '';
    if (t.status === 'terugbetaald') return bedrag + ' is terugbetaald' + op + (rol === 'lid' ? ' op uw RTG Pay-tegoed.' : '.');
    if (t.status === 'afgewezen') return 'De terugbetaling van ' + bedrag + ' is door RTG afgewezen' + (t.reden ? ': ' + t.reden : '.');
    if (t.status === 'kantoor') return bedrag + ' wordt teruggestort zodra een medewerker van RTG de betaling heeft uitgevoerd.';
    if (rol === 'lid') return bedrag + ' is onderweg naar u. Het reisbureau moet dit nog kunnen betalen; RTG probeert het vanzelf opnieuw.';
    return bedrag + ' is nog niet terugbetaald. ' + (t.wacht === 'tegoed' ? 'Uw tegoed bij RTG is te laag. Zodra er genoeg staat, betaalt RTG de reiziger terug.' : 'RTG probeert het vanzelf opnieuw.');
  }
  function toon(host, vraag, reis, rol, verstuur) {
    var antwoord = vraag.antwoord, b = antwoord && antwoord.berekening, u = antwoord && antwoord.uitvoerbaar, t = vraag.teruggave; if (!b) return;
    var namen = {}; reis.offerte.onderdelen.forEach(function (p) { namen[p.id] = p.wat; });
    host.appendChild(node('p', (vraag.akkoord ? 'Aanvaard annuleringsvoorstel. Terug aan reiziger: ' : 'Annuleringsvoorstel, niet uitgevoerd. Terug aan reiziger: ') + geld(b.terugAanReizigerCenten) + '.'));
    b.regels.forEach(function (r) { host.appendChild(node('p', (namen[r.id] || r.id) + ': ' + geld(r.terugAanReizigerCenten) + ' terug')); });
    if (rol === 'verkoper') host.appendChild(node('p', 'Voorgestelde vermindering leveranciersbedrag: ' + geld(b.verminderingLeverancierCenten) +
      ' · verschil voor verkoper: ' + geld(b.verminderingLeverancierCenten - b.terugAanReizigerCenten) +
      '. Negatief verschil vraagt dekking. Exclusief onbekende kosten, btw en commissies.'));
    if (t) { var stand = node('p', terugstand(t, rol)); stand.dataset.teruggaveStand = t.status; host.appendChild(stand); }
    if (t && t.status === 'open' && rol === 'verkoper') {
      var weer = knop('Probeer terugbetaling opnieuw'); host.appendChild(weer);
      weer.addEventListener('click', function () { verstuur('keten/teruggave', { ref: reis.ref, nazorgId: vraag.id }); });
    }
    if (!u || vraag.akkoord) return;
    var tot = new Date(u.geldigTot);
    if (u.vervangen) { host.appendChild(node('p', 'Er is een nieuwere vraag over dit onderdeel. Dit voorstel geldt niet meer.')); return; }
    if (tot <= new Date()) { host.appendChild(node('p', 'Dit voorstel is verlopen.')); return; }
    host.appendChild(node('p', 'Geldig tot ' + moment(tot, true) + '.'));
    if (rol !== 'lid') return;
    var zeker = vinkje('Ik wil dit annuleren en krijg ' + geld(b.terugAanReizigerCenten) + ' terug. Dit kan niet ongedaan worden gemaakt.'), ja = zeker.vink; ja.dataset.annuleerAkkoord = '';
    var doe = knop('Annuleer volgens dit voorstel'), melding = node('p'); melding.setAttribute('role', 'status');
    doe.addEventListener('click', function () {
      if (!ja.checked) { melding.textContent = 'Bevestig eerst dat u wilt annuleren.'; ja.focus(); return; }
      verstuur('keten/nazorg/akkoord', { ref: reis.ref, versie: reis.versie, nazorgId: vraag.id, terugCenten: b.terugAanReizigerCenten, idem: crypto.randomUUID() });
    });
    host.append(zeker.regel, doe, melding);
  }
  w.RTGReisScenario = { formulier: formulier, toon: toon };
})(window);
