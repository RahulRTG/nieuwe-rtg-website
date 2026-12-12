/* Progressive public presentation. State and request lifecycle stay with
   travel-demo.js; the Edge is owned by RTGAdaptiveEdge, never another overlay. */
(function(w,d){
 'use strict';
 d.addEventListener('DOMContentLoaded',function(){
  var owner=w.RTGTravelDemo;if(!owner)return;
  var root=owner.root,oldCover=root.querySelector('.ds-reisproef__cover'),body=root.querySelector('.ds-reisproef__body');
  function node(tag,text,cls){var el=d.createElement(tag);if(text)el.textContent=text;if(cls)el.className=cls;return el;}
  function button(text,run,cls){var b=node('button',text,cls);b.type='button';b.onclick=run;return b;}
  function title(text){var h=node('h3');h.append(node('span',text));return h;}
  var stage=node('section',null,'ds-travel-stage');stage.setAttribute('aria-label','Ervaar vier dagen TravelOS');
  var hero=node('div',null,'ds-travel-stage__hero'),picture=node('img');
  picture.src=oldCover.querySelector('img').src;picture.alt='Zonlicht, een rustig terras en de Griekse zee';picture.width=720;picture.height=1280;picture.loading='lazy';hero.append(picture);
  var editorial=node('div',null,'ds-travel-stage__editorial');editorial.append(node('p','TRAVELOS / VIER DAGEN VOOR U','ds-travel-stage__eyebrow'),title('Ergens anders.\nHelemaal uzelf.'),node('p','Een rustige ochtend. Een onbekende stad. Tijd voor elkaar. Waar begint uw reis?'));
  var choices=node('div',null,'ds-travel-stage__choices'),intents=[
   {label:'Rust aan zee',copy:'Ruimte om even niets te moeten.',patch:{stay:'coast',evening:'rest',departure:'late',participants:'2'}},
   {label:'Cultuur dichtbij',copy:'De stad in. De avond nog open.',patch:{stay:'town',evening:'dinner',departure:'late',participants:'2'}},
   {label:'Tijd voor elkaar',copy:'Vier reizigers. Eén gedeeld plan.',patch:{stay:'coast',evening:'dinner',departure:'late',participants:'4'}}
  ];
  intents.forEach(function(intent){var b=button('',function(){if(owner.change(intent.patch)){live.textContent=intent.label+' gekozen. Vertrek, verblijf en eerste avond staan hieronder bij elkaar.';timeline.scrollIntoView({block:'nearest',behavior:'auto'});}});b.append(node('strong',intent.label),node('span',intent.copy));b.setAttribute('aria-pressed','false');intent.button=b;choices.append(b);});
  editorial.append(choices,node('p','Interactieve oefenreis · geen live aanbod of boeking','ds-travel-stage__caption'));hero.append(editorial);stage.append(hero);
  var timeline=node('section',null,'ds-travel-stage__timeline');timeline.setAttribute('aria-label','Uw samenhangende voorbeeldreis');
  var heading=node('div',null,'ds-travel-stage__heading');heading.append(node('p','01 / UW KEUZES KOMEN SAMEN','ds-travel-stage__eyebrow'),title('Eén reis. Alles in beeld.'));
  var edgeButton=button('Neem dit plan mee in de Edge ↗',function(){owner.openEdge();});heading.append(edgeButton);timeline.append(heading);
  var track=node('div',null,'ds-travel-stage__track'),tiles={};
  ['departure','arrival','stay','evening'].forEach(function(key,i){
   var b=button('',function(){selected=selected===key?null:key;render(owner.snapshot());if(selected)detail.focus({preventScroll:true});},'ds-travel-stage__milestone');
   var label=node('span'),before=node('del'),after=node('strong');b.append(node('small','0'+(i+1)),label,before,after,node('span','Bekijk de samenhang ↗'));b.setAttribute('aria-controls','travelJourneyDetail');b.setAttribute('aria-expanded','false');
   tiles[key]={button:b,label:label,before:before,after:after};track.append(b);
  });timeline.append(track);
  var detail=node('div',null,'ds-travel-stage__detail');detail.id='travelJourneyDetail';detail.tabIndex=-1;detail.hidden=true;timeline.append(detail);
  var live=node('p',null,'ds-travel-stage__live');live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');live.textContent='Kies een sfeer. Open daarna een onderdeel van uw tijdlijn voor de herkomst en de open vragen.';timeline.append(live);stage.append(timeline);
  var disturbance=node('section',null,'ds-travel-stage__disturbance');disturbance.append(node('p','02 / OOK ALS DE DAG ANDERS LOOPT','ds-travel-stage__eyebrow'),title('Uw vlucht later.\nUw overzicht blijft.'),node('p','Probeer zelf 90 minuten vertraging. Kijk wat er met de aankomst, transfer en eerste avond gebeurt. Er wordt niets automatisch gewijzigd bij een vervoerder of verblijf.'));
  var changes=node('div',null,'ds-travel-stage__changeactions');
  var delayButton=button('Probeer 90 minuten vertraging',function(){if(owner.delay(owner.snapshot().journey.delay?0:90)){live.textContent=owner.snapshot().journey.delay?'Oefenvertraging toegepast. De doorgestreepte tijden zijn het oorspronkelijke plan; de nieuwe tijden staan ernaast.':'De oorspronkelijke voorbeeldtijden zijn terug.';}},'ds-travel-stage__delay');delayButton.setAttribute('aria-pressed','false');
  var restButton=button('Kies rustig aankomen',function(){if(owner.change({evening:'rest'}))live.textContent='Rustig aankomen gekozen. Een maaltijd moet nog met het verblijf worden afgestemd.';});
  var delayStatus=node('p');delayStatus.dataset.journeyOutcome='';changes.append(delayButton,restButton);disturbance.append(changes,delayStatus);stage.append(disturbance);
  var full=node('details',null,'ds-travel-stage__details');full.append(node('summary','03 / Bekijk en controleer uw volledige reis'));body.before(full);full.append(body);
  // Preserve the established entry point and tested request/recovery flow.
  var tryButton=root.querySelector('[data-try]');tryButton.textContent='Bekijk mijn reisvoorkeuren';tryButton.onclick=function(){full.open=true;owner.details();};heading.append(tryButton);
  var originalDetails=owner.details;
  root.addEventListener('focusin',function(e){if(body.contains(e.target))full.open=true;});
  var tour=root.querySelector('[data-tour]');heading.append(tour);
  tour.addEventListener('click',function(){full.open=true;});
  // Native details expands before existing Edge / website actions focus fields.
  var world=w.RTGWorldStory;
  w.RTGWorldStory=Object.freeze({reset:world.reset,proposal:function(){full.open=true;originalDetails();}});
  var mini=node('section',null,'ds-travel-stage__mini');mini.setAttribute('aria-label','Uw reis als tweede werkvlak');
  var miniTitle=node('h4','DEZELFDE REIS · TWEEDE WERKVLAK'),miniPlan=node('ol'),miniDelay=button('Probeer vertraging',function(){if(owner.delay(owner.snapshot().journey.delay?0:90))miniDelay.focus();});
  mini.append(miniTitle,miniPlan,miniDelay);
  owner.sheet.addEventListener('click',function(e){if(e.target.textContent==='Verder met mijn reis')full.open=true;},true);
  root.prepend(stage);oldCover.hidden=true;
  var selected=null;
  function render(snapshot){
   var locked=snapshot.state.busy||snapshot.state.received||snapshot.state.uncertain;
   intents.forEach(function(intent){intent.button.disabled=locked;intent.button.setAttribute('aria-pressed',String(Object.keys(intent.patch).every(function(k){return snapshot.values[k]===intent.patch[k];})));});
   delayButton.disabled=locked;restButton.disabled=locked||snapshot.values.evening==='rest';miniDelay.disabled=locked;
   delayButton.setAttribute('aria-pressed',String(!!snapshot.journey.delay));delayButton.textContent=snapshot.journey.delay?'Herstel oorspronkelijke tijden':'Probeer 90 minuten vertraging';
   miniDelay.textContent=delayButton.textContent;miniDelay.setAttribute('aria-pressed',String(!!snapshot.journey.delay));
   miniPlan.replaceChildren();snapshot.journey.milestones.forEach(function(m){
    var tile=tiles[m.key];tile.label.textContent=m.label;tile.before.textContent=m.before;tile.before.hidden=!snapshot.journey.delay||m.before===m.after;tile.after.textContent=m.after;tile.button.setAttribute('aria-expanded',String(selected===m.key));
    miniPlan.append(node('li',m.label+' · '+m.after));
   });
   detail.hidden=!selected;detail.replaceChildren();if(selected){var m=snapshot.journey.milestones.find(function(v){return v.key===selected;});detail.append(node('h4',m.label+' · '+m.after),node('p',m.detail),node('p','Herkomst: '+m.source),button('Sluit toelichting',function(){selected=null;render(owner.snapshot());tiles[m.key].button.focus();}));}
   delayStatus.textContent=locked?'Het aanvraagproces staat vast. Rond ontvangstcontrole af of begin opnieuw om andere keuzes te proberen.':snapshot.journey.dinnerIssue?'Nog afstemmen: u komt na het geplande diner aan. Kies een rustige aankomst, of bespreek een later diner in de app.':snapshot.journey.delay?'De tijden zijn opnieuw doorgerekend. Uw voorkeur voor rustig aankomen blijft staan; de transfer moet nog worden afgestemd.':'U houdt de regie. Een verstoring verandert het voorstel, nooit stilzwijgend een boeking.';
   owner.sheet.prepend(mini);
  }
  owner.subscribe(render);
 });
})(window,document);
