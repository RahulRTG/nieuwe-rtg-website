/* de personeelsapp: de basis (helpers, taal, elementen) */
(function(){
  const $ = s => document.querySelector(s);
  const T = (k, nl) => (window.RTGi18n ? RTGi18n.t(k, nl) : nl);
  const lang = () => (window.RTGi18n ? RTGi18n.lang : 'nl');
  // dynamische tekst (taken, bonnen, opdrachten) in de moedertaal van de medewerker
  const MTX = t => (window.MoederTaal ? MoederTaal.tekst(t) : t);
  // geld krijgt altijd twee decimalen: "184,50" leest als een bedrag, "184,5" niet
  const eur = n => '€ ' + Number(n).toLocaleString(lang() === 'en' ? 'en-US' : 'nl-NL',
    { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const SECTORS = [
    { id:'horeca',  icon:'horeca', nl:'Horeca',  en:'Hospitality', sub:'Restaurants, bars, beachclubs, koffie', codes:['KIKUNOI','PONTO','VORA','BRISA','FUEGO'] },
    { id:'verblijf',icon:'hotel', nl:'Verblijf', en:'Stays', sub:'Hotels, appartementen, villa\'s', codes:['HOSHI','SAKURA','LUNARA'] },
    { id:'vervoer', icon:'auto', nl:'Vervoer', en:'Transport', sub:'Taxi\'s, privéjets en helikopters', codes:['MKKX','JETAG','IBIZAIR'] },
    { id:'zzp', icon:'werk', nl:'Zelfstandig', en:'Independent', sub:'Mode, health, wellness en meer', codes:['AYAKA','KAITO','SERENA'] },
    { id:'bouw', icon:'werk', nl:'Bouw & installatie', en:'Construction & trades', sub:'Timmerman, loodgieter, elektricien', codes:['CASTELL'] },
    { id:'vakdiensten', icon:'werk', nl:'Vakdiensten', en:'Trades & services', sub:'Garage, schoonmaak, tuin, wasserij, rijschool en meer', codes:['TALLER','BRILLA','VERDIA','LAVANDA','ESCOLA','LUZ','MUDANZA','DIGITAL'] },
    { id:'zorg', icon:'zorg', nl:'Zorg & welzijn', en:'Care & wellness', sub:'Spa\'s, klinieken, tandarts, dierenarts', codes:['ZENITH','CLARA','DENTAL','FAUNA'] },
    { id:'activiteiten', icon:'ticket', nl:'Activiteiten', en:'Experiences', sub:'Tours, musea, events, galeries', codes:['ESVEDRA','MACE','FESTA','LIENZO'] },
    { id:'verhuur', icon:'sleutel', nl:'Verhuur', en:'Rentals', sub:'Auto\'s, scooters, motoren, quads', codes:['ISLAREN','MOTOISLA'] },
    { id:'vastgoed', icon:'gebouw', nl:'Vastgoed', en:'Real estate', sub:'Makelaar, bezichtigingen', codes:['IBIZALIV'] },
    { id:'mode', icon:'mode', nl:'Mode & retail', en:'Fashion & retail', sub:'Modehuizen, juweliers, winkels', codes:['MAISON','ORODOR'] },
    { id:'charter', icon:'boot', nl:'Boten & jachten', en:'Boats & yachts', sub:'Charters, schippers, op zee', codes:['AZUL'] },
    { id:'beveiliging', icon:'schild', nl:'Beveiliging', en:'Security', sub:'Diensten, posten, rondes, SOS', codes:['AEGIS'] },
    { id:'boerderij', icon:'oogst', nl:'Boerderij', en:'Farm', sub:'Land, kas, dieren en oogst', codes:['CANFERRER'] },
    { id:'creator', icon:'camera', nl:'Creators', en:'Creators', sub:'Content, planning, samenwerkingen', codes:['LUMINA'] },
    { id:'vracht', icon:'logistiek', nl:'Vracht', en:'Freight', sub:'Zendingen, douane, de loods', codes:['TERRAMAR'] },
    { id:'gebouw', icon:'gebouw', nl:'Kantoorgebouw', en:'Office tower', sub:'Receptie, facilitair, concierge (RTG Enterprise)', codes:['MERIDIAAN'] },
    { id:'marina', icon:'boot', nl:'Marina', en:'Marina', sub:'Steiger, brandstof, service, concierge', codes:['PORTELL'] },
    { id:'verzekeraar', icon:'parasol', nl:'Verzekeraar', en:'Insurer', sub:'Adviesvragen, declaraties, pas-controle', codes:['SEGUR'] }
  ];
  const BEDRIJVEN = {
    KIKUNOI:{ name:'Sal de Mar', icon:'' }, PONTO:{ name:'Sunset Ibiza', icon:'' },
    HOSHI:{ name:'Aguamarina Ibiza', icon:'' }, SAKURA:{ name:'Villa Bahia Ibiza', icon:'' },
    MKKX:{ name:'Ibiza Executive Cars', icon:'' }, JETAG:{ name:'Aria Private Aviation', icon:'' },
    IBIZAIR:{ name:'Ibiza Sky Charter', icon:'' },
    AYAKA:{ name:'Atelier Marfil', icon:'' }, KAITO:{ name:'Studio Milan', icon:'' },
    CASTELL:{ name:'Castell Bouw & Ambacht', icon:'' },
    TALLER:{ name:'Taller Ibiza Motors', icon:'' }, BRILLA:{ name:'Brilla Schoonmaak', icon:'' },
    VERDIA:{ name:'Verdia Tuinen', icon:'' }, LAVANDA:{ name:'Lavanda Wasserij', icon:'' },
    ESCOLA:{ name:'Autoescola Illa', icon:'' }, FAUNA:{ name:'Clinica Fauna', icon:'' },
    DENTAL:{ name:'Clinica Dental Blanca', icon:'' }, LUZ:{ name:'Studio Luz', icon:'' },
    MUDANZA:{ name:'Mudanza Isla', icon:'' }, DIGITAL:{ name:'Casa Digital', icon:'' },
    ESVEDRA:{ name:'Es Vedra Cruises', icon:'' }, MACE:{ name:'MACE Museum Eivissa', icon:'' },
    ISLAREN:{ name:'Isla Rent Ibiza', icon:'' },
    IBIZALIV:{ name:'Ibiza Living Estates', icon:'' },
    MAISON:{ name:'Maison Solène', icon:'' },
    AZUL:{ name:'Azul Yacht Charter', icon:'' },
    AEGIS:{ name:'Aegis Elite Security', icon:'' },
    CANFERRER:{ name:'Finca Can Ferrer', icon:'' },
    LUMINA:{ name:'Lumina Media', icon:'' },
    VORA:{ name:'Vora Beach Club', icon:'' }, BRISA:{ name:'Cafe Brisa', icon:'' },
    FUEGO:{ name:'Chef Fuego', icon:'' }, LUNARA:{ name:'Casa Lunara', icon:'' },
    MOTOISLA:{ name:'Moto Isla', icon:'' }, FESTA:{ name:'Festa Ibiza Events', icon:'' },
    SERENA:{ name:'Serena Spa', icon:'' }, ORODOR:{ name:"Casa d'Oro", icon:'' },
    ZENITH:{ name:'Zenith Spa & Wellness', icon:'' }, CLARA:{ name:'Kliniek Clara Ibiza', icon:'' },
    LIENZO:{ name:'Galeria Lienzo', icon:'' },
    TERRAMAR:{ name:'TerraMar Cargo', icon:'' },
    MERIDIAAN:{ name:'Meridiaan Toren', icon:'' },
    PORTELL:{ name:'Marina Portell', icon:'' },
    SEGUR:{ name:'Segur Advies', icon:'' }
  };
  // De API-client komt uit de gedeelde app-shell (public/shared/appshell.js),
  // zodat alle apps zich identiek gedragen.
  const API = RTGApp.maakAPI();

  let state = null, me = null, code = null, week = null;
  let toastTimer;
  function toast(m){ const t=$('#toast'); t.textContent=m; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),3000); }
  function timeAgo(iso){ const s=Math.max(1,Math.round((Date.now()-new Date(iso))/1000)); if(s<60)return T('t.now','zojuist'); const m=Math.round(s/60); if(m<60)return m+T('t.min',' min'); const h=Math.round(m/60); if(h<24)return h+T('t.hour',' uur'); return Math.round(h/24)+T('t.days',' dg'); }
  function esc(x){ return String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

  /* Welke eigen tabs deze zaak aanzet, bepaalt de server: kern/pda/modules.js.
     Stond hier als caps.includes(..) per tab; dan weten twee plekken hetzelfde. */
  const heeftModule = m => !!(state && state.supplier && (state.supplier.modules || []).includes(m));

  // ---- het kantoorgebouw (Zuidas) op zak: receptie, facilitair, concierge ----
  let pdGeb = null;
  const heeftGebouw = () => heeftModule('gebouw');
  async function laadGebouwPda(){
    if (!heeftGebouw()) return;
    try { pdGeb = await API.call('/supplier/gebouw', {}); } catch(e){ pdGeb = null; return laadMislukt('#gebouwPdaWrap', 'card', e, laadGebouwPda); }
    renderGebouwPda();
  }
  function renderGebouwPda(){
    const tabBtn = document.getElementById('tabGebouw');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftGebouw());
    const wrap = $('#gebouwPdaWrap'); if (!wrap) return;
    if (!heeftGebouw()){ wrap.innerHTML = ''; return; }
    if (!pdGeb){ wrap.innerHTML = '<div class="card">…</div>'; laadGebouwPda(); return; }
    const d = pdGeb;
    const MELD = { schoonmaak: 'Schoonmaak', onderhoud: 'Onderhoud', catering: 'Catering' };
    const JET = { concierge: 'Concierge', chauffeur: 'Chauffeur', 'jet-transfer': 'Jet-transfer', lounge: 'Executive lounge' };
    let html = '';
    // de receptie: wie staat er voor de balie
    const verwacht = (d.bezoekers||[]).filter(b => b.status !== 'vertrokken');
    html += '<div class="card"><div class="k">'+T('pd.geb.receptie','Receptie')+' ('+verwacht.length+')</div>'+
      (verwacht.length ? verwacht.map(b => '<div class="task"><div class="t"><b>'+esc(b.naam)+'</b><span>'+esc(b.voorWie)+' · '+esc(b.status)+(b.badge?' · '+esc(b.badge):'')+'</span></div>'+
        (b.status==='verwacht' ? '<button class="abtn" data-pgbin="'+b.id+'">'+T('pd.geb.binnen','Binnen')+'</button>' : '<button class="abtn" data-pgweg="'+b.id+'" style="background:var(--card2);color:var(--txt);border:1px solid var(--line);">'+T('pd.geb.weg','Weg')+'</button>')+'</div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.geb.rustig','Geen bezoekers in de rij.')+'</div>')+'</div>';
    // facilitair: de meldingen van het huis
    const open = (d.meldingen||[]).filter(m => m.status !== 'klaar');
    html += '<div class="card"><div class="k">'+T('pd.geb.fac','Facilitair')+' ('+open.length+')</div>'+
      (open.length ? open.map(m => '<div class="task"><div class="t"><b>'+esc(m.tekst)+'</b><span>'+MELD[m.soort]+' · '+T('pd.geb.verd','verdieping')+' '+m.verdieping+' · '+esc(m.status)+'</span></div>'+
        (m.status==='open' ? '<button class="abtn" data-pgmb="'+m.id+'">'+T('pd.geb.pak','Pak op')+'</button>' : '<button class="abtn" data-pgmk="'+m.id+'">'+T('pd.geb.klaar','Klaar')+'</button>')+'</div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.geb.oporde','Het huis is op orde.')+'</div>')+'</div>';
    // valet en de jetset-diensten voor de concierge
    const valet = (d.valet||[]).filter(v => v.status !== 'klaar');
    const jetset = (d.jetset||[]).filter(j => j.status !== 'afgerond');
    html += '<div class="card"><div class="k">'+T('pd.geb.jetset','Concierge en jetset')+' ('+(valet.length+jetset.length)+')</div>'+
      valet.map(v => '<div class="task"><div class="t"><b>'+esc(v.wie)+'</b><span>'+T('pd.geb.valet','valet')+' · '+esc(v.status)+'</span></div>'+
        (v.status==='gevraagd' ? '<button class="abtn" data-pgvv="'+v.id+'">'+T('pd.geb.voorrijden','Voorrijden')+'</button>' : '<button class="abtn" data-pgvk="'+v.id+'">'+T('pd.geb.klaar','Klaar')+'</button>')+'</div>').join('')+
      jetset.map(j => '<div class="task"><div class="t"><b>'+JET[j.soort]+' · '+esc(j.voorWie)+'</b><span>'+esc(j.wens)+' · '+esc(j.moment)+' · '+esc(j.status)+'</span></div>'+
/* de gebeurtenissen van vandaag: valet, jetset en bevestigingen */
        (j.status==='aangevraagd' ? '<button class="abtn" data-pgjb="'+j.id+'">'+T('pd.geb.bevestig','Bevestig')+'</button>' : '<button class="abtn" data-pgja="'+j.id+'">'+T('pd.geb.afgerond','Afgerond')+'</button>')+'</div>').join('')+
      ((valet.length+jetset.length) ? '' : '<div class="s-1sydj7f">'+T('pd.geb.geenjetset','Geen open verzoeken.')+'</div>')+'</div>';
    wrap.innerHTML = html;
    const doe = (sel, body) => wrap.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      const { pad, data } = body(b.dataset);
      try { await API.call(pad, data); laadGebouwPda(); } catch(e){ toast(e.message); }
    }));
    doe('data-pgbin', ds => ({ pad: '/supplier/gebouw/bezoeker/status', data: { id: ds.pgbin, status: 'binnen' } }));
    doe('data-pgweg', ds => ({ pad: '/supplier/gebouw/bezoeker/status', data: { id: ds.pgweg, status: 'vertrokken' } }));
    doe('data-pgmb', ds => ({ pad: '/supplier/gebouw/melding/status', data: { id: ds.pgmb, status: 'bezig' } }));
    doe('data-pgmk', ds => ({ pad: '/supplier/gebouw/melding/status', data: { id: ds.pgmk, status: 'klaar' } }));
    doe('data-pgvv', ds => ({ pad: '/supplier/gebouw/valet/status', data: { id: ds.pgvv, status: 'voorgereden' } }));
    doe('data-pgvk', ds => ({ pad: '/supplier/gebouw/valet/status', data: { id: ds.pgvk, status: 'klaar' } }));
    doe('data-pgjb', ds => ({ pad: '/supplier/gebouw/jetset/status', data: { id: ds.pgjb, status: 'bevestigd' } }));
    doe('data-pgja', ds => ({ pad: '/supplier/gebouw/jetset/status', data: { id: ds.pgja, status: 'afgerond' } }));
  }

  // ---- de marina op zak: steiger, brandstof, service en de concierge ----
  let pdMar = null;
  const heeftMarina = () => heeftModule('marina');
  async function laadMarinaPda(){
    if (!heeftMarina()) return;
    try { pdMar = await API.call('/supplier/marina', {}); } catch(e){ pdMar = null; return laadMislukt('#marinaPdaWrap', 'card', e, laadMarinaPda); }
    renderMarinaPda();
  }
  function renderMarinaPda(){
    const tabBtn = document.getElementById('tabMarina');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftMarina());
    const wrap = $('#marinaPdaWrap'); if (!wrap) return;
    if (!heeftMarina()){ wrap.innerHTML = ''; return; }
    if (!pdMar){ wrap.innerHTML = '<div class="card">…</div>'; laadMarinaPda(); return; }
    const d = pdMar;
    const SVC = { hijs: 'Hijskraan', helling: 'Hellingbaan', onderhoud: 'Onderhoud', schoonmaak: 'Schoonmaak' };
    const CON = { tender: 'Tender', catering: 'Catering aan boord', crew: 'Crew voor een dag', 'charter-transfer': 'Charter-transfer' };
    let html = '';
    // de steiger: bezetting in een oogopslag
    const vrij = (d.ligplaatsen||[]).filter(p => !p.boot);
    html += '<div class="card"><div class="k">'+T('pd.mr.steiger','De steiger')+' ('+d.kpi.bezet+' van '+d.kpi.ligplaatsen+')</div>'+
      '<div class="s-1sydj7f">'+(vrij.length ? T('pd.mr.vrij','Vrij:')+' '+vrij.map(p=>p.id+' (tot '+p.lengteMax+' m)').join(' · ') : T('pd.mr.vol','De haven ligt vol.'))+'</div></div>';
    // de brandstofsteiger
    const tanken = (d.brandstof||[]).filter(b => b.status === 'gevraagd');
    html += '<div class="card"><div class="k">'+T('pd.mr.brand','Brandstof')+' ('+tanken.length+')</div>'+
      (tanken.length ? tanken.map(b => '<div class="task"><div class="t"><b>'+esc(b.boot)+'</b><span>'+esc(b.soort)+' · '+b.liters+' l</span></div><button class="abtn" data-pmbk="'+b.id+'">'+T('pd.mr.getankt','Getankt')+'</button></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.mr.geenbrand','Niemand aan de pomp.')+'</div>')+'</div>';
    // service en de helling
    const werk = (d.service||[]).filter(s => s.status !== 'klaar');
    html += '<div class="card"><div class="k">'+T('pd.mr.svc','Service en de helling')+' ('+werk.length+')</div>'+
      (werk.length ? werk.map(s => '<div class="task"><div class="t"><b>'+esc(s.boot)+'</b><span>'+SVC[s.soort]+' · '+esc(s.wens)+' · '+esc(s.status)+'</span></div>'+
        (s.status==='open' ? '<button class="abtn" data-pmsb="'+s.id+'">'+T('pd.mr.pak','Pak op')+'</button>' : '<button class="abtn" data-pmsk="'+s.id+'">'+T('pd.mr.klaar','Klaar')+'</button>')+'</div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.mr.geensvc','De werf ligt er netjes bij.')+'</div>')+'</div>';
    // de marina-concierge
    const con = (d.concierge||[]).filter(c => c.status !== 'afgerond');
    html += '<div class="card"><div class="k">'+T('pd.mr.con','Marina-concierge')+' ('+con.length+')</div>'+
      (con.length ? con.map(c => '<div class="task"><div class="t"><b>'+CON[c.soort]+' · '+esc(c.voorWie)+'</b><span>'+esc(c.wens)+' · '+esc(c.moment)+' · '+esc(c.status)+'</span></div>'+
        (c.status==='aangevraagd' ? '<button class="abtn" data-pmcb="'+c.id+'">'+T('pd.mr.bevestig','Bevestig')+'</button>' : '<button class="abtn" data-pmca="'+c.id+'">'+T('pd.mr.afgerond','Afgerond')+'</button>')+'</div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.mr.geencon','Geen open verzoeken.')+'</div>')+'</div>';
    wrap.innerHTML = html;
    const doe = (sel, body) => wrap.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', async () => {
      const { pad, data } = body(b.dataset);
      try { await API.call(pad, data); laadMarinaPda(); } catch(e){ toast(e.message); }
    }));
    doe('data-pmbk', ds => ({ pad: '/supplier/marina/brandstof/klaar', data: { id: ds.pmbk } }));
    doe('data-pmsb', ds => ({ pad: '/supplier/marina/service/status', data: { id: ds.pmsb, status: 'bezig' } }));
    doe('data-pmsk', ds => ({ pad: '/supplier/marina/service/status', data: { id: ds.pmsk, status: 'klaar' } }));
    doe('data-pmcb', ds => ({ pad: '/supplier/marina/concierge/status', data: { id: ds.pmcb, status: 'bevestigd' } }));
    doe('data-pmca', ds => ({ pad: '/supplier/marina/concierge/status', data: { id: ds.pmca, status: 'afgerond' } }));
  }

  /* LADEN MISLUKT: ZEG HET, EN STOP. Een laadfunctie die hier haar tekenfunctie
     weer aanroept, laadt opnieuw zolang de gegevens leeg zijn: een eindeloze lus
     (test/laadlus.test.js). De knop laat de mens bepalen wanneer het opnieuw gaat. */
  function laadMislukt(doel, klas, e, opnieuw){
    const el = $(doel); if (!el) return;
    el.innerHTML = '<div class="'+klas+'"><p></p><button class="abtn" type="button">'+T('laden.opnieuw','Probeer opnieuw')+'</button></div>';
    el.querySelector('p').textContent = (e && e.message) || T('laden.mislukt','Laden lukte niet.');
    el.querySelector('button').addEventListener('click', opnieuw);
  }

  // ---- de verzekeraar op zak: adviesvragen, declaraties, pas-controle ----
  let pdPol = null, pdPolZorg = null;
  const heeftPolis = () => heeftModule('verzekeraar');
  async function laadPolisPda(){
    if (!heeftPolis()) return;
    try {
      pdPol = await API.call('/supplier/polis', {});
      pdPolZorg = await API.call('/supplier/zorgpolis', {});
    } catch(e){ pdPol = pdPolZorg = null; return laadMislukt('#polisPdaWrap', 'card', e, laadPolisPda); }
    renderPolisPda();
  }
  function renderPolisPda(){
    const tabBtn = document.getElementById('tabPolis');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftPolis());
    const wrap = $('#polisPdaWrap'); if (!wrap) return;
    if (!heeftPolis()){ wrap.innerHTML = ''; return; }
    if (!pdPol || !pdPolZorg){ wrap.innerHTML = '<div class="card">…</div>'; laadPolisPda(); return; }
    let html = '';
    // open adviesvragen: de adviseur schrijft het advies zelf, ook op zak
    const open = (pdPol.aanvragen||[]).filter(a => a.status === 'aangevraagd');
    html += '<div class="card"><div class="k">'+T('pd.pol.advies','Adviesvragen')+' ('+open.length+')</div>'+
      (open.length ? open.map(a => '<div class="task"><div class="t"><b>'+esc(a.klant)+' · '+esc(a.product)+'</b><span>'+esc(a.situatie)+'</span></div></div>'+
        '<div class="s-59h8ju"><input data-ppat="'+a.id+'" placeholder="'+T('pd.pol.schrijf','Het advies (van u, niet van het systeem)')+'" maxlength="240" class="s-wx0hqg">'+
        '<button class="abtn" data-ppak="'+a.id+'">'+T('pd.pol.klaar','Advies klaar')+'</button></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.pol.geenadvies','Geen open adviesvragen.')+'</div>')+'</div>';
    // declaraties: goedkeuren met een tik, afwijzen alleen met een reden
    const decl = (pdPolZorg.declaraties||[]).filter(x => x.status === 'ingediend');
    html += '<div class="card"><div class="k">'+T('pd.pol.decl','Declaraties')+' ('+decl.length+')</div>'+
      (decl.length ? decl.map(x => '<div class="task"><div class="t"><b>'+esc(x.codenaam)+' · '+esc(x.omschrijving)+'</b><span>'+eur(x.bedrag)+'</span></div>'+
        '<button class="abtn" data-ppdg="'+x.id+'">'+T('pd.pol.goed','Keur goed')+'</button></div>'+
        '<div class="s-59h8ju"><input data-ppdr="'+x.id+'" placeholder="'+T('pd.pol.reden','Reden bij afwijzen')+'" maxlength="160" class="s-wx0hqg">'+
        '<button class="abtn" data-ppda="'+x.id+'" style="background:var(--card2);color:var(--txt);border:1px solid var(--line);">'+T('pd.pol.af','Wijs af')+'</button></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.pol.geendecl','Geen open declaraties.')+'</div>')+'</div>';
    // de pas-controle
    html += '<div class="card"><div class="k">'+T('pd.pol.pas','Pas-controle')+'</div>'+
      '<div class="s-1stuony"><input id="ppPas" placeholder="ZP-XXXX" maxlength="12" style="flex:1;background:var(--card2);border:1px solid var(--line);border-radius:0;color:var(--txt);font:inherit;font-size:0.85rem;padding:0.45rem 0.6rem;text-transform:uppercase;">'+
      '<button class="abtn" id="ppGo">'+T('pd.pol.check','Controleer')+'</button></div>'+
      '<div id="ppUit" class="s-1sydj7f"></div></div>';
    wrap.innerHTML = html;
    const doe2 = (sel, fn) => wrap.querySelectorAll('['+sel+']').forEach(b => b.addEventListener('click', () => fn(b.dataset)));
    doe2('data-ppak', async ds => {
      try { await API.call('/supplier/polis/zet', { id: ds.ppak, status: 'advies-klaar', advies: (wrap.querySelector('[data-ppat="'+ds.ppak+'"]')||{}).value }); laadPolisPda(); } catch(e){ toast(e.message); }
    });
    doe2('data-ppdg', async ds => {
      try { await API.call('/supplier/zorgpolis/declaratie/beslis', { id: ds.ppdg, besluit: 'goedgekeurd', door: (me && me.name) || '' }); laadPolisPda(); } catch(e){ toast(e.message); }
    });
    doe2('data-ppda', async ds => {
      try { await API.call('/supplier/zorgpolis/declaratie/beslis', { id: ds.ppda, besluit: 'afgewezen', reden: (wrap.querySelector('[data-ppdr="'+ds.ppda+'"]')||{}).value, door: (me && me.name) || '' }); laadPolisPda(); } catch(e){ toast(e.message); }
    });
    const go = wrap.querySelector('#ppGo');
    if (go) go.addEventListener('click', async () => {
      try { const r = await API.call('/supplier/zorgpolis/pas', { pas: (wrap.querySelector('#ppPas')||{}).value });
        wrap.querySelector('#ppUit').textContent = (r.actief ? T('pd.pol.actief','Actief') : T('pd.pol.niet','Niet actief')) + ' · ' + r.pakket + ' · ' + r.codenaam;
      } catch(e){ const u = wrap.querySelector('#ppUit'); if (u) u.textContent = e.message; }
    });
  }


  /* ---------- stappen-gate: sector -> bedrijf -> wie -> pincode ----------
     De PDA staat vast op een bedrijf: na de eerste keuze onthoudt het apparaat
     het bedrijf en opent hij direct op het eigen team. Inloggen kan alleen wie
     door de werkgever is uitgenodigd en zich heeft aangemeld (dan sta je in het
     team), met de eigen pincode. */
  function pdaBedrijf(){
    try { const c = String(localStorage.getItem('rtg_pda_bedrijf') || '').toUpperCase(); return geldigeBedrijfscode(c) ? c : null; } catch(e){ return null; }
  }
  function stepStart(){
    // 1x aanmelden is de gewone ingang: log één keer in met uw eigen RTG-account
    // en u landt meteen op de juiste bedrijfspagina. Een vast apparaat in de zaak
    // (QR / ?bedrijf=CODE, of een onthouden bedrijf) houdt de naam-en-pincode-ingang.
    const qs = new URLSearchParams(location.search);
    if (qs.get('kantoor') != null){ stepKantoor(); return; }
    const qb = String(qs.get('bedrijf') || '').toUpperCase();
    if (geldigeBedrijfscode(qb)){ stepWie(null, qb); return; }
    const vast = pdaBedrijf();
    if (vast) stepWie(null, vast);
    else stepLogin();
  }
  // The shared access canvas changes presentation, never account authority.
  function stepLogin(){
    kantoorStop();
    teamAccessView('login', 'pd.access.welcome', 'Welkom bij uw team.',
      'pd.access.loginhelp', 'Log in met uw persoonlijke RTG-account om verder te gaan naar uw werkplek.');
    formulierLogin();
  }
  // Aanmelden bij een bedrijf: bedrijfsnaam + kassacode (van de werkgever) +
  // het eigen RTG-account + een zelfgekozen pincode. Daarna landt u meteen.
  function stepAanmelden(){
    teamAccessView('join', 'pd.access.join', 'Sluit u aan bij uw team.',
      'pd.access.joinhelp', 'Gebruik de gegevens van uw werkgever en uw eigen RTG-account. Kies daarna een pincode voor het apparaat op uw werkplek.');
    $('#gateStep').innerHTML = teamBack('jaBack')+
      '<form class="lform" id="joinForm" autocomplete="on">'+
        teamField('jaBedrijf', 'pd.ja.bedrijf', 'Bedrijfsnaam', 'text', 'autocomplete="organization" required')+
        teamField('jaCode', 'pd.ja.code', 'Kassacode van uw werkgever', 'text', 'autocapitalize="characters" spellcheck="false" required')+
        teamField('jaUser', 'pd.li.user', 'E-mail of gebruikersnaam', 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false" required')+
        teamField('jaPass', 'pd.ja.rtgpass', 'Wachtwoord van uw RTG-account', 'password', 'autocomplete="current-password" required')+
        teamField('jaPin', 'pd.ja.pin', 'Kies een pincode van 4 cijfers', 'password', 'inputmode="numeric" minlength="4" maxlength="4" pattern="[0-9]{4}" autocomplete="new-password" required')+
        '<div class="access-error" id="jaErr" role="alert" data-i18n-ignore></div>'+
        '<button class="access-primary" type="submit">'+teamText('pd.access.joingo', 'Ik meld mij aan bij mijn team.')+'</button>'+
      '</form><p class="lhint">'+teamText('pd.access.accounthelp', 'Heeft u nog geen RTG-account? Maak dit eerst aan. Daarna kunt u zich hier bij uw team aanmelden.')+'</p>'+
      '<a class="access-secondary" href="/apps/app.html">'+teamText('pd.access.account', 'Ik wil een RTG-account aanmaken.')+'</a>';
    $('#jaBack').addEventListener('click', stepLogin);
    $('#joinForm').addEventListener('submit', async e => {
      e.preventDefault();
      $('#jaErr').textContent = '';
      const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      try {
        await API.call('/supplier/staff/join', { bedrijf: $('#jaBedrijf').value.trim(), kassacode: $('#jaCode').value.trim(),
          login: $('#jaUser').value.trim(), password: $('#jaPass').value, pin: $('#jaPin').value.trim() });
        // aangemeld: log meteen in met hetzelfde account en land op het bedrijf
        await mijnLogin($('#jaUser').value.trim(), $('#jaPass').value);
      } catch(err){ $('#jaErr').textContent = err.message || T('pd.mis','Er ging iets mis.'); btn.disabled = false; }
    });

  }
  // Wachtwoord vergeten: stuurt de herstelmail; verder gaat het via de leden-app.
  function stepForgot(){
    teamAccessView('recovery', 'pd.access.recovery', 'We helpen u verder.',
      'pd.access.recoveryhelp', 'Vul het e-mailadres van uw RTG-account in. U ontvangt een link waarmee u uw wachtwoord opnieuw kunt instellen.');
    $('#gateStep').innerHTML = teamBack('fgBack')+
      '<form class="lform" id="forgotForm" autocomplete="on">'+
        teamField('fgEmail', 'pd.fg.email', 'Uw e-mailadres', 'email', 'autocomplete="email" autocapitalize="none" required')+
        '<div class="access-error" id="fgErr" role="alert" data-i18n-ignore></div>'+
        '<button class="access-primary" type="submit">'+teamText('pd.access.recovergo', 'Stuur mij een herstellink.')+'</button>'+
      '</form><p class="access-status" id="fgStatus" role="status"></p>';
    $('#fgBack').addEventListener('click', stepLogin);
    $('#forgotForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      try { await API.call('/auth/forgot', { email: $('#fgEmail').value.trim() });
        $('#fgStatus').innerHTML = teamText('pd.fg.ok','Als dit adres bij ons bekend is, is de herstel-link onderweg.');
      } catch(err){ $('#fgErr').textContent = err.message || T('pd.mis','Er ging iets mis.'); btn.disabled = false; }
    });

  }
  // Inloggen met het RTG-account en landen op de juiste bedrijfspagina.
  async function mijnLogin(login, password, bedrijf){
    const d = await API.call('/supplier/mijn/login', { login, password, bedrijf: bedrijf || '' });
    // met de tweede factor aan eerst de code (personeel-03b.js, stapCode)
    if (d.tweedeFactorNodig) return stapCode(d, bedrijf);
    await landMijn(d);
  }

  // Land (of wissel) naar een van de eigen werkplekken: sessie zetten en de app openen.
  async function landMijn(d){
    onthoudBedrijf(d.supplier);
    API.token = d.token; state = d.state; code = d.supplier.code;
    me = { name: d.actor.name, role: d.actor.role, staffId: d.actor.staffId };
    mijnPosities = d.posities || [];
    try { localStorage.setItem('rtg_pda_token', API.token); localStorage.setItem('rtg_pda_code', code); } catch(e){}
    week = await API.call('/supplier/schedule', {}).catch(()=>null);
    enter();
  }

  /* Meenemen (shared/uitvoer.js): het weekrooster dat onder Rooster op het
     scherm staat, met de velden LOS -- datum, dag, naam, rol en dienst -- in
     plaats van de regel "Carla Vidal 09:00-17:00" die er staat. Dit is precies
     wat /supplier/schedule teruggeeft; er wordt niets bij verzonnen, en er
     staat niemand in die niet ook op het rooster te zien is. */
  if (window.RTGUitvoer) RTGUitvoer.bron(function(){
    if (!week || !(week.days || []).length) return null;
    const rijen = [];
    week.days.forEach(function(dag){
      (dag.staff || []).forEach(function(m){
        rijen.push([dag.date, dag.label, m.name || '', m.role || '', m.shift || '']);
      });
    });
    if (!rijen.length) return null;
    return { naam: 'rooster', kolommen: ['datum','dag','naam','rol','dienst'], rijen: rijen };
  });
  /* De vaste-PDA-ingang kent niet alleen de geseede demonstratiezaken. Nieuwe
     partners worden na de eerste geldige roster-opvraag aan de lokale
     schermcatalogus toegevoegd; de server blijft de enige bron van waarheid. */
  const DEMO_BEDRIJVEN = new Set(Object.keys(BEDRIJVEN));
  let demoOmgeving = false;
  const geldigeBedrijfscode = c => /^[A-Z0-9_-]{2,32}$/.test(String(c || '').toUpperCase());

  async function laadOmgeving() {
    if (!(location.protocol === 'http:' || location.protocol === 'https:')) return;
    try {
      const r = await fetch('/api/health');
      const h = r.ok ? await r.json() : null;
      demoOmgeving = !!(h && h.omgeving === 'magnaat-test' && h.testomgeving === true);
    } catch (e) { demoOmgeving = false; }
  }

  function onthoudBedrijf(s) {
    if (!s || !geldigeBedrijfscode(s.code)) return null;
    const c = String(s.code).toUpperCase();
    BEDRIJVEN[c] = Object.assign({}, BEDRIJVEN[c] || {}, {
      name: String(s.name || s.naam || c),
      icon: (BEDRIJVEN[c] && BEDRIJVEN[c].icon) || '', type: s.type || ''
    });
    return c;
  }
/* Team access uses the same canvas and Edge as the member portal. Labels are
   translated in place: no rerender may erase credentials or repeat a request. */
  function teamText(key, source){
    return '<span data-i18n="'+esc(key)+'" data-i18n-source="'+esc(source)+'">'+esc(T(key, source))+'</span>';
  }
  function teamField(id, key, source, type, attributes){
    return '<label class="access-field" for="'+id+'">'+teamText(key, source)+
      '<input id="'+id+'" type="'+type+'" '+attributes+'></label>';
  }
  function teamBack(id){
    return '<button class="access-secondary access-back" id="'+id+'" type="button">'+teamText('pd.back','Terug')+'</button>';
  }
  function teamAccessView(view, key, title, descriptionKey, description){
    $('#gate').dataset.accessView = view;
    $('#teamAccessTitle').innerHTML = teamText(key, title);
    $('#teamAccessDescription').innerHTML = teamText(descriptionKey, description);
    $('#gate').scrollTop = 0;
  }
  /* De gewone accountinlog (met zijn tweede factor) en daarna de kantoordeur.
     Vraagt het account een tweede stap, dan loopt die via de leden-app: die
     stap nog eens nabouwen zou een tweede inlog met eigen regels zijn. */
  async function naarKantoorMetAccount(login, password){
    let d = {};
    try {
      const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login, password }) });
      d = await r.json().catch(() => ({}));
      if (!r.ok) return false;
    } catch(e){ return false; }
    if (!d.token) {
      $('#liErr').textContent = T('pd.ka.tweede','Uw account heeft toegang tot RTG Kantoor en vraagt een tweede stap. Log in via de leden-app en open daar Mijn werkplekken, Backoffice.');
      return true;
    }
    try { localStorage.setItem('rtg_member_token', d.token); } catch(e){}
    stepKantoor();
    await kantoorMetAccount(d.token);
    return true;
  }
  function formulierLogin(){
    $('#gateStep').innerHTML =
      '<form class="lform" id="loginForm" autocomplete="on">'+
        teamField('liUser', 'pd.li.user', 'E-mail of gebruikersnaam', 'text', 'autocomplete="username" autocapitalize="none" spellcheck="false" required')+
        teamField('liPass', 'pd.li.pass', 'Wachtwoord', 'password', 'autocomplete="current-password" required')+
        '<div class="access-error" id="liErr" role="alert" data-i18n-ignore></div>'+
        '<button class="access-primary" type="submit">'+teamText('pd.access.logingo','Ga verder naar mijn werkplek.')+'</button>'+
      '</form><div class="llinks">'+
        '<button class="access-link" id="toJoin" type="button">'+teamText('pd.access.joinlink','Ik wil mij aanmelden bij een bedrijf.')+'</button>'+
        '<button class="access-link" id="toForgot" type="button">'+teamText('pd.access.forgotlink','Ik ben mijn wachtwoord vergeten.')+'</button>'+
        '<button class="access-link" id="toDevice" type="button">'+teamText('pd.access.devicelink','Ik gebruik een apparaat op mijn werkplek.')+'</button>'+
      '</div>';
    $('#loginForm').addEventListener('submit', async e => {
      e.preventDefault();
      $('#liErr').textContent = '';
      const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      try { await mijnLogin($('#liUser').value.trim(), $('#liPass').value); }
      catch(err){
        btn.disabled = false;
        // geen zaak, wel kantoor: zelfde account, andere deur (pda/posities.js)
        if (err.data && err.data.kantoor && await naarKantoorMetAccount($('#liUser').value.trim(), $('#liPass').value)) return;
        $('#liErr').textContent = err.message || T('pd.badlogin','Onjuiste inloggegevens.');
      }
    });
    $('#toJoin').addEventListener('click', stepAanmelden);
    $('#toForgot').addEventListener('click', stepForgot);
    $('#toDevice').addEventListener('click', stepSector);
  }
  /* DE TWEEDE STAP (N19). Staat de tweede factor van het account aan, dan geeft
     het wachtwoord alleen een bewijs, en DEZELFDE route ruilt dat met een code
     om (server/routes/supplier/pda/posities-inlog.js). Het gevraagde bedrijf
     reist mee. Een verlopen bewijs brengt u terug naar het wachtwoord. Zelfde
     veld als de leden-app en de techniekpagina: een code of een herstelcode. */
  function stapCode(d, bedrijf){
    teamAccessView('second', 'pd.access.second', 'Bevestig dat u het bent.',
      'pd.access.secondhelp', 'Vul de code uit uw authenticator-app of een van uw herstelcodes in.');
    $('#gateStep').innerHTML = teamBack('tcBack')+
      '<form class="lform" id="codeForm" autocomplete="off">'+
        teamField('tcCode', 'pd.tc.code', 'Code uit uw authenticator of herstelcode', 'text',
          'autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" '+
          'aria-label="'+esc(T('pd.tc.code', 'Code uit uw authenticator of herstelcode'))+'" data-i18n-aria="pd.tc.code" required')+
        '<div class="access-error" id="tcErr" role="alert" data-i18n-ignore></div>'+
        '<button class="access-primary" type="submit">'+teamText('pd.access.codego', 'Bevestig en ga naar mijn werkplek.')+'</button>'+
      '</form>';
    $('#tcBack').addEventListener('click', stepLogin);
    $('#codeForm').addEventListener('submit', async e => {
      e.preventDefault();
      $('#tcErr').textContent = '';
      const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
      try {
        const r = await API.call('/supplier/mijn/login', { bewijs: d.bewijs, code: $('#tcCode').value.trim(), bedrijf: bedrijf || '' });
        await landMijn(r);
        if (r.let) toast(r.let);   // bijvoorbeeld: nog twee herstelcodes over
      } catch(err){
        btn.disabled = false; $('#tcCode').value = '';
        // verlopen of niet meer geldig: terug naar het wachtwoord, met de reden
        if (err.status === 401) { stepLogin(); $('#liErr').textContent = err.message; return; }
        $('#tcErr').textContent = err.data && err.data.kantoor
          ? T('pd.ka.tweede', 'Uw account heeft toegang tot RTG Kantoor en vraagt een tweede stap. Log in via de leden-app en open daar Mijn werkplekken, Backoffice.')
          : (err.message || T('pd.mis', 'Er ging iets mis.'));
      }
    });
    try { $('#tcCode').focus(); } catch(e){}
  }
