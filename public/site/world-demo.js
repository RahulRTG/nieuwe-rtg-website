/* Three isolated walkthroughs, one state per page, the actual app task renderer
   and Edge panel owner. No API calls or production permission changes. */
(function(w,d){
 'use strict';
 d.addEventListener('DOMContentLoaded',function(){
  var host=d.querySelector('[data-story-demo]'),M=w.RTGWorldDemoModel,T=w.RTGEdgeTaakbeeld;
  if(!host||!M||!T||!M.definitions[host.dataset.storyDemo])return;
  var id=host.dataset.storyDemo,def=M.definitions[id],state=M.create(id),tourStep=0,listeners=[],epoch=0;
  var legacy=host.querySelector('.simulation');if(legacy)legacy.hidden=true;
  host.querySelector('[data-story-fallback]').hidden=true;
  host.classList.remove('story-try');host.classList.add('ds-reisproef-host');
  function reveal(){var detail=form.closest('details');while(detail){detail.open=true;detail=detail.parentElement.closest('details');}}
  function node(tag,text){var n=d.createElement(tag);if(text){if(tag==='h3'){var display=d.createElement('span');display.textContent=text;n.append(display);}else n.textContent=text;}return n;}
  function button(text,run){var b=node('button',text);b.type='button';b.onclick=run;return b;}
  var root=node('div');root.className='ds-reisproef ds-worlddemo';
  var cover=node('div');cover.className='ds-reisproef__cover';
  var intro=node('div');intro.className='ds-reisproef__intro';
  intro.append(node('p',def.world+' · INTERACTIEVE OEFENING'),node('h3',def.title),node('p',def.intro),node('p','Voorbeeldgegevens · alleen op dit apparaat · niets wordt verstuurd.'));
  var tour=button('Laat het zien',function(){
   if(tourStep===0){state=M.create(id);epoch++;}
   var step=def.tour[tourStep];Object.keys(step.patch).forEach(function(k){M.change(state,k,step.patch[k]);});
   tourStep=(tourStep+1)%def.tour.length;sync();render();say(step.copy);tour.textContent=tourStep?'Volgende stap':'Bekijk opnieuw';
  });
  var topActions=node('div');topActions.className='ds-reisproef__actions';topActions.append(tour,button('Probeer zelf',function(){form.elements[0].focus();form.scrollIntoView({block:'center'});}));intro.append(topActions);
  var photo=button('',function(){form.elements[0].focus();form.scrollIntoView({block:'center'});say('Sfeerbeeld van '+def.world+'. Maak hieronder uw eigen keuzes.');});photo.className='ds-reisproef__photo';photo.setAttribute('aria-label','Maak uw eigen keuzes in '+def.world);
  var img=new Image();img.src='../../images/worlds/owner-20261114/'+def.image+'.jpg';img.alt='';img.width=720;img.height=1280;img.loading='lazy';photo.append(img,node('span','Maak het uw moment ↗'));cover.append(intro,photo);root.append(cover);
  var body=node('div');body.className='ds-reisproef__body';
  var form=node('form');form.className='ds-reisproef__form';form.setAttribute('aria-label',def.world+' oefenkeuzes');
  def.fields.forEach(function(f){var label=node('label',f[1]),select=node('select');select.name=f[0];f[2].forEach(function(o){var option=node('option',o[1]);option.value=o[0];select.append(option);});label.append(select);form.append(label);});
  var submit=node('button','Controleer mijn voorstel');submit.type='submit';
  var reset=button('Opnieuw beginnen',function(){state=M.create(id);epoch++;tourStep=0;tour.textContent='Laat het zien';sync();render();say('Nieuwe oefening. Alle lokale keuzes en het oefenjournaal zijn gewist.');});
  reset.dataset.reset='';
  var undo=button('Laatste wijziging terug',function(){M.undo(state);sync();render();say('Laatste wijziging teruggedraaid. Controleer het voorstel opnieuw.');});
  var controls=node('div');controls.className='ds-reisproef__actions';controls.append(submit,reset,undo);form.append(controls);
  var aside=node('aside');aside.className='ds-reisproef__plan';aside.setAttribute('aria-label','Uw actuele oefenvoorstel');
  var summary=node('div'),task=node('div'),status=node('p'),actions=node('div');status.setAttribute('aria-live','polite');status.setAttribute('aria-atomic','true');status.dataset.demoStatus='';actions.className='ds-reisproef__actions';task.dataset.demoTask='';summary.className='ds-worlddemo__stats';
  aside.append(node('p','DEZELFDE KEUZES · DIRECT ZICHTBAAR'),summary,task,status,actions);
  var sheet=node('section');sheet.className='ds-reisproef ds-reisproef__sheet';sheet.setAttribute('aria-label',def.world+' in de Edge');sheet.hidden=true;host.append(sheet);
  aside.append(button('Open dit plan in de Edge',function(){render();if(w.RTGAdaptiveEdge)w.RTGAdaptiveEdge.openPanel(sheet,{title:def.world+' · oefenplan',copy:'Eén plan, twee werkvlakken.'});else say('De Edge is niet beschikbaar. Uw volledige plan blijft hier zichtbaar.');}));
  var sharing=node('details'),sharingBody=node('div');sharing.append(node('summary','Wat krijgt de ander te zien?'),sharingBody);aside.append(sharing);
  var journal=node('details'),journalBody=node('ol');journal.append(node('summary','Volg mijn keuzes'),journalBody);aside.append(journal);
  var technology=node('details');technology.append(node('summary','Welke techniek ervaar ik?'),node('p','Dit scherm gebruikt de echte taakweergave uit de app (RTGEdgeTaakbeeld) en dezelfde Edge-panelmanager. Beide werkvlakken lezen één lokaal plan. De keuzes en controles zijn expliciete oefenregels, niet de productieplanning of de toegangscontrole van uw account.'),node('p','In de app beslist de server over rechten en uitvoering. Een andere oefenrol kiezen verleent geen echte bevoegdheden. Er worden geen agenda’s, contacten of dossiers opgehaald.'));aside.append(technology);
  var app=document.createElement('a');app.textContent='Verder in '+def.world+' ↗';app.href='https://app.rahultravelgroup.com/apps/'+def.app;aside.append(app,node('p','Aanmelden gebeurt in de app. Oefengegevens worden niet meegenomen.'));
  body.append(form,aside);root.append(body);host.append(root);
  function say(text){status.textContent=text;}
  function sync(){def.fields.forEach(function(f){form.elements[f[0]].value=state.values[f[0]];});}
  function paintTask(target){target.replaceChildren();T.regels(M.evaluate(state).task).forEach(function(line){target.append(node('p',line.tekst));});}
  function renderSheet(){
   sheet.replaceChildren(node('h3',def.world+' · uw oefenplan'));paintTaskAppend();
   var next=def.fields[0],choices=next[2],current=choices.findIndex(function(o){return o[0]===state.values[next[0]];}),choice=choices[(current+1)%choices.length];
   var edit=button('Wijzig '+next[1].toLowerCase()+': '+choice[1],function(){M.change(state,next[0],choice[0]);sync();render();say('Aangepast vanuit de Edge. Het hoofdscherm gebruikt hetzelfde plan.');var b=sheet.querySelector('button');if(b)b.focus();});
   sheet.append(edit,button('Terug naar mijn keuzes',function(){if(w.RTGAdaptiveEdge)w.RTGAdaptiveEdge.setState('dock');form.elements[0].focus();}));
  }
  function paintTaskAppend(){var t=node('div');paintTask(t);sheet.append(t);}
  function render(){
   var result=M.evaluate(state);summary.replaceChildren();result.stats.forEach(function(s){summary.append(node('p',s));});paintTask(task);
   sharingBody.replaceChildren();result.sharing.forEach(function(s){sharingBody.append(node('p',s));});
   journalBody.replaceChildren();state.journal.slice(-12).forEach(function(s){journalBody.append(node('li',s));});if(!state.journal.length)journalBody.append(node('li','Nog niets gewijzigd.'));
   undo.disabled=!state.previous;actions.replaceChildren();
   if(state.phase==='review'&&!result.issues.length)actions.append(button('Zet het oefenconcept klaar',function(){if(M.confirm(state)){render();say('Oefenconcept lokaal klaargezet. Niemand benaderd; niets uitgevoerd.');}}));
   if(state.phase==='ready')actions.append(node('p','Lokaal klaargezet · niet verzonden'));
   renderSheet();
   listeners.forEach(function(fn){fn(snapshot());});
  }
  form.addEventListener('change',function(e){if(M.change(state,e.target.name,e.target.value)){render();say('Voorstel bijgewerkt. Een eerdere controle is vervallen.');}});
  form.onsubmit=function(e){e.preventDefault();var result=M.review(state);render();say(result.issues.length?'Nog '+result.issues.length+' aandachtspunt(en). Bekijk wat ontbreekt.':'Het oefenvoorstel is gecontroleerd. U kunt het nu bewust lokaal klaarzetten.');};
  w.RTGWorldStory=Object.freeze({reset:function(){reset.click();},proposal:function(){reveal();host.scrollIntoView({block:'start'});form.elements[0].focus({preventScroll:true});}});
  function snapshot(){return {id:id,epoch:epoch,phase:state.phase,values:Object.assign({},state.values),result:M.evaluate(state)};}
  w.RTGWorldDemo=Object.freeze({root:root,sheet:sheet,form:form,tour:tour,definition:def,snapshot:snapshot,
   subscribe:function(fn){listeners.push(fn);fn(snapshot());},
   change:function(values){if(!M.patch(state,values))return false;sync();render();say('Uw moment is aangepast. Controleer het voorstel opnieuw.');return true;},
   undo:function(){if(!M.undo(state))return false;sync();render();say('Laatste wijziging teruggedraaid.');return true;},
   openEdge:function(){if(w.RTGAdaptiveEdge)w.RTGAdaptiveEdge.openPanel(sheet,{title:def.world+' · oefenplan',copy:'Eén plan, twee werkvlakken.'});},
   details:function(){reveal();form.elements[0].focus();form.scrollIntoView({block:'center'});}
  });
  sync();render();say('Begin met uw keuzes, of laat de drie stappen zien.');
 });
})(window,document);
