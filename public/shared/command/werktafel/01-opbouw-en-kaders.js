(function(w,d){
  'use strict';
  w.RTGCommandWerktafel=function(o){
    var root=null,panes=[],actief=-1,consoleLaag=null,APPS=o.catalog.APPS,titelVan=o.catalog.titelVan;
    var stand='open',bank=null,praatLaag=null,balkLaag=null;
    var surfaces=w.RTGCommandSurfaces({root:function(){return root},panes:function(){return panes},active:function(){return panes[actief]},
      select:function(p){select(panes.indexOf(p))},sync:sync,remove:function(p){verwijder(panes.indexOf(p))},
      create:function(url,titel){return toon(url,titel,false,true)}});
    function hoofdbladen(){return surfaces.mainPanes()}
    var poort=w.RTGCommandInlogpoort();
    var svg=w.RTGCommandGlyph;

    /* Only session/intake changes rebuild the host. The user chooses apps. */
    function zet(s){if(root&&stand!==s)sloop();stand=s;bouw()}
    function bouw(){if(root||!o.magBestaan())return;root=d.createElement('div');root.id='rtgCommand';root.className='ds-command-workspace';root.dataset.stand=stand;root.innerHTML=w.RTGCommandRomp(svg,function(){zet(stand)});d.body.appendChild(root);d.body.classList.add('rtg-command');if(stand==='open'){var persoonlijkeIngang=root.querySelector('.cmd-lade');if(persoonlijkeIngang){persoonlijkeIngang.setAttribute('data-ds-actie','Persoonlijke werkruimte');persoonlijkeIngang.setAttribute('data-rtg-edge-bar','');}}consoleLaag=w.RTGCommandConsole({root:root,svg:svg,context:o.catalog.context,bestemming:o.bestemming,open:o.open,sluit:sluit,thuis:o.thuis,getPanes:function(){return panes},getActief:function(){return actief}});consoleLaag.bouw();bank=w.RTGCommandBank({root:root,svg:svg,apps:APPS,stand:stand,open:o.open,werelden:o.werelden,systeem:o.systeem,inlog:o.inlog});bank.bouw();if(persoonlijkeIngang&&d.documentElement.hasAttribute('data-ds'))root.appendChild(persoonlijkeIngang);praatLaag=w.RTGCommandPraat({root:root,bestemming:o.bestemming});praatLaag.bouw();if(w.RTGAdaptiefBalk)balkLaag=w.RTGAdaptiefBalk({root:root,werelden:o.werelden,open:o.open,panes:function(){return panes},actief:function(){return actief}});if(stand==='gesloten')poort.naar(root.querySelector('.ds-command-surfaces'));else leeg();balk();if(balkLaag)balkLaag.bouw();
      root.querySelector('.cmd-toevoeg').onclick=function(){var k=root.querySelector('.cmd-kiezer');k.hidden=!k.hidden};
      root.querySelector('[data-cmd=settings]').onclick=function(){consoleLaag.toonBlad(3,true)};
      if(stand!=='gesloten')hervat();
      }
    /* Terug waar je gebleven was: shared/command/geheugen.js. */
    function hervat(){if(w.RTGCommandGeheugen)w.RTGCommandGeheugen.hervat({toon:toon,select:select,aantal:function(){return hoofdbladen().length}})}
    /* Logout destroys both surfaces; ordinary Home preserves the pinned one. */
    function sloop(){if(!root)return;poort.terug();if(bank&&bank.stop)bank.stop();if(praatLaag)praatLaag.stop();if(balkLaag)balkLaag.stop();balkLaag=null;root.remove();root=null;panes=[];actief=-1;surfaces.reset();consoleLaag=null;praatLaag=null;d.body.classList.remove('rtg-command');if(w.RTGAdaptiefBrugSync)w.RTGAdaptiefBrugSync();}

    function openNaast(a,kant){if(!a)return null;var main=hoofdbladen(),gevonden=main.find(function(p){return p.url===a[1]});if(gevonden){select(panes.indexOf(gevonden));return gevonden}if(main.length>=2){var weg=main.find(function(p){return p!==surfaces.main()})||main[0];verwijder(panes.indexOf(weg))}var p=toon(a[1],a[0]);if(p&&kant==='links'&&hoofdbladen().length===2){panes.splice(panes.indexOf(p),1);panes.unshift(p);actief=0;sync()}return p}
    /* toon() gaat ervan uit dat het MAG: de grendel staat in shared/command.js
       en wordt daar een keer gesteld. */
    function toon(url,titel,later,voorEdge){bouw();if(w.RTG_MAGNAAT_URL)url=w.RTG_MAGNAAT_URL(url);if(!root||!url)return null;var main=hoofdbladen();if(!voorEdge)for(var i=0;i<main.length;i++)if(main[i].url===url){select(panes.indexOf(main[i]));return main[i]}
      if(!voorEdge&&main.length>=2)verwijder(panes.indexOf(surfaces.main()||main[0]));var p={url:url,titel:titelVan(url,titel)},el=d.createElement('section');el.className='ds-command-pane';var f=d.createElement('iframe'),wrap=d.createElement('div');wrap.className='ds-command-frame';f.title=p.titel;if(later)f.dataset.commandBron=url;else commandFrameBron(f,url);if(w.RTGMedia)w.RTGMedia.kader(f);wrap.appendChild(f);el.appendChild(wrap);root.querySelector('.ds-command-surfaces').appendChild(el);p.el=el;p.frame=f;panes.push(p);f.addEventListener('load',function(){haakScroll(p);});later||select(panes.length-1);sync();return p}
    function verwijder(i){var p=panes[i];if(!p)return;var huidig=panes[actief];p.el.remove();panes.splice(i,1);actief=panes.indexOf(huidig);if(actief<0)actief=panes.indexOf(surfaces.main());surfaces.select(panes[actief])}
    function sluit(i){var p=panes[i];if(!p)return;var wasEdge=p===surfaces.edge();p.el.classList.add('sluit');setTimeout(function(){var nu=panes.indexOf(p);if(nu<0)return;if(!wasEdge&&p===surfaces.edge()){p.el.classList.remove('sluit');return}verwijder(nu);sync()},220)}
    function laad(p){var f=p&&p.frame;if(f&&!f.src&&f.dataset.commandBron)commandFrameBron(f,f.dataset.commandBron)}
    function select(i){actief=i;surfaces.select(panes[i]);laad(panes[i]);sync();if(consoleLaag)consoleLaag.intro()}
    /* Ging op index, en verwijderen gebeurt pas na de animatie: met twee bladen
       sloot sluit(0) twee keer hetzelfde en bleef het tweede staan. */
