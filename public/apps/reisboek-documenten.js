(function(w){
'use strict';
/* Alleen soort, reis en geldigheid; nummers en bewijsstukken nooit. */
function documentStatus(d){if(!d.geldigTot)return{status:'Geldigheid niet ingevuld',klasse:'aandacht'};const dagen=Math.floor((Date.parse(d.geldigTot+'T00:00:00Z')-Date.now())/86400000);if(dagen<0)return{status:'Verlopen',klasse:'fout'};if(dagen<=90)return{status:'Vraagt aandacht',klasse:'aandacht'};return{status:'Opgenomen in uw reisboek',klasse:''}}
function lijstDocumenten(c){
  const uit=[];
  for(const r of (c.boek().reizen||[]))for(const d of (r.documenten||[])){const s=documentStatus(d);uit.push({naam:d.soort,status:s.status,klasse:s.klasse,reis:r.naam})}
  for(const o of ((c.actieveReis()&&c.actieveReis().onderdelen)||[])){const s=String(o.soort||'').toLowerCase(),klasse=o.sig==='incident'?'fout':o.sig==='aandacht'?'aandacht':'';if(s==='vlucht')uit.push({naam:'Instapkaart',status:o.status?'Bij uw vlucht · '+o.status:'Bekijk bij uw vlucht',klasse,reis:o.titel||o.bestemming});if(s==='verblijf')uit.push({naam:'Verblijfsbevestiging',status:o.status||'Bij uw verblijf',klasse,reis:o.titel||o.bestemming})}
  const gezien=new Set();return uit.filter(x=>{const k=(x.naam+'|'+x.reis).toLowerCase();if(gezien.has(k))return false;gezien.add(k);return true})
}
w.RTGReisboekDocumenten={lijst:lijstDocumenten};
})(window);
