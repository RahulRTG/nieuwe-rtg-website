// Opent Rahul met de actuele appcontext en herstelt de vorige focus.
  async function open(ja){if(ja)await synchroniseer();page.hidden=!ja;tab.classList.toggle('actief',ja);if(ja){page.scrollTop=0;vorige=document.querySelector('.rtg-rahul-tab~.actief,.wk-tabs>.actief,.lo-tabs>.actief,.po-tabs>.actief')||vorige;var c=context();page.querySelector('[data-app]').textContent=c.app;page.querySelector('[data-selection]').textContent=c.selectie||c.deel||'Geen selectie gemeten';page.querySelector('[data-context]').textContent='Ik zie '+c.deel+' in '+c.app+'. Ik combineer alleen gegevens waarvoor uw huidige rol toegang heeft.';page.querySelector('[data-greeting]').textContent=c.deel+' staat klaar.';voorstellen(c);if(window.RTGLiveTwin)RTGLiveTwin.context(c);if(!historie.length)voeg('rahul','Vertel het gewenste resultaat; ik toon de stappen, uitzonderingen en beslissingen.');setTimeout(function(){if(page.closest('.ds-edgewerk'))return;try{input.focus({preventScroll:true})}catch(e){input.focus()}page.scrollTop=0},120)}else if(vorige)vorige.classList.add('actief')}
  /* Een vraag draagt de context van het Edge Blikveld. Laadt dat nog (traag
     toestel), dan wacht hij daar hooguit 4 s op: anders ging hij met de
     terugvalcontext weg en wees actueel() het antwoord af zodra het Blikveld er
     was, terwijl er op het scherm niets veranderd was. Zonder Edge meteen. */
  function contextKlaar(){var t0=Date.now();return new Promise(function(ok){(function kijk(){if(window.RTGEdgeBlikveld||window.RTGEdgeRahulzicht||!document.getElementById('rtg-edge-2-loader-js')||Date.now()-t0>4000)return ok();setTimeout(kijk,50)})()})}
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
      voeg('user',q);
      /* Navigatie blijft bij de accountgebonden functiegids van de app.
         Ook een onbekende of geweigerde bestemming gaat niet naar een model. */
      if(typeof window.RTGAppDirectoryCommand==='function'){
        var gids=window.RTGAppDirectoryCommand(q);
        if(gids&&gids.handled){voeg('rahul',gids.message||'De RTG-functiegids is geopend.');return true}
      }
      if(window.RTGKompas)RTGKompas.denkt(true);
      voeg('rahul','Context en grenzen controleren…');
      var token='',supplier='';
      try{token=localStorage.getItem('rtg_member_token')||'';supplier=localStorage.getItem('rtg_sup_token')||''}catch(e){}
      var pad=token?'/api/fluister':'/api/supplier/ai',auth=token||supplier;
      try{
        if(!auth)throw new Error('geen sessie');
        if(window.RTGLiveTwin){RTGLiveTwin.context(c);RTGLiveTwin.denkt(true)}
        var r=await fetch(pad,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({q:q,context:c})});
        var d=await r.json();
        await synchroniseer();
        if(sessieOwner!==eigenaar)return true;
        if(!r.ok||!d||d.error||d.ok===false)throw new Error('Antwoord niet geslaagd');
        historie.pop();
        if(!RTGRahulTabHelpers.actueel(c,voeg)){beslissingen().clear();return true}
        if(window.RTGKompas)RTGKompas.toon(d);
        if(window.RTGLiveTwin)RTGLiveTwin.toon(d,c);
        var st=page.querySelector('[data-ai-state]'),g=window.RTGKompas&&RTGKompas.regel&&RTGKompas.regel(d);
        if(st&&d){var t=g||(d.aiBeschikbaar===false?'Handmatige werkmodus · alles blijft bruikbaar':d.modus==='lokaal'?(d.verwerking==='eigen-netwerk'?'RTG Kompas · lokaal in eigen omgeving':'RTG Kompas · eigen modelserver van RTG'):d.modus==='hybride'?'RTG Kompas · externe uitwijk zichtbaar':d.aiBeschikbaar===true?'AI ondersteund · menselijke autoriteit':'');if(t)st.innerHTML='<i></i>'+t}
        voeg('rahul',(d&&(d.antwoord||d.reply||d.error))||'Ik kon dit nog niet afronden.',window.RTGRahulTabHelpers.noot(d));
        if(token)RTGRahulTabHelpers.werk(d,page,token);
        beslissingen().show(d,auth,!!token,sessieOwner,c);
        if(d&&d.gedaan)page.querySelector('[data-done]').textContent='Laatste opdracht uitgevoerd en vastgelegd';
      }catch(e){
        await synchroniseer();
        if(sessieOwner===eigenaar){historie.pop();voeg('rahul','Vrije hulp is nu niet bereikbaar. Uw werkblad, navigatie en alle handmatige functies blijven gewoon beschikbaar.')}
        return false;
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
  /* Hetzelfde levende gesprek in Edge; historie, context en akkoord blijven
     bij deze owner. Er wordt geen transport of beslislogica gekopieerd. */
  window.RTGMetgezel.inEdge=function(host){
    if(!host||!host.isConnected)return false;
    if(page.parentNode!==host){host.appendChild(page);page.classList.add('ds-rahul--edge')}
    page.hidden=false;return true;
  };
  /* De zichtbare Edge kan eerder klaar zijn dan deze dynamisch geladen
     eigenaar. Bewaar de vraag kort, zonder een tweede transport of herhaling. */
  async function gesprekKlaar(){
    for(var i=0;i<80;i++){
      if(window.RTGRahulTabHelpers&&window.RTGRahulSession&&window.RTGRahulApproval)return true;
      await new Promise(function(ok){setTimeout(ok,50)});
    }
    return false;
  }
  /* Alleen een tijdelijke wijzigingswacht; autorisatie blijft bij Session.
     Ook een wissel tijdens laden mag een vraag niet aan een andere actor geven. */
  function ingangSessie(){try{return JSON.stringify(['rtg_member_token','rtg_sup_token','rtg_pda_token','rtg_office_token'].map(function(k){return localStorage.getItem(k)||''}))}catch(e){return null}}
  window.RTGMetgezel.rahul=async function(q){
    /* Wie eerst komt, wint. open() leest de sessie (crypto.subtle) en die
       lezingen komen niet gegarandeerd in volgorde terug; zonder deze claim
       kon een tweede gelijktijdige ingang de eerste inhalen. */
    if(q&&(bezig||ingang))return false;
    if(q)ingang=true;
    var gestart=ingangSessie();
    try{if(!await gesprekKlaar()||gestart===null||gestart!==ingangSessie())return false;await open(true);return q?await vraag(q):true}catch(e){return false}finally{if(q)ingang=false}
  };
  window.__rahulTabCommand={page:page,context:context,voeg:voeg,stel:function(q){input.value=q;vraag()}};
  window.addEventListener('storage',function(e){if(/^rtg_(member|sup|pda|office)_token$/.test(e.key||''))synchroniseer()});
  laadStijl('/shared/rahul-tab/kompas.js');
  laadStijl('/shared/rahul-tab/workspace.js');
})();
