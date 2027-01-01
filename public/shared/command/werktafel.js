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
    function sluitAlles(){hoofdbladen().forEach(function(p){var i=panes.indexOf(p);if(i>=0)sluit(i)})}
    function wis(){hoofdbladen().forEach(function(p){verwijder(panes.indexOf(p))});actief=-1}
    /* Empty main surface is independent of a still-running Edge document. */
    function leeg(){var vak=root.querySelector('.ds-command-surfaces');if(vak.querySelector('.cmd-leeg'))return;
      if(typeof w.RTGCommandBeginscherm==='function')w.RTGCommandBeginscherm(vak,{werelden:o.werelden,open:o.open,
        praat:function(){if(praatLaag)praatLaag.open()}});
      else{var fout=d.createElement('p');fout.className='cmd-leegreden';fout.textContent='De werkruimte kon niet volledig worden geladen. Vernieuw dit scherm.';vak.appendChild(fout)}}
    /* Op telefoon is dit de enige schilbalk; Adaptief vult de handelingen. */
    function balk(){
      var rij=root.querySelector('.cmd-balkbladen'),kruis=root.querySelector('.cmd-balksluit');
      if(!rij)return;
      rij.textContent='';
      hoofdbladen().forEach(function(p){var i=panes.indexOf(p);
        var b=d.createElement('button');
        b.className='cmd-balkblad'+(i===actief?' actief':'');
        b.setAttribute('role','tab');b.setAttribute('aria-selected',i===actief?'true':'false');
        b.textContent=p.titel;
        b.onclick=function(){select(i)};
        rij.appendChild(b);
      });
      kruis.hidden=!hoofdbladen().length;
      kruis.onclick=function(){sluit(panes.indexOf(surfaces.main()))};
      // de contextzone hertekent zichzelf; hier staat alleen WANNEER
      if(balkLaag)balkLaag.sync();
    }
    function sync(){if(!root)return;root.dataset.bladen=hoofdbladen().length;var tabs=root.querySelector('.ds-command-tabs');tabs.textContent='';
      /* Persist only existing main navigation, never private Edge form state. */
      if(stand!=='gesloten'&&w.RTGCommandGeheugen)w.RTGCommandGeheugen.schrijf(hoofdbladen(),hoofdbladen().indexOf(surfaces.main()));
      panes.forEach(function(p,i){p.el.classList.toggle('actief',i===actief)});
      surfaces.sync();
      if(!hoofdbladen().length){balk();if(stand!=='gesloten')leeg();verdeler();if(w.RTGAdaptiefBrugSync)w.RTGAdaptiefBrugSync();return}
      balk();
      var oudLeeg=root.querySelector('.cmd-leeg');if(oudLeeg)oudLeeg.remove();hoofdbladen().forEach(function(p){var i=panes.indexOf(p),b=d.createElement('button');b.className='ds-command-tab'+(p===surfaces.main()?' actief':'');b.setAttribute('role','tab');b.innerHTML='<span></span><i aria-label="Sluiten">×</i>';b.firstChild.textContent=p.titel;b.onclick=function(e){if(e.target.tagName==='I')sluit(i);else select(i)};tabs.appendChild(b)});if(w.RTGAdaptiefBrugSync)w.RTGAdaptiefBrugSync();verdeler();root.querySelectorAll('.cmd-nav button[data-url]').forEach(function(b){b.classList.toggle('actief',panes[actief]&&panes[actief].url===b.dataset.url)});if(consoleLaag)consoleLaag.intro()}
    /* De scheiding hoort bij TWEE bladen naast elkaar: een brede-schermvorm. Op
       een telefoon staat er een blad in beeld, dus valt er niets te verdelen.
       De inline `flex` van het slepen gaat hier ook weg, anders draagt een blad
       zijn desktopbreedte mee naar een smal venster. */
    function verdeler(){var breed=o.breed();if(breed)hoofdbladen().forEach(laad);w.RTGCommandVerdeler(root.querySelector('.ds-command-surfaces'),hoofdbladen(),breed);
      panes.forEach(function(p){if(p.haak&&p.haak.vorm)p.haak.vorm(breed)})}
    function vervang(p,url){var oud=p.frame,f=d.createElement('iframe');f.title=p.titel;commandFrameBron(f,url);if(w.RTGMedia)w.RTGMedia.kader(f);p.frame=f;p.haak=null;oud.replaceWith(f);f.addEventListener('load',function(){haakScroll(p)})}
    // App-shell blijft host: kale Home opent Second Screen, een deep-link de host.
    function neemHome(p,home){if(!p||!home)return false;if(home.diep){window.location.assign(home.url.href);return true}
      var terug=p.url;o.open(home.url.href,p.titel);try{if(!o.thuisAdres(p.frame.contentWindow.location.href))return true}catch(e){}
      if(terug&&!o.thuisAdres(terug)){vervang(p,terug);return true}
      var i=panes.indexOf(p);if(i>=0)verwijder(i);sync();return true}
    function thuisUitKind(bron,url){var home=o.thuisAdres(url),p=panes.find(function(x){return x.frame.contentWindow===bron});return neemHome(p,home)}
    function haakScroll(p){var home=null;try{home=o.thuisAdres(p.frame.contentWindow.location.href)}catch(e){}
      if(neemHome(p,home))return;
      if(w.RTGCommandBladhaak)p.haak=w.RTGCommandBladhaak(p,klein,o.breed(),sync,function(){if(panes[actief]!==p)select(panes.indexOf(p))});sync()}
    function klein(){if(consoleLaag)consoleLaag.klein()}

    /* De bank opnieuw vullen wanneer werelden of passen veranderen. */
    function werelden(){if(bank)bank.vul();if(root)sync()}
    /* Rahul roepen bouwt zo nodig eerst de werktafel. */
    function praat(){bouw();if(praatLaag)praatLaag.open()}
    return{zet:zet,toon:toon,sluitAlles:sluitAlles,openNaast:openNaast,sluit:sluit,select:select,sync:sync,sloop:sloop,wis:wis,werelden:werelden,praat:praat,thuisUitKind:thuisUitKind,stand:function(){return stand},
      surfaces:surfaces,staat:function(){return{root:root,panes:panes,actief:actief}}};
  };
})(window,document);

function commandFrameBron(commandKader,commandBron){
 if (!(commandKader instanceof HTMLIFrameElement)) return;
 commandKader.src=commandBron;
}
