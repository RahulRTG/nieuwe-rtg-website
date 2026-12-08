/* DE ROMP VAN HET MEUBEL: het enige stuk opmaak dat RTG Command zelf neerzet.

   Afgesplitst van werktafel.js toen dat over de 10 KB ging (LAT.md / check.js
   regel 13). De snede loopt langs een echte grens: hier staat HOE het meubel
   eruitziet, daar staat hoe het zich gedraagt. Het was ook het enige stuk waar
   je een knop kon toevoegen zonder een regel gedrag te schrijven, en dat hoort
   niet verstopt te zitten in een functie van tweeduizend tekens.

   De drie delen, van de ankerzijde naar de duimzijde en van boven naar onder:

     .cmd-bank      de werelden (nav) en de voet (Rahul, Instellingen,
                    Pagina-instellingen). Wat erin komt vult bank.js.
     .cmd-werk      de tabbladen, de bladen zelf, en de praatlaag
     .cmd-balk      de schilbalk onderin: lade, bladen, sluiten, Rahul.
                    Op een telefoon is dit het enige wat de schil laat zien
                    (ADAPTIEF.md).

   LINKS- OF RECHTSHANDIG, EN WAAROM DAT HIER STAAT EN NIET IN DE OPMAAK.
   ADAPTIEF.md zei "links is altijd de bank, rechts is altijd Rahul, nooit de
   plekken". Dat klopte maar voor een van de twee handen: de duimboog van een
   linkshandige is het spiegelbeeld, dus die had de bank onder zijn duim en
   Rahul buiten bereik. De regel is nu op ROLLEN geschreven -- de bank aan de
   ANKERZIJDE, Rahul aan de DUIMZIJDE -- en die belofte (er verschuift nooit
   iets) blijft daarmee heel, alleen per mens in plaats van per pixel.

   Spiegelen gebeurt hier in de DOM-VOLGORDE en niet met `order` in de opmaak.
   `order` verplaatst het beeld maar niet de leesvolgorde, en shared/adaptief/
   balk.js maakt daar met zoveel woorden een afspraak over: "een schermlezer
   leest ze waar ze staan". Een gespiegelde balk is een andere balk, geen
   omgeklapte.

   `svg` komt van buiten mee: de iconenset hieronder wordt ook door de
   werktafel gebruikt en hoort niet op twee plekken te staan. */
(function (w, d) {
  'use strict';
  var ICON={terug:'<path d="M15 5l-7 7 7 7"/>',home:'<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',verder:'<path d="M9 5l7 7-7 7"/>',instel:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',reis:'<path d="M4 19h16M6 19V8h12v11M9 8V5h6v3"/>',geld:'<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>',salon:'<path d="M5 20v-7h14v7M7 13V8a5 5 0 0110 0v5"/>',mens:'<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0116 0"/>',plus:'<path d="M12 5v14M5 12h14"/>',kruis:'<path d="M6 6l12 12M18 6L6 18"/>',play:'<path d="M8 5l11 7-11 7z"/>',pauze:'<path d="M8 5v14M16 5v14"/>'};
  w.RTGCommandGlyph=function(k){return '<svg viewBox="0 0 24 24" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICON[k]+'</svg>'};
  /* De hand kan MIDDEN IN EEN SESSIE wisselen, en dan moet het meubel opnieuw:
     de balk spiegelt in DOM-volgorde, dus omtekenen is de enige eerlijke manier.
     De luisteraar hangt hier en niet in werktafel.js, om twee redenen -- dit is
     de module die van de hand weet, en werktafel.js zat op 9966 van de 10240
     bytes (check.js regel 13).

     De open werkbladen krijgen het attribuut er meteen bij. Ze staan in een
     iframe met hun eigen document, en shared/hand.js draait daar pas bij een
     volgende lading; zonder deze lus zou een lid zijn schil zien spiegelen en
     het blad erin niet. Ze zijn altijd van dezelfde herkomst -- geheugen.js
     laat niets anders toe -- dus dit kan gewoon. */
  var opnieuw = null, geluisterd = false;
  function luister() {
    if (geluisterd) return;
    geluisterd = true;
    w.addEventListener('rtg-hand', function (e) {
      var h = (e && e.detail && e.detail.hand) || (w.RTGHand && w.RTGHand.is());
      [].forEach.call(d.querySelectorAll('.ds-command-surfaces iframe'), function (f) {
        try { f.contentDocument.documentElement.setAttribute('data-hand', h); } catch (x) {}
      });
      if (opnieuw) opnieuw();
    });
  }
  w.RTGCommandRomp = function (svg, herbouw) {
    if (herbouw) opnieuw = herbouw;
    luister();
    var links = !!(w.RTGHand && w.RTGHand.links());
    /* De lade hoort aan de ankerzijde bij de bank, Rahul aan de duimzijde. Bij
       een linkshandige wisselen die twee uiteinden van plek; wat ertussen staat
       (de bladen en de sluitknop) houdt zijn eigen volgorde. */
    /* GEEN APARTE HOME-KNOP IN DEZE BALK, EN DAT IS GEMETEN.

       Toen de edge-balk de rand losliet (rtg-edge-2.css) verdween MENU en HOME
       met hem mee, en er heeft hier even een `cmd-thuis` gestaan om die tweede
       terug te geven. Dat brak twee dingen tegelijk: de knop kost 48 van de 390
       pixels, waardoor de actierij in de werkbladstand naar 26px zakte en
       test/adaptief.e2e.js zakte met "de actierij loopt over: 44 in 26" -- de
       overloop kan de laatste knop niet wegnemen (balk.js stopt bij een kind).

       Bij nader inzien heeft deze schil er ook geen nodig. MENU is de lade
       ernaast: die opent de bank met alle werelden. En HOME is hier geen plek
       maar een toestand -- op de werktafel BEN je thuis, en zodra er een
       werkblad open staat is `cmd-balksluit` de weg terug, precies op het
       moment dat hij betekenis heeft. Op elk scherm ZONDER commandobalk houdt
       de edge-balk zijn eigen HOME; daar verandert niets. */
    var lade = '<button class="cmd-lade" aria-label="Werelden" aria-expanded="false">' + svg('menu') + '</button>';
    var rahul = '<form class="cmd-vraagvorm"><input class="cmd-vraagveld" type="text" maxlength="300" autocomplete="off" aria-label="Vraag Rahul" placeholder="Vraag Rahul\u2026"><button class="cmd-vraagstuur" type="submit" aria-label="Stuur naar Rahul">' + svg('verder') + '</button></form><button class="cmd-mondknop" type="button" aria-label="Vraag Rahul"></button>';
    var midden = '<div class="cmd-balkbladen" role="tablist"></div><button class="cmd-balksluit" aria-label="Sluit dit werkblad" hidden>' + svg('kruis') + '</button>';
    var balk = '<div class="cmd-balk">' + (links ? rahul + midden + lade : lade + midden + rahul) + '</div>';
    return '<aside class="cmd-bank"><div class="cmd-adem"></div><nav class="cmd-nav" aria-label="Hoofdnavigatie"></nav><div class="cmd-bankvoet"><button data-cmd="settings">'+svg('instel')+'<span>Pagina-instellingen</span></button></div></aside><div class="ds-command-main" role="main"><div class="ds-command-tabs" role="tablist"></div><button class="cmd-toevoeg" aria-label="Werkblad openen">'+svg('plus')+'</button><div class="cmd-kiezer" hidden></div><div class="ds-command-surfaces"></div><div class="cmd-praat" role="log" aria-live="polite" hidden></div>' + balk + '</div>';
  };
})(window, document);
