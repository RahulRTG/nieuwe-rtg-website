/* Shared cinematic presentation, using the existing world demo owner.
   All world colours and materials come from the same DS as TravelOS. */
(function(w,d){'use strict';d.addEventListener('DOMContentLoaded',function(){
 var owner=w.RTGWorldDemo;if(!owner||!w.RTGWorldCinema)return;
 var id=owner.snapshot().id,c=w.RTGWorldCinema[id],root=owner.root,cover=root.querySelector('.ds-reisproef__cover'),body=root.querySelector('.ds-reisproef__body');
 var previous=null,epoch=owner.snapshot().epoch,selected=null;
 function node(tag,text,cls){var e=d.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
 function title(text){var h=node('h3');h.append(node('span',text));return h;}
 function button(text,run,cls){var b=node('button',text,cls);b.type='button';b.onclick=run;return b;}
 function apply(patch,message){previous=owner.snapshot().result;if(owner.change(patch))live.textContent=message;}
 var stage=node('section',null,'ds-travel-stage ds-worldstage');stage.setAttribute('aria-label','Ervaar '+owner.definition.world);
 var hero=node('div',null,'ds-travel-stage__hero'),image=node('img');image.src=cover.querySelector('img').src;image.alt='Sfeerbeeld van '+owner.definition.world;image.width=720;image.height=1280;image.loading='lazy';hero.append(image);
 var editorial=node('div',null,'ds-travel-stage__editorial');editorial.append(node('p',owner.definition.world+' / MAAK HET UW MOMENT','ds-travel-stage__eyebrow'),title(c.title),node('p',c.intro));
 var choices=node('div',null,'ds-travel-stage__choices'),choiceButtons=[];
 c.choices.forEach(function(choice){var b=button('',function(){apply(Object.assign({},owner.definition.defaults,choice[2]),choice[0]+' gekozen. Bekijk wat er samenkomt in het overzicht.');});b.append(node('strong',choice[0]),node('span',choice[1]));b.setAttribute('aria-pressed','false');choices.append(b);choiceButtons.push(b);});
 editorial.append(choices,node('p','Interactieve oefening · geen echte afspraken, bevoegdheden of deling','ds-travel-stage__caption'));hero.append(editorial);stage.append(hero);
 var overview=node('section',null,'ds-travel-stage__timeline'),heading=node('div',null,'ds-travel-stage__heading');heading.append(node('p','01 / UW KEUZES KOMEN SAMEN','ds-travel-stage__eyebrow'),title(c.heading));
 heading.append(button('Neem dit plan mee in de Edge ↗',function(){owner.openEdge();}),button('Bekijk alle keuzes',showDetails));
 // Keep the existing guided tour reachable, not hidden in the old cover.
 heading.append(owner.tour);owner.tour.addEventListener('click',showDetails);overview.append(heading);
 var track=node('div',null,'ds-travel-stage__track'),tiles=[];
 for(var i=0;i<4;i++)(function(index){var b=button('',function(){selected=selected===index?null:index;render(owner.snapshot());if(selected!==null)detail.focus({preventScroll:true});},'ds-travel-stage__milestone');var label=node('span'),before=node('del'),value=node('strong');b.append(node('small','0'+(index+1)),label,before,value,node('span','Bekijk de herkomst ↗'));b.setAttribute('aria-controls','worldMomentDetail');b.setAttribute('aria-expanded','false');tiles.push({button:b,label:label,before:before,value:value});track.append(b);})(i);
 overview.append(track);
 var detail=node('div',null,'ds-travel-stage__detail');detail.id='worldMomentDetail';detail.tabIndex=-1;detail.hidden=true;overview.append(detail);
 var live=node('p','Kies een voorbeeldmoment. Tik op een onderdeel voor de herkomst en de open vragen.','ds-travel-stage__live');live.setAttribute('aria-live','polite');live.setAttribute('aria-atomic','true');overview.append(live);stage.append(overview);
 var twist=node('section',null,'ds-travel-stage__disturbance');twist.append(node('p','02 / ALS ER IETS VERANDERT','ds-travel-stage__eyebrow'),title(c.twistTitle),node('p',c.twistCopy));
 var actionRow=node('div',null,'ds-travel-stage__changeactions');
 actionRow.append(button(c.twistLabel,function(){apply(c.twist,'Oefensituatie veranderd. Het vorige voorstel is niet meer gecontroleerd.');}),button(c.resolveLabel,function(){apply(c.resolve,'Uw keuze is aangepast. Bekijk de open vragen voordat u iets klaarzet.');}),button('Draai laatste keuze terug',function(){previous=owner.snapshot().result;if(owner.undo())live.textContent='Laatste keuze teruggedraaid. Controleer uw voorstel opnieuw.';}));twist.append(actionRow);
 var outcome=node('ul');outcome.dataset.worldOutcome='';twist.append(outcome);
 var recipient=node('div',null,'ds-travel-stage__detail');recipient.setAttribute('aria-label','Voorbeeld van wat de ander ziet');recipient.append(node('h4','Wat komt er bij de ander terecht?'));var recipientText=node('div');recipientText.dataset.recipientPreview='';recipient.append(recipientText);twist.append(recipient);stage.append(twist);
 var full=node('details',null,'ds-travel-stage__details');full.append(node('summary','03 / Controleer en bereid uw volledige voorstel voor'));body.before(full);full.append(body);
 function showDetails(){full.open=true;owner.details();}
 owner.sheet.addEventListener('click',function(e){if(e.target.textContent==='Terug naar mijn keuzes')full.open=true;},true);
 var world=w.RTGWorldStory;w.RTGWorldStory=Object.freeze({reset:world.reset,proposal:showDetails});
 var mini=node('section',null,'ds-travel-stage__mini');mini.setAttribute('aria-label','Hetzelfde moment in de Edge');var miniList=node('ol'),miniSharing=node('p');
 mini.append(node('h4','UW MOMENT · TWEEDE WERKVLAK'),miniList,miniSharing,button(c.twistLabel,function(){apply(c.twist,'Aangepast vanuit de Edge. Het hoofdscherm gebruikt hetzelfde plan.');mini.querySelector('button').focus();}));
 root.prepend(stage);cover.hidden=true;
 function rows(snapshot){var r=snapshot.result.rows.map(function(v){return {naam:v.naam,waarde:v.waarde};});if(id==='family')r[3]={naam:'Voor de ontvanger',waarde:snapshot.result.sharing[0]};return r;}
 function render(s){
  if(epoch!==s.epoch){previous=null;epoch=s.epoch;selected=null;live.textContent='Nieuwe oefening. Er is niets gedeeld of uitgevoerd.';}
  var current=rows(s),old=previous?rows({result:previous}):null;
  choiceButtons.forEach(function(b,index){var patch=c.choices[index][2];b.setAttribute('aria-pressed',String(Object.keys(patch).every(function(k){return s.values[k]===patch[k];})));});
  current.forEach(function(r,index){var tile=tiles[index];tile.label.textContent=r.naam;tile.value.textContent=r.waarde;tile.before.hidden=!old||old[index].waarde===r.waarde;tile.before.textContent=old?old[index].waarde:'';tile.button.setAttribute('aria-expanded',String(selected===index));});
  detail.hidden=selected===null;detail.replaceChildren();if(selected!==null){detail.append(node('h4',current[selected].naam),node('p',current[selected].waarde),node('p','Herkomst: '+c.source[selected]),button('Sluit toelichting',function(){var index=selected;selected=null;render(owner.snapshot());tiles[index].button.focus();}));}
  outcome.replaceChildren();(s.result.issues.length?s.result.issues:['Dit oefenvoorstel kan worden gecontroleerd. Beschikbaarheid buiten de oefening is niet bewezen.']).forEach(function(v){outcome.append(node('li',v));});
  recipientText.replaceChildren();s.result.sharing.forEach(function(v){recipientText.append(node('p',v));});
  miniList.replaceChildren();current.forEach(function(v){miniList.append(node('li',v.naam+' · '+v.waarde));});miniSharing.textContent=s.result.sharing[0];owner.sheet.prepend(mini);
 }
 owner.subscribe(render);
});})(window,document);
