/* RTG School Partner: de directie kiest hoe lang foto's en pdf's bij opdrachten
   blijven staan. Hoort bij ./directie.js. Korter zetten kan bijlagen wissen; de
   server zegt hoeveel, en pas na een akkoord op dat aantal gebeurt het. */
window.SPart = window.SPart || {};
window.SPart.bijlagetermijn = function (vak, stand, stuur, esc, meld) {
  'use strict';
  vak.innerHTML = '<div class="kop">Foto\'s en pdf\'s bij opdrachten</div>' +
    '<p class="stil">Hoe lang blijven ze staan na het nakijken? Uw school bepaalt dit. Bewaar ze niet langer dan nodig en neem de keuze op in uw privacybeleid. Tekst, feedback en cijfer blijven staan.</p>' +
    '<div class="rij ds-inhoud-mt60"><select class="veld" id="dpBijTermijn" aria-label="Bewaartermijn na het nakijken">' +
    stand.keuzes.map(function (k) {
      return '<option value="' + k.dagen + '"' + (k.dagen === stand.dagen ? ' selected' : '') + '>' + esc(k.naam) + (k.dagen === stand.standaard ? ' (standaard)' : '') + '</option>';
    }).join('') + '</select><button class="knop" id="dpBijZet" type="button">Vastleggen</button></div>' +
    '<p class="stil">Niet ingeleverd: weg na ' + stand.nietIngeleverd + ' dagen. Niet nagekeken: weg na een jaar. Gebruik bijlagen niet voor schoolexamens als uw school daarvoor een langere termijn heeft.</p>';
  var kies = vak.querySelector('#dpBijTermijn');
  function zet(akkoord) {
    var dagen = Number(kies.value);
    stuur({ dagen: dagen, akkoord: akkoord }).then(function (r) {
      if (r.body.wist && r.body.error) {
        if (window.confirm(r.body.error + ' Ze komen niet terug. Doorgaan?')) return zet(r.body.wist);
        kies.value = String(stand.dagen);
        return;
      }
      if (r.body.error) return meld(r.body.error);
      stand.dagen = dagen;
      meld(r.body.ongewijzigd ? 'Dit stond al zo.' : 'De bewaartermijn is vastgelegd.');
    });
  }
  vak.querySelector('#dpBijZet').addEventListener('click', function () { zet(); });
};
