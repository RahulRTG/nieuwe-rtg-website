/* Stand Lidmaatschap in RTG Geld, deel "toch blijven": de opzegging intrekken tot de
   einddatum. Eerst lezen wat er doorloopt, dan een bevestiging. Kan het niet, dan staat
   hier de reden van de server. Hoort bij ./lidmaatschap.js, dat de stand laadt. */
(function (w, d) {
  'use strict';
  var esc = function (s) { return w.Geld.esc(s); };

  function html(a) {
    if (!a.kan || !a.kan.intrekken) return '';
    return '<h2>Toch blijven</h2><div class="kaart" id="lmIntrek">' +
        '<p class="stil">Tot ' + esc(w.Geld.datum(a.eindigtOp)) + ' kan de opzegging nog worden ingetrokken.</p>' +
        '<div class="geld-afstand"><button class="knop" id="lmBedenk" type="button" aria-controls="lmIntrekGevolg">Opzegging intrekken</button></div>' +
        '<div id="lmIntrekGevolg" aria-live="polite"></div>' +
      '</div>';
  }

  function gevolg(h) {
    return function (v) {
      var i = v.intrekken || {}, maand = h.bedrag(h.abo.maandBedrag);
      if (!i.kan) return '<p class="geld-afstand" id="lmIntrekNiet">' + esc(i.reden || 'Intrekken kan nu niet. Vraag de ledenbalie.') + '</p>';
      return '<div class="geld-afstand" id="lmIntrekTekst">' +
          '<p>Dezelfde afspraak loopt door. ' + h.z('Er verandert niets aan je bedrag of voorwaarden.', 'Er verandert niets aan uw bedrag of voorwaarden.') + '</p>' +
          h.rij('Per maand', maand ? esc(maand) : 'geen bedrag afgesproken') +
          h.rij('Termijnen die terugkomen', esc(i.termijnenTerug)) +
          '<div class="geld-afstand"><button class="knop hoofd" id="lmIntrekJa" type="button">Ja, ik blijf lid</button> ' +
            '<button class="knop" id="lmIntrekNee" type="button">Opzegging laten staan</button></div>' +
        '</div>';
    };
  }

  async function trekIn(knop, h) {
    knop.disabled = true;
    try {
      if (!h.bevestiging()) throw new Error('Bekijk eerst opnieuw wat er doorloopt.');
      await w.Geld.api('/api/mijn/abonnement/opzegging/intrekken', h.bevestiging());
      await h.laad();
      d.getElementById('lmUitslag').innerHTML = '<div class="kaart" tabindex="-1" id="lmUitslagKaart"><p>' +
        h.z('Je opzegging is ingetrokken. Je lidmaatschap loopt door zoals afgesproken.',
          'Uw opzegging is ingetrokken. Uw lidmaatschap loopt door zoals afgesproken.') + '</p></div>';
      d.getElementById('lmUitslagKaart').focus();
    } catch (e) {
      if (e.status === 409) await h.laad();
      knop.disabled = false;
      w.Geld.melding(e.message);
    }
  }

  function klik(b, h) {
    if (b.id === 'lmBedenk') h.bekijk('#lmIntrekGevolg', gevolg(h));
    else if (b.id === 'lmIntrekJa') trekIn(b, h);
    else if (b.id === 'lmIntrekNee') { h.wis(); d.getElementById('lmIntrekGevolg').innerHTML = ''; }
  }

  w.RTGGeldIntrek = { html: html, klik: klik };
})(window, document);
