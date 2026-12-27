/* EEN LINK BINNEN HET HUIS, KLIKBAAR IN DE TEKST VAN EEN ANDER.

   Een zaak zet in een post, een mail of op haar site een adres in RTG: de aanmeldlink
   voor haar post (server/kern/marketing/studio.js) of een campagnelink
   (server/kern/marketing/campagnes.js). Die tekst komt van een ander, dus hier staat
   geen "alles wat met /apps/ begint" maar precies de twee vormen die het huis zelf
   maakt. Al het andere blijft tekst. Beide schermen schrijven niets bij het openen:
   aanmelden en boeken doet het lid daar zelf.

   MET HET EIGEN DOMEIN ERVOOR IS HET DEZELFDE LINK. Zo toont het scherm van de zaak hem
   (public/apps/leverancier-marketing-deel3.js) en zo komt hij uit een adresbalk, dus zo
   staat hij in een stuk. Het telt alleen als het precies de herkomst van deze pagina is;
   een domein dat erop lijkt niet. De bestemming is altijd het korte adres, dus een klik
   blijft in dit huis, wat er ook voor stond.

   Een adres buiten RTG hoort hier niet. RTMAIL laat dat eerst bevestigen
   (public/apps/rtmail.html, externPoort); De Salon en de RTG-browser openen het niet.

   Levert window.RTGHuislink, en module.exports voor de server en de toets. Op de server
   is er geen pagina: daar telt alleen de korte vorm. */
(function (root) {
  'use strict';
  var CODE = '[A-Za-z0-9_-]{2,40}';
  var VORM = '\\/apps\\/(?:mijnmall\\.html\\?postvan=' + CODE + '|(?:mall|foodcourt)\\.html\\?zaak=' + CODE + '&campagne=[a-z0-9]{8})';
  var HIER = String((root && root.location && root.location.origin) || '');
  var EIGEN = /^https?:\/\/[^\/]+$/.test(HIER) ? '(?:' + HIER.replace(/[^A-Za-z0-9]/g, '\\$&') + ')?' : '';
  var HEEL = new RegExp('^' + EIGEN + '(' + VORM + ')$');
  /* Ook tussen haakjes of aanhalingstekens. Een beletselteken eraan telt niet: dan kan de link zijn
     afgekapt, en een halve code is die van een ander. */
  var IN_TEKST = new RegExp('(^|[\\s(\\["\'“„‘«])(' + EIGEN + '(' + VORM + '))(?=$|[\\s.,;:!?)\\]"\'”’»])', 'g');

  /* Het korte adres van een huislink, of '' als het er geen is. */
  function pad(v) { var m = HEEL.exec(String(v == null ? '' : v)); return m ? m[1] : ''; }
  function is(v) { return !!pad(v); }

  /* De huislinks in een tekst, in volgorde, als kort adres. */
  function alle(tekst) {
    var uit = [];
    String(tekst == null ? '' : tekst).replace(IN_TEKST, function (heel, voor, zoals, link) { uit.push(link); return heel; });
    return uit;
  }

  /* Dezelfde tekst voor wie hem buiten RTG leest: elke huislink met het hele adres. `basis`
     is een herkomst zonder schuine streep erachter. */
  function voluit(tekst, basis) {
    return String(tekst == null ? '' : tekst).replace(IN_TEKST, function (heel, voor, zoals, link) { return voor + basis + link; });
  }

  /* De tekst in stukken, op volgorde: { tekst }, en bij een huislink ook { pad }. */
  function stukken(tekst) {
    var bron = String(tekst == null ? '' : tekst), uit = [], van = 0;
    bron.replace(IN_TEKST, function (heel, voor, zoals, link, plek) {
      var begin = plek + voor.length;
      if (begin > van) uit.push({ tekst: bron.slice(van, begin) });
      uit.push({ tekst: zoals, pad: link });
      van = begin + zoals.length;
      return heel;
    });
    if (van < bron.length) uit.push({ tekst: bron.slice(van) });
    return uit;
  }

  /* Tekst naar HTML. `maakVeilig` (de esc van het scherm) maakt elk stuk veilig, ook de
     link zelf; alleen een huislink wordt een <a>, met de stijl van
     public/ds/componenten/huislink.css. `klasse` is een linkstijl van dat scherm erbij.
     Wil een scherm de tekst tussen de links nog zelf nakijken, dan geeft het `tussen` mee;
     dat maakt die stukken dan ook veilig. */
  function html(tekst, maakVeilig, klasse, tussen) {
    var rest = tussen || maakVeilig;
    var kop = '<a data-huislink class="ds-huislink' + (klasse ? ' ' + klasse : '') + '" href="';
    return stukken(tekst).map(function (s) {
      return s.pad ? kop + maakVeilig(s.pad) + '">' + maakVeilig(s.tekst) + '</a>' : rest(s.tekst);
    }).join('');
  }

  /* Dezelfde tekst als losse knopen in `el`, voor een scherm dat de inhoud van een ander
     nooit als HTML schrijft (public/apps/browser.html). */
  function vul(el, tekst) {
    var doc = el.ownerDocument;
    el.textContent = '';
    stukken(tekst).forEach(function (s) {
      if (!s.pad) { el.appendChild(doc.createTextNode(s.tekst)); return; }
      var a = doc.createElement('a');
      a.className = 'ds-huislink'; a.href = s.pad; a.textContent = s.tekst;
      a.setAttribute('data-huislink', '');
      el.appendChild(a);
    });
    return el;
  }

  var api = { is: is, pad: pad, alle: alle, voluit: voluit, html: html, vul: vul };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.RTGHuislink = api;
})(typeof self !== 'undefined' ? self : this);
