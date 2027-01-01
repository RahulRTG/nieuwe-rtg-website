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
