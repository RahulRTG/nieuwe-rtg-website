/* Projection of a local example, never a flight feed or routing engine.
   Both the existing request view and cinematic view read this calculation. */
(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RTGTravelJourney=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 function clock(minutes){var day=Math.floor(minutes/1440),m=minutes%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+(day?' · volgende dag':'');}
 function project(v,delay){
  delay=delay===90?90:0;
  var departure=v.departure==='late'?1140:840,arrival=departure+150,transfer=v.stay==='coast'?45:25,atStay=arrival+transfer;
  var actual=atStay+delay,conflict=v.work==='yes'&&departure<960;
  var dinner=v.evening==='dinner',dinnerIssue=dinner&&actual>1170;
  return {delay:delay,conflict:conflict,dinnerIssue:dinnerIssue,transfer:transfer,
   milestones:[
    {key:'departure',label:'Vertrek',before:clock(departure),after:clock(departure+delay),source:'Zelfgekozen voorbeeldtijd. Geen gekoppelde vlucht.',detail:v.work==='no'?'Uw werktijd is niet gedeeld. Controleer uw beschikbaarheid zelf.':conflict?'Dit oorspronkelijke vertrek overlapt met de voorbeeldwerkdag tot 16:00. Vertraging is geen oplossing: de inchecktijd is niet aangepast.':'Na de voorbeeldwerkdag. Vervoer naar de luchthaven is nog niet gecontroleerd.'},
    {key:'arrival',label:'Aankomst',before:clock(arrival),after:clock(arrival+delay),source:'Oefenberekening: vertrek plus 2 uur en 30 minuten. Alle tijden in één voorbeeldtijdzone.',detail:delay?'De aankomst schuift 90 minuten op. Dit is een gekozen scenario, geen echte vluchtmelding.':'De aankomst volgt uw vertrekkeuze. Vluchtbeschikbaarheid is niet gecontroleerd.'},
    {key:'stay',label:v.stay==='coast'?'Aan zee':'In de stad',before:clock(atStay),after:clock(actual),source:'Aangenomen transfer van '+transfer+' minuten, geen actuele verkeersinformatie.',detail:delay?'De transfer moet opnieuw met de vervoerder worden afgestemd. Er is niets omgeboekt.':'Het gekozen verblijf bepaalt de voorbeeldtransfertijd. Het beeld is geen boekbaar hotel.'},
    {key:'evening',label:'Eerste avond',before:dinner?'Diner om 19:30':'Rustig aankomen',after:dinner?(dinnerIssue?'Nog open':'Diner om 19:30'):'Rustig aankomen',source:'Uw voorkeur; geen bevestigde restaurantreservering of maaltijdservice.',detail:dinnerIssue?'U bereikt het verblijf na 19:30. Kies rustig aankomen, of bespreek een later diner in de echte app.':dinner?'Er lijkt ruimte voor een diner. Beschikbaarheid en reistijd naar het restaurant blijven open.':'Uw voorkeur is rust na aankomst. Een maaltijd bij het verblijf moet nog worden afgestemd.'}
   ]};
 }
 return Object.freeze({project:project,clock:clock});
});
