/* De gebouwde detailreferentie. Alleen presentatie van het bestaande reisboek.
   Eigen reis en TravelOS-reis worden nooit stilzwijgend tot één reis gemengd. */
(function (w, d) {
 'use strict';
 const icoon = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'+p+'</svg>';
 const I = {
  datum: icoon('<path d="M4 5h16v16H4zM8 3v4m8-4v4M4 10h16"/>'),
  plek: icoon('<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>'),
  verblijf: icoon('<path d="M3 19V6m18 13V9H3m0 7h18M7 9V5h6v4"/>'),
  route: icoon('<path d="m3 17 18-12-8 16-2-8-8-2 18-6"/>'),
  document: icoon('<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>'),
  pijl: icoon('<path d="m9 6 6 6-6 6"/>')
 };
 function render(c) {
  const boek = c.actieveBoekreis(), reis = boek ? null : c.actieveReis(), r = boek || reis;
  if (!r) return false;
  const e = c.esc, lijn = c.tijdlijn(reis,boek), volgend = c.volgende(lijn);
  const venster=r.venster||r, formaat=new Intl.DateTimeFormat(d.documentElement.lang||'nl',{day:'numeric',month:'short',year:'numeric'});
  const bereik=/^\d{4}-\d{2}-\d{2}$/.test(venster.van||'')&&/^\d{4}-\d{2}-\d{2}$/.test(venster.tot||'')&&venster.tot>=venster.van ? formaat.formatRange(new Date(venster.van+'T12:00:00'),new Date(venster.tot+'T12:00:00')) : c.periode(venster);
  const beheer = boek ? 'data-open-reis="'+e(boek.id)+'"' : 'data-beheer';
  const knop = '<button class="ds-knop ds-knop--stil" type="button" '+beheer+' data-ds-actie="Reis bewerken" data-hoofdactie>Reis bewerken</button>';
  c.$('#rbHandelingen').innerHTML = knop+'<button class="ds-knop ds-knop--stil" type="button" data-beheer>Reizen beheren</button>';
  c.$('#rbBeeld').hidden = false;
  const antibes = /\bantibes\b/i.test(r.bestemming||'');
  c.$('#rbBeeld').innerHTML = antibes ? '<img class="ds-detail__beeld" src="/images/bestemmingen/antibes-port-vauban.jpg" alt="Port Vauban en de oude stad Antibes, gezien vanaf Fort Carré" width="1280" height="369"><figcaption>Antibes · <a href="https://commons.wikimedia.org/wiki/File:Antibes_Port_Vauban_01.jpg">Spike</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></figcaption>' : '<img class="ds-detail__beeld" src="/images/world-homes/living-coast.webp" alt="" width="1536" height="1024"><figcaption>Sfeerbeeld · RTG</figcaption>';
  function metadata(x) { if(x.soort==='verblijf')return x.sub||'Inchecken';if(x.soort==='programma')return 'Dagprogramma';return [x.tijd || (x.soort==='verblijf'?'Inchecken':x.soort==='programma'?'Dagprogramma':'Tijd nog niet ingevuld'),x.sub].filter(Boolean).join(' · '); }
  const moment = volgend ? '<section class="ds-reisdetail__volgend" aria-labelledby="rbVolgend"><div><p id="rbVolgend">Uw volgende reismoment</p><p class="ds-reisdetail__wanneer">'+e(volgend.datum?c.korteDatum(volgend.datum):'Datum nog niet ingevuld')+(volgend.tijd?' · <strong>'+e(volgend.tijd)+'</strong>':'')+'</p><h2>'+e(volgend.titel)+'</h2><p>'+e(volgend.sub||'Uit uw reisboek')+'</p></div><a href="#rbProgramma" aria-label="Bekijk dit moment in uw reisprogramma">'+I.pijl+'</a></section>' : '<p class="ds-reisdetail__leeg">Geen volgend reismoment gepland. Uw reisprogramma blijft hieronder beschikbaar.</p>';
  function rij(x) {
   const dag = /^\d{4}-\d{2}-\d{2}$/.test(x.datum) ? new Date(x.datum+'T12:00:00') : null;
   const taal = d.documentElement.lang || 'nl';
   const datum = dag ? '<strong>'+dag.getDate()+'</strong><span>'+dag.toLocaleDateString(taal,{month:'short'})+'</span>' : '<span>Datum</span><strong>?</strong>';
   const inhoud = '<span class="ds-reisdetail__datum">'+datum+'</span><span class="ds-reisdetail__moment"><span>'+e(metadata(x))+'</span><strong>'+e(x.titel)+'</strong></span>'+(x.link?I.pijl:'');
   return '<li'+(x===volgend?' aria-current="step"':'')+'>'+(x.link?'<a class="ds-reisdetail__rij" href="'+e(x.link)+'">'+inhoud+'</a>':'<div class="ds-reisdetail__rij">'+inhoud+'</div>')+'</li>';
  }
  function detail(ico,titel,sub,actie) {
   return '<li>'+(actie?'<button type="button" '+actie+'>':'<div>')+I[ico]+'<span><strong>'+e(titel)+'</strong><small>'+e(sub)+'</small></span>'+(actie?I.pijl+'</button>':'</div>')+'</li>';
  }
  const verblijven = boek ? (boek.verblijven||[]) : ((reis.onderdelen||[]).filter(o=>o.soort==='verblijf'));
  const route = boek ? (boek.legs||[]) : ((reis.onderdelen||[]).filter(o=>o.soort==='vlucht'));
  const details = verblijven.map(x=>detail('verblijf',x.naam||x.titel||'Verblijf',[x.plaats,x.in?c.korteDatum(x.in):''].filter(Boolean).join(' · ')||'Zelf toegevoegd',beheer)).join('')+route.map(x=>detail('route',[x.van,x.naar].filter(Boolean).join(' → ')||x.titel||'Reisroute',[x.vervoer,x.datum?c.korteDatum(x.datum):''].filter(Boolean).join(' · ')||x.status||'Uit TravelOS',beheer)).join('');
  const docs = boek ? boek.documenten||[] : [];
  c.$('#inhoud').innerHTML = moment+'<div class="ds-reisdetail__raster"><section class="ds-reisdetail__programma ds-kaart" aria-labelledby="rbProgramma"><div class="ds-reisdetail__sectiekop"><div><h2 id="rbProgramma" tabindex="-1">Uw reisprogramma</h2><p class="ds-reisdetail__bereik">'+e(bereik)+'</p></div><button class="ds-knop ds-knop--stil" type="button" '+beheer+' data-beheer-focus="programma" aria-label="Activiteit toevoegen">+</button></div>'+(lijn.length?'<ol class="ds-reisdetail__lijst">'+lijn.map(rij).join('')+'</ol>':'<p class="ds-reisdetail__leeg">Uw reis staat in het boek. Voeg de eerste verplaatsing, het verblijf of een reismoment toe.</p>')+'</section><aside class="ds-reisdetail__zij" aria-label="Bij deze reis"><section class="ds-reisdetail__paneel"><h2>Reisdetails</h2><ul>'+(details||detail('plek',r.bestemming||'Bestemming nog niet ingevuld',c.periode(r.venster||r),beheer))+'</ul>'+(boek?'<p class="ds-reisdetail__bron">Uit uw eigen reisboek · geen boekingsbevestiging</p>':'')+'</section><section class="ds-reisdetail__paneel"><h2>Documenten</h2><ul>'+(docs.length?docs.map(x=>detail('document',x.soort||'Document',x.geldigTot?'Geldig tot '+c.korteDatum(x.geldigTot):'Geldigheid niet ingevuld','data-reis-documenten')).join(''):'<li><button type="button" '+beheer+'>'+I.document+'<span><strong>Document toevoegen</strong><small>Nog geen documenten opgenomen</small></span>'+I.pijl+'</button></li>')+'</ul></section><section class="ds-reisdetail__hulp"><span class="ds-reisdetail__monogram" aria-hidden="true">R</span><div><h2>Even samen kijken.</h2><p>Open Rahul naast uw reis. U kiest wat u deelt.</p><button class="ds-knop ds-knop--stil" type="button" data-reis-rahul>Open Rahul '+I.pijl+'</button></div></section></aside></div>';
  c.$$('#inhoud [data-reis-documenten]').forEach(b=>b.addEventListener('click',()=>c.$('[data-rb-tabknop="documenten"]').click()));
  c.$('[data-reis-rahul]').addEventListener('click',()=>{
   if (!w.RTGDs || !w.RTGDs.edgePresentatie.open) return;
   w.RTGDs.edgePresentatie.open(w.innerWidth>=1120?'paneel':'werkruimte');
   const mobiel=d.querySelector('[aria-label="Toon Rahul & contacten"]');if(w.innerWidth<1120&&mobiel)mobiel.click();
   const context=d.querySelector('.ds-edgewereld__context');if(context)context.open=true;
  });
  c.bindBeheer();
  return true;
 }
 if(w.RTGUitvoer)w.RTGUitvoer.mount(d.getElementById('rbUitvoer'),d.body);
 const tabs=[...d.querySelectorAll('[data-rb-tabknop]')];
 tabs.forEach((b,i)=>{
  b.id='rbTab-'+b.dataset.rbTabknop;b.setAttribute('aria-controls','inhoud');
  b.addEventListener('keydown',ev=>{let n=i;const rtl=d.documentElement.dir==='rtl';
   if(ev.key==='ArrowRight')n=(i+(rtl?-1:1)+tabs.length)%tabs.length;
   else if(ev.key==='ArrowLeft')n=(i+(rtl?1:-1)+tabs.length)%tabs.length;
   else if(ev.key==='Home')n=0;else if(ev.key==='End')n=tabs.length-1;else return;
   ev.preventDefault();tabs[n].click();tabs[n].focus();
  });
 });
 d.querySelector('.ds-reisdetail__opties').addEventListener('keydown',ev=>{if(ev.key==='Escape'){ev.stopPropagation();ev.currentTarget.open=false;ev.currentTarget.querySelector('summary').focus();}});
 w.RTGReisboekDetail={render};
})(window,document);
