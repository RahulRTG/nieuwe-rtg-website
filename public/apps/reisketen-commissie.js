/* Wat RTG over een reis rekent, voor het reisbureau dat hem verkoopt. Percentages en
   uitkomst komen van de server; vooraf telt dit deel alleen het eigen deel op. */
(function (w) {
  'use strict';
  function node(tag, tekst) { var n = document.createElement(tag); if (tekst != null) n.textContent = tekst; return n; }
  function geld(c) { return (c / 100).toLocaleString(document.documentElement.lang || navigator.language, { style: 'currency', currency: 'EUR' }); }
  /* Onder het offerteformulier: geeft een functie die de regel opnieuw telt. */
  function vooraf(form, regel) {
    if (!regel) return function () {};
    var p = node('p'); p.className = 'ds-meta'; p.setAttribute('role', 'status'); p.dataset.reisCommissie = ''; form.appendChild(p);
    function tel() {
      var som = 0, geldig = true;
      form.querySelectorAll('[data-onderdeel]').forEach(function (rij) {
        var prijs = rij.querySelector('[name="centen"]'), kost = rij.querySelector('[name="verschuldigdCenten"]');
        if (prijs.value === '' || kost.value === '' || Number(kost.value) > Number(prijs.value)) geldig = false;
        som += Number(prijs.value) - Number(kost.value);
      });
      var t = regel.tarieven;
      p.textContent = (geldig ? 'Verkoop min leveranciers: ' + geld(som) + '. ' : '') + (t
        ? 'RTG rekent commissie over uw eigen deel zonder btw: ' + (t.betaald === t.gratis ? t.gratis + '%' : t.betaald + '% bij een betaald lid en ' + t.gratis + '% bij een gratis lid') + '. Wat u zelf levert, telt helemaal mee.'
        : 'Het abonnement van uw zaak is niet vastgelegd. RTG stelt de commissie over uw eigen deel later vast.');
    }
    form.addEventListener('input', tel);
    return tel;
  }
  /* In de afrekening van de reis. */
  function kaart(c) {
    var vak = node('section'); vak.dataset.commissieStand = c.status;
    vak.appendChild(node('h5', 'Commissie van RTG'));
    if (c.pct != null && c.commissieCenten != null) vak.appendChild(node('p', 'Uw eigen deel: ' + geld(c.eigenDeelCenten) + ' · zonder btw ' + geld(c.grondslagCenten) +
      ' · ' + c.pct + '% = ' + geld(c.commissieCenten) + (c.btwCenten ? ' + ' + geld(c.btwCenten) + ' btw' : '')));
    vak.appendChild(node('p', c.uitleg));
    return vak;
  }
  w.RTGReisCommissie = { vooraf: vooraf, kaart: kaart };
})(window);