/* MIJN TIJD (VRIJHEID.md): de tab waarin een medewerker zijn eigen tijd ziet
   en vraagt. Alles komt van /api/staff/tijd*, en de persoon komt daar uit de
   SESSIE -- dit scherm stuurt nooit mee wie er vraagt.

   Twee dingen die hier met opzet zo staan. Een saldo dat het systeem niet kent
   staat er als "niet bekend" MET de reden, nooit als nul. En wat het systeem
   niet weet (geen verantwoordelijkheden, geen feestdagen) staat onderaan even
   groot als de rest: een verzoek dat daarop afketst, hoort uit te leggen
   waarom. Dit deel staat tussen twee hele functies (na personeel-03b.js); openTab
   in personeel-25.js roept laadTijd aan. */
  let tijdData = null, tijdFout = '', tijdKeuze = 'STATUTORY_LEAVE';
  const TIJD_KEUZES = {
    STATUTORY_LEAVE: ['VRIJE_DAG', 'Vakantie'], RTG_DAY: ['VRIJE_DAG', 'RTG Day'],
    SPECIAL_LEAVE: ['VRIJE_DAG', 'Bijzonder verlof'], UNPAID_LEAVE: ['VRIJE_DAG', 'Onbetaald verlof'],
    EERDER: ['EERDER_WEG', 'Eerder weg'], LATER: ['LATER_BEGINNEN', 'Later beginnen']
  };
  const TIJD_STAND = { AUTO_APPROVED: 'goedgekeurd', APPROVED: 'goedgekeurd', SCHEDULED: 'ingepland',
    HUMAN_REVIEW: 'bij je leidinggevende', ALTERNATIVE_PROPOSED: 'alternatief voorgesteld', DECLINED: 'niet gelukt',
    CANCELLED: 'ingetrokken', TAKEN: 'opgenomen', COMPLETED: 'afgerond', CHECKING: 'wordt bekeken', SUBMITTED: 'ingediend' };
  const TIJD_VELDEN = ['tijdDatum', 'tijdKlok', 'tijdReden'];
  const TIJD_LOOPT = ['SUBMITTED', 'CHECKING', 'HUMAN_REVIEW', 'ALTERNATIVE_PROPOSED', 'AUTO_APPROVED', 'APPROVED', 'SCHEDULED'];

  function tijdSaldo(titel, s){
    const waarde = s.recht == null ? T('pd.tijd.onbekend', 'niet bekend') : s.over + ' ' + T('pd.tijd.van', 'van') + ' ' + s.recht;
    return '<div class="task"><div class="t"><b>' + esc(titel) + ': ' + esc(String(waarde)) + '</b><span>' +
      esc(s.recht == null ? (s.reden || '') : (s.tekst || '')) + '</span></div></div>';
  }

  /* Waar je vakantierecht uit gerekend wordt: je eigen dienstverband en contract
     (kern/vrijheid/saldobron.js). Ook als het saldo nog niet te rekenen is. */
  function tijdBron(b){
    if (!b || (!b.contract && !b.dienstverband)) return '';
    const c = b.contract;
    const zin = T('pd.tijd.bron', 'Gerekend uit je eigen gegevens') + ': ' +
      (c ? c.soort + (c.urenPerWeek != null ? ', ' + c.urenPerWeek + ' ' + T('pd.tijd.upw', 'uur per week') : '') : T('pd.tijd.geencontract', 'nog geen contract')) +
      (b.dienstverband ? '; ' + T('pd.tijd.indienst', 'in dienst sinds') + ' ' + b.dienstverband.van : '') + '.';
    return '<div class="task"><div class="t"><span>' + esc(zin) + '</span></div></div>';
  }

  function renderTijd(){
    const w = $('#tijdWrap'); if (!w) return;
    if (tijdFout){ w.innerHTML = '<div class="card"><div class="t">' + esc(tijdFout) + '</div></div>'; return; }
    if (!tijdData){ w.innerHTML = '<div class="card h-zachter">' + T('pd.tijd.laden', 'Laden...') + '</div>'; return; }
    const d = tijdData, t = d.tijd, k = TIJD_KEUZES[tijdKeuze];
    const klok = k[0] === 'EERDER_WEG' ? 'vanaf' : k[0] === 'LATER_BEGINNEN' ? 'tot' : null;
    /* een herlaadbeurt wist niet wat iemand al had ingevuld */
    const bewaard = {}; TIJD_VELDEN.forEach(id => { const e = w.querySelector('#' + id); if (e) bewaard[id] = e.value; });
    w.innerHTML =
      '<div class="card"><div class="k">' + T('pd.tijd.saldo', 'Wat je hebt') + '</div>' +
        tijdSaldo(T('pd.tijd.vak', 'Vakantie'), t.vakantie) + tijdBron(t.vakantieBron) + tijdSaldo('RTG Days', t.rtgDagen) +
        (t.verjaardag ? '<div class="task"><div class="t"><b>' + T('pd.tijd.jarig', 'Je verjaardag') + (t.verjaardag.datum ? ': ' + esc(t.verjaardag.datum) : '') +
          '</b><span>' + esc(t.verjaardag.tekst || '') + '</span></div></div>' : '') +
      '</div>' +
      '<div class="card"><div class="k">' + T('pd.tijd.vraag', 'Tijd vragen') + '</div>' +
        '<div class="h-rij h-wrap h-mt40">' + Object.keys(TIJD_KEUZES).map(c =>
          '<button class="abtn' + (c === tijdKeuze ? '' : ' ghost') + '" data-tijdkeuze="' + c + '">' + T('pd.tijd.k.' + c, TIJD_KEUZES[c][1]) + '</button>').join('') + '</div>' +
        '<div class="compose h-mt40"><input type="date" id="tijdDatum" class="vlin h-flex1">' +
          (klok ? '<input type="time" id="tijdKlok" class="vlin h-flex1" aria-label="' + (klok === 'vanaf' ? 'Weg om' : 'Begin om') + '">' : '') +
          '<button id="tijdGo">' + T('pd.ad.vraag', 'Vraag aan') + '</button></div>' +
        '<div class="h-zachter h-mt40">' + (tijdKeuze === 'SPECIAL_LEAVE'
          ? T('pd.tijd.bijz', 'Alleen je leidinggevende ziet waarom; je team ziet alleen dat je afwezig bent.')
          : T('pd.ad.geenreden', 'Een reden is niet nodig.')) + '</div>' +
        (tijdKeuze === 'SPECIAL_LEAVE' ? '<input id="tijdReden" class="vlin h-volbreed h-mt40" maxlength="500" placeholder="' + T('pd.tijd.reden', 'Waarom (optioneel)') + '">' : '') +
      '</div>' +
      (t.verzoeken.length ? '<div class="card"><div class="k">' + T('pd.tijd.mijn', 'Je verzoeken') + '</div>' +
        t.verzoeken.slice().reverse().map(v => '<div class="task h-stapel"><div class="t"><b>' + esc(v.datum) + ' · ' +
          esc(T('pd.tijd.k.' + v.categorie, (TIJD_KEUZES[v.categorie] || [0, v.categorie])[1])) + ' · ' + esc(TIJD_STAND[v.stand] || v.stand) + '</b>' +
          (v.uitleg ? '<span>' + esc(v.uitleg) + '</span>' : '') +
          (v.alternatieven || []).map(a => '<span>→ ' + esc(a.zin || '') + '</span>').join('') + '</div>' +
          (TIJD_LOOPT.includes(v.stand) ? '<button class="abtn ghost h-mt40" data-tijdin="' + esc(v.id) + '">' + T('pd.tijd.in', 'Trek in') + '</button>' : '') +
          '</div>').join('') + '</div>' : '') +
      '<div class="card"><div class="k">' + T('pd.tijd.vj', 'Je verjaardag') + '</div>' +
        '<div class="h-zachter h-mt40">' + T('pd.tijd.vj.s', 'Alleen als je dat wilt. Valt hij op een vrije dag, dan is de werkdag ervoor van jou.') + '</div>' +
        '<div class="compose h-mt40"><input type="date" id="tijdVj" class="vlin h-flex1"' + (d.verjaardag ? ' value="2000-' + esc(d.verjaardag) + '"' : '') + '>' +
        '<button id="tijdVjGo">' + T('pd.tijd.bewaar', 'Bewaar') + '</button>' +
        (d.verjaardag ? '<button id="tijdVjWeg">' + T('pd.tijd.weg', 'Haal weg') + '</button>' : '') + '</div>' +
      '</div>' +
      (d.ontbreekt.length ? '<div class="card"><div class="k">' + T('pd.tijd.niet', 'Wat het systeem niet weet') + '</div>' +
        d.ontbreekt.map(o => '<div class="h-zachter h-mt40">' + esc(o) + '</div>').join('') + '</div>' : '');
    TIJD_VELDEN.forEach(id => { const e = w.querySelector('#' + id); if (e && bewaard[id]) e.value = bewaard[id]; });
    bindTijd(w);
  }

  async function tijdDoe(pad, lijf, klaar){
    try { await API.call(pad, lijf); if (klaar) toast(klaar); await laadTijd(); }
    catch(e){ toast(e.message); }
  }

  function bindTijd(w){
    w.querySelectorAll('[data-tijdkeuze]').forEach(b => b.addEventListener('click', () => { tijdKeuze = b.dataset.tijdkeuze; renderTijd(); }));
    const vj = w.querySelector('#tijdVjGo'); if (vj) vj.addEventListener('click', () => {
      const v = w.querySelector('#tijdVj').value; if (!v) return toast(T('pd.tijd.kies', 'Kies eerst een datum.'));
      tijdDoe('/staff/tijd/verjaardag', { mmdd: v.slice(5) }, T('pd.tijd.vjok', 'Bewaard.'));
    });
    const vjw = w.querySelector('#tijdVjWeg'); if (vjw) vjw.addEventListener('click', () => tijdDoe('/staff/tijd/verjaardag', { mmdd: null }));
    const go = w.querySelector('#tijdGo'); if (go) go.addEventListener('click', () => {
      if (go.disabled) return;
      const datum = w.querySelector('#tijdDatum').value; if (!datum) return toast(T('pd.tijd.kies', 'Kies eerst een datum.'));
      const k = TIJD_KEUZES[tijdKeuze], lijf = { soort: k[0], categorie: k[0] === 'VRIJE_DAG' ? tijdKeuze : 'SCHEDULE_FLEXIBILITY', datum };
      const klok = w.querySelector('#tijdKlok'), reden = w.querySelector('#tijdReden');
      if (klok){ if (!klok.value) return toast(T('pd.tijd.tijd', 'Kies ook een tijd.')); lijf[k[0] === 'EERDER_WEG' ? 'vanaf' : 'tot'] = klok.value; }
      if (reden && reden.value.trim()) lijf.reden = reden.value.trim();
      /* een sleutel per druk; de knop gaat dicht tot het antwoord er is, zodat een
         dubbeltik niet twee verzoeken wordt */
      lijf.sleutel = RTGId('tijd');
      go.disabled = true;
      API.call('/staff/tijd/verzoek', lijf).then(() => {
        /* pas na een antwoord leeg: een mislukte poging laat de invoer staan */
        TIJD_VELDEN.forEach(id => { const e = w.querySelector('#' + id); if (e) e.value = ''; });
        toast(T('pd.tijd.verstuurd', 'Verstuurd. Hieronder zie je wat er mee gebeurde.'));
        return laadTijd();
      }).catch(e => { toast(e.message); go.disabled = false; });
    });
    w.querySelectorAll('[data-tijdin]').forEach(b => b.addEventListener('click', () => tijdDoe('/staff/tijd/intrekken', { id: b.dataset.tijdin })));
  }

  async function laadTijd(){
    try { tijdData = await API.call('/staff/tijd', {}); tijdFout = ''; }
    catch(e){ tijdData = null; tijdFout = e.message; }
    renderTijd();
  }
/* BERICHTEN AAN MIJZELF: rooster gewijzigd, verlof beslist, uren nagekeken. De
   server bewaart ze in de bel van de zaak en geeft ze alleen aan mij
   (opzet/leveranciersmeldingen.js, `medewerkers`). Ze staan onder de ochtendkaart tot ik
   ze wegtik. Staat tussen twee hele functies, net als personeel-03c.js. */
  function toonBerichten(){
    const mijn = ((state && state.notifications) || []).filter(n => n.persoonlijk && !n.read);
    if (!mijn.length) return;
    $('#todayWrap').firstElementChild.insertAdjacentHTML('afterend', '<div class="card" id="pdBerichten" data-fx-open><div class="k">' + T('pd.bericht.kop', 'Voor jou') + ' (' + mijn.length + ')</div>' +
      mijn.slice(0, 8).map(n => '<div class="task"><div class="t"><b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span><span>' + timeAgo(n.at) + '</span></div></div>').join('') +
      '<button class="abtn ghost h-mt50" id="pdBerichtenGezien">' + T('pd.bericht.gezien', 'Gelezen') + '</button></div>');
    $('#pdBerichtenGezien').addEventListener('click', async () => {
      try { await API.call('/supplier/notifications/read', { ids: mijn.map(n => n.id) }); await refresh(); }
      catch(e){ toast(e.message); }
    });
  }
/* VERGETEN UIT TE KLOKKEN: ik geef zelf mijn eindtijd door, een manager kijkt hem
   na (routes/staff/klok-herstel.js). Een dienst die nog loopt en korter dan twaalf
   uur duurt, is gewoon mijn dienst en staat hier niet. */
  function toonKlokherstel(){
    const lijst = ((zaken && zaken.herstel) || []).filter(e => e.stand !== 'open' || Date.now() - new Date(e.in) > 12 * 3600000);
    if (!lijst.length) return;
    const op = iso => new Date(iso).toLocaleString(document.documentElement.lang || undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const zet = iso => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
    $('#todayWrap').firstElementChild.insertAdjacentHTML('afterend', '<div class="card" id="pdKlokherstel" data-fx-open><div class="k">' + T('pd.herstel.kop', 'Vergeten uit te klokken?') + '</div>' + lijst.map(e =>
      '<div class="task"><div class="t"><b>' + T('pd.herstel.van', 'Ingeklokt op') + ' ' + op(e.in) + '</b><span>' + (e.stand === 'wacht' ? T('pd.herstel.wacht', 'Doorgegeven') + ': ' + op(e.out) + '. ' + T('pd.herstel.wacht2', 'Je manager kijkt dit na.')
        : e.stand === 'afgewezen' ? T('pd.herstel.nee', 'Afgekeurd') + ': ' + esc(e.reden || '') : T('pd.herstel.open', 'Je bent nog niet uitgeklokt.')) + '</span></div></div>' +
      '<label class="s">' + T('pd.herstel.eind', 'Hoe laat was je klaar?') + '<input class="veld" type="datetime-local" data-herstel="' + esc(e.id) + '" value="' + zet(e.out || e.in) + '"></label>' +
      '<button class="abtn h-mt50" data-herstelzet="' + esc(e.id) + '">' + (e.stand === 'wacht' ? T('pd.herstel.wijzig', 'Wijzig eindtijd') : T('pd.herstel.geef', 'Geef eindtijd door')) + '</button>').join('') + '</div>');
    document.querySelectorAll('[data-herstelzet]').forEach(b => b.addEventListener('click', async () => {
      const uit = new Date($('[data-herstel="' + b.dataset.herstelzet + '"]').value);
      if (isNaN(uit)) return toast(T('pd.herstel.leeg', 'Vul een datum en tijd in.'));
      b.disabled = true;
      try { await API.call('/staff/klok/voorstel', { id: b.dataset.herstelzet, uit: uit.toISOString() });
        toast(T('pd.herstel.klaar', 'Doorgegeven. Je manager kijkt het na.')); await refresh(); }
      catch(e){ b.disabled = false; toast(e.message); }
    }));
  }
/* De apparaatpoort: bedrijf, medewerker en pincode; daarna de kantoorpoort. */
  function stepSector(){
    kantoorStop();
    teamAccessView('device','pd.access.device','Uw werkplek.', 'pd.access.devicehelp','Vul de bedrijfscode van uw werkgever in. Daarna kunt u met uw naam en pincode inloggen.');
    const direct = teamBack('deviceBack')+'<form class="lform" id="vastBedrijf" autocomplete="off">' +
      teamField('vastCode','pd.code','Bedrijfscode','text','autocapitalize="characters" spellcheck="false" maxlength="32" required') +
      '<button class="prim" type="submit">'+teamText('pd.openbedrijf','Open bedrijf')+'</button></form>' +
      '<div class="lhint">'+teamText('pd.codehint','Gebruik de code van uw werkgever. Nieuwe RTG-partners werken hier direct, zonder dat deze app hoeft te worden aangepast.')+'</div>';
    const voorbeelden = demoOmgeving ? '<div class="glist compact">' + SECTORS.map(s =>
      '<button class="gbtn" data-sec="'+s.id+'"><span class="ic">'+(window.RTGGlyf?RTGGlyf.svgHTML(s.icon):'')+'</span><span><b>'+(lang()==='en'?s.en:s.nl)+'</b><span>'+s.sub+'</span></span></button>'
    ).join('') +
      '</div>' : '';
    $('#gateStep').innerHTML = direct + voorbeelden +
      '<div class="glist compact"><button class="gbtn" id="gKantoor"><span class="ic"></span><span><b>'+teamText('pd.kantoor','RTG Kantoor')+'</b><span>'+teamText('pd.kantoor.sub','Aanmelden en meewerken, ook vanuit huis')+'</span></span></button></div>';
    $('#deviceBack').addEventListener('click',stepLogin);
    $('#vastBedrijf').addEventListener('submit', e => {
      e.preventDefault(); const c = String($('#vastCode').value || '').trim().toUpperCase();
      if (!geldigeBedrijfscode(c)) { toast(T('pd.badcode','Controleer de bedrijfscode.')); return; }
      stepWie(null, c);
    });
    document.querySelectorAll('[data-sec]').forEach(b => b.addEventListener('click', () => stepBedrijf(b.dataset.sec)));
    $('#gKantoor').addEventListener('click', stepKantoor);
  }
  function stepBedrijf(secId){
    const sec = SECTORS.find(s => s.id === secId);
    $('#gateStep').innerHTML = '<button class="gback" id="gb1">← '+teamText('pd.back','Terug')+'</button><div class="glist">' + sec.codes.map(c =>
      '<button class="gbtn" data-bedrijf="'+c+'"><span class="ic">'+(window.RTGGlyf?RTGGlyf.svgHTML(sec.icon):'')+'</span><span><b>'+BEDRIJVEN[c].name+'</b><span>'+teamText('pd.choose','Kies uw bedrijf')+'</span></span></button>'
    ).join('') + '</div>';
    $('#gb1').addEventListener('click', stepSector);
    document.querySelectorAll('[data-bedrijf]').forEach(b => b.addEventListener('click', () => stepWie(secId, b.dataset.bedrijf)));
  }
  async function stepWie(secId, c){
    let roster = { staff: [] };
    try { roster = await API.call('/supplier/roster', { code: c }); }
    catch(e){ toast(T('pd.needserver','Start de server om in te loggen.')); return; }
    onthoudBedrijf(roster.supplier || { code: c, name: c });
    // dit apparaat staat nu vast op dit bedrijf
    try { localStorage.setItem('rtg_pda_bedrijf', c); } catch(e){}
    teamAccessView('team','pd.access.team','Kies uw naam.', 'pd.access.teamhelp','Kies uw eigen account om veilig verder te gaan met uw pincode.');
    $('#gateStep').innerHTML =
      '<div class="s-1cyqjye">'+
        '<div class="s-papaze"><b>'+BEDRIJVEN[c].icon+' '+esc(BEDRIJVEN[c].name)+'</b><div class="s-1pkrthn">'+teamText('pd.vast','Deze PDA staat op dit bedrijf')+'</div></div>'+
        '<button class="gback s-40wpk4" id="gbSwitch">'+teamText('pd.switch','Ander bedrijf')+'</button>'+
      '</div><div class="glist">' + (roster.staff||[]).map(m =>
      '<button class="gbtn" data-wie="'+m.id+'" data-nm="'+esc(m.name)+'"><span class="ic">'+(m.role==='manager'?'':'')+'</span><span><b>'+m.name+'</b><span>'+(m.role==='manager'?'Manager':teamText('pd.staff','Medewerker'))+'</span></span></button>'
    ).join('') + '</div>'+
      '<div class="s-191f2bw">'+teamText('pd.nieuw','Nieuw? Vraag uw werkgever om een kassacode en meld u eenmalig aan in de leverancier-app.')+'</div>';
    $('#gbSwitch').addEventListener('click', () => {
      try { localStorage.removeItem('rtg_pda_bedrijf'); } catch(e){}
      stepSector();
    });
    document.querySelectorAll('[data-wie]').forEach(b => b.addEventListener('click', () => stepPin(secId, c, Number(b.dataset.wie), b.dataset.nm)));
  }
  function stepPin(secId, c, staffId, nm){
    teamAccessView('pin','pd.access.pin','Welkom terug.', 'pd.access.pinhelp','Vul uw persoonlijke pincode in om uw werkplek te openen.');
    $('#gateStep').innerHTML = '<button class="gback" id="gb3">← '+teamText('pd.back','Terug')+'</button>'+
      '<div class="s-w1gyni"><b>'+esc(nm)+'</b> · '+BEDRIJVEN[c].name+'</div>'+
      '<div class="pinrow"><input id="pinInp" aria-label="'+T('pd.access.pinlabel','Uw viercijferige pincode')+'" data-i18n-aria="pd.access.pinlabel" type="password" inputmode="numeric" maxlength="4" placeholder="••••" autocomplete="off"><button id="pinGo">'+teamText('pd.login','Inloggen')+'</button></div>'+
      (demoOmgeving && DEMO_BEDRIJVEN.has(c) ? '<div class="pd-demo-hint">'+T('pd.pinhint','Magnaat Test: manager 1234, medewerker 5678.')+'</div>' : '');
    $('#gb3').addEventListener('click', () => stepWie(secId, c));
    // de werkplek-zone kan om een positie vragen: dan een keer ophalen en
    // opnieuw proberen; de server vergelijkt en bewaart er niets van
    const vraagPositie = () => new Promise(af => {
      if (!navigator.geolocation) return af(null);
      navigator.geolocation.getCurrentPosition(
        p => af({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => af(null), { enableHighAccuracy: true, timeout: 8000 });
    });
    const go = async () => {
      try {
        const body = { code: c, staffId, pin: $('#pinInp').value };
        let d;
        try { d = await API.call('/supplier/login', body); }
        catch(e1){
          if (!(e1.data && e1.data.locatieNodig)) throw e1;
          const pos = await vraagPositie();
          if (!pos) throw e1;
          d = await API.call('/supplier/login', Object.assign({ positie: pos }, body));
        }
        API.token = d.token; state = d.state; code = c;
        me = { name: d.state.actor.name, role: d.state.actor.role, staffId: d.state.actor.staffId };
        try { localStorage.setItem('rtg_pda_token', API.token); localStorage.setItem('rtg_pda_code', code); } catch(e2){}
        week = await API.call('/supplier/schedule', {}).catch(()=>null);
        enter();
        // Rahul denkt mee (agenda, uren, zorgprofiel): een advies, nooit een slot
        API.call('/supplier/werkadvies', {}).then(a => { if (a && a.advies) toast('' + a.advies.tekst); }).catch(()=>{});
      } catch(e){ toast(e.message || T('pd.badpin','Onjuiste pincode.')); }
    };
    $('#pinGo').addEventListener('click', go);
    $('#pinInp').addEventListener('keydown', e => { if (e.key==='Enter') go(); });
    $('#pinInp').focus();
  }

  /* ---------- de kantoor-modus: de oude kantoor-PDA, nu een ingang hier ----------
     Kantoormensen zijn geen zaak-personeel: zij melden zich met de kantoorcode,
     kiezen hun kamer en werkplek (thuis of kantoor) en houden de kamerchat bij.
     Het volledige kantoor (taken, statistieken, boardroom) blijft kantoren.html. */
  let kaToken = null, kaDienst = null, kaTimer = null;
  try { kaToken = localStorage.getItem('rtg_office_token'); } catch(e){}
  try { kaDienst = JSON.parse(localStorage.getItem('rtg_kantoor_dienst') || 'null'); } catch(e){}
  const kaApi = (pad, body) => fetch('/api/office/' + pad, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kaToken },
    body: JSON.stringify(body || {})
  }).then(async r => { const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || T('pd.mis','Er ging iets mis.')); return d; });
  function kantoorStop(){ if (kaTimer){ clearInterval(kaTimer); kaTimer = null; } }
  // het terug-adres van een kantoren-deeplink (?kamer=...): alleen eigen paden
  function kaTerugPad(){
    const t = new URLSearchParams(location.search).get('terug') || '';
    return (t.startsWith('/') && !t.startsWith('//')) ? t : null;
  }
  function stepKantoor(){
    kantoorStop();
    if (kaToken){ enterKantoor().catch(() => toonKantoorLogin()); return; }
    toonKantoorLogin();
  }
  function toonKantoorLogin(){
    teamAccessView('office','pd.access.office','Welkom bij RTG Kantoor.', 'pd.access.officehelp','Gebruik uw toegangscode voor kantoor. Is tweestapsverificatie ingesteld? Vul dan ook de code uit uw authenticator in.');
    // het codevak opent alleen als de server zegt dat de code hier opent (B10)
    $('#gateStep').innerHTML = '<button class="gback" id="kaTerug">← '+teamText('pd.back','Terug')+'</button>'+
      '<div class="card"><div id="kaCodeVak" hidden><div class="k">'+teamText('pd.ka.code','Kantoorcode')+'</div>'+
      '<div class="pinrow h-mt60 rtg-duimeind"><input id="kaCode" data-i18n-aria="pd.ka.code" aria-label="Kantoorcode" type="password" autocomplete="current-password" style="letter-spacing:0.1em;" placeholder="&bull;&bull;&bull;&bull;">'+
      /* Binnenkomen is de hoofdhandeling (GRAMMATICA.md), voor vier poorten. */
      '<button id="kaGo" class="hoofd" data-hoofdactie>'+teamText('pd.ka.binnen','Binnen')+'</button></div>'+
      '<div class="k h-mt70">'+teamText('pd.ka.totp','TOTP-code (alleen als die is ingesteld)')+'</div>'+
      '<input class="hin h-mt40" id="kaTotp" data-i18n-aria="pd.ka.totp" aria-label="TOTP-code (alleen als die is ingesteld)" inputmode="numeric" autocomplete="one-time-code" placeholder="123456"></div>'+
      '<div id="kaDeurVak"></div>'+
      '<div id="kaFout" class="s-q87hn8"></div></div>';
    $('#kaTerug').addEventListener('click', stepSector);
/* de kantoorinlog: de code (buiten productie), de ene accountdeur en de uitnodiging */
    const go = async () => {
      $('#kaFout').textContent = '';
      try {
        const r = await fetch('/api/office/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: $('#kaCode').value.trim(), totp: $('#kaTotp').value.trim() }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || T('pd.ka.fout','Die code klopt niet.'));
        kaToken = d.token; try { localStorage.setItem('rtg_office_token', kaToken); } catch(e){}
        // een kantoorrol koppelen gaat alleen met een uitnodiging op naam (23-09-2026)
        enterKantoor();
      } catch(e){ $('#kaFout').textContent = e.message; }
    };
    $('#kaGo').addEventListener('click', go);
    $('#kaCode').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    const deur = window.RTGKantoorDeur;
    let lt = null; try { lt = localStorage.getItem('rtg_member_token'); } catch(e){}
    (deur ? deur.stand() : Promise.resolve({ codeDicht: false })).then(st => {
      kaStand = st;
      if (!st.codeDicht && $('#kaCodeVak')) { $('#kaCodeVak').hidden = false; $('#kaCode').focus(); }
      else if (!lt && $('#kaDeurVak')) $('#kaDeurVak').innerHTML = '<p class="k">'+T('pd.ka.alleenAccount','Het kantoor opent met uw eigen RTG-account en een passkey. Log eerst in met uw account.')+'</p>';
      if (lt) accountDeur(lt, st);
    });
  }
  let kaStand = null;
  /* EEN INGANG VOOR WIE DE KANTOORROL HEEFT. Waar de code dicht is (productie)
     is dit de passkeyknop, en ligt de ceremonie al klaar voor er getikt wordt:
     de tik start navigator.credentials.get zelf (shared/kantoordeur.js, Safari). */
  async function accountDeur(lt, st){
    try {
      const r = await fetch('/api/account/rollen', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lt }, body: '{}' });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return;
      if (!(d.rollen || []).some(x => x.rol === 'kantoor')) { kantoorUitnodigingVeld(lt); return; }
      // toonKantoorLogin kan opnieuw tekenen terwijl de rollencontrole nog
      // onderweg is. Beide antwoorden mogen samen maar één ingang maken.
      if ($('#kaAccountVerder')) return;
      const b = document.createElement('button');
      b.id = 'kaAccountVerder';
      b.className = st.codeDicht ? 'hoofd' : 'abtn'; b.style.cssText = 'margin-top:0.7rem;width:100%;padding:0.8rem;';
      if (st.codeDicht) b.setAttribute('data-hoofdactie', '');
      b.textContent = st.codeDicht ? T('pd.ka.passkey', 'Kantoor openen met passkey') : T('pd.ka.een', 'Verder met uw RTG-account');
      b.onclick = () => kantoorMetAccount(lt);
      const vak = $('#kaDeurVak') || $('#gateStep').querySelector('.card');
      if (!vak) return;
      vak.appendChild(b);
      if (st.codeDicht && window.RTGKantoorDeur) kaUitkomst(lt, null, await RTGKantoorDeur.bereid(lt), true);
    } catch(e){}
  }
  /* DE KANTOORUITNODIGING VERZILVEREN (op naam, eenmalig). Het scherm volgt de
     server: vraagt die een passkey (productie, B24), dan de ceremonie via
     RTGZwaar; anders telt de TOTP uit het veld erboven. */
  const laad = (g, f) => window[g] || new Promise(ok => { const t = document.createElement('script'); t.src = '/shared/'+f+'.js'; t.onload = t.onerror = ok; document.head.appendChild(t); });
  function kantoorUitnodigingVeld(lt){
    const kaart = $('#gateStep').querySelector('.card');
    if (!kaart || $('#kaUitn')) return;
    kaart.insertAdjacentHTML('beforeend', '<div class="k h-mt70">'+T('pd.ka.uitn','Uitnodiging van de eigenaar')+'</div>'+
      '<div class="pinrow h-mt40"><input id="kaUitn" aria-label="'+T('pd.ka.uitn','Uitnodiging van de eigenaar')+'" autocomplete="off" autocapitalize="characters" maxlength="40" placeholder="KU.">'+
      '<button id="kaUitnGo" class="abtn">'+T('pd.ka.uitnGo','Koppel aan mijn account')+'</button></div>');
    const ga = async () => {
      $('#kaFout').textContent = '';
      try {
        await laad('RTGPasskey', 'passkey'); await laad('RTGZwaar', 'zwaarbevestig');
        await RTGZwaar.doe('/api/account/koppel', { soort: 'kantoor', uitnodiging: $('#kaUitn').value.trim(), totp: $('#kaTotp').value.trim() }, { token: lt });
        kantoorMetAccount(lt);
      } catch(e){ $('#kaFout').textContent = e.message || T('pd.mis', 'Er ging iets mis.'); }
    };
    $('#kaUitnGo').addEventListener('click', ga);
    $('#kaUitn').addEventListener('keydown', e => { if (e.key === 'Enter') ga(); });
  }
