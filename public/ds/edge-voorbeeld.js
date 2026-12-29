/* Het voorbeeldscherm van de Edge als tweede scherm (/ds/edge-voorbeeld.html).
   De knoppen doen hier bewust niets naar buiten: er wordt niets verstuurd of
   geboekt, en de statusregel zegt dat ook. Ze bestaan om te laten zien dat
   de Edge de knop van het SCHERM aanklikt en de status van het scherm leest. */
(function (d) {
  'use strict';
  function koppel(knop, status, tekst) {
    d.getElementById(knop).addEventListener('click', function () {
      d.getElementById(status).textContent = tekst;
    });
  }
  koppel('verzoekKnop', 'verzoekStatus', 'Voorbeeld: klaargezet, niets verstuurd');
  koppel('verblijfKnop', 'verblijfStatus', 'Voorbeeld: in uw concept gezet, niets geboekt');
  koppel('aanvraagKnop', 'aanvraagStatus', 'Voorbeeld: er is niets verstuurd. Dit is geen boeking.');
  koppel('bewaarKnop', 'verblijfStatus', 'Voorbeeld: bewaard op dit scherm, niets geboekt');
}(document));
