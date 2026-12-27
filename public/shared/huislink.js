/* EEN LINK BINNEN HET HUIS, KLIKBAAR IN DE TEKST VAN EEN ANDER.

   Een zaak zet in een post, een mail of op haar site een adres in RTG: de aanmeldlink
   voor haar post (server/kern/marketing/studio.js) of een campagnelink
   (server/kern/marketing/campagnes.js). Die tekst komt van een ander, dus hier staat
   geen "alles wat met /apps/ begint" maar precies de twee vormen die het huis zelf
   maakt. Al het andere blijft tekst. Beide schermen schrijven niets bij het openen:
   aanmelden en boeken doet het lid daar zelf.

   Een adres buiten RTG hoort hier niet. RTMAIL laat dat eerst bevestigen
   (public/apps/rtmail.html, externPoort); De Salon en de RTG-browser openen het niet.

   Levert window.RTGHuislink, en module.exports voor de server en de toets. */
(function (root) {
  'use strict';
  var CODE = '[A-Za-z0-9_-]{2,40}';
  var VORM = '\\/apps\\/(?:mijnmall\\.html\\?postvan=' + CODE + '|(?:mall|foodcourt)\\.html\\?zaak=' + CODE + '&campagne=[a-z0-9]{8})';
  var HEEL = new RegExp('^' + VORM + '$');
  var IN_TEKST = new RegExp('(^|\\s)(' + VORM + ')(?=$|[\\s.,;:!?)])', 'g');

  function is(v) { return HEEL.test(String(v == null ? '' : v)); }

  /* De huislinks in een tekst, in volgorde. */
  function alle(tekst) {
    var uit = [];
    String(tekst == null ? '' : tekst).replace(IN_TEKST, function (heel, voor, link) { uit.push(link); return heel; });
    return uit;
  }

  /* Dezelfde tekst voor wie hem buiten RTG leest: elke huislink met het hele adres. `basis`
     is een herkomst zonder schuine streep erachter. */
  function voluit(tekst, basis) {
    return String(tekst == null ? '' : tekst).replace(IN_TEKST, function (heel, voor, link) { return voor + basis + link; });
  }

  /* Tekst naar HTML. `maakVeilig` (de esc van het scherm) maakt elk stuk veilig, ook de
     link zelf; alleen een huislink wordt een <a>, met de stijl van
     public/ds/componenten/huislink.css. `klasse` is een linkstijl van dat scherm erbij. */
  function html(tekst, maakVeilig, klasse) {
    var bron = String(tekst == null ? '' : tekst), uit = '', van = 0;
    var kop = '<a data-huislink class="ds-huislink' + (klasse ? ' ' + klasse : '') + '" href="';
    bron.replace(IN_TEKST, function (heel, voor, link, plek) {
      var begin = plek + voor.length;
      uit += maakVeilig(bron.slice(van, begin)) + kop + maakVeilig(link) + '">' + maakVeilig(link) + '</a>';
      van = begin + link.length;
      return heel;
    });
    return uit + maakVeilig(bron.slice(van));
  }

  var api = { is: is, alle: alle, voluit: voluit, html: html };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.RTGHuislink = api;
})(typeof self !== 'undefined' ? self : this);
