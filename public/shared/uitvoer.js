/* Uitvoer: uw gegevens meenemen uit elke app. Een kwart van de apps die
   hier "volwaardig" heten kon dat, van de rest vijf procent -- het verschil
   tussen een scherm dat uw gegevens TOONT en een app die ze aan U geeft.

   Hij leest een ECHTE tabel van het scherm (de lijst-schraper is er bewust
   uit, zie verderop), of wat de app zelf aanmeldt -- met kolommen, anders
   neemt verzamel() het niet aan:
     RTGUitvoer.bron(function () { return { kolommen: ['club'], rijen: [] }; });
   CSV en JSON, ter plekke gemaakt; er gaat niets naar een server.

   De knop heet "Meenemen" en staat er alleen als er iets te halen valt. In
   een echte browser geteld over 167 van de 190 paginas die de laag laden
   (die rechtstreeks onder apps/ en apps/foundation/ staan; de diepere
   submappen zijn niet meegemeten): 105x in de <header> van de app, 2x naast
   een losse kop in <main>, 60x bovenaan <main>, 0x nergens. Nooit in de balk van het deelmenu (sneltoets.js
   nummert de knoppen daar als de delen) en nooit diep in main (daar hoort
   hij bij een deel, en verdwijnt hij bij de eerste deelwissel). */
