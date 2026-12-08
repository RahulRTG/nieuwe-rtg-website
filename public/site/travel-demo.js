/* Public Travel experience. Real request controller, isolated in-memory source.
   No account, production API, booking or message transport is used. */
(function (w,d) {
 'use strict';
 d.addEventListener('DOMContentLoaded',function () {
  var host=d.querySelector('[data-story-demo="travel"]');
  if(!host||!w.RTGTravelRequestController)return;
  var old=host.querySelector('.simulation'); if(old)old.hidden=true;
  host.classList.remove('story-try');host.classList.add('ds-reisproef-host');
  var base=new URL('../../',d.baseURI), records=[], lose=false, generation=0, controller,delay=0,listeners=[];
  var root=d.createElement('div');root.className='ds-reisproef';
  root.innerHTML='<div class="ds-reisproef__cover"><div class="ds-reisproef__intro"><p>TRAVELOS · EEN REIS OP UW VOORWAARDEN</p><h3>Vier dagen.<br>Alle ruimte voor u.</h3><p>Stel uw verblijf samen. Ontdek hoe uw vertrek de rest van de dag verandert en ervaar de aanvraag zoals in de app.</p><p>Interactieve demonstratie · alle gegevens zijn voorbeelden.</p><div class="ds-reisproef__actions"><button type="button" data-tour>Laat het zien</button><button type="button" data-try>Probeer zelf</button></div></div><img alt="Een rustig terras aan de Griekse zee" width="720" height="1280"></div><div class="ds-reisproef__body"><form class="ds-reisproef__form"><label>Uw vertrekdatum<input name="date" type="date" required></label><label>Reisgezelschap<select name="participants"><option value="2">Met z’n tweeën</option><option value="4">Vier reizigers</option><option value="1">Alleen op reis</option></select></label><label>Vertrek op de eerste dag<select name="departure"><option value="early">14:00 · eerder op bestemming</option><option value="late">19:00 · na de werkdag</option></select></label><label>Het verblijf<select name="stay"><option value="coast">Aan zee · rust en ruimte</option><option value="town">In de stad · cultuur en restaurants</option></select></label><label>De eerste avond<select name="evening"><option value="dinner">Een uitgebreid diner</option><option value="rest">Rustig aankomen</option></select></label><label>Werktijd meenemen in dit voorbeeld<select name="work"><option value="yes">Ja · werkdag tot 16:00</option><option value="no">Nee · beschikbaarheid onbekend</option></select></label><label>Wat wilt u meegeven?<textarea name="note" rows="3" maxlength="300" placeholder="Bijvoorbeeld: een rustige kamer"></textarea></label><div class="ds-reisproef__actions"><button type="submit">Controleer mijn voorbeeldreis</button><button type="button" data-reset>Opnieuw beginnen</button></div></form><aside class="ds-reisproef__plan"><p>UW REIS · LIVE OVERZICHT</p><h3>Alles sluit aan.</h3><div data-plan></div><p data-status class="ds-reisproef__status" role="status" aria-live="polite"></p><div class="ds-reisproef__actions" data-actions></div><button type="button" data-edge>Open mijn reis in de Edge</button><details><summary>Hoe werkt dit?</summary><p>De aanvraag gebruikt dezelfde controller als het echte reisbureau: controleren, bewust indienen, ontvangst en herstel. De gegevensbron is hier een tijdelijke lokale oefenomgeving. De tijden en samenhang zijn voorbeeldberekeningen, geen live vlucht- of agendagegevens.</p><button type="button" data-loss>Probeer antwoordverlies</button></details><p>Er wordt niets geboekt, betaald of naar een adviseur verstuurd.</p><a href="https://app.rahultravelgroup.com/apps/reisbureau.html">Open het echte reisbureau ↗</a></aside></div>';
  root.querySelector('img').src=new URL('images/worlds/owner-20261114/living.jpg',base).href;
  var photo=root.querySelector('img'), photoAction=d.createElement('button');photoAction.type='button';photoAction.className='ds-reisproef__photo';photoAction.setAttribute('aria-label','Ontdek het verblijf en pas uw voorkeur aan');photo.before(photoAction);photoAction.append(photo);photoAction.append(node('span','Ontdek uw verblijf ↗'));
  host.append(root);
  var form=root.querySelector('form'), status=root.querySelector('[data-status]'), actions=root.querySelector('[data-actions]');
  var sheet=d.createElement('div');sheet.className='ds-reisproef ds-reisproef__sheet';sheet.hidden=true;d.body.append(sheet);
  var advisor=false, perspective=button('Bekijk het adviseursdossier',function(){advisor=!advisor;perspective.textContent=advisor?'Bekijk mijn reis':'Bekijk het adviseursdossier';render();say(advisor?'Dezelfde voorbeeldgegevens, bekeken vanuit de voorbereiding door een adviseur. Er is geen echte adviseur verbonden.':'U bekijkt uw eigen reisoverzicht.');});root.querySelector('[data-edge]').after(perspective);
  photoAction.onclick=function(){form.elements.stay.focus();form.elements.stay.scrollIntoView({block:'center'});say('Kies aan zee of in de stad. Het verblijf verandert ook de transfertijd in uw plan. Het beeld is een sfeerbeeld, geen boekbaar hotel.');};
  function values(){var out={};Array.from(form.elements).forEach(function(el){if(el.name)out[el.name]=el.value;});return out;}
  function node(tag,text){var n=d.createElement(tag);n.textContent=text;return n;}
  function say(text){status.textContent=text;}
  function button(text,run){var b=node('button',text);b.type='button';b.onclick=run;return b;}
  function reset(){
   generation++;records=[];lose=false;delay=0;form.reset();var date=new Date();date.setDate(date.getDate()+14);form.elements.date.value=date.toISOString().slice(0,10);
   var own=generation;
   controller=w.RTGTravelRequestController.create({sameSession:function(){return own===generation;},api:async function(path,body){
    if(own!==generation)throw new Error('Oefening gesloten');
    if(path==='/api/reisbureau/mijn')return {aanvragen:records.slice()};
    if(path!=='/api/reisbureau/boek')throw new Error('Onbekende oefenactie');
    var entry=Object.assign({},body,{ref:'VOORBEELD-'+(records.length+1),status:'aangevraagd'});records.push(entry);
    if(lose){lose=false;throw new Error('Voorbeeld: antwoord verloren');}return {aanvraag:entry};
   }});controller.open({id:'demo-mediterranean',title:'Vier dagen aan de Middellandse Zee'});render();say('Begin bij uw wensen. Elke keuze werkt direct door in uw voorbeeldplan.');
  }
  function plan(target){
   var v=values(), late=v.departure==='late', coast=v.stay==='coast', journey=w.RTGTravelJourney.project(v,delay),conflict=journey.conflict;
   target.replaceChildren();var list=d.createElement('ol');
   [v.date+' · '+v.participants+' reiziger(s) · vier dagen',
    journey.milestones[0].after+' vertrek → '+journey.milestones[1].after+' aankomst (voorbeeld'+(delay?', 90 minuten vertraging':'')+')',
    (coast?'45 minuten naar het verblijf aan zee':'25 minuten naar het verblijf in de stad')+' · aankomst '+journey.milestones[2].after,
    v.evening==='rest'?'Eerste avond: rustig aankomen':journey.dinnerIssue?'Diner vraagt aanpassing: bij deze late aankomst staat een maaltijd bij het verblijf nog open.':'19:30 · ruimte voor een diner; restaurant nog te kiezen.',
    v.work==='no'?'Werkagenda niet gedeeld: controleer zelf of u vrij bent.':conflict?'Aandacht: vertrek om 14:00 overlapt met uw voorbeeldwerkdag tot 16:00.':'Vertrek na de werkdag. Tijd voor de rit naar de luchthaven moet nog worden gecontroleerd.',
    coast?'Dag 2 · vrije ochtend aan zee. Dag 3 · kies een uitstapje.':'Dag 2 · verken de stad. Dag 3 · ruimte voor cultuur en restaurants.'
   ].forEach(function(text){list.append(node('li',text));});target.append(list);
   if(v.note)target.append(node('p','Uw wens: '+v.note));
   return conflict;
  }
  function render(){
   var conflict=plan(root.querySelector('[data-plan]')), state=controller.state();actions.replaceChildren();
   root.querySelector('.ds-reisproef__plan h3').textContent=conflict||w.RTGTravelJourney.project(values(),delay).dinnerIssue?'Nog even afstemmen.':'Uw reis krijgt vorm.';
   if(advisor){
    var dossier=root.querySelector('[data-plan]'),v=values();dossier.replaceChildren(node('h4','Voorbereiding door de reisadviseur'));
    dossier.append(node('p','Reiswens: '+v.participants+' reiziger(s), vertrek '+v.date+'. '+(v.stay==='coast'?'Verblijf aan zee.':'Verblijf in de stad.')));
    dossier.append(node('p','Persoonlijke notitie: '+(v.note||'Nog geen aanvullende wens.')));
    dossier.append(node('p',records.length?'Ontvangen oefenaanvraag: '+records[0].ref+'. Status: aangevraagd. Menselijke beoordeling staat nog open.':'Er is nog geen oefenaanvraag ontvangen. De reiziger werkt aan een concept.'));
    dossier.append(node('p',conflict?'Afstemmen: vertrek overlapt met de werkdag.':'Nog afstemmen: vervoer naar de luchthaven, beschikbaar verblijf en de definitieve prijs.'));
   }
   Array.from(form.elements).forEach(function(el){if(!el.matches('[data-reset]'))el.disabled=state.busy||state.received||state.uncertain;});
   if(state.phase==='review'){
    actions.append(button('Pas mijn reis aan',function(){controller.edit();render();say('Pas uw wensen aan en controleer daarna opnieuw.');}));
    if(!conflict)actions.append(button('Dien de oefenaanvraag in',async function(){var result=await controller.submit(values());render();say(result.type==='received'?'Oefenaanvraag ontvangen: '+result.application.ref+'. Dit is nog geen boeking.':result.type==='uncertain'?'Het antwoord is verloren. Controleer de ontvangst; verstuur niet opnieuw.':'De oefenaanvraag is niet ontvangen. Controleer uw gegevens.');}));
   }
   if(state.uncertain)actions.append(button('Controleer de ontvangst',async function(){var result=await controller.check();render();say(result.ok?'Teruggevonden: '+result.application.ref+'. Eén aanvraag, zonder opnieuw te versturen.':'Nog geen eenduidige ontvangst gevonden.');}));
   if(conflict&&!state.received)actions.append(button('Kies vertrek na mijn werk',function(){form.elements.departure.value='late';controller.edit();render();say('Vertrek aangepast. Bekijk ook de latere aankomst en uw eerste avond.');}));
   sheet.replaceChildren(node('h3','Uw reis binnen handbereik'));plan(sheet);sheet.append(node('p',state.received?'Oefenaanvraag ontvangen. Geen boeking.':state.uncertain?'Ontvangst onzeker. Controleer bij de bron.':'Uw actuele voorbeeldplan.'));
   if(!state.received&&!state.uncertain&&!state.busy){
    sheet.append(button(values().departure==='early'?'Vertrek later':'Vertrek eerder',function(){form.elements.departure.value=values().departure==='early'?'late':'early';controller.edit();render();say('Vertrek gewijzigd vanuit de Edge. Het grote reisoverzicht is bijgewerkt.');sheet.querySelector('button').focus();}));
    sheet.append(button('Kies een rustige eerste avond',function(){form.elements.evening.value='rest';controller.edit();render();say('Uw eerste avond is aangepast vanuit de Edge.');sheet.querySelector('button').focus();}));
   }
   sheet.append(button('Verder met mijn reis',function(){if(w.RTGAdaptiveEdge)w.RTGAdaptiveEdge.setState('dock');form.elements.date.focus();form.scrollIntoView({block:'center'});}));
   listeners.forEach(function(fn){fn(snapshot());});
  }
  form.addEventListener('change',function(){if(controller.state().received||controller.state().uncertain)return;controller.edit();render();say('Uw reisplan is bijgewerkt. Bekijk wat uw keuze verandert.');});
  form.addEventListener('submit',function(e){e.preventDefault();if(!form.reportValidity())return;var result=controller.review(values());if(!result.ok)return;render();say(values().work==='yes'&&values().departure==='early'?'Uw vertrek overlapt met de werkdag. Kies een passend vertrek voordat u verdergaat.':'Controleer datum, gezelschap en uw wensen. U kunt nu bewust de oefenaanvraag indienen.');});
  root.querySelector('[data-reset]').onclick=reset;
  root.querySelector('[data-try]').onclick=function(){form.elements.date.focus();form.scrollIntoView({block:'start'});};
  var step=0;
  root.querySelector('[data-tour]').onclick=function(){var tour=this;step=(step%3)+1;if(step===1){reset();say('1 / 3 · Het middagvertrek botst met de voorbeeldwerkdag. Kies hieronder vertrek na mijn werk.');}else if(step===2){form.elements.departure.value='late';controller.edit();render();say('2 / 3 · De werkdag past, maar uw aankomst wordt later. Het diner vraagt nu aandacht.');}else{form.elements.evening.value='rest';controller.edit();render();say('3 / 3 · Rustig aankomen past bij dit plan. Controleer nu uw reis of open het overzicht in de Edge.');}tour.textContent=step===3?'Bekijk opnieuw':'Volgende stap';form.scrollIntoView({block:'center'});};
  root.querySelector('[data-loss]').onclick=function(){if(controller.state().received||controller.state().uncertain){say('Begin opnieuw om antwoordverlies te proberen.');return;}lose=true;say('Bij uw volgende oefenaanvraag bewaren we de aanvraag, maar gaat het antwoord verloren. Daarna kunt u de ontvangst controleren.');};
  root.querySelector('[data-edge]').onclick=function(){render();if(w.RTGAdaptiveEdge)w.RTGAdaptiveEdge.openPanel(sheet,{title:'Uw TravelOS-reis',copy:'Hetzelfde plan, in uw tweede werkvlak.'});else{root.querySelector('[data-plan]').scrollIntoView();}};
  w.RTGWorldStory=Object.freeze({reset:reset,proposal:function(){host.scrollIntoView({block:'start'});form.elements.date.focus({preventScroll:true});}});
  function snapshot(){return {values:values(),state:controller.state(),journey:w.RTGTravelJourney.project(values(),delay)};}
  // One owner: the new cover and the Edge change the existing form/controller.
  w.RTGTravelDemo=Object.freeze({root:root,sheet:sheet,snapshot:snapshot,
   subscribe:function(fn){listeners.push(fn);fn(snapshot());return function(){listeners=listeners.filter(function(f){return f!==fn;});};},
   change:function(patch){
    var keys=Object.keys(patch);
    if(!keys.every(function(k){var el=form.elements[k];return el&&el.tagName==='SELECT'&&Array.from(el.options).some(function(o){return o.value===patch[k];});}))return false;
    if(!controller.edit())return false;
    keys.forEach(function(k){form.elements[k].value=patch[k];});render();say('Uw voorkeuren werken door in hetzelfde reisplan.');return true;
   },
   delay:function(minutes){if(minutes!==0&&minutes!==90)return false;if(!controller.edit())return false;delay=minutes;render();say(delay?'Oefenscenario: 90 minuten vertraging. Geen echte vluchtmelding.':'Oorspronkelijke voorbeeldtijden hersteld.');return true;},
   openEdge:function(){root.querySelector('[data-edge]').click();},
   details:function(){form.elements.date.focus();form.scrollIntoView({block:'center'});}
  });
  reset();
 });
})(window,document);
