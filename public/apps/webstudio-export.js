/* Downloadbaar ontwerp: gebruik de centrale blokstijl, los van de editor. */
window.RTGWebstudioExport=async function({design,runtime,kleurStijl,esc,meld,knop}){
  const DESIGN=JSON.parse(JSON.stringify(design)), EXPORT_RUNTIME=runtime; if(knop.disabled)return;knop.disabled=true;
  try {
  // Lees de werkelijk geladen canonieke blokregels; de editor heeft geen eigen stijlbron.
  function regels(lijst,bron){return Array.from(lijst||[]).map(r=>{
    if(r.styleSheet)return regels(r.styleSheet.cssRules,r.styleSheet.href||bron);
    if(r.name==='rtg.tokens')return r.cssText;
    if(r.type===CSSRule.FONT_FACE_RULE)return r.cssText.replace(/url\(["']?([^"')]+)["']?\)/g,(_,url)=>'url("'+new URL(url,bron).href+'")');
    if(r.selectorText)return r.selectorText.includes('.ds-webblok')?r.cssText:'';
    if(r.cssRules){const binnen=regels(r.cssRules,bron);return binnen?r.cssText.slice(0,r.cssText.indexOf('{')+1)+binnen+'}':'';}
    return r.selectorText&&r.selectorText.includes('.ds-webblok')?r.cssText:'';
  }).join('\n');}
  const css=Array.from(document.styleSheets).filter(s=>!s.disabled).map(s=>regels(s.cssRules,s.href||document.baseURI)).join('\n');
  if(!css.includes('--ds-webblok-grond')||!css.includes('.ds-webblok'))throw new Error('Export niet beschikbaar. De ontwerpstijl is niet geladen.');
  const data=JSON.stringify({titel:DESIGN.titel,thema:DESIGN.thema,accent:DESIGN.accent,kleuren:DESIGN.kleuren||null,blokken:DESIGN.blokken,volgorde:DESIGN.volgorde||null}).replace(/</g,'\\u003c');
  const paginaBg=(DESIGN.kleuren&&DESIGN.kleuren.bg)||(DESIGN.thema==='licht'?'#F5F1EA':'#0C0C0B');
  const html='<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(DESIGN.titel||'RTG sjabloon')+'</title>'+
    '<style>body{margin:0;background:'+paginaBg+';}'+css+'</style>    </head>'+
    '<body><div class="doek ds-webblok" data-thema="'+DESIGN.thema+'" data-ver="" style="'+kleurStijl(DESIGN)+'max-width:1080px;margin:0 auto;"></div>'+
    '<script>window.__RTG__='+data+';<\/script><script>'+EXPORT_RUNTIME+'<\/script></body></html>';
  const blob=new Blob([html],{type:'text/html'}); const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=(DESIGN.titel||'rtg-sjabloon').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.html';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),1000); meld('Sjabloon geëxporteerd: past zich per toestel aan.');
  } catch(e){meld(e.message||'Export niet gelukt.');} finally {knop.disabled=false;}
};