/* de kantoordeur op naam (pin, passkey, het antwoord) en het begin van het kantoorscherm */
  /* Het kantoor openen met het ene RTG-account (/api/account/start), via de
     ene clientweg (shared/kantoordeur.js). De pin komt voor de passkey; de
     passkey start altijd in een tik op de knop. */
  async function kantoorMetAccount(lt, pin){
    if ($('#kaFout')) $('#kaFout').textContent = '';
    const deur = window.RTGKantoorDeur;
    if (!deur) { if ($('#kaFout')) $('#kaFout').textContent = T('pd.passkeyStart', 'De passkey kon hier niet starten.'); return; }
    const st = kaStand || await deur.stand();
    kaUitkomst(lt, pin, await deur.vraag(lt, { pin, passkey: st.codeDicht }));
  }
  function kaUitkomst(lt, pin, u, stil){
    const fout = t => { if ($('#kaFout')) $('#kaFout').textContent = t || ''; };
    if (u.token) { kaToken = u.token; try { localStorage.setItem('rtg_office_token', kaToken); } catch(e){} enterKantoor(); return; }
    if (u.pinNodig) {
      if (!$('#kaPin') && $('#kaFout')) {
        $('#kaFout').insertAdjacentHTML('afterend', '<div class="pinrow h-mt60"><input id="kaPin" type="password" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="'+T('pin.veld','Algemene pin')+'" placeholder="'+T('pin.veld','Algemene pin')+'">'+
          '<button id="kaPinGo" class="hoofd">'+T('pd.ka.binnen','Binnen')+'</button></div>');
        const ga = () => kantoorMetAccount(lt, $('#kaPin').value.trim());
        $('#kaPinGo').addEventListener('click', ga);
        $('#kaPin').addEventListener('keydown', e => { if (e.key === 'Enter') ga(); });
        $('#kaPin').focus();
      }
      fout(u.error);
      return;
    }
    if (u.geenPasskey) {
      // geen passkey op dit account: de weg erheen, en geen terugval op de code
      const b = $('#kaAccountVerder'); if (b) b.remove();
      if ($('#kaDeurVak') && !$('#kaPasskeyZet')) $('#kaDeurVak').insertAdjacentHTML('beforeend',
        '<a id="kaPasskeyZet" class="abtn pd-block" href="'+RTGKantoorDeur.PASSKEYS+'">'+T('pd.ka.passkeyZet','Een passkey toevoegen')+'</a>');
      fout(u.error);
      return;
    }
    if (u.bevestiging) {
      kaWapen(lt, pin, u.bevestiging);
      if (stil) return;   // vooraf opgehaald: niets starten zonder tik
      /* Na een tik (de knop, de pin, het koppelen) meteen proberen; weigert de
         browser de ceremonie buiten de tik, dan wacht de gewapende knop. */
      RTGKantoorDeur.tekenNu(u.bevestiging).then(async bw => {
        if (!bw.fout) return kaUitkomst(lt, pin, await RTGKantoorDeur.lever(lt, bw, { pin }));
        fout(T('pd.ka.tik','Tik op de knop om met uw passkey te bevestigen.'));
        kaUitkomst(lt, pin, await RTGKantoorDeur.bereid(lt, { pin }), true);
      });
      return;
    }
    fout(u.error || T('pd.mis', 'Er ging iets mis.'));
  }
  /* De knop draagt de klaarliggende ceremonie: get() start in de klik zelf. */
  function kaWapen(lt, pin, bevestiging){
    let b = $('#kaAccountVerder');
    if (!b && $('#kaDeurVak')) {
      // kwam de rol er pas net bij (koppelen), dan bestaat de knop nog niet
      b = document.createElement('button'); b.id = 'kaAccountVerder'; b.className = 'hoofd';
      b.style.cssText = 'margin-top:0.7rem;width:100%;padding:0.8rem;';
      $('#kaDeurVak').appendChild(b);
    }
    if (!b) return;
    b.textContent = T('pd.ka.passkey', 'Kantoor openen met passkey');
    b.onclick = () => {
      const p = RTGKantoorDeur.tekenNu(bevestiging);
      b.disabled = true;
      p.then(async bw => {
        if (bw.fout) {
          if ($('#kaFout')) $('#kaFout').textContent = bw.fout;
          // een nieuwe ceremonie voor de volgende tik: de vorige kan verlopen zijn
          kaUitkomst(lt, pin, await RTGKantoorDeur.bereid(lt, { pin }), true);
        } else kaUitkomst(lt, pin, await RTGKantoorDeur.lever(lt, bw, { pin }));
      }).finally(() => { b.disabled = false; });
    };
  }
  async function enterKantoor(){
    const k = await kaApi('kamers');
    // een kantoren-deeplink bracht ons hier alleen voor het inloggen: meteen door
    const terug = kaTerugPad();
    if (terug){ location.replace(terug); return; }
    let naam = ''; try { naam = localStorage.getItem('rtg_kantoor_naam') || ''; } catch(e){}
    $('#gateStep').innerHTML = '<button class="gback" id="kaTerug">← '+T('pd.ka.staf','Personeel van een zaak')+'</button>'+
      '<div class="card" id="kaMeld">'+
        '<div class="k">'+T('pd.ka.naam','Jouw naam')+'</div>'+
        '<input class="hin h-mt40" id="kaNaam" maxlength="30" value="'+esc(naam)+'">'+
        '<div class="row"><select class="hin" id="kaKamer">'+k.kamers.map(x => '<option value="'+x.id+'">'+esc(x.naam)+'</option>').join('')+'</select>'+
        '<select class="hin s-1fagvrr" id="kaWaar"><option value="thuis">'+T('pd.ka.thuis','Thuis')+'</option><option value="kantoor">'+T('pd.ka.hier','Kantoor')+'</option></select></div>'+
        '<button class="abtn" id="kaMeldGo" style="margin-top:0.75rem;width:100%;padding:0.8rem;">'+T('pd.ka.meld','Meld je aan voor je dienst')+'</button>'+
        '<div id="kaMFout" class="s-q87hn8"></div></div>'+
      '<div class="card" id="kaDienstBlok" hidden><div id="kaDienstTekst" class="s-papaze"></div>'+
        '<button class="abtn ghost h-mt60" id="kaAfmeld">'+T('pd.ka.afmeld','Meld je af')+'</button></div>'+
      '<div class="card"><div class="k">'+T('pd.ka.wie','Nu aan het werk')+'</div><div class="h-mt40" id="kaWie"></div></div>'+
      '<div class="card"><div class="k">'+T('pd.ka.chat','De chat van jouw kamer')+'</div>'+
        '<div id="kaChat" class="s-1yjwt41"></div>'+
        '<div class="row"><input class="hin" id="kaTekst" maxlength="500" placeholder="'+T('pd.ka.bericht','Bericht...')+'">'+
        '<button class="abtn" id="kaStuur">'+T('pd.ka.stuur','Stuur')+'</button></div></div>'+
      '<div class="card"><div class="k">Integratiekamer</div>'+
        '<div class="pd-card-copy">SMTP, SMS, Stripe Connect en SEPA lokaal testen, gecontroleerd schakelen en samen als keten beproeven. Bediening vraagt boardroomtoegang.</div>'+
        '<a class="abtn pd-block" href="/apps/kantoren.html?kamer=integraties">Open het beveiligde schakelbord</a></div>'+
      '<div class="card"><div class="k">RTG Controleregister</div>'+
        '<div class="pd-card-copy">Bekijk welke code al een kantoor, rol, proef, audit, gameplay en economisch gevolg heeft. Ontbrekende koppelingen worden werk voor het juiste team.</div>'+
        '<a class="abtn pd-block" href="/apps/magnaat-kantoor.html">Open de dekkingsmatrix</a></div>'+
      '<div class="s-1ge2a5b">'+T('pd.ka.uitleg','Het volledige kantoor (statistieken, taken, boardroom) staat in de kantoren-app; dit is je zak-versie voor aanmelden en contact.')+'</div>';
/* de dienstkeuze en de sectorstap */
    $('#kaTerug').addEventListener('click', stepSector);
    const toonDienst = () => {
      $('#kaMeld').hidden = !!kaDienst;
      $('#kaDienstBlok').hidden = !kaDienst;
      if (kaDienst) $('#kaDienstTekst').textContent = '' + kaDienst.naam + ' ' + T('pd.ka.aangemeld','is aangemeld') + ' (' + kaDienst.waar + ', ' + kaDienst.kamer + ').';
    };
    const laadWie = async () => {
      try {
        const d = await kaApi('dienst');
        $('#kaWie').innerHTML = d.aangemeld.length ? d.aangemeld.map(x =>
          '<div class="task"><span class="ic">'+(x.waar==='thuis'?'':'')+'</span><div class="t"><b>'+esc(x.naam)+'</b><span>'+esc(x.kamer)+'</span></div></div>').join('')
          : '<div class="pd-empty">'+T('pd.ka.niemand','Nog niemand aangemeld.')+'</div>';
      } catch(e){}
    };
    const laadChat = async () => {
      try {
        const kamer = kaDienst ? kaDienst.kamer : $('#kaKamer').value;
        if (!kamer) return;
        const d = await kaApi('kachat', { kamer });
        $('#kaChat').innerHTML = d.berichten.length ? d.berichten.slice(-25).map(m =>
          '<div class="pd-chatrij"><b class="pd-chatnaam">'+esc(m.naam)+'</b> '+esc(m.tekst||'')+(m.foto?' ':'')+'</div>').join('')
          : '<div class="pd-empty">'+T('pd.ka.stil','Nog stil hier.')+'</div>';
        $('#kaChat').scrollTop = $('#kaChat').scrollHeight;
      } catch(e){}
    };
    $('#kaMeldGo').addEventListener('click', async () => {
      $('#kaMFout').textContent = '';
      try {
        const d = await kaApi('dienst/in', { naam: $('#kaNaam').value, kamer: $('#kaKamer').value, waar: $('#kaWaar').value });
        kaDienst = d.dienst;
        try { localStorage.setItem('rtg_kantoor_dienst', JSON.stringify(kaDienst)); localStorage.setItem('rtg_kantoor_naam', kaDienst.naam); } catch(e){}
        toonDienst(); laadWie();
      } catch(e){ $('#kaMFout').textContent = e.message; }
    });
    $('#kaAfmeld').addEventListener('click', async () => {
      try { await kaApi('dienst/uit', { id: kaDienst.id }); } catch(e){}
      kaDienst = null; try { localStorage.removeItem('rtg_kantoor_dienst'); } catch(e){}
      toonDienst(); laadWie();
    });
    const stuur = async () => {
      try {
        await kaApi('kachat/stuur', { kamer: kaDienst ? kaDienst.kamer : $('#kaKamer').value, naam: (kaDienst && kaDienst.naam) || $('#kaNaam').value || T('pd.ka.collega','collega'), tekst: $('#kaTekst').value });
        $('#kaTekst').value = ''; laadChat();
      } catch(e){}
    };
    $('#kaStuur').addEventListener('click', stuur);
    $('#kaTekst').addEventListener('keydown', e => { if (e.key === 'Enter') stuur(); });
    toonDienst(); laadWie(); laadChat();
    kantoorStop();
    kaTimer = setInterval(() => { if (!document.hidden && document.getElementById('kaChat')) { laadWie(); laadChat(); } else kantoorStop(); }, 8000);
  }

  function enter(){
    $('#gate').style.display = 'none';
    $('#app').classList.add('active');
    $('#meName').textContent = me.name;
    const bedrijfNaam = (BEDRIJVEN[code] && BEDRIJVEN[code].name) || (state && state.supplier && state.supplier.name) || code;
    $('#meSub').textContent = bedrijfNaam + ' · ' + (me.role==='manager'?'Manager':T('pd.staff','Medewerker'));
    renderAll();
    laadZaken().then(renderAll);
    laadZorgbalie();
    laadMeldkamerPda();
    startStream();
    // de moedertaal van dit personeelslid: het hele scherm en de taken volgen
    if (window.MoederTaal) MoederTaal.start((p, b) => API.call(p, b), renderAll);
  }
  function teamRoomStand(){
    return { state: state, week: week, me: me, code: code, zaken: zaken,
      contracten: pdContracten, missies: horecaMissies, overdrachten: horecaOverdrachten };
  }
  function meldTeamRoom(){
    if (window.RTGTeamRoomVoorzijde && state && me) window.RTGTeamRoomVoorzijde.ontvang(teamRoomStand());
  }
  function renderAll(){ renderToday(); renderRooster(); renderTaken(); renderKeuken(); renderKamers(); renderHulp(); renderRitten(); renderBezorgen(); renderEntree(); renderWinkel(); renderVaart(); renderVerkoop(); renderBevPda(); renderBoer(); renderGebouwPda(); renderMarinaPda(); renderPolisPda(); renderZorgbalie(); renderMeldkamerPda(); renderBorden(); renderTeam(); meldTeamRoom(); }
  /* Team Room is de rustige voorzijde van deze volledige personeels-PDA. De
     brug geeft haar alleen de al bevoegde stand en dezelfde handelingen; er
     ontstaat geen tweede personeelsmodel en geen route die de tenant kiest. */
  window.RTGTeamRoomBrug = Object.freeze({
    snapshot: function(){ return state && me ? teamRoomStand() : null; },
    lees: function(pad, body){ return API.call(pad, body || {}); },
    doe: async function(pad, body){
      const uit = await API.call(pad, body || {}); await refresh(); return uit;
    },
    open: function(tab){
      const voor = document.getElementById('teamRoomVoorzijde');
      if (voor) voor.hidden = true;
      document.body.classList.remove('trm-voorzijde-actief');
      const shell = document.getElementById('shell'); if (shell) shell.setAttribute('aria-hidden', 'false');
      openTab(tab || 'vandaag', true);
    }
  });
  const teamRoomTerug = document.createElement('button');
  teamRoomTerug.type = 'button'; teamRoomTerug.className = 'trm-diep-terug';
  teamRoomTerug.textContent = 'Rustig overzicht';
  teamRoomTerug.addEventListener('click', () => window.RTGTeamRoomVoorzijde && window.RTGTeamRoomVoorzijde.voorzijde());
  const teamRoomKoppen = document.querySelector('#app .topbar > div:last-child');
  if (teamRoomKoppen) teamRoomKoppen.insertBefore(teamRoomTerug, teamRoomKoppen.firstChild);

  /* ---- Borden: hetzelfde werkbord als in de leverancier-app (shared/borden.js) ---- */
  let pdBordenUI = null;
  function renderBorden(){
/* de borden van dit personeelslid */
    const wrap = $('#pdBordenWrap');
    if (!wrap || !window.BordenUI) return;
    if (pdBordenUI) { pdBordenUI.refresh(); return; }
    pdBordenUI = BordenUI.mount(wrap, {
      laad: () => API.call('/supplier/borden'),
      doe: b => API.call('/supplier/bord', b),
      teamleden: () => (state && state.staff || []).map(m => ({ id: m.id, name: m.name })),
      kanBeheren: () => !!(me && me.role === 'manager'),
      T, toast
    });
  }
  async function refresh(){ try { state = (await API.call('/supplier/state')).state; await laadZaken(); renderAll(); } catch(e){} }

  // eigen personeelszaken: kloktijden, verlofaanvragen en de vertrouwenslijn
  let zaken = null;
  let pdContracten = [];
  let aandacht = null;   // gasten die aandacht vragen + te lang stille tafels
  let netwerk = [];      // verbindingen met andere zaken (personeelsnetwerk)
  let trainData = null;  // training & tips: tip van de dag, rol-tips, eigen tips
  let coachAntwoord = null; // laatste antwoord van de AI-coach
  let tipsOpen = false;     // toon de volledige tip-lijst
  let coachRef = null;      // coaching voor een concrete tafel/bestelling
  let coachRefTafel = null; // leesbare naam van die tafel
  let horecaMissies = []; // persoonlijke chef-missies; de PDA is het verlengstuk
  let horecaOverdrachten = []; // pas van eigenaar na akkoord van de opvolger
  let wisselOpties = []; // verbonden zaken waar dit personeelslid ook op het rooster staat
  let mijnPosities = []; // eigen werkplekken (RTG-account) om tussen te wisselen na 1x aanmelden
  let ochtend = null;     // de ochtendkaart (PERSONEEL.md par. 4): een lezing, stelt niets voor
  async function laadZaken(){
    try { zaken = await API.call('/staff/mine', {}); } catch(e){ zaken = null; }
    try { ochtend = (await API.call('/staff/ochtend', {})).kaart || null; } catch(e){ ochtend = null; }
    try { wisselOpties = (await API.call('/supplier/wissel/opties', {})).opties || []; } catch(e){ wisselOpties = []; }
    try { mijnPosities = (await API.call('/supplier/mijn/opties', {})).posities || []; } catch(e){ mijnPosities = []; }
    try { pdContracten = (await API.call('/supplier/contracten', {})).contracten || []; } catch(e){ pdContracten = []; }
    try { aandacht = await API.call('/supplier/aandacht', {}); } catch(e){ aandacht = null; }
    try { netwerk = (await API.call('/supplier/net/lijst', {})).verbindingen || []; } catch(e){ netwerk = []; }
    try { trainData = await API.call('/supplier/training', {}); } catch(e){ trainData = null; }
    try { const hm = await API.call('/supplier/horeca/missions', {}); horecaMissies = hm.mijn || []; horecaOverdrachten = hm.overdrachten || []; } catch(e){ horecaMissies = []; horecaOverdrachten = []; }
  }
  // Blijf ingelogd: met een bewaard token direct naar Vandaag, zonder PIN.
  async function restoreSession(){
    let t = null, c = null;
    try { t = localStorage.getItem('rtg_pda_token'); c = localStorage.getItem('rtg_pda_code'); } catch(e){}
    if (!t || !geldigeBedrijfscode(c)) return;
    // de PDA staat vast op een bedrijf: een sessie van een ander bedrijf herstellen we niet
    const vast = pdaBedrijf();
    if (vast && vast !== c){ try { localStorage.removeItem('rtg_pda_token'); localStorage.removeItem('rtg_pda_code'); } catch(e){} return; }
    API.token = t;
    try {
      const st = (await API.call('/supplier/state')).state;
      if (!st.actor || !st.actor.staffId){ API.token = null; return; } // alleen persoonlijke logins herstellen
      onthoudBedrijf(st.supplier || { code: c, name: c });
      state = st; code = c;
      me = { name: st.actor.name, role: st.actor.role, staffId: st.actor.staffId };
      week = await API.call('/supplier/schedule', {}).catch(()=>null);
      enter();
    } catch(e){
      API.token = null;
      try { localStorage.removeItem('rtg_pda_token'); localStorage.removeItem('rtg_pda_code'); } catch(e2){}
    }
  }

  function myShift(dayIndex){
    if (!week) return null;
    const d = week.days[dayIndex]; if (!d) return null;
    const m = d.staff.find(x => x.id === me.staffId);
    return m ? m.shift : null;
  }
  function taskList(){
    const t = [];
    horecaMissies.filter(x=>x.status!=='klaar').forEach(x => t.push({ icon:'', b:x.titel,
      s:'Rahul · '+x.sectie+' · '+x.minuten+' min'+(x.status==='bezig'?' · bezig':'')+(x.prioriteit==='hoog'?' · PRIORITEIT':''),
      kind:'mission', id:x.id, status:x.status, detail:x.detail }));
    (state.tickets||[]).filter(x=>x.status!=='klaar').forEach(x => t.push({ icon:'', b:x.text, s:(x.room?x.room+' · ':'')+(x.status==='bezig'?T('pd.busy','wordt opgepakt'):T('pd.open','open')), kind:'ticket', id:x.id, status:x.status }));
    (state.rooms||[]).filter(r=>r.hk&&r.hk.status==='vuil').forEach(r => t.push({ icon:'', b:r.name, s:T('pd.toclean','schoonmaken'), kind:'hk', id:r.id }));
    if (state.minibar){
      (state.rooms||[]).map(r=>r.name).filter(n=>!state.minibar.countedToday.includes(n)).forEach(n => t.push({ icon:'', b:T('pd.minibar','Minibar tellen')+': '+n, s:T('pd.inapp','via de bedrijfsapp'), kind:'info' }));
    }
    (state.orders||[]).filter(o=>o.status==='nieuw').forEach(o => t.push({ icon:'', b:T('pd.order','Nieuwe bestelling')+' '+o.customerCodename, s:eur(o.total)+' · code '+o.pickup, kind:'info' }));
    (state.rides||[]).filter(r=>r.status==='aangevraagd').forEach(r => t.push({ icon:'', b:T('pd.ride','Ritaanvraag')+' '+r.customerCodename, s:(r.from||'')+' → '+(r.to||''), kind:'info' }));
    (state.guestChats||[]).filter(c=>c.unread).forEach(c => t.push({ icon:'', b:c.codename+' ('+c.dept+')', s:c.last, kind:'info' }));
    return t;
  }
  // de voorspeller op de PDA: het team ziet de piek van morgen aankomen
  let vwPda = null, vwPdaBezig = false;
  function laadVwPda(){
    if (vwPdaBezig || vwPda) return;
    vwPdaBezig = true;
    API.call('/staff/voorspel', {}).then(d => { vwPda = d; renderToday(); })
      .catch(() => {}).finally(() => { vwPdaBezig = false; });
  }
  function renderToday(){
    const shift = myShift(0);
    const tasks = taskList();
    $('#todaySub').textContent = new Date().toLocaleDateString(lang()==='en'?'en-GB':'nl-NL', { weekday:'long', day:'numeric', month:'long' });
    const klok = zaken && zaken.klok;
    /* De ochtendkaart: dezelfde kaart voor iedereen, van kantine tot eigenaar.
       Zonder kaart (oudere server, storing) blijft de gewone dienstkop staan. */
    const kaart = ochtend;
    const uur = new Date().getHours();
    const groet = uur < 12 ? T('pd.o.morgen','Goedemorgen') : uur < 18 ? T('pd.o.middag','Goedemiddag') : T('pd.o.avond','Goedenavond');
    const graad = r => r.graad === 'gemeten' ? r.bron : r.graad === 'vermoed' ? T('pd.o.vermoed','vermoed')+' · '+r.bron : T('pd.o.onbekend','niet vast te stellen');
    const kop = kaart
      ? '<div class="k">'+esc(groet+(kaart.naam ? ', '+kaart.naam : ''))+'</div><div class="shift-big">'+esc(kaart.kop)+'</div>'+
        kaart.regels.map(r => '<div class="task"><div class="t"><b>'+esc(r.tekst)+'</b><span>'+esc(graad(r))+'</span></div></div>').join('')
      : '<div class="k">'+T('pd.myshift','Uw dienst vandaag')+'</div><div class="shift-big">'+(shift||T('pd.noshift','Geen dienst'))+'</div>';
    const klokTekst = klok && klok.open ? T('pd.k.uit','Klok uit')
      : '▶ '+(kaart && kaart.knop ? kaart.knop.tekst : T('pd.k.in','Klok in'));
    $('#todayWrap').innerHTML =
      '<div class="card">'+kop+
      (klok ? '<div class="s-8egbf3">'+
        '<span class="s-7igkjy">'+T('pd.k.vandaag','Vandaag')+' <b class="s-1btm41d">'+klok.vandaagUren+' u</b> · '+T('pd.k.week','deze week')+' <b class="s-1btm41d">'+klok.weekUren+' u</b></span>'+
        '<button class="abtn'+(klok.open?'':' ghost')+'" id="klokBtn">'+esc(klokTekst)+'</button></div>' : '')+
      pauzeBlok()+
      '</div>'+
      '<div class="card"><div class="k">'+T('pd.tasksnow','Nu aandacht nodig')+' ('+tasks.length+')</div>'+
      (tasks.length ? tasks.slice(0,6).map(t=>'<div class="task"><span class="ic">'+RTGGlyf.tekst(t.icon)+'</span><div class="t"><b>'+esc(MTX(t.b))+'</b><span>'+esc(MTX(t.s))+'</span></div></div>').join('')
        : '<div class="s-12fq584">✓ '+T('pd.alldone','Alles is bij.')+'</div>')+
      (tasks.length>6?'<div class="s-fxj2rg">+'+(tasks.length-6)+' '+T('pd.more','meer onder Taken')+'</div>':'')+'</div>'+
      (vwPda && vwPda.ok && vwPda.morgen
        ? '<div class="card"><div class="k">'+T('pd.vw','Morgen verwacht')+'</div>'+
          '<div class="s-coirz">'+
          '~<b class="s-1btm41d">'+vwPda.morgen.verwachtTransacties+'</b> '+T('pd.vw.trans','transacties')+' ('+vwPda.morgen.dagNaam+')'+
          (vwPda.morgen.drukUren.length ? ' · '+T('pd.vw.piek','piek rond')+' '+vwPda.morgen.drukUren.map(u=>u.uur+':00').join(', ') : '')+
          '<br>'+esc(vwPda.morgen.advies||'')+'</div></div>'
        : '');
    const nuMissie = horecaMissies.filter(x=>x.status!=='klaar').sort((a,b)=>(a.prioriteit==='hoog'?-1:0)-(b.prioriteit==='hoog'?-1:0))[0];
    if (horecaOverdrachten.length) {
      const o=horecaOverdrachten[0];
      $('#todayWrap').insertAdjacentHTML('afterbegin','<div class="card s-1p274fk"><div class="k" style="color:var(--gold);">GEVERIFIEERDE OVERDRACHT</div><div class="shift-big s-1btm41d">'+esc(o.vanNaam)+' draagt een missie over</div><p class="s-1oe4h5s">De verantwoordelijkheid wisselt pas nadat u accepteert.</p><button class="abtn h-mt70" id="hmAccept">Accepteer overdracht</button></div>');
      $('#hmAccept').addEventListener('click',async()=>{try{await API.call('/supplier/horeca/handover/accept',{id:o.id});toast('Overdracht geaccepteerd.');await laadZaken();renderAll();}catch(e){toast(e.message)}});
    }
    if (nuMissie) {
      $('#todayWrap').insertAdjacentHTML('afterbegin','<div class="card s-o6zcaq">'+
        '<div class="k" style="color:var(--rtg-leesgoud,var(--gold));">RAHUL SERVICE COMPASS · NU</div><div class="shift-big s-1btm41d">'+esc(nuMissie.titel)+'</div>'+
        '<div class="s-hi9xnv">'+esc(nuMissie.sectie)+' · circa '+nuMissie.minuten+' min'+(nuMissie.detail?' · '+esc(nuMissie.detail):'')+'</div>'+
        '<div class="row s-1gqhwia">'+(nuMissie.status==='nieuw'?'<button class="abtn" data-hmnu="'+nuMissie.id+'" data-hmnst="bezig">Start nu</button>':'<button class="abtn" data-hmnu="'+nuMissie.id+'" data-hmnst="klaar">Gereed</button><button class="abtn ghost" data-hmnu="'+nuMissie.id+'" data-hmnst="hulp">Vraag hulp</button><button class="abtn ghost" id="hmDraag">Overdragen</button>')+'<button class="abtn ghost" id="hmAlle">Bekijk hierna</button></div></div>');
      document.querySelectorAll('[data-hmnu]').forEach(b=>b.addEventListener('click',async()=>{
        try{await API.call('/supplier/horeca/missions/status',{id:b.dataset.hmnu,status:b.dataset.hmnst});toast(b.dataset.hmnst==='klaar'?'Missie gereed.':b.dataset.hmnst==='hulp'?'Chef ziet uw hulpvraag.':'Missie gestart.');await laadZaken();renderAll();openTab('vandaag');}catch(e){toast(e.message);}
      }));
      const alle=$('#hmAlle'); if(alle) alle.addEventListener('click',()=>openTab('taken'));
      const draag=$('#hmDraag'); if(draag) draag.addEventListener('click',async()=>{try{const d=await API.call('/supplier/horeca/handover/start',{missieId:nuMissie.id});toast('Overdracht wacht op '+d.overdracht.naarNaam+'.');}catch(e){toast(e.message)}});
    }
    laadVwPda();
    toonKlokherstel();
    toonBerichten();
    // Service op sterrenniveau: gasten die aandacht vragen en te lang stille
    // tafels staan bovenaan, zodat niemand ooit wordt vergeten.
    const A = (aandacht && aandacht.aandacht) || [], TT = (aandacht && aandacht.traagTafels) || [];
    if (A.length || TT.length){
      let h = '<div class="card s-1p274fk"><div class="k" style="color:var(--rtg-leesgoud,var(--gold));">'+T('pd.attn','Aandacht gevraagd')+' ('+(A.length+TT.length)+')</div>';
      h += A.map(a => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(a.reden)+(a.tafel?' · '+esc(a.tafel):'')+'</b><span>'+esc(a.codename)+' · '+timeAgo(a.at)+'</span></div><button class="abtn" data-aankl="'+a.id+'">'+T('pd.help','Help')+'</button></div>').join('');
      h += TT.map(t => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(t.tafel||t.ref)+'</b><span>'+esc(t.codename)+' · '+t.minuten+' min '+T('pd.waiting','zonder aandacht')+'</span></div><button class="abtn ghost" data-coachref="'+esc(t.ref)+'" data-coachtafel="'+esc(t.tafel||t.ref)+'" title="'+T('pd.tr.coachtable','Vraag de coach over deze tafel')+'"></button></div>').join('');
      h += '</div>';
      $('#todayWrap').insertAdjacentHTML('afterbegin', h);
      document.querySelectorAll('[data-aankl]').forEach(b => b.addEventListener('click', async () => {
        try { await API.call('/supplier/aandacht/klaar', { id:b.dataset.aankl }); toast(T('pd.helped','Gast geholpen.')); await refresh(); openTab('vandaag'); } catch(e){ toast(e.message); }
      }));
      document.querySelectorAll('[data-coachref]').forEach(b => b.addEventListener('click', () => {
        coachRef = b.dataset.coachref; coachRefTafel = b.dataset.coachtafel; coachAntwoord = null;
        renderHulp(); openTab('hulp');
        const inp = document.getElementById('coachVraag'); if (inp) inp.focus();
      }));
    }
/* in- en uitklokken */
    const kb = document.getElementById('klokBtn');
    if (kb) kb.addEventListener('click', async () => {
      kb.disabled = true;
      try {
        const d = await API.call('/staff/clock', { actie: zaken && zaken.klok && zaken.klok.open ? 'uit' : 'in' });
        if (zaken) zaken.klok = d.klok;
        toast(d.actie === 'in' ? '▶ ' + T('pd.k.ingeklokt','Ingeklokt. Werk ze!') : '' + T('pd.k.uitgeklokt','Uitgeklokt. Tot de volgende dienst.'));
        renderToday();
      } catch(e){ toast(e.message); kb.disabled = false; }
    });
    /* DE PAUZEKNOP. Zolang u ingeklokt staat mag uw werkgever functies op uw pas
       dichthouden (Salon, AI, paspoort delen). In uw pauze niet -- daarvoor staat
       er drie kwartier per dienst, rookpauze en grote pauze uit dezelfde pot.

       Wat hier staat is een MINUTENTELLER en verder niets. Er is geen veld dat
       zegt wat u in die minuten deed, en dat is geen omissie: een teller op uw
       Salon-gebruik zou precies de meting zijn waar dit beleid tegen beschermt. */
    function pauzeBlok(){
      const p = zaken && zaken.pauze;
      if (!p || !p.ingeklokt) return '';
      const rest = p.restMinuten;
      const op = rest <= 0;
      return '<div class="s-13zxh2p">'+
        '<span class="s-7igkjy">'+T('pd.p.rest','Pauze')+' <b class="' + (op ? 's-1pv2lmv' : 's-1btm41d') + '">'+rest+'/'+p.budget+' min</b>'+
        (p.pauze && !p.binnenBudget ? ' · '+T('pd.p.over','uw pauze loopt door, het beleid geldt weer') : '')+'</span>'+
        '<button class="abtn'+(p.pauze?'':' ghost')+'" id="pauzeBtn">'+
        (p.pauze ? T('pd.p.uit','Pauze klaar') : T('pd.p.in','Pauze'))+'</button></div>';
    }

    const pb = document.getElementById('pauzeBtn');
    if (pb) pb.addEventListener('click', async () => {
      pb.disabled = true;
      try {
        const d = await API.call('/staff/pauze', { actie: zaken && zaken.pauze && zaken.pauze.pauze ? 'uit' : 'in' });
        if (zaken) zaken.pauze = d.pauze;
        toast(d.actie === 'in'
          ? T('pd.p.start','Pauze. Nog ') + d.pauze.restMinuten + T('pd.p.min',' minuten deze dienst.')
          : T('pd.p.stop','Weer aan het werk.'));
        renderToday();
      } catch(e){ toast(e.message); pb.disabled = false; }
    });
    // geaccrediteerd wisselen: wie ook bij een verbonden zaak op het rooster
    // staat, stapt met een tik over, zonder opnieuw een PIN in te voeren
    if (wisselOpties.length){
      $('#todayWrap').insertAdjacentHTML('beforeend',
        '<div class="card"><div class="k">'+T('pd.ws.h','Andere afdeling')+'</div>'+
        '<div class="s-jjtw56">'+T('pd.ws.sub','U bent hier ook geaccrediteerd; wisselen kan direct, uw inlog reist mee.')+'</div>'+
        wisselOpties.map(o => '<div class="task"><span class="ic">'+RTGGlyf.tekst(BEDRIJVEN[o.code]?BEDRIJVEN[o.code].icon:'')+'</span><div class="t"><b>'+esc(o.naam)+'</b><span>'+T('pd.ws.acc','Geaccrediteerd via het personeelsnetwerk')+'</span></div>'+
          '<button class="abtn" data-wissel="'+esc(o.code)+'">'+T('pd.ws.ga','Wissel')+'</button></div>').join('')+'</div>');
      document.querySelectorAll('[data-wissel]').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const d = await API.call('/supplier/wissel', { code: b.dataset.wissel });
          try {
            localStorage.setItem('rtg_pda_token', d.token);
            localStorage.setItem('rtg_pda_code', d.supplier.code);
            localStorage.setItem('rtg_pda_bedrijf', d.supplier.code);
          } catch(e){}
          toast('' + T('pd.ws.ok','Gewisseld naar') + ' ' + d.supplier.name);
          setTimeout(() => location.reload(), 400);
        } catch(e){ toast(e.message); b.disabled = false; }
      }));
    }
    // 1x aanmelden: wie met het eigen RTG-account is ingelogd en bij meer bedrijven
    // werkt, wisselt hier direct van werkplek. Inklokken doet u daar zelf, apart.
    const andere = (mijnPosities || []).filter(p => p.code !== code);
    if (andere.length){
      $('#todayWrap').insertAdjacentHTML('beforeend',
        '<div class="card"><div class="k">'+T('pd.mw.h','Mijn werkplekken')+'</div>'+
        '<div class="s-jjtw56">'+T('pd.mw.sub','U werkt bij meer bedrijven; wissel met één tik. U klokt daar zelf in.')+'</div>'+
        andere.map(p => '<div class="task"><span class="ic">'+RTGGlyf.tekst(BEDRIJVEN[p.code]?BEDRIJVEN[p.code].icon:'')+'</span><div class="t"><b>'+esc(p.naam)+'</b><span>'+esc(p.func || (p.manager?'Manager':T('pd.staff','Medewerker')))+'</span></div>'+
          '<button class="abtn" data-mijn="'+esc(p.code)+'">'+T('pd.ws.ga','Wissel')+'</button></div>').join('')+'</div>');
      document.querySelectorAll('[data-mijn]').forEach(b => b.addEventListener('click', async () => {
        b.disabled = true;
        try {
          const d = await API.call('/supplier/mijn/wissel', { code: b.dataset.mijn });
          toast('' + T('pd.ws.ok','Gewisseld naar') + ' ' + d.supplier.name);
          await landMijn(d); openTab('vandaag');
        } catch(e){ toast(e.message); b.disabled = false; }
      }));
    }
  }

  function renderRooster(){
    if (!week){ $('#roosterWrap').innerHTML = ''; return; }
    $('#roosterWrap').innerHTML = week.days.map((d,i) =>
      '<div class="rooster-day"><div class="dh">'+d.label+' · '+d.date.slice(8,10)+'-'+d.date.slice(5,7)+'</div>'+
      d.staff.map(m => '<div class="rrow'+(m.id===me.staffId?' me':'')+'"><b>'+esc(m.name)+(m.id===me.staffId?' ('+T('pd.you','u')+')':'')+'</b><span>'+m.shift+'</span></div>').join('')+
      '</div>'
    ).join('');
  }

  function renderTaken(){
    const tasks = taskList();
    $('#takenWrap').innerHTML = '<div class="card">'+(tasks.length ? tasks.map(t => {
      let act = '';
      if (t.kind==='ticket') act = t.status==='open'
        ? '<button class="abtn" data-tk="'+t.id+'" data-st="bezig">'+T('pd.pickup','Oppakken')+'</button>'
        : '<button class="abtn" data-tk="'+t.id+'" data-st="klaar">'+T('pd.done','Klaar')+'</button>';
      if (t.kind==='hk') act = '<button class="abtn" data-hk="'+t.id+'">'+T('pd.clean','Schoon')+'</button>';
      if (t.kind==='mission') act = t.status==='nieuw'
        ? '<button class="abtn" data-hm="'+t.id+'" data-hmst="bezig">Start</button>'
        : '<span class="s-1wdrie0"><button class="abtn ghost" data-hm="'+t.id+'" data-hmst="hulp">Hulp</button><button class="abtn" data-hm="'+t.id+'" data-hmst="klaar">Klaar</button></span>';
      return '<div class="task"><span class="ic">'+RTGGlyf.tekst(t.icon)+'</span><div class="t"><b>'+esc(MTX(t.b))+'</b><span>'+esc(MTX(t.s))+'</span></div>'+act+'</div>';
    }).join('') : '<div class="s-v0381e">✓ '+T('pd.alldone','Alles is bij.')+'</div>')+'</div>';
    const tw = $('#takenWrap');
    // melden hoort bij iedereen: een klus doorgeven en gevonden voorwerpen registreren
    const kamers = (state && state.rooms || []).map(r => r.name);
    const kamerSel = id => '<select class="hin h-flex1" id="'+id+'"><option value="">'+T('hk.geenk','geen kamer')+'</option>'+kamers.map(k=>'<option>'+esc(k)+'</option>').join('')+'</select>';
    tw.innerHTML += '<div class="card"><div class="k">'+T('hk.klus.meld','Meld klus')+'</div>'+
      '<div class="row"><input class="hin s-1dzu8dt" id="klusTekst" placeholder="'+T('hk.klus.ph','Omschrijf de klus...')+'">'+kamerSel('klusKamer')+'</div>'+
      '<button class="abtn" id="klusMeld" style="width:100%;margin-top:0.5rem;">'+T('hk.klus.meld','Meld klus')+'</button></div>';
    const lf = (state && state.lostfound || []).slice(0, 6);
    tw.innerHTML += '<div class="card"><div class="k">'+T('hk.lf','Gevonden voorwerp')+'</div>'+
      '<div class="row"><input class="hin s-1dzu8dt" id="lfItem" placeholder="'+T('hk.lf.item','Wat heb je gevonden?')+'">'+kamerSel('lfKamer')+'</div>'+
      '<div class="row"><input class="hin" id="lfPlek" placeholder="'+T('hk.lf.plek','Bewaarplek')+'"></div>'+
      '<button class="abtn" id="lfMeld" style="width:100%;margin-top:0.5rem;">'+T('hk.lf.meld','Registreer')+'</button>'+
      (lf.length ? '<div class="k h-mt80">'+T('hk.lf.recent','Laatst geregistreerd')+'</div>'+
        lf.map(x => '<div class="task"><div class="t"><b>'+esc(x.item)+'</b><span>'+(x.room?esc(x.room)+' · ':'')+(x.storage?esc(x.storage)+' · ':'')+timeAgo(x.at)+'</span></div></div>').join('') : '')+'</div>';
    tw.querySelectorAll('[data-tk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/ticket/status', { id:b.dataset.tk, status:b.dataset.st }); toast(b.dataset.st==='klaar'?T('pd.tickdone','Klus afgerond.'):T('pd.tickbusy','Opgepakt.')); await refresh(); openTab('taken'); } catch(e){ toast(e.message); }
    }));
    tw.querySelectorAll('[data-hk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/hk', { id:b.dataset.hk, status:'schoon' }); toast(T('pd.cleaned','Kamer staat op schoon.')); await refresh(); openTab('taken'); } catch(e){ toast(e.message); }
    }));
    tw.querySelectorAll('[data-hm]').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.call('/supplier/horeca/missions/status', { id:b.dataset.hm, status:b.dataset.hmst });
        toast(b.dataset.hmst==='klaar'?'Missie afgerond. Goed werk.':b.dataset.hmst==='hulp'?'Hulp is aan de chef gevraagd.':'Missie gestart.');
        await laadZaken(); renderAll(); openTab('taken');
      } catch(e){ toast(e.message); }
    }));
    const km = $('#klusMeld'); if (km) km.addEventListener('click', async () => {
      const text = $('#klusTekst').value.trim(); if (!text) return;
      try { await API.call('/supplier/ticket/add', { text, room: $('#klusKamer').value }); toast(''+T('hk.klusok','Klus gemeld.')); await refresh(); openTab('taken'); } catch(e){ toast(e.message); }
    });
