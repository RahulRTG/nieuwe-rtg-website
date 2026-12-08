/* Local teaching scenarios, not production scheduling, consent or payments.
   The app's task renderer consumes the resulting explicitly labelled concepts. */
(function(root,factory){'use strict';var api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.RTGWorldDemoModel=api;})(typeof window==='undefined'?null:window,function(){
 'use strict';
 var definitions={
  dinner:{world:'LivingOS',image:'living',title:'Een avond die samenkomt.',intro:'Van acht losse agenda’s naar één rustig voorstel. U bepaalt wat u deelt en wat nog moet worden afgestemd.',app:'rtg.html',
   fields:[['people','Gezelschap',[['8','Acht personen'],['4','Vier personen']]],['menu','Menu',[['shared','Gedeeld menu'],['vegetarian','Vegetarisch']]],['diet','Dieetwensen',[['unknown','Nog niet nagevraagd'],['known','In dit voorbeeld bevestigd']]],['time','Aan tafel',[['early','18:30'],['late','19:30']]],['budget','Totaalbudget',[['320','€ 320'],['480','€ 480']]],['calendar','Voorbeeldagenda gebruiken',[['yes','Ja · laatste afspraak tot 19:00'],['no','Nee · niet delen']]]],
   defaults:{people:'8',menu:'shared',diet:'unknown',time:'early',budget:'320',calendar:'yes'},
   tour:[{copy:'Begin bij de groep: het vroege diner botst met de voorbeeldagenda.',patch:{}},{copy:'Een later tijdstip geeft ruimte. Het budget en de dieetwensen vragen nog aandacht.',patch:{time:'late'}},{copy:'Het voorstel past nu binnen deze voorbeelden. Controleer het voordat u het lokaal klaarzet.',patch:{budget:'480',menu:'vegetarian',diet:'known'}}]},
  work:{world:'WorkOS',image:'work',title:'Een wijziging. Het hele team in beeld.',intro:'Een open dienst raakt meer dan een rooster. Bekijk beschikbaarheid, rol en toestemming voordat u een overdracht voorbereidt.',app:'kantoor.html',
   fields:[['replacement','Vervanging',[['none','Nog niemand beschikbaar'],['A','Collega A · voorbeeld'],['B','Collega B · voorbeeld']]],['shift','Dienst',[['early','16:00–22:00'],['late','18:00–22:00']]],['consent','Reactie van de collega',[['pending','Nog geen akkoord'],['yes','Akkoord in dit voorbeeld']]],['role','Uw oefenrol',[['member','Medewerker'],['planner','Planner']]],['roster','Voorbeeldrooster gebruiken',[['yes','Ja'],['no','Nee · niet delen']]]],
   defaults:{replacement:'none',shift:'early',consent:'pending',role:'member',roster:'yes'},
   tour:[{copy:'Er is een open dienst. Niemand is benaderd en er is niets toegewezen.',patch:{}},{copy:'Collega A kan pas om 18:00 beginnen. Het eerste deel van de dienst blijft open.',patch:{replacement:'A'}},{copy:'Collega B is beschikbaar voor de hele dienst. Alleen de oefenplanner kan na akkoord het concept klaarzetten.',patch:{replacement:'B',consent:'yes',role:'planner'}}]},
  family:{world:'FoundationOS',image:'foundation',title:'Meer ruimte voor uw gezin.',intro:'Een schoolmoment, een werkdag en de rit ernaartoe. Breng ze samen zonder meer te delen dan nodig is.',app:'foundation/index.html',
   fields:[['time','Schoolmoment',[['early','15:00'],['late','18:00']]],['transport','Vervoer',[['walk','Lopen · 30 minuten'],['ride','Rit · 15 minuten (voorbeeld)']]],['work','Voorbeeldwerktijd gebruiken',[['yes','Ja · werk tot 16:00'],['no','Nee · niet delen']]],['recipient','Ontvanger van het concept',[['self','Alleen mijzelf'],['helper','Een vertrouwde helper']]],['permission','Toestemming voor de helper',[['no','Niet gegeven'],['yes','Gegeven in dit voorbeeld']]]],
   defaults:{time:'early',transport:'walk',work:'yes',recipient:'self',permission:'no'},
   tour:[{copy:'Het schoolmoment valt tijdens de voorbeeldwerkdag. Het systeem beslist niet voor uw gezin.',patch:{}},{copy:'Het avondmoment geeft ruimte voor de rit. Er is nog geen afspraak met school gemaakt.',patch:{time:'late'}},{copy:'Een helper ziet in het concept alleen tijd en vervoer, nooit de werktijden. U kiest zelf wat u deelt.',patch:{recipient:'helper',permission:'yes'}}]}
 };
 function create(id){if(!Object.hasOwn(definitions,id))throw new Error('Onbekende demo');return {id:id,values:Object.assign({},definitions[id].defaults),phase:'editing',journal:[],previous:null};}
 function change(s,key,value){var field=definitions[s.id].fields.find(function(f){return f[0]===key;});if(!field||!field[2].some(function(o){return o[0]===value;}))return false;s.previous=Object.assign({},s.values);s.values[key]=value;s.phase='editing';s.journal.push('Keuze aangepast: '+field[1]+'. Eerdere controle vervallen.');s.journal=s.journal.slice(-12);return true;}
 function undo(s){if(!s.previous)return false;s.values=s.previous;s.previous=null;s.phase='editing';s.journal.push('Laatste wijziging teruggedraaid. Controleer het voorstel opnieuw.');return true;}
 function patch(s,values){
  var keys=Object.keys(values),fields=definitions[s.id].fields;
  if(!keys.length||!keys.every(function(k){var f=fields.find(function(v){return v[0]===k;});return f&&f[2].some(function(o){return o[0]===values[k];});}))return false;
  s.previous=Object.assign({},s.values);Object.assign(s.values,values);s.phase='editing';
  s.journal.push('Moment aangepast. Controleer het hele voorstel opnieuw.');s.journal=s.journal.slice(-12);return true;
 }
 function evaluate(s){
  var v=s.values,rows=[],issues=[],sharing=[],stats=[];
  function row(name,value){rows.push({naam:name,waarde:value});}
  if(s.id==='dinner'){
   var cost=Number(v.people)*(v.menu==='vegetarian'?45:55),time=v.time==='early'?'18:30':'19:30';
   row('Moment',v.people+' personen · vrijdag '+time);row('Menu',v.menu==='vegetarian'?'Vegetarisch · dieetwensen blijven apart nodig':'Gedeelde gerechten');
   row('Voorbeeldraming','€ '+cost+' totaal · € '+cost/Number(v.people)+' per persoon; geen offerte');
   row('Vervoer','Vertrek 30 minuten voor het diner; reistijd is een aanname');
   if(v.calendar==='no')issues.push('Agenda niet gedeeld: beschikbaarheid is onbekend.');else if(v.time==='early')issues.push('18:30 overlapt met de voorbeeldafspraak tot 19:00.');
   if(v.diet!=='known')issues.push('Vraag dieetwensen na; vegetarisch betekent niet allergievrij.');
   if(cost>Number(v.budget))issues.push('De voorbeeldraming ligt € '+(cost-Number(v.budget))+' boven het budget.');
   sharing=['Conceptuitnodiging: vrijdag '+time+', '+v.people+' personen.', 'Geen agenda-inhoud of dieetgegevens van personen in de uitnodiging.', 'Beschikbaarheid van een restaurant en definitieve prijs zijn niet gecontroleerd.'];
   stats=['€ '+cost+' raming',v.people+' gasten'];
  }else if(s.id==='work'){
   row('Open dienst',(v.shift==='early'?'16:00':'18:00')+'–22:00 · bediening');
   row('Kandidaat',v.replacement==='none'?'Nog geen kandidaat':'Collega '+v.replacement+(v.roster==='no'?' · beschikbaarheid niet gedeeld':' · voorbeeldbeschikbaarheid '+(v.replacement==='A'?'18:00–22:00':'16:00–22:00')));
   row('Reactie',v.consent==='yes'?'Akkoord in de oefengegevens':'Nog niet benaderd');
   row('Uw rol',v.role==='planner'?'Planner in deze oefening':'Medewerker in deze oefening');
   if(v.roster==='no')issues.push('Rooster niet gedeeld: bezetting is onbekend.');
   if(v.replacement==='none')issues.push('Er is nog geen vervanger geselecteerd.');
   if(v.roster==='yes'&&v.replacement==='A'&&v.shift==='early')issues.push('16:00–18:00 blijft ongedekt: collega A is dan niet beschikbaar.');
   if(v.shift==='late')issues.push('De oorspronkelijke dienst begint om 16:00: het eerste deel vraagt nog een oplossing.');
   if(v.consent!=='yes')issues.push('Wacht op toestemming van de collega.');
   if(v.role!=='planner')issues.push('Alleen de oefenplanner kan dit concept klaarzetten.');
   sharing=['Overdracht: bediening, '+(v.shift==='early'?'16:00':'18:00')+'–22:00; '+(v.replacement==='none'?'nog geen kandidaat':'kandidaat '+v.replacement)+'.','Alleen de eigen dienst wordt getoond; geen personeelsdossier of looninformatie.','Rusttijden, contracturen en kwalificaties moeten in de echte app apart worden gecontroleerd.'];
   stats=[v.replacement==='none'?'1 open dienst':'1 kandidaat',v.consent==='yes'?'Oefenakkoord':'Akkoord ontbreekt'];
  }else{
   var minutes=v.transport==='walk'?30:15,hour=v.time==='early'?15:18;
   row('Schoolmoment','Vrijdag '+hour+':00 · voorbeeld, niet door school bevestigd');
   row('Vertrek',(hour-1)+':'+(60-minutes)+' · '+minutes+' minuten voorbeeldreistijd');
   row('Werk',v.work==='yes'?'Voorbeeldwerkdag tot 16:00':'Niet gedeeld; beschikbaarheid onbekend');
   row('Ontvanger',v.recipient==='self'?'Alleen mijzelf':'Vertrouwde helper · geen echte persoon gekoppeld');
   if(v.work==='no')issues.push('Werktijden niet gedeeld: controleer zelf of u kunt komen.');else if(v.time==='early')issues.push('Het schoolmoment overlapt met de voorbeeldwerkdag.');
   if(v.recipient==='helper'&&v.permission!=='yes')issues.push('Toestemming ontbreekt: geen concept voor de helper klaarzetten.');
   sharing=v.recipient==='helper'&&v.permission!=='yes'?['De helper krijgt geen informatie.']:['Alleen '+hour+':00 en '+minutes+' minuten vervoer staan in dit concept.','Geen werktijden, namen van kinderen of gezinsdossier gedeeld.'];
   sharing.push('Geen school, instantie of helper benaderd.');stats=['€ 0 · Foundation',minutes+' minuten vervoer'];
  }
  return {issues:issues,rows:rows,sharing:sharing,stats:stats,task:{concept:{titel:'Oefenconcept · '+definitions[s.id].title,velden:rows,ontbreekt:issues,volgende:s.phase==='ready'?'Lokaal klaargezet; niets verzonden.':'Controleer het voorbeeld en de open vragen.'},uitgevoerd:[],grens:'Lokale demonstratie. Geen reservering, roosterwijziging, uitnodiging, betaling of deling.'}};
 }
 function review(s){s.phase='review';s.journal.push('Voorbeeld gecontroleerd: '+evaluate(s).issues.length+' aandachtspunt(en).');return evaluate(s);}
 function confirm(s){if(s.phase!=='review'||evaluate(s).issues.length)return false;s.phase='ready';s.journal.push('Oefenconcept lokaal klaargezet. Niets verzonden.');return true;}
 return Object.freeze({definitions:definitions,create:create,change:change,patch:patch,undo:undo,evaluate:evaluate,review:review,confirm:confirm});
});
