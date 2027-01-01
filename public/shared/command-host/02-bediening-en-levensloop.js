  function open(url,titel,kant){
    if(!poortDicht())return null;
    if(!aangemeld()){window.location.assign(url);return null}
    var t=bouwTafel(),home=thuisAdres(url);
    if(home){if(home.diep){window.location.assign(home.url.href);return null}
      var s=t.staat(),second=s.root&&s.root.__rtgSecondScreen;
      if(second)second.setState(breed()?'workspace':'panel');else thuis();return null}
    return kant?t.openNaast([titel,url],kant):t.toon(url,titel);
  }
  /* Both work surfaces pass through the same session/intake gate. These
     operations only arrange existing documents; they grant no domain rights. */
  function surfaceCall(method,args){
    if(!mag())return{ok:false,reason:'signed-out'};
    var t=bouwTafel();t.zet('open');return t.surfaces[method].apply(null,args||[]);
  }

  function bestemming(tekst){var q=String(tekst||'').trim(),laag=q.toLowerCase(),links=null,rechts=null,m,t;
    /* De 116 functies lopen via de accountgebonden gids van app-main. Zo zoekt
       Command niet langer met zijn vier-productenheuristiek zodra de mens
       expliciet vraagt iets te zoeken of openen. Ambigu en onbekend blijven
       lokaal: geen model of vrije URL mag dan alsnog raden. */
    var direct=/^(?:open|start|ga naar|breng(?: me)? naar|toon|laat zien|terug naar)\s+(?:life|work|foundation|instellingen)$/.test(laag)?appUit(laag):null;
    if(!direct&&/^(?:zoek(?:en)?(?:\s+naar)?|open|start|ga naar|breng(?: me)? naar|toon|laat zien|terug naar)\b/.test(laag)&&
       typeof w.RTGAppDirectoryCommand==='function'){
      var gids=w.RTGAppDirectoryCommand(q);
      if(gids&&gids.handled)return gids.message||'De RTG-functiegids is geopend.'}
    if((m=laag.match(/(.+?)\s+links(?:\s+en|,)?\s+(.+?)\s+rechts/))){links=appUit(m[1]);rechts=appUit(m[2]);
      if(links&&rechts){if(!mag())return null;t=bouwTafel();t.wis();open(links[1],links[0]);t.openNaast(rechts,'rechts');t.select(1);
        return 'Ik heb '+links[0]+' links en '+rechts[0]+' rechts voor u geopend.'}}
    var a=direct||appUit(laag);if(!a)return null;
    if(/ernaast|naast elkaar|rechts/.test(laag)){if(!mag())return null;bouwTafel().openNaast(a,'rechts');return 'Natuurlijk. '+a[0]+' staat ernaast.'}
    if(/links/.test(laag)){if(!mag())return null;bouwTafel().openNaast(a,'links');return a[0]+' staat links voor u klaar.'}
    if(/open|breng|ga naar|toon|laat zien|terug naar/.test(laag)){open(a[1],a[0]);return 'Natuurlijk. Ik breng u naar '+a[0]+'.'}
    return null}

  /* De wachter, en tegelijk de landing. Mag de werktafel er niet staan (geen
     sessie, of de overeenkomst is nog niet getekend), dan gaat hij weg -- dat
     is de grendel uit de vorige ronde. Mag hij er wel staan, dan bouwt hij zich
     hier op, want hij IS het beginscherm. Hier stond een uitzondering voor een
     opgevouwen werktafel; opvouwen kan niet meer, want er is niets om naar op te
     vouwen. */
  function probeer(){
    var s=stand();
    if(s==='weg'){if(tafel)tafel.sloop();return}
    bouwTafel().zet(s);
  }
  function init(){
    probeer();
    var app=d.getElementById('app'),poort=d.getElementById('onbGate');
    if(app&&w.MutationObserver)new MutationObserver(probeer).observe(app,{attributes:true,attributeFilter:['class']});
    if(poort&&w.MutationObserver)new MutationObserver(probeer).observe(poort,{attributes:true,attributeFilter:['hidden']});
  }
  /* Breedte verandert de VORM en niet meer het bestaan, dus is dit geen
     afbreekmoment meer maar een hertekening: de scheiding verschijnt of
     verdwijnt. probeer() blijft eerst, want sessie en poort kunnen intussen ook
     zijn veranderd. */
  mq.addEventListener&&mq.addEventListener('change',function(){probeer();if(tafel)tafel.sync()});
  /* actief() is de vraag "opent een app hier als BLAD of als pagina?", en het
     antwoord is precies mag(). Hij keek alleen naar de breedte: een tweede,
     mildere waarheid naast de grendel, waardoor de app-laag naar open() stuurde
     terwijl die zelf alsnog naar location.href terugviel. */
  w.RTGCommand={open:open,bestemming:bestemming,thuisAdres:thuisAdres,
    herken:function(q){var a=appUit(q);return a?{naam:a[0],url:a[1]}:null},
    actief:mag,
    land:land,
    thuis:thuis,
    werelden:zetWerelden,
    systeem:zetSysteem,
    rahul:rahul,
    pinCurrent:function(){return surfaceCall('pinCurrent')},
    swapSurfaces:function(){return surfaceCall('swapSurfaces')},
    closeEdge:function(){return surfaceCall('closeEdge')},
    setEdgeExpanded:function(value){return surfaceCall('setEdgeExpanded',[value])},
    openInEdge:function(url,title){return surfaceCall('openInEdge',[url,title])},
    getSurfaceState:function(){return mag()&&tafel?tafel.surfaces.getSurfaceState():{edge:null,main:null,expanded:false,activeSurface:'main'}},
    uitKind:function(bron,url){return !!(tafel&&tafel.thuisUitKind(bron,url))},
    sluitAlles:function(){if(tafel)tafel.sluitAlles()}};
  /* HOME EN HET BEELDMERK IN DE SCHIL. De Edge van app.html is die van
     LivingOS, dus Home en het RTG-merk wezen naar /apps/wereld.html: wie in
     TravelOS op Home drukte, stond buiten de werktafel in de momentenfeed van
     een andere wereld. Binnen de werktafel is Home de lege keuze (WERELD.md);
     zonder werktafel (uitgelogd, intake) doet de knop wat hij altijd deed.
     Vangfase, zodat de eigen handler van de knop niet eerst wegnavigeert. En
     op de VORM, niet op aria-label="Naar home": i18n.js vertaalt dat label. */
  d.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest(
    '.rtg-edge-mark,.rtg-edge-bottom>a,.rtg-adaptive-bar [data-rtg-adaptive-action="home"]');
    if(!a||!mag()||!tafel)return;e.preventDefault();e.stopPropagation();thuis()},true);
  if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',init);else init();
})(window,document);