/* gevonden voorwerpen melden */
    const lm = $('#lfMeld'); if (lm) lm.addEventListener('click', async () => {
      const item = $('#lfItem').value.trim(); if (!item) return;
      try { await API.call('/supplier/lost/add', { item, room: $('#lfKamer').value, storage: $('#lfPlek').value }); toast(''+T('hk.lfok','Geregistreerd.')); await refresh(); openTab('taken'); } catch(e){ toast(e.message); }
    });
  }

  /* ---------- Kamers: het volledige housekeeping-bord in de PDA ----------
     Alle PDA's leven in deze ene app. Voor zaken met kamers (hotel,
     appartementen) is dit het kamerbord met een tik per stap, vroege
     check-in vrijgeven en de minibar. Voor zaken zonder kamers
     (schoonmaakbedrijven, zzp'ers) werkt dezelfde tab op opdrachten. */
  const HK_ORDE = { defect: 0, vuil: 1, bezig: 2, schoon: 3, bezet: 4 };
  const hkVan = r => (r.hk && r.hk.status) || (r.available ? 'schoon' : 'bezet');
  const heeftKamers = () => !!(state && (state.rooms || []).length);
  const heeftOpdrachten = () => !!(state && !(state.rooms || []).length && (state.boekingen || []).length);
  // het eigen dorp op zak: bars, clubs, beachclubs en restaurants krijgen het afdelingenbord
  const heeftClubdorp = () => !!(state && !(state.rooms || []).length && state.supplier && ['bar', 'club', 'beachclub', 'restaurant'].includes(state.supplier.type));
  // het zorgprofiel van de gast, kort op een regel (reist mee met toestemming)
  const pkZorg = z => [((z.allergenen || []).length ? T('zorg.allergie', 'Allergie') + ': ' + z.allergenen.join(', ') : ''), z.dieet, z.medisch].filter(Boolean).join(' · ');
  let mbOpen = null;          // kamer waarvan de minibar-teller openstaat
  let mbTel = {};             // minibar-aantallen van die kamer
  // het receptiebord op zak: alleen de housekeeping-prioriteit is hier nodig
  let pkReceptie = null, pkReceptieAt = 0, pkReceptieBezig = false;
  function pkLaadReceptie(){
    if (pkReceptieBezig || Date.now() - pkReceptieAt < 30000) return;
    pkReceptieBezig = true;
    API.call('/supplier/receptie').then(d => { pkReceptie = d; pkReceptieAt = Date.now(); pkReceptieBezig = false; renderKamers(); })
      .catch(() => { pkReceptieBezig = false; pkReceptieAt = Date.now(); });
  }

  function renderKamers(){
    const tabBtn = $('#tabKamers');
    const aan = heeftKamers() || heeftOpdrachten() || heeftClubdorp();
    const tabNaam = heeftKamers() ? T('pd.t.kamers','Kamers') : heeftClubdorp() ? T('pd.t.dorp','Afdelingen') : T('pd.t.opdr','Opdrachten');
    if (tabBtn){
      tabBtn.classList.toggle('h-weg', !aan);
      const lbl = tabBtn.querySelector('span');
      if (lbl) lbl.textContent = tabNaam;
    }
    const kop = document.querySelector('.view[data-view="kamers"] h2');
    if (kop) kop.textContent = tabNaam;
    const wrap = $('#kamersWrap'); if (!wrap || !state) return;
    if (!aan){ wrap.innerHTML = ''; return; }
    // de nachtzaak: het hele afdelingenbord (entree, garderobe, bar, vip...)
    if (!heeftKamers() && heeftClubdorp()){
      wrap.innerHTML = pkDorpKaart();
      bindKamers(wrap);
      return;
    }
    // zonder kamers (schoonmaakbedrijf, zzp) werkt de tab op opdrachten
    if (!heeftKamers()) return renderOpdrachten(wrap);
    const rooms = (state.rooms || []).slice().sort((a,b) => (HK_ORDE[hkVan(a)] ?? 9) - (HK_ORDE[hkVan(b)] ?? 9));
    let html = '';
    // de receptie kijkt mee: vuile kamers met een aankomst vandaag gaan voor
    pkLaadReceptie();
    if (pkReceptie && (pkReceptie.hkEerst || []).length)
      html += '<div class="card s-b0bupo"><div class="k">'+T('hk.eerst','Eerst deze')+'</div>'+
        '<div class="s-g0r3ku"><b>'+pkReceptie.hkEerst.map(esc).join(', ')+'</b> · '+T('hk.eerst.s','daar komt vandaag alweer een gast aan.')+'</div></div>';
    // de AI kijkt vooruit: gasten onderweg (GPS) bepalen de prioriteit
    const onderweg = (state.guests || []).filter(g => g.heading && !g.arrived && Number.isFinite(g.etaMin));
    const vuil = rooms.filter(r => hkVan(r) === 'vuil').length;
    if (onderweg.length && vuil)
      html += '<div class="card s-1vstuvm"><div class="k">'+T('hk.prio','Prioriteit')+'</div>'+
        '<div class="s-g0rqkd">'+onderweg.length+' '+T('hk.gast','gast(en) onderweg, eerste over ~')+Math.min.apply(null, onderweg.map(g=>g.etaMin))+' min · '+vuil+' '+T('hk.vuilcnt','kamer(s) vuil')+'. '+T('hk.gast2','Zorg dat er een schone kamer klaarstaat.')+'</div></div>';
    // de teller van de vloer
    const n = s2 => rooms.filter(r => hkVan(r) === s2).length;
    html += '<div class="card stat"><div><b class="s-15g9sga">'+n('vuil')+'</b><span>'+T('hk.vuil','Vuil')+'</span></div>'+
      '<div><b class="s-14oeqwv">'+n('bezig')+'</b><span>'+T('hk.bezig','Bezig')+'</span></div>'+
      '<div><b class="s-yalcj8">'+n('schoon')+'</b><span>'+T('hk.schoon','Schoon')+'</span></div>'+
      '<div><b>'+rooms.filter(r=>r.vroegVrij).length+'</b><span>'+T('hk.vrij','Vrijgegeven')+'</span></div></div>';
    html += rooms.map(r => {
      const s2 = hkVan(r);
      const chip = s2==='schoon' ? '<span class="hkchip groen">'+T('hk.schoon','Schoon')+'</span>'
        : s2==='vuil' ? '<span class="hkchip rood">'+T('hk.vuil','Vuil')+'</span>'
        : s2==='bezig' ? '<span class="hkchip amber">'+T('hk.bezig','Bezig')+'</span>'
        : s2==='defect' ? '<span class="hkchip rood">'+T('hk.defect','Defect')+'</span>'
        : '<span class="hkchip">'+T('hk.bezet','Bezet')+'</span>';
      let acts = '';
      if (s2 === 'vuil') acts = '<button class="abtn" data-khk="'+r.id+'" data-st="bezig">▶ '+T('hk.start','Start')+'</button>';
      else if (s2 === 'bezig' || s2 === 'defect') acts = '<button class="abtn" data-khk="'+r.id+'" data-st="schoon">✓ '+T('hk.klaar','Schoon')+'</button>';
      else if (s2 === 'schoon') acts = r.vroegVrij
        ? '<button class="abtn ghost" data-vrij="'+r.id+'" data-op="uit">'+T('hk.vrijaf','Vrijgave intrekken')+'</button>'
        : '<button class="abtn" data-vrij="'+r.id+'" data-op="aan">'+T('hk.geefvrij','Geef vrij voor vroege check-in')+'</button>';
      return '<div class="card kamer '+s2+'">'+
        '<div class="s-wdsbtk"><b class="s-2uj31e">'+esc(r.name)+'</b>'+chip+'</div>'+
        (r.hk && r.hk.at ? '<div class="s-uzra94">'+timeAgo(r.hk.at)+(r.hk.by?' · '+esc(r.hk.by):'')+(r.hk.note?' · '+esc(r.hk.note):'')+'</div>' : '')+
        (r.vroegVrij ? '<div class="s-lukdsj">'+T('hk.vrijchip','vrij voor vroege check-in')+'</div>' : '')+
        '<div class="row s-q9vs12">'+acts+
          (s2 !== 'vuil' && s2 !== 'defect' ? '<button class="abtn ghost" data-khk="'+r.id+'" data-st="vuil">'+T('hk.checkout','Check-out (vuil)')+'</button>' : '')+
          (s2 !== 'defect' ? '<button class="abtn warn" data-defect="'+r.id+'">'+T('hk.defectmeld','Defect')+'</button>' : '')+
          '<button class="abtn ghost" data-mb="'+r.id+'">'+T('hk.minibar','Minibar')+'</button></div>'+
        (mbOpen === r.id ? minibarBlok(r) : '')+
      '</div>';
    }).join('');
    html += pkDorpKaart();
    wrap.innerHTML = html;
    bindKamers(wrap);
  }
  /* Het hoteldorp op zak: dezelfde afdelingslijsten als in de zaak-app.
     Kies je kant (concierge, parking, security, spa, klusjesman, IT...),
     zet posten erbij en tik ze een stap verder. */
  let pkDorp = null, pkDorpAt = 0, pkDorpBezig = false;
  let pkDorpKant = (() => { try { return localStorage.getItem('rtg_pda_dorp') || 'klussen'; } catch(e){ return 'klussen'; } })();
  function pkLaadDorp(){
    if (pkDorpBezig || Date.now() - pkDorpAt < 20000) return;
    pkDorpBezig = true;
    API.call('/supplier/dorp').then(d => { pkDorp = d; pkDorpAt = Date.now(); pkDorpBezig = false; renderKamers(); })
      .catch(() => { pkDorpBezig = false; pkDorpAt = Date.now(); });
  }
  // het specialistische gereedschap van de gekozen kant, compact op zak
  let pkTools = null, pkToolsKant = null, pkToolsBezig = false;
  function pkLaadTools(){
    if (pkToolsBezig || pkToolsKant === pkDorpKant) return;
    pkToolsBezig = true;
    const kant = pkDorpKant;
    API.call('/supplier/dorp/tools', { afdeling: kant }).then(d => { pkTools = d; pkToolsKant = kant; pkToolsBezig = false; renderKamers(); })
      .catch(() => { pkTools = null; pkToolsKant = kant; pkToolsBezig = false; });
  }
  function pkToolsHtml(){
    const t = pkTools;
    if (!t || pkToolsKant !== pkDorpKant || !Array.isArray(t.tools)) return '';
    const kop = titel => '<div style="margin-top:0.5rem;font-size:0.6rem;letter-spacing:0.1em;text-transform:uppercase;opacity:0.6;">'+esc(titel)+'</div>';
/* de gereedschappen op een bord tekenen */
    const regel = (icoon, links, rechts, rood) => '<div class="s-b8infn"><span>'+(icoon?icoon+' ':'')+links+'</span>'+(rechts?'<b class="' + (rood ? 's-1smzt78' : 's-qopcz1') + '">'+rechts+'</b>':'')+'</div>';
    return t.tools.map(w => {
      if (w.type === 'cijfers') return kop(w.titel)+regel('', w.items.map(i => esc(i.label)+' <b>'+esc(String(i.waarde))+'</b>').join(' · '), '');
      if (w.type === 'lijst') return kop(w.titel)+((w.rijen||[]).length
        ? w.rijen.slice(0, 6).map(r => regel(r.icoon||'', esc(r.tekst)+(r.sub?'<span style="display:block;font-size:0.7rem;opacity:0.7;">'+esc(r.sub)+'</span>':''), r.rechts?esc(r.rechts):'', r.rood)).join('')
        : '<div style="font-size:0.75rem;opacity:0.65;margin-top:0.25rem;">'+esc(w.leeg||'')+'</div>');
      if (w.type === 'knoppen') return kop(w.titel)+'<div class="s-1n9jr2z">'+
        (w.knoppen||[]).map(k => '<button class="abtn ghost" data-pkdsnelknop="'+esc(k)+'">'+esc(k)+'</button>').join('')+'</div>';
      if (w.type === 'actie') return '<button class="abtn" data-pkdactie="'+esc(w.tekst)+'" style="width:100%;margin-top:0.5rem;">'+esc(w.knop)+'</button>';
      // de leeftijdscheck aan de deur: ja/nee op codenaam, zonder gegevens
      if (w.type === 'leeftijd') return kop(w.titel)+
        '<div class="s-vhf8p1"><input id="pkLftIn" placeholder="'+T('pd.lft.ph','Codenaam van de gast')+'" class="s-58tuot">'+
        '<button class="abtn" data-pklft="18">18+?</button><button class="abtn ghost" data-pklft="21">21+?</button></div>'+
        '<div id="pkLftUit" style="margin-top:0.25rem;font-size:0.78rem;color:var(--soft);">'+esc(w.hint||'')+'</div>';
      if (w.type === 'meter') return kop(w.titel)+'<div class="s-1n9jr2z">'+
        (w.opties||[]).map(o => '<button class="abtn'+(w.stand&&w.stand.stand===o?'':' ghost')+'" data-pkdmeter="'+esc(o)+'" style="flex:1;min-width:70px;">'+esc(o)+'</button>').join('')+'</div>';
      return '';
    }).join('');
  }
  function pkDorpKaart(){
    pkLaadDorp();
    if (!pkDorp) return '';
    const afd = pkDorp.afdelingen.find(a => a.key === pkDorpKant) || pkDorp.afdelingen[0];
    pkDorpKant = afd.key;
    pkLaadTools();
    return '<div class="card"><div class="k" style="display:flex;justify-content:space-between;align-items:center;">'+T('pd.dorp','Afdelingen')+
      '<button class="abtn ghost" id="pkDorpChat" style="font-size:0.66rem;">'+T('pd.dorp.chat','Teamchat')+'</button></div>'+
      '<div class="s-ddcl0h">'+pkDorp.afdelingen.map(a =>
        '<button class="abtn'+(a.key===pkDorpKant?'':' ghost')+'" data-pkdkant="'+a.key+'">'+RTGGlyf.tekst(a.icon)+(a.openAantal?' '+a.openAantal:'')+'</button>').join('')+'</div>'+
      '<div class="s-cb89dq">'+RTGGlyf.tekst(afd.icon)+' '+esc(afd.label)+' · '+afd.keten.join(' · ')+'</div>'+
      pkToolsHtml()+
      (afd.open.length ? afd.open.map(p => {
        const i = afd.keten.indexOf(p.status);
        const volgende = i >= 0 && i < afd.keten.length - 1 ? afd.keten[i + 1] : null;
        return '<div class="task"><div class="t"><b>'+(p.waar?esc(p.waar)+' · ':'')+esc(p.tekst)+'</b><span>'+esc(p.status)+' · '+esc(p.door)+' · '+timeAgo(p.updatedAt||p.at)+
          ((p.via||[]).length?' · '+T('pd.dorp.via','via')+' '+p.via.map(esc).join(', '):'')+'</span></div>'+
          '<div class="s-1x92i8j">'+(volgende?'<button class="abtn" data-pkdverder="'+p.id+'">'+esc(volgende)+'</button>':'')+
          '<button class="abtn ghost" data-pkdstuur="'+p.id+'" aria-label="doorsturen">↪</button></div></div>';
      }).join('') : '<div class="s-1sydj7f">'+T('pd.dorp.leeg','Niets open bij deze afdeling.')+'</div>')+
      (pkDorpKant === 'concierge' && pkBuurt && pkBuurt.length
        ? '<div class="s-1x1ad40">'+T('pd.dorp.buurt','In de buurt')+'</div>'+
          '<div class="s-1n9jr2z">'+pkBuurt.map(b =>
            '<button class="abtn ghost" data-pkdbuurt="'+esc(b.naam)+'" data-soort="'+esc(b.soort)+'" data-km="'+b.km+'">'+RTGGlyf.tekst(b.icon)+' '+esc(b.naam)+' · '+b.km+' km</button>').join('')+'</div>'
        : '')+
      '<button class="abtn ghost" data-pkdnieuw style="width:100%;margin-top:0.5rem;">+ '+T('pd.dorp.nieuw','Zet iets op de lijst')+'</button></div>';
  }
  // de buurt voor de concierge-kant op zak
  let pkBuurt = null, pkBuurtBezig = false;
  function pkLaadBuurt(){
    if (pkBuurt || pkBuurtBezig) return;
    pkBuurtBezig = true;
    API.call('/supplier/dorp/buurt').then(d => { pkBuurt = d.buurt || []; pkBuurtBezig = false; renderKamers(); })
      .catch(() => { pkBuurt = []; pkBuurtBezig = false; });
  }
  /* opdrachten: de flow voor schoonmaakbedrijven en zzp'ers. Geen kamerbord
     maar de eigen boekingen: bevestigen, op locatie werken en afronden. */
  function renderOpdrachten(wrap){
    const bs = state.boekingen || [];
    const open = bs.filter(b => b.status === 'aangevraagd');
    const komend = bs.filter(b => b.status === 'bevestigd');
    const kaart = (b, acties) => '<div class="card kamer '+(b.status==='bevestigd'?'bezig':'vuil')+'">'+
      '<div class="s-wdsbtk"><b class="s-2uj31e">'+esc(b.service && b.service.name || 'Opdracht')+'</b>'+
      '<span class="hkchip'+(b.status==='bevestigd'?' amber':' rood')+'">'+(b.status==='bevestigd'?T('hk.o.bevestigd','Ingepland'):T('hk.o.nieuw','Nieuw'))+'</span></div>'+
      '<div class="s-1m4ytk4">'+esc(b.customerCodename||'')+(b.wanneer?' · '+esc(b.wanneer):'')+(b.price?' · '+eur(b.price):'')+'</div>'+
      (b.note?'<div class="s-o2xnz3">'+esc(b.note)+'</div>':'')+
      (b.zorg?'<div class="s-sthtyi">'+esc(pkZorg(b.zorg))+'</div>':'')+
      '<div class="row s-q9vs12">'+acties+'</div></div>';
    let html = '<div class="card stat"><div><b class="s-15g9sga">'+open.length+'</b><span>'+T('hk.o.nieuw','Nieuw')+'</span></div>'+
      '<div><b class="s-14oeqwv">'+komend.length+'</b><span>'+T('hk.o.bevestigd','Ingepland')+'</span></div></div>';
    html += open.map(b => kaart(b, '<button class="abtn" data-bk="'+b.ref+'" data-st="bevestigd">✓ '+T('hk.o.bevestig','Bevestig')+'</button><button class="abtn warn" data-bk="'+b.ref+'" data-st="geweigerd">'+T('hk.o.weiger','Weiger')+'</button>')).join('');
    html += komend.map(b => kaart(b, '<button class="abtn" data-bk="'+b.ref+'" data-st="afgerond">✓ '+T('hk.o.klaar','Rond af')+'</button>')).join('');
    if (!open.length && !komend.length) html += '<div class="card">'+T('hk.o.leeg','Geen open opdrachten. Nieuwe boekingen verschijnen hier vanzelf.')+'</div>';
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-bk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/booking/status', { ref: b.dataset.bk, status: b.dataset.st }); await refresh(); } catch(e){ toast(e.message); }
    }));
  }
  function minibarBlok(r){
    const mb = (state.minibar && state.minibar.catalog) || [];
    return '<div class="s-1yg94ks">'+
      mb.map(x => '<div class="mbrow"><span class="s-2ty0gz">'+esc(x.name)+' <span class="s-uqbevk">'+eur(x.price)+'</span></span>'+
        '<span class="q"><button data-mbmin="'+x.id+'" aria-label="minder">−</button><b>'+(mbTel[x.id]||0)+'</b><button data-mbplus="'+x.id+'" aria-label="meer">+</button></span></div>').join('')+
      '<button class="abtn" data-mbboek="'+esc(r.name)+'" style="width:100%;margin-top:0.5rem;">'+T('hk.boek','Boek op de kamer')+'</button></div>';
  }
  function bindKamers(wrap){
    // het hoteldorp: kant kiezen, posten doorzetten, en er iets bij zetten
    wrap.querySelectorAll('[data-pkdkant]').forEach(b => b.addEventListener('click', () => {
      pkDorpKant = b.dataset.pkdkant;
      try { localStorage.setItem('rtg_pda_dorp', pkDorpKant); } catch(e){}
      renderKamers();
    }));
    // het specialistische gereedschap: logmoment, meter en snelposten
    wrap.querySelectorAll('[data-pkdactie]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/dorp/post', { afdeling: pkDorpKant, waar: '', tekst: b.dataset.pkdactie, directKlaar: true }); toast(T('dorp.geklokt','Geklokt.')); pkDorpAt = 0; pkToolsKant = null; pkLaadDorp(); }
      catch(e){ toast(e.message); }
    }));
    // elke afdeling in een tik bij de teamchat, de collegachat en de teamcall
