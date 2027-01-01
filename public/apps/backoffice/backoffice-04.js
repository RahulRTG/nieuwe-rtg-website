  // De tijdlijn is schaalvast: de server bladert en zoekt door de volledige
  // historie; het scherm toont altijd 25 regels plus het eerlijke totaal.
  async function laadTimeline(){
    try { tl = await call('/office/timeline', { page: tlPage, q: ($('#zoekInp').value || '').trim() }); }
    catch(e){ tl = { items: [], total: 0, page: 1, pages: 1 }; }
    renderTimeline();
  }
  function renderTimeline(){
    if (!tl) return;
    const KLAAR_R = { 'afgerond':1, 'gearriveerd':1, 'geweigerd':1, 'geserveerd':1, 'terugbetaald':1, 'klaar':1 };
    $('#tlTot').textContent = '(' + tl.total.toLocaleString(lang()==='en'?'en-US':'nl-NL') + ')';
    $('#orders').innerHTML = tl.items.length ? tl.items.map(x => {
      const pc = (x.status==='nieuw'||x.status==='aangevraagd')?'nieuw':KLAAR_R[x.status]?'klaar':'bereiding';
      const icoon = x.soort==='order'?'hotel':x.soort==='jet'?'✈':'auto';
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(x.supplierName)+' <span class="s-rv1n8c">· '+T('bo.guest','gast')+' '+escHtml(x.customerCodename)+'</span></div>'+
        '<div class="sub">'+icoon+' '+escHtml(x.sub||'')+' · '+timeAgo(x.at)+(x.when?' · '+escHtml(x.when):'')+' · '+(x.teruggestort?T('bo.refunded','teruggestort'):x.paid?T('bo.paid','betaald'):T('bo.unpaid','onbetaald'))+'</div></div>'+
        '<div class="s-dkemdj"><div class="amt">'+eur(x.bedrag)+'</div><span class="pill '+pc+'">'+tStatus(x.status)+'</span></div></div></div>';
    }).join('') : '<div class="empty">'+T('bo.noorders','Nog geen bestellingen of ritten via partners.')+'</div>';
    const pager = $('#tlPager');
    pager.hidden = tl.pages <= 1;
    $('#tlWaar').textContent = T('bo.pagina','Pagina') + ' ' + tl.page + ' / ' + tl.pages;
    $('#tlPrev').disabled = tl.page <= 1;
    $('#tlNext').disabled = tl.page >= tl.pages;
  }
  $('#tlPrev').addEventListener('click', () => { if (tlPage > 1){ tlPage--; laadTimeline(); } });
  $('#tlNext').addEventListener('click', () => { if (tl && tlPage < tl.pages){ tlPage++; laadTimeline(); } });

  /* Meenemen (shared/uitvoer.js): de tijdlijn kent zijn eigen velden, dus geeft
     het kantoor die door in plaats van de gedeelde laag de rijen van het scherm
     te laten plukken -- daar staat "hotel 2 item(s) · 3 u geleden" in een regel,
     hier staan partner, gast, bedrag en status als losse kolommen. Dit is de
     pagina die u OPEN hebt (25 regels, uw zoekterm); de knop CSV hiernaast
     blijft wat hij was: de hele historie, door de server gebouwd. De gast staat
     er met zijn codenaam in, precies zoals op het scherm. */
  if (window.RTGUitvoer) RTGUitvoer.bron(function(){
    if (!tl || !tl.items || !tl.items.length) return null;
    return {
      naam: 'tijdlijn',
      kolommen: ['datum','referentie','soort','partner','gast','omschrijving','bedrag','betaald','status'],
      rijen: tl.items.map(x => [String(x.at || '').slice(0, 10), x.ref || '', x.soort || '',
        x.supplierName || '', x.customerCodename || '', x.sub || '', x.bedrag || 0,
        x.teruggestort ? 'teruggestort' : x.paid ? 'ja' : 'nee', x.status || ''])
    };
  });

  function stream(){
    if (!window.EventSource) return;
    try { source = RTGStroom.open('/api/office/stream', { stroom: 'kantoor', token: API.token }); } catch(e){ return; }
    source.addEventListener('sync', () => { refresh(); laadTimeline(); loadVerify(); loadVakbewijzen(); loadConcierge(); laadTafels(); laadPrijsgarantie(); laadSharedAssets(); laadVoogdij(); laadKampen(); laadMallwerk(); loadIncidenten(); loadSalonNaleving(); loadOntmoetingen(); loadTrust(); });
    source.addEventListener('notify', e => { refresh(); const p=$('#prices'); if(p) p.classList.add('flash'); setTimeout(()=>p&&p.classList.remove('flash'),1600); });
    // Salon-ontmoetingen: SOS-alarm en het live camerabeeld (WebRTC-signaal)
    source.addEventListener('ontmoeting-sos', () => { loadOntmoetingen(); const p=$('#prices'); if(p) p.classList.add('flash'); });
    source.addEventListener('ontmoeting-signaal', e => { try { opOntSignaal(JSON.parse(e.data)); } catch(err){} });
  }

  $('#docScrim').addEventListener('click', () => $('#docScrim').close());
  $('#docScrim').addEventListener('close', () => {
    documentVersie++;
    const img = $('#docImg');
    if (img.dataset.blob) URL.revokeObjectURL(img.dataset.blob);
    delete img.dataset.blob; img.removeAttribute('src');
  });

  // dagbriefing: een samenvatting van vandaag in gewone taal, met een tik
  $('#briefBtn').addEventListener('click', async () => {
    const box = $('#briefBox');
    if (box.classList.contains('on')){ box.classList.remove('on'); return; }
    box.textContent = '…';
    box.classList.add('on');
    try { box.textContent = (await call('/office/briefing', { lang: lang() })).briefing; }
    catch(e){ box.textContent = e.message; }
  });

  // zoeken: filtert de panelen direct en laat de server door de volledige
  // tijdlijn zoeken (met een korte adempauze tegen onnodige verzoeken)
  $('#zoekInp').addEventListener('input', () => {
    if (!state) return;
    render();
    clearTimeout(tlTimer);
    tlTimer = setTimeout(() => { tlPage = 1; laadTimeline(); }, 350);
  });

  /* De weigering komt BOVEN de lijst te staan en wist hem niet: wie de export
     niet mag maken, mag de bestellingen wel zien. Bij de volgende verversing
     verdwijnt de melding vanzelf. */
  function toonExportReden(d){
    const el = $('#orders'); if (!el) return;
    const oud = el.querySelector('.kluisdicht'); if (oud) oud.remove();
    const n = document.createElement('div');
    n.className = 'empty kluisdicht';
    n.textContent = d.error || T('bo.csv.mislukt', 'De export kon niet worden gemaakt.');
    el.prepend(n);
  }
  // export voor de boekhouding: de server bouwt het volledige bestand, hoe
  // groot de historie ook is. Via fetch met de Authorization-header (nooit
  // het token in een URL) en dan een blob-download.
  $('#csvBtn').addEventListener('click', async () => {
    if (!API.token) return;
    try {
      const r = await fetch('/api/office/export.csv', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + API.token }, body: '{}'
      });
      /* Hier stond `if (!r.ok) return;` -- een verhindering zonder reden, en dat
         is precies wat GRAMMATICA.md verbiedt. Het viel niet op zolang deze
         knop altijd slaagde; sinds de export een kantoorsessie OP NAAM vraagt
         (kluisAuth) doet hij dat voor de gedeelde code niet meer, en dan zat er
         een knop die zichtbaar niets deed. De server zegt wel wat eraan
         scheelt, dus die zin hoort op het scherm. */
      if (!r.ok) { toonExportReden(await r.json().catch(() => ({}))); return; }
      const exportAnker = document.createElement('a');
      exportAnker.href = URL.createObjectURL(await r.blob());
      exportAnker.download = 'rtg-backoffice-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(exportAnker); exportAnker.click(); exportAnker.remove();
      setTimeout(() => URL.revokeObjectURL(exportAnker.href), 5000);
    } catch (e) {}
  });

  /* De knoppen van de reisbalie en de instellingen: één keer ophangen, niet bij
     elke render. Anders krijgt dezelfde knop bij elke verversing een extra
     luisteraar en zet één klik straks drie reizen neer. */
  reisaanbodKnop();
  instellingKnop();

  window.addEventListener('rtglang', () => { if (state){ render(); loadVerify(); } });
