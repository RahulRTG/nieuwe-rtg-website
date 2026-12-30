/* RTG Command: WIE ER NAAR BINNEN MAG, en waar Rahuls opdrachten heen gaan.

   Het meubel zelf (bank, tabbladen, bladen, scheiding, lade) staat in
   shared/command/werktafel.js. Dit bestand droeg allebei en groeide daarmee
   over de 10 KB uit regel 13 van scripts/check.js -- die grens is een dakpan,
   en erboven zat hier inderdaad een tweede onderwerp.

   Wat hier staat is de grendel, en die staat maar op EEN plek. */
(function (w,d) {
  'use strict';
  if (w.RTGCommand) return;
  var mq=w.matchMedia('(min-width:1000px)'),tafel=null,
      catalog=w.RTGCommandCatalog,appUit=catalog.appUit;

  function aangemeld(){var app=d.getElementById('app');return !!(app&&app.classList.contains('active'))}
  /* De intake is op elke breedte de enige grendel voor de werktafel. */
  function poortDicht(){var g=d.getElementById('onbGate');return !g||g.hidden}
  /* DE WERKTAFEL DRAAIT OVERAL; `mq` ZEGT ALLEEN NOG HOE HIJ ERUITZIET: op een
     telefoon komt de bank van onderen als lade en staat er een blad tegelijk in
     beeld (command.css). Hier stond `mq.matches` in de toegangsvoorwaarde, en
     dat maakte de breedte tot een vraag over het BESTAAN van de werktafel.
     breed() is een opmaakvraag en geen grendel. */
  function breed(){return mq.matches}
  function mag(){return aangemeld()&&poortDicht()}
  /* weg = intake, gesloten = inloggesprek, open = gewone werktafel. */
  function stand(){return !poortDicht()?'weg':(aangemeld()?'open':'gesloten')}
  function magBestaan(){return poortDicht()}
  /* Het inloggesprek staat in #gate en wordt door app-main gebouwd; wij
     verplaatsen dat blok alleen naar de werkvloer. De passkey is nu de eerste
     deur, dus een wereld aanraken zet de cursor daar. Pas na "Andere manier"
     is het antwoordveld zichtbaar en wordt dat de bestemming. */
  function inlog(){var p=d.getElementById('agPasskey'),i=d.getElementById('agIn');
    if(p&&!p.hidden)p.focus();else if(i)i.focus()}

  function bouwTafel(){
    if(!tafel)tafel=w.RTGCommandWerktafel({magBestaan:magBestaan,breed:breed,catalog:catalog,
      open:open,bestemming:bestemming,thuis:thuis,inlog:inlog,thuisAdres:thuisAdres,
      werelden:function(){return werelden},systeem:deuren});
    return tafel;
  }
  /* DE WERELDEN HINGEN OP DE BEZEL OM DE KLOK, en staan nu bovenaan de bank; de
     klok is met zijn beginscherm verdwenen (WERELD.md).

     De lijst wordt AANGEREIKT en niet hier verzonnen: app-main kent hem
     (MAPPEN), inclusief de vraag wat bij jouw pas hoort. Een tweede lijst hier
     zou twee waarheden geven over wat er bestaat -- LAT.md regel 4. Leeg is een
     geldige stand (een gast, een pagina zonder app-main). */
  var werelden=[];
  function zetWerelden(lijst){
    werelden=Array.isArray(lijst)?lijst:[];
    if(tafel)tafel.werelden();
  }
  /* app-main reikt systeempanelen aan; Command verzint geen tweede lijst. */
  var systeem=[];
  function zetSysteem(lijst){
    systeem=Array.isArray(lijst)?lijst:[];
    if(tafel)tafel.werelden();
  }
  /* RAHUL HOORT BIJ DE WERKTAFEL, dus levert de werktafel zijn deur zelf. Hij
     stond eerst in de lijst van app-main en riep RTGRahul.open() aan -- de
     zwevende handenvrij-balk. Dat is een tweede Rahul naast die in de schilbalk;
     nu wijzen ze allebei naar dezelfde. De deur blijft nodig naast de mond in
     die balk, want de balk bestaat alleen op een telefoon. */
  function deuren(){
    /* `sleutel` reist mee naar de knop (data-deur), zodat een laag die zelf al een
       Rahul-deur heeft -- Uw ruimte -- deze ene kan wegdrukken zonder op tekst te
       zoeken. */
    return [{naam:'Rahul',teken:'mens',sleutel:'rahul',doe:rahul}].concat(systeem);
  }
  function rahul(){if(!mag())return;bouwTafel().praat()}
  /* Home en het laatste blad sluiten eindigen leeg; inloggen hervat. */
  function thuis(){if(!tafel)return;tafel.wis();tafel.sync()}
  function land(){
    if(!mag())return false;
    var t=bouwTafel();
    t.zet('open');
    t.sync();
    return true;
  }

  /* Homealiases zijn de host, nooit een blad. Alleen een kale Home opent het
     Second Screen; een echte deep-link herlaadt de buitenste host. */
  function thuisAdres(url){
    try{var u=new w.URL(url,w.location.href);
      if(u.origin!==w.location.origin||!/^\/(?:apps(?:\/(?:app|index|bureau)\.html)?\/?)?$/.test(u.pathname))return null;
      return{url:u,diep:!!u.hash||!!(u.search&&u.search!=='?magnaat=1')}}catch(e){return null}
  }