/* de dorpschat, en de leeftijdscheck die ja of nee zegt en nooit gegevens */
    const pdc = wrap.querySelector('#pkDorpChat');
    if (pdc) pdc.addEventListener('click', () => openTab('team'));
    // de leeftijdscheck: de paspoort-bevestiging geeft ja/nee, nooit gegevens
    wrap.querySelectorAll('[data-pklft]').forEach(b => b.addEventListener('click', async () => {
      const inp = wrap.querySelector('#pkLftIn'), uit = wrap.querySelector('#pkLftUit');
      const codenaam = (inp && inp.value || '').trim();
      if (!codenaam){ toast(T('pd.lft.leeg','Vul de codenaam van de gast in.')); return; }
      const min = Number(b.dataset.pklft);
      try {
        const r = await API.call('/supplier/paspoort/vraag', { codenaam, niveau: 'bevestiging', minLeeftijd: min });
        const ok = r.bevestiging && r.bevestiging.voldoetLeeftijd === true;
        if (navigator.vibrate) navigator.vibrate(ok ? 80 : [200, 80, 200]);
        uit.innerHTML = ok
          ? '<b class="s-13791xt">'+esc(codenaam)+' '+T('pd.lft.ja','is')+' '+min+'+</b>'
          : '<b class="s-1psrm17">'+esc(codenaam)+' '+T('pd.lft.nee','is NIET aantoonbaar')+' '+min+'+</b>';
      } catch(e){ uit.innerHTML = '<b class="s-14oqrbo">'+esc(e.message)+'</b>'; }
    }));
    wrap.querySelectorAll('[data-pkdmeter]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/dorp/drukte', { afdeling: pkDorpKant, stand: b.dataset.pkdmeter }); pkToolsKant = null; pkLaadTools(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-pkdsnelknop]').forEach(b => b.addEventListener('click', async () => {
      const afd = pkDorp && (pkDorp.afdelingen.find(a => a.key === pkDorpKant) || pkDorp.afdelingen[0]);
      if (!afd) return;
      const waar = prompt(afd.waarHint) || '';
      try { await API.call('/supplier/dorp/post', { afdeling: afd.key, waar, tekst: b.dataset.pkdsnelknop }); toast(afd.icon+' '+T('pd.dorp.gezet','Staat op de lijst.')); pkDorpAt = 0; pkToolsKant = null; pkLaadDorp(); }
      catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-pkdverder]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/dorp/verder', { id: b.dataset.pkdverder }); pkDorpAt = 0; pkToolsKant = null; pkLaadDorp(); } catch(e){ toast(e.message); }
    }));
    // doorsturen: de post reist naar een andere afdeling, met het spoor erbij
    wrap.querySelectorAll('[data-pkdstuur]').forEach(b => b.addEventListener('click', async () => {
      if (!pkDorp) return;
      const naar = prompt(T('pd.dorp.stuurwaar','Naar welke afdeling?')+' ('+pkDorp.afdelingen.map(a=>a.key).join(', ')+')');
      if (!naar) return;
      try {
        await API.call('/supplier/dorp/stuurdoor', { id: b.dataset.pkdstuur, naar: naar.trim().toLowerCase() });
        toast('↪ '+T('pd.dorp.gestuurd','Doorgestuurd.'));
        pkDorpAt = 0; pkToolsKant = null; pkLaadDorp();
      } catch(e){ toast(e.message); }
    }));
    // de buurt: een tik zet de naam alvast in de wens
    if (pkDorpKant === 'concierge') pkLaadBuurt();
    wrap.querySelectorAll('[data-pkdbuurt]').forEach(b => b.addEventListener('click', async () => {
      const afd = pkDorp && pkDorp.afdelingen.find(a => a.key === 'concierge');
      const waar = prompt(afd ? afd.waarHint : 'Kamer') || '';
      const tekst = prompt(T('pd.dorp.regelwat','Wat regelen we bij')+' '+b.dataset.pkdbuurt+' ('+b.dataset.soort+', '+b.dataset.km+' km)?');
      if (!tekst) return;
      try {
        await API.call('/supplier/dorp/post', { afdeling: 'concierge', waar, tekst: b.dataset.pkdbuurt+': '+tekst });
        toast(''+T('pd.dorp.gezet','Staat op de lijst.'));
        pkDorpAt = 0; pkToolsKant = null; pkLaadDorp();
      } catch(e){ toast(e.message); }
    }));
    const dn = wrap.querySelector('[data-pkdnieuw]'); if (dn) dn.addEventListener('click', async () => {
      const afd = pkDorp && (pkDorp.afdelingen.find(a => a.key === pkDorpKant) || pkDorp.afdelingen[0]);
      if (!afd) return;
      const waar = prompt(afd.waarHint) || '';
      const tekst = prompt(afd.watHint);
      if (!tekst) return;
      try { await API.call('/supplier/dorp/post', { afdeling: afd.key, waar, tekst }); toast(afd.icon+' '+T('pd.dorp.gezet','Staat op de lijst.')); pkDorpAt = 0; pkToolsKant = null; pkLaadDorp(); }
      catch(e){ toast(e.message); }
    });
    wrap.querySelectorAll('[data-khk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/hk', { id: b.dataset.khk, status: b.dataset.st }); await refresh(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-vrij]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/room/vrij', { id: b.dataset.vrij, op: b.dataset.op === 'aan' }); toast(b.dataset.op==='aan' ? ''+T('hk.vrijtoast','Vrijgegeven; de receptie ziet het direct.') : T('hk.vrijaf','Vrijgave intrekken')); await refresh(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-defect]').forEach(b => b.addEventListener('click', async () => {
      const note = prompt(T('hk.defectq','Wat is er kapot?'), '');
      if (note === null) return;
      try { await API.call('/supplier/room/hk', { id: b.dataset.defect, status: 'defect', note }); await refresh(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-mb]').forEach(b => b.addEventListener('click', () => {
      mbOpen = mbOpen === b.dataset.mb ? null : b.dataset.mb;
      mbTel = {};
      renderKamers();
    }));
    wrap.querySelectorAll('[data-mbplus]').forEach(b => b.addEventListener('click', () => { mbTel[b.dataset.mbplus] = (mbTel[b.dataset.mbplus]||0)+1; renderKamers(); }));
    wrap.querySelectorAll('[data-mbmin]').forEach(b => b.addEventListener('click', () => { mbTel[b.dataset.mbmin] = Math.max(0,(mbTel[b.dataset.mbmin]||0)-1); renderKamers(); }));
/* de minibar boeken vanaf de kamer */
    wrap.querySelectorAll('[data-mbboek]').forEach(b => b.addEventListener('click', async () => {
      const items = Object.entries(mbTel).filter(([,q]) => q > 0).map(([id, qty]) => ({ id, qty }));
      if (!items.length) return;
      try { await API.call('/supplier/minibar/count', { room: b.dataset.mbboek, items }); mbOpen = null; mbTel = {}; toast(''+T('hk.geboekt','Geboekt op de kamer.')); await refresh(); } catch(e){ toast(e.message); }
    }));
  }

  /* Hulp & zaken: EHBO-kennis direct bij de hand, de vertrouwenspersoon van
     RTG (volledig buiten de werkgever om) en de eigen administratie. */
  let hulpOpen = null, ziekArm = false;
  const EHBO_GIDS = () => lang() === 'en' ? [
    { t: 'Resuscitation (CPR)', i: '', s: ['Check consciousness and breathing; shout for help.', 'Call 112 (or have someone call) and ask for an AED.', '30 chest compressions: centre of the chest, 5-6 cm deep, 100-120 per minute.', '2 rescue breaths, then keep alternating 30 to 2.', 'Use the AED as soon as it arrives and follow its instructions.', 'Continue until professional help takes over.'] },
    { t: 'Choking', i: '', s: ['Encourage coughing first.', 'Not working? Give up to 5 firm blows between the shoulder blades.', 'Still stuck? Up to 5 abdominal thrusts (Heimlich manoeuvre).', 'Keep alternating 5 blows and 5 thrusts; call 112 if it does not clear.'] },
    { t: 'Burns', i: '', s: ['Cool 10 to 20 minutes with lukewarm, gently running water.', 'No ice, no butter, no ointments.', 'Never pull off clothing that sticks to the skin.', 'Cover loosely with a sterile dressing; blisters or a large area: see a doctor.'] },
    { t: 'Severe bleeding', i: '', s: ['Press firmly on the wound with a clean cloth.', 'Keep pressing; do not lift it to look.', 'Raise the arm or leg if possible.', 'Call 112 for severe or spurting bleeding.'] },
    { t: 'Allergic reaction', i: '', s: ['Known allergy with an adrenaline pen? Use it on the outside of the thigh.', 'Call 112 for swelling of face or throat, or trouble breathing.', 'Loosen tight clothing; let the person sit or lie comfortably.', 'Stay with them; a second dose can be needed after 5 to 15 minutes.'] },
    { t: 'Unconscious but breathing', i: '', s: ['Place the person on their side (recovery position), head tilted back.', 'Call 112.', 'Keep checking the breathing until help arrives.'] },
    { t: 'Heart attack or stroke', i: '', s: ['Heart attack: pressure on the chest, pain to arm or jaw, sweating. Call 112 and let the person rest half-sitting.', 'Stroke, think FAST: Face (drooping mouth), Arm (weakness), Speech (confused), Time: call 112 at once.', 'Note the time the symptoms started; the hospital needs it.'] }
  ] : [
    { t: 'Reanimatie', i: '', s: ['Controleer bewustzijn en ademhaling; roep om hulp.', 'Bel 112 (of laat bellen) en vraag om een AED.', '30 borstcompressies: midden op de borst, 5-6 cm diep, 100-120 per minuut.', '2 beademingen, en blijf wisselen: 30 om 2.', 'Gebruik de AED zodra die er is en volg de gesproken instructies.', 'Ga door tot professionele hulp het overneemt.'] },
    { t: 'Verslikking', i: '', s: ['Laat eerst flink hoesten.', 'Helpt dat niet? Geef maximaal 5 stevige klappen tussen de schouderbladen.', 'Zit het nog vast? Maximaal 5 buikstoten (Heimlich-greep).', 'Blijf wisselen: 5 klappen, 5 stoten. Bel 112 als het niet loskomt.'] },
    { t: 'Brandwond', i: '', s: ['Koel 10 tot 20 minuten met lauw, zacht stromend water.', 'Geen ijs, geen boter, geen zalf.', 'Trek kleding die aan de huid plakt nooit los.', 'Dek losjes af met steriel verband; blaren of een groot oppervlak: naar een arts.'] },
    { t: 'Ernstige bloeding', i: '', s: ['Druk stevig op de wond met een schone doek.', 'Blijf drukken; til de doek niet op om te kijken.', 'Houd de arm of het been omhoog als dat kan.', 'Bel 112 bij een ernstige of spuitende bloeding.'] },
    { t: 'Allergische reactie', i: '', s: ['Bekende allergie met een adrenalinepen? Zet die op de buitenkant van het bovenbeen.', 'Bel 112 bij een opgezwollen gezicht of keel, of moeite met ademen.', 'Maak knellende kleding los; laat rustig zitten of liggen.', 'Blijf erbij; na 5 tot 15 minuten kan een tweede dosis nodig zijn.'] },
    { t: 'Bewusteloos, maar ademt', i: '', s: ['Leg de persoon op de zij (stabiele zijligging), hoofd iets achterover.', 'Bel 112.', 'Blijf de ademhaling controleren tot er hulp is.'] },
    { t: 'Hartaanval of beroerte', i: '', s: ['Hartaanval: drukkende pijn op de borst, uitstraling naar arm of kaak, zweten. Bel 112 en laat halfzittend rusten.', 'Beroerte, denk aan FAST: Face (scheve mond), Arm (uitvalt), Speech (verwarde spraak), Time: bel direct 112.', 'Noteer hoe laat de klachten begonnen; het ziekenhuis heeft dat nodig.'] }
  ];
  // Training & tips: micro-learning in de PDA. Rol-bewuste tips, een tip van de
  // dag, een AI-coach en (voor de manager) eigen huistips van de zaak.
  // De trainingskaart is met het componentframework (Util.el) gebouwd: tekst
  // wordt structureel als tekstknoop gezet (dus altijd veilig ge-escaped) en de
  // knoppen dragen hun eigen handler. renderHulp laat er een plek voor open
  // (#trainKaart); vulTrainingKaart() tekent hem daarin, ook na een klik.
  function trainingKaart(){ return trainData ? '<div id="trainKaart"></div>' : ''; }
  function vulTrainingKaart(){
    const c = document.getElementById('trainKaart');
    if (!c || !window.Util) return;
    const node = bouwTrainingKaart();
    Util.vervang(c, node || document.createTextNode(''));
  }
  function bouwTrainingKaart(){
    if (!trainData) return null;
    const E = Util.el, t = trainData, tvd = t.tipVanDeDag;
    const alle = t.tips || [], eigen = t.eigen || [], gelezen = t.gelezen || [];
    const totaal = alle.length, klaar = gelezen.filter(g => alle.some(x => x.t === g)).length;
    const pct = totaal ? Math.round(klaar / totaal * 100) : 0;
    const label = { fontSize: '0.62rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--soft)' };

    /* De id hoort hier te staan. Wie op een trage tafel tikt, komt via
       personeel-04.js in dit tabblad en dat zoekt #coachVraag op om de cursor
       er meteen in te zetten. Dat veld had geen id, dus die sprong deed niets
       -- en niets viel op: het tabblad ging wel open. */
    const coachInp = E('input', { id: 'coachVraag', placeholder: coachRef ? T('pd.tr.askctx', 'Vraag over deze tafel... bijv. waar let ik op?') : T('pd.tr.ask', 'Vraag de coach... bijv. hoe stel ik een wijn voor?') });
    const coachBtn = E('button', { onclick: async () => {
      const vraag = (coachInp.value || '').trim();
      if (!vraag) return;
      coachBtn.disabled = true; coachBtn.textContent = '...';
      try { coachAntwoord = await API.call('/supplier/coach', coachRef ? { vraag, ref: coachRef } : { vraag }); }
      catch (e) { toast(e.message); }
      vulTrainingKaart();
    } }, T('pd.tr.coach', 'Vraag'));

    function tipRij(x){
      const g = gelezen.includes(x.t);
      return E('div', { class: 'task', style: g ? { alignItems: 'flex-start', opacity: '0.7' } : { alignItems: 'flex-start' } },
        E('button', { class: 'ic', 'aria-label': g ? T('pd.tr.unread', 'Markeer als ongelezen') : T('pd.tr.mark', 'Markeer als gelezen'),
          style: { cursor: 'pointer', background: 'none', border: 'none', fontSize: '1.1rem' },
          onclick: async () => {
            const uit = (trainData.gelezen || []).includes(x.t);
            try { const d = await API.call('/supplier/training/gelezen', { titel: x.t, uit }); if (trainData) trainData.gelezen = d.gelezen; vulTrainingKaart(); }
            catch (e) { toast(e.message); }
          /* Deze knop was leeg (twee lege strings) sinds de emoji-ronde: geen
             vinkje, geen rondje, dus niets om aan te tikken. De aria-label was
             er nog wel, dus alleen wie ziet had er last van. Een vinkje en een
             open rondje, in dezelfde tekentaal als de kruisknop hiernaast. */
          } }, g ? '✓' : '○'),
        E('div', { class: 't' }, E('b', {}, x.t), E('span', { style: { lineHeight: '1.5' } }, x.s)),
        (t.kanBeheren && eigen.some(e => e.t === x.t)) ? E('button', { class: 'abtn ghost', style: { flex: '0 0 auto', padding: '0.25rem 0.5rem', fontSize: '0.7rem' },
          onclick: async () => { try { await API.call('/supplier/training/remove', { titel: x.t }); await laadZaken(); vulTrainingKaart(); } catch (e) { toast(e.message); } } }, '✕') : null
      );
    }

    let beheer = null;
/* een teamtip plaatsen */
    if (t.kanBeheren) {
      const titelInp = E('input', { placeholder: T('pd.tr.title', 'Titel, bijv. Onze wijn-aanpak'), style: { width: '100%', marginBottom: '0.4rem' } });
      const tekstInp = E('input', { placeholder: T('pd.tr.text', 'De tip in een of twee zinnen...') });
      const addBtn = E('button', { onclick: async () => {
        const titel = (titelInp.value || '').trim(), tekst = (tekstInp.value || '').trim();
        if (!titel || !tekst) { toast(T('pd.tr.leeg', 'Geef een titel en een tekst.')); return; }
        try { await API.call('/supplier/training/add', { titel, tekst }); toast('' + T('pd.tr.added', 'Huistip toegevoegd voor het team.')); tipsOpen = true; await laadZaken(); vulTrainingKaart(); }
        catch (e) { toast(e.message); }
      } }, T('pd.tr.add', 'Voeg toe'));
      beheer = E('div', { style: { marginTop: '0.7rem', paddingTop: '0.6rem', borderTop: '1px solid var(--line,rgba(255,255,255,0.08))' } },
        E('div', { style: Object.assign({}, label, { marginBottom: '0.4rem' }) }, T('pd.tr.own', 'Eigen huistip toevoegen')),
        titelInp,
        E('div', { class: 'compose', style: { padding: '0' } }, tekstInp, addBtn));
    }

    return E('div', { class: 'card' },
      E('div', { class: 'k' }, '' + T('pd.tr.h', 'Training & tips'),
        t.func ? E('span', { style: { fontWeight: '500', color: 'var(--soft)', fontSize: '0.72rem' } }, ' ' + t.func) : null),
      tvd ? E('div', { style: { marginTop: '0.6rem', padding: '0.7rem 0.8rem', borderRadius: '12px', background: 'linear-gradient(135deg,rgba(197,160,89,0.16),rgba(197,160,89,0.05))', border: '1px solid rgba(197,160,89,0.3)' } },
        E('div', { style: Object.assign({}, label, { color: 'var(--gold)' }) }, T('pd.tr.tvd', 'Tip van de dag')),
        E('b', { style: { display: 'block', marginTop: '0.25rem', fontSize: '0.9rem' } }, tvd.t),
        E('span', { style: { display: 'block', marginTop: '0.2rem', fontSize: '0.8rem', lineHeight: '1.5', color: 'var(--muted)' } }, tvd.s)) : null,
      totaal ? E('div', { style: { marginTop: '0.6rem' } },
        E('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '0.66rem', color: 'var(--soft)' } },
          E('span', {}, T('pd.tr.prog', 'Voortgang')), E('span', {}, klaar + ' / ' + totaal + ' ' + T('pd.tr.read', 'gelezen'))),
        E('div', { style: { height: '7px', borderRadius: '99px', background: 'var(--line,rgba(255,255,255,0.1))', marginTop: '0.3rem', overflow: 'hidden' } },
          E('div', { style: { height: '100%', width: pct + '%', background: 'linear-gradient(90deg,var(--gold),#e6c874)', borderRadius: '99px', transition: 'width .35s' } })),
        (klaar >= totaal) ? E('div', { style: { marginTop: '0.3rem', fontSize: '0.7rem', color: 'var(--green)' } }, '' + T('pd.tr.allread', 'Alle tips gelezen. Topper!')) : null) : null,
      coachRef ? E('div', { style: { marginTop: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: 'var(--gold)' } },
        '' + T('pd.tr.ctx', 'Coaching voor') + ' ' + (coachRefTafel || coachRef) + ' ',
        E('button', { class: 'abtn ghost', style: { padding: '0.1rem 0.4rem', fontSize: '0.68rem', lineHeight: '1' },
          onclick: () => { coachRef = null; coachRefTafel = null; vulTrainingKaart(); } }, '✕')) : null,
      E('div', { class: 'compose', style: { padding: '0.55rem 0 0' } }, coachInp, coachBtn),
      coachAntwoord ? E('div', { style: { marginTop: '0.55rem', padding: '0.65rem 0.8rem', borderRadius: '12px', background: 'var(--panel2,rgba(255,255,255,0.04))', border: '1px solid var(--line,rgba(255,255,255,0.08))' } },
        E('div', { style: Object.assign({}, label, { letterSpacing: '0.1em' }) }, (coachAntwoord.bron === 'ai' ? T('pd.tr.ai', 'AI-coach') : T('pd.tr.bib', 'Uit de tips')) + (coachAntwoord.tafel ? ' · ' + coachAntwoord.tafel : '')),
        E('span', { style: { display: 'block', marginTop: '0.25rem', fontSize: '0.82rem', lineHeight: '1.55' } }, coachAntwoord.antwoord)) : null,
      alle.length ? E('button', { class: 'abtn ghost', style: { width: '100%', marginTop: '0.6rem' },
        onclick: () => { tipsOpen = !tipsOpen; vulTrainingKaart(); } },
        tipsOpen ? ('▲ ' + T('pd.tr.hide', 'Verberg de tips')) : ('▼ ' + T('pd.tr.all', 'Alle tips voor mijn rol') + ' (' + alle.length + ')')) : null,
      tipsOpen ? E('div', { style: { marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' } }, alle.map(tipRij)) : null,
      beheer
    );
  }
  let pkFlLaatst = ''; // het laatste Fluister-antwoord blijft staan bij her-render
  function renderHulp(){
    const gids = EHBO_GIDS();
    const tr = (zaken && zaken.trust) || { anon: false, messages: [] };
    const vl = (zaken && zaken.verlof) || [];
    const VST = {
      nieuw: [T('pd.vl.new','in behandeling'), 'var(--soft)'],
      goedgekeurd: [T('pd.vl.ok','goedgekeurd'), 'var(--green)'],
      afgewezen: [T('pd.vl.no','afgewezen'), 'var(--burgundy)'],
      gemeld: [T('pd.vl.zm','gemeld'), 'var(--green)']
    };
/* Fluister: de persoonlijke assistent, nooit gedeeld met de werkgever */
    $('#hulpWrap').innerHTML =
      // Fluister: de persoonlijke assistent van dit personeelslid (eigen
      // geheugen, nooit gedeeld met de werkgever)
      '<div class="card"><div class="k">✦ '+T('pd.fl.h','Mijn assistent')+'</div>'+
      '<div class="s-1dlzpnu">'+T('pd.fl.d','Uw eigen assistent. Hij onthoudt wat u hem vertelt ("onthoud dat...") en leert van wat u gebruikt; vraag "wat weet je over mij" en wis wanneer u wilt.')+'</div>'+
      '<div id="pkFlSein"></div>'+
      '<div id="pkFlUit" style="margin-top:0.45rem;font-size:0.8rem;line-height:1.5;">'+(pkFlLaatst||'')+'</div>'+
      '<div class="s-1stuony"><input id="pkFlIn" placeholder="'+T('pd.fl.ph','Vraag iets, of: onthoud dat...')+'" class="s-1143q4m">'+
      '<button class="abtn ghost" id="pkFlMic" aria-label="'+T('pd.fl.mic','Spreek uw vraag in')+'"></button>'+
      '<button class="abtn" id="pkFlStuur">'+T('pd.fl.stuur','Stuur')+'</button></div></div>'+
      trainingKaart()+
      '<div class="card"><div class="k">'+T('pd.eh.h','EHBO, direct bij de hand')+'</div>'+
      '<div class="s-v4g2d9">'+
        '<a href="tel:112" class="abtn" style="text-decoration:none;text-align:center;flex:1;">'+T('pd.eh.112','Bel 112')+'</a>'+
        '<button class="abtn ghost h-flex1" id="ehboAlarm">'+T('pd.eh.alarm','EHBO-alarm team')+'</button></div>'+
      gids.map((g, i) =>
        '<div class="task s-3vd53t" data-eh="'+i+'"><span class="ic">'+g.i+'</span><div class="t"><b>'+g.t+'</b>'+
        (hulpOpen === i
          ? '<ol class="s-1tkl25v">'+g.s.map(x => '<li>'+x+'</li>').join('')+'</ol>'
          : '<span>'+T('pd.eh.open','Tik voor de stappen')+'</span>')+
        '</div></div>').join('')+
      '<div class="s-1xzubp5">'+T('pd.eh.disc','Dit is een geheugensteun, geen opleiding. Bel bij twijfel altijd 112.')+'</div></div>'+

      '<div class="card"><div class="k">'+T('pd.tp.h','Vertrouwenspersoon van RTG')+'</div>'+
      '<div class="s-lkp24d">'+T('pd.tp.s','Volledig vertrouwelijk: uw werkgever ziet hier niets van. Alleen de vertrouwenspersoon van RTG leest en beantwoordt uw bericht. Voor alles wat u niet op de zaak kwijt kunt: van een onveilig gevoel tot problemen met een leidinggevende.')+'</div>'+
      (tr.messages.length ? '<div class="chat h-mt60">'+tr.messages.map(m =>
        '<div class="msg '+(m.from === 'staff' ? 'me' : 'other')+'">'+(m.from === 'rtg' ? '<span class="who">'+T('pd.tp.rtg','Vertrouwenspersoon RTG')+'</span>' : '')+esc(m.text)+'</div>').join('')+'</div>' : '')+
      '<label class="s-pgr0m8"><input type="checkbox" id="tpAnon"'+(tr.anon ? ' checked' : '')+'> '+T('pd.tp.anon','Verstuur anoniem (uw naam wordt niet gedeeld)')+'</label>'+
      '<div class="compose s-oeboaz"><input id="tpText" placeholder="'+T('pd.tp.ph','Vertel in vertrouwen wat er speelt...')+'"><button id="tpSend">'+T('pd.send','Stuur')+'</button></div></div>'+

      '<div class="card"><div class="k">'+T('pd.ad.h','Mijn administratie')+'</div>'+
      '<button class="abtn ghost" id="'+(vl.some(v => v.soort === 'ziek' && !v.tot) ? 'beterBtn' : 'ziekBtn')+'" style="width:100%;margin-top:0.5rem;">'+(vl.some(v => v.soort === 'ziek' && !v.tot) ? T('pd.ad.beter','Ik ben weer beter') : ziekArm ? ''+T('pd.ad.ziek2','Tik nogmaals om de ziekmelding te bevestigen') : ''+T('pd.ad.ziek','Ziek melden'))+'</button>'+
      '<div class="s-md2d33">'+T('pd.ad.verlof','Verlof aanvragen')+'</div>'+
      '<div class="s-v4g2d9"><input type="date" id="vlVan" class="vlin s-1ujuoye"><input type="date" id="vlTot" class="vlin s-1ujuoye"></div>'+
      '<div class="compose s-1ult97w"><span class="h-flex1 h-zachter">'+T('pd.ad.geenreden','Een reden is niet nodig.')+'</span><button id="vlGo">'+T('pd.ad.vraag','Vraag aan')+'</button></div>'+
      (vl.length ? '<div class="h-mt60">'+vl.map(v =>
        '<div class="task"><span class="ic">'+(v.soort === 'ziek' ? '' : '')+'</span><div class="t"><b>'+(v.soort === 'ziek' ? T('pd.ad.zm','Ziekmelding')+' '+v.van : v.van+' t/m '+(v.tot || ''))+'</b></div>'+
        '<span style="font-size:0.64rem;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:'+(VST[v.status] || [v.status, 'var(--soft)'])[1]+';">'+(VST[v.status] || [v.status])[0]+'</span></div>').join('')+'</div>' : '')+
      '</div>'+

      (() => { const mijnCon = (pdContracten||[]).filter(c => c.partij.kind === 'staff' && c.partij.naam === me.name);
        return mijnCon.length ? '<div class="card"><div class="k">\uD83D\uDCDD '+T('pd.ct.h','Mijn contracten')+'</div>'+
        mijnCon.map(c => {
          const ikGetekend = !!c.tekenPartij, zaakGetekend = !!c.tekenZaak;
          return '<div class="task s-116qcbx"><div class="t"><b>'+esc(c.titel)+'</b><span>'+T('pd.ct.'+c.soort, c.soort)+' \u00B7 '+(zaakGetekend?'\u2705':'\u25CB')+' '+T('pd.ct.zaak','zaak')+' / '+(ikGetekend?'\u2705':'\u25CB')+' '+T('pd.ct.ik','ik')+'</span></div>'+
          (c.velden && c.velden.length ? '<div class="s-114a5um">'+c.velden.map(v=>esc(v.label)+': '+esc(v.waarde)).join(' \u00B7 ')+'</div>' : '')+
          '<details class="h-mt30"><summary class="s-1mwt7yy">'+T('pd.ct.lees','Voorwaarden')+'</summary><div class="s-879nso">'+esc(c.tekst)+'</div></details>'+
          (!ikGetekend && c.status === 'wacht' ? '<button class="abtn h-mt50" data-ctteken="'+c.ref+'">'+T('pd.ct.teken','Ondertekenen')+'</button> <button class="abtn h-mt50" data-ctweiger="'+c.ref+'">'+T('pd.ct.weiger','Weigeren')+'</button>' : !ikGetekend ? '<div class="s-w6x99n">'+({ geweigerd: T('pd.ct.nee','U weigerde dit contract.'), ingetrokken: T('pd.ct.weg','De zaak trok dit contract in.'), verlopen: T('pd.ct.oud','Dit contract is verlopen.') }[c.status]||'')+'</div>' : (ikGetekend ? '<div class="s-w6x99n">\u2705 '+T('pd.ct.getekend','U tekende dit contract.')+'</div>' : ''))+
          '</div>';
        }).join('')+'</div>' : '';
      })();

    // Mijn taal: de moedertaal van dit personeelslid. Het HELE werkscherm,
    // de bonnen en de taken volgen deze keuze, in elke werk-app.
    $('#hulpWrap').insertAdjacentHTML('beforeend',
      '<div class="card"><div class="k">'+T('pd.taal.h','Mijn taal')+'</div>'+
      '<div class="s-1qsgee5">'+T('pd.taal.s','Kies uw moedertaal. Uw hele scherm, uw bonnen en uw taken verschijnen dan in die taal, hier en op elke andere werk-app waar u inlogt.')+'</div>'+
      '<select id="mtKies" class="s-n6ctnm"></select></div>');
    if (window.MoederTaal) MoederTaal.talen().then(ts => {
      const sel = document.getElementById('mtKies'); if (!sel || !ts.length) return;
      const nu = MoederTaal.actueel();
      sel.innerHTML = ts.map(t2 => '<option value="'+t2.code+'"'+(t2.code === nu ? ' selected' : '')+'>'+t2.naam+'</option>').join('');
      sel.addEventListener('change', async () => {
        try { await MoederTaal.zet(sel.value); toast(T('pd.taal.ok','Uw taal staat ingesteld; het scherm volgt.')); }
        catch(e){ toast(e.message); }
      });
    });

    // Fluister fluistert ook zelf: seintjes uit je eigen weetjes (datums die
    // naderen), zonder dat je iets hoeft te vragen
    API.call('/staff/fluister/profiel').then(prof => {
      const el = document.getElementById('pkFlSein');
      if (!el || !(prof.seintjes || []).length) return;
      el.innerHTML = '<div class="s-9lp1ns">'+
        '<div class="s-1912qcj">'+T('pd.fl.sein','Mijn assistent ziet')+'</div>'+
        prof.seintjes.map(x => '<div class="s-nqrzav">'+esc(x.icoon)+' '+esc(x.tekst)+'</div>').join('')+'</div>';
    }).catch(() => {});
    // Fluister: vraag stellen; de gebruikstellers van de inklap-laag reizen mee
    const pkFlVraag = async q => {
      if (!q) return;
      if (window.FocusUI) API.call('/staff/fluister/focus', { scores: FocusUI.scores(), versie: FocusUI.versie() }).then(FocusUI.verwerk).catch(() => {});
      try {
        const r = await API.call('/staff/fluister', { q });
        pkFlLaatst = '<span class="s-1pv2lmv">› '+esc(q)+'</span><br>✦ '+esc(r.antwoord);
        const uit = document.getElementById('pkFlUit');
        if (uit) uit.innerHTML = pkFlLaatst;
        const v = (r.goedkeuringen || [])[0];
        if (v && confirm(T('pd.fl.check','Controleer deze exacte actie:')+'\n\n'+(v.samenvatting || v.pad)+'\n\n'+T('pd.fl.confirm','Wilt u dit eenmalige voorstel uitvoeren?'))) {
          const b = await API.call('/staff/doe/bevestig', { goedkeuringId: v.id, akkoord: true });
          toast(b.ok ? T('pd.fl.done','Voorstel bevestigd en uitgevoerd.') : T('pd.fl.stop','De server heeft de actie geweigerd.'));
        }
      } catch(e){ toast(e.message); }
    };
    const pkfs = document.getElementById('pkFlStuur');
/* de flitszoeker */
    if (pkfs) pkfs.addEventListener('click', () => {
      const inp = document.getElementById('pkFlIn');
      const q = (inp.value || '').trim();
      inp.value = '';
      pkFlVraag(q);
    });
    // spreek de vraag in via de gedeelde spraakmotor: handig met een
    // dienblad in de ene hand
    if (window.Spraak) Spraak.koppel(document.getElementById('pkFlMic'), {
      opTekst: zin => {
        const inp = document.getElementById('pkFlIn');
        if (inp) inp.value = zin;
        pkFlVraag(zin);
      },
      kanNiet: () => toast(T('pd.fl.micniet','Spraak werkt niet op dit toestel; typen kan altijd.'))
    });
    document.querySelectorAll('[data-eh]').forEach(el => el.addEventListener('click', () => {
      const i = Number(el.dataset.eh);
      hulpOpen = hulpOpen === i ? null : i;
      renderHulp();
    }));
    document.querySelectorAll('[data-ctteken]').forEach(b => b.addEventListener('click', async () => {
      const naam = prompt(T('pd.ct.tekenvraag','Typ uw naam om digitaal te ondertekenen:'));
      if (!naam) return;
      try { await API.call('/supplier/contract/teken', { ref: b.dataset.ctteken, naam, akkoord: true }); toast(T('pd.ct.tekenok','Ondertekend.')); await laadZaken(); renderHulp(); }
      catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-ctweiger]').forEach(b => b.addEventListener('click', async () => {
      const reden = prompt(T('pd.ct.weigervraag','Dit contract weigeren? U mag erbij zetten waarom.'));
      if (reden === null) return;
      try { await API.call('/supplier/contract/weiger', { ref: b.dataset.ctweiger, reden }); toast(T('pd.ct.weigerok','Geweigerd. Uw manager krijgt bericht.')); await laadZaken(); renderHulp(); }
      catch(e){ toast(e.message); }
    }));
    const ea = document.getElementById('ehboAlarm');
    if (ea) ea.addEventListener('click', () => sendSOS('EHBO nodig', ''+T('pd.eh.gestuurd','EHBO-alarm verstuurd. Het team is gealarmeerd.')));
    const ts = document.getElementById('tpSend');
    if (ts) ts.addEventListener('click', async () => {
      const inp = document.getElementById('tpText');
      const text = (inp.value || '').trim();
      if (!text) return;
      try {
        const d = await API.call('/staff/trust/send', { text, anon: document.getElementById('tpAnon').checked });
        if (zaken) zaken.trust = d.trust;
        toast(''+T('pd.tp.sent','Vertrouwelijk verstuurd. Alleen RTG leest dit.'));
        renderHulp();
        openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    const zb = document.getElementById('ziekBtn');
    if (zb) zb.addEventListener('click', async () => {
      if (!ziekArm){ ziekArm = true; renderHulp(); openTab('hulp'); return; }
      ziekArm = false;
      try {
        await API.call('/staff/leave/request', { soort: 'ziek' });
        toast(''+T('pd.ad.ziekok','Ziekmelding doorgegeven. Beterschap!'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); renderHulp(); }
    });
    const bb = document.getElementById('beterBtn');
    if (bb) bb.addEventListener('click', async () => {
      try {
        await API.call('/staff/leave/beter', {});
        toast(''+T('pd.ad.beterok','Je bent beter gemeld. Welkom terug!'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    const vg = document.getElementById('vlGo');
    if (vg) vg.addEventListener('click', async () => {
      const van = document.getElementById('vlVan').value, tot = document.getElementById('vlTot').value;
      if (!van || !tot){ toast(T('pd.ad.datum','Kies een begin- en einddatum.')); return; }
      try {
        await API.call('/staff/leave/request', { soort: 'verlof', van, tot });
        toast(''+T('pd.ad.gevraagd','Verlof aangevraagd; de manager beslist in het Kantoor.'));
        await laadZaken(); renderHulp(); openTab('hulp');
      } catch(e){ toast(e.message); }
    });
    // De trainingskaart tekent zichzelf met Util.el (eigen handlers); vullen volstaat.
    vulTrainingKaart();
  }

  // Ritten: chauffeurs en crew van vervoerspartners (taxi en jet) werken hun
  // ritten volledig vanuit de zak af: nemen, stap voor stap rijden, verdiensten.
  const NEXT_RIDE = { 'aangevraagd':'geaccepteerd', 'geaccepteerd':'onderweg', 'onderweg':'aangekomen', 'aangekomen':'aan-boord', 'aan-boord':'afgerond', 'rijdt':'afgerond', 'gearriveerd':null };
  const RIDE_LBL = { 'geaccepteerd':['pd.r.accept','Accepteer'], 'onderweg':['pd.r.go','Ik rijd'], 'aangekomen':['pd.r.atpickup','Ik sta voor'], 'aan-boord':['pd.r.board','Aan boord'], 'afgerond':['pd.r.done','Afronden'] };
  const RIT_ST = { 'aangevraagd':['pd.rs.new','nieuw'], 'geaccepteerd':['pd.rs.acc','geaccepteerd'], 'onderweg':['pd.rs.go','onderweg'], 'aangekomen':['pd.rs.at','staat voor'], 'aan-boord':['pd.rs.board','gast aan boord'], 'rijdt':['pd.rs.board','gast aan boord'] };
  const RIT_KLAAR = st => st === 'gearriveerd' || st === 'afgerond' || st === 'geweigerd';
  const heeftRitten = () => heeftModule('ritten');
  function renderRitten(){
    const aan = heeftRitten();
    const tabBtn = document.getElementById('tabRitten');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !aan);
    const wrap = $('#rittenWrap');
    if (!aan){ if (wrap) wrap.innerHTML = ''; return; }
    const jet = state.supplier && state.supplier.type === 'jet';
    const ritten = state.rides || [];
    const mijn = ritten.filter(r => !RIT_KLAAR(r.status) && r.driver && r.driver.staffId === me.staffId);
    const straks = r => r.plannedFor && (new Date(r.plannedFor) - Date.now()) > 45 * 60000;
    const alleOpen = ritten.filter(r => r.status === 'aangevraagd' && !r.driver);
    const open = alleOpen.filter(r => !straks(r));
    const gepland = alleOpen.filter(straks);
    const vandaag = new Date().toISOString().slice(0, 10);
    const klaar = ritten.filter(r => (r.status === 'afgerond' || r.status === 'gearriveerd') && r.driver && r.driver.staffId === me.staffId && String(r.finishedAt || r.at).slice(0, 10) === vandaag);
    const omzet = klaar.reduce((s, r) => s + (r.quote || 0), 0);
    const regel = r => (r.from || '') + ' → ' + (r.to || T('pd.r.opendest','open bestemming')) + (r.passengers ? ' · ' + r.passengers + 'p' : '') + (r.quote ? ' · ' + eur(r.quote) : '');
    wrap.innerHTML =
      '<div class="card"><div class="k">'+T('pd.r.mijn','Uw rit')+' ('+mijn.length+')</div>'+
      (mijn.length ? mijn.map(r => {
        const nxt = NEXT_RIDE[r.status];
        const st = RIT_ST[r.status];
        return '<div class="task"><span class="ic">'+(jet?'':'')+'</span><div class="t"><b>'+esc(r.customerCodename)+(st?' · '+T(st[0], st[1]):'')+'</b><span>'+esc(regel(r))+(r.note?' ·  '+esc(r.note):'')+(r.zorg?'<span class="s-12agxa1">'+esc(pkZorg(r.zorg))+'</span>':'')+'</span></div>'+
          (nxt ? '<button class="abtn" data-pdgo="'+r.ref+'" data-st="'+nxt+'">'+T(RIDE_LBL[nxt][0], RIDE_LBL[nxt][1])+'</button>' : '')+
          (r.status === 'aangekomen' ? '<button class="abtn" data-pdgo="'+r.ref+'" data-st="niet-gekomen">'+T('pd.r.noshow','Niet gekomen')+'</button>' : '')+'</div>';
      }).join('') : '<div class="s-1sydj7f">'+T('pd.r.geen','Geen actieve rit. Neem hieronder een open rit aan.')+'</div>')+'</div>'+
      '<div class="card"><div class="k">'+T('pd.r.openh','Open aanvragen')+' ('+open.length+')</div>'+
      (open.length ? open.map(r =>
        '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.customerCodename)+'</b><span>'+esc(regel(r))+'</span></div><button class="abtn" data-pdneem="'+r.ref+'">'+T('pd.r.neem','Neem')+'</button></div>'
      ).join('') : '<div class="s-1sydj7f">'+T('pd.r.geenopen','Geen open aanvragen. Nieuwe ritten verschijnen hier vanzelf.')+'</div>')+'</div>'+
      (gepland.length ? '<div class="card"><div class="k">'+T('pd.r.gepland','Gepland')+' ('+gepland.length+')</div>'+
        gepland.map(r => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.customerCodename)+'</b><span>'+esc((r.when || '') + ' · ' + regel(r))+'</span></div><button class="abtn" data-pdneem="'+r.ref+'">'+T('pd.r.neem','Neem')+'</button></div>').join('')+'</div>' : '')+
      '<div class="card"><div class="k">'+T('pd.r.vandaag','Vandaag')+'</div>'+
      '<div class="task"><span class="ic"></span><div class="t"><b>'+klaar.length+' '+T('pd.r.klaar','rit(ten) afgerond')+' · '+eur(omzet)+'</b><span>'+T('pd.r.netto','Bedrag voor aftrek van kosten; de afrekening staat bij het management.')+'</span></div></div></div>';
    document.querySelectorAll('[data-pdgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/ride/status', { ref: b.dataset.pdgo, status: b.dataset.st }); await refresh(); openTab('ritten'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-pdneem]').forEach(b => b.addEventListener('click', async () => {
      try {
        const s = await API.call('/supplier/ride/suggest', { ref: b.dataset.pdneem });
        await API.call('/supplier/ride/assign', { ref: b.dataset.pdneem, self: true, vehicleId: s.vehicleId });
        toast(T('pd.r.genomen','De rit is van u.') + (s.vehicleName ? ' · ' + s.vehicleName : ''));
        await refresh(); openTab('ritten');
      } catch(e){ toast(e.message); }
    }));
  }

  /* ---- bezorgen: ritten op naam, GPS, navigatie en AI-hulp ---- */
  let gpsWatch = null, gpsLaatst = 0, gpsPos = null;
  const heeftBezorg = () => !!(state && state.bezorg && state.bezorg.bezorgen);
  function kaartLink(o){
    // geen derde partij: een neutrale geo:-URI opent de EIGEN kaart-app van het
    // toestel (Android/OSMand/Apple Maps naar keuze), wij sturen niets naar Google.
    if (o.geo && Number.isFinite(o.geo.lat)) return 'geo:' + o.geo.lat + ',' + o.geo.lng + '?q=' + o.geo.lat + ',' + o.geo.lng;
    return 'geo:0,0?q=' + encodeURIComponent(o.adres || '');
  }
  function afstandNaar(o){
/* de afstand tot een opdracht, uit GPS */
    if (!gpsPos || !o.geo || !Number.isFinite(o.geo.lat)) return null;
    return meters(gpsPos, o.geo);
  }
  function meters(a, b){
    const R = 6371000, rad = d => d * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
    const x = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng/2)**2;
    return Math.round(2 * R * Math.asin(Math.sqrt(x)));
  }
  async function gpsStuur(lat, lng){
    if (Date.now() - gpsLaatst < 8000) return; // hooguit elke 8 s naar de server
    gpsLaatst = Date.now();
    try { await API.call('/supplier/bezorg/gps', { lat, lng }); } catch(e){}
  }
  const zaakLoc = () => (state && state.supplier && state.supplier.loc) || null;
  let terugBezig = false;
  async function autoTerug(){
    // de GPS gaat vanzelf uit zodra de bezorger zonder open rit weer bij de zaak is
    const zl = zaakLoc();
    if (gpsWatch == null || terugBezig || !zl || !gpsPos || !Number.isFinite(zl.lat)) return;
    const nogWeg = ((state.bezorg && state.bezorg.lopend) || []).some(o => o.status === 'onderweg' && o.bezorger && o.bezorger.staffId === me.staffId);
    if (nogWeg || meters(gpsPos, zl) > 60) return;
    terugBezig = true;
    try { await API.call('/supplier/bezorg/terug', {}); } catch(e){}
    navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; window.__pdRoute = null;
    toast(T('pd.bz.terug','Terug op de zaak; de GPS staat weer uit.'));
    terugBezig = false;
    renderBezorgen();
  }
  function gpsAanUit(){
    if (gpsWatch != null){ navigator.geolocation.clearWatch(gpsWatch); gpsWatch = null; renderBezorgen(); return; }
    if (!navigator.geolocation){ toast(T('pd.bz.geengps','Dit apparaat deelt geen GPS.')); return; }
    gpsWatch = navigator.geolocation.watchPosition(p => {
      gpsPos = { lat: p.coords.latitude, lng: p.coords.longitude };
      gpsStuur(gpsPos.lat, gpsPos.lng);
      autoTerug();
    }, () => toast(T('pd.bz.gpsfout','GPS staat uit of is geweigerd.')), { enableHighAccuracy: true, maximumAge: 5000 });
    renderBezorgen();
  }
  const VOERTUIGEN = [['auto','Auto'],['motor','Motor'],['scooter','Scooter'],['fatbike','Fatbike/e-bike'],['lopen','Lopen']];
  const voertuig = () => { try { return localStorage.getItem('pd_voertuig') || 'auto'; } catch(e){ return 'auto'; } };
  function renderBezorgen(){
    const tabBtn = document.getElementById('tabBezorgen');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftBezorg());
    const wrap = $('#bezorgenWrap');
    if (!wrap) return;
    if (!heeftBezorg()){ wrap.innerHTML = ''; return; }
    const alle = (state.bezorg && state.bezorg.lopend) || [];
    const mijn = alle.filter(o => o.levering === 'bezorgen' && o.bezorger && o.bezorger.staffId === me.staffId && !['bezorgd','opgehaald'].includes(o.status));
    const vrij = alle.filter(o => o.levering === 'bezorgen' && !o.bezorger);
    const inpakLijst = alle.filter(o => o.levering === 'bezorgen' && !o.inpak && !['onderweg','niet thuis','bezorgd','opgehaald'].includes(o.status));
    const mijnKlaar = mijn.filter(o => o.status === 'klaar');
    const tePakken = mijnKlaar.filter(o => o.inpak && !o.pakcheck).map(o => o.ref);
    const teVertrekken = mijnKlaar.filter(o => o.inpak && o.pakcheck).map(o => o.ref);
    const rt = window.__pdRoute;
    const rij = (o, extra) => {
      const m = afstandNaar(o);
      const keten = (o.inpak ? '✓ ' + T('pd.bz.tasje','tas') + ' ' + esc(o.inpak.tas) : T('pd.bz.wachtinpak','wacht op de inpakker')) +
        ' · ' + (o.pakcheck ? '✓ ' + T('pd.bz.gepakt','gepakt') : T('pd.bz.noggepakt','nog afvinken'));
      return '<div class="task"><div class="t">'+
        '<b>'+esc(o.customerCodename)+' · '+esc(o.status)+(o.etaMin?' · '+o.etaMin+' min':'')+'</b>'+
        '<span>'+o.items.map(i=>i.qty+'x '+esc(i.name)).join(', ')+' · '+esc(o.adres||'')+(m!=null?' · '+(m<1000?m+' m':(m/1000).toFixed(1)+' km'):'')+'</span>'+
        '<span class="s-1pv2lmv">'+keten+'</span>'+
        '<span><a href="'+kaartLink(o)+'" target="_blank" rel="noopener" class="s-19wudhq">'+T('pd.bz.nav','Navigeer')+'</a></span></div>'+(extra||'')+'</div>';
    };
    wrap.innerHTML =
      '<div class="card"><div class="k">'+T('pd.bz.gps','Live GPS')+'</div>'+
      '<div class="task"><div class="t"><b>'+(gpsWatch!=null?T('pd.bz.gpsaan','U deelt uw positie; de klant ziet u rijden.'):T('pd.bz.gpsuit','GPS staat uit.'))+'</b>'+
      '<span>'+T('pd.bz.gpsauto','Gaat vanzelf aan zodra u vertrekt en vanzelf uit zodra u terug bent op de zaak.')+'</span></div>'+
      '<button class="abtn" id="pdGps">'+(gpsWatch!=null?T('pd.bz.stop','Stop'):T('pd.bz.start','Start'))+'</button></div></div>'+
      '<div class="card"><div class="k">'+T('pd.bz.inpak','Inpakken: afvinken per tas en bonnummer')+'</div>'+
      (inpakLijst.length ? inpakLijst.map(o =>
        '<div class="task s-3metpj" data-inpak="'+o.ref+'">'+
        '<b>'+esc(o.customerCodename)+' · '+T('pd.bz.bonnr','bon')+' '+o.ref+'</b>'+
        o.items.map(i=>'<label class="s-1sdkgj"><input type="checkbox" class="ipItem s-1lojj1l" value="'+esc(i.id)+'">'+i.qty+'x '+esc(i.name)+'</label>').join('')+
        '<div class="s-1fa4ugf">'+
        '<input class="ipTas s-1s9bfan" placeholder="'+T('pd.bz.tas','Welke tas? (bv. tas 2)')+'">'+
        '<input class="ipBon s-w4zssu" placeholder="'+T('pd.bz.bon','Typ het bonnummer')+'">'+
        '<button class="abtn ipKlaar">'+T('pd.bz.ingepakt','Alles zit erin')+'</button></div></div>').join('')
        : '<div style="margin-top:0.5rem;font-size:0.8rem;color:var(--soft);">'+T('pd.bz.geeninpak','Niets om in te pakken; nieuwe bestellingen verschijnen hier.')+'</div>')+'</div>'+
      '<div class="card"><div class="k">'+T('pd.bz.mijn','Mijn rit')+' ('+mijn.length+')</div>'+
      (mijn.length ? mijn.map(o => rij(o,
          o.status==='onderweg' ? '<button class="abtn" data-pdbz="'+o.ref+'" data-st="bezorgd">'+T('pd.bz.bezorgd','Bezorgd')+'</button><button class="abtn" data-pdmis="niet-thuis" data-ref="'+o.ref+'">'+T('pd.bz.nietthuis','Niemand thuis')+'</button>'
            : o.status==='niet thuis' ? '<button class="abtn" data-pdmis="niet-thuis/besluit" data-ref="'+o.ref+'">'+T('pd.bz.opnieuw','Opnieuw bezorgen')+'</button>'
            : '<button class="abtn" data-pdmis="teruggeef" data-ref="'+o.ref+'">'+T('pd.bz.teruggeef','Rit teruggeven')+'</button>'
        )).join('') +
        '<div style="display:flex;gap:0.35rem;flex-wrap:wrap;margin-top:0.5rem;">'+
        VOERTUIGEN.map(v => '<button class="abtn" data-vt="'+v[0]+'"'+(voertuig()===v[0]?' style="border-color:var(--gold);color:var(--gold);"':'')+'>'+T('pd.bz.vt.'+v[0], v[1])+'</button>').join('')+'</div>'+
        (tePakken.length ? '<button class="abtn h-mt50" id="pdPakcheck">'+T('pd.bz.pakcheck','Ik heb alles gepakt')+' ('+tePakken.length+')</button>' : '')+
        (teVertrekken.length ? '<button class="abtn h-mt50" id="pdVertrek">'+T('pd.bz.vertrek','Ik ga rijden')+' ('+teVertrekken.length+')</button>' : '')+
        (rt && rt.stops ? '<div style="margin-top:0.55rem;font-size:0.82rem;"><b>'+T('pd.bz.route','Beste route')+' ('+T('pd.bz.vt.'+rt.voertuig, rt.voertuig)+' · '+rt.totaal.minuten+' min)</b>'+
          rt.stops.map((s2,i2) => '<div>'+(i2+1)+'. '+esc(s2.adres||s2.ref)+' · '+s2.minuten+' min · <a href="'+s2.nav+'" target="_blank" rel="noopener" class="s-19wudhq">'+T('pd.bz.nav','Navigeer')+'</a></div>').join('')+'</div>' : '')
        : '<div style="margin-top:0.5rem;font-size:0.8rem;color:var(--soft);">'+T('pd.bz.geenmijn','Geen rit op uw naam. Neem hieronder leveringen aan.')+'</div>')+'</div>'+
      '<div class="card"><div class="k">'+T('pd.bz.vrij','Klaar om mee te nemen')+' ('+vrij.length+')</div>'+
      (vrij.length ? vrij.map(o =>
        '<label class="task s-3vd53t"><input type="checkbox" class="pdbzkies s-xvplk9" value="'+o.ref+'">'+
        '<div class="t"><b>'+esc(o.customerCodename)+' · '+esc(o.status)+(o.inpak?' · ✓ '+T('pd.bz.tasje','tas')+' '+esc(o.inpak.tas):'')+'</b><span>'+o.items.map(i=>i.qty+'x '+esc(i.name)).join(', ')+' · '+esc(o.adres||'')+'</span></div></label>'
      ).join('') + '<button class="abtn h-mt60" id="pdNeem">'+T('pd.bz.neem','Neem geselecteerde ritten (op uw naam)')+'</button>'
        : '<div style="margin-top:0.5rem;font-size:0.8rem;color:var(--soft);">'+T('pd.bz.geenvrij','Niets klaar om mee te nemen. Nieuwe leveringen verschijnen hier live.')+'</div>')+'</div>'+
      '<div class="card"><div class="k">'+T('pd.bz.ai','Snelle hulp (AI)')+'</div>'+
      '<div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.5rem;">'+
      [[T('pd.bz.ai1','Adres klopt niet'),'Het bezorgadres lijkt niet te kloppen, wat doe ik?'],
       [T('pd.bz.ai2','Gast doet niet open'),'De gast doet niet open bij de bezorging, wat doe ik?'],
       [T('pd.bz.ai3','Ik heb vertraging'),'Ik heb vertraging met de bezorging, wat doe ik?'],
       [T('pd.bz.ai4','Bestelling beschadigd'),'De bestelling is onderweg beschadigd, wat doe ik?']]
      .map(c => '<button class="abtn" data-pdbzai="'+esc(c[1])+'">'+c[0]+'</button>').join('')+'</div>'+
      '<div id="pdBzAiUit" style="margin-top:0.5rem;font-size:0.82rem;color:var(--muted);"></div></div>';
    // -- de handlers van de bezorg-tab: inpakken, pakken, vertrekken, nemen --
    const g = document.getElementById('pdGps'); if (g) g.addEventListener('click', gpsAanUit);
    document.querySelectorAll('[data-inpak]').forEach(kaart => {
      kaart.querySelector('.ipKlaar').addEventListener('click', async () => {
        const items = [...kaart.querySelectorAll('.ipItem:checked')].map(x => x.value);
        try {
          await API.call('/supplier/bezorg/inpak', { ref: kaart.dataset.inpak, items,
            tas: kaart.querySelector('.ipTas').value.trim(), bon: kaart.querySelector('.ipBon').value.trim() });
          toast(T('pd.bz.ipok','Ingepakt: alles afgevinkt op tas en bon.'));
          await refresh(); openTab('bezorgen');
        } catch(e){ toast(e.message); }
      });
    });
    document.querySelectorAll('[data-vt]').forEach(b => b.addEventListener('click', () => {
      try { localStorage.setItem('pd_voertuig', b.dataset.vt); } catch(e){}
      renderBezorgen();
    }));
    const pk = document.getElementById('pdPakcheck'); if (pk) pk.addEventListener('click', async () => {
      try {
        await API.call('/supplier/bezorg/pakcheck', { refs: tePakken });
        toast(T('pd.bz.pakok','Afgevinkt: u heeft alles gepakt.'));
        await refresh(); openTab('bezorgen');
      } catch(e){ toast(e.message); }
    });
    const v = document.getElementById('pdVertrek'); if (v) v.addEventListener('click', async () => {
      try {
        await API.call('/supplier/bezorg/status', { refs: teVertrekken, status: 'onderweg' });
        if (gpsWatch == null) gpsAanUit(); // rijden bevestigd = GPS automatisch aan
        // de beste route in de gekozen vervoersvorm; de navigatie opent vanzelf
        try {
          const r = await API.call('/supplier/bezorg/route', { refs: teVertrekken, voertuig: voertuig() });
          window.__pdRoute = r;
          if (r.stops && r.stops.length) window.open(r.stops[0].nav, '_blank');
        } catch(e){ window.__pdRoute = null; }
        await refresh(); openTab('bezorgen');
      } catch(e){ toast(e.message); }
    });
    const n = document.getElementById('pdNeem'); if (n) n.addEventListener('click', async () => {
      const refs = [...document.querySelectorAll('.pdbzkies:checked')].map(x => x.value);
      if (!refs.length) { toast(T('pd.bz.kies','Vink eerst een of meer leveringen aan.')); return; }
      try { const r = await API.call('/supplier/bezorg/neem', { refs }); toast(r.genomen.length + ' ' + T('pd.bz.opnaam','rit(ten) op uw naam.')); await refresh(); openTab('bezorgen'); } catch(e){ toast(e.message); }
    });
    // niemand thuis, opnieuw proberen, of een rit teruggeven die u toch niet rijdt
    document.querySelectorAll('[data-pdmis]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await API.call('/supplier/bezorg/' + b.dataset.pdmis, { ref: b.dataset.ref, besluit: 'opnieuw' }); toast(T('pd.bz.misok','Bijgewerkt.')); } catch(e){ toast(e.message); }
      await refresh(); openTab('bezorgen');
    }));
    document.querySelectorAll('[data-pdbz]').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.call('/supplier/bezorg/status', { ref: b.dataset.pdbz, status: b.dataset.st });
        // de laatste levering bezorgd? De routekaart mag weg; de GPS gaat pas
        // uit als de bezorger echt terug is op de zaak (autoTerug ziet dat).
        await refresh(); openTab('bezorgen');
      } catch(e){ toast(e.message); }
    }));
  /* ---- DE WERKVLOER op de PDA: de telefoonkant van de koppellaag ----
     Hier maak je af wat op het bureau begon. Tekenen doe je met je vinger,
     een betaalcode toon je aan de klant, en de checklijsten die met jou
     zijn gedeeld vink je hier af. Geen kopie van het bureau-scherm: dit is
     precies het stuk dat op een telefoon beter gaat. */
  let wvPdaData = null, wvPdaTekent = null, wvPdaPaden = [];

  async function laadWerkvloer(){
    const wrap = $('#wvPda');
    if (!wrap) return;
    try {
      const [k, c, t] = await Promise.all([
        API.call('/werkvloer/koppel', { alleenOpen: false }),
        API.call('/werkvloer/checklijsten', {}),
        API.call('/werkvloer/tafels', {})
      ]);
      wvPdaData = { k, c, t };
      tekenWerkvloer();
    } catch(e){ wrap.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }

  function tekenWerkvloer(){
    const wrap = $('#wvPda');
    if (!wrap || !wvPdaData) return;
    const k = wvPdaData.k, c = wvPdaData.c, t = wvPdaData.t;
    const open = k.verzoeken.filter(v => v.status === 'open');
    /* Dezelfde bouwstenen als de rest van de PDA: .card met een .k-kopje,
       .mbrow voor een regel met een knop rechts, .abtn voor de knop zelf.
       Eigen klassen zouden hier als kale blokjes uitkomen. */
    const meta = s => '<div class="s-k46qn5">' + s + '</div>';
    const leeg = s => '<div class="s-g2g217">' + s + '</div>';
    let h = '';

    h += '<div class="card"><div class="k">' + T('pd.wv.open','Van het andere scherm') + ' (' + open.length + ')</div>' +
      (open.length ? open.map(v =>
        '<div class="mbrow"><div><b>' + esc(v.titel) + '</b>' + meta(esc(v.soortLabel) +
          (v.bedrag ? ' · ' + eur(v.bedrag) : '') + (v.ref ? ' · ' + esc(v.ref) : '') +
          ' · ' + T('pd.wv.van','van') + ' ' + esc(v.door)) + '</div>' +
        (v.soort === 'betaal'
          ? '<button class="abtn" data-wvcode="' + esc(v.id) + '">' + T('pd.wv.toon','Toon de code') + '</button>'
          : '<button class="abtn" data-wvteken="' + esc(v.id) + '">' + T('pd.wv.teken','Tekenen') + '</button>') + '</div>'
      ).join('') : leeg(T('pd.wv.niets','Niets klaargezet op het andere scherm.'))) +
      '<div id="wvVak"></div></div>';

    h += '<div class="card"><div class="k">' + T('pd.wv.chk','Mijn checklijsten') + '</div>' +
      (c.lijsten.length ? c.lijsten.map(l =>
        '<div class="h-mt60"><b>' + esc(l.titel) + '</b>' + (l.event ? ' · ' + esc(l.event) : '') +
          meta(l.af + '/' + l.totaal + ' (' + l.pct + '%)') + '</div>' +
        l.items.map(i =>
          '<div class="mbrow"><div>' + (i.klaar ? '✓ ' : '○ ') + esc(i.tekst) +
            (i.klaar ? meta(T('pd.wv.door','door') + ' ' + esc(i.klaar.door)) : '') + '</div>' +
          '<button class="abtn" data-wvv="' + esc(l.id) + '" data-wvi="' + esc(i.id) + '" data-wva="' + (i.klaar ? '0' : '1') + '">' +
            (i.klaar ? T('pd.wv.terug','Terug') : T('pd.wv.af','Af')) + '</button></div>'
        ).join('')
      ).join('') : leeg(T('pd.wv.geenchk','Er is nog geen lijst met je gedeeld.'))) + '</div>';

    h += '<div class="card"><div class="k">' + T('pd.wv.tafels','Tafels: wensen aan tafel invullen') + '</div>' +
      (t.tafels.length ? t.tafels.map(x =>
        '<div class="mbrow"><div><b>' + T('pd.wv.tafel','Tafel') + ' ' + esc(x.tafel) + '</b>' + (x.event ? ' · ' + esc(x.event) : '') +
          meta(x.aantalGasten + ' ' + T('pd.wv.pers','personen') +
          (x.allergenenTotaal ? ' · ' + x.allergenenTotaal + ' ' + T('pd.wv.all','allergieen') : '')) + '</div>' +
        '<button class="abtn" data-wvt="' + esc(x.id) + '">' + T('pd.wv.invul','Invullen') + '</button></div>'
      ).join('') : leeg(T('pd.wv.geentafels','Nog geen tafels op de lijst.'))) +
      '<div id="wvTafelVak"></div></div>';

    wrap.innerHTML = h;
    bindWerkvloer();
  }

  /* Het tekenvlak: een canvas waarop je met je vinger tekent. De paden gaan
     als verhoudingen (0 tot 1) naar de server, dus de handtekening past
     later op elk scherm en op elke afdruk. */
  function tekenvlakOpen(id, titel){
    wvPdaTekent = id; wvPdaPaden = [];
    $('#wvVak').innerHTML = '<div class="h-mt60"><b>' + esc(titel) + '</b>' +
      '<canvas id="wvCanvas" width="600" height="200" class="s-1enndc5"></canvas>' +
      '<div class="row">' +
      '<button class="abtn" id="wvWis">' + T('pd.wv.wis','Wissen') + '</button>' +
      '<button class="abtn" id="wvKlaar" style="border-color:var(--gold);color:var(--rtg-leesgoud,var(--gold));">' + T('pd.wv.zetklaar','Zet mijn handtekening') + '</button></div>' +
      '<div class="s-5e1d4l">' +
      T('pd.wv.tekenuit','Uw naam komt automatisch bij de handtekening te staan; het bureau ziet hem meteen.') + '</div></div>';
    const cv = $('#wvCanvas'), ctx = cv.getContext('2d');
    ctx.strokeStyle = '#e8e4dc'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let pad = null;
    const punt = ev => {
      const r = cv.getBoundingClientRect();
      const p = (ev.touches && ev.touches[0]) || ev;
      return [Math.min(1, Math.max(0, (p.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (p.clientY - r.top) / r.height))];
    };
    const start = ev => { ev.preventDefault(); pad = [punt(ev)]; };
    const gaan = ev => {
      if (!pad) return;
      ev.preventDefault();
      const p = punt(ev); pad.push(p);
      ctx.beginPath();
      const a = pad[pad.length - 2];
      ctx.moveTo(a[0] * cv.width, a[1] * cv.height);
      ctx.lineTo(p[0] * cv.width, p[1] * cv.height);
      ctx.stroke();
    };
    const stop = () => { if (pad && pad.length > 1) wvPdaPaden.push(pad); pad = null; };
    cv.addEventListener('pointerdown', start); cv.addEventListener('pointermove', gaan);
    cv.addEventListener('pointerup', stop); cv.addEventListener('pointerleave', stop);
    $('#wvWis').addEventListener('click', () => { wvPdaPaden = []; ctx.clearRect(0, 0, cv.width, cv.height); });
    $('#wvKlaar').addEventListener('click', async () => {
      try {
        const r = await API.call('/werkvloer/koppel/teken', { id: wvPdaTekent, paden: wvPdaPaden });
        toast(r.gevolg || T('pd.wv.getekend','Getekend.'));
        wvPdaTekent = null; laadWerkvloer();
      } catch(e){ toast(e.message); }
    });
  }

  function bindWerkvloer(){
    document.querySelectorAll('[data-wvteken]').forEach(b => b.addEventListener('click', () => {
      const v = wvPdaData.k.verzoeken.find(x => x.id === b.dataset.wvteken);
      tekenvlakOpen(b.dataset.wvteken, v ? v.titel : '');
    }));
    document.querySelectorAll('[data-wvcode]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/werkvloer/koppel/code', { id: b.dataset.wvcode });
        $('#wvVak').innerHTML = '<div class="s-1i7reuu">' +
          '<div class="s-9yedti">' + esc(d.tonen) + '</div>' +
          '<div id="wvQr" class="s-1653dtt"></div>' +
          '<b>' + eur(d.bedrag) + '</b></div>';
        /* De RTG-code als beeld: dezelfde tekenaar als de kassa gebruikt.
           Staat die niet klaar, dan tonen we de code als tekst -- de klant
           kan hem dan intypen in zijn eigen app. */
        const vak = $('#wvQr');
        if (window.RTGQRteken && RTGQRteken.tekenRTG) vak.appendChild(RTGQRteken.tekenRTG(d.token, { schaal: 5 }));
        else { vak.style.wordBreak = 'break-all'; vak.textContent = d.token; }
      } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-wvv]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/werkvloer/checklijst/vink', { id: b.dataset.wvv, item: b.dataset.wvi, aan: b.dataset.wva === '1' });
        laadWerkvloer(); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-wvt]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await API.call('/werkvloer/bedieningskaart', { id: b.dataset.wvt });
        $('#wvTafelVak').innerHTML = '<div class="h-mt60"><b>' + T('pd.wv.tafel','Tafel') + ' ' + esc(d.tafel) + '</b>' +
          d.stoelen.map(s => '<div class="mbrow"><div>' + esc(s.naam) +
            '<div class="' + (s.let_op ? 's-ytigw3' : 's-z03vy1') + '">' +
            esc(s.regel) + '</div></div></div>').join('') +
          '<div class="s-5e1d4l">' +
          T('pd.wv.tafeluit','Vul aan tafel aan wat de gast vertelt; de keuken ziet het meteen opgeteld.') + '</div></div>';
      } catch(e){ toast(e.message); }
    }));
  }

  document.querySelectorAll('.tabbar button[data-tab="werkvloer"]').forEach(b => b.addEventListener('click', laadWerkvloer));
