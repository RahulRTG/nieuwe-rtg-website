/* Alleen herstelverwijzingen, per ingelogde sessie en tab/werkvenster.
   Geen formuliertekst, credential, ontvangstbewijs of heruitvoering. */
(function(w,f){'use strict';const api=f();if(typeof module==='object'&&module.exports)module.exports=api;if(w&&w.document)w.RTGReisboekHerstel=api;})(typeof window==='undefined'?null:window,function(){
'use strict';
const PREFIX='rtg.reisboek.herstel.v1',MAX=32;
const fout=()=>new Error('Uw herstelverwijzingen konden niet veilig worden bewaard of gelezen.');
function schoon(t){
  if(!t||!['nieuw','item','reis-weg','item-weg'].includes(t.soort))throw fout();
  const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
  if(t.soort==='nieuw'?t.id!=='':!id(t.id))throw fout();
  const r={id:t.id,soort:t.soort};
  if(t.soort==='item'||t.soort==='item-weg'){
    if(!['legs','verblijven','documenten','programma'].includes(t.lijst))throw fout();
    r.lijst=t.lijst;
  }
  if(t.soort==='nieuw'||t.soort==='item'){
    if(typeof t.verzoek!=='string'||!/^rb-[a-f0-9]{32}$/.test(t.verzoek))throw fout();
    r.verzoek=t.verzoek;
  }
  if(t.soort==='item-weg'){if(!id(t.item))throw fout();r.item=t.item;}
  return r;
}
function maak(win,token){
  let owner='',key=PREFIX,probleem=null;
  function geldig(){if(!owner||win.localStorage.getItem('rtg_member_token')!==token)throw fout();}
  function lees(){
    geldig();const raw=win.sessionStorage.getItem(key);if(!raw)return [];
    if(raw.length>20000)throw fout();
    const b=JSON.parse(raw);
    if(!b||b.version!==1||typeof b.owner!=='string')throw fout();
    if(b.owner!==owner){win.sessionStorage.removeItem(key);return [];}
    if(!Array.isArray(b.rows)||b.rows.length>MAX)throw fout();
    const rows=b.rows.map(schoon);if(new Set(rows.map(r=>r.id)).size!==rows.length)throw fout();
    return rows;
  }
  function schrijf(rows){
    geldig();if(rows.length>MAX)throw new Error('Controleer eerst een eerdere Reisboek-bewerking.');
    if(rows.length)win.sessionStorage.setItem(key,JSON.stringify({version:1,owner,rows}));
    else win.sessionStorage.removeItem(key);
  }
  const klaar=(async()=>{
    if(!token)return [];
    try{
      const scope=win.frameElement&&win.frameElement.dataset.widgetInstanceScope;
      if(scope){if(!/^widget-[a-zA-Z0-9-]{1,64}$/.test(scope))throw fout();key+=':'+scope;}
      const digest=await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode('rtg-reisboek-herstel:'+token));
      owner=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      return lees();
    }catch(e){probleem=fout();return [];}
  })();
  return{klaar,fout:()=>probleem,
    bewaar(t){if(probleem)throw probleem;const r=schoon(t),rows=lees().filter(x=>x.id!==r.id);rows.push(r);schrijf(rows);},
    verwijder(id){if(probleem)throw probleem;schrijf(lees().filter(r=>r.id!==id));}};
}
return{maak,schoon,PREFIX,MAX};
});
