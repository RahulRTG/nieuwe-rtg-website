// Opent Rahul met de actuele appcontext en herstelt de vorige focus.
  function focusNaOpen(){
    var vertrek=document.activeElement,voor=gevraagd;
    setTimeout(function(){
      var nu=document.activeElement;
      // De gebruiker kan intussen een concept, knop of ander werkblad kiezen.
      // Een late openingsactie mag die keuze en de volgende toetsaanslag niet overnemen.
      if(page.hidden||page.contains(nu)||(nu!==vertrek&&nu!==document.body))return;
      try{input.focus({preventScroll:true})}catch(e){input.focus()}
      // Is er intussen gevraagd, dan staat het antwoord met zijn voorstel in beeld; dat blijft zo.
      if(gevraagd===voor)page.scrollTop=0;
    },120);
  }
  /* De widgets luisteren zelf (interface/world-widget-nodig.js); Rahul kent ze niet. */
  function meld(d){document.dispatchEvent(new CustomEvent('rtg-rahul-onderwerp',{detail:Object.assign({open:!page.hidden,sluit:function(){return open(false)}},d)}))}
  async function open(ja){if(ja)await synchroniseer();page.hidden=!ja;meld({});tab.classList.toggle('actief',ja);if(ja){page.scrollTop=0;vorige=document.querySelector('.rtg-rahul-tab~.actief,.wk-tabs>.actief,.lo-tabs>.actief,.po-tabs>.actief')||vorige;var c=context();page.querySelector('[data-app]').textContent=c.app;page.querySelector('[data-selection]').textContent=c.selectie||c.deel||'Geen selectie gemeten';page.querySelector('[data-context]').textContent='Ik zie '+c.deel+' in '+c.app+'. Ik combineer alleen gegevens waarvoor uw huidige rol toegang heeft.';page.querySelector('[data-greeting]').textContent=c.deel+' staat klaar.';voorstellen(c);if(window.RTGRahulBrengen)RTGRahulBrengen.hier(window,page.querySelector('.rtg-command-chat h1'),function(){return open(false)});if(window.RTGLiveTwin)RTGLiveTwin.context(c);if(!historie.length)voeg('rahul','Vertel het gewenste resultaat; ik toon de stappen, uitzonderingen en beslissingen.');focusNaOpen()}else if(vorige)vorige.classList.add('actief')}
  /* Een vraag draagt de context van het Edge Blikveld. Laadt dat nog (traag
     toestel), dan wacht hij daar hooguit 4 s op: anders ging hij met de
     terugvalcontext weg en wees actueel() het antwoord af zodra het Blikveld er
     was, terwijl er op het scherm niets veranderd was. Zonder Edge meteen. */
  function contextKlaar(){var t0=Date.now();return new Promise(function(ok){(function kijk(){if(window.RTGEdgeBlikveld||window.RTGEdgeRahulzicht||!document.getElementById('rtg-edge-2-loader-js')||Date.now()-t0>4000)return ok();setTimeout(kijk,50)})()})}
  /* Naar de actie zelf (rahul-tab/brengen.js): knoppen onder het antwoord, en bij
     "breng me naar ..." met een plek gaat hij meteen. */
  function plek(lijst,q){var B=window.RTGRahulBrengen;if(!B)return false;var p=(lijst||[]).filter(Boolean);B.knoppen(window,log,p,function(){return open(false)});if(q&&p.length===1&&p[0].zeker&&B.opdracht(q)){open(false).then(function(){B.naar(window,p[0])});return true}return false}
  async function vraag(voorstel){
    if(bezig)return false;
    bezig=true;
    try{
      await synchroniseer();
      await contextKlaar();
      var q=typeof voorstel==='string'?voorstel.trim():input.value.trim();
      if(!q)return false;
      /* Leg het actieve werkstuk vast voordat begin() de vorige presentatie
         intrekt. Zo reist de veilige objectverwijzing mee met deze vraag,
         terwijl een oud concept of voorstel niet uitvoerbaar zichtbaar blijft. */
      var c=JSON.parse(JSON.stringify(context()));
      RTGRahulTabHelpers.begin(page,beslissingen());
      var eigenaar=sessieOwner;
      if(typeof voorstel!=='string')input.value='';
      gevraagd++;voeg('user',q);meld({vraag:q});
      if(window.RTGKompas)RTGKompas.denkt(true);
      voeg('rahul','Context en grenzen controleren…');
      var in_=RTGRahulSession.ingang(window),pad=in_.pad,auth=in_.auth,token=in_.wereld==='member'?auth:'',kantoor=in_.wereld==='office',nee='';
      plek([]);
      try{
        if(!auth)throw new Error('geen sessie');
        /* Op kantoor wijst de server de plek aan, elders de indexen van het huis. */
        var plekken=!kantoor&&window.RTGRahulBrengen?await RTGRahulBrengen.plekken(window,q):[];
        if(sessieOwner!==eigenaar)return true;
        if(plekken.length===1&&plekken[0].zeker&&RTGRahulBrengen.opdracht(q)){historie.pop();voeg('rahul','Ik breng u naar '+plekken[0].label+'. De handeling zelf doet u.');plek(plekken,q);return true}
        if(window.RTGLiveTwin){RTGLiveTwin.context(c);RTGLiveTwin.denkt(true)}
        var r=await fetch(pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify(kantoor?{q:q,context:c,pad:location.pathname}:{q:q,context:c})});
        var d=await r.json();
        await synchroniseer();
        if(sessieOwner!==eigenaar)return true;
        /* Op kantoor zegt een weigering zelf wat er moet gebeuren (inloggen op naam). */
        if(kantoor&&d&&d.error)nee=d.error;
        if(!r.ok||!d||d.error||d.ok===false)throw new Error('Antwoord niet geslaagd');
        historie.pop();
        if(!RTGRahulTabHelpers.actueel(c,voeg)){beslissingen().clear();return true}
        if(window.RTGKompas)RTGKompas.toon(d);
        if(window.RTGLiveTwin)RTGLiveTwin.toon(d,c);
        var st=page.querySelector('[data-ai-state]'),g=window.RTGKompas&&RTGKompas.regel&&RTGKompas.regel(d);
        if(st&&d){var t=g||(d.aiBeschikbaar===false?'Handmatige werkmodus · alles blijft bruikbaar':d.modus==='lokaal'?(d.verwerking==='eigen-netwerk'?'RTG Kompas · lokaal in eigen omgeving':'RTG Kompas · eigen modelserver van RTG'):d.modus==='hybride'?'RTG Kompas · externe uitwijk zichtbaar':d.aiBeschikbaar===true?'AI ondersteund · menselijke autoriteit':'');if(t)st.innerHTML='<i></i>'+t}
        voeg('rahul',(d&&(d.antwoord||d.reply||d.error))||'Ik kon dit nog niet afronden.',window.RTGRahulTabHelpers.noot(d)||(kantoor&&d.let)||void 0);
        plek(kantoor?d.plekken:plekken,q);
        if(token)RTGRahulTabHelpers.werk(d,page,token);
        meld({paden:[].concat(d.goedkeuringen||[],d.gedaan||[]).map(function(x){return x&&x.pad})});
        beslissingen().show(d,auth,!!token,sessieOwner,c);
        if(log.lastElementChild&&log.lastElementChild.scrollIntoView)log.lastElementChild.scrollIntoView({block:'center'});
        if(d&&d.gedaan)document.dispatchEvent(new CustomEvent('rtg-widget-changed',{detail:{alle:true}}));
        if(d&&d.gedaan)page.querySelector('[data-done]').textContent='Laatste opdracht uitgevoerd en vastgelegd';
      }catch(e){
        await synchroniseer();
        if(sessieOwner===eigenaar){historie.pop();voeg('rahul',nee||'Vrije hulp is nu niet bereikbaar. Uw werkblad, navigatie en alle handmatige functies blijven gewoon beschikbaar.')}
      }
      return true;
    }finally{
      if(window.RTGKompas)RTGKompas.denkt(false);
      if(window.RTGLiveTwin)RTGLiveTwin.denkt(false);
      bezig=false;
    }
  }

  tab.onclick=function(){if(window.RTGRahulTabHelpers)open(true)};page.querySelector('.rtg-command-close').onclick=function(){open(false)};page.querySelector('.rtg-mouth').onclick=function(){try{input.focus({preventScroll:true})}catch(e){input.focus()}};page.querySelector('form').onsubmit=function(e){e.preventDefault();vraag()};page.querySelector('[data-approve]').onclick=function(){beslissingen().confirm()};page.querySelector('[data-policy]').onclick=function(){voeg('rahul','Actieve grens: ik mag binnen uw rol lezen, vergelijken en voorbereiden. Betalen, publiceren, toegang wijzigen en definitief toezeggen vereisen afzonderlijk menselijk akkoord.')};
  window.RTGMetgezel=window.RTGMetgezel||{};
  window.RTGMetgezel.rahul=async function(q){
    if(!window.RTGRahulTabHelpers||!window.RTGRahulSession||!window.RTGRahulApproval)return false;
    /* Wie eerst komt, wint. open() leest de sessie (crypto.subtle) en die
       lezingen komen niet gegarandeerd in volgorde terug; zonder deze claim
       kon een tweede gelijktijdige ingang de eerste inhalen. */
    if(q&&(bezig||ingang))return false;
    if(q)ingang=true;
    try{await open(true);return q?await vraag(q):true}catch(e){return false}finally{if(q)ingang=false}
  };
  window.__rahulTabCommand={page:page,context:context,voeg:voeg,stel:function(q){input.value=q;vraag()}};
  window.addEventListener('storage',function(e){if(/^rtg_(member|sup|pda|office)_token$/.test(e.key||''))synchroniseer()});
  laadStijl('/shared/rahul-tab/kompas.js');
  laadStijl('/shared/rahul-tab/workspace.js');
})();
