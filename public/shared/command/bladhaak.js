/* WAT ER MET EEN PAGINA GEBEURT ZODRA HIJ EEN WERKBLAD WORDT.

   Een werkblad is een gewone pagina in een frame, en die pagina weet niet dat hij
   in een werktafel hangt. Twee dingen kloppen daardoor niet vanzelf:

   1. HIJ DRAAGT ZIJN EIGEN ZWEVENDE DINGEN MEE. Rahuls knop rechtsonder, de
      magazine-blokken, de cookiemelding: allemaal position:fixed, allemaal boven
      op de balk van de werktafel die er al is. Twee Rahuls op een scherm is geen
      dubbele hulp maar een fout. Ze gaan hier uit met een klasse en het centrale DS-stijlblad -- niet weggehaald, want het is hun pagina, alleen niet zichtbaar
      zolang hij een blad is.

      #rtg-cookie staat er op ID en niet op klasse: het aria-label is vertaald,
      en op de klasse stond hij in het Engels dubbel.

   2. SCROLLEN IN HET BLAD IS SCROLLEN VOOR DE CONSOLE. De glasconsole hoort te
      krimpen zodra je gaat lezen, en het frame vertelt dat niet aan het
      bovendocument. Vandaar dat er hier op wordt geluisterd, ook op de
      binnenvakken -- veel schermen scrollen in een element en niet in het
      venster, en dan komt er nooit een scroll op window voorbij.

   Een eigen bestand omdat het een eigen onderwerp is: shared/command/werktafel.js
   gaat over het MEUBEL (bank, bladen, scheiding, balk), dit over wat er in een
   blad gebeurt. Het stond daar, en duwde dat bestand over de 10 KB uit regel 13
   van scripts/check.js -- precies wat die grens hoort te melden.

   Alles in een try: een frame kan van een andere herkomst zijn, en dan is er
   niets te haken. Dat is geen fout maar een blad dat we met rust laten.

   Levert window.RTGCommandBladhaak(p, klein). */
(function (w, d) {
  'use strict';
  // De lokale schermen dragen commandblad.css via hun eigen DS-root.
  w.RTGCommandBladhaak = function (p, klein, breed, verander, activeer) {
    try {
      var doc = p.frame.contentDocument;
      /* The active surface owns the shared actions. Set it before the child
         handles a pointer/key event, not after a potentially sensitive action. */
      if (activeer) {
        doc.addEventListener('pointerdown', activeer, true);
        doc.addEventListener('focusin', activeer, true);
        p.frame.contentWindow.addEventListener('focus', activeer);
      }
      /* Een gewone link kan hetzelfde werkblad naar een andere RTG-app sturen.
         Het meubel bewaart dan de werkelijke canonieke URL en titel, anders
         zou Continuity na Reizen & Veilig opnieuw het oude LivingOS openen. */
      function route(meld){var loc=p.frame.contentWindow.location,oudPad='';
        if(loc.origin!==w.location.origin)return;
        try{oudPad=new URL(p.url,w.location.href).pathname}catch(e){}
        p.url=loc.pathname+loc.search+loc.hash;
        /* Een lokale hash/tabwissel verandert de taak niet en mag een korte
           docknaam als Vandaag niet vervangen door de documenttitel
           Vandaag · RTG. Alleen echte navigatie naar een andere app neemt de
           nieuwe titel over. */
        if(oudPad!==loc.pathname&&doc.title)p.titel=doc.title;
        p.frame.title=p.titel;
        if(meld&&verander)verander()}
      route(false);
      /* pushState en replaceState geven geen browser-event. Door de twee
         bestaande ingangen te omwikkelen blijft Continuity ook bij lokale
         tabwissels (zoals TravelOS #taxi) exact bij. */
      var hist=p.frame.contentWindow.history;
      ['pushState','replaceState'].forEach(function(naam){var oud=hist[naam];hist[naam]=function(){var r=oud.apply(hist,arguments);route(true);return r}});
      p.frame.contentWindow.addEventListener('hashchange',function(){route(true)});
      p.frame.contentWindow.addEventListener('popstate',function(){route(true)});
      doc.documentElement.classList.add('rtg-command-blad','ds-command-blad');
      function vorm(isBreed) {
        breed = !!isBreed;
        doc.documentElement.classList.toggle('rtg-command-mobiel', !isBreed);
        doc.documentElement.classList.toggle('ds-command-mobiel', !isBreed);
      }
      vorm(!!breed);

      /* Een teruglink naar app.html mag IN een werkblad geen tweede app-schil
         in dat frame bouwen. RTG opent daar zijn universele interfacelaag; de
         actieve taak blijft erachter staan en standalone houdt zijn href. */
      doc.addEventListener('click', function (e) {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target && e.target.closest && e.target.closest('a[href]');
        if (!a || a.target === '_blank') return;
        if (!w.RTGCommand || !w.RTGCommand.thuisAdres(a.href)) return;
        e.preventDefault(); w.RTGCommand.open(a.href, a.textContent.trim());
      });
      /* Het bovendocument hoort te weten dat er in een blad wordt gewerkt: de
         chrome van het dock zakt dan in (shared/adaptief/diepte.js). Een frame
         kan dat niet zelf vertellen, en de schil kan het niet zien -- vandaar
         dat het hier wordt doorgegeven, op de enige plek waar we allebei de
         kanten in handen hebben. */
      var beweegt = function () {
        klein();
        try { d.dispatchEvent(new w.CustomEvent('rtg-blad-beweegt')); } catch (x) {}
      };
      p.frame.contentWindow.addEventListener('scroll', beweegt, { passive: true });
      doc.addEventListener('input', beweegt, true);
      var sc = doc.querySelectorAll('[class*=content],main');
      for (var i = 0; i < sc.length; i++) sc[i].addEventListener('scroll', beweegt, { passive: true });
      return { vorm: vorm };
    } catch (e) {}
    return null;
  };
})(window, document);
