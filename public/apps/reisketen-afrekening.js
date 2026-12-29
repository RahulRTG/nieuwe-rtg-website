/* Een afrekening op verzoek: alleen lezen, nooit betalen of vrijgeven.
   De werktafel bewaakt generatie en actuele sessie, ook na antwoordvertraging. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function geld(c) { return c === null ? 'onbekend' : (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  function teken(host, reis, lees) {
    if (!reis.offerte) return;
    var vak = node('section'); vak.className = 'ds-velden'; vak.dataset.reisAfrekening = '';
    var knop = node('button', 'Controleer afrekening in grootboek'); knop.type = 'button'; knop.className = 'ds-knop ds-knop--stil';
    var inhoud = node('div'); inhoud.setAttribute('role', 'status'); vak.append(knop, inhoud); host.appendChild(vak);
    knop.addEventListener('click', async function () {
      knop.disabled = true; inhoud.textContent = 'Contract en bestaande boeking controleren...';
      try {
        var r = await lees({ ref: reis.ref, versie: reis.versie, offerteHash: reis.offerte.hash });
        if (!vak.isConnected) return;
        if (!r) { inhoud.textContent = 'Deze controle is vervallen. Vernieuw de reisbron en controleer opnieuw.'; return; }
        if (r.error) throw new Error(r.error);
        var a = r.afrekening; inhoud.replaceChildren(node('h5', 'Afrekening: momentcontrole'),
          node('p', 'Inning: ' + a.betaling.status + ' · aangetroffen: ' + geld(a.betaling.ontvangenCenten)),
          node('p', 'Contractverkoop: ' + geld(a.verkoopCenten) + ' · leveranciers: ' + geld(a.leveranciersCenten) +
            ' · verschil vóór overige kosten: ' + geld(a.verkopersVerschilCenten)));
        var lijst = node('ul');
        a.regels.forEach(function (p) { lijst.appendChild(node('li', p.wat + ' · ' + p.naam + ' · ' + p.levering +
          ' · contractbedrag leverancier ' + geld(p.leverancierCenten) + ' · uitbetaald ' + geld(p.uitbetaaldCenten))); });
        inhoud.append(lijst, w.RTGReisCommissie.kaart(a.commissie), node('p', 'Providerkosten: ' + geld(a.pspKostenCenten) + ' · terugbetaald: ' + geld(a.terugbetaaldCenten) + (a.terugTeBetalenCenten ? ' · nog terug te betalen: ' + geld(a.terugTeBetalenCenten) : '')),
          node('p', a.uitleg), node('p', 'Beleid ' + a.beleid.versie + ': ' + a.beleid.providerkeuze));
        a.blokkades.forEach(function (b) { inhoud.appendChild(node('p', b)); });
      } catch (e) { if (vak.isConnected) inhoud.textContent = e.message || 'Controle onbekend. Vernieuw de bron.'; }
      finally { if (vak.isConnected) knop.disabled = false; }
    });
  }
  w.RTGReisAfrekening = { teken: teken };
})(window);
