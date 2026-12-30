(function(w){
'use strict';
/* Het beheerblad van het Reisboek (Taak, in een dialoog): een reis vastleggen
   en daarin de route, verblijven, documenten en het programma bijhouden. Dit
   is wat het lid zelf vastlegt, geen reservering bij een vervoerder of hotel. */
function maak(c){
  let actief='',beurt=0;
  const huidig=t=>t.beurt===beurt&&t.id===actief&&c.$('#rbBeheer').open;
  function invoer(){return Object.fromEntries([...c.$('#rbBeheerInhoud').querySelectorAll('form[data-lijst]')].map(f=>[f.dataset.lijst,Object.fromEntries(new FormData(f))]));}
  function herstel(waarden){c.$('#rbBeheerInhoud').querySelectorAll('form[data-lijst]').forEach(f=>{for(const n of f.querySelectorAll('input[name]'))if(waarden[f.dataset.lijst]&&Object.hasOwn(waarden[f.dataset.lijst],n.name))n.value=waarden[f.dataset.lijst][n.name]});}
  const veld=(label,naam,extra)=>'<label class="ds-veldlabel">'+label+'<input class="ds-invoer" name="'+naam+'"'+(extra||'')+'></label>';
  const groep=inhoud=>'<div class="ds-veldgroep">'+inhoud+'</div>';
  const opslaan=tekst=>'<div><button class="ds-knop ds-knop--primair" type="submit">'+tekst+'</button></div>';
  function lijst(items,soort){return items.length?'<ul class="ds-lijst">'+items.map(x=>'<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">'+c.esc(soort==='legs'?[x.van,x.naar].filter(Boolean).join(' → '):soort==='verblijven'?x.naam:soort==='documenten'?x.soort:x.tekst)+'</span><span class="ds-lijst__tekst">'+c.esc(soort==='legs'?[x.datum,x.tijd,x.vervoer].filter(Boolean).join(' · '):soort==='verblijven'?[x.plaats,x.in,x.uit].filter(Boolean).join(' · '):soort==='documenten'?(x.geldigTot?'Geldig tot '+c.datum(x.geldigTot):'Geen geldigheid ingevuld'):c.datum(x.datum))+'</span></span><button class="ds-knop ds-knop--stil ds-knop--klein" type="button" data-item-weg="'+c.esc(x.id)+'" data-lijst="'+c.esc(soort)+'" aria-label="Verwijderen">×</button></li>').join('')+'</ul>':'<p class="ds-meta">Nog niets toegevoegd.</p>'}
  function blok(titel,soort,items,velden){return'<form class="ds-velden" data-lijst="'+soort+'"><h3 class="ds-kaart__titel">'+titel+'</h3>'+lijst(items||[],soort)+velden+opslaan('+ Toevoegen')+'</form>'}
  function nieuw(vak){
    vak.innerHTML='<form class="ds-velden" id="nieuweReis"><h3 class="ds-kaart__titel">Nieuwe reis</h3>'+veld('Naam','naam',' required maxlength="80" placeholder="Bijv. Ibiza in september"')+groep(veld('Bestemming','bestemming',' maxlength="80"')+veld('Van','van',' type="date"')+veld('Tot','tot',' type="date"'))+opslaan('In mijn reisboek')+'</form><div class="ds-velden"><h3 class="ds-kaart__titel">Uw reizen</h3>'+((c.boek().reizen||[]).map(x=>'<button class="ds-veld" type="button" data-beheer-reis="'+c.esc(x.id)+'"><span></span><span><span class="ds-veld__label">'+c.esc(x.naam)+'</span><span class="ds-veld__waarde">'+c.esc([x.bestemming,c.periode(x)].filter(Boolean).join(' · ')||'Open het draaiboek')+'</span></span><svg class="ds-veld__pijl" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>').join('')||'<p class="ds-meta">Nog geen reizen.</p>')+'</div>';
    vak.querySelector('#nieuweReis').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget),knop=e.currentTarget.querySelector('button');knop.disabled=true;try{const d=await c.api('/api/member/rechterhand/reis/zet',{naam:f.get('naam'),bestemming:f.get('bestemming'),van:f.get('van'),tot:f.get('tot')});actief=d.reis.id;c.meld('De reis staat in uw reisboek.');await c.herlaad(true)}catch(err){c.meld(err.message);knop.disabled=false}});
    vak.querySelectorAll('[data-beheer-reis]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.beheerReis)));
  }
  function voorbereiding(r){
    const p=r.voorbereiding,v=p&&p.waarden;if(!v)return '';
    const regels=[v.reizigers==null?'Aantal reizigers nog nodig':v.reizigers+' reizigers',v.dagen==null?'Reisduur nog nodig':v.dagen+' '+v.duureenheid,v.budgetPP==null?'Budget nog nodig':'Maximaal € '+v.budgetPP+' per persoon'];
    return '<section class="ds-velden"><h3 class="ds-kaart__titel">Uw bewaarde reiswens</h3><p class="ds-meta">'+c.esc(regels.join(' · '))+'</p><p class="ds-meta">Bewuste kopie van conceptversie '+c.esc(p.bron.versie)+'. Deze kopie is uw voorbereiding. Bekijk de gekoppelde aanvragen hieronder voor de actuele stand. Werk hier uw eigen draaiboek uit.</p></section>';
  }
  function bestaand(vak,r){
    vak.innerHTML='<div class="ds-velden"><div><button class="ds-knop ds-knop--stil ds-knop--klein" type="button" data-terug-beheer>Alle reizen</button></div><h3 class="ds-titel">'+c.esc(r.naam)+'</h3><p class="ds-meta">'+c.esc([r.bestemming,c.periode(r)].filter(Boolean).join(' · '))+'</p><div><button class="ds-knop ds-knop--stil ds-knop--klein" type="button" data-reis-weg>Reis verwijderen</button></div></div>'
      +voorbereiding(r)+'<section class="ds-velden" data-reis-aanvraag></section>'+blok('Reisroute','legs',r.legs,groep(veld('Van','van',' required maxlength="60"')+veld('Naar','naar',' maxlength="60"'))+groep(veld('Datum','datum',' type="date"')+veld('Tijd','tijd',' type="time"'))+veld('Vervoer','vervoer',' maxlength="40"'))
      +blok('Verblijven','verblijven',r.verblijven,groep(veld('Naam','naam',' required maxlength="80"')+veld('Plaats','plaats',' maxlength="60"'))+groep(veld('Inchecken','in',' type="date"')+veld('Uitchecken','uit',' type="date"')))
      +blok('Documenten','documenten',r.documenten,groep(veld('Documentsoort','soort',' required maxlength="40" placeholder="Bijv. paspoort"')+veld('Geldig tot','geldigTot',' type="date"'))+veld('Houder','houder',' maxlength="60" autocomplete="off"'))
      +blok('Programma','programma',r.programma,groep(veld('Datum','datum',' type="date"')+veld('Moment','tekst',' required maxlength="200"')));
    if(w.RTGReisboekAanvragen)w.RTGReisboekAanvragen(vak.querySelector('[data-reis-aanvraag]'),r,c.api);
    vak.querySelector('[data-terug-beheer]').addEventListener('click',()=>open(''));
    vak.querySelector('[data-reis-weg]').addEventListener('click',async()=>{if(!confirm('Deze reis uit uw reisboek verwijderen? Bestaande aanvragen bij het reisbureau blijven staan.'))return;try{await c.api('/api/member/rechterhand/reis/weg',{id:r.id});actief='';c.meld('De reis is verwijderd.');await c.herlaad(true)}catch(err){c.meld(err.message)}});
    vak.querySelectorAll('form[data-lijst]').forEach(f=>f.addEventListener('submit',async e=>{
      e.preventDefault();const fd=new FormData(e.currentTarget),body={reisId:r.id,lijst:e.currentTarget.dataset.lijst};
      for(const [k,v] of fd)body[k]=v;
      const b=e.currentTarget.querySelector('button[type="submit"]');if(b.disabled)return;
      const ticket={id:actief,beurt,submitted:{[body.lijst]:Object.fromEntries(fd)}};b.disabled=true;
      try{
        const d=await c.api('/api/member/rechterhand/reis/item',body);
        if(!huidig(ticket))return;
        if(!d||d.ok!==true||d.error||!d.item||typeof d.item.id!=='string')throw new Error('Geen bevestiging ontvangen. Controleer uw reis voordat u opnieuw toevoegt.');
        ticket.item=d.item.id;c.meld('Toegevoegd aan uw reis.');await c.herlaad(ticket);
      }catch(err){if(huidig(ticket)){c.meld(err.message);b.disabled=false}}
    }));
    vak.querySelectorAll('[data-item-weg]').forEach(b=>b.addEventListener('click',async()=>{try{await c.api('/api/member/rechterhand/reis/item/weg',{reisId:r.id,lijst:b.dataset.lijst,itemId:b.dataset.itemWeg});await c.herlaad(true)}catch(err){c.meld(err.message)}}));
  }
  function open(id){const dialoog=c.$('#rbBeheer'),vak=c.$('#rbBeheerInhoud');beurt++;actief=id||'';const r=(c.boek().reizen||[]).find(x=>x.id===actief);r?bestaand(vak,r):nieuw(vak);if(w.RTGReisboekContext)w.RTGReisboekContext.zet(r);if(!dialoog.open)dialoog.showModal()}
  function bind(){c.$$('#inhoud [data-beheer]').forEach(b=>b.addEventListener('click',()=>open('')));c.$$('#inhoud [data-open-reis]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.openReis)))}
  function controleer(d,t){
    if(t&&typeof t==='object'&&!huidig(t))return false;
    if(!d||d.ok===false||d.error||!Array.isArray(d.reizen)||!Array.isArray(d.attenties)||!d.reizen.every(r=>r&&typeof r.id==='string'&&['legs','verblijven','documenten','programma'].every(k=>Array.isArray(r[k]))))throw new Error('Uw reisboek kon niet volledig worden opgehaald.');
    if(t&&t.item){const r=d.reizen.find(r=>r.id===t.id),k=Object.keys(t.submitted)[0];if(!r||!r[k].some(x=>x&&x.id===t.item))throw new Error('Het bewaarde onderdeel is nog niet teruggelezen.');}
    return true;
  }
  function leesfout(t){
    if(!huidig(t))return;
    const f=c.$('form[data-lijst="'+Object.keys(t.submitted)[0]+'"]');let p=f.querySelector('[data-herlees]');
    if(!p){p=document.createElement('p');p.dataset.herlees='';p.className='ds-meta';p.setAttribute('role','status');p.innerHTML='Uw onderdeel is bewaard. Opnieuw ophalen lukt nog niet. Uw invoer blijft staan. <button type="button" class="ds-knop ds-knop--stil">Opnieuw ophalen</button>';f.append(p);p.querySelector('button').onclick=()=>{if(!huidig(t))return;p.querySelector('button').disabled=true;c.herlaad(t)}}
    p.querySelector('button').disabled=false;
  }
  function ververs(ticket){
    if(!c.$('#rbBeheer').open)return;
    if(!ticket||typeof ticket!=='object'){open(actief);return}
    if(!huidig(ticket))return;
    const waarden=invoer();
    for(const [lijst,velden] of Object.entries(ticket.submitted))for(const [naam,waarde] of Object.entries(velden))if(waarden[lijst]&&waarden[lijst][naam]===waarde)waarden[lijst][naam]='';
    open(actief);herstel(waarden);
  }
  c.$('#rbBeheer').addEventListener('close',()=>{beurt++});
  c.$('[data-beheer-sluit]').addEventListener('click',()=>c.$('#rbBeheer').close());c.$('#rbBeheer').addEventListener('click',e=>{if(e.target===c.$('#rbBeheer'))c.$('#rbBeheer').close()});
  return{open,bind,ververs,controleer,leesfout};
}
w.RTGReisboekBeheer={maak};
})(window);
