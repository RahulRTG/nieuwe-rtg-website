/* Public demo bridge. No guest credentials, call signalling or simulated AI.
   /api/ai is the existing conversational (non-executing) member route. */
(function (w,d) {
 'use strict';
 d.addEventListener('DOMContentLoaded',function () {
  var host=d.querySelector('[data-story-demo] .ds-reisproef:not(.ds-reisproef__sheet)');
  if(!host)return;
  var panel=d.createElement('section');panel.className='ds-reisproef__conversation';
  panel.setAttribute('aria-label','Rahul en videobellen');
  panel.innerHTML='<h3>Een gesprek maakt het persoonlijk.</h3><p>Vrij vragen stellen aan Rahul, of verder praten met een contact in de app.</p><div class="ds-reisproef__body"><section><h4>Vrij in gesprek met Rahul</h4><p>Dit gesprek gebruikt uw ledenlogin en de echte Rahul-antwoordroute. Er wordt niets geboekt of uitgevoerd. Uw oefenreis wordt niet automatisch meegestuurd.</p><div data-chat role="log" aria-label="Gesprek met Rahul" aria-live="polite"></div><form class="ds-reisproef__form"><label>Uw vraag aan Rahul<textarea name="question" required maxlength="2000" rows="3" placeholder="Wat maakt een rustige reis voor mij mogelijk?"></textarea></label><button type="submit">Vraag aan Rahul</button></form><p data-chat-status role="status"></p><button type="button" data-clear>Wis dit lokale gesprek</button><p><a data-login>Open de beveiligde app</a></p></section><section><h4>Van dichtbij, waar u ook bent.</h4><p>Controleer eerst uw camera en microfoon. Deze preview blijft op dit apparaat: er is geen gesprekspartner, opname of verzending.</p><video data-preview autoplay muted playsinline aria-label="Uw lokale camerapreview" hidden></video><div class="ds-reisproef__actions"><button type="button" data-camera>Test camera en microfoon</button><button type="button" data-mute hidden aria-pressed="false">Microfoon uit</button><button type="button" data-stop hidden>Stop de test</button></div><p data-video-status role="status">Camera en microfoon staan uit.</p><p><a data-call>Open Berichten om te videobellen ↗</a></p><p>In de app: meld u aan, kies een verbonden contact en druk op videobellen. Alleen uw eigen klik start de oproep; de ander moet opnemen. Er wordt hier niemand gebeld.</p></section></div>';
  // Shared by all four world walkthroughs; keep one conversation/media owner.
  panel.querySelector('.ds-reisproef__body > section:first-child > p').textContent='Dit gesprek gebruikt uw ledenlogin en de echte Rahul-antwoordroute. Er wordt niets geboekt of uitgevoerd. Uw oefengegevens worden niet automatisch meegestuurd.';
  panel.querySelector('textarea').placeholder='Waar kan Rahul mij bij helpen?';
  host.append(panel);
  // On the marketing domain the app has a separate session. Never copy tokens
  // across origins or put conversation content in a URL.
  var local=w.location.hostname==='localhost'||w.location.hostname==='127.0.0.1';
  panel.querySelector('[data-login]').href='https://app.rahultravelgroup.com/apps/app.html';
  panel.querySelector('[data-call]').href='https://app.rahultravelgroup.com/apps/comm.html';
  if(local){panel.querySelector('[data-login]').href='/apps/app.html';panel.querySelector('[data-call]').href='/apps/comm.html';}
  var form=panel.querySelector('form'),chat=panel.querySelector('[data-chat]'),status=panel.querySelector('[data-chat-status]');
  var history=[],pending=null,revision=0,owner='';
  function token(){try{return w.localStorage.getItem('rtg_member_token')||'';}catch(e){return '';}}
  function line(who,text){var p=d.createElement('p'),strong=d.createElement('strong');strong.textContent=who+' · ';p.append(strong,d.createTextNode(text));chat.append(p);}
  function clear(){revision++;if(pending)pending.abort();pending=null;history=[];chat.replaceChildren();form.reset();form.querySelector('button').disabled=false;status.textContent='Het lokale gesprek is gewist. Dit verwijdert geen eventuele serverregistraties.';owner=token();}
  panel.querySelector('[data-clear]').onclick=clear;
  form.onsubmit=async function(e){
   e.preventDefault();if(pending)return;
   var auth=token(),draft=form.elements.question.value,q=draft.trim();
   if(!q)return;
   if(!auth){status.textContent='Meld u eerst aan in de beveiligde app om vrij met Rahul te praten. Uw vraag is niet verstuurd.';return;}
   if(owner!==auth){history=[];chat.replaceChildren();owner=auth;revision++;}
   var own=revision,request=new AbortController();pending=request;form.querySelector('button').disabled=true;
   var messages=history.concat([{role:'user',content:q}]).slice(-12);
   status.textContent='Rahul raadplegen…';
   var timeout=w.setTimeout(function(){request.abort();},45000);
   try{
    var response=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+auth},body:JSON.stringify({messages:messages}),signal:request.signal});
    if(own!==revision||token()!==auth)return;
    if(response.status===401||response.status===403){status.textContent='Uw sessie geeft geen toegang. Meld u aan in de app; uw vraag blijft hier staan.';return;}
    if(!response.ok)throw new Error('unavailable');
    var answer=await response.json();
    if(own!==revision||token()!==auth)return;
    if(typeof answer.reply!=='string'||!answer.reply.trim())throw new Error('empty');
    history=messages.concat([{role:'assistant',content:answer.reply}]).slice(-12);
    line('U',q);line('Rahul',answer.reply);if(form.elements.question.value===draft)form.reset();
    status.textContent=answer.ai===true?'Antwoord via de echte AI-route · geen handelingen uitgevoerd.':'Handmatige werkmodus · regelgestuurd antwoord, geen vrij AI-model beschikbaar.';
   }catch(error){if(own===revision)status.textContent='Rahul is nu niet bereikbaar. Uw vraag blijft staan; er is niet automatisch opnieuw verstuurd.';}
   finally{w.clearTimeout(timeout);if(pending===request){pending=null;form.querySelector('button').disabled=false;}}
  };
  w.addEventListener('storage',function(e){if(e.key==='rtg_member_token'||e.key===null)clear();});
  w.addEventListener('focus',function(){if(owner&&owner!==token())clear();});
  var video=panel.querySelector('video'),camera=panel.querySelector('[data-camera]'),stop=panel.querySelector('[data-stop]'),mute=panel.querySelector('[data-mute]'),videoStatus=panel.querySelector('[data-video-status]');
  var stream=null,mediaRevision=0;
  function stopMedia(){mediaRevision++;if(stream)stream.getTracks().forEach(function(t){t.stop();});stream=null;video.srcObject=null;video.hidden=true;stop.hidden=true;mute.hidden=true;mute.setAttribute('aria-pressed','false');mute.textContent='Microfoon uit';camera.disabled=false;videoStatus.textContent='Camera en microfoon staan uit.';}
  stop.onclick=stopMedia;
  mute.onclick=function(){if(!stream)return;var off=mute.getAttribute('aria-pressed')!=='true';stream.getAudioTracks().forEach(function(t){t.enabled=!off;});mute.setAttribute('aria-pressed',String(off));mute.textContent=off?'Microfoon aan':'Microfoon uit';videoStatus.textContent=off?'Lokale preview · microfoon gedempt. Niemand verbonden.':'Lokale preview · microfoon actief, niet afgespeeld of verzonden. Niemand verbonden.';};
  camera.onclick=async function(){
   if(!w.RTGMedia){videoStatus.textContent='Deze browser biedt hier geen cameratoegang. Gebruik de app via HTTPS of ga verder via tekst.';return;}
   var own=++mediaRevision;camera.disabled=true;stop.hidden=false;videoStatus.textContent='Uw toestemming voor camera en microfoon wordt gevraagd…';
   try{
    var acquired=await w.RTGMedia.vraag({video:true,audio:true},{stil:true});
    if(own!==mediaRevision){acquired.getTracks().forEach(function(t){t.stop();});return;}
    stream=acquired;video.srcObject=stream;video.hidden=false;mute.hidden=false;
    videoStatus.textContent='Lokale preview · camera en microfoon actief. Niemand verbonden; geen opname of verzending.';
   }catch(error){if(own===mediaRevision){stopMedia();videoStatus.textContent=error.rtg&&['geweigerd','geweigerdInKader'].includes(error.rtg.code)?'Toegang geweigerd. U kunt browsertoestemming aanpassen of verdergaan via tekst.':'Camera of microfoon niet beschikbaar. Controleer uw apparaat of ga verder via tekst.';}}
  };
  d.addEventListener('visibilitychange',function(){if(d.hidden)stopMedia();});
  w.addEventListener('pagehide',function(){stopMedia();clear();});
  host.querySelector('[data-reset]').addEventListener('click',function(){stopMedia();clear();});
 });
})(window,document);
