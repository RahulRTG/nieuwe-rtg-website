/* Bewerkingen en ontvangstcontrole van het bestaande Reisboek-beheerblad.
   Bewaren blijft bij de domeinbron; herstel leest en schrijft nooit opnieuw. */
(function(w){
'use strict';
function maak(c){
  let bezig=null;
  const lopend=new Map(),geheugen=w.RTGReisboekHerstel.maak(w,c.token);
  const klaar=geheugen.klaar.then(rows=>{for(const r of rows)lopend.set(r.id,{...r,onzeker:true,herladen:true});if(geheugen.fout())c.meld(geheugen.fout().message);});
  const formulieren=()=>[...c.$('#rbBeheerInhoud').querySelectorAll('form')];
  const sleutel=f=>f.dataset.lijst||'nieuw';
  function invoer(){return Object.fromEntries(formulieren().map(f=>[sleutel(f),Object.fromEntries([...f.querySelectorAll('input[name]')].map(n=>[n.name,n.value]))]));}
  function herstel(waarden){for(const f of formulieren())for(const n of f.querySelectorAll('input[name]'))if(waarden[sleutel(f)]&&Object.hasOwn(waarden[sleutel(f)],n.name))n.value=waarden[sleutel(f)][n.name];}
  function parkeer(){const t=lopend.get(c.ticket().id);if(t&&t.beurt===c.ticket().beurt&&formulieren().length)t.waarden=invoer();}
  function blokkeer(t){
    const nodes=[...c.$('#rbBeheerInhoud').querySelectorAll('button[type="submit"],[data-reis-weg],[data-item-weg]')];
    if(t.soort==='reis-weg')nodes.push(...c.$('#rbBeheerInhoud').querySelectorAll('input'));
    const standen=nodes.map(n=>n.disabled);nodes.forEach(n=>{n.disabled=true});
    return()=>nodes.forEach((n,i)=>{n.disabled=standen[i]});
  }
  function hervat(){
    const vorig=lopend.get(c.ticket().id);if(!vorig)return;
    // Een nieuwe openbeurt krijgt een eigen ticket; oude antwoorden blijven oud.
    const t={...vorig,...c.ticket(vorig.soort)};lopend.set(t.id,t);bezig=t;
    herstel(t.waarden||{});blokkeer(t);leesfout(t);
  }
  async function voer(t,pad,body,bevestig){
    if(bezig&&c.huidig(bezig))return;
    bezig=t;
    const vrijgeven=blokkeer(t);
    let verstuurd=false;
    try{
      if(t.soort==='nieuw'||t.soort==='item'){t.verzoek=w.RTGId('rb');body={...body,aanmaakVerzoek:t.verzoek}}
      geheugen.bewaar(t);t.onzeker=true;t.waarden=invoer();lopend.set(t.id,t);
      verstuurd=true;const d=await c.api(pad,body);
      if(!c.huidig(t))return;
      if(!d||d.ok!==true||d.error||!bevestig(d)){const e=new Error('Geen bevestiging ontvangen. Controleer uw reisboek voordat u opnieuw probeert.');e.afgewezen=d&&d.ok===false&&!d.item&&!d.reis;throw e;}
      t.onzeker=false;
      c.meld(t.soort.endsWith('weg')?'Verwijderd uit uw reisboek.':'Bewaard in uw reisboek.');
      await c.herlaad(t);
    }catch(e){if(c.huidig(t)){c.meld(e.message);if(!verstuurd||e.afgewezen||[400,401,403,404,409,422,429].includes(e.status)){try{geheugen.verwijder(t.id)}catch(opslag){if(verstuurd){c.meld(opslag.message);leesfout(t);return}}vrijgeven();lopend.delete(t.id);bezig=null}else{t.onzeker=true;leesfout(t)}}}
  }
  function nieuw(f){const velden=Object.fromEntries(new FormData(f)),t=c.ticket('nieuw');t.submitted={nieuw:velden};return voer(t,'/api/member/rechterhand/reis/zet',velden,d=>{if(!d.reis||typeof d.reis.id!=='string'||!d.reis.id)return false;t.reis=d.reis.id;return true})}
  function item(f,r){const velden=Object.fromEntries(new FormData(f)),t=c.ticket('item');t.lijst=f.dataset.lijst;t.submitted={[t.lijst]:velden};return voer(t,'/api/member/rechterhand/reis/item',{reisId:r.id,lijst:t.lijst,...velden},d=>{if(!d.item||typeof d.item.id!=='string'||!d.item.id)return false;t.item=d.item.id;return true})}
  function reisWeg(r){if(bezig&&c.huidig(bezig))return;if(!confirm('Deze reis uit uw reisboek verwijderen? Bestaande aanvragen bij het reisbureau blijven staan.'))return;return voer(c.ticket('reis-weg'),'/api/member/rechterhand/reis/weg',{id:r.id},()=>true)}
  function itemWeg(r,b){const t=c.ticket('item-weg');t.lijst=b.dataset.lijst;t.item=b.dataset.itemWeg;return voer(t,'/api/member/rechterhand/reis/item/weg',{reisId:r.id,lijst:t.lijst,itemId:t.item},()=>true)}
  function controleer(d,t){
    if(t&&typeof t==='object'&&!c.huidig(t))return false;
    if(!d||d.ok===false||d.error||!Array.isArray(d.reizen)||!Array.isArray(d.attenties)||!d.reizen.every(r=>r&&typeof r.id==='string'&&['legs','verblijven','documenten','programma'].every(k=>Array.isArray(r[k]))))throw new Error('Uw reisboek kon niet volledig worden opgehaald.');
    if(t&&typeof t==='object'){
      if(t.onzeker&&(t.soort==='nieuw'||t.soort==='item')){
        const bron=t.soort==='nieuw'?d.reizen:(d.reizen.find(r=>r.id===t.id)||{})[t.lijst]||[];
        const gevonden=bron.filter(x=>x&&x.aanmaakVerzoek===t.verzoek);
        if(gevonden.length!==1||typeof gevonden[0].id!=='string'||!gevonden[0].id)throw new Error('Deze bewerking is nog niet eenduidig teruggevonden.');
        if(t.soort==='nieuw')t.reis=gevonden[0].id;else t.item=gevonden[0].id;
      }
      const r=d.reizen.find(r=>r.id===(t.reis||t.id));
      const klopt=t.soort==='reis-weg'?!r:r&&(t.soort==='nieuw'||r[t.lijst].some(x=>x&&x.id===t.item)===(t.soort==='item'));
      if(!klopt)throw new Error('De bevestigde wijziging is nog niet teruggelezen.');
      t.onzeker=false;
    }
    return true;
  }
  function leesfout(t){
    if(!c.huidig(t))return;
    const vak=c.$('#rbBeheerInhoud'),f=t.soort==='nieuw'?vak.querySelector('#nieuweReis'):t.lijst?vak.querySelector('form[data-lijst="'+t.lijst+'"]'):vak.querySelector('[data-reis-weg]')?.parentElement;
    const host=f||vak;
    let p=host.querySelector('[data-herlees]');
    if(!p){p=document.createElement('p');p.dataset.herlees='';p.className='ds-meta';p.setAttribute('role','status');p.innerHTML='<span></span> <button type="button" class="ds-knop ds-knop--stil">Opnieuw ophalen</button>';host.append(p);p.querySelector('button').onclick=()=>{if(!c.huidig(t))return;p.querySelector('button').disabled=true;c.herlaad(t)}}
    p.firstElementChild.textContent=t.herladen?'Controleer de uitkomst van uw eerdere bewerking. Niet-opgeslagen formulierinvoer is na herladen niet beschikbaar.':t.onzeker?'Nog geen bevestiging ontvangen. Haal de actuele stand op. Uw invoer blijft staan.':'Uw wijziging is bevestigd. Opnieuw ophalen lukt nog niet. Uw invoer blijft staan.';
    p.querySelector('button').disabled=false;
  }
  function ververs(t){
    if(!c.$('#rbBeheer').open)return;
    if(!t||typeof t!=='object'){c.open(c.ticket().id);return}
    if(!c.huidig(t))return;
    geheugen.verwijder(t.id);bezig=null;lopend.delete(t.id);
    if(t.soort==='reis-weg'){c.open('');return}
    const waarden=invoer();let gewijzigd=false;
    for(const [lijst,velden] of Object.entries(t.submitted||{}))for(const [naam,waarde] of Object.entries(velden))if(waarden[lijst]){if(waarden[lijst][naam]===waarde)waarden[lijst][naam]='';else gewijzigd=true;}
    c.open(t.soort==='nieuw'?(gewijzigd?'':t.reis):t.id);herstel(waarden);
  }
  return{klaar,verwijzingen:()=>[...lopend.keys()],nieuw,item,reisWeg,itemWeg,controleer,leesfout,ververs,parkeer,hervat,heeft:id=>lopend.has(id)};
}
w.RTGReisboekBewerkingen={maak};
})(window);
