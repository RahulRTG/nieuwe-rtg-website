// Initialiseert de gedeelde Rahul-tab voor contextuele ondersteuning.
(function(){
  'use strict';
  if(window.__rahulTabStandaard)return;
  window.__rahulTabStandaard=true;

  function laadStijl(src){var script=document.createElement('script');script.src=src;script.async=false;document.head.appendChild(script)}
  laadStijl('/shared/rahul-tab/style-base.js');
  laadStijl('/shared/edge/taakbeeld.js');
  laadStijl('/shared/edge/conceptwerk.js');
  laadStijl('/shared/rahul-tab/session.js');
  laadStijl('/shared/rahul-tab/approval.js');
  laadStijl('/shared/rahul-tab/helpers.js');

  var selectors='.wk-tabs,.rv-tabs>div,.lo-tabs,.pn-tabs,.pn-top>div,.po-tabs,.ir-tabs,.ir-shell>main>header>div,.cmd-tabs,[data-tabs],[role="tablist"],main>header>div,.topbar,.appbar,body>header,.wd-page>header'.split(','),host=null;
  for(var i=0;i<selectors.length&&!host;i++)host=document.querySelector(selectors[i]);
  if(!host||document.getElementById('wkRahulTab')||host.querySelector('.rtg-rahul-tab'))return;

  var tab=document.createElement('button');tab.type='button';tab.className='rtg-rahul-tab ds-rahul-tab';tab.innerHTML='Rahul<small>KOMPAS</small>';host.appendChild(tab);
  if(document.querySelector('html[data-ds]')){
    /* De DS-Edge vervangt alleen de zichtbare ingang. Deze gedragshaak blijft
       eigenaar van context, historie en uitvoering en declareert daarom
       expliciet dat hij ook verborgen in de universele actielijst hoort. */
    tab.dataset.dsActie='Rahul openen';tab.setAttribute('data-rtg-edge-bar','');
  }
  var page=document.createElement('section');page.className='rtg-rahul-page ds-rahul';page.hidden=true;page.setAttribute('aria-label','Rahul Command Workspace');
  page.innerHTML='<header class="rtg-command-head"><button class="rtg-mouth" type="button" aria-label="Praat met Rahul">◡</button><span><b>Rahul</b><small>RTG KOMPAS · LOCAL-FIRST</small></span><span class="rtg-command-state" data-ai-state><i></i>Nog geen actuele route gecontroleerd</span><button class="rtg-command-close" type="button" aria-label="Terug naar werkblad">↙</button></header><div class="rtg-command-grid"><section class="rtg-command-context"><span class="rtg-command-ey">LIVE CONTEXT</span><h2 data-greeting>Uw werkruimte is begrepen.</h2><p class="rtg-command-lead" data-context></p><div class="rtg-command-fact"><span>ACTIEVE OMGEVING</span><b data-app></b><small data-selection>Geen selectie gemeten</small></div><div class="rtg-command-rule"><i></i><span>Rahul bereidt voor. Geld, publicatie, toegang en definitieve toezegging vragen menselijk akkoord.</span></div></section><section class="rtg-command-chat"><span class="rtg-command-ey">COMMAND CONVERSATION</span><h1>Van bedoeling<br>naar resultaat.</h1><div class="rtg-command-suggest"></div><div class="rtg-command-log" role="log" aria-live="polite"></div><form class="rtg-command-form"><input aria-label="Vraag Rahul" placeholder="Beschrijf het resultaat dat u wilt…" maxlength="500"><button type="submit" aria-label="Verstuur naar Rahul">→</button></form></section><section class="rtg-command-decisions"><span class="rtg-command-ey">DECISION INBOX</span><h2>Alleen wat u nodig heeft.</h2><div class="rtg-decision"><i>✓</i><p><b>Automatisch uitgevoerd</b><small data-done>Geen uitvoering in deze sessie</small></p><em>LOGBOEK</em></div><div class="rtg-decision"><i>→</i><p><b>Ter controle</b><small>Context en voorstel worden eerst zichtbaar</small></p><em>VEILIG</em></div><div class="rtg-decision"><i>!</i><p><b>Uw beslissing</b><small data-approval>Geen open voorstel</small><button type="button" data-approve hidden>Controleer en bevestig</button></p><em>MENS</em></div><div class="rtg-automation"><header><span>AUTONOMOUS OPERATIONS</span><em>VOORBEREIDEN</em></header><p>Rahul mag binnen uw rol zoeken, vergelijken en voorbereiden. Onomkeerbare stappen blijven geblokkeerd.</p><button type="button" data-policy>Bekijk grenzen</button></div></section></div>';
  document.body.appendChild(page);
  window.__rahulTabDialoog={tab:tab,page:page};
  laadStijl('/shared/rahul-tab/dialog.js');
  laadStijl('/shared/rahul-tab/inkt.js');


  var input=page.querySelector('input'),log=page.querySelector('.rtg-command-log'),suggest=page.querySelector('.rtg-command-suggest');
  var vorige=null, bezig=false, ingang=false, historie=[],sessieStore=null,sessieOwner='',approval=null;
  function tekst(s){return window.RTGRahulTabHelpers.tekst(s)}
  function context(){return window.RTGRahulTabHelpers.context()}
  function voorstellen(c){var s=window.RTGRahulTabHelpers.suggesties(c);suggest.innerHTML=s.map(function(x){return'<button type="button">'+tekst(x)+'</button>'}).join('');suggest.querySelectorAll('button').forEach(function(b){b.onclick=function(){input.value=b.textContent;vraag()}})}
  function render(bewaar){log.innerHTML=historie.map(window.RTGRahulTabHelpers.bericht).join('');log.scrollTop=log.scrollHeight;if(bewaar!==false&&sessieStore&&sessieOwner)sessieStore.write(sessieOwner,historie)}
  function voeg(rol,waarde,noot){historie.push({rol:rol,tekst:waarde,noot:noot||void 0});historie=historie.slice(-12);render()}
  function beslissingen(){return approval||(approval=RTGRahulApproval.create({win:window,page:page,sync:synchroniseer,owner:function(){return sessieOwner},add:voeg}))}
  async function synchroniseer(){if(!window.RTGRahulSession)return false;if(!sessieStore)sessieStore=RTGRahulSession.create(window);var s=await sessieStore.read();if(s.owner!==sessieOwner){if(sessieOwner)RTGRahulTabHelpers.wis(page);sessieOwner=s.owner;historie=s.history;if(approval)approval.clear();render(false)}return!!s.owner}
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