(function () {
  'use strict';
  if (window.RTGUitvoer) return;
  /* De API bestaat ook aan de inlogpoort, zodat een later opgebouwd scherm
     zijn bron alvast kan aanmelden. Alleen de KNOP blijft weg zolang de poort
     werkelijk zichtbaar is; herzie() zet hem na het inloggen vanzelf neer. */
  var poort = document.getElementById('gate');

  var eigenBron = null;

  function tekst(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }

  /* Geen gegevens: onze eigen laag, de menubalk, de deur, en wat de pagina
     verborgen houdt. closest() telt het element zelf mee. */
  function telt(el) {
    if (!el || !el.closest) return false;
    if (el.closest('.rtgdeel-balk,.rtgdeur,.rtguitvoer,nav,header,footer')) return false;
    if (el.hidden || (el.offsetParent === null && el.tagName !== 'TR')) return false;
    return true;
  }

  // een echte tabel is het duidelijkst: koppen uit thead of de eerste rij
  function uitTabel(t) {
    var rijen = [].slice.call(t.querySelectorAll('tr')).filter(telt);
    if (rijen.length < 2) return null;
    var kop = [].slice.call(rijen[0].children).map(tekst);
    var data = rijen.slice(1).map(function (r) { return [].slice.call(r.children).map(tekst); });
    return { naam: 'tabel', kolommen: kop, rijen: data };
  }

  /* Geen lijst-schraper meer, en dat is een besluit: die gaf
     "01PassenElke pas heeft een eigen stem" in EEN kolom, alle tekst van
     een kaart aan elkaar geplakt -- geen uitvoer maar een vinkje dat op een
     functie lijkt. Wat blijft: een echte tabel, of RTGUitvoer.bron(). */
  function wortel() {
    return document.querySelector('main') || document.querySelector('[role="main"]') || document.body;
  }

  function verzamel() {
    if (eigenBron) {
      try {
        var e = eigenBron();
        if (e && e.rijen && e.rijen.length && e.kolommen && e.kolommen.length) return e;
      } catch (x) { /* een app die struikelt, blokkeert de rest niet */ }
    }
    var tabellen = [].slice.call(wortel().querySelectorAll('table')).filter(telt);
    for (var i = 0; i < tabellen.length; i++) {
      var t = uitTabel(tabellen[i]);
      if (t && t.kolommen.length >= 2) return t;   // een kolom is geen tabel
    }
    return null;
  }

  function csv(d) {
    var veld = function (v) {
      v = String(v == null ? '' : v);
      return /[",;\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    return [d.kolommen.map(veld).join(';')]
      .concat(d.rijen.map(function (r) { return r.map(veld).join(';'); })).join('\r\n');
  }

  function bewaar(naam, inhoud, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([inhoud], { type: type + ';charset=utf-8' }));
    a.download = naam;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  function bestandsnaam(ext) {
    var t = (document.title || '').split(/[-·|]/)[0].trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return (t || 'rtg') + '.' + ext;
  }

  var LEEG = 'Hier staat nog niets om mee te nemen.';

  function neemMee(vorm) {
    var d = verzamel();
    if (!d) return { ok: false, reden: LEEG };
    if (vorm === 'json') {
      var uit = d.rijen.map(function (r) {
        var o = {}; d.kolommen.forEach(function (k, i) { o[k || ('kolom' + (i + 1))] = r[i]; }); return o;
      });
      bewaar(bestandsnaam('json'), JSON.stringify(uit, null, 1), 'application/json');
    } else {
      bewaar(bestandsnaam('csv'), csv(d), 'text/csv');
    }
    return { ok: true, aantal: d.rijen.length };
  }
/* Uitvoer: bediening, dialoog en feedback. */
  var ds = true;
  var knopStijl = ' ds-knop ds-knop--stil';
  function laadUitvoerPresentatie(pad) {
    if (document.documentElement.hasAttribute('data-ds')) return;
    if (document.getElementById('rtgDsRuntimeCss')) return;
    var uitvoerStijlLink = document.createElement('link');
    uitvoerStijlLink.id = 'rtgDsRuntimeCss';
    uitvoerStijlLink.rel = 'stylesheet';
    uitvoerStijlLink.href = pad;
    document.head.appendChild(uitvoerStijlLink);
  }

  var knop = null, stroomHost = null, laag = null, melding = null, tik = 0, pogingen = 0, terugFocus = null;
  var gastKnop = null, gastLaag = null, gekozenKnop = null, gekozenLaag = null;

  function sluit() {
    laag.hidden = true;
    var doel = terugFocus && !terugFocus.closest('.rtg-adaptive-sheet') && terugFocus.getClientRects().length ? terugFocus :
      knop && knop.getClientRects().length ? knop :
      document.querySelector('.rtg-adaptive-bar [data-rtg-adaptive-action="context"],.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]');
    terugFocus = null;
    if (doel && doel.isConnected) {
      doel.focus({ preventScroll: true });
      requestAnimationFrame(function () { if (doel.isConnected && document.activeElement !== doel) doel.focus({ preventScroll: true }); });
    }
  }

  function paneel() {
    if (laag) return;
    // alleen vaste tekst als markup; aantallen en uitkomst gaan met textContent
    document.body.insertAdjacentHTML('beforeend',
      '<div class="rtguitvoer rtguitvoer-laag' + (ds ? ' ds-uitvoer-laag' : '') + '" hidden role="dialog" aria-modal="true" aria-label="Meenemen">' +
      '<div class="rtguitvoer-blad' + (ds ? ' ds-dialoog ds-uitvoer-blad' : '') + '"><h2' + (ds ? ' class="ds-uitvoer-titel"' : '') + '>Meenemen</h2><p' + (ds ? ' class="ds-uitvoer-tekst"' : '') + '></p><div class="rtguitvoer-rij' + (ds ? ' ds-uitvoer-rij' : '') + '">' +
      '<button type="button" class="' + knopStijl.trim() + '" data-vorm="csv">CSV</button><button type="button" class="' + knopStijl.trim() + '" data-vorm="json">JSON</button>' +
      '<button type="button" class="rtguitvoer-sluit' + knopStijl + '">Sluiten</button></div></div></div>');
    laag = document.body.lastElementChild;
    if (gastLaag && gastLaag.isConnected) gastLaag.appendChild(laag);
    melding = laag.querySelector('p');
    laag.addEventListener('click', function (e) {
      if (e.target === laag) return sluit();                 // naast het venster tikken sluit ook
      var b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('rtguitvoer-sluit')) return sluit();
      var uit = neemMee(b.getAttribute('data-vorm'));
      melding.textContent = uit.ok ? uit.aantal + ' regels meegenomen als ' + b.textContent + '.' : uit.reden;
    });
    /* Het modale venster bezit Tab en Escape; sneltoets.js pauzeert de laag eronder. */
    document.addEventListener('keydown', function (e) {
      if (laag.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); sluit(); return; }
      if (e.key !== 'Tab') return;
      var k = laag.querySelectorAll('button');
      var i = [].indexOf.call(k, document.activeElement);
      var n = e.shiftKey ? (i <= 0 ? k.length - 1 : i - 1) : (i < 0 || i === k.length - 1 ? 0 : i + 1);
      k[n].focus(); e.preventDefault();
    });
  }

  function toon() {
    terugFocus = document.activeElement;
    herzie(); paneel();
    var d = verzamel();
    melding.textContent = d ? d.rijen.length + ' regels, ' + d.kolommen.length +
      ' kolommen. Het bestand wordt hier gemaakt; er gaat niets naar een server.' : LEEG;
    laag.hidden = false;
    laag.querySelector('button').focus();
  }

  // Flex headers must keep the export button within the viewport.
  function inBeeld(k) {
    var r = k.getBoundingClientRect();
    var breed = window.innerWidth || document.documentElement.clientWidth;
    return r.width > 0 && r.left >= 0 && r.right <= breed + 0.5;
  }

  /* Waar de knop landt, in de volgorde uit de kop hierboven. Een kop DIEPER
     in main is geen anker: die hoort bij een deel (dan neemt een deelwissel
     de knop mee) of bij een scherm dat de app verborgen houdt. */
  function plaats(k) {
    if (!stroomHost) {
      stroomHost = document.createElement('span');
      stroomHost.className = 'ds-uitvoer-host';
    }
    if (k.parentNode !== stroomHost) stroomHost.appendChild(k);
    /* Ook een werkruimtehost krijgt dezelfde centrale geometrie. Zonder deze
       grens kon World Desktop de knop terug onder Edge monteren, terwijl de
       standalone route wel veilig was. */
    if (gastKnop && gastKnop.isConnected) {
      gastKnop.appendChild(stroomHost);
      return;
    }
    var l = document.querySelectorAll('h1, h2'), kop = null, w = wortel();
    /* De koppen van het wereldkader (shared/interface/world-desktop-home.js)
       zijn niet van deze app. Zijn laadkop staat als eerste h1 in beeld en
       wordt even later VERVANGEN door de begroeting -- buiten main, dus buiten
       het zicht van de kijker hieronder. Landde de knop daar, dan ging hij mee
       met de oude kop en kwam hij niet meer terug. */
    var KADER = '.wd-greeting,.wd-people,.wd-favorites,.wd-library,.wd-focus,.wd-announcement';
    for (var i = 0; i < l.length && !kop; i++) if (l[i].offsetParent !== null && !l[i].closest(KADER)) kop = l[i];
    var h = kop && kop.closest('header');
    // staat de gastheer zelf niet meer aan (app.html sluit zijn #gate), dan
    // is de zichtbare kop het enige anker dat nog iets oplevert
    var aan = w === document.body || w.offsetParent !== null;
    /* De plekken in volgorde van voorkeur; de eerste die de knop ook echt in
       beeld zet, wint. Loopt de kop over, dan valt hij terug op de plek eronder
       in gewone stroom, en die kan per definitie niet overlopen. */
    var plekken = [];
    if (h) plekken.push(function () { h.appendChild(stroomHost); });
    if (kop && (kop.parentNode === w || !aan)) plekken.push(function () { kop.parentNode.insertBefore(stroomHost, kop.nextSibling); });
    plekken.push(function () { w.insertBefore(stroomHost, w.firstChild); });
    for (var p = 0; p < plekken.length; p++) {
      plekken[p]();
      if (p === plekken.length - 1 || inBeeld(k)) return;
      stroomHost.remove();
    }
  }

  // Reassess actual data and host visibility when the screen changes.
// Herstelt de gedeelde inhoudslaag voor zelfstandige applicaties.
  function herzie() {
    if (!document.body) return;
    // Standalone pages share one visible content frame. A former workspace
    // drawer must not keep the real export control inside a permanently closed host.
    var frame = document.querySelector('.wd-page');
    var menuHost = ds && document.querySelector('.ds-kopmenu__inhoud #dailyExport');
    if (menuHost) {
      gastKnop = menuHost; gastLaag = document.body;
      if (laag && laag.parentNode !== gastLaag) gastLaag.appendChild(laag);
    } else if (frame) {
      var output = frame.querySelector(':scope > .wd-output');
      if (!output) { output = document.createElement('div'); output.className = 'wd-output'; frame.prepend(output); }
      var bank = document.querySelector('.rtg-interface-second-screen:not(.rtg-ss-peek) .cmd-bank');
      if (bank) { gekozenLaag = bank; gekozenKnop = bank.querySelector('.rtg-ss-header'); }
      var openHost = gekozenLaag && gekozenLaag.isConnected && gekozenLaag.getClientRects().length &&
        getComputedStyle(gekozenLaag).visibility !== 'hidden' && !gekozenLaag.closest('[hidden],[aria-hidden="true"]');
      gastKnop = openHost ? gekozenKnop : output; gastLaag = openHost ? gekozenLaag : document.body;
      if (laag && laag.parentNode !== gastLaag) gastLaag.appendChild(laag);
    }
    /* hidden alleen is niet genoeg: sommige gastschermen laten #gate bestaan
       maar nemen hem via de indeling uit beeld. Alleen een werkelijk zichtbare
       poort onderdrukt de uitvoerknop. */
    if (poort && !poort.hidden && poort.getClientRects().length) {
      if (knop) { knop.remove(); knop = null; }
      return;
    }
    if (!verzamel()) { if (knop) { knop.remove(); knop = null; } return; }   // niets te halen, geen knop
    if (knop && knop.isConnected) {
      if (gastKnop && gastKnop.isConnected) {
        if (!stroomHost || stroomHost.parentNode !== gastKnop || knop.parentNode !== stroomHost) plaats(knop);
        return;
      }
      if (knop.offsetParent !== null || ++pogingen > 5) return;
    }
    if (!knop) {
      knop = document.createElement('button');
      knop.type = 'button';
      knop.className = 'rtguitvoer rtguitvoer-knop rtgdeel-vast' + knopStijl + (ds ? ' ds-uitvoer-knop' : '');
      knop.setAttribute('data-hoofdactie', '');
      knop.setAttribute('aria-haspopup', 'dialog');
      /* Expliciet modulecontract voor de DS Edge. De Edge voert dezelfde
         knop uit; exportlogica en bevoegdheid blijven hier eigenaar. */
      knop.setAttribute('data-ds-actie', 'Meenemen');
      /* Deze knop bestaat alleen zolang het scherm werkelijk uitvoerbare
         gegevens heeft. Bedien hem daarom als kortlevende hoofdactie voordat
         een andere schermhandeling de bron opnieuw tekent. Dit is ook voor
         toetsenbord- en Edge-regie de expliciete betekenis van de knop. */
      knop.textContent = 'Meenemen';
      knop.addEventListener('click', toon);
    }
    plaats(knop);
  }

  function start() {
    // Ook oudere hosts krijgen dezelfde canonieke component; alleen het laden
    // verschilt zolang zij nog geen expliciete data-ds-markering dragen.
    laadUitvoerPresentatie('/ds/rtg-ds.css');
    herzie();
    if (!window.MutationObserver) return;
    var kijker = new MutationObserver(function () { clearTimeout(tik); tik = setTimeout(herzie, 300); });
    kijker.observe(wortel(), { childList: true, subtree: true });
    if (poort) kijker.observe(poort, { attributes: true,
      attributeFilter: ['hidden', 'class', 'style'] });
  }

  window.RTGUitvoer = {
    bron: function (f) { eigenBron = typeof f === 'function' ? f : null; herzie(); },
    beschikbaar: function () { return !!verzamel(); },
    gegevens: verzamel,
    neemMee: neemMee,
    herzie: herzie,
    zichtbaar: function () { return !!(laag && !laag.hidden); },
    /* Knop én dialoog horen bij dezelfde dominante laag. */
    mount: function (knopHost, laagHost) {
      gekozenKnop = gastKnop = knopHost || null; gekozenLaag = gastLaag = laagHost || null;
      if (laag && gastLaag && gastLaag.isConnected) gastLaag.appendChild(laag);
      herzie();
    },
    unmount: function () {
      if (laag && !laag.hidden) sluit();
      if (laag && laag.isConnected) document.body.appendChild(laag);
      gekozenKnop = gastKnop = null; gekozenLaag = gastLaag = null; setTimeout(herzie, 0);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
