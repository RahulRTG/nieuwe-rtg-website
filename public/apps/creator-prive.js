/* Vrijwillig privéwerk op de bestaande Mijn RTG-ingang. Geen leverancier,
   AI-aanroep, publicatie of financiële actie; alleen eigen verklaringen. */
(() => {
  'use strict';
  const vak=document.getElementById('creatorPrive'), open=document.getElementById('creatorPriveOpen');
  if(!vak||!open)return;
  let g=null, doelEdit=null, waarnemingEdit=null;
  const herhalingen=new Map(), esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const datum=v=>{if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
  const verborgen=(n,v)=>'<input type="hidden" name="'+n+'" value="'+esc(v)+'">';
  const veld=(n,label,type,value,keuzes)=>'<label>'+esc(label)+(keuzes
    ?'<select class="rtg-veld" name="'+n+'">'+keuzes.map(x=>'<option value="'+esc(x.id)+'"'+(x.id===value?' selected':'')+'>'+esc(x.naam)+'</option>').join('')+'</select>'
    :'<input class="rtg-veld" name="'+n+'" type="'+type+'"'+(type==='number'?' step="any"':'')+' value="'+esc(value)+'">')+'</label>';
  const form=(soort,titel,inhoud)=>'<form class="kaart" data-makerform="'+soort+'"><h3>'+esc(titel)+'</h3>'+inhoud+
    '<button class="knop hoofd" type="submit">Vastleggen</button><p class="stil" role="status" data-makermelding></p></form>';
  async function api(pad,body){if(!window.Veilig)throw new Error('De beveiligde verbinding is nog niet beschikbaar.');return Veilig.api('/api/creator/'+pad,body||{});}
  function teken(){
    if(!g)return;
    let h='<p class="stil">'+esc(g.grens)+'</p><p class="stil">Een proef vergelijkt standen in één gekozen eenheid. De laatste stand hoort bij het exacte eindmoment. Een stopregel in woorden beoordeelt u zelf. Gegevens blijven privé.</p><button class="knop" data-makerexport>Eigen dossier met historie downloaden</button>';
    const d=g.doelen.find(x=>x.id===doelEdit)||{};
    h+=g.doelen.map(x=>'<div class="kaart"><b>'+esc(x.titel)+'</b><p class="stil">Versie '+x.versie+' · '+esc(x.richting)+' '+x.streefwaarde+' '+esc(x.meeteenheid)+' · '+x.capaciteitUren+' uur beschikbaar</p><button class="knop" data-makerdoel="'+x.id+'">Doel bijstellen</button></div>').join('');
    h+=form('doel',d.id?'Nieuwe doelversie':'Een eigen doel kiezen',
      (d.id?verborgen('id',d.id)+verborgen('verwachteVersie',d.versie)+veld('reden','Waarom bijstellen?','text',''):'')+
      veld('titel','Doel','text',d.titel)+veld('uitgangssituatie','Uitgangssituatie','text',d.uitgangssituatie)+
      veld('meeteenheid','Eenheid','',d.meeteenheid,g.meeteenheden.map(id=>({id,naam:id})))+
      veld('uitgangswaarde','Uitgangswaarde (mag onbekend blijven)','number',d.uitgangswaarde)+
      veld('uitgangsbronref','Bronverwijzing uitgangswaarde','text',d.uitgangsbronref)+veld('uitgangsdatum','Meetmoment uitgangswaarde','datetime-local',datum(d.uitgangsdatum))+
      veld('richting','Vergelijking','',d.richting,[{id:'minstens',naam:'Minstens'},{id:'hoogstens',naam:'Hoogstens'}])+
      veld('streefwaarde','Streefwaarde','number',d.streefwaarde)+veld('capaciteitUren','Beschikbare uren voor de proef','number',d.capaciteitUren));
    if(d.id)h+='<button class="knop" data-makerdoel="">Nieuw doel in plaats van bijstellen</button>';
    if(g.doelen.length)h+=form('proef','Een begrensde proef vastleggen',
      veld('doelId','Doel','',null,g.doelen.map(x=>({id:x.id,naam:x.titel+' · versie '+x.versie})))+
      veld('hypothese','Hypothese','text','')+veld('aanpak','Welke handeling probeert u?','text','')+
      veld('start','Begin','datetime-local',datum(Date.now()+60000))+veld('einde','Einde (maximaal 90 dagen)','datetime-local',datum(Date.now()+7*86400000))+
      veld('maxUren','Urenlimiet','number','')+veld('minimumWaarnemingen','Benodigd aantal standen, inclusief eindstand','number',1)+veld('stopregel','Wanneer stopt u eerder?','text',''));
    h+=g.proeven.map(p=>'<div class="kaart"><h3>'+esc(p.hypothese)+'</h3><p class="stil">'+esc(p.start)+' tot '+esc(p.einde)+' · maximaal '+p.maxUren+' uur · doelversie '+p.doelVersie+'</p><p>'+esc(p.stopregel)+'</p>'+
      (p.gestoptOp?'<p>Gestopt: '+esc(p.stopreden)+'</p>':Date.parse(p.einde)>Date.now()?form('stop','Proef stoppen',verborgen('id',p.id)+verborgen('verwachteVersie',p.versie)+veld('reden','Stopreden','text','')):'')+
      '<button class="knop" data-makerevaluatie="'+p.id+'">Evaluatie vastleggen</button></div>').join('');
    if(g.proeven.length){
      const w=g.waarnemingen.find(x=>x.id===waarnemingEdit)||{},p=g.proeven.find(x=>x.id===w.proefId)||g.proeven.at(-1);
      h+=form('waarneming',w.id?'Waarneming corrigeren; historie blijft bewaard':'Zelf verklaarde waarneming',
        (w.id?verborgen('id',w.id)+verborgen('verwachteVersie',w.versie)+veld('reden','Correctiereden','text',''):'')+
        veld('proefId','Proef','',p.id,g.proeven.map(x=>({id:x.id,naam:x.hypothese})))+
        veld('waarde','Stand in de gekozen eenheid','number',w.waarde)+veld('bestedeUren','Tot en met dit meetmoment bestede uren','number',w.bestedeUren)+
        veld('waargenomenOp','Meetmoment (eindstand: exact het einde)','datetime-local',datum(w.waargenomenOp||(Date.parse(p.einde)<Date.now()?p.einde:Date.now())))+
        veld('bronref','Eigen bronverwijzing; niet door RTG geverifieerd','text',w.bronref)+veld('toelichting','Toelichting','text',w.toelichting));
      h+=g.waarnemingen.map(x=>'<p class="stil">'+esc(x.waargenomenOp)+' · '+x.waarde+' · '+esc(x.bronref)+' · zelf verklaard · versie '+x.versie+' <button class="knop" data-makerwaar="'+x.id+'">Corrigeren</button></p>').join('');
      if(w.id)h+='<button class="knop" data-makerwaar="">Nieuwe waarneming</button>';
    }
    h+=g.evaluaties.slice(-10).reverse().map(e=>'<details class="kaart"><summary>'+esc(e.uitslag.replaceAll('_',' '))+' · '+esc(e.at)+'</summary><p>'+esc(e.grens)+'</p><p>'+esc(e.redenen.join(', '))+'</p><pre>'+esc(JSON.stringify({bronnen:e.bronnen,laatsteWaarde:e.laatsteWaarde,verschil:e.verschil,meeteenheid:e.meeteenheid},null,2))+'</pre></details>').join('');
    vak.innerHTML=h;
    vak.querySelectorAll('[data-makerdoel]').forEach(b=>b.onclick=()=>{doelEdit=b.dataset.makerdoel;teken();});
    vak.querySelectorAll('[data-makerwaar]').forEach(b=>b.onclick=()=>{waarnemingEdit=b.dataset.makerwaar;teken();});
    vak.querySelectorAll('[data-makerform]').forEach(f=>f.onsubmit=e=>{
      e.preventDefault(); const b=Object.fromEntries(new FormData(f)),soort=f.dataset.makerform;
      for(const k of ['uitgangswaarde','streefwaarde','capaciteitUren','maxUren','minimumWaarnemingen','waarde','bestedeUren','verwachteVersie'])if(k in b)b[k]=b[k]===''?null:Number(b[k]);
      for(const k of ['uitgangsdatum','start','einde','waargenomenOp'])if(k in b)b[k]=b[k]?new Date(b[k]).toISOString():null;
      if(b.uitgangsbronref==='')b.uitgangsbronref=null;
      if(soort==='proef')b.doelVersie=g.doelen.find(d=>d.id===b.doelId).versie;
      if(soort==='stop')b.actie='stop';
      stuur(soort==='stop'?'proef':soort,b,f.querySelector('[type="submit"]'));
    });
    vak.querySelectorAll('[data-makerevaluatie]').forEach(b=>b.onclick=()=>stuur('evaluatie',{proefId:b.dataset.makerevaluatie},b));
    vak.querySelector('[data-makerexport]').onclick=async()=>{
      try{const r=await api('export'),url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='rtg-mijn-makerswerk.json';a.click();URL.revokeObjectURL(url);}catch(e){Veilig.melding(e.message);}
    };
  }
  async function stuur(pad,body,knop){
    const sleutel=JSON.stringify([pad,body]);if(!herhalingen.has(sleutel))herhalingen.set(sleutel,RTGIdem('maker-prive'));
    knop.disabled=true;
    try{const r=await api(pad,{...body,idem:herhalingen.get(sleutel)});herhalingen.delete(sleutel);g=r.groei;doelEdit=null;waarnemingEdit=null;teken();}
    catch(e){const m=knop.closest('form')?.querySelector('[data-makermelding]');if(m)m.textContent=e.message;else Veilig.melding(e.message);}
    finally{knop.disabled=false;}
  }
  open.addEventListener('click',async()=>{
    vak.innerHTML='<p class="stil" role="status">Eigen dossier laden...</p>';
    try{g=(await api('overzicht')).groei;teken();}catch(e){vak.innerHTML='<p class="stil" role="status">'+esc(e.message)+'</p>';}
  });
  const land=()=>{if(location.hash==='#maker')open.click();};
  window.addEventListener('hashchange',land);
  land();
})();