/* de bezorg-AI: advies bij een rit */
    document.querySelectorAll('[data-pdbzai]').forEach(b => b.addEventListener('click', async () => {
      const uit = document.getElementById('pdBzAiUit');
      uit.textContent = '\u2026';
      // eerst de AI van de zaak; lukt dat niet, dan het vaste bezorgprotocol
      const vast = {
        'adres': T('pd.bz.p1','Bel of chat de gast via de zaak; klopt het adres echt niet, overleg dan met de zaak en lever niet zomaar ergens af.'),
        'open': T('pd.bz.p2','Bel aan, wacht 2 minuten, bel de gast via de zaak. Geen gehoor? Terug naar de zaak; nooit onbeheerd achterlaten.'),
        'vertraging': T('pd.bz.p3','Meld het de zaak; de klant ziet uw GPS en ETA al live. Veilig rijden gaat voor snelheid.'),
        'beschadigd': T('pd.bz.p4','Niet afleveren. Meld het de zaak; die regelt een nieuwe bereiding of terugbetaling met de klant.')
      };
      const sleutel = /adres/i.test(b.dataset.pdbzai) ? 'adres' : /open/i.test(b.dataset.pdbzai) ? 'open' : /vertraging/i.test(b.dataset.pdbzai) ? 'vertraging' : 'beschadigd';
      try {
        const r = await API.call('/supplier/ai', { q: b.dataset.pdbzai });
        uit.textContent = r.reply || vast[sleutel];
      } catch(e){ uit.textContent = vast[sleutel]; }
    }));
  }

  /* ---- de keuken op zak: uw kant van de lijn, live met het keukenscherm ----
     Zelfde rekenregels als het KDS en de servercoach: nominale tijd per kant
     (prepMin op het gerecht wint), klaar telt 0, bezig de halve tijd, niet
     gestart de volle tijd; de langzaamste kant bepaalt wanneer de rest start,
     zodat de hele tafel tegelijk warm uitgaat. Elke actie hier staat direct
     op het keukenscherm en andersom (SSE-sync). */
  const PDA_KANTEN = { warm:['','Warme kant'], koud:['','Koude kant'], snack:['','Snacks'], dessert:['','Desserts'], bar:['','Bar'], pas:['','De pas'] };
  const PDA_KTIJD = { warm: 12, koud: 6, snack: 8, dessert: 5 };
  let pdaKant = (() => { try { return localStorage.getItem('rtg_pda_kant') || 'warm'; } catch(e){ return 'warm'; } })();
  const heeftKeuken = () => !!(state && (state.menu||[]).some(m => m.station !== 'bar'));
  const heeftBar = () => !!(state && (state.menu||[]).some(m => m.station === 'bar'));
  const pkBarItem = it => { const m = (state.menu||[]).find(x => x.id === it.id); return !!(m && m.station === 'bar'); };
  const pkSectieOf = it => { const m = (state.menu||[]).find(x => x.id === it.id); return (m && m.station !== 'bar') ? (m.sectie || 'warm') : null; };
  const pkSecties = o => [...new Set((o.items||[]).map(pkSectieOf).filter(Boolean))];
  const pkAge = iso => Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  function pkDuur(o, sec){
    let t = PDA_KTIJD[sec] || 8;
    (o.items||[]).forEach(it => { const m = (state.menu||[]).find(x => x.id === it.id);
      if (m && m.station !== 'bar' && (m.sectie||'warm') === sec && m.prepMin) t = Math.max(t, m.prepMin); });
    return t;
  }
  function pkPlan(o){
    const nodig = pkSecties(o), fase = o.secties || {}, rest = {};
    const faseVan = k => k === 'bar' ? (o.stations||{}).bar : fase[k];
    nodig.forEach(sec => { const t = pkDuur(o, sec); rest[sec] = fase[sec]==='klaar' ? 0 : fase[sec]==='bezig' ? Math.ceil(t/2) : t; });
    // de bar telt mee, zodat drankjes en eten samen uitgaan
    if ((o.items||[]).some(it => { const m = (state.menu||[]).find(x => x.id === it.id); return m && m.station === 'bar'; })){
      const bf = (o.stations||{}).bar;
      rest.bar = bf === 'klaar' ? 0 : bf === 'bezig' ? 2 : 4;
    }
    const alle = Object.keys(rest);
    let doel = alle.length ? Math.max.apply(null, alle.map(k => rest[k])) : 0;
    // deurhost: deelt de gast zijn reis (GPS), dan mikt het plan op de aankomst
    if (!o.guestArrived && Number.isFinite(o.guestEtaMin) && o.guestEtaMin > doel) doel = o.guestEtaMin;
    const plan = {};
    alle.forEach(k => {
      const f = faseVan(k);
      if (f==='klaar') plan[k] = doel > 0 ? { doe:'warm', min:doel } : { doe:'pas', min:0 };
      else if (f==='bezig') plan[k] = { doe:'bezig', min:rest[k] };
      else { const w = doel - rest[k]; plan[k] = w >= 2 ? { doe:'wacht', min:w } : { doe:'nu', min:0 }; }
    });
    return { doel, plan };
  }
  // de deurhost-regel: waar is de gast (GPS uit de leden-app)
  function pkGast(o){
    if (o.guestArrived) return '<div class="s-bi26wh">'+T('kds.gastin','De gast is binnen.')+'</div>';
    if (Number.isFinite(o.guestEtaMin)) return '<div class="s-12nqmim">'+T('kds.gast','Gast onderweg, ~')+o.guestEtaMin+' min</div>';
    return '';
  }
  // het overschot op de pas: wat er ligt hoef je niet te maken
  const pkOverLijst = () => (state && state.overschot) || [];
  const pkOverQty = naam => pkOverLijst().filter(x => x.name === naam).reduce((n,x) => n + x.qty, 0);
  const pkMinOver = per => { Object.keys(per).forEach(n => { const ov = pkOverQty(n); if (ov){ per[n] = Math.max(0, per[n] - ov); if (!per[n]) delete per[n]; } }); return per; };
  // pas-meldingen (tril + toast) per toestel aan of uit: de gekozen personen
  let pdaPasBel = (() => { try { return localStorage.getItem('rtg_pda_pasbel') !== 'uit'; } catch(e){ return true; } })();
  // pings gaan alleen naar wie echt ingeklokt is: niet ingeklokt = geen tril
  const ikBinnen = () => !!(me && state && state.klok && (state.klok.binnen || []).includes(me.name));

  /* ---- (video)bellen met ingeklokte collega's: echte WebRTC ----
     De gespreks-UI en de verbindingen zitten in shared/teamcall.js; hier
     alleen de koppeling met de eigen login en het SSE-kanaal. */
  if (window.TeamCall) TeamCall.init({ API, mij: () => me, T, toast });
  // en het directe chatbericht naar een collega (shared/collegachat.js)
  if (window.CollegaChat) CollegaChat.init({ API, mij: () => me, T, toast });
  /* De voorraadbalk op zak: laag, op en 86-adviezen uit het keukenbrein,
     dezelfde informatie als op het grote keuken- en barscherm. */
  let pkWv = null, pkWvAt = 0, pkWvBezig = false;
  function pkLaadWerkvloer(){
    if (pkWvBezig || Date.now() - pkWvAt < 20000) return;
    pkWvBezig = true;
    API.call('/supplier/keuken/werkvloer').then(d => { pkWv = d; pkWvAt = Date.now(); pkWvBezig = false; renderKeuken(); }).catch(() => { pkWvBezig = false; pkWvAt = Date.now(); });
  }
  function pkVoorraadKaart(){
    if (!pkWv || (!(pkWv.adviezen||[]).length && !(pkWv.op||[]).length && !(pkWv.laag||[]).length)) return '';
    return '<div class="card s-1rt3q5q"><div class="k">'+T('st.voorraad','Voorraad')+'</div>'+
      '<div class="s-1s28e53">'+
      (pkWv.adviezen||[]).map(a => '<button class="abtn" data-pk86="'+a.menuItemId+'" style="border-color:#E5484D;color:#FF8589;">86: '+esc(a.gerecht)+' ('+esc(a.ingredient)+' '+T('st.isop','is op')+')</button>').join('')+
      (pkWv.op||[]).map(a => '<span class="s-xii3xi">'+esc(a.naam)+' '+T('st.op','OP')+'</span>').join('')+
      (pkWv.laag||[]).map(a => '<span class="s-b4rdxo">'+esc(a.naam)+' '+T('st.laag','laag')+' ('+a.aantal+' '+esc(a.eenheid)+')</span>').join('')+
      '<button class="abtn ghost" data-pkderf>'+T('st.derf','Derving melden')+'</button></div></div>';
  }
  function renderKeuken(){
    const tabBtn = document.getElementById('tabKeuken');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !(heeftKeuken() || heeftBar()));
    const wrap = $('#keukenWrap'); if (!wrap) return;
    if (!heeftKeuken() && !heeftBar()){ wrap.innerHTML = ''; return; }
    // een pure bar of club heeft alleen de barkant; stuur de keuze daarheen
    if (!heeftKeuken() && pdaKant !== 'bar') pdaKant = 'bar';
    if (!heeftBar() && pdaKant === 'bar') pdaKant = 'warm';
    pkLaadWerkvloer();
    const live = (state.orders||[]).filter(o => !['geserveerd','geweigerd','terugbetaald'].includes(o.status) && pkSecties(o).length);
    // kant kiezen = inloggen op dat station; de keuze blijft op dit toestel staan
    const kanten = Object.keys(PDA_KANTEN).filter(k => k === 'bar' ? heeftBar() : (heeftKeuken() || k === 'bar'));
    let html = '<div class="card s-4e4uf7">'+kanten.map(k =>
      '<button class="abtn'+(pdaKant===k?'':' ghost')+'" data-pkkant="'+k+'">'+PDA_KANTEN[k][0]+' '+T('ks.'+k, PDA_KANTEN[k][1])+'</button>').join('')+
      '<button class="abtn'+(pdaPasBel?'':' ghost')+'" data-pkbel style="margin-left:auto;">'+(pdaPasBel?'':'')+' '+T('pd.k.pasbel','Pas-bel')+'</button>'+
      (ikBinnen()?'':'<span class="s-1rn3ntg">'+T('pd.k.nietin','Niet ingeklokt: pings staan uit tot je inklokt (tab Vandaag).')+'</span>')+'</div>';
    html += pkVoorraadKaart();
/* de pas: wat er klaarstaat en wat er nog loopt */
    if (pdaKant === 'pas'){
      const opDePas = live.filter(o => (o.stations||{}).keuken === 'klaar').sort((a,b) => ((b.spoed?1:0)-(a.spoed?1:0)) || (new Date(a.pasAt||a.at)-new Date(b.pasAt||b.at)));
      const bezig = live.filter(o => (o.stations||{}).keuken !== 'klaar');
      // staat alles van een tafel op de pas, dan kan de hele tafel in een keer uit
      const tafels = {};
      opDePas.forEach(o => { if (o.table) (tafels[o.table] = tafels[o.table] || []).push(o); });
      const compleet = Object.keys(tafels).filter(t => !bezig.some(o => (o.table||'') === t));
      if (compleet.length) html += '<div class="card s-29bwlh"><div class="k">'+T('pas.compleet','Tafel compleet')+'</div>'+
        compleet.map(t => '<div class="s-g0r3ku"><b>'+esc(t)+'</b> · '+tafels[t].map(o=>o.pickup).join(', ')+' · '+T('pas.samen','stuur samen uit')+'</div>').join('')+'</div>';
      if (pkOverLijst().length) html += '<div class="card"><div class="k">'+T('over.h','Op de pas over')+'</div>'+
        pkOverLijst().map(x=>'<div class="task"><div class="t"><b>'+x.qty+'× '+esc(x.name)+'</b><span>'+esc(x.door||'')+'</span></div><button class="abtn" data-pkover="'+x.id+'">'+T('over.gebruikt','Gebruikt')+'</button></div>').join('')+'</div>';
      html += '<div class="card"><div class="k">'+T('ks.pas.klaar','Op de pas, samenstellen en doorgeven')+' ('+opDePas.length+')</div>'+
        (opDePas.length ? opDePas.map(o => { const pa = pkAge(o.pasAt || o.at);
          return '<div class="task"><span class="ic"></span><div class="t"><b>'+o.pickup+(o.table?' · '+esc(o.table):'')+'</b><span>'+(o.items||[]).filter(it=>pkSectieOf(it)).map(it=>it.qty+'× '+esc(it.name)).join(', ')+(Number.isFinite(o.guestEtaMin)&&!o.guestArrived?' ·  ~'+o.guestEtaMin+'m':o.guestArrived?' · ':'')+'</span></div><span style="font-size:0.72rem;font-weight:700;color:'+(pa>=6?'#FF8589':pa>=3?'#E2B93B':'#7BC79B')+';">'+pa+'m</span></div>'; }).join('')
          : '<div class="s-1sydj7f">'+T('ks.pas.leeg','Nog niets op de pas. Zodra alle kanten klaar zijn, komt de bestelling hier binnen.')+'</div>')+'</div>';
      if (bezig.length) html += '<div class="card"><div class="k">'+T('ks.pas.bezig','In de maak, per kant')+' ('+bezig.length+')</div>'+
        bezig.map(o => '<div class="task"><span class="ic"></span><div class="t"><b>'+o.pickup+(o.table?' · '+esc(o.table):'')+'</b><span>'+pkSecties(o).map(s2 => PDA_KANTEN[s2][0]+' '+((o.secties||{})[s2]||T('pd.k.wacht','wacht'))).join(' · ')+'</span></div><span class="s-9uxsi">'+pkAge(o.at)+'m</span></div>').join('')+'</div>';
    } else if (pdaKant === 'bar'){
      /* de barkant op zak: alle bonnen met drankjes, los van de keukenkanten;
         start en klaar lopen via hetzelfde station als het grote barscherm */
      const barLive = (state.orders||[]).filter(o => !['geserveerd','geweigerd','terugbetaald'].includes(o.status) && (o.items||[]).some(pkBarItem));
      const mijn = barLive.filter(o => (o.stations||{}).bar !== 'klaar').sort((a,b) => ((b.spoed?1:0)-(a.spoed?1:0)) || (new Date(a.at)-new Date(b.at)));
      const laat = mijn.filter(o => pkAge(o.at) >= 8).length;
      const per = {};
      mijn.forEach(o => (o.items||[]).forEach(it => { if (pkBarItem(it)) per[it.name] = (per[it.name]||0) + it.qty; }));
      const allday = Object.entries(per).sort((a,b) => b[1]-a[1]).slice(0, 8);
      html += '<div class="card s-yjel5r"><div><b class="s-prn3gf">'+mijn.length+'</b><span class="s-1w3r846">'+T('kds.open','Open bonnen')+'</span></div>'+
        '<div><b class="' + (laat ? 's-hkw54e' : 's-af7p7c') + '">'+laat+'</b><span class="s-1w3r846">'+T('kds.laat','Te laat')+'</span></div>'+
        (allday.length?'<div class="s-xg7zaf">'+T('kds.allday','All day')+': '+allday.map(r => r[1]+'× '+esc(r[0])).join(', ')+'</div>':'')+'</div>';
      html += mijn.length ? mijn.map(o => {
        const a = pkAge(o.at);
        const fase = (o.stations||{}).bar;
        const items = (o.items||[]).filter(pkBarItem);
        return '<div class="card" style="border-left:4px solid '+(a>=8?'#E5484D':a>=4?'#C99A2E':'#2E7D5B')+';">'+
          '<div class="s-1s7gll"><b class="s-614kcx">'+o.pickup+(o.table?' · '+esc(o.table):'')+'</b><span style="font-size:0.78rem;font-weight:700;color:'+(a>=8?'#FF8589':a>=4?'#E2B93B':'#7BC79B')+';">'+a+' min</span></div>'+
          '<div class="s-1shw0du">'+items.map(it => '<div class="s-vlxbq7">'+((o.spoed && (!o.spoed.itemId || o.spoed.itemId === it.id))?'':'')+'<b class="s-12itpbj">'+it.qty+'×</b> '+esc(it.name)+'</div>').join('')+'</div>'+
          (fase==='bezig'?'<div class="s-1jbeokw">'+T('vp.bezig','bezig')+'</div>':'')+
          '<div class="s-1x93s7l">'+(!fase?'<button class="abtn ghost h-flex1" data-pkbar="'+o.ref+'" data-phase="bezig">'+T('st.start','Start')+'</button>':'')+
          '<button class="abtn h-flex1" data-pkbar="'+o.ref+'" data-phase="klaar">'+T('st.ready','Klaar')+'</button></div></div>';
      }).join('') : '<div class="card s-uqvugg">'+T('pd.b.leeg','Geen open drankbonnen. Nieuwe bestellingen verschijnen hier vanzelf, live met het barscherm.')+'</div>';
    } else {
      const sec = pdaKant;
      const mijn = live.filter(o => pkSecties(o).includes(sec) && (o.secties||{})[sec] !== 'klaar').sort((a,b) => ((b.spoed?1:0)-(a.spoed?1:0)) || (new Date(a.at)-new Date(b.at)));
      const laat = mijn.filter(o => pkAge(o.at) >= 12).length;
      // all day voor deze kant, net als op het grote scherm
      const per = {};
      mijn.forEach(o => (o.items||[]).forEach(it => { if (pkSectieOf(it) === sec) per[it.name] = (per[it.name]||0) + it.qty; }));
      pkMinOver(per);
      const allday = Object.entries(per).sort((a,b) => b[1]-a[1]).slice(0, 8);
      html += '<div class="card s-yjel5r"><div><b class="s-prn3gf">'+mijn.length+'</b><span class="s-1w3r846">'+T('kds.open','Open bonnen')+'</span></div>'+
        '<div><b class="' + (laat ? 's-hkw54e' : 's-af7p7c') + '">'+laat+'</b><span class="s-1w3r846">'+T('kds.laat','Te laat')+'</span></div>'+
        (allday.length?'<div class="s-xg7zaf">'+T('kds.allday','All day')+': '+allday.map(r => r[1]+'× '+esc(r[0])).join(', ')+'</div>':'')+'</div>';
      // de bezetting van deze kant: aanmelden = het scherm rekent met jou mee
      const koks = ((state.lijn||{})[sec]) || [];
      const ikSta = me && koks.some(k => k.id === me.staffId);
      const perKok = koks.length ? Math.ceil(mijn.length / koks.length) : mijn.length;
      html += '<div class="card s-wkpkw2"><span class="s-paonzv">'+
        (koks.length ? esc(koks.map(k=>k.name.split(' ')[0]).join(', '))+' · <b>'+perKok+'</b> '+T('lijn.perkok','bon(nen) p.p.') : T('lijn.leeg','Niemand aangemeld'))+'</span>'+
        '<button class="abtn'+(ikSta?'':' ghost')+'" data-pklijn style="margin-left:auto;">'+(ikSta?'✓ '+T('lijn.af2','Aangemeld'):T('lijn.aan','Meld je aan op deze kant'))+'</button></div>';
      // maak nu: in een keer maken, gebundeld over de bonnen
      const nuPer = {};
      mijn.forEach(o => {
        const p2 = pkPlan(o).plan[sec];
        if (!p2 || (p2.doe !== 'nu' && p2.doe !== 'bezig')) return;
        (o.items||[]).forEach(it => { if (pkSectieOf(it) === sec){ nuPer[it.name] = (nuPer[it.name]||0) + it.qty; } });
      });
      pkMinOver(nuPer);
      const nuRows = Object.entries(nuPer).sort((a,b)=>b[1]-a[1]).slice(0,6);
      if (nuRows.length) html += '<div class="card s-29bwlh"><div class="k">'+T('lijn.maaknu','Maak nu, in een keer')+'</div>'+
        '<div class="s-sjmz8t">'+nuRows.map(r=>'<b class="s-12itpbj">'+r[1]+'×</b> '+esc(r[0])).join(' · ')+'</div></div>';
      if (pkOverLijst().length) html += '<div class="card"><div class="k">'+T('over.h','Op de pas over')+'</div>'+
        '<div class="s-wht7m9">'+pkOverLijst().map(x=>'<b class="s-12itpbj">'+x.qty+'×</b> '+esc(x.name)).join(' · ')+' · <span class="s-1pv2lmv">'+T('over.eerst','gebruik eerst wat er ligt')+'</span></div></div>';
      html += mijn.length ? mijn.map(o => {
        const a = pkAge(o.at);
        const p = pkPlan(o).plan[sec];
        const adv = p ? ({ nu: '▶ '+T('vp.nu','start nu'), wacht: ''+T('vp.wacht','wacht')+' ~'+p.min+'m', bezig: ''+T('vp.bezig','bezig'), warm: ''+T('vp.warm','houd warm'), pas: '✓ '+T('vp.pas','naar de pas') })[p.doe] : '';
        const fase = (o.secties||{})[sec];
        const items = (o.items||[]).filter(it => pkSectieOf(it) === sec);
        return '<div class="card" style="border-left:4px solid '+(a>=12?'#E5484D':a>=6?'#C99A2E':'#2E7D5B')+';">'+
          '<div class="s-1s7gll"><b class="s-614kcx">'+o.pickup+(o.table?' · '+esc(o.table):'')+'</b><span style="font-size:0.78rem;font-weight:700;color:'+(a>=12?'#FF8589':a>=6?'#E2B93B':'#7BC79B')+';">'+a+' min</span></div>'+
          '<div class="s-1shw0du">'+items.map(it => '<div data-pkdish="'+it.id+'" class="s-vlxbq7">'+((o.spoed && (!o.spoed.itemId || o.spoed.itemId === it.id))?'':'')+'<b class="s-12itpbj">'+it.qty+'×</b> '+esc(it.name)+'</div>').join('')+'</div>'+
          (o.allergyNote?'<div class="s-vjb1tw">'+esc(o.allergyNote)+'</div>':'')+
          (o.zorg?'<div class="s-vjb1tw">'+T('pd.zorgp','Zorgprofiel gast')+': '+esc(pkZorg(o.zorg))+'</div>':'')+
          pkGast(o)+
          (adv?'<div class="s-1jbeokw">'+adv+'</div>':'')+
          '<div class="s-1x93s7l">'+(!fase?'<button class="abtn ghost h-flex1" data-pkgo="'+o.ref+'" data-phase="bezig">'+T('st.start','Start')+'</button>':'')+
          '<button class="abtn h-flex1" data-pkgo="'+o.ref+'" data-phase="klaar">'+T('st.ready','Klaar')+'</button></div></div>';
      }).join('') : '<div class="card s-uqvugg">'+T('pd.k.leeg','Niets voor deze kant. Nieuwe bonnen verschijnen hier vanzelf, live met het keukenscherm.')+'</div>';
    }
/* van kant wisselen op het keukenbord */
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-pkkant]').forEach(b => b.addEventListener('click', () => {
      pdaKant = b.dataset.pkkant;
      try { localStorage.setItem('rtg_pda_kant', pdaKant); } catch(e){}
      renderKeuken();
    }));
    // de voorraadbalk: 86 op advies en derving melden, recht vanaf de vloer
    wrap.querySelectorAll('[data-pk86]').forEach(b => b.addEventListener('click', async () => {
      try {
        await API.call('/supplier/menu/86', { itemId: b.dataset.pk86, op: true });
        toast(''+T('st.86gezet','86 gezet; leden kunnen het niet meer bestellen.'));
        pkWvAt = 0; pkLaadWerkvloer(); await refresh();
      } catch(e){ toast(e.message); }
    }));
    const pkDerf = wrap.querySelector('[data-pkderf]'); if (pkDerf) pkDerf.addEventListener('click', async () => {
      const naam = prompt(T('st.derfwat','Welk artikel is er weg (naam van de voorraadlijst)?')); if (!naam) return;
      const art = ((pkWv && pkWv.artikelen) || []).find(a => a.naam.toLowerCase() === naam.trim().toLowerCase());
      if (!art){ toast(T('st.derfgeen','Dat artikel staat niet op de voorraadlijst.')); return; }
      const hv = prompt(T('vr.derfvraag','Hoeveel is er weg (breuk, derving)?')); if (!hv) return;
      const reden = prompt(T('vr.derfreden','Reden?')) || '';
      try {
        await API.call('/supplier/keuken/verspilling', { artikelId: art.id, hoeveelheid: Number(String(hv).replace(',', '.')), reden });
        toast(''+T('st.derfok','Geboekt in het voorraadlogboek.'));
        pkWvAt = 0; pkLaadWerkvloer();
      } catch(e){ toast(e.message); }
    });
    wrap.querySelectorAll('[data-pkover]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/overschot', { op: 'gebruikt', id: b.dataset.pkover }); await refresh(); openTab('keuken'); } catch(e){ toast(e.message); }
    }));
    // aanmelden op deze kant: het scherm en de coach rekenen met de bezetting
    const lijnBtn = wrap.querySelector('[data-pklijn]'); if (lijnBtn) lijnBtn.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/lijn', { sectie: pdaKant }); toast(d.aangemeld ? ''+T('lijn.aant','Aangemeld op deze kant.') : T('lijn.aftoast','Afgemeld van deze kant.')); await refresh(); openTab('keuken'); } catch(e){ toast(e.message); }
    });
    // de gekozen personen: pas-meldingen (tril + toast) per toestel aan of uit
    const bel = wrap.querySelector('[data-pkbel]'); if (bel) bel.addEventListener('click', () => {
      pdaPasBel = !pdaPasBel;
      try { localStorage.setItem('rtg_pda_pasbel', pdaPasBel ? 'aan' : 'uit'); } catch(e){}
      toast(pdaPasBel ? ''+T('pd.k.belaan','Dit toestel krijgt pas-meldingen.') : ''+T('pd.k.beluit','Pas-meldingen staan uit op dit toestel.'));
      renderKeuken();
    });
    wrap.querySelectorAll('[data-pkgo]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/sectie', { ref: b.dataset.pkgo, sectie: pdaKant, phase: b.dataset.phase }); toast(b.dataset.phase==='klaar'?T('pd.k.klaar','Kant klaargemeld; het keukenscherm ziet het direct.'):T('pd.k.gestart','Gestart.')); await refresh(); openTab('keuken'); } catch(e){ toast(e.message); }
    }));
    // de barkant meldt via het station, precies zoals het grote barscherm
    wrap.querySelectorAll('[data-pkbar]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/order/station', { ref: b.dataset.pkbar, station: 'bar', phase: b.dataset.phase }); toast(b.dataset.phase==='klaar'?T('pd.b.klaar','Drankjes klaargemeld; de bediening ziet het direct.'):T('pd.k.gestart','Gestart.')); await refresh(); openTab('keuken'); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-pkdish]').forEach(d => d.addEventListener('click', async () => {
      // gerechtenkennis op zak: tik op het gerecht voor de bereidingswijze
      const open = d.nextElementSibling && d.nextElementSibling.classList.contains('pk-kennis');
      wrap.querySelectorAll('.pk-kennis').forEach(x => x.remove());
      if (open) return;
      const div = document.createElement('div');
      div.className = 'pk-kennis';
      div.style.cssText = 'white-space:pre-line;font-size:0.78rem;color:var(--soft);background:var(--card2,#191715);border:1px solid var(--line);border-radius:0;padding:0.6rem 0.75rem;margin:0.25rem 0 0.4rem;line-height:1.55;';
      div.textContent = T('ds.laden','De AI-chef schrijft...');
      d.insertAdjacentElement('afterend', div);
      try { const k = await API.call('/supplier/menu/kennis', { itemId: d.dataset.pkdish, soort: 'bereiding' }); div.textContent = k.tekst; } catch(e){ div.textContent = e.message; }
    }));
  }

  /* ---- entree: programma van vandaag + check-in op eigen naam ---- */
  let pdProgramma = null;
  let pdVkLaatst = ''; // de laatste deurverkoop (de entreecode blijft leesbaar na verversen)
  // ---- winkelvloer (retail) ----
  let pdRetail = null;      // retail-toestand van het merk (voorraad, paskamer, apart)
  let winkelKlant = null;   // geopend klantdossier op de vloer
  let winkelCart = [];      // mobiele kassa: [{vsku, naam, kleur, maat, price, aantal}]
  const heeftRetail = () => heeftModule('winkel');
  async function laadWinkel(){
    if (!heeftRetail()) return;
    try { pdRetail = (await API.call('/supplier/retail', {})).retail; } catch(e){ pdRetail = { artikelen:[], paskamer:[], apart:[], klanten:[], stats:{} }; }
    renderWinkel();
  }
  function winkelInput(id, ph){ return '<input id="'+id+'" placeholder="'+ph+'" class="s-nk8io2">'; }
  function renderWinkel(){
    const tabBtn = document.getElementById('tabWinkel');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftRetail());
    const wrap = $('#winkelWrap');
    if (!wrap) return;
    if (!heeftRetail()){ wrap.innerHTML = ''; return; }
    if (!pdRetail){ wrap.innerHTML = '<div class="card">…</div>'; laadWinkel(); return; }
    let html = '';
    // mobiele kassa (bon)
    const cartTot = winkelCart.reduce((n, r) => n + r.price * r.aantal, 0);
    html += '<div class="card"><div class="k" style="display:flex;justify-content:space-between;align-items:center;">'+T('pd.w.kassa','Mobiele kassa')+
      (winkelKlant?'<span class="s-1iw9s9j">'+esc(winkelKlant.codenaam||winkelKlant.key)+'</span>':'')+'</div>'+
      (winkelCart.length ? '<div class="h-mt50">'+winkelCart.map((r,i) => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.naam)+'</b><span>'+esc(r.kleur)+' · '+esc(r.maat)+' · '+eur(r.price)+' × '+r.aantal+'</span></div><button class="abtn ghost" data-wcartdel="'+i+'">✕</button></div>').join('')+
        '<div class="s-eqbhpe"><span>'+T('pd.w.totaal','Totaal')+'</span><span>'+eur(cartTot)+'</span></div>'+
        '<div class="s-v4g2d9"><button class="abtn h-flex1" data-wbetaal="rtgpay">RTG Pay</button><button class="abtn" data-wbetaal="contant" style="flex:1;background:var(--card2);color:var(--txt);border:1px solid var(--line);">'+T('pd.w.contant','Contant')+'</button></div>'+
        '<button class="abtn ghost" id="wCartLeeg" style="margin-top:0.5rem;width:100%;">'+T('pd.w.leeg','Bon leegmaken')+'</button></div>'
        : '<div class="s-1sydj7f">'+T('pd.w.leegbon','Zoek een artikel en tik + om het op de bon te zetten.')+'</div>')+'</div>';
    // voorraad opzoeken
    html += '<div class="card"><div class="k">'+T('pd.w.zoek','Voorraad opzoeken')+'</div>'+
      '<div class="s-v4g2d9">'+winkelInput('wZoek', T('pd.w.zoekph','Naam, kleur of maat…'))+'<button class="abtn" id="wZoekBtn">'+T('pd.w.zoekbtn','Zoek')+'</button></div>'+
      '<div class="h-mt50" id="wZoekUit"></div></div>';
    // paskamerverzoeken
    const pk = pdRetail.paskamer || [];
    html += '<div class="card"><div class="k">'+T('pd.w.paskamer','Paskamerverzoeken')+' ('+pk.length+')</div>'+
      (pk.length ? pk.map(v => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(v.artikelNaam)+' · '+esc(v.maat)+'</b><span>'+esc(v.codenaam||'Gast')+' · '+esc(v.kleur)+(v.paskamer?' · '+esc(v.paskamer):'')+'</span></div><button class="abtn" data-wbreng="'+v.id+'">'+T('pd.w.breng','Gebracht')+'</button></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.w.geenpk','Geen open verzoeken.')+'</div>')+'</div>';
    // apart gelegd
    const ap = pdRetail.apart || [];
