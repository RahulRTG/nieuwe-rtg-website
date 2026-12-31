/* Lokale kijktafel voor beginmetingen en momentopnamen uit echte schermtests.
   Een afbeelding is geen taakdekking of visuele vrijgave. Geen productiegegevens. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.argv[2]||'.review/platform-afbouw');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bron=fs.readFileSync('docs/ontwerp/edge-definitief/SCHERMMIGRATIE.csv','utf8').trim().split('\n').slice(1);
const routes=bron.map(l=>{const [source,scope,wereld,type]=l.split(',');return {source,scope,wereld,type,route:source.startsWith('public/')?'/'+source.slice(7):source==='index.html'?'/':'/'+source,beelden:[]};});
const map=new Map(routes.map(x=>[x.route,x]));
function voeg(route,beeld){const r=map.get(route);if(r&&fs.existsSync(path.join(root,beeld.pad)))r.beelden.push(beeld);}
function scan(dir){
 for(const ent of fs.readdirSync(dir,{withFileTypes:true})){
  const p=path.join(dir,ent.name);if(ent.isDirectory()){scan(p);continue;}
  if(!ent.name.endsWith('.json')||ent.name==='KIJKTAFEL.json')continue;
  let d;try{d=JSON.parse(fs.readFileSync(p,'utf8'));}catch{continue;}
  if(d.route&&d.beeld){voeg(d.route,{soort:'testmoment',naam:ent.name.slice(0,-5),thema:d.thema||'standaard',breedte:d.breedte,pad:path.relative(root,path.join(dir,d.beeld)),tijd:fs.statSync(p).mtime.toISOString()});}
  if(ent.name==='meting.json'&&Array.isArray(d))for(const x of d){if(x.image)voeg(x.route,{soort:'beginmeting',naam:x.source,thema:x.theme,breedte:x.width,pad:path.relative(root,path.join(dir,x.image)),tijd:fs.statSync(p).mtime.toISOString(),fout:x.failure||null});}
 }
}
scan(root);
for(const r of routes)r.beelden.sort((a,b)=>(a.soort===b.soort?0:a.soort==='testmoment'?-1:1)||String(b.tijd||'').localeCompare(String(a.tijd||'')));
const overzicht={gemaakt:new Date().toISOString(),grens:'Momentopnamen en beginmetingen; geen bewijs van volledige taakdekking of productiegereedheid.',routes:routes.length,metTestmoment:routes.filter(x=>x.beelden.some(b=>b.soort==='testmoment')).length,metBeginmeting:routes.filter(x=>x.beelden.some(b=>b.soort==='beginmeting')).length,schermen:routes};
fs.writeFileSync(path.join(root,'KIJKTAFEL.json'),JSON.stringify(overzicht,null,2)+'\n');
const opties=routes.map((r,i)=>`<option value="${i}">${esc(r.wereld+' · '+r.route)} (${r.beelden.length})</option>`).join('');
const schermen=routes.map((r,i)=>`<section data-index="${i}" hidden><h2>${esc(r.route)}</h2><p>${esc(r.type)} · ${esc(r.wereld)} · ${r.beelden.length} momentopnamen</p><div class="beelden">${r.beelden.map(b=>`<figure data-soort="${b.soort}"><a href="${esc(b.pad)}" target="_blank"><img loading="lazy" src="${esc(b.pad)}" alt="${esc(b.naam)}"></a><figcaption><b>${esc(b.soort)} · ${esc(b.thema)} · ${b.breedte}px</b><br>${esc(b.naam)}<br><small>${esc(b.tijd)}<br>${esc(b.pad)}</small></figcaption></figure>`).join('')||'<p>Nog geen momentopname vastgelegd.</p>'}</div></section>`).join('');
fs.writeFileSync(path.join(root,'index.html'),`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RTG · Kijktafel schermafbouw</title><style>
body{margin:0;background:#f4efe6;color:#241d1c;font:16px/1.5 system-ui}header,main{padding:24px;max-width:1600px;margin:auto}h1{font:400 36px Georgia;margin:0}header{border-bottom:1px solid #c8bda9}label{display:inline-grid;gap:6px;margin:12px 16px 0 0}select,input,button{padding:12px;font:inherit;max-width:100%;border:1px solid #aa9b85;border-radius:6px;background:#fff9ee;color:inherit}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:end}.beelden{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:20px}figure{margin:0;min-width:0}img{width:100%;height:430px;object-fit:contain;object-position:top;background:#e6ded2}figcaption{overflow-wrap:anywhere;font-size:13px;padding-block:10px}small{color:#655e54}[hidden]{display:none}a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #6d1835;outline-offset:3px}</style>
<header><h1>RTG · Schermafbouw</h1><p>${routes.length} schermbronnen · ${overzicht.metTestmoment} met vastgelegde testmomenten. ${esc(overzicht.grens)}</p><nav><label>Zoek een scherm<input id="zoek" type="search" placeholder="Bijvoorbeeld reisboek"></label><label>Scherm<select id="scherm">${opties}</select></label><label>Bewijssoort<select id="soort"><option value="">Alle beelden</option><option>beginmeting</option><option>testmoment</option></select></label><button id="vorige">Vorige</button><button id="volgende">Volgende</button></nav></header><main>${schermen}</main>
<script>const keuze=document.querySelector('#scherm'),soort=document.querySelector('#soort');function toon(){document.querySelectorAll('section').forEach(e=>e.hidden=e.dataset.index!==keuze.value);document.querySelectorAll('figure').forEach(e=>e.hidden=!!soort.value&&e.dataset.soort!==soort.value)}keuze.onchange=toon;soort.onchange=toon;document.querySelector('#zoek').oninput=e=>{const q=e.target.value.toLowerCase();[...keuze.options].forEach(o=>o.hidden=!o.text.toLowerCase().includes(q));const o=[...keuze.options].find(o=>!o.hidden);if(o)keuze.value=o.value;toon()};function stap(n){const os=[...keuze.options].filter(o=>!o.hidden),i=os.findIndex(o=>o.value===keuze.value),o=os[i+n];if(o){keuze.value=o.value;toon()}}document.querySelector('#vorige').onclick=()=>stap(-1);document.querySelector('#volgende').onclick=()=>stap(1);toon();</script></html>`);
console.log(JSON.stringify({routes:overzicht.routes,metTestmoment:overzicht.metTestmoment,metBeginmeting:overzicht.metBeginmeting,kijktafel:path.join(root,'index.html')}));
