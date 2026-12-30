(function(w){
'use strict';
/* Het beheerblad van het Reisboek (Taak, in een dialoog): een reis vastleggen
   en daarin de route, verblijven, documenten en het programma bijhouden. Dit
   is wat het lid zelf vastlegt, geen reservering bij een vervoerder of hotel. */
function maak(c){
  let actief='',beurt=0,hersteld=false;
  const huidig=t=>t.beurt===beurt&&t.id===actief&&c.$('#rbBeheer').open;
  const werk=w.RTGReisboekBewerkingen.maak({...c,huidig,open,ticket:soort=>({id:actief,beurt,soort})});
  const veld=(label,naam,extra)=>'<label class="ds-veldlabel">'+label+'<input class="ds-invoer" name="'+naam+'"'+(extra||'')+'></label>';
  const groep=inhoud=>'<div class="ds-veldgroep">'+inhoud+'</div>';
  const opslaan=tekst=>'<div><button class="ds-knop ds-knop--primair" type="submit">'+tekst+'</button></div>';
  function lijst(items,soort){return items.length?'<ul class="ds-lijst">'+items.map(x=>'<li class="ds-lijst__rij"><span></span><span><span class="ds-lijst__titel">'+c.esc(soort==='legs'?[x.van,x.naar].filter(Boolean).join(' → '):soort==='verblijven'?x.naam:soort==='documenten'?x.soort:x.tekst)+'</span><span class="ds-lijst__tekst">'+c.esc(soort==='legs'?[x.datum,x.tijd,x.vervoer].filter(Boolean).join(' · '):soort==='verblijven'?[x.plaats,x.in,x.uit].filter(Boolean).join(' · '):soort==='documenten'?(x.geldigTot?'Geldig tot '+c.datum(x.geldigTot):'Geen geldigheid ingevuld'):c.datum(x.datum))+'</span></span><button class="ds-knop ds-knop--stil ds-knop--klein" type="button" data-item-weg="'+c.esc(x.id)+'" data-lijst="'+c.esc(soort)+'" aria-label="Verwijderen">×</button></li>').join('')+'</ul>':'<p class="ds-meta">Nog niets toegevoegd.</p>'}
  function blok(titel,soort,items,velden){return'<form class="ds-velden" data-lijst="'+soort+'"><h3 class="ds-kaart__titel">'+titel+'</h3>'+lijst(items||[],soort)+velden+opslaan('+ Toevoegen')+'</form>'}
  function nieuw(vak){
    vak.innerHTML='<form class="ds-velden" id="nieuweReis"><h3 class="ds-kaart__titel">Nieuwe reis</h3>'+veld('Naam','naam',' required maxlength="80" placeholder="Bijv. Ibiza in september"')+groep(veld('Bestemming','bestemming',' maxlength="80"')+veld('Van','van',' type="date"')+veld('Tot','tot',' type="date"'))+opslaan('In mijn reisboek')+'</form><div class="ds-velden"><h3 class="ds-kaart__titel">Uw reizen</h3>'+((c.boek().reizen||[]).map(x=>'<button class="ds-veld" type="button" data-beheer-reis="'+c.esc(x.id)+'"><span></span><span><span class="ds-veld__label">'+c.esc(x.naam)+'</span><span class="ds-veld__waarde">'+c.esc([x.bestemming,c.periode(x)].filter(Boolean).join(' · ')||'Open het draaiboek')+'</span></span><svg class="ds-veld__pijl" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>').join('')||'<p class="ds-meta">Nog geen reizen.</p>')+'</div>';
    for(const id of werk.verwijzingen())if(id&&!(c.boek().reizen||[]).some(r=>r.id===id)){
      const b=document.createElement('button');b.type='button';b.className='ds-knop ds-knop--stil';b.dataset.beheerReis=id;b.textContent='Eerdere bewerking controleren';vak.append(b);
    }
    vak.querySelector('#nieuweReis').addEventListener('submit',e=>{e.preventDefault();werk.nieuw(e.currentTarget)});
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
    vak.querySelector('[data-reis-weg]').addEventListener('click',()=>werk.reisWeg(r));
    vak.querySelectorAll('form[data-lijst]').forEach(f=>f.addEventListener('submit',e=>{e.preventDefault();werk.item(e.currentTarget,r)}));
    vak.querySelectorAll('[data-item-weg]').forEach(b=>b.addEventListener('click',()=>werk.itemWeg(r,b)));
  }

  function open(id){const dialoog=c.$('#rbBeheer'),vak=c.$('#rbBeheerInhoud');werk.parkeer();beurt++;actief=id||'';const r=(c.boek().reizen||[]).find(x=>x.id===actief);if(r)bestaand(vak,r);else if(actief&&werk.heeft(actief))vak.innerHTML='<p class="ds-meta">Deze reis staat niet meer in de laatst opgehaalde lijst. Controleer de actuele stand van uw bewerking.</p>';else nieuw(vak);if(w.RTGReisboekContext)w.RTGReisboekContext.zet(r);if(!dialoog.open)dialoog.showModal();werk.hervat()}
  function bind(){c.$$('#inhoud [data-beheer]').forEach(b=>b.addEventListener('click',()=>open('')));c.$$('#inhoud [data-open-reis]').forEach(b=>b.addEventListener('click',()=>open(b.dataset.openReis)))}
  c.$('#rbBeheer').addEventListener('close',()=>{werk.parkeer();beurt++});
  c.$('[data-beheer-sluit]').addEventListener('click',()=>c.$('#rbBeheer').close());c.$('#rbBeheer').addEventListener('click',e=>{if(e.target===c.$('#rbBeheer'))c.$('#rbBeheer').close()});
  return{klaar:werk.klaar,herstel(){if(!hersteld){hersteld=true;const id=werk.verwijzingen()[0];if(id!==undefined)open(id)}},open,bind,ververs:werk.ververs,controleer:werk.controleer,leesfout:werk.leesfout};
}
w.RTGReisboekBeheer={maak};
})(window);