/* apart gelegd: de klant erbij pakken */
    if (ap.length) html += '<div class="card"><div class="k">'+T('pd.w.apart','Apart gelegd')+' ('+ap.length+')</div>'+
      ap.map(r => '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(r.artikelNaam)+' · '+esc(r.maat)+'</b><span>'+esc(r.codenaam||r.key)+' · '+T('pd.w.tot','tot')+' '+esc(r.tot)+'</span></div></div>').join('')+'</div>';
    // klant erbij pakken
    html += '<div class="card"><div class="k">'+T('pd.w.klant','Klant erbij pakken')+'</div>'+
      '<div class="s-v4g2d9">'+winkelInput('wKlantKey', T('pd.w.klantph','Codenaam of sleutel van het lid'))+'<button class="abtn" id="wKlantBtn">'+T('pd.w.open','Open')+'</button></div>'+
      '<div class="h-mt50" id="wKlantUit">'+(winkelKlant?winkelKlantKaart(winkelKlant):'')+'</div></div>';
    wrap.innerHTML = html;
    winkelBind(wrap);
  }
  function winkelKlantKaart(k){
    const maten = Object.entries(k.maten||{}).map(([a,b]) => esc(a)+': '+esc(b)).join(' · ');
    return '<div class="s-muks8c">'+
      '<div class="s-7l4opl"><b>'+esc(k.codenaam||k.key)+'</b><span class="s-12itpbj">'+eur(k.besteedTotaal)+'</span></div>'+
      '<div class="s-1qn5v5s">'+k.aankopen+' '+T('pd.w.aankopen','aankopen')+(maten?' · '+maten:'')+'</div>'+
      (k.voorkeuren?'<div class="s-6giw2j">'+esc(k.voorkeuren)+'</div>':'')+
      ((k.wishlist&&k.wishlist.length)?'<div class="s-1ef4oo5">'+k.wishlist.map(w=>esc(w.naam)).join(', ')+'</div>':'')+
      '</div>';
  }
  function winkelBind(wrap){
    // kassa
    wrap.querySelectorAll('[data-wcartdel]').forEach(b => b.addEventListener('click', () => { winkelCart.splice(Number(b.dataset.wcartdel), 1); renderWinkel(); }));
    const leeg = wrap.querySelector('#wCartLeeg'); if (leeg) leeg.addEventListener('click', () => { winkelCart = []; renderWinkel(); });
    wrap.querySelectorAll('[data-wbetaal]').forEach(b => b.addEventListener('click', async () => {
      if (!winkelCart.length) return;
      const body = { method: b.dataset.wbetaal, regels: winkelCart.map(r => ({ vsku: r.vsku, aantal: r.aantal })) };
      if (body.method === 'rtgpay'){
        // tap to pay als het kan, met altijd de uitweg om de code te typen
        let code = null;
        if (window.TapPay && TapPay.kan() && window.confirm(T('pd.w.tapkeuze','Tap to pay: de klant tikt zijn toestel hiertegen. Liever de code typen (bijv. als NFC niet werkt)? Kies dan Annuleren.'))){
          toast(''+T('pd.w.tap','Tap to pay: laat de klant het toestel hiertegen houden...'));
          code = await TapPay.lees(12000);
          if (!code) toast(T('pd.w.tapmis','Geen tik ontvangen; typ de code van de klant.'));
        }
        if (!code){
          const c = window.prompt(T('pd.w.paycode','Betaalcode van de klant (uit de app):'));
          if (!c) return;
          code = c.trim();   // een ondertekende code is hoofdlettergevoelig; de server leest de andere ook zo
        }
        body.payCode = code;
      }
      if (winkelKlant) body.klantKey = winkelKlant.key;
      const verkoop = extra => API.call('/supplier/retail/verkoop', { ...body, ...extra });
      try {
        let r;
        try { r = await verkoop(); } catch(e){
          if (!e.data || e.data.code !== 'AL_BETAALD') throw e;
          if (!window.confirm(e.message+' '+T('pd.w.nogeens','Nog een keer laten betalen?'))) return;
          r = await verkoop({ nogmaals: true });
        }
        toast(r.herhaald ? T('pd.w.al','Al afgerekend. Een tweede verkoop vraagt een nieuwe code.') : T('pd.w.verkocht','Verkocht')+' · '+eur(r.sale.total));
        winkelCart = [];
        if (winkelKlant){ try { winkelKlant = (await API.call('/supplier/retail/klant', { key: winkelKlant.key })).klant; } catch(e){} }
        await laadWinkel();
      } catch(e){ body.payCode ? window.alert(e.message) : toast(e.message); }   // over geld: blijft staan tot het gelezen is
    }));
    // zoeken
    const doeZoek = async () => {
      const uit = wrap.querySelector('#wZoekUit');
      try {
        const r = await API.call('/supplier/retail/zoek', { q: wrap.querySelector('#wZoek').value });
        uit.innerHTML = r.resultaten.length ? r.resultaten.map(v =>
          '<div class="task"><span class="ic">'+(v.voorraad>0?'':'')+'</span><div class="t"><b>'+esc(v.artikel)+'</b><span>'+esc(v.kleur)+' · '+esc(v.maat)+' · '+eur(v.price)+' · '+T('pd.w.voorraad','voorraad')+' '+v.voorraad+'</span></div>'+
          '<div class="s-1x92i8j">'+
          (v.voorraad>0?'<button class="abtn" data-wadd="'+esc(v.vsku)+'" data-wnaam="'+esc(v.artikel)+'" data-wkleur="'+esc(v.kleur)+'" data-wmaat="'+esc(v.maat)+'" data-wprice="'+v.price+'">+</button>':'')+
          (v.voorraad>0?'<button class="abtn ghost" data-wapart="'+esc(v.vsku)+'">'+T('pd.w.legapart','Apart')+'</button>':'')+
          '</div></div>').join('') : '<div class="s-7a7ief">'+T('pd.w.niets','Niets gevonden.')+'</div>';
        // knoppen in de resultaten binden
        uit.querySelectorAll('[data-wadd]').forEach(b => b.addEventListener('click', () => {
          const bestaand = winkelCart.find(r => r.vsku === b.dataset.wadd);
          if (bestaand) bestaand.aantal++;
          else winkelCart.push({ vsku: b.dataset.wadd, naam: b.dataset.wnaam, kleur: b.dataset.wkleur, maat: b.dataset.wmaat, price: Number(b.dataset.wprice), aantal: 1 });
          renderWinkel();
        }));
        uit.querySelectorAll('[data-wapart]').forEach(b => b.addEventListener('click', async () => {
          if (!winkelKlant) return toast(T('pd.w.eerstklant','Pak eerst een klant erbij.'));
          try { await API.call('/supplier/retail/apart', { key: winkelKlant.key, vsku: b.dataset.wapart }); toast(T('pd.w.apartok','Apart gelegd voor de klant.')); await laadWinkel(); } catch(e){ toast(e.message); }
        }));
      } catch(e){ toast(e.message); }
    };
    const zb = wrap.querySelector('#wZoekBtn'); if (zb) zb.addEventListener('click', doeZoek);
    const zi = wrap.querySelector('#wZoek'); if (zi) zi.addEventListener('keydown', e => { if (e.key === 'Enter') doeZoek(); });
    // paskamer gebracht
    wrap.querySelectorAll('[data-wbreng]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/retail/paskamer/breng', { id: b.dataset.wbreng }); toast(T('pd.w.gebracht','Gebracht.')); await laadWinkel(); } catch(e){ toast(e.message); }
    }));
    // klant openen
    const kb = wrap.querySelector('#wKlantBtn');
    const openKlant = async () => {
      const key = wrap.querySelector('#wKlantKey').value.trim(); if (!key) return;
      try { winkelKlant = (await API.call('/supplier/retail/klant', { key })).klant; renderWinkel(); }
      catch(e){ toast(e.message); }
    };
    if (kb) kb.addEventListener('click', openKlant);
    const ki = wrap.querySelector('#wKlantKey'); if (ki) ki.addEventListener('keydown', e => { if (e.key === 'Enter') openKlant(); });
  }

  // ---- op het land (boerderij): de knecht doet de taken van vandaag ----
  let pdBoer = null;
  const heeftBoer = () => heeftModule('boer');
  async function laadBoer(){
    if (!heeftBoer()) return;
    try { pdBoer = (await API.call('/supplier/boerderij/overzicht', {})); } catch(e){ pdBoer = null; return laadMislukt('#boerPdaWrap', 'card', e, laadBoer); }
    renderBoer();
  }
  function boerPdaToe(r){ if (r && r.overzicht) pdBoer = r.overzicht; renderBoer(); }
  function renderBoer(){
    const tabBtn = document.getElementById('tabBoer');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftBoer());
    const wrap = $('#boerPdaWrap'); if (!wrap) return;
    if (!heeftBoer()){ wrap.innerHTML = ''; return; }
    if (!pdBoer){ wrap.innerHTML = '<div class="card">…</div>'; laadBoer(); return; }
    const o = pdBoer, vandaag = new Date().toISOString().slice(0,10);
    let html = '';
    // Vandaag-briefing (leesbaar samengevat voor de knecht)
    const br = o.briefing || { punten:[] };
    html += '<div class="card"><div class="k">'+T('pd.boer.vandaag','Vandaag op het land')+'</div>'+
      (br.punten.length ? br.punten.map(p => '<div class="task"><span class="ic">'+(p.soort==='oogst'?'':p.soort==='voer'?'':p.soort==='water'?'':p.soort==='gezondheid'?'':'')+'</span><div class="t"><b>'+esc(p.tekst)+'</b></div></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.boer.rustig','Niets dringends. Fijne dag.')+'</div>')+'</div>';
    // Taken van vandaag / open
    const open = (o.taken||[]).filter(t => !t.klaar);
    html += '<div class="card"><div class="k">'+T('pd.boer.taken','Taken')+' ('+open.length+')</div>'+
      (open.length ? open.map(t => '<div class="task"><span class="ic">'+((t.voor&&t.voor<vandaag)?'':'')+'</span><div class="t"><b>'+esc(t.wat)+'</b><span>'+(t.waar?''+esc(t.waar):'')+(t.voor?' · '+esc(t.voor):'')+'</span></div><button class="abtn" data-btaak="'+t.id+'">'+T('pd.boer.klaar','Klaar')+'</button></div>').join('')
        : '<div class="s-1sydj7f">'+T('pd.boer.geentaak','Geen open taken.')+'</div>')+'</div>';
    // Percelen: oogsten en water geven
    const perc = (o.percelen||[]).filter(p => p.gewasLabel && p.fase !== 'geoogst');
/* de percelen en het oogsten */
    if (perc.length) html += '<div class="card"><div class="k">'+T('pd.boer.perc','Percelen')+'</div>'+
      perc.map(p => '<div class="task"><span class="ic">'+(p.fase==='te-oogsten'?'':'')+'</span><div class="t"><b>'+esc(p.naam)+' · '+esc(p.gewasLabel)+'</b><span>'+(p.fase==='te-oogsten'?T('pd.boer.oogstklaar','oogstklaar'):(p.restDagen+' '+T('pd.boer.dgn','dagen tot oogst')))+'</span></div>'+
        (p.fase==='te-oogsten' ? '<button class="abtn" data-boogst="'+p.id+'">'+T('pd.boer.oogsten','Oogst')+'</button>' : '<button class="abtn" data-bwater="'+p.id+'" style="background:var(--card2);color:var(--txt);border:1px solid var(--line);"></button>')+'</div>').join('')+'</div>';
    // Dieren: voeren
    const dr = (o.dieren||[]);
    if (dr.length) html += '<div class="card"><div class="k">'+T('pd.boer.dieren','Dieren voeren')+'</div>'+
      dr.map(d => { const gevoerd = d.laatsteVoer && d.laatsteVoer.slice(0,10)===vandaag;
        return '<div class="task"><span class="ic">'+(d.soort==='melkkoe'?'':d.soort==='legkip'?'':d.soort==='varken'?'':d.soort==='geit'?'':'')+'</span><div class="t"><b>'+esc(d.soortLabel)+' × '+d.aantal+'</b><span>'+(d.stal?esc(d.stal)+' · ':'')+d.voerKgPerDag+' kg '+T('pd.boer.voer','voer')+(gevoerd?' · ✓ '+T('pd.boer.gevoerd','gevoerd'):'')+'</span></div>'+
        (gevoerd?'<span class="s-eic6x1">✓</span>':'<button class="abtn" data-bvoer="'+d.id+'">'+T('pd.boer.voeren','Voeren')+'</button>')+'</div>'; }).join('')+'</div>';
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-btaak]').forEach(b => b.addEventListener('click', async () => { try { boerPdaToe(await API.call('/supplier/boerderij/taak/klaar', { id: b.dataset.btaak })); toast(T('pd.boer.klaarok','Taak afgerond.')); } catch(e){ toast(e.message); } }));
    wrap.querySelectorAll('[data-boogst]').forEach(b => b.addEventListener('click', async () => { try { const r = await API.call('/supplier/boerderij/oogst', { id: b.dataset.boogst }); toast(T('pd.boer.oogstok','Geoogst: ')+r.opbrengst+' '+r.eenheid); boerPdaToe(r); } catch(e){ toast(e.message); } }));
    wrap.querySelectorAll('[data-bwater]').forEach(b => b.addEventListener('click', async () => { try { boerPdaToe(await API.call('/supplier/boerderij/water', { id: b.dataset.bwater })); toast(T('pd.boer.waterok','Beregend.')); } catch(e){ toast(e.message); } }));
    wrap.querySelectorAll('[data-bvoer]').forEach(b => b.addEventListener('click', async () => { try { const r = await API.call('/supplier/boerderij/voer', { id: b.dataset.bvoer }); toast(T('pd.boer.voerok','Gevoerd.')); boerPdaToe(r); } catch(e){ toast(e.message); } }));
  }

  const heeftEntree = () => heeftModule('entree');
  async function laadEntree(){
    if (!heeftEntree()) return;
    try { pdProgramma = await API.call('/supplier/programma', {}); } catch(e){ pdProgramma = { datum: '', slots: [] }; }
    renderEntree();
  }
  function renderEntree(){
    const tabBtn = document.getElementById('tabEntree');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftEntree());
    const wrap = $('#entreeWrap');
    if (!wrap) return;
    if (!heeftEntree()){ wrap.innerHTML = ''; return; }
    if (!pdProgramma){ wrap.innerHTML = '<div class="card">\u2026</div>'; laadEntree(); return; }
    const slots = pdProgramma.slots || [];
    const totBinnen = slots.reduce((n, x) => n + x.binnen, 0);
    const totVerkocht = slots.reduce((n, x) => n + x.verkocht, 0);
    wrap.innerHTML =
      '<div class="card"><div class="k">'+T('pd.e.check','Entree-check')+'</div>'+
      '<div class="s-15ean2a">'+
      '<input id="pdCode" placeholder="'+T('pd.e.codeph','Code, bijv. K7M2PX')+'" autocapitalize="characters" style="flex:1;background:var(--card2,#191715);border:1px solid var(--line);border-radius:0;padding:0.75rem 0.9rem;font-size:1.05rem;letter-spacing:0.16em;text-transform:uppercase;color:var(--txt);outline:none;font-family:inherit;">'+
      '<button class="abtn" id="pdCheck">'+T('pd.e.binnen','Binnen')+'</button></div>'+
      '<div id="pdCheckUit" style="margin-top:0.5rem;font-size:0.84rem;color:var(--muted);"></div></div>'+
      // de kassa aan de deur: kaartje verkopen, contant of met RTG Pay, VIP kan
      (slots.length ? '<div class="card"><div class="k">'+T('pd.e.verkoop','Deurverkoop')+'</div>'+
      '<div class="s-1738il7">'+
      '<select id="pdVkSlot" class="s-153s3qq">'+
        slots.map((x,i) => '<option value="'+i+'">'+x.tijd+' \u00B7 '+esc(x.naam)+' ('+(x.capaciteit-x.verkocht)+' '+T('pd.e.vrij','vrij')+')</option>').join('')+'</select>'+
      '<input id="pdVkPers" type="number" min="1" max="20" value="1" class="s-7m28pf" aria-label="personen">'+
      '<select id="pdVkSoort" class="s-v7peyc"><option value="std">'+T('pd.e.std','Standaard')+'</option><option value="vip">\u2B50 VIP</option></select></div>'+
      '<div class="s-ksn81s">'+
      '<button class="abtn h-flex1" data-pdvk="contant">\uD83D\uDCB6 '+T('pd.e.contant','Contant')+'</button>'+
      '<button class="abtn h-flex1" data-pdvk="rtgpay">RTG Pay</button></div>'+
      '<div id="pdVkUit" style="margin-top:0.5rem;font-size:0.84rem;color:var(--muted);">'+(pdVkLaatst||'')+'</div></div>' : '')+
      '<div class="card"><div class="k">'+T('pd.e.prog','Programma vandaag')+' \u00B7 '+totBinnen+'/'+totVerkocht+' '+T('pd.e.binnen2','binnen')+'</div>'+
      (slots.length ? slots.map(x =>
        '<div class="task"><span class="ic">'+(x.binnen>=x.verkocht&&x.verkocht?'\u2705':'\uD83C\uDF9F\uFE0F')+'</span><div class="t"><b>'+x.tijd+' \u00B7 '+esc(x.naam)+'</b>'+
        '<span>'+x.binnen+'/'+x.verkocht+' '+T('pd.e.binnen2','binnen')+' \u00B7 '+T('pd.e.verkocht','verkocht')+' '+x.verkocht+'/'+x.capaciteit+'</span></div></div>'
      ).join('') : '<div class="s-1sydj7f">'+T('pd.e.leeg','Vandaag geen tijdsloten.')+'</div>')+'</div>';
    const c = document.getElementById('pdCheck');
    if (c) c.addEventListener('click', async () => {
      const uit = document.getElementById('pdCheckUit');
      try {
        const r = await API.call('/supplier/ticket/checkin', { code: $('#pdCode').value });
        uit.innerHTML = '<b class="s-11zyxj0">\u2705 '+(r.ticket.vip?'\u2B50 VIP \u00B7 ':'')+esc(r.ticket.codename)+' \u00B7 '+r.ticket.personen+'p \u00B7 '+esc(r.ticket.naam)+'</b>'+
          (r.ticket.zorg?'<div class="s-slkh9p">\u26A0 '+esc(pkZorg(r.ticket.zorg))+'</div>':'');
        $('#pdCode').value = '';
        laadEntree();
      } catch(e){ uit.innerHTML = '<b class="s-14oqrbo">\u26D4 '+esc(e.message)+'</b>'; }
    });
    // de deurverkoop: het kaartje is meteen betaald en de code kan naar binnen
