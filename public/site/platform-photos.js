/* Public photography opens a real destination or an honest image description. */
(function(w,d){
 'use strict';
 var P=w.RTGPublicPlatform,dialog,returnTo;
 var words={photoOpen:['Bekijk het beeld','View the image'],photoClose:['Sluiten','Close'],photoArt:['Het RTG-penseelwerk','The RTG brushwork'],photoArtBody:['Dit door de eigenaar aangeleverde penseelwerk verbindt de kleuren van de RTG-werelden. Het is onderdeel van de merkidentiteit, geen afbeelding van een product of bestemming.','This owner-supplied brushwork connects the colours of the RTG worlds. It is part of the brand identity, not a product or destination.'],photoWorld:['Ontdek deze wereld','Explore this world']};
 Object.keys(words).forEach(function(key){w.RTGPublicContent.words[key]=words[key];if(w.I18N&&w.I18N.en)w.I18N.en['public.'+key]=words[key][1];});
 function url(world){return new URL('site/werelden/'+world+'os.html',P.asset()).href;}
 function hint(control,key){var label=P.node('span',null,'ds-fotoactie__hint');var mark=P.node('span');mark.textContent='↗';mark.setAttribute('aria-hidden','true');label.append(P.node('span',key),mark);control.append(label);}
 function guard(control){var start;
  control.addEventListener('pointerdown',function(e){start={x:e.clientX,y:e.clientY};});
  control.addEventListener('click',function(e){if(e.detail&&start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>12){e.preventDefault();e.stopImmediatePropagation();}start=null;},true);
  control.addEventListener('dragstart',function(e){e.preventDefault();});
 }
 function show(image,control,art){
  if(!dialog){dialog=P.node('dialog',null,'ds-fotovenster');dialog.setAttribute('aria-labelledby','rtg-photo-title');dialog.setAttribute('aria-describedby','rtg-photo-description');d.body.append(dialog);
   dialog.addEventListener('close',function(){if(returnTo&&returnTo.isConnected)returnTo.focus({preventScroll:true});});
   dialog.addEventListener('click',function(e){if(e.target===dialog){var r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  }
  returnTo=control;dialog.replaceChildren();
  var close=P.button('photoClose',function(){dialog.close();},'ds-fotovenster__sluiten'),title=P.node('h2',art?'photoArt':'photoOpen'),description=P.node('p',art?'photoArtBody':null),large=image.cloneNode(false);
  title.id='rtg-photo-title';description.id='rtg-photo-description';
  if(!art){var context=image.closest('article');description.textContent=image.alt||(context&&context.querySelector('p')&&context.querySelector('p').textContent)||P.copy('photoOpen');}
  large.removeAttribute('id');large.removeAttribute('class');large.removeAttribute('data-photo-bound');large.loading='eager';large.removeAttribute('width');large.removeAttribute('height');
  dialog.append(close,large,title,description);dialog.showModal();close.focus();
 }
 function activate(root){
  if(!root.querySelectorAll)return;
  root.querySelectorAll('img:not([data-photo-bound])').forEach(function(image){
   if(image.closest('a,button,summary,dialog,[aria-hidden="true"],.rtg-adaptive-bar')||!image.closest('.pp-shell,.pp-source,.world-shell'))return;
   var frame=image.closest('.ds-beleving-intro__beeld,.wp-photo'),chapter=image.closest('.ds-beleving-hoofdstuk'),room=image.closest('[data-room]'),stage=image.closest('[data-app-truth-screen]'),foundation=image.closest('#foundation'),art=image.matches('.ds-beleving-penseel,.ds-beleving-signatuur img'),destination,source,overlay=false;
   if(frame&&image.matches('.pp-feature-photo'))destination=url('travel');
   else if(chapter)destination=url(chapter.dataset.publicWorld);
   else if(room){source=room.querySelector(':scope > div > a:not([data-app-truth-link])');overlay=true;}
   else if(stage){source=stage.querySelector('[data-app-truth-screen-link]');overlay=true;}
   else if(foundation&&image.classList.contains('ds-beleving-wereld__achtergrond')){destination=url('foundation');overlay=true;}
   else if(frame){var hero=frame.closest('.world-hero');hero.classList.add('ds-fotozone');source=hero.querySelector('.world-actions a');}
   else if(image.matches('.pp-detail-photo'))source=image.closest('article').querySelector('a.pp-button');
   else if(!art&&!image.matches('.pp-widget-photo'))return;
   if(source)destination=source.href;
   var control=P.node(destination?'a':'button',null,'ds-fotoactie');control.dataset.photoAction=destination?'link':'info';image.dataset.photoBound='true';
   if(destination){control.href=destination;hint(control,'photoWorld');}
   else{control.type='button';hint(control,'photoOpen');control.addEventListener('click',function(){show(image,control,art);});}
   if(source){var label=control.querySelector('.ds-fotoactie__hint > span');label.removeAttribute('data-i18n');label.removeAttribute('data-i18n-source');function sync(){control.href=source.href;label.textContent=source.textContent.trim();control.setAttribute('aria-label',source.textContent.trim());}sync();new MutationObserver(sync).observe(source,{attributes:true,attributeFilter:['href'],childList:true,subtree:true,characterData:true});}
   else if(chapter){control.dataset.photoWorld=chapter.querySelector('.ds-beleving-hoofdstuk__naam').textContent;control.setAttribute('aria-label',P.copy('photoWorld')+': '+control.dataset.photoWorld);}
   if(frame){control.className+=' '+frame.className;frame.replaceWith(control);control.prepend(image);}
   else if(overlay){control.classList.add('ds-fotoactie--achtergrond');image.parentElement.classList.add('ds-fotozone');image.after(control);}
   else{if(chapter)control.classList.add('ds-fotoactie--wereld');if(art)control.classList.add('ds-fotoactie--kunst');image.replaceWith(control);control.prepend(image);}
   guard(control);
  });
 }
 P.activatePhotos=activate;
 w.addEventListener('rtglang',function(){d.querySelectorAll('[data-photo-world]').forEach(function(control){control.setAttribute('aria-label',P.copy('photoWorld')+': '+control.dataset.photoWorld);});});
 d.addEventListener('DOMContentLoaded',function(){activate(d);new MutationObserver(function(records){records.forEach(function(record){record.addedNodes.forEach(function(node){if(node.nodeType===1)activate(node);});});}).observe(d.body,{childList:true,subtree:true});});
})(window,document);