/* een verkoopslot kiezen */
    wrap.querySelectorAll('[data-pdvk]').forEach(b => b.addEventListener('click', async () => {
      const uit = document.getElementById('pdVkUit');
      const slot = slots[parseInt(($('#pdVkSlot')||{}).value, 10) || 0];
      if (!slot) return;
      const body = {
        activiteitId: slot.activiteitId, tijd: slot.tijd,
        personen: parseInt(($('#pdVkPers')||{}).value, 10) || 1,
        vip: ($('#pdVkSoort')||{}).value === 'vip',
        method: b.dataset.pdvk
      };
      if (body.method === 'rtgpay'){
        // tap to pay als het kan, met altijd de uitweg om de code te typen
        let code = null;
        if (window.TapPay && TapPay.kan() && window.confirm(T('pd.w.tapkeuze','Tap to pay: de klant tikt zijn toestel hiertegen. Liever de code typen (bijv. als NFC niet werkt)? Kies dan Annuleren.'))){
          toast('\uD83D\uDCF3 '+T('pd.w.tap','Tap to pay: laat de klant het toestel hiertegen houden...'));
          code = await TapPay.lees(12000);
          if (!code) toast(T('pd.w.tapmis','Geen tik ontvangen; typ de code van de klant.'));
        }
        if (!code){
          const c = window.prompt(T('pd.w.paycode','Betaalcode van de klant (uit de app):'));
          if (!c) return;
          code = c.trim().toUpperCase();
        }
        body.payCode = code;
        body.idem = RTGIdem('deur');
      }
      try {
        const r = await API.call('/supplier/ticket/deurverkoop', body);
        // de code blijft staan als het programma zich ververst
        pdVkLaatst = '<b class="s-11zyxj0">\u2705 '+(r.ticket.vip?'\u2B50 VIP \u00B7 ':'')+r.ticket.personen+'p \u00B7 '+esc(r.ticket.naam)+' \u00B7 \u20AC '+r.ticket.total+'</b>'+
          '<div class="s-1dlo5i1">'+esc(r.ticket.code)+'</div>'+
          '<div class="s-9uxsi">'+T('pd.e.geefcode','Geef deze entreecode aan de gast.')+'</div>';
        uit.innerHTML = pdVkLaatst;
        laadEntree();
      } catch(e){ uit.innerHTML = '<b class="s-14oqrbo">\u26D4 '+esc(e.message)+'</b>'; }
    }));
  }

  // ---- vaart (charter): de schipper handelt de charters van vandaag af ----
  let pdCharters = null;
  const heeftCharter = () => heeftModule('vaart');
  const VAART_ST = { 'aangevraagd':'klaar om uit te varen', 'lopend':'op zee', 'afgerond':'afgerond' };
  async function laadVaart(){
    if (!heeftCharter()) return;
    try { pdCharters = (await API.call('/supplier/charter/overzicht', {})).charters; } catch(e){ pdCharters = []; }
    renderVaart();
  }
  function renderVaart(){
    const tabBtn = document.getElementById('tabVaart');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftCharter());
    const wrap = $('#vaartWrap');
    if (!wrap) return;
    if (!heeftCharter()){ wrap.innerHTML = ''; return; }
    if (!pdCharters){ wrap.innerHTML = '<div class="card">…</div>'; laadVaart(); return; }
    wrap.innerHTML = pdCharters.length ? pdCharters.map(c => {
      let knop = '';
      if (c.status === 'aangevraagd') knop =
        '<button class="abtn ghost" data-cvfoto="'+c.ref+'" data-fase="voor">'+T('pd.va.voor','Voor-foto')+' ('+c.fotosVoor+')</button> '+
        '<button class="abtn" data-cvst="'+c.ref+'" data-st="lopend">'+T('pd.va.uitvaren','Uitvaren')+'</button>';
      else if (c.status === 'lopend') knop =
        '<button class="abtn ghost" data-cvfoto="'+c.ref+'" data-fase="na">'+T('pd.va.na','Na-foto')+' ('+c.fotosNa+')</button> '+
        '<button class="abtn" data-cvst="'+c.ref+'" data-st="afgerond">'+T('pd.va.terug','Teruggeven')+'</button>';
      return '<div class="card">'+
        (c.sos && c.sos.length ? '<div class="s-17m9xzd"><b>SOS:</b> '+esc(c.sos[0].bericht)+
          (Number.isFinite(c.sos[0].lat)?' · <a class="s-10ddpjd" target="_blank" rel="noopener" href="geo:'+c.sos[0].lat+','+c.sos[0].lng+'?q='+c.sos[0].lat+','+c.sos[0].lng+'">'+T('pd.va.kaart','kaart')+'</a>':'')+
          ' <button class="abtn" data-cvsosok="'+c.ref+'" style="padding:0.15rem 0.7rem;">'+T('pd.va.sosok','Afgehandeld')+'</button></div>':'')+
        '<div class="k">'+esc(c.boot)+' · '+esc(c.type)+'</div>'+
        '<div class="s-ob87ho">'+esc(c.codename)+' · '+c.van+' → '+c.tot+' · '+(c.gasten?c.gasten+' '+T('pd.va.gasten','gasten')+' · ':'')+(c.metSkipper?''+T('pd.va.metskipper','met schipper'):T('pd.va.bareboat','bareboat'))+' · '+T('pd.va.st.'+c.status, VAART_ST[c.status]||c.status)+'</div>'+
        (c.teruggave ? '<div class="' + (c.teruggave.meerkosten>0 ? 's-15rg78c' : 's-1jfjxko') + '">'+(c.teruggave.meerkosten>0?T('pd.va.meer','Meerkosten')+' '+eur(c.teruggave.meerkosten):'✓ '+T('pd.va.geenmeer','geen meerkosten'))+'</div>':'')+
        (knop?'<div class="s-15zpg3n">'+knop+'</div>':'')+
        '</div>';
    }).join('') : '<div class="card s-1n4m4tb">'+T('pd.va.geen','Geen charters vandaag.')+'</div>';
    wrap.querySelectorAll('[data-cvst]').forEach(b => b.addEventListener('click', async () => {
      const body = { ref: b.dataset.cvst, status: b.dataset.st };
      if (b.dataset.st === 'lopend'){
        const uren = prompt(T('pd.va.qurenstart','Motorurenstand bij uitvaren?')); if (uren == null) return;
        body.urenStart = Number(uren); body.brandstofStart = Number(prompt(T('pd.va.qbrandstart','Brandstof bij uitvaren in achtsten (8 = vol)?'), '8'));
      } else if (b.dataset.st === 'afgerond'){
        const uren = prompt(T('pd.va.qureneind','Motorurenstand bij teruggave?')); if (uren == null) return;
        body.urenEind = Number(uren); body.brandstofEind = Number(prompt(T('pd.va.qbrandeind','Brandstof bij teruggave in achtsten (8 = vol)?'), '8'));
      }
      try { await API.call('/supplier/charter/status', body); toast(T('pd.va.ok','Bijgewerkt.')); await laadVaart(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-cvsosok]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/charter/sos-ok', { ref: b.dataset.cvsosok }); toast(T('pd.va.sosafg','SOS afgehandeld.')); await laadVaart(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-cvfoto]').forEach(b => b.addEventListener('click', () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.capture = 'environment';
      inp.onchange = () => { const file = inp.files[0]; if (!file) return; const r = new FileReader();
        r.onload = () => { const img = new Image(); img.onload = async () => {
          const cv = document.createElement('canvas'); const sc = Math.min(1, 1000 / Math.max(img.width, img.height));
          cv.width = img.width * sc; cv.height = img.height * sc; cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          try { await API.call('/supplier/charter/foto', { ref: b.dataset.cvfoto, fase: b.dataset.fase, foto: cv.toDataURL('image/jpeg', 0.7) });
            toast(T('pd.va.fotook','De staat is vastgelegd.')); await laadVaart(); } catch(e){ toast(e.message); } };
          img.src = r.result; };
        r.readAsDataURL(file); };
      inp.click();
    }));
  }

  // ---- autoverkoop op de PDA: proefritten inplannen/rijden en auto's afleveren ----
  let pdVerkoop = null;
  const heeftVerkoop = () => heeftModule('verkoop');
  async function laadVerkoop(){
    if (!heeftVerkoop()) return;
    try { pdVerkoop = await API.call('/supplier/verkoop/overzicht', {}); } catch(e){ pdVerkoop = { pda: [] }; }
    renderVerkoop();
  }
  function renderVerkoop(){
    const tabBtn = document.getElementById('tabVerkoop');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !(heeftVerkoop() && pdVerkoop && pdVerkoop.aan));
    const wrap = $('#verkoopWrap'); if (!wrap) return;
    if (!heeftVerkoop()){ wrap.innerHTML = ''; return; }
    if (!pdVerkoop){ wrap.innerHTML = '<div class="card">…</div>'; laadVerkoop(); return; }
    const lijst = pdVerkoop.pda || [];
/* de deals: koop of huur */
    wrap.innerHTML = lijst.length ? lijst.map(d => {
      const koop = d.soort === 'koop';
      const knop = koop
        ? '<button class="abtn" data-vkaf="'+d.ref+'">'+T('pd.vk.aflever','Afgeleverd')+'</button>'
        : '<button class="abtn" data-vkgereden="'+d.ref+'">'+T('pd.vk.gereden','Proefrit gereden')+'</button>';
      return '<div class="card"><div class="k">'+(koop?'':'')+esc(d.autoNaam)+'</div>'+
        '<div class="s-ob87ho">'+esc(d.codenaam)+' · '+(koop
          ? (T('pd.vk.aflevering','aflevering')+(d.concierge?' · '+T('pd.vk.concierge','concierge')+' '+esc(d.adres||''):' · '+T('pd.vk.ophalen','ophalen'))+' · '+eur(d.prijs||0))
          : (T('pd.vk.proefrit','proefrit')+(d.moment?' · '+esc(d.moment):'')))+'</div>'+
        '<div class="h-mt60">'+knop+'</div></div>';
    }).join('') : '<div class="card s-1n4m4tb">'+T('pd.vk.geen','Niets in te plannen of af te leveren.')+'</div>';
    wrap.querySelectorAll('[data-vkgereden]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/verkoop/deal', { ref:b.dataset.vkgereden, actie:'gereden' }); toast(T('pd.vk.ok','Bijgewerkt.')); await laadVerkoop(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-vkaf]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/verkoop/deal', { ref:b.dataset.vkaf, actie:'afgeleverd' }); toast(''+T('pd.vk.afgeleverd','Afgeleverd.')); await laadVerkoop(); } catch(e){ toast(e.message); }
    }));
  }

  /* ---- PDA beveiliging: mijn dienst, inklokken, rondes, incidenten, SOS ---- */
  let pdBev = null;
  const heeftBeveiliging = () => heeftModule('beveiliging');
  function bevPos(cb){ // GPS met korte time-out en veilige terugval
    let klaar = false; const fire = (lat, lng) => { if (klaar) return; klaar = true; cb(lat, lng); };
    if (navigator.geolocation){
      navigator.geolocation.getCurrentPosition(p => fire(p.coords.latitude, p.coords.longitude), () => fire(undefined, undefined), { timeout: 2500 });
      setTimeout(() => fire(undefined, undefined), 3000);
    } else fire(undefined, undefined);
  }
  async function laadBevPda(){
    if (!heeftBeveiliging()) return;
    try { pdBev = await API.call('/supplier/beveiliging/pda/diensten', {}); } catch(e){ pdBev = { diensten: [], ronde: null }; }
    renderBevPda();
  }
  function renderBevPda(){
    const tabBtn = document.getElementById('tabBevPda');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !heeftBeveiliging());
    const wrap = $('#bevPdaWrap'); if (!wrap) return;
    if (!heeftBeveiliging()){ wrap.innerHTML = ''; return; }
    if (!pdBev){ wrap.innerHTML = '<div class="card">…</div>'; laadBevPda(); return; }
    const ds = pdBev.diensten || [];
    let h = '';
    // 1) SOS-noodknop, altijd bovenaan
    h += '<button class="abtn" id="bevSosBtn" style="width:100%;background:var(--rood);color:#fff;font-size:1rem;padding:0.8rem;margin-bottom:0.75rem;">'+T('pd.bev.sos','SOS · noodknop')+'</button>';
    // 2) lopende ronde
    if (pdBev.ronde){
      const r = pdBev.ronde;
      h += '<div class="card"><div class="k">'+T('pd.bev.ronde','Patrouilleronde')+' · '+esc(r.post)+'</div>'+
        '<div class="s-1d6gusx">'+(r.checkpoints.length? r.checkpoints.map(c=>'✓ '+esc(c.naam)).join(' · ') : T('pd.bev.nogcp','Nog geen checkpoints.'))+'</div>'+
        '<div class="s-1fa4ugf"><input id="bevCpNaam" placeholder="'+T('pd.bev.cpnaam','checkpoint')+'" class="s-jwsivx">'+
        '<button class="abtn" id="bevCpAdd">'+T('pd.bev.cpadd','Checkpoint')+'</button>'+
        '<button class="abtn ghost" id="bevRondeKlaar">'+T('pd.bev.rondeklaar','Ronde klaar')+'</button></div></div>';
    }
    // 3) mijn diensten
    h += '<div class="card"><div class="k">'+T('pd.bev.diensten','Mijn diensten')+'</div>';
    h += ds.length ? ds.map(d => {
      const ingeklokt = d.status === 'ingeklokt';
      return '<div class="task"><span class="ic">'+(ingeklokt?'':'')+'</span><div class="t"><b>'+esc(d.post)+'</b><span>'+esc(d.datum)+' · '+esc(d.shift)+(d.klant?' · '+esc(d.klant):'')+'</span></div>'+
        (d.status==='afgerond' ? '<span class="s-9uxsi">'+T('pd.bev.klaar','afgerond')+'</span>'
          : ingeklokt ? '<button class="abtn ghost" data-bevuit="'+d.id+'">'+T('pd.bev.uit','Uitklokken')+'</button>'
          : '<button class="abtn" data-bevin="'+d.id+'">'+T('pd.bev.in','Inklokken')+'</button>')+'</div>'+
        (ingeklokt && !pdBev.ronde ? '<div class="s-pztvuq"><button class="abtn ghost" data-bevronde="'+d.postId+'" style="font-size:0.7rem;">'+T('pd.bev.startronde','Start ronde')+'</button></div>' : '');
    }).join('') : '<div class="s-1psyt9s">'+T('pd.bev.geendienst','Geen diensten ingepland.')+'</div>';
    h += '</div>';
    // 4) incident melden
    h += '<div class="card"><div class="k">'+T('pd.bev.incident','Incident melden')+'</div>'+
      '<input id="bevIncSoort" placeholder="'+T('pd.bev.incsoort','soort (bijv. inbraakpoging)')+'" class="s-1j5abie">'+
      '<select id="bevIncErnst" class="s-1j5abie"><option value="laag">'+T('pd.bev.laag','laag')+'</option><option value="midden" selected>'+T('pd.bev.midden','midden')+'</option><option value="hoog">'+T('pd.bev.hoog','hoog')+'</option><option value="kritiek">'+T('pd.bev.kritiek','kritiek')+'</option></select>'+
      '<textarea id="bevIncTekst" placeholder="'+T('pd.bev.inctekst','wat is er gebeurd?')+'" class="s-11jens2"></textarea>'+
      '<button class="abtn" id="bevIncSend" style="width:100%;">'+T('pd.bev.incsend','Melden')+'</button></div>';
    wrap.innerHTML = h;
    // bindingen
    const bind = (id, fn) => { const e2 = document.getElementById(id); if (e2) e2.addEventListener('click', fn); };
    bind('bevSosBtn', () => { if (!confirm(T('pd.bev.sosbev','SOS versturen? Het team en RTG-kantoor worden direct gealarmeerd.'))) return;
      bevPos(async (lat, lng) => { try { await API.call('/supplier/beveiliging/pda/sos', { lat, lng }); toast(''+T('pd.bev.sosok','SOS verstuurd. Bijstand onderweg.')); } catch(e){ toast(e.message); } }); });
    wrap.querySelectorAll('[data-bevin]').forEach(b => b.addEventListener('click', () => {
      bevPos(async (lat, lng) => { try { await API.call('/supplier/beveiliging/pda/inklok', { id:b.dataset.bevin, lat, lng }); toast(''+T('pd.bev.inok','Ingeklokt op post.')); await laadBevPda(); } catch(e){ toast(e.message); } });
    }));
    wrap.querySelectorAll('[data-bevuit]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/pda/uitklok', { id:b.dataset.bevuit }); toast(T('pd.bev.uitok','Uitgeklokt.')); await laadBevPda(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-bevronde]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/beveiliging/pda/ronde/start', { postId:b.dataset.bevronde }); await laadBevPda(); } catch(e){ toast(e.message); }
    }));
    bind('bevCpAdd', () => { const naam = ($('#bevCpNaam')||{}).value || '';
      bevPos(async (lat, lng) => { try { await API.call('/supplier/beveiliging/pda/ronde/checkpoint', { id: pdBev.ronde.id, naam, lat, lng }); await laadBevPda(); } catch(e){ toast(e.message); } }); });
    bind('bevRondeKlaar', async () => { try { await API.call('/supplier/beveiliging/pda/ronde/klaar', { id: pdBev.ronde.id }); toast(T('pd.bev.rondeok','Ronde afgerond.')); await laadBevPda(); } catch(e){ toast(e.message); } });
    bind('bevIncSend', () => {
      const tekst = ($('#bevIncTekst')||{}).value || '';
      if (!tekst.trim()) { toast(T('pd.bev.incleeg','Beschrijf het incident.')); return; }
      const soort = ($('#bevIncSoort')||{}).value || '';
      const ernst = ($('#bevIncErnst')||{}).value || 'midden';
      const post = ds[0] ? ds[0].post : '';
      const postId = ds.find(d => d.status==='ingeklokt') ? ds.find(d => d.status==='ingeklokt').postId : (ds[0]||{}).postId;
      bevPos(async (lat, lng) => { try { await API.call('/supplier/beveiliging/pda/incident', { soort, ernst, tekst, post, postId, lat, lng }); toast(''+T('pd.bev.incok','Incident gemeld.')); await laadBevPda(); } catch(e){ toast(e.message); } });
    });
  }

  function renderTeam(){
    const team = state.team || [];
    const act = (state.activity || []).slice(0, 10);
    const staff = (state.staff || []).filter(m => m.id !== me.staffId);
/* het team van vandaag */
    $('#teamWrap').innerHTML =
      (staff.length ? '<div class="card"><div class="k" style="display:flex;justify-content:space-between;align-items:center;">'+T('pd.buzzh','Collega oproepen')+'<span class="s-1x93582"><button class="abtn" id="teamCall" style="font-size:0.66rem;">'+T('pd.teamcall','Teamcall')+'</button><button class="abtn ghost" id="buzzAll" style="font-size:0.66rem;">'+T('pd.buzzall','Iedereen')+'</button></span></div>'+
        staff.map(m=>{
          const in2 = !!(state.klok && (state.klok.binnen||[]).includes(m.name));
          return '<div class="task"><span class="ic">'+(m.role==='manager'?'':'')+'</span><div class="t"><b>'+esc(m.name)+'</b><span>'+(m.role==='manager'?'Manager':T('pd.staff','Medewerker'))+(in2?' ·  '+T('pd.ingeklokt','ingeklokt'):'')+'</span></div>'+
            (in2?'<button class="abtn" data-belm="'+m.id+'" data-naam="'+esc(m.name)+'"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3.5c-1 0-1.8.8-1.8 1.8 0 7.2 5.8 13 13 13 1 0 1.8-.8 1.8-1.8v-2.2c0-.8-.6-1.5-1.4-1.7l-2-.4c-.7-.2-1.4.1-1.8.7l-.4.8c-2-1-3.6-2.6-4.6-4.6l.8-.4c.6-.4.9-1.1.7-1.8l-.4-2C9.3 4.1 8.6 3.5 7.8 3.5z"/></svg></button>':'')+
            '<button class="abtn ghost cc-dmknop ds-collegachat-badge" data-dmm="'+m.id+'" data-naam="'+esc(m.name)+'"><i class="cc-badge" data-dmbadge="'+m.id+'" hidden></i></button>'+
            '<button class="abtn ghost" data-buzz="'+m.id+'">'+T('pd.buzz','Tril')+'</button></div>';
        }).join('')+'</div>' : '')+
      '<div class="card"><div class="k">'+T('pd.chat','Teamchat')+'</div><div class="chat">'+
      (team.length ? team.map(m=>'<div class="msg '+(m.who===me.name?'me':'other')+'"><span class="who">'+esc(m.who)+'</span>'+
        esc(m.text)+'</div>').join('') : '<div class="s-7a7ief">'+T('pd.nochat','Nog geen berichten.')+'</div>')+
      '</div><div class="compose"><input id="tmMsg" placeholder="'+T('pd.msgph','Bericht aan het team')+'"><button id="tmSend">'+T('pd.send','Stuur')+'</button></div></div>'+
      '<div class="card"><div class="k">'+T('pd.activity','Wie deed wat')+'</div>'+
      (act.length ? act.map(e=>'<div class="act"><b>'+esc(e.who)+'</b><span>'+esc(e.text)+'</span><time>'+timeAgo(e.at)+'</time></div>').join('') : '<div class="s-gv2ws1">'+T('pd.noact','Nog geen activiteit.')+'</div>')+'</div>'+
      // Aparte ruimte: het personeelsnetwerk met andere zaken (met toestemming).
      '<div class="card"><div class="k">'+T('pd.net','Netwerk met andere zaken')+'</div>'+
      '<div class="s-1hi0vlo">'+T('pd.net.sub','Aparte ruimte. Alleen zaken die uw manager heeft verbonden.')+'</div>'+
      (netwerk.length ? netwerk.map(v => {
        if (v.status==='akkoord') return '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(v.naam)+'</b><span>'+T('pd.net.open','tik om te chatten')+'</span></div><button class="abtn ghost" data-netopen="'+v.code+'"></button></div>';
        if (v.inkomend) return '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(v.naam)+'</b><span>'+T('pd.net.inc','wil verbinden')+'</span></div>'+(me.role==='manager'?'<button class="abtn" data-netja="'+v.code+'">'+T('pd.accept','Akkoord')+'</button>':'<span class="s-14zm4p4">'+T('pd.net.mgr','manager beslist')+'</span>')+'</div>';
        return '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(v.naam)+'</b><span>'+T('pd.net.wait','wacht op akkoord')+'</span></div></div>';
      }).join('') : '<div class="s-7a7ief">'+T('pd.net.none','Nog geen verbindingen.')+'</div>')+
      (me.role==='manager' ? '<div class="compose h-mt50"><input id="netCode" placeholder="'+T('pd.net.code','Bedrijfscode')+'" style="text-transform:uppercase;"><button id="netAdd">'+T('pd.net.connect','Verbind')+'</button></div>' : '')+
      '<div id="netChat"></div></div>';
    const send = async () => {
      const inp = $('#tmMsg'); const text = (inp.value||'').trim(); if (!text) return;
      inp.value = '';
      try { await API.call('/supplier/team/message', { text }); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    };
    $('#tmSend').addEventListener('click', send);
    $('#tmMsg').addEventListener('keydown', e => { if (e.key==='Enter') send(); });
    const tc = document.getElementById('teamCall'); if (tc) tc.addEventListener('click', () => window.TeamCall && TeamCall.groep());
    const ba = document.getElementById('buzzAll'); if (ba) ba.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/team/buzz', { all: true }); toast(''+T('pd.allbuzzed','Hele team opgeroepen')+'.'); }
      catch(e){ toast(e.message); }
    });
    document.querySelectorAll('[data-belm]').forEach(b => b.addEventListener('click', () => window.TeamCall && TeamCall.bel(parseInt(b.dataset.belm, 10), b.dataset.naam)));
    document.querySelectorAll('[data-dmm]').forEach(b => b.addEventListener('click', () => window.CollegaChat && CollegaChat.open(parseInt(b.dataset.dmm, 10), b.dataset.naam)));
    if (window.CollegaChat) CollegaChat.badges();
    document.querySelectorAll('[data-buzz]').forEach(b => b.addEventListener('click', async () => {
      try { const d = await API.call('/supplier/team/buzz', { staffId: Number(b.dataset.buzz) });
        toast(d.reached === false ? d.name+' '+T('pd.buzzoff','heeft de app nu niet open.') : ''+d.name+' '+T('pd.buzzed','wordt opgeroepen.')); }
      catch(e){ toast(e.message); }
    }));
    // personeelsnetwerk: verbinden, goedkeuren en chatten in de aparte ruimte
    const na = document.getElementById('netAdd');
    if (na) na.addEventListener('click', async () => {
      const c = (document.getElementById('netCode').value||'').trim().toUpperCase(); if (!c) return;
      try { const d = await API.call('/supplier/net/verzoek', { code:c }); toast(d.status==='akkoord'?T('pd.net.linked','Verbonden.'):T('pd.net.sent','Verzoek verstuurd.')); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    });
    document.querySelectorAll('[data-netja]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/net/beslis', { code:b.dataset.netja, actie:'akkoord' }); toast(T('pd.net.linked','Verbonden.')); await refresh(); openTab('team'); } catch(e){ toast(e.message); }
    }));
    document.querySelectorAll('[data-netopen]').forEach(b => b.addEventListener('click', async () => {
      netOpen = b.dataset.netopen;
      try { netBerichten = (await API.call('/supplier/net/gesprek', { code:netOpen })).berichten || []; } catch(e){ netBerichten = []; }
      renderNetChat();
    }));
    renderNetChat();
  }
  let netOpen = null, netBerichten = [];
  function renderNetChat(){
    const box = document.getElementById('netChat'); if (!box) return;
    if (!netOpen){ box.innerHTML = ''; return; }
    const naam = (netwerk.find(v => v.code === netOpen) || {}).naam || netOpen;
    box.innerHTML = '<div class="k h-mt70">'+esc(naam)+'</div><div class="chat">'+
      (netBerichten.length ? netBerichten.map(m => '<div class="msg '+(m.code===code?'me':'other')+'"><span class="who">'+esc(m.naam+' · '+m.door)+'</span>'+esc(m.tekst)+'</div>').join('')
        : '<div class="s-7a7ief">'+T('pd.net.nomsg','Nog geen berichten.')+'</div>')+
      '</div><div class="compose"><input id="netMsg" placeholder="'+T('pd.net.msgph','Bericht')+'"><button id="netSend">'+T('pd.send','Stuur')+'</button></div>';
    const doSend = async () => {
      const i = document.getElementById('netMsg'); const t = (i.value||'').trim(); if (!t) return; i.value = '';
      try { await API.call('/supplier/net/bericht', { code:netOpen, tekst:t }); netBerichten = (await API.call('/supplier/net/gesprek', { code:netOpen })).berichten || []; renderNetChat(); } catch(e){ toast(e.message); }
    };
    document.getElementById('netSend').addEventListener('click', doSend);
    document.getElementById('netMsg').addEventListener('keydown', e => { if (e.key==='Enter') doSend(); });
  }

  // opgeroepen worden: trilscherm
  function showBuzz(from){
    if (navigator.vibrate) navigator.vibrate([300,120,300,120,600]);
    let el = document.getElementById('buzzOverlay');
    if (!el){
      el = document.createElement('div');
      el.id = 'buzzOverlay';
      document.getElementById('shell').appendChild(el);
      el.addEventListener('click', () => el.classList.remove('on'));
    }
    el.innerHTML = '<div class="bz"><div class="bz-ic"></div><b>'+esc(from)+'</b><span>'+T('pd.buzzcalls','roept u op')+'</span><i>'+T('pd.buzzclose','Tik om te bevestigen')+'</i></div>';
    el.classList.add('on');
/* het alarm: trillen en tonen */
    setTimeout(() => el.classList.remove('on'), 8000);
  }

  function showAlarm(d){
    if (navigator.vibrate) navigator.vibrate([500,150,500,150,800]);
    let el = document.getElementById('alarmOverlay');
    if (!el){
      el = document.createElement('div');
      el.id = 'alarmOverlay';
      document.getElementById('shell').appendChild(el);
      el.addEventListener('click', () => el.classList.remove('on'));
    }
    const locTxt = d.loc ? (d.label ? d.label + ' · ' : '') + d.loc.lat.toFixed(4) + ', ' + d.loc.lng.toFixed(4) : T('pd.noloc','locatie onbekend');
    el.innerHTML = '<div class="bz"><div class="bz-ic"></div><b>'+esc(d.from)+'</b><span>'+(d.note?esc(d.note):T('pd.needs','heeft direct assistentie nodig'))+'</span>'+
      '<span class="s-w1gbnz">'+esc(locTxt)+'</span><i>'+T('pd.buzzclose','Tik om te bevestigen')+'</i></div>';
    el.classList.add('on');
  }

  // SOS en EHBO-alarm: locatie meesturen als die er is, direct het hele bedrijf
  // alarmeren. Een noodknop mag nooit blijven hangen: als de locatievraag niet
  // (op tijd) beantwoord wordt, gaat het alarm zonder locatie de deur uit.
  async function sendSOS(note, melding){
    let klaar = false;
    const fire = async (lat, lng) => {
      if (klaar) return;
      klaar = true;
      try { await API.call('/supplier/security', { lat, lng, note: note || '' }); toast(melding || (''+T('pd.sossent','Noodoproep verstuurd. Het team en RTG zijn gealarmeerd.'))); }
      catch(e){ toast(e.message); }
    };
    if (navigator.geolocation){
      navigator.geolocation.getCurrentPosition(
        pos => fire(pos.coords.latitude, pos.coords.longitude),
        () => fire(undefined, undefined),
        { timeout: 2500 }
      );
      setTimeout(() => fire(undefined, undefined), 3200);
    } else fire(undefined, undefined);
  }

  /* ---------- de zorgbalie: de behandelaar-agenda (spa of kliniek) ----------
     Alleen zaken die als zorgaanbieder gekoppeld zijn (bijv. Zenith, Clara)
     krijgen deze tab; de agenda toont per behandelaar wie er komt, met de
     zorgcontext (allergenen, intake) die het lid met toestemming deelt. */
  let zbData = null, zbDatum = null, zbGemist = null, zbMeet = null, zbInvoer = {};
  async function laadZorgbalie(){
    if (!API.token) return;
    try { zbData = await API.call('/supplier/care/agenda', zbDatum ? { datum: zbDatum } : {}); }
    catch(e){ zbData = null; }
    try { zbGemist = zbData ? await API.call('/supplier/care/gemist', {}) : null; } catch(e){ zbGemist = null; }
    renderZorgbalie();
  }
  function renderZorgbalie(){
    const tabBtn = document.getElementById('tabZorgbalie');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !zbData);
    const wrap = $('#zorgbalieWrap');
    if (!wrap) return;
    if (!zbData){ wrap.innerHTML = ''; return; }
    const dagen = [];
    for (let i = 0; i < 7; i++){
      const dt = new Date(Date.now() + i * 86400000).toISOString().slice(0, 10);
      const aan = dt === zbData.datum;
      dagen.push('<button class="abtn ghost" data-zbdag="'+dt+'" style="padding:0.4rem 0.7rem;'+(aan?'border-color:var(--gold);color:var(--rtg-leesgoud,var(--gold));':'')+'"'+(aan?' aria-current="date"':'')+'>'+
        (i===0 ? T('pd.zb.vandaag','vandaag') : dt.slice(8)+'/'+dt.slice(5,7))+'</button>');
    }
    const perBehandelaar = (zbData.behandelaars || []).map(b => {
      const eigen = (zbData.afspraken || []).filter(a => a.behandelaarId === b.id);
      return '<div class="card"><div class="k">'+esc(b.naam)+' · '+esc(b.functie)+'</div>'+
        (eigen.length ? eigen.map(a =>
          '<div class="task"><span class="ic">'+(a.soort==='medisch'?'':'')+'</span><div class="t">'+
            '<b class="s-167v99s">'+esc(a.tijd)+' · '+esc(a.behandelingNaam)+'</b>'+
            '<span>'+T('pd.zb.gast','Gast')+': '+esc(a.codenaam || '')+' · '+a.duurMin+' min · '+eur(a.prijs)+'</span>'+
            (a.zorg ? '<span class="s-12agxa1">'+esc(pkZorg(a.zorg))+'</span>' : '')+
            (a.intake ? '<span class="s-12agxa1">'+esc(a.intake)+'</span>' : '')+
          '</div>'+
          (a.status === 'afgerond' ? '<span class="pill g">'+T('pd.zb.klaar','Afgerond')+'</span>'
            : a.status === 'nietVerschenen' ? '<span class="pill">'+T('pd.zb.gemist','Niet verschenen')+'</span>'
            : zbData.datum > new Date().toISOString().slice(0, 10) ? '' : '<button class="abtn" data-zbklaar="'+esc(a.ref)+'">'+T('pd.zb.afronden','Afronden')+'</button>')+
          '</div>'+zbExtra(a)).join('')
        : '<div class="s-121iqeb">'+T('pd.zb.leeg','Geen afspraken op deze dag.')+'</div>')+
      '</div>';
    }).join('');
    wrap.innerHTML = '<div class="card"><div class="k">'+esc(zbData.aanbieder || '')+'</div>'+
      '<div class="row s-171yguq">'+dagen.join('')+'</div></div>' + perBehandelaar + zbGeldKaart() + zbGemistKaart();
    koppelZbExtra(wrap);
    koppelZbGeld(wrap);
    wrap.querySelectorAll('[data-zbdag]').forEach(b => b.addEventListener('click', () => { zbDatum = b.dataset.zbdag; laadZorgbalie(); }));
    wrap.querySelectorAll('[data-zbklaar]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/care/afronden', { ref: b.dataset.zbklaar }); toast(T('pd.zb.klaar','Afgerond') + ' '); laadZorgbalie(); }
      catch(e){ toast(e.message); }
    }));
  }
  /* Onder een afspraak die er al is (vandaag of eerder): niet verschenen, en een
     meting vastleggen als het lid dat aan deze aanbieder heeft toegestaan. */
  const zbExtra = a => zbNu(a) + zbTerug(a);
  function zbNu(a){
    if (zbData.datum > new Date().toISOString().slice(0, 10) || a.status === 'nietVerschenen') return '';
    const weg = a.status === 'afgerond' ? '' : '<button class="abtn ghost" data-zbweg="'+esc(a.ref)+'">'+T('pd.zb.weg','Niet verschenen')+'</button>';
    if (!a.vastleggen) return weg ? '<div class="row s-171yguq">'+weg+'</div>' : '';
    if (zbMeet !== a.ref) return '<div class="row s-171yguq">'+weg+'<button class="abtn ghost" data-zbmeet="'+esc(a.ref)+'">'+T('pd.zb.meting','Meting vastleggen')+'</button></div>';
    return '<form class="row s-171yguq" data-zbform="'+esc(a.ref)+'">'+
      '<select name="onderwerp" class="vlin h-flex1" aria-label="'+T('pd.zb.wat','Wat u meet')+'">'+(zbData.metingen || []).map(m =>
        '<option value="'+esc(m.id)+'"'+(m.id === (zbInvoer.onderwerp || 'gewicht') ? ' selected' : '')+'>'+esc(m.label)+' ('+esc(m.eenheid)+')</option>').join('')+'</select>'+
      '<input name="waarde" class="vlin h-flex1" inputmode="decimal" autocomplete="off" required value="'+esc(zbInvoer.waarde || '')+'" aria-label="'+T('pd.zb.waarde','Waarde')+'" placeholder="'+T('pd.zb.waarde','Waarde')+'">'+
      '<button class="abtn">'+T('pd.zb.vastleg','Leg vast')+'</button></form>';
  }
  function zbGemistKaart(){
    if (!zbGemist || !zbGemist.aantal) return '';
    return '<div class="card"><div class="k">'+T('pd.zb.gemistkop','Niet verschenen')+' · '+zbGemist.aantal+'</div>'+
      zbGemist.gemist.map(g => '<div class="task"><div class="t"><b class="s-167v99s">'+esc(g.datum)+' · '+esc(g.tijd)+'</b><span>'+esc(g.codenaam || '')+' · '+esc(g.behandelingNaam)+'</span></div></div>').join('')+
      '<div class="s-121iqeb">'+esc(zbGemist.grens)+'</div></div>';
  }
  function koppelZbExtra(wrap){
    wrap.querySelectorAll('[data-zbweg]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/care/nietverschenen', { ref: b.dataset.zbweg }); toast(T('pd.zb.genoteerd','Genoteerd in uw eigen agenda.')); laadZorgbalie(); }
      catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-zbmeet]').forEach(b => b.addEventListener('click', () => { zbMeet = b.dataset.zbmeet; zbInvoer = {}; renderZorgbalie(); }));
    // een live verversing tekent opnieuw; wat er staat blijft staan
    wrap.querySelectorAll('[data-zbform]').forEach(f => f.addEventListener('input', () => {
      zbInvoer = { onderwerp: f.elements.onderwerp.value, waarde: f.elements.waarde.value };
    }));
    wrap.querySelectorAll('[data-zbform]').forEach(f => f.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await API.call('/supplier/care/vastleggen', { ref: f.dataset.zbform, onderwerp: f.elements.onderwerp.value,
          waarde: String(f.elements.waarde.value).trim().replace(',', '.') });
        zbMeet = null; zbInvoer = {}; toast(T('pd.zb.vast','Vastgelegd. Het lid krijgt bericht.')); laadZorgbalie();
      } catch(err){ toast(err.message); }
    }));
  }
  /* ---------- annuleren en terugbetalen op de zorgbalie ----------
     De regels staan in server/kern/care/annuleren.js. Het is geld van de zaak:
     alleen de manager ziet de knoppen, en de server controleert dat ook. */
  let zbUren = null;
  const zbTerug = a => !zbData.magGeld ? '' : '<div class="row s-171yguq"><button class="abtn ghost" data-zbterug="'+esc(a.ref)+'" data-zbloopt="'+(a.status === 'geboekt' ? 1 : '')+'">'+
    (a.status === 'geboekt' ? T('pd.zb.annul','Annuleer en betaal terug') : T('pd.zb.terug','Betaal terug'))+'</button></div>';
  function zbGeldKaart(){
    const n = zbData.annuleerUren, stand = { betaald: T('pd.zb.tbetaald','terugbetaald'),
      open: T('pd.zb.topen','staat nog open: vul uw saldo aan, dan gaat het vanzelf'), geen: T('pd.zb.tgeen','te laat geannuleerd, niets terug') };
    return '<div class="card"><div class="k">'+T('pd.zb.geldkop','Annuleren en terugbetalen')+'</div>'+
      '<div class="s-121iqeb">'+T('pd.zb.gelduitleg','Annuleert een gast op tijd, dan gaat het volledige bedrag vanzelf terug uit uw RTG Pay-saldo. Annuleert u zelf, dan altijd.')+'</div>'+
      (zbData.magGeld ? '<form class="row s-171yguq" id="zbTermijn"><input name="uren" class="vlin h-flex1" type="number" min="0" max="168" step="1" inputmode="numeric" required value="'+esc(String(zbUren == null ? n : zbUren))+'" aria-label="'+T('pd.zb.uren','Uren van tevoren met geld terug')+'"><button class="abtn">'+T('pd.zb.urenzet','Sla termijn op')+'</button></form>' : '')+
      '<div class="s-121iqeb">'+T('pd.zb.urennu','Nu: geld terug tot')+' '+n+' '+T('pd.zb.urennu2','uur van tevoren. Een nieuwe termijn geldt alleen voor nieuwe boekingen.')+'</div>'+
      (zbData.terug || []).map(t => '<div class="task"><div class="t"><b class="s-167v99s">'+esc(t.datum)+' · '+esc(t.tijd)+' · '+eur(t.centen / 100)+'</b><span>'+esc(t.codenaam || '')+' · '+stand[t.status]+'</span></div>'+
        (t.status === 'geen' && zbData.magGeld ? '<button class="abtn ghost" data-zbterug="'+esc(t.ref)+'">'+T('pd.zb.terug','Betaal terug')+'</button>' : '')+'</div>').join('')+'</div>';
  }
  function koppelZbGeld(wrap){
    wrap.querySelectorAll('[data-zbterug]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(b.dataset.zbloopt ? T('pd.zb.vraag1','Deze afspraak annuleren? De gast krijgt alles terug uit uw saldo.') : T('pd.zb.vraag2','Het volledige bedrag terugbetalen uit uw saldo?'))) return;
      b.disabled = true;
      try {
        const r = await API.call('/supplier/care/terugbetaal', { ref: b.dataset.zbterug }), t = r.teruggave;
        toast(!t ? T('pd.zb.isweg','Geannuleerd.') : t.status === 'betaald' ? T('pd.zb.isterug','Terugbetaald aan de gast.') : T('pd.zb.wacht','Uw saldo is te laag. Vul het aan; daarna gaat het vanzelf.'));
      } catch(e){ toast(e.message); }
      laadZorgbalie();
    }));
    const f = wrap.querySelector('#zbTermijn');
    if (!f) return;
    f.addEventListener('input', () => { zbUren = f.elements.uren.value; }); // een live verversing wist niet wat u typt
    f.addEventListener('submit', async e => {
      e.preventDefault();
      try { await API.call('/supplier/care/termijn', { uren: Number(f.elements.uren.value) }); zbUren = null; toast(T('pd.zb.urenklaar','Opgeslagen voor nieuwe boekingen.')); laadZorgbalie(); }
      catch(err){ toast(err.message); }
    });
  }
/* de meldkamer: korps, medische receptie en eerste hulp */
  /* ---------- de meldkamer op de PDA: het korps in de binnenzak ----------
     Voor de hulpdiensten (politie, brandweer, ambulance, special forces) de
     open meldingen met de veld-knoppen (ter plaatse, afronden); voor de
     zorg-zaken de medische receptie en de eerste hulp. De tab verschijnt
     alleen als de zaak een korps of zorg-zaak is. */
  let mkHulp = null, mkZorg = null, mkKeten = null, mkKanaal = 'keten', mkGesprek = null;
  async function laadMeldkamerPda(){
    if (!API.token) return;
    try { mkHulp = await API.call('/supplier/hulp/overzicht'); } catch(e){ mkHulp = null; }
    try { mkZorg = await API.call('/supplier/zorg/overzicht'); } catch(e){ mkZorg = null; }
    try { mkKeten = await API.call('/supplier/keten/status'); } catch(e){ mkKeten = null; }
    if (mkKeten && (mkKeten.kanalen || []).length){
      if (!mkKeten.kanalen.some(k => k.id === mkKanaal)) mkKanaal = mkKeten.kanalen[0].id;
      try { mkGesprek = await API.call('/supplier/keten/gesprek', { kanaal: mkKanaal }); } catch(e){ mkGesprek = null; }
    } else mkGesprek = null;
    renderMeldkamerPda();
  }
  function renderMeldkamerPda(){
    const tabBtn = document.getElementById('tabMeldkamer');
    if (tabBtn) tabBtn.classList.toggle('h-weg', !(mkHulp || mkZorg));
    const wrap = $('#meldkamerWrap');
    if (!wrap) return;
    if (!mkHulp && !mkZorg){ wrap.innerHTML = ''; return; }
    let html = '';
    if (mkHulp){
      const open = [...(mkHulp.bijstand || []), ...(mkHulp.meldingen || []).filter(m => m.status !== 'afgerond')];
      html += '<div class="card"><div class="k">'+esc(mkHulp.korps.naam)+' · '+(mkHulp.open || 0)+' '+T('pd.mk.open','open')+'</div>'+
        (open.length ? open.map(m =>
          '<div class="task"><span class="ic">'+(m.prio === 1 ? '' : m.prio === 2 ? '' : '')+'</span><div class="t"><b>'+esc(m.tekst)+'</b>'+
          '<span>'+(m.plek ? esc(m.plek)+' · ' : '')+esc(m.status)+'</span></div>'+
          '<button class="abtn ghost" data-mkst="ter-plaatse" data-mkm="'+m.id+'">'+T('pd.mk.tp','Ter plaatse')+'</button>'+
          '<button class="abtn" data-mkst="afgerond" data-mkm="'+m.id+'">'+T('pd.mk.af','Rond af')+'</button></div>').join('')
        : '<div class="s-7a7ief">'+T('pd.mk.rustig','Geen open meldingen; rustig op het bord.')+'</div>')+
        '<div class="s-1h98ifv">'+(mkHulp.eenheden || []).map(e => e.naam+' ('+e.status+')').join(' · ')+'</div></div>';
    }
    if (mkZorg && mkZorg.receptie){
      html += '<div class="card"><div class="k">'+T('pd.mk.receptie','Medische receptie')+'</div>'+
        (mkZorg.receptie.length ? mkZorg.receptie.map(p =>
          '<div class="task"><span class="ic"></span><div class="t"><b>'+esc(p.aanduiding)+'</b><span>'+esc(p.status)+(p.kamer ? ' ('+esc(p.kamer)+')' : '')+'</span></div>'+
          (p.status === 'wacht' ? '<button class="abtn" data-mkroep="'+p.id+'">'+T('pd.mk.roep','Roep op')+'</button>' : '')+
          '<button class="abtn ghost" data-mkpk="'+p.id+'">'+T('pd.mk.klaar','Klaar')+'</button></div>').join('')
        : '<div class="s-7a7ief">'+T('pd.mk.wkleeg','De wachtkamer is leeg.')+'</div>')+'</div>';
    }
    if (mkZorg && mkZorg.seh){
      html += '<div class="card"><div class="k">'+T('pd.mk.seh','Eerste hulp')+' · '+mkZorg.seh.length+' '+T('pd.mk.inrij','in de rij')+'</div>'+
        mkZorg.seh.slice(0, 6).map(p => '<div class="task"><span class="ic">'+({rood:'',oranje:'',geel:'',groen:'',blauw:''}[p.triage]||'')+'</span><div class="t"><b>'+esc(p.klacht)+'</b><span>'+esc(p.status)+' · via '+esc(p.via)+'</span></div></div>').join('')+'</div>';
    }
    // de ketenchat: het gedeelde kanaal en de eigen besloten groepen
/* de ketenchat tussen zaken */
    if (mkKeten && (mkKeten.kanalen || []).length){
      html += '<div class="card"><div class="k">'+T('pd.mk.keten','Ketenchat')+'</div>'+
        '<div class="row s-171yguq">'+mkKeten.kanalen.map(k =>
          '<button class="abtn '+(k.id===mkKanaal?'':'ghost')+'" data-mkkan="'+k.id+'"'+(k.id===mkKanaal?' aria-current="true"':'')+'>'+esc(k.naam)+'</button>').join('')+'</div>'+
        '<div class="chat h-mt40">'+((mkGesprek && mkGesprek.berichten) || []).slice(-15).map(m =>
          '<div class="msg other"><span class="who">'+esc(m.van)+' · '+esc(m.korpsNaam || m.korps)+'</span>'+esc(m.tekst)+'</div>').join('')+'</div>'+
        (mkGesprek && mkGesprek.magSchrijven === false
          ? '<div class="s-c42gpt">'+T('pd.mk.meekijk','U kijkt mee als meldkamer; alleen de leden schrijven.')+'</div>'
          : '<div class="compose h-mt40"><input id="mkMsg" placeholder="'+T('pd.mk.msg','Bericht aan de keten')+'" maxlength="500"><button id="mkSend">'+T('pd.send','Stuur')+'</button></div>')+
        '</div>';
    }
    wrap.innerHTML = html;
    wrap.querySelectorAll('[data-mkkan]').forEach(b => b.addEventListener('click', () => { mkKanaal = b.dataset.mkkan; laadMeldkamerPda(); }));
    const mkSend = wrap.querySelector('#mkSend');
    if (mkSend) mkSend.addEventListener('click', async () => {
      const i = wrap.querySelector('#mkMsg'); const t = (i.value || '').trim(); if (!t) return; i.value = '';
      try { await API.call('/supplier/keten/bericht', { kanaal: mkKanaal, tekst: t }); laadMeldkamerPda(); } catch(e){ toast(e.message); }
    });
    wrap.querySelectorAll('[data-mkm]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/hulp/melding/status', { melding: b.dataset.mkm, status: b.dataset.mkst }); toast(''); laadMeldkamerPda(); }
      catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-mkroep]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/zorg/receptie/roep', { id: b.dataset.mkroep }); laadMeldkamerPda(); } catch(e){ toast(e.message); }
    }));
    wrap.querySelectorAll('[data-mkpk]').forEach(b => b.addEventListener('click', async () => {
      try { await API.call('/supplier/zorg/receptie/klaar', { id: b.dataset.mkpk }); laadMeldkamerPda(); } catch(e){ toast(e.message); }
    }));
  }

  /* ---- De Regie van de zaak, in duimstand ----
     Hetzelfde scherm als in de zaak-app; alleen de weergave is smaller. `mag`
     staat hier op false: op de vloer kijk je en zet je iets op de lijst, maar
     beleid en besluiten horen op een scherm waar je bij zit. De server weigert
     het hoe dan ook zonder managerrol -- dit is de nette kant, niet de grendel. */
  let pdRegie = null;
  function renderPdRegie(){
    const wrap = $('#pdRegieWrap');
    if (!wrap || !window.RTGZaakCommand) return;
    if (pdRegie) { pdRegie.ververs(); return; }
    pdRegie = RTGZaakCommand.toon(wrap, {
      api: (pad, body) => API.call('/supplier/command/' + pad, body),
      compact: true, mag: false, meld: toast
    });
  }

  function openTab(tab, focusView){
    if (tab === 'regie') renderPdRegie();
    if (tab === 'tijd') laadTijd();
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.view===tab));
    document.querySelectorAll('.tabbar button').forEach(b => {
      const on = b.dataset.tab===tab;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current'); // schermlezer meldt de actieve tab
    });
    $('#content').scrollTop = 0;
    // Alleen bij een echte klik de focus naar de nieuwe weergave verplaatsen, zodat
    // toetsenbord- en schermlezergebruikers meelopen (niet bij programmatische wissels).
    if (focusView){
      const v = document.querySelector('.view[data-view="'+tab+'"]');
      if (v){ v.setAttribute('tabindex','-1'); v.focus({ preventScroll: true }); }
    }
  }
  document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => openTab(b.dataset.tab, true)));
  $('#switchBtn').addEventListener('click', async () => {
    await RTGApp.meldAf([API.token]); // wie wisselt, laat geen werkende sleutel achter
    try { localStorage.removeItem('rtg_pda_token'); localStorage.removeItem('rtg_pda_code'); } catch(e){}
    location.reload();
  });
  $('#sosBtn').addEventListener('click', () => sendSOS());

  function startStream(){
    if (!window.EventSource) return;
    try {
      const src = RTGStroom.open('/api/supplier/stream', { stroom: 'zaak', token: API.token });
      src.addEventListener('sync', e => { refresh(); if (heeftRetail() && pdRetail) laadWinkel(); if (heeftCharter() && pdCharters) laadVaart(); if (heeftBeveiliging()) laadBevPda(); if (zbData) laadZorgbalie(); if (mkHulp || mkZorg) laadMeldkamerPda();
        // losstaande scripts (hr-mijn e.d.) luisteren mee via een window-event
        try { window.dispatchEvent(new CustomEvent('rtgsync', { detail: JSON.parse(e.data || '{}') })); } catch(err){} });
      // de keuken praat met de bediening: bon compleet op de pas -> belletje op de PDA,
      // maar alleen op toestellen waar de pas-bel aanstaat (de gekozen personen)
      src.addEventListener('pas', e => {
        if (!pdaPasBel || !ikBinnen()) return;
        try {
          const d = JSON.parse(e.data || '{}');
          toast('' + T('pas.klaar', 'Op de pas: bon ') + d.pickup + (d.table ? ' (' + d.table + ')' : ''));
          if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
        } catch(err){}
      });
      src.addEventListener('buzz', e => { const d=JSON.parse(e.data); showBuzz(d.from); });
      src.addEventListener('alarm', e => { const d=JSON.parse(e.data); if (d.from !== me.name) showAlarm(d); });
      src.addEventListener('notify', () => refresh());
      // echt (video)bellen: alle WebRTC-signalen gaan naar de teamcall-module
      if (window.TeamCall) src.addEventListener('rtc', TeamCall.event);
      if (window.CollegaChat) src.addEventListener('dm', CollegaChat.event);
    } catch(e){}
  }

  window.addEventListener('rtglang', () => { if (state) renderAll(); });
  if ('serviceWorker' in navigator && (location.protocol==='http:'||location.protocol==='https:')) navigator.serviceWorker.register('/sw.js').catch(()=>{});
  async function startPersoneel(){
    await laadOmgeving();
    stepStart();
    await restoreSession();
  }
  // WerkOS: de echte dagstand eerst, daarna het werkregister, dock en Cmd+K.
  // RTG Eye (de camerabril: voertuigschouw + werkvloerregister) staat als
  // eigen werkvlak in het register; de knop leeft in een onzichtbare houder.
  const extraHouder = document.createElement('div');
  extraHouder.id = 'pdaExtra'; extraHouder.style.display = 'none';
  const oogKnop = document.createElement('button');
  oogKnop.type = 'button'; oogKnop.className = 'pda-app';
  oogKnop.innerHTML = '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3"/></svg>RTG Eye';
  oogKnop.addEventListener('click', () => { location.href = '/apps/oog.html'; });
  extraHouder.appendChild(oogKnop);
  // de OV-dienst (chauffeur/machinist/schipper): dienst starten en GPS delen
  const ovKnop = document.createElement('button');
  ovKnop.type = 'button'; ovKnop.className = 'pda-app';
  ovKnop.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="14" rx="2"/><path d="M4 10h16"/><circle cx="8" cy="19" r="1.6"/><circle cx="16" cy="19" r="1.6"/></svg>OV-dienst';
  ovKnop.addEventListener('click', () => { location.href = '/apps/ovdienst.html'; });
  extraHouder.appendChild(ovKnop);
  // het dispatchcentrum: de openstaande ritten, de vloot en het toewijzen
  const dispKnop = document.createElement('button');
  dispKnop.type = 'button'; dispKnop.className = 'pda-app';
  dispKnop.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15"/><path d="M15 6v15"/></svg>Dispatch';
  dispKnop.addEventListener('click', () => { location.href = '/apps/dispatch.html'; });
  extraHouder.appendChild(dispKnop);
  /* Zakelijk: het reisbeleid, de goedkeuringen, aankopen en het maandoverzicht.
     Bewust een eigen app en geen tab in Dispatch -- de werkgever die zijn
     medewerkers laat rijden is een andere rol dan de planner die wagens
     verdeelt, en het overgrote deel van de bedrijven hier heeft geen vloot. */
  const zakKnop = document.createElement('button');
  zakKnop.type = 'button'; zakKnop.className = 'pda-app';
  zakKnop.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 12h18"/></svg>Zakelijk';
  zakKnop.addEventListener('click', () => { location.href = '/apps/zakelijk.html'; });
  extraHouder.appendChild(zakKnop);
  document.body.appendChild(extraHouder);
  if (window.WerkOS) WerkOS.koppel({ thuisTab: 'vandaag', dock: ['rooster', 'taken', 'team', 'hulp'],
    extra: { houder: '#pdaExtra', knop: '.pda-app' } });
  startPersoneel();
})();
