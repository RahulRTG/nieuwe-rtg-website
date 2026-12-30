/* de backoffice: de basis (helpers, taal, elementen) */
(function(){
  const $ = s => document.querySelector(s);
  const T = (k, nl) => (window.RTGi18n ? RTGi18n.t(k, nl) : nl);
  // klik binnen de kaart niet naar de achtergrond laten lekken (zonder inline handler)
  document.querySelectorAll('[data-stop]').forEach(el => el.addEventListener('click', e => e.stopPropagation()));
  const lang = () => (window.RTGi18n ? RTGi18n.lang : 'nl');
  // Escapet tekst die als HTML-inhoud in het scherm belandt (namen, plaatsen,
  // diensten, sollicitaties), zodat door leden/partners ingevoerde tekst nooit
  // als opmaak of script in de backoffice kan uitvoeren.
  const escHtml = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const eur = n => '€ ' + Number(n).toLocaleString(lang() === 'en' ? 'en-US' : 'nl-NL');
  const STATUS = { 'nieuw':'new', 'in bereiding':'in preparation', 'klaar':'ready', 'geserveerd':'served', 'geweigerd':'declined', 'terugbetaald':'refunded',
    'aangevraagd':'requested', 'geaccepteerd':'accepted', 'onderweg':'en route', 'aangekomen':'at pickup', 'aan-boord':'on board', 'rijdt':'on board', 'afgerond':'completed', 'gearriveerd':'completed' };
  const tStatus = s => (lang() === 'en' ? (STATUS[s] || s) : s);
  // API-client uit de gedeelde app-shell (public/shared/appshell.js).
  const API = RTGApp.maakAPI();
  let state = null, source = null;
  let tl = null, tlPage = 1, tlTimer = null;
  const enabled = API.enabled;
  const call = (path, body) => API.call(path, body);
  function timeAgo(iso){ const s=Math.max(1,Math.round((Date.now()-new Date(iso))/1000)); if(s<60)return T('t.now','zojuist'); const ago=T('t.ago',' geleden'); const m=Math.round(s/60); if(m<60)return m+T('t.min',' min')+ago; const h=Math.round(m/60); if(h<24)return h+T('t.h',' u')+ago; return Math.round(h/24)+T('t.d',' d')+ago; }

  /* Het inloggen woont in de personeels-app (kantoor-ingang, met TOTP als die
     is ingesteld); zonder geldige sessie sturen we daarheen, met een
     terug-adres zodat u na het inloggen weer hier staat. */
  function naarInlog(){
    location.replace('/apps/personeel.html?kantoor=1&terug=' + encodeURIComponent(location.pathname + location.search));
  }

  // WerkOS-bord: Cmd+K (of de Panelen-knop in de kop) opent het register
  // over het bord; een keuze scrolt naar het paneel en licht het even op.
  let wosBord = null;
  function startWerkOS(){
    if (wosBord || !window.WerkOS) return;
    const apps = [];
    document.querySelectorAll('#app .panel h2, #app .panel2 h2, #app h2').forEach(h => {
      const el = h.closest('.panel') || h.closest('.card') || h.parentElement;
      if (!el || apps.some(a => a.el === el)) return;
      const lab = h.querySelector('[data-i18n]');
      const ruw = ((lab ? lab.textContent : h.textContent) || '').trim().replace(/\s+/g, ' ');
      const naam = ruw.replace(/^[^\p{L}]+/u, '').replace(/[▾▸›\s]+$/g, '').split('·')[0].trim().slice(0, 26);
      if (naam) apps.push({ naam, glyf: 'paneel', el });
    });
    wosBord = WerkOS.bord({ titel: 'RTG Backoffice, alle panelen', apps, knopIn: document.querySelector('header .wrap > span') });
  }

  function enterApp(){
    $('#gate').style.display = 'none';
    $('#app').classList.add('on');
    $('#liveInd').classList.remove('h-weg');
    startWerkOS();
    render();
    loadHandelsRegels();
    loadFoundationRegistraties();
    laadTimeline();
    loadAanmeldingen();
    loadVerify();
    loadVakbewijzen(); loadLeerstofAfgekeurd();
    loadConcierge();
    laadTafels(); laadPrijsgarantie(); laadSharedAssets(); laadVoogdij(); laadKampen(); laadMallwerk();
    loadIncidenten();
    loadSalonNaleving();
    loadOntmoetingen();
    loadTrust();
    stream();
  }

  // Blijf ingelogd: met een bewaard token direct het overzicht in; zonder
  // (of met een verlopen) token gaat het via de ene inlog in de personeels-app.
  (async function restoreSession(){
    if (!enabled) return;
    let t = null; try { t = localStorage.getItem('rtg_office_token'); } catch(e){}
    if (!t){ naarInlog(); return; }
    API.token = t;
    /* TWEE DINGEN DIE NIET IN DEZELFDE try HOREN, en dat kostte een oneindige lus.
       Hier stond `state = await call('/office/state'); enterApp();` samen in een
       try met een catch die het token weggooit en naar de inlog stuurt. Dat klopt
       voor de EERSTE regel: een sessie die de server niet kent, is geen sessie.
       Voor de tweede klopt het niet -- enterApp() bouwt het scherm op, en als daar
       iets omvalt is dat geen authenticatieprobleem. De catch wiste dan toch het
       token en stuurde door naar /apps/personeel.html?kantoor=1&terug=..., waar de
       poort een geldige kantoorsessie zag en meteen terugstuurde naar `terug`.
       Backoffice heen, poort terug, zeven keer per seconde, eindeloos: in vier
       seconden laadde de pagina zichzelf 42 keer opnieuw. Voor een medewerker een
       knipperend scherm, voor de server een storm.

       Het spoor dat het verraadde was een verzoek zonder Authorization-header:
       /api/aanmelding/betalingen vertrok tokenloos terwijl /aanmelding/lijst uit
       dezelfde functie hem negen milliseconden eerder nog wel droeg. Het token was
       er dus tussenuit gehaald terwijl het scherm nog aan het laden was.

       Nu staan ze los. Zakt het scherm, dan blijft u ingelogd en zegt de console
       WAT er omviel -- in plaats van u stil uit te loggen om een fout die niets met
       inloggen te maken had. */
    try {
      state = (await call('/office/state')).state;
    } catch(e){
      API.token = null;
      try { localStorage.removeItem('rtg_office_token'); } catch(e2){}
      naarInlog();
      return;
    }
    try { enterApp(); }
    catch(e){ console.error('[backoffice] het scherm kwam niet op:', e); }
  })();

  async function refresh(){ try { state = (await call('/office/state')).state; render(); loadHandelsRegels(); loadFoundationRegistraties(); } catch(e){} }

  async function loadVerify(){
    let pend = [];
    try { pend = (await call('/office/verifications')).pending || []; }
    catch(e){ kluisDicht($('#verify'), e); return; }
    $('#verify').innerHTML = pend.length ? pend.map(v =>
      '<div class="vrow" data-id="'+v.id+'">' +
        '<div class="vi"><div class="nm">'+escHtml(v.name)+' <span class="s-1caek87">· '+escHtml(v.codename)+'</span></div>' +
          '<div class="sub">'+escHtml(v.email||'')+' · '+escHtml(v.tier)+'</div></div>' +
        '<button class="vbtn doc" data-doc="'+v.doc+'">'+T('bo.viewdoc','Document')+'</button>' +
        '<label class="s-1bc3spk"><input type="checkbox" data-face checked> '+T('bo.face','Gezicht = paspoort')+'</label>' +
        /* De geboortedatum van het DOCUMENT. Voorgevuld met wat het lid zelf
           opgaf, zodat de keurder vergelijkt in plaats van overtypt; wijkt hij
           af, dan wint het document. Zonder dit veld rustte elke leeftijdsclaim
           in het huis op een zelf ingetypte datum. */
        '<label class="s-1bc3spk">'+T('bo.dob','Geb. op document')+
          '<input type="date" data-geb value="'+escHtml(v.geborenOpgegeven||'')+'" class="s-1sy5mu3"></label>' +
        '<button class="vbtn ok" data-ok>'+T('bo.approve','Goedkeuren')+'</button>' +
        '<button class="vbtn no" data-no>'+T('bo.reject','Afwijzen')+'</button>' +
        /* Langer bewaren dan de regel: het bewijs verdwijnt zodra de
           klantrelatie voorbij is, tenzij hier een verzoek MET reden ligt.
           De knop staat naast de beslissing omdat dit hetzelfde dossier is,
           en hij noemt zichzelf een verzoek en geen instelling. */
        '<button class="vbtn" data-bewaar title="'+T('bo.keep.help','Dit dossier na afloop van het lidmaatschap nog een jaar bewaren, met reden')+'">'+T('bo.keep','Bewaren met reden')+'</button>' +
      '</div>').join('') : '<div class="empty">'+T('bo.noverify','Geen openstaande verificaties.')+'</div>';
    $('#verify').querySelectorAll('.vrow').forEach(row => {
      const id = Number(row.dataset.id);
      row.querySelector('[data-doc]').addEventListener('click', e => toonDocument(e.target.dataset.doc)); // deel 01a
      row.querySelector('[data-ok]').addEventListener('click', () => decide(id, 'approve',
        row.querySelector('[data-face]').checked, row.querySelector('[data-geb]').value));
      row.querySelector('[data-no]').addEventListener('click', () => decide(id, 'reject', false));
      row.querySelector('[data-bewaar]').addEventListener('click', () => bewaarVerzoek(id));
    });
  }
  /* Het bewaarverzoek. De reden is verplicht aan de serverkant; hier vragen we
     hem gewoon, en een lege invoer stuurt niets -- een knop die een 400
     oplevert leert niemand iets. */
  async function bewaarVerzoek(userId){
    const reden = prompt(T('bo.keep.ask','Waarom moet dit identiteitsdossier na afloop van het lidmaatschap nog een jaar blijven staan? (bijvoorbeeld: lopend geschil, verzoek van een toezichthouder)'));
    if (reden === null) return;
    if (!reden.trim()) { alert(T('bo.keep.need','Zonder reden leggen we niets vast; dat is de hele bedoeling van het verzoek.')); return; }
    try { await call('/office/bewaarverzoek', { userId, reden: reden.trim() }); alert(T('bo.keep.ok','Vastgelegd. Het dossier blijft tot een jaar na het einde van het lidmaatschap; daarna wist de bewaarveger het alsnog.')); }
    catch(e){ alert(e.message); }
  }
  async function decide(userId, decision, faceMatch, geboortedatum){
    try { await call('/office/verify', { userId, decision, faceMatch: !!faceMatch,
      geboortedatum: geboortedatum || undefined }); } catch(e){ alert(e.message); return; }
    loadVerify();
  }
  /* ---- backoffice, deel 01a: DE SCAN VAN EEN IDENTITEITSBEWIJS ----

     De scan komt met de sessie in de KOP en niet in het adres: een <img
     src="/api/office/doc?token=..."> zette de kantoorsessie in serverlogs, de
     browsergeschiedenis en een Referer (keuringsregel 29b). Nu haalt fetch hem
     op met Authorization en wordt hij een blob, die bij de volgende scan weer
     wordt vrijgegeven. Deel van dezelfde genaaide bundel (scripts/bundel.js):
     dit bestand is geen module en draait binnen dezelfde IIFE als 01 en 01b. */
  async function toonDocument(file) {
    const img = $('#docImg');
    if (img.dataset.blob) { URL.revokeObjectURL(img.dataset.blob); delete img.dataset.blob; }
    img.removeAttribute('src');
    $('#docScrim').classList.add('open');
    try {
      const r = await fetch('/api/office/doc?file=' + encodeURIComponent(file),
        { headers: { Authorization: 'Bearer ' + API.token }, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      img.dataset.blob = URL.createObjectURL(await r.blob());
      img.src = img.dataset.blob;
    } catch (x) { img.alt = T('bo.docmissing', 'Dit document kon niet worden geladen.'); }
  }
  /* ---- backoffice, vervolg van deel 01 ----
     Geknipt op een TOP-NIVEAU grens binnen dezelfde IIFE: de delen worden
     achter elkaar geplakt, dus het resultaat is letter voor letter hetzelfde
     bestand. Geknipt omdat deel 01 door de 10 KB van keuringsregel 13 ging
     nadat de bewaarverzoek-knop erbij kwam. */
  /* EEN DICHTE DEUR MET DE REDEN ERBIJ, en niet een paneel dat leeg blijft.

     De kluisdeuren (identiteitsverificaties, vakbewijzen) staan sinds
     kern/kantoor/kluispoort.js achter een kantoorsessie OP NAAM: de gedeelde
     backoffice-code komt er niet meer door, want wat erachter gebeurt komt in
     het inzagejournaal en daar hoort een mens bij.

     Zonder dit hulpje deed `catch(e){ return; }` precies wat GRAMMATICA.md
     verbiedt: een verhindering zonder reden. De keurder zag een leeg paneel en
     kon nergens uit opmaken dat er niets mis was met de gegevens, alleen met
     zijn inlog. */
  function kluisDicht(el, e){
    if (!el || !e || e.status !== 403 || !(e.data && e.data.poort === 'kluis')) return false;
    el.innerHTML = '<div class="empty kluisdicht">' +
      '<strong>' + T('bo.kluis.kop','Hiervoor is een kantoorsessie op naam nodig') + '</strong><br>' +
      escHtml(e.data.error || '') + '</div>';
    return true;
  }

  // ---- aanmeldingen per pas: de AI deed alles, alleen ja/nee is aan het personeel ----
  async function loadAanmeldingen(){
    const el = document.getElementById('aanmeldingen'); if (!el) return;
    let lijst = [];
    try { lijst = (await call('/aanmelding/lijst', { status: 'in behandeling' })).aanmeldingen || []; } catch(e){ return; }
    el.innerHTML = lijst.length ? lijst.map(a => {
      const gedaan = (a.reis || []).map(s => s.naam).join(' · ');
      const uitnod = a.viaUitnodiging ? ' <span class="s-1pyr07c">op uitnodiging</span>' : '';
      return '<div class="vrow" data-id="'+a.id+'">' +
        '<div class="vi"><div class="nm">'+escHtml(a.naam)+' <span class="s-1caek87">· '+escHtml(a.pasNaam)+'</span>'+uitnod+'</div>' +
          '<div class="sub">'+escHtml(a.contact||'')+'</div>' +
          '<div class="sub" style="color:var(--soft);">'+T('bo.aanmklaar','AI klaar')+': '+escHtml(gedaan)+'</div>' +
          (a.pas === 'business' ? '<p>Business geldt voor de hele organisatie, niet voor een persoonlijke pas. Controleer de vertegenwoordigingsbevoegdheid van deze aanvrager.</p>' +
            '<p><label>Goedgekeurde bestaande organisatiecode <input data-organisatie type="text" maxlength="31" autocomplete="off"></label></p>' +
            '<p><label>Afgesproken maandbedrag exclusief btw <input data-contract-euro type="number" min="0" step="0.01"></label></p>' +
            '<p>De organisatie en haar bindingen moeten al door de bevoegde tenantbeheerder zijn vastgelegd. Dit besluit maakt geen organisatie of extra beheerdersrollen aan.</p>' : '') + '</div>' +
        '<button class="vbtn ok" data-ok>'+T('bo.accept','Accepteren')+'</button>' +
        '<button class="vbtn no" data-no>'+T('bo.reject','Afwijzen')+'</button>' +
      '</div>';
    }).join('') : '<div class="empty">'+T('bo.noaanm','Geen openstaande aanmeldingen.')+'</div>';
    el.querySelectorAll('.vrow').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('[data-ok]').addEventListener('click', () => {
        const org = row.querySelector('[data-organisatie]'), prijs = row.querySelector('[data-contract-euro]');
        beslisAanm(id, 'geaccepteerd', org ? { organisatie: org.value, contractEuro: prijs.value } : {});
      });
      row.querySelector('[data-no]').addEventListener('click', () => beslisAanm(id, 'afgewezen'));
    });
    // de lopende lidmaatschapsbetalingen: na een akkoord loopt de bijdrage 12
    // maanden automatisch, met de 30%-foundationsplit (20% lokaal, 10% RTF).
    try {
      const b = await call('/aanmelding/betalingen', {});
      const eur = n => '€ ' + (Math.round(Number(n))).toLocaleString('nl-NL');
      if (b && b.aantalLeden) {
        el.insertAdjacentHTML('beforeend',
          '<div class="s-1n8k5z6">' +
          '<b class="s-1btm41d">'+b.aantalLeden+'</b> '+T('bo.aanmlopend','lopende lidmaatschap(pen), 12 maanden automatisch.')+'<br>' +
          T('bo.aanmnaarfound','Per jaar naar de RTFoundation')+': <b class="s-12itpbj">'+eur(b.totaal.foundation)+'</b> ('+
          T('bo.aanmlokaal','20% lokaal')+' '+eur(b.totaal.lokaal)+' &middot; '+T('bo.aanmrtf','10% RTF')+' '+eur(b.totaal.rtf)+')</div>');
      }
    } catch(e){}
    el.insertAdjacentHTML('beforeend', '<div id="lidmaatschappen"></div>');
    await loadLidmaatschappen(document.getElementById('lidmaatschappen'));
  }
  async function beslisAanm(id, besluit, velden){
    try { await call('/aanmelding/beslis', Object.assign({ id, besluit }, velden || {})); } catch(e){ alert(e.message); return; }
    loadAanmeldingen();
  }

  /* FOUNDATION: kijken mag op kantoor; besluiten blijft Boardroomwerk. */
  async function loadFoundationRegistraties(){
    const el=document.getElementById('foundationRegistraties');if(!el)return;
    let d;try{d=await call('/office/foundation/registraties');}catch(e){el.innerHTML='<div class="empty">Registraties niet beschikbaar.</div>';return;}
    const lijst=d.registraties||[];
    el.innerHTML=lijst.length?lijst.map(a=>{
      const eisen=(a.toelating&&a.toelating.eisen)||[];
      const klaar=e=>['geverifieerd','niet_van_toepassing'].includes(e.status)&&!(e.gecontroleerd&&e.gecontroleerd.geldigTot&&Date.parse(e.gecontroleerd.geldigTot)<Date.now());
      const open=eisen.filter(e=>!klaar(e));
      const controles=eisen.map(e=>'<div class="eis'+(klaar(e)?' ok':e.status==='afgekeurd'?' af':'')+'"><div class="sub"><b>'+(klaar(e)?'✓ ':'○ ')+escHtml(e.label)+'</b> · '+escHtml(e.status)+'</div>'+
        (a.status==='nieuw'&&!klaar(e)?'<button class="vbtn ok" data-frcheck="'+a.id+'" data-freis="'+e.id+'">Controleren</button> '+(e.magNietVanToepassing?'<button class="vbtn" data-frnvt="'+a.id+'" data-freis="'+e.id+'">N.v.t.</button>':''):'')+'</div>').join('');
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(a.naam)+' <span class="zacht">· '+escHtml(a.typeLabel)+' · '+escHtml(a.plaats)+'</span></div><div class="sub">'+escHtml(a.contactNaam)+' · '+escHtml(a.email)+(a.brin?' · BRIN '+escHtml(a.brin):'')+(a.registratieNummer?' · registratie '+escHtml(a.registratieNummer):'')+' · '+timeAgo(a.at)+'</div>'+controles+'</div>'+
        (a.status==='nieuw'?'<div class="knoprij">'+(open.length?'<span class="pill nieuw">'+open.length+' open</span>':'<button class="vbtn ok" data-frok="'+a.id+'">Goedkeuren</button>')+'<button class="vbtn" data-frno="'+a.id+'">Afwijzen</button></div>':'<span class="pill '+(a.status==='goedgekeurd'?'klaar':'bereiding')+'">'+escHtml(a.status)+'</span>')+'</div></div>';
    }).join(''):'<div class="empty">Geen registraties.</div>';
    el.querySelectorAll('[data-frcheck],[data-frnvt]').forEach(b=>b.addEventListener('click',async()=>{const nvt=b.hasAttribute('data-frnvt');const ref=prompt(nvt?'Waarom is dit aantoonbaar niet van toepassing?':'Welke officiële bron en uitkomst zijn gecontroleerd?');if(!ref||ref.trim().length<3)return;try{await call('/office/foundation/registratie/controle',{id:b.dataset.frcheck||b.dataset.frnvt,onderdeel:b.dataset.freis,uitkomst:nvt?'niet_van_toepassing':'geverifieerd',referentie:ref});loadFoundationRegistraties();}catch(e){alert(e.message);}}));
    el.querySelectorAll('[data-frok]').forEach(b=>b.addEventListener('click',async()=>{try{const r=await call('/office/foundation/registratie/besluit',{id:b.dataset.frok,action:'goedkeuren'});alert('Goedgekeurd'+(r.toegang?' · toegang is veilig per e-mail verstrekt.':'.'));loadFoundationRegistraties();}catch(e){alert(e.message);}}));
    el.querySelectorAll('[data-frno]').forEach(b=>b.addEventListener('click',async()=>{const reden=prompt('Waarom wordt deze registratie afgewezen?');if(!reden||reden.trim().length<3)return;try{await call('/office/foundation/registratie/besluit',{id:b.dataset.frno,action:'afwijzen',reden});loadFoundationRegistraties();}catch(e){alert(e.message);}}));
  }
  /* ---- backoffice, vervolg van deel 01b: DE OFFICIELE BRONWACHT ----

     APART GEZET omdat 01b met de samenvoeging van 22 augustus 2026 over de
     10 KB kwam, maar de naad ligt hier echt: dit is een eigen onderwerp. De
     bronwacht haalt officiele registers automatisch op en laat het JURIDISCHE
     oordeel bij een mens -- dezelfde grens die ONDERHOUD.md aan de wetwacht
     stelt. De rest van 01b gaat over kantoorlijsten en Foundation-inzage.

     Deel van dezelfde genaaide bundel (scripts/bundel.js): dit bestand is geen
     module en draait binnen dezelfde IIFE als 01, 01b en 02. */
  /* De officiele bronwacht: automatisch ophalen, maar nooit stil juridisch
     versoepelen. Een echte bronwijziging wordt hier een beoordeelbare taak en
     zet geraakte partnerbewijzen op hercontrole. */
  async function loadHandelsRegels(){
    const el = document.getElementById('handelsRegels'); if (!el) return;
    let d; try { d = await call('/office/partner/regels'); }
    catch(e){ el.innerHTML = '<div class="empty">Handelsregelwacht niet beschikbaar.</div>'; return; }
    const open = (d.gebeurtenissen || []).filter(g => g.status === 'open');
    const fouten = (d.bronnen || []).filter(b => String(b.uitslag || '').startsWith('fout'));
    const bronnen = (d.bronnen || []).map(b =>
      '<div class="sub"><a href="'+escHtml(b.url)+'" target="_blank" rel="noopener">'+escHtml(b.naam)+'</a> · '+
      escHtml(b.uitslag || 'nog geen basis')+(b.laatsteCheck?' · '+timeAgo(b.laatsteCheck):'')+'</div>').join('');
    const gebeurtenissen = open.map(g =>
      '<div class="row"><div class="r1"><div><div class="nm">Regelwijziging · '+escHtml(g.naam)+'</div>'+
      '<div class="sub">'+timeAgo(g.at)+' · '+g.aanvragen+' bedrijfs-, '+(g.foundationAanvragen||0)+' FOUNDATION- en '+g.leveranciers+' partnercontrole(s) heropend</div></div>'+
      '<button class="vbtn ok" data-regelbevestig="'+g.id+'">Beoordeling vastleggen</button></div></div>').join('');
    const getroffen = (d.getroffenLeveranciers || []).map(s =>
      '<div class="row"><div><div class="nm">Hercontrole · '+escHtml(s.naam)+' <span class="zacht">· '+escHtml(s.land)+'</span></div>'+
      '<div class="eisknoppen">'+s.eisen.map(e =>
        '<button class="vbtn" data-regelcode="'+escHtml(s.code)+'" data-regeleis="'+escHtml(e.id)+'">'+escHtml(e.label)+'</button>').join('')+'</div></div></div>').join('');
    el.innerHTML = '<div class="row"><div class="r1"><div><div class="nm">Automatische officiële regelwacht</div><div class="sub">'+
      (d.automatisch?'Actief, iedere '+Math.round(d.intervalMs/3600000)+' uur':'Uitgeschakeld')+' · '+open.length+' open wijziging(en) · '+fouten.length+' bronfout(en)</div></div>'+
      '<button class="vbtn" id="regelCheckNu">Nu controleren</button></div><details class="bronlijst"><summary class="sub">'+(d.bronnen||[]).length+' officiële bronnen</summary>'+bronnen+'</details></div>'+
      gebeurtenissen+getroffen;
    document.getElementById('regelCheckNu').addEventListener('click', async () => {
      try { await call('/office/partner/regels/check', {}); await loadHandelsRegels(); }
      catch(e){ alert(e.message); }
    });
    el.querySelectorAll('[data-regelbevestig]').forEach(b => b.addEventListener('click', async () => {
      const toelichting = prompt('Wat is gewijzigd en wat betekent dit voor RTG en de betrokken bedrijven?');
      if (!toelichting || toelichting.trim().length < 3) return;
      try { await call('/office/partner/regels/bevestig', { id:b.dataset.regelbevestig, toelichting }); await loadHandelsRegels(); }
      catch(e){ alert(e.message); }
    }));
    el.querySelectorAll('[data-regelcode]').forEach(b => b.addEventListener('click', async () => {
      const referentie = prompt('Welke actuele officiële bron en uitkomst zijn gecontroleerd?');
      if (!referentie || referentie.trim().length < 3) return;
      const geldigTot = prompt('Geldig tot (JJJJ-MM-DD), of leeg als er geen einddatum is:') || '';
      try { await call('/office/partner/regels/hercontrole', { code:b.dataset.regelcode,
        onderdeel:b.dataset.regeleis, referentie, geldigTot }); await loadHandelsRegels(); }
      catch(e){ alert(e.message); }
    }));
  }
  /* ---- backoffice, DE VAKBEWIJZEN ----
     TERUGGEZET OP 23 AUGUSTUS 2026. Deze vier functies stonden in deel 01c en
     zijn op 21 augustus (32ace3a9, "drie te grote bestanden") VERWIJDERD in
     plaats van verplaatst, terwijl `loadVakbewijzen()` in deel 01 gewoon bleef
     staan. Wat dat opleverde was geen foutmelding maar een oneindige lus: de
     ReferenceError viel in de catch van restoreSession, die hem las als een
     verlopen sessie, het kantoortoken weggooide en doorstuurde naar de
     personeelspoort -- waar een geldige sessie stond, dus die stuurde terug.
     Zeven keer per seconde. De aftekening van vakbewijzen was al die tijd
     onbereikbaar, en niemand zag WAAROM omdat de fout stil werd opgegeten.
     Sinds vandaag staan de sessiecontrole en de schermopbouw in deel 01 los
     van elkaar, dus een fout hier logt niemand meer uit.

     WAAROM DIT SCHERM ER MOEST KOMEN. De persoonseis (server/kern/persoonseis.js)
     houdt personeel in een kinderopvang, een praktijk of een beveiligingsteam
     tegen tot RTG hun stuk heeft gezien. Die aftekening kon alleen over een
     API -- en een poort die dichtzit met een sleutel die niemand kan pakken, is
     geen beveiliging maar een storing. Dit is de plek waar een mens het stuk
     ziet en tekent.

     TWEE DINGEN DIE HIER BEWUST ZO ZIJN.

     1. GEEN ECHTE NAAM, ALLEEN DE CODENAAM. De naam ligt in de kluis en elke
        blik daarin hoort door het inzagejournaal (zie pendingVerifications in
        kern/kantoor/index.js). Voor deze stapel is dat niet nodig: wie aftekent
        bekijkt een STUK, en de koppeling tussen dat stuk en de mens is de
        identiteitsverificatie hiernaast, die al gedaan is.
     2. DE AFTEKENING VRAAGT EEN NAAM, en die wordt hier GEVRAAGD en niet
        geraden. De server weigert een lege naam met 400; een knop die stilletjes
        "backoffice" invult zou van een aftekening een vinkje maken. */

  // ---- de stapel: wat is ingediend en wacht op een mens ----
  async function loadVakbewijzen(){
    const el = document.getElementById('vakbewijzen'); if (!el) return;
    let r = null;
    /* De stapel zelf staat niet achter de kluispoort (hij toont codenamen en
       geen nummers), maar aftekenen en het nummer openen wel. Gaat er hier toch
       een kluisdeur dicht, dan zegt het paneel waarom -- zie kluisDicht in deel 01b,
       want deze delen zitten in een gedeeld bereik. */
    try { r = await call('/office/vakbewijzen'); }
    catch(e){ kluisDicht(el, e); return; }
    if (r.soorten) VAK_SOORTEN = r.soorten;
    const open = r.open || [], verlopend = r.verlopend || [];
    const rij = v =>
      '<div class="vrow" data-sleutel="'+escHtml(v.sleutel)+'" data-wat="'+escHtml(v.wat)+'">' +
        '<div class="vi"><div class="nm">'+escHtml(vakLabel(v.wat)) +
          ' <span class="bij">· '+escHtml(v.wie || '-')+'</span></div>' +
          '<div class="sub" data-nr>' +
            (v.tot ? T('bo.vak.tot','geldig tot')+' '+escHtml(v.tot) : T('bo.vak.geendatum','geen einddatum')) +
            (v.toelichting ? ' · '+escHtml(v.toelichting) : '') + '</div></div>' +
        /* Het NUMMER staat er niet bij. Het ligt in de identiteitskluis, en die
           gaat alleen open met een reden die in het inzagejournaal landt en waar
           de betrokkene bericht van krijgt. Een lijst die het nummer gewoon
           toont, zou van elke blik een ongemerkte blik maken. */
        '<button class="vbtn" data-nummer>'+T('bo.vak.nummer','Nummer inzien')+'</button>' +
        '<button class="vbtn ok" data-teken>'+T('bo.vak.teken','Gezien en aftekenen')+'</button>' +
      '</div>';
    el.innerHTML = (open.length ? open.map(rij).join('')
      : '<div class="empty">'+T('bo.vak.leeg','Geen openstaande vakbewijzen.')+'</div>') +
      /* Wat er BINNENKORT afloopt hoort op hetzelfde bord: zonder die blik
         merkt een zaak het verlopen pas op de ochtend dat er iemand niet meer
         naar binnen kan. */
      (verlopend.length ? '<div class="sub vkop">' +
        T('bo.vak.verlopend','Loopt binnen 60 dagen af') + '</div>' + verlopend.map(v =>
        '<div class="vrow"><div class="vi"><div class="nm">'+escHtml(vakLabel(v.wat)) +
          ' <span class="bij">· '+escHtml(v.wie || '-')+'</span></div>' +
          '<div class="sub">'+T('bo.vak.tot','geldig tot')+' '+escHtml(v.tot || '')+'</div></div>' +
        '<button class="vbtn no" data-intrek data-sleutel="'+escHtml(v.sleutel)+'" data-wat="'+escHtml(v.wat)+'">' +
          T('bo.vak.intrek','Intrekken')+'</button></div>').join('') : '');

    el.querySelectorAll('[data-teken]').forEach(b => b.addEventListener('click', e => {
      const row = e.target.closest('.vrow');
      teken(row.dataset.sleutel, row.dataset.wat);
    }));
    el.querySelectorAll('[data-nummer]').forEach(b => b.addEventListener('click', e => {
      const row = e.target.closest('.vrow');
      nummerInzien(row);
    }));
    el.querySelectorAll('[data-intrek]').forEach(b => b.addEventListener('click', e =>
      intrek(e.target.dataset.sleutel, e.target.dataset.wat)));
  }

  /* Wat vakspecialisten in RTG School afkeurden (kern/leerstof-nakijk.js). Alleen
     lezen: verbeteren gebeurt in de leerlijn zelf, en dan vervalt het oordeel. */
  async function loadLeerstofAfgekeurd(){
    const el = document.getElementById('leerstofAfgekeurd'); if (!el) return;
    let r;
    try { r = await call('/office/leerstof/afgekeurd'); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    el.innerHTML = r.lijst.length ? r.lijst.map(x => '<div class="vrow"><div class="vi"><div class="nm">'+escHtml(x.wat)+'</div>' +
      x.redenen.map(t => '<div class="sub">'+escHtml(t)+'</div>').join('')+'</div></div>').join('')
      : '<div class="empty">'+T('bo.leerstof.leeg','Geen afgekeurde leerstof.')+'</div>';
  }

  /* De leesbare naam van een soort. De lijst komt van de server (het register in
     kern/persoonseis-lijst.js); valt die weg, dan tonen we de id -- lelijker,
     maar nooit een leeg vakje waar een mens op moet gokken. */
  let VAK_SOORTEN = null;
  const vakLabel = id => (VAK_SOORTEN && VAK_SOORTEN[id] && VAK_SOORTEN[id].naam) || id;

  /* HET NUMMER OPVRAGEN. De reden wordt hier GEVRAAGD en niet verzonnen; de
     server weigert een lege of nietszeggende reden met 400. Wat er terugkomt
     zetten we in de rij zelf, met de grens eronder -- zodat wie het leest ook
     ziet dat de betrokkene hier bericht van heeft gekregen. */
  async function nummerInzien(row){
    const reden = prompt(T('bo.vak.reden','Waarvoor heeft u dit nummer nodig? De betrokkene krijgt uw reden te zien.'));
    if (reden === null) return;
    let r;
    try { r = await call('/office/vakbewijs/nummer', { sleutel: row.dataset.sleutel, wat: row.dataset.wat, reden: (reden||'').trim() }); }
    catch(e){ alert(e.message); return; }
    const sub = row.querySelector('[data-nr]');
    if (sub) sub.innerHTML = '<b>'+escHtml(r.nummer || T('bo.vak.geennr','zonder nummer'))+'</b> · ' + sub.innerHTML +
      '<div class="vgrens">'+escHtml(r.grens || '')+'</div>';
    const knop = row.querySelector('[data-nummer]'); if (knop) knop.remove();
  }

  /* GEEN NAAMVELD (11 oktober 2026). De server neemt wie aftekent uit de
     SESSIE en negeert een getypte naam; een prompt om "uw naam" suggereerde dat
     die naam telde. Nu een bevestiging, en de aftekening staat op uw inlog. */
  async function teken(sleutel, wat){
    if (!confirm(T('bo.vak.bevestig','U tekent af dat dit stuk is gezien. Dat gebeurt onder uw eigen inlog, niet onder een getypte naam. Doorgaan?'))) return;
    try {
      const r = await call('/office/vakbewijs/teken', { sleutel, wat });
      /* De grens die de server meestuurt tonen we letterlijk. Wie aftekent moet
         weten wat hij WEL en NIET vastlegt: dat het stuk er is, niet dat het
         klopt. RTG is geen inspectie. */
      if (r && r.grens) alert(r.grens);
    } catch(e){ alert(e.message); return; }
    loadVakbewijzen();
  }

  async function intrek(sleutel, wat){
    const reden = prompt(T('bo.vak.waarom','Waarom trekt u dit stuk in? (bijvoorbeeld: doorgehaald in het register)'));
    if (reden === null) return;
    // wie intrekt komt uit de sessie (zie teken hierboven); geen naamveld
    try { await call('/office/vakbewijs/intrek', { sleutel, wat, reden: reden.trim() }); }
    catch(e){ alert(e.message); return; }
    loadVakbewijzen();
  }
  /* ---- backoffice, deel 01e: LOPENDE LIDMAATSCHAPPEN ----
     Onder de wachtrij van aanmeldingen: wat er na het akkoord nog mensenwerk is. Een termijn
     aftekenen (een bevestiging dat het geld er is, geen incasso), een lidmaatschap verlengen en
     een bewijsstuk nakijken. De server zegt wie er aandacht vraagt; hier wordt niets gerekend. */
  const lmDag = iso => iso ? new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  async function loadLidmaatschappen(el){
    let b, g, h;
    try { b = await call('/aanmelding/betalingen', { aandacht: true }); g = await call('/aanmelding/bewijs/open', {}); h = await call('/aanmelding/bewijs/herkeuring', {}); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const stukken = (g.open || []).map(s => '<div class="vrow" data-stuk="'+escHtml(s.id)+'"><div class="vi"><div class="nm">'+escHtml(s.naam || s.vraag)+'</div>' +
      '<div class="sub">'+T('bo.lm.stuk','Bewijsstuk')+': '+escHtml([s.soort, s.nummer].filter(Boolean).join(' · '))+(s.geldigTot ? ' · '+T('bo.lm.geldig','geldig tot')+' '+lmDag(s.geldigTot) : '')+'</div></div>' +
      '<button class="vbtn ok" data-stukok>'+T('bo.lm.gezien','Gezien')+'</button><button class="vbtn no" data-stukno>'+T('bo.lm.nietgoed','Niet goed')+'</button></div>');
    const loopt = (h.herkeuring || []).map(s => '<div class="vrow"><div class="vi"><div class="nm">'+escHtml(s.naam || s.vraag)+'</div><div class="sub">' +
      (s.verlopen ? T('bo.lm.verlopen','Bewijsstuk verlopen op') : T('bo.lm.looptaf','Bewijsstuk loopt af op'))+' '+lmDag(s.geldigTot)+'</div></div></div>');
    const leden = (b.lidmaatschappen || []).map(l => {
      const t = l.termijnen.find(x => x.open);
      return '<div class="vrow" data-lid="'+escHtml(l.aanmeldingId)+'" data-einde="'+escHtml(l.contract ? l.contract.einde : '')+'"><div class="vi"><div class="nm">'+escHtml(l.naam)+' <span class="s-1caek87">· '+escHtml(l.pasNaam)+'</span></div>' +
        (l.contract ? '<div class="sub">'+T('bo.lm.tot','Loopt tot')+' '+lmDag(l.contract.einde)+'</div>' : '') +
        (t ? '<div class="sub">'+T('bo.lm.termijn','Termijn')+' '+t.maand+' · '+lmDag(t.vervalt)+(t.bedrag != null ? ' · € '+Number(t.bedrag).toLocaleString(document.documentElement.lang || undefined, { minimumFractionDigits: 2 }) : '')+'</div>' : '')+'</div>' +
        (t ? '<button class="vbtn ok" data-voldaan="'+t.maand+'">'+T('bo.lm.voldaan','Betaling ontvangen')+'</button>' : '') +
        (l.verlengen ? '<button class="vbtn" data-verleng>'+T('bo.lm.verleng','Verlengen')+'</button>' : '')+'</div>';
    });
    const alles = stukken.concat(loopt, leden);
    el.innerHTML = '<h2>'+T('bo.lm.kop','Lopende lidmaatschappen')+'</h2>' + (alles.join('') || '<div class="empty">'+T('bo.lm.leeg','Niets dat nu aandacht vraagt.')+'</div>');
    const doe = async (knop, pad, body) => {
      knop.disabled = true;
      try { await call(pad, body); } catch(e){ alert(e.message); }
      loadLidmaatschappen(el);
    };
    el.querySelectorAll('[data-stuk]').forEach(r => {
      r.querySelector('[data-stukok]').addEventListener('click', e => doe(e.currentTarget, '/aanmelding/bewijs/teken', { id: r.dataset.stuk }));
      r.querySelector('[data-stukno]').addEventListener('click', e => {
        const knop = e.currentTarget, reden = prompt(T('bo.lm.waarom','Wat is er niet goed? De aanvrager leest dit.'));
        if (reden !== null) doe(knop, '/aanmelding/bewijs/weiger', { id: r.dataset.stuk, reden });
      });
    });
    el.querySelectorAll('[data-lid]').forEach(r => {
      const v = r.querySelector('[data-voldaan]'), l = r.querySelector('[data-verleng]');
      if (v) v.addEventListener('click', () => { if (confirm(T('bo.lm.zeker','Staat deze betaling echt op de rekening? Aftekenen is niet terug te draaien.')))
        doe(v, '/aanmelding/termijn-voldaan', { id: r.dataset.lid, maand: Number(v.dataset.voldaan) }); });
      if (l) l.addEventListener('click', () => {
        const prijs = prompt(T('bo.lm.prijs','Verlengen met een nieuwe periode. Nieuw maandbedrag in euro? Laat leeg om de prijs gelijk te houden.'), '');
        if (prijs !== null) doe(l, '/aanmelding/verleng', { id: r.dataset.lid, einde: r.dataset.einde, euro: prijs.trim() ? prijs.trim().replace(',', '.') : undefined });
      });
    });
  }
  // ---- paspoort-incidenten: RTG beoordeelt of een opgeeiste identiteit vrijkomt ----
  async function loadIncidenten(){
    const el = document.getElementById('incidenten'); if (!el) return;
    let inc = [];
    try { inc = (await call('/office/incidenten', { alleen: 'open' })).incidenten || []; } catch(e){ return; }
    el.innerHTML = inc.length ? inc.map(i =>
      '<div class="vrow" data-id="'+i.id+'">' +
        '<div class="vi"><div class="nm">'+escHtml(i.codenaam||'\u2013')+' <span class="s-1caek87">· '+escHtml(i.supplierName)+' · '+escHtml(i.gevraagdNiveau)+'</span></div>' +
          '<div class="sub">'+escHtml(i.reden)+'</div></div>' +
        '<button class="vbtn ok" data-vrij>'+T('bo.release','Vrijgeven')+'</button>' +
        '<button class="vbtn no" data-afw>'+T('bo.declineinc','Afwijzen')+'</button>' +
      '</div>').join('') : '<div class="empty">'+T('bo.noinc','Geen openstaande incidenten.')+'</div>';
    el.querySelectorAll('.vrow').forEach(row => {
      const id = row.dataset.id;
      row.querySelector('[data-vrij]').addEventListener('click', () => decideInc(id, 'vrijgeven'));
      row.querySelector('[data-afw]').addEventListener('click', () => decideInc(id, 'afwijzen'));
    });
  }
  async function decideInc(id, besluit){
    try { await call('/office/incident/beslis', { id, besluit }); } catch(e){ alert(e.message); return; }
    loadIncidenten();
  }

  // ---- Salon-naleving: welke partners hebben (g)een compleet profiel ----
  async function loadSalonNaleving(){
    const el = document.getElementById('salonNaleving'); if (!el) return;
    let d;
    try { d = await call('/office/salon-naleving', {}); } catch(e){ return; }
    const kop = '<div class="vrow"><div class="vi"><div class="nm">'+d.compleet+' / '+d.totaal+' '+T('bo.saloncompleet','profielen compleet')+'</div>'+
      '<div class="sub">'+(d.achter.length ? d.achter.length+' '+T('bo.salonachter','partner(s) nog niet zichtbaar voor leden') : T('bo.salonok','alle partners zijn zichtbaar'))+'</div></div></div>';
    const rows = (d.partners || []).map(p =>
      '<div class="vrow"><div class="vi"><div class="nm">'+(p.compleet?'✓':'⚠')+' '+escHtml(p.name)+' <span class="s-1caek87">· '+escHtml(p.type)+'</span></div>'+
      '<div class="sub">'+(p.bio?'✓':'✗')+' bio · '+(p.foto?'✓':'✗')+' foto · '+p.items+' '+T('bo.salonitems','items')+' · '+p.volgers+' '+T('bo.salonvolgers','volgers')+'</div></div></div>').join('');
    el.innerHTML = kop + rows;
  }

  // ---- Salon-ontmoetingen: lopende afspraken met live-locatie en SOS ----
  async function loadOntmoetingen(){
    const el = document.getElementById('ontmoetOffice'); if (!el) return;
    let d;
    try { d = await call('/office/ontmoetingen', {}); } catch(e){ return; }
    if (!d.dates || !d.dates.length){ el.innerHTML = '<div class="empty">'+T('bo.ontgeen','Geen lopende afspraken.')+'</div>'; return; }
    el.innerHTML = d.dates.map(dt => {
      const nood = dt.sos && dt.sos.length;
      const namen = dt.deelnemers.map(p => escHtml(p.codenaam) + (p.getekend ? ' ✓' : '')).join(' · ');
      const pos = dt.deelnemers.filter(p => p.pos).map(p => escHtml(p.codenaam) + ': ' + p.pos.lat.toFixed(4) + ', ' + p.pos.lng.toFixed(4)).join(' · ') || T('bo.ontgeenpos','nog geen locatie');
      const status = dt.status === 'noodgeval' ? ''+T('bo.ontnood','NOODGEVAL') : dt.status === 'actief' ? ''+T('bo.ontactief','loopt') : ''+T('bo.onttekenen','wacht op tekenen');
      let sosBlok = '';
      if (nood) sosBlok = dt.sos.map(s => {
        const teksten = (s.teksten || []).map(t =>
          '<div class="sub"><b>'+escHtml(t.door)+'</b>: '+escHtml(t.tekst)+' <span class="geraden">('+T('bo.onthandmatig','handmatig getypt')+')</span></div>').join('');
        return '<div class="s-1d6sgl7">'+
          '<b class="s-1l3c0pq">'+escHtml(s.door)+'</b> · '+escHtml(s.bericht)+teksten+
          '<div class="s-15zpg3n">'+
          '<button class="vbtn ok" data-live="'+dt.id+'" data-naam="'+escHtml(s.door)+'">'+T('bo.ontlive','Live meekijken')+'</button>'+
          '<a class="vbtn s-16ipkp2" href="tel:112">'+T('bo.ont112','Bel 112')+'</a>'+
          '<button class="vbtn" data-sosaf="'+dt.id+'" data-sosid="'+s.id+'">'+T('bo.ontsosaf','SOS afgehandeld')+'</button>'+
          '</div></div>';
      }).join('');
      return '<div class="vrow ' + (nood ? 's-1o5v06e' : '') + '"><div class="vi s-186m9vs">'+
        '<div class="nm">'+RTGGlyf.tekst(dt.icon)+' '+escHtml(dt.activiteitLabel)+' <span class="s-1caek87">· '+namen+'</span></div>'+
        '<div class="sub">'+status+' · '+pos+'</div>'+ sosBlok +'</div></div>';
    }).join('');
    el.querySelectorAll('[data-sosaf]').forEach(b => b.addEventListener('click', async () => {
      try { await call('/office/ontmoeting/sos-af', { dateId: b.dataset.sosaf, sosId: b.dataset.sosid }); loadOntmoetingen(); } catch(e){ alert(e.message); }
    }));
    el.querySelectorAll('[data-live]').forEach(b => b.addEventListener('click', () => ontLiveWacht(b.dataset.live, b.dataset.naam)));
  }
  /* Live meekijken bij een SOS: het lid stuurt een WebRTC-aanbod via de office-
     stream ('ontmoeting-signaal'); wij openen het beeld en antwoorden terug. */
  let ontPc = null, ontLiveDate = null, ontIce = null;
  async function ontHaalIce(){ try { ontIce = (await API.call('/ice', {})).iceServers; } catch(e){ ontIce = [{ urls:'stun:stun.l.google.com:19302' }]; } return ontIce; }
  function ontLiveWacht(dateId, naam){
    ontLiveDate = dateId;
    $('#ontLiveNaam').textContent = '' + naam;
    $('#ontLiveStatus').textContent = T('bo.ontwacht','Wachten op het camerabeeld van het lid…');
    $('#ontLiveVid').srcObject = null;
    $('#ontLiveScrim').classList.remove('h-weg');
  }
  function ontLiveSluit(){
    $('#ontLiveScrim').classList.add('h-weg');
    const baan = $('#ontLiveTekst');
    if (baan){ baan.hidden = true; while (baan.firstChild) baan.removeChild(baan.firstChild); }
    if (ontPc){ try { ontPc.close(); } catch(e){} ontPc = null; }
    ontLiveDate = null;
  }
  async function opOntSignaal(d){
    if (!d || !d.payload || (ontLiveDate && d.dateId !== ontLiveDate)) return;
    // een nieuw aanbod: open het scherm als dat nog niet openstaat
    if (d.payload.sdp && d.payload.sdp.type === 'offer'){
      ontLiveDate = d.dateId;
      if ($('#ontLiveScrim').classList.contains('h-weg')){ $('#ontLiveNaam').textContent = '' + (d.codenaam||'SOS'); $('#ontLiveScrim').classList.remove('h-weg'); }
      await ontHaalIce();
      if (ontPc){ try { ontPc.close(); } catch(e){} }
      ontPc = new RTCPeerConnection({ iceServers: ontIce || [{ urls:'stun:stun.l.google.com:19302' }] });
      ontPc.ontrack = e => { $('#ontLiveVid').srcObject = e.streams[0]; $('#ontLiveStatus').textContent = T('bo.ontlivenu','Live beeld en geluid van het lid.'); };
      ontPc.onicecandidate = e => { if (e.candidate) call('/office/ontmoeting/signaal', { dateId: d.dateId, naarKey: d.van, payload: { ice: e.candidate } }).catch(()=>{}); };
      await ontPc.setRemoteDescription(new RTCSessionDescription(d.payload.sdp));
      const ans = await ontPc.createAnswer();
      await ontPc.setLocalDescription(ans);
      await call('/office/ontmoeting/signaal', { dateId: d.dateId, naarKey: d.van, payload: { sdp: ontPc.localDescription } });
    } else if (d.payload.ice && ontPc){
      try { await ontPc.addIceCandidate(new RTCIceCandidate(d.payload.ice)); } catch(e){}
    } else if (d.payload.tekst){
      /* LIVE TEKST VAN HET LID. Een regel kan handmatig zijn getypt of lokaal
         zijn omgezet uit spraak. Beide reizen langs hetzelfde afgeschermde
         SOS-kanaal, maar de bron blijft zichtbaar: een noodkamer mag een
         onzekere transcriptie nooit als eigen woorden presenteren. */
      ontLiveDate = d.dateId;
      if ($('#ontLiveScrim').classList.contains('h-weg')){
        $('#ontLiveNaam').textContent = '' + (d.codenaam||'SOS');
        $('#ontLiveStatus').textContent = d.payload.bron === 'handmatig'
          ? T('bo.onttekstnu','Handmatig tekstbericht van het lid.')
          : T('bo.onttekstauto','Automatisch omgezette tekst van het lid.');
        $('#ontLiveScrim').classList.remove('h-weg');
      }
      const baan = $('#ontLiveTekst');
      if (baan){
        baan.hidden = false;
        const r = document.createElement('p');
        r.textContent = String(d.payload.tekst).slice(0, 400);
        const merk = document.createElement('span');
        merk.textContent = d.payload.bron === 'handmatig' ? ' (handmatig getypt)' : ' (automatisch omgezet)';
        merk.className = d.payload.bron === 'handmatig' ? '' : 'geraden';
        r.appendChild(merk);
        baan.appendChild(r);
        while (baan.children.length > 60) baan.removeChild(baan.firstChild);
        baan.scrollTop = baan.scrollHeight;
      }
    }
  }
  document.getElementById('ontLiveClose').addEventListener('click', ontLiveSluit);

  let convData = [], convUser = null;
  async function loadConcierge(){
    try { convData = (await call('/office/conversations')).conversations || []; } catch(e){ return; }
    $('#concierge').innerHTML = convData.length ? convData.map(c =>
      '<div class="vrow" data-uid="'+c.userId+'"><div class="vi"><div class="nm">'+escHtml(c.codename)+
        ' <span class="s-1caek87">· '+escHtml(c.tier)+'</span>'+
        (c.needsConcierge?' <span class="pill nieuw">'+T('bo.waiting','wacht')+'</span>':'')+'</div>'+
        '<div class="sub">'+(c.lastFrom==='concierge'?'↩ ':'')+escHtml((c.last||'').slice(0,55))+'</div></div>'+
        '<button class="vbtn ok" data-open>'+T('bo.open','Open')+'</button></div>'
    ).join('') : '<div class="empty">'+T('bo.noconv','Nog geen gesprekken.')+'</div>';
    $('#concierge').querySelectorAll('.vrow').forEach(row =>
      row.querySelector('[data-open]').addEventListener('click', () => openThread(Number(row.dataset.uid))));
    if (convUser && $('#convScrim').classList.contains('open')) openThread(convUser);
  }
  // Vertrouwenslijn: personeel van partners bereikt hier vertrouwelijk de
  // vertrouwenspersoon van RTG; de werkgever ziet deze gesprekken nooit.
  let trustData = [], trustId = null;
  async function loadTrust(){
    try { trustData = (await call('/office/trust')).threads || []; } catch(e){ return; }
    $('#trustList').innerHTML = trustData.length ? trustData.map(t =>
      '<div class="vrow"><div class="vi"><div class="nm">'+escHtml(t.name)+' <span class="s-1caek87">· '+escHtml(t.company)+'</span>'+
      (t.open?' <span class="pill nieuw">'+T('bo.waiting','wacht')+'</span>':'')+'</div>'+
      '<div class="sub">'+escHtml(((t.messages[t.messages.length-1]||{}).text||'').slice(0,55))+'</div></div>'+
      '<button class="vbtn ok" data-trust="'+t.id+'">'+T('bo.open','Open')+'</button></div>'
    ).join('') : '<div class="empty">'+T('bo.notrust','Geen berichten. De vertrouwenslijn is er voor het personeel van partners; werkgevers zien hier niets van.')+'</div>';
    $('#trustList').querySelectorAll('[data-trust]').forEach(b => b.addEventListener('click', () => openTrustThread(b.dataset.trust)));
    if (trustId && $('#convScrim').classList.contains('open')) openTrustThread(trustId);
  }
  function openTrustThread(id){
    const t = trustData.find(x => x.id === id); if (!t) return;
    trustId = id; convUser = null;
    $('#convWho').textContent = '' + t.name + ' · ' + t.company;
    $('#convBody').innerHTML = t.messages.map(m =>
      '<div class="cmsg '+(m.from==='staff'?'in':'out')+'">'+escHtml(m.text)+'</div>').join('');
    $('#convScrim').classList.add('open');
    setTimeout(()=>{ const b=$('#convBody'); b.scrollTop=b.scrollHeight; }, 30);
  }

  function openThread(uid){
    const c = convData.find(x => x.userId === uid); if (!c) return;
    convUser = uid;
    trustId = null;
    $('#convWho').textContent = c.codename + ' · ' + c.tier;
    $('#convBody').innerHTML = c.messages.map(m =>
      '<div class="cmsg '+(m.from==='member'?'in':'out')+'">'+escHtml(m.text)+'</div>'
    ).join('');
    $('#convScrim').classList.add('open');
    setTimeout(()=>{ const b=$('#convBody'); b.scrollTop=b.scrollHeight; }, 30);
  }
  $('#convClose').addEventListener('click', () => { $('#convScrim').classList.remove('open'); trustId = null; });
  $('#convScrim').addEventListener('click', () => { $('#convScrim').classList.remove('open'); trustId = null; });
  $('#convReply').addEventListener('submit', async e => {
    e.preventDefault();
    const t = $('#convText').value.trim(); if (!t) return;
    if (trustId){
      try { await call('/office/trust/reply', { id: trustId, text: t }); $('#convText').value=''; await loadTrust(); openTrustThread(trustId); refresh(); }
      catch(e2){ alert(e2.message); }
      return;
    }
    if (!convUser) return;
    try { convData = (await call('/office/reply', { userId: convUser, text: t })).conversations || convData; $('#convText').value=''; openThread(convUser); loadConcierge(); }
    catch(e2){ alert(e2.message); }
  });

  function render(){
    const st2 = state.stats || {};
    const alerts = state.alerts || [];
    // globale zoekfilter: een veld dat door alle lijsten heen zoekt
    const q = (($('#zoekInp')||{}).value || '').trim().toLowerCase();
    const past = function(){ return !q || [].slice.call(arguments).join(' ').toLowerCase().includes(q); };
    $('#stat').innerHTML =
      '<div class="b"><div class="l">'+T('bo.partners','Partners')+'</div><div class="v">'+state.suppliers.length+'</div></div>' +
      '<div class="b"><div class="l">'+T('bo.livenu','Nu onderweg')+'</div><div class="v">'+(st2.liveNu||0)+'</div></div>' +
      '<div class="b"><div class="l">'+T('bo.today','Vandaag')+'</div><div class="v a">'+(st2.omzetVandaag == null && st2.omzetStand ? T('bo.klein','te kleine groep') : (st2.aantalVandaag||0)+' · '+eur(st2.omzetVandaag||0))+'</div></div>' +
      '<div class="b"><div class="l">'+T('bo.weekrev','Weekomzet')+'</div><div class="v g">'+(st2.omzetWeek == null && st2.omzetStand ? T('bo.klein','te kleine groep') : eur(st2.omzetWeek||0))+'</div></div>' +
      '<div class="b"><div class="l">RTFoundation</div><div class="v g">'+eur(st2.foundation||0)+'</div></div>' +
      (st2.fondsAfdracht ? '<div class="b"><div class="l">'+T('bo.rtfteStorten','RTF af te dragen')+'</div><div class="v'+(st2.fondsAfdracht.teStorten>0 && !st2.fondsAfdracht.iban?' a':' g')+'">'+eur(st2.fondsAfdracht.teStorten||0)+'</div><div class="sub">'+(st2.fondsAfdracht.iban?(T('bo.rtfNaar','naar')+' '+escHtml(st2.fondsAfdracht.iban)):T('bo.rtfGeenIban','IBAN nog niet ingesteld'))+'</div></div>' : '') +
      (st2.muntOntvangst && st2.muntOntvangst.aan ? '<div class="b"><div class="l">'+T('bo.munt','Munten (in euro)')+'</div><div class="v g">'+eur(st2.muntOntvangst.ontvangen||0)+'</div>'+(st2.muntOntvangst.wacht?'<div class="sub">'+st2.muntOntvangst.wacht+' '+T('bo.muntWacht','openstaand')+'</div>':'')+'</div>' : '') +
      '<div class="b"><div class="l">'+T('bo.actions','Open acties')+'</div><div class="v'+(alerts.some(a=>a.level==='rood')?' a':'')+'">'+alerts.length+'</div></div>';

    // actiecentrum: vastgelopen zaken bovenaan, met een herinneringsknop
    $('#alertList').innerHTML = alerts.length ? alerts.map(a => {
      const koeling = a.nudgedAt && (Date.now() - new Date(a.nudgedAt)) < 10*60000;
      const knop = (a.kind === 'order' || a.kind === 'ride')
        ? (koeling ? '<span class="pill klaar">'+T('bo.nudged','herinnerd')+'</span>'
                   : '<button class="vbtn ok" data-nudge="'+a.ref+'" data-nkind="'+a.kind+'">'+T('bo.nudge','Stuur herinnering')+'</button>')
        : '';
      return '<div class="alert '+a.level+'"><span class="lv"></span><div class="tx">'+escHtml(a.text)+'</div>'+knop+'</div>';
    }).join('') : '<div class="empty">✓ '+T('bo.noalerts','Alles loopt. Vastgelopen bestellingen, wachtende leden en open beoordelingen verschijnen hier vanzelf.')+'</div>';
    $('#alertList').querySelectorAll('[data-nudge]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await call('/office/nudge', { ref: b.dataset.nudge, kind: b.dataset.nkind }); await refresh(); }
      catch(e){ alert(e.message); b.disabled = false; }
    }));

    // partnerprestaties: omzetranglijst met open werk en gemiddelde ritduur
    const perf = state.performance || [];
    const maxOmzet = Math.max.apply(null, perf.map(p=>p.omzet).concat([1]));
    const medaille = ['1.','2.','3.'];
    $('#perfList').innerHTML = perf.length ? perf.filter(p => past(p.name, p.code, p.type)).map((p, i) =>
      '<div class="row"><div class="r1"><div class="s-1ujuoye"><div class="nm">'+(medaille[i]||'')+' '+p.name+
        ' <span class="s-1caek87">· '+p.code+'</span></div>'+
        '<div class="sub">'+p.aantal+' '+T('bo.trans','transactie(s)')+' · '+p.openNu+' '+T('bo.opennow','nu open')+
        (p.gemMin!=null?' · Ø '+p.gemMin+' '+T('bo.minride','min per rit'):'')+'</div>'+
        '<div class="perfbar"><i style="width:'+Math.max(2, Math.round(p.omzet/maxOmzet*100))+'%;"></i></div></div>'+
        '<div class="amt g">'+eur(p.omzet)+'</div></div></div>'
    ).join('') : '<div class="empty">'+T('bo.noperf','Nog geen partnercijfers.')+'</div>';

    // omzet per dag: de laatste zeven dagen als staafjes, vandaag uitgelicht
    const wk = state.week || [];
    // een dag onder de groepsgrens (minder dan vijf zaken) draagt geen bedrag: dan een streepje en geen balk
    const maxDag = Math.max.apply(null, wk.map(d=>d.omzet||0).concat([1]));
    $('#weekChart').innerHTML = wk.map((d, i) =>
      '<div class="cb'+(i===wk.length-1?' vandaag':'')+'" title="'+d.aantal+' '+T('bo.trans','transactie(s)')+'">'+
      '<b>'+(d.omzet == null && d.stand ? T('bo.kleinKort','klein') : (d.omzet?eur(d.omzet):'·'))+'</b><i style="height:'+Math.max(2, Math.round((d.omzet||0)/maxDag*72))+'%;"></i><span>'+d.label+'</span></div>'
    ).join('');

    const live = (state.live || []).filter(g => past(g.codename, (g.dest&&g.dest.name)||'', (g.partners||[]).join(' ')));
    $('#liveList').innerHTML = live.length ? live.map(g =>
      '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(g.codename)+
        (g.dest?' <span class="s-rv1n8c">· '+T('bo.to','naar')+' '+escHtml(g.dest.name)+'</span>':'')+'</div>'+
        '<div class="sub">'+(g.arrived?'✓ '+T('bo.arrived','gearriveerd'):T('bo.onthemove','onderweg')+' ('+T('bo.mode.'+g.mode, g.mode==='walking'?'lopend':g.mode==='flying'?'vliegend':'rijdend')+')')+
        ' · '+escHtml((g.partners||[]).join(', '))+'</div></div>'+
        '<span class="pill '+(g.arrived?'klaar':'bereiding')+'">'+(g.arrived?T('bo.arrived','gearriveerd'):T('bo.live','live'))+'</span></div></div>'
    ).join('') : '<div class="empty">'+T('bo.nolive','Niemand is nu onderweg. Zodra een lid een reis live zet, ziet u hier waar zij zijn en met welke partners.')+'</div>';

    const prijzen = state.prices.filter(p => past(p.supplierName, p.service));
    $('#prices').innerHTML = prijzen.length ? prijzen.map(p =>
      '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(p.supplierName)+'</div><div class="sub">'+escHtml(p.service)+' · '+timeAgo(p.at)+'</div></div><div class="amt g">'+eur(p.price)+'</div></div></div>'
    ).join('') : '<div class="empty">'+T('bo.noprices','Nog geen prijzen. Zodra een partner een dynamische prijs doorgeeft, verschijnt die hier live.')+'</div>';

    // tijdlijn (bestellingen & ritten) komt gepagineerd van de server
    renderTimeline();
    const totals = state.totals || {};
    $('#liveTot').textContent = totals.live > (state.live || []).length ? (state.live || []).length + ' ' + T('bo.van', 'van') + ' ' + totals.live : '';

    const apps = (state.applications || []).filter(x => past(x.name, x.func, x.company));
    $('#appsList').innerHTML = apps.length ? apps.map(x => {
      const pc = x.status==='nieuw'?'nieuw':x.status==='aangenomen'?'klaar':'bereiding';
      const st = x.status==='nieuw'?T('bo.ap.new','nieuw'):x.status==='aangenomen'?T('bo.ap.hired','aangenomen'):T('bo.ap.rejected','afgewezen');
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(x.name)+' <span class="s-rv1n8c">· '+escHtml(x.func)+'</span>'+
        (x.viaRTG?' <span class="s-1unsk08">RTG</span>':'')+'</div>'+
        '<div class="sub">'+escHtml(x.company)+' · '+timeAgo(x.at)+'</div></div>'+
        '<span class="pill '+pc+'">'+st+'</span></div></div>';
    }).join('') : '<div class="empty">'+T('bo.noapps','Nog geen sollicitaties. Kandidaten solliciteren via de partner-apps, RTG-leden via de leden-app met hun cv.')+'</div>';

    const pas = (state.partnerApplications || []).filter(x => past(x.company, x.type, x.city, x.contactName,
      x.registratie && (x.registratie.nummer || x.registratie.kvkNummer), x.registratie && x.registratie.landNaam));
    $('#paList').innerHTML = pas.length ? pas.map(x => {
      const pc = x.status==='nieuw'?'nieuw':x.status==='goedgekeurd'?'klaar':'bereiding';
      const st = x.status==='nieuw'?T('bo.pa.new','nieuw'):x.status==='goedgekeurd'?T('bo.pa.ok','goedgekeurd'):T('bo.pa.no','afgewezen');
      const toel = x.toelating || null;
      const eisen = toel && Array.isArray(toel.eisen) ? toel.eisen : [];
      const eisKlaar = e => ['geverifieerd','niet_van_toepassing'].includes(e.status) &&
        !(e.gecontroleerd&&e.gecontroleerd.geldigTot&&Date.parse(e.gecontroleerd.geldigTot)<Date.now());
      const open = eisen.filter(e => !eisKlaar(e));
      const controleHtml = toel ? '<div class="s-1aiwwx5">'+eisen.map(e => {
        const klaar = eisKlaar(e);
        const verlopen = e.status==='geverifieerd'&&!klaar;
        const referentie = e.gecontroleerd && e.gecontroleerd.referentie || e.referentie || '';
        return '<div style="border-left:2px solid '+(klaar?'var(--green)':e.status==='afgekeurd'?'#df6b7d':'var(--gold)')+';padding-left:.55rem;">'+
          '<div class="sub"><b class="s-1pvgdpg">'+(klaar?'✓ ':e.status==='afgekeurd'?'✕ ':'○ ')+escHtml(e.label)+'</b> · '+escHtml(e.status)+
          (verlopen?' · verlopen':'')+(referentie?' · '+escHtml(referentie):'')+'</div>'+
          (x.status==='nieuw'&&!klaar?'<div class="s-1obp109"><button class="vbtn ok" data-pactl="'+x.id+'" data-paeis="'+e.id+'">'+T('bo.pa.check','Controleren')+'</button>'+
            (e.magNietVanToepassing?'<button class="vbtn" data-panvt="'+x.id+'" data-paeis="'+e.id+'">N.v.t.</button>':'')+'</div>':'')+'</div>';
      }).join('')+'</div>' : '<div class="sub" style="color:#df6b7d;margin-top:.45rem;">Oude aanvraag zonder toelatingsdossier · opnieuw laten aanvragen</div>';
      const reg = x.registratie || {};
      const pre = reg.voorcontrole || {};
      const regNummer = reg.nummer || reg.kvkNummer || '';
      const regTitel = (reg.landNaam || (reg.kvkNummer ? 'Nederland' : '')) + (reg.regioOfStaat ? ' · ' + reg.regioOfStaat : '');
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(x.company)+' <span class="s-rv1n8c">· '+escHtml(x.type)+' · '+escHtml(x.city)+'</span></div>'+
        '<div class="sub">'+escHtml(x.contactName)+' · '+escHtml(x.email)+(x.phone?' · '+escHtml(x.phone):'')+' · '+timeAgo(x.at)+
          (regNummer?'<br>'+escHtml(regTitel)+' · registratie '+escHtml(regNummer)+(reg.vestigingsnummer?' · vestiging '+escHtml(reg.vestigingsnummer):'')+' · voorcontrole '+escHtml(pre.status||'handmatig'):'')+
          (reg.registerBron?'<br><a href="'+escHtml(reg.registerBron)+'" target="_blank" rel="noopener">Open officieel register</a>':'')+
          (x.note?'<br>"'+escHtml(x.note.slice(0,120))+'"':'')+(x.code?' · code '+escHtml(x.code):'')+'</div>'+controleHtml+'</div>'+
        (x.status==='nieuw'
          ? '<div class="s-qwtwh">'+(toel&&open.length===0?'<button class="vbtn ok" data-paok="'+x.id+'">'+T('bo.pa.approve','Goedkeuren')+'</button>':'<span class="pill nieuw">'+(toel?open.length+' open':'geblokkeerd')+'</span>')+'<button class="vbtn" data-pano="'+x.id+'">'+T('bo.pa.reject','Afwijzen')+'</button></div>'
          : '<span class="pill '+pc+'">'+st+'</span>')+
        '</div></div>';
    }).join('') : '<div class="empty">'+T('bo.nopa','Nog geen aanvragen. Bedrijven melden zich aan via de pagina "Partner worden" op de site.')+'</div>';
    document.querySelectorAll('[data-pactl]').forEach(b => b.addEventListener('click', async () => {
      const referentie = prompt('Welke officiële bron, registerverwijzing of controle-uitkomst is geraadpleegd?');
      if (!referentie || referentie.trim().length < 3) return;
      const geldigTot = prompt('Geldig tot (JJJJ-MM-DD), of laat leeg als dit niet van toepassing is:') || '';
      try { await call('/office/partner/controle', { id:b.dataset.pactl, onderdeel:b.dataset.paeis, uitkomst:'geverifieerd', referentie, geldigTot }); await refresh(); }
      catch(e){ alert(e.message); }
    }));
    document.querySelectorAll('[data-panvt]').forEach(b => b.addEventListener('click', async () => {
      const reden = prompt('Waarom is dit controleonderdeel aantoonbaar niet van toepassing?');
      if (!reden || reden.trim().length < 3) return;
      try { await call('/office/partner/controle', { id:b.dataset.panvt, onderdeel:b.dataset.paeis, uitkomst:'niet_van_toepassing', referentie:reden }); await refresh(); }
      catch(e){ alert(e.message); }
    }));
    document.querySelectorAll('[data-paok]').forEach(b => b.addEventListener('click', async () => {
      try {
        const d = await call('/office/partner/decide', { id: b.dataset.paok, action: 'goedkeuren' });
        const box = $('#paResult');
        box.style.display = 'block';
        box.innerHTML = '✓ '+T('bo.pa.done','Goedgekeurd. De eigenaar opent de werkplek met het persoonlijke RTG-account.')+
          '<br><b>'+T('bo.pa.code','Leverancierscode')+': '+d.code+'</b>';
        await refresh();
      } catch(e){ alert(e.message); }
    }));
    document.querySelectorAll('[data-pano]').forEach(b => b.addEventListener('click', async () => {
      const reden = prompt('Waarom wordt deze aanvraag afgewezen? Dit komt in het beslisspoor en in de e-mail aan de aanvrager.');
      if (!reden || reden.trim().length < 3) return;
      try { await call('/office/partner/decide', { id: b.dataset.pano, action: 'afwijzen', reden }); await refresh(); } catch(e){ alert(e.message); }
    }));

    /* De catalogus-wensen uit de onboarding. Eigen route en niet uit de
       kantoorstaat: hij hoort bij de ondernemerskant en die staat apart
       (routes/office/ondernemers.js). Op CODENAAM -- de echte naam ligt in de
       kluis en hoort niet in een lijst. */
    renderCatalogusWensen();

    /* De reisbalie en de instellingen. Ook eigen routes: het aanbod en de
       instellingen staan niet in de kantoorstaat, want ze horen bij een andere
       kamer (routes/kantoren/reizen.js en routes/office/instellingen.js). */
    renderReisaanbod();
    renderReisaanvragen();
    renderInstellingen();

    // schoolaanmeldingen: een school kan pas personeel toelaten en klassen maken
    // nadat RTG hem hier goedkeurt
    const scholen = (state.pendingSchools || []).filter(x => past(x.naam, x.code, x.plaats));
    $('#schoolList').innerHTML = scholen.length ? scholen.map(x =>
      '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(x.naam)+' <span class="s-rv1n8c">· '+escHtml(x.plaats||'')+'</span></div>'+
        '<div class="sub">'+T('bo.sc.code','code')+' '+escHtml(x.code)+' · '+x.personeel+' '+T('bo.sc.staff','aanmelding(en) personeel')+' · '+timeAgo(x.at)+'</div></div>'+
        '<div class="s-mif44q"><button class="vbtn ok" data-scok="'+escHtml(x.code)+'">'+T('bo.sc.approve','Goedkeuren')+'</button><button class="vbtn" data-scno="'+escHtml(x.code)+'">'+T('bo.sc.reject','Afwijzen')+'</button></div>'+
      '</div></div>'
    ).join('') : '<div class="empty">'+T('bo.nosc','Geen wachtende schoolaanmeldingen. Scholen melden zich aan via de RTFoundation-app; hier keurt u ze goed voordat ze personeel en klassen kunnen aanmaken.')+'</div>';
    document.querySelectorAll('[data-scok]').forEach(b => b.addEventListener('click', async () => {
      try { await call('/office/school/decide', { code: b.dataset.scok, action: 'goedkeuren' }); await refresh(); } catch(e){ alert(e.message); }
    }));
    document.querySelectorAll('[data-scno]').forEach(b => b.addEventListener('click', async () => {
      try { await call('/office/school/decide', { code: b.dataset.scno, action: 'afwijzen' }); await refresh(); } catch(e){ alert(e.message); }
    }));
  }


  /* De wensen om in de catalogus te komen. Een besluit maakt hier GEEN zaak: dat
     blijft de partner-aanvraag, met ledenbewijs. Wat hier gebeurt is bijhouden
     dat er iemand naar gekeken heeft, en wie. De pas staat erbij omdat je wilt
     weten met wie je spreekt -- niet als drempel: elk lid met een pas mag een
     bedrijf aanmelden. */
  async function renderCatalogusWensen(){
    const el = $('#cwList'); if (!el) return;
    let d = null; try { d = await call('/office/catalogus-wensen'); } catch(e){ return; }
    const rij = (d && d.wensen) || [];
    el.innerHTML = rij.length ? rij.map(function(w){
      const st = w.besluit === 'opgepakt' ? T('bo.cw.ok','opgepakt')
        : w.besluit === 'afgewezen' ? T('bo.cw.no','afgewezen') : null;
      const passen = { rtg: T('bo.cw.rtg','RTG Pass'), lifestyle: T('bo.cw.ls','Lifestyle Pass'), business: T('bo.cw.bp','Business Pass') };
      const pas = passen[w.pas]
        ? '<span class="pill klaar">'+passen[w.pas]+'</span>'
        : '<span class="pill">'+T('bo.cw.geenpas','pas onbekend')+'</span>';
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(w.naam)+' '+pas+'</div>'+
        '<div class="sub">'+escHtml(w.eigenaar||'')+' · '+timeAgo(w.gevraagd)+
          (w.door?' · '+T('bo.cw.door','door')+' '+escHtml(w.door):'')+
          (w.notitie?'<br>"'+escHtml(w.notitie.slice(0,120))+'"':'')+'</div></div>'+
        (st ? '<span class="pill '+(w.besluit==='opgepakt'?'klaar':'bereiding')+'">'+st+'</span>'
            : '<div class="s-mif44q"><button class="vbtn ok" data-cwok="'+escHtml(w.id)+'">'+T('bo.cw.pak','Opgepakt')+'</button><button class="vbtn" data-cwno="'+escHtml(w.id)+'">'+T('bo.cw.wijs','Afwijzen')+'</button></div>')+
        '</div></div>';
    }).join('') : '<div class="empty">'+T('bo.nocw','Nog geen bedrijven uit de onboarding. Leden geven bij het aanmelden op of ze er een hebben.')+'</div>';
    document.querySelectorAll('[data-cwok]').forEach(function(b){
      b.addEventListener('click', async function(){
        try { await call('/office/catalogus-wens/besluit', { id: b.dataset.cwok, besluit: 'opgepakt' }); renderCatalogusWensen(); }
        catch(e){ alert(e.message); }
      });
    });
    document.querySelectorAll('[data-cwno]').forEach(function(b){
      b.addEventListener('click', async function(){
        // afwijzen vraagt een reden: een deur die dichtgaat krijgt een grond
        const reden = prompt(T('bo.cw.reden','Waarom wijst u deze wens af?'));
        if (!reden) return;
        try { await call('/office/catalogus-wens/besluit', { id: b.dataset.cwno, besluit: 'afgewezen', notitie: reden }); renderCatalogusWensen(); }
        catch(e){ alert(e.message); }
      });
    });
  }
  /* DE REISBALIE EN DE INSTELLINGEN -- twee kantoorschermen voor twee deuren die
     er wel waren maar nergens op uitkwamen.

     De reisbalie: het reisbureau LAS db.data.partnerTrips en niemand schreef
     erin, dus een echte installatie had nul reizen en elke aanvraag gaf 404. En
     de aanvraag-routes bestonden al maar hadden geen enkel scherm -- een
     besluit dat je nergens kunt nemen is er geen.

     De instellingen: gemeente, luchthaven, vervoerder en de andere interne
     genres komen niet via het partnerformulier binnen, en kwamen dus alleen uit
     de demo. Aansluiten is boardroomwerk (het maakt een bedrijfscode en een
     beheer-inlog), de lijst mag het hele kantoor zien.

     Alles op één plek omdat het één soort werk is: kantoor dat iets NEERZET in
     plaats van iets beoordeelt. */

  const euro = (n) => (lang() === 'en' ? 'EUR ' : '€ ') +
    Number(n || 0).toLocaleString(lang() === 'en' ? 'en-US' : 'nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  async function renderReisaanbod(){
    const el = $('#raList'); if (!el) return;
    let d = null; try { d = await call('/office/reisaanbod'); } catch(e){ return; }
    const rij = (d && d.reizen) || [];
    el.innerHTML = rij.length ? rij.map(function(r){
      const open = r.openAanvragen
        ? '<span class="pill bereiding">'+r.openAanvragen+' '+T('ra.open','open')+'</span>' : '';
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(r.titel)+' '+open+'</div>'+
        '<div class="sub">'+escHtml(r.bestemming)+' · '+euro(r.netto)+' '+T('ra.pp','p.p.')+
          (r.dates ? ' · '+escHtml(r.dates) : '')+
          (r.door ? ' · '+T('ra.door','door')+' '+escHtml(r.door) : '')+
          (r.desc ? '<br>'+escHtml(r.desc.slice(0,140)) : '')+'</div></div>'+
        '<div class="s-mif44q"><button class="vbtn" data-raweg="'+escHtml(r.id)+'">'+T('ra.weg','Uit het aanbod')+'</button></div>'+
      '</div></div>';
    }).join('') : '<div class="empty">'+T('bo.nora','Nog geen reizen in het aanbod. Zolang hier niets staat, is het reisbureau voor leden leeg en kan er niets worden aangevraagd.')+'</div>';
    document.querySelectorAll('[data-raweg]').forEach(function(b){
      b.addEventListener('click', async function(){
        try { await call('/office/reisaanbod/weg', { id: b.dataset.raweg }); renderReisaanbod(); }
        catch(e){ alert(e.message); }
      });
    });
  }

  /* Neerzetten. `includes` komt als één regel binnen met puntkomma's ertussen:
     dat is sneller typen dan een lijstje bouwen, en de server knipt en snoeit. */
  function reisaanbodKnop(){
    const knop = $('#raZet'); if (!knop) return;
    knop.addEventListener('click', async function(){
      const incl = ($('#raIncl').value || '').split(';').map(function(x){ return x.trim(); }).filter(Boolean);
      try {
        await call('/office/reisaanbod/zet', {
          titel: $('#raTitel').value, bestemming: $('#raBestemming').value,
          netto: ($('#raNetto').value || '').replace(',', '.'),
          dates: $('#raDates').value, desc: $('#raDesc').value, includes: incl
        });
        ['raTitel','raBestemming','raNetto','raDates','raDesc','raIncl'].forEach(function(id){ $('#'+id).value = ''; });
        renderReisaanbod();
      } catch(e){ alert(e.message); }
    });
  }

  /* De aanvragen van leden. Bevestigen zet de reis in hun dossier op bevestigd,
     afwijzen haalt hem eruit -- en dat laatste vraagt een reden, zoals elke
     deur die dichtgaat in dit huis. */
  async function renderReisaanvragen(){
    const el = $('#rbList'); if (!el) return;
    let d = null; try { d = await call('/office/reisbureau'); } catch(e){ return; }
    const rij = (d && d.aanvragen) || [];
    el.innerHTML = rij.length ? rij.map(function(a){
      const af = a.status !== 'aangevraagd';
      const stand = a.status === 'bevestigd' ? T('rb.ok','bevestigd')
        : a.status === 'afgewezen' ? T('rb.no','afgewezen')
        : a.status === 'geannuleerd' ? T('rb.an','ingetrokken') : null;
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(a.titel || a.bestemming)+'</div>'+
        '<div class="sub">'+escHtml(a.codename || '')+' · '+a.personen+' '+T('rb.pers','p.')+
          (a.vertrek ? ' · '+escHtml(a.vertrek) : '')+' · '+escHtml(a.ref)+' · '+timeAgo(a.at)+
          (a.besluit && a.besluit.door ? ' · '+T('rb.door','door')+' '+escHtml(a.besluit.door) : '')+
          (a.besluit && a.besluit.reden ? '<br>"'+escHtml(a.besluit.reden.slice(0,120))+'"' : '')+'</div></div>'+
        (af ? '<span class="pill '+(a.status==='bevestigd'?'klaar':'bereiding')+'">'+escHtml(stand || a.status)+'</span>'
            : '<div class="s-mif44q"><button class="vbtn ok" data-rbok="'+escHtml(a.ref)+'">'+T('rb.bev','Bevestigen')+'</button><button class="vbtn no" data-rbno="'+escHtml(a.ref)+'">'+T('rb.wijs','Afwijzen')+'</button></div>')+
      '</div></div>';
    }).join('') : '<div class="empty">'+T('bo.norb','Nog geen reisaanvragen. Leden vragen een reis aan in het reisbureau; hier bevestigt u de datum of wijst u af.')+'</div>';
    document.querySelectorAll('[data-rbok]').forEach(function(b){
      b.addEventListener('click', async function(){
        try { await call('/office/reisbureau/bevestig', { ref: b.dataset.rbok }); renderReisaanvragen(); }
        catch(e){ alert(e.message); }
      });
    });
    document.querySelectorAll('[data-rbno]').forEach(function(b){
      b.addEventListener('click', async function(){
        const reden = prompt(T('rb.reden','Waarom wijst u deze aanvraag af?'));
        if (!reden) return;
        try { await call('/office/reisbureau/afwijzen', { ref: b.dataset.rbno, reden: reden }); renderReisaanvragen(); }
        catch(e){ alert(e.message); }
      });
    });
  }

  /* De instellingen. De keuzelijst komt van de server en dus uit het
     genre-register: wie daar een genre op 'intern' zet, ziet het hier vanzelf
     verschijnen zonder dat dit bestand iets weet. */
  async function renderInstellingen(){
    const el = $('#instList'); if (!el) return;
    let d = null; try { d = await call('/office/instellingen'); } catch(e){ return; }
    const rij = (d && d.instellingen) || [];
    el.innerHTML = rij.length ? rij.map(function(i){
      const stand = i.online
        ? '<span class="pill klaar">'+T('inst.on','online')+'</span>'
        : '<span class="pill bereiding">'+T('inst.off','offline')+'</span>';
      return '<div class="row"><div class="r1"><div><div class="nm">'+escHtml(i.naam)+' '+stand+
          (i.demo ? ' <span class="pill">'+T('inst.demo','demo')+'</span>' : '')+'</div>'+
        '<div class="sub">'+escHtml(i.genre)+' · '+escHtml(i.plaats || '')+' · '+escHtml(i.code)+
          (i.door ? ' · '+T('inst.door','aangesloten door')+' '+escHtml(i.door) : '')+'</div></div>'+
      '</div></div>';
    }).join('') : '<div class="empty">'+T('bo.noinst','Nog geen instellingen aangesloten. Zolang er geen gemeente, luchthaven of vervoerder hangt, staan die werelden voor leden leeg.')+'</div>';

    const keuze = $('#instGenre');
    if (keuze && !keuze.options.length) {
      let g = null; try { g = await call('/office/instelling/genres'); } catch(e){ return; }
      keuze.innerHTML = ((g && g.genres) || []).map(function(x){
        return '<option value="'+escHtml(x.id)+'">'+escHtml(x.label)+'</option>';
      }).join('');
    }
  }

  function instellingKnop(){
    const knop = $('#instZet'); if (!knop) return;
    if (!$('#instBeheerderLogin')) {
      const veld = document.createElement('input');
      veld.id = 'instBeheerderLogin'; veld.className = 'vinput';
      veld.placeholder = 'Persoonlijke RTG-login van beheerder';
      knop.parentNode.insertBefore(veld, knop);
    }
    knop.addEventListener('click', async function(){
      const box = $('#instResult');
      try {
        const d = await call('/office/instelling/aansluiten', {
          genre: $('#instGenre').value, naam: $('#instNaam').value,
          plaats: $('#instPlaats').value, beheerder: $('#instBeheerder').value,
          beheerderLogin: $('#instBeheerderLogin').value
        });
        box.style.display = 'block';
        box.innerHTML = '✓ '+escHtml(d.vervolg || '')+
          '<br><b>'+T('inst.code','Bedrijfscode')+': '+escHtml(d.code)+'</b>';
        ['instNaam','instPlaats','instBeheerder','instBeheerderLogin'].forEach(function(id){ $('#'+id).value = ''; });
        renderInstellingen();
      } catch(e){ alert(e.message); }
    });
  }
  /* LEDENPRIJSGARANTIE: hier ligt een melding als de zaak haar betwist, als de zaak
     niet antwoordt, en als zij erkend is en het verschil nog recht moet. Het bedrag
     staat vast sinds het melden; het kantoor kan het niet wijzigen. */
  const PG_STAND = { GEMELD:'wacht op de zaak', BETWIST:'betwist', ERKEND:'erkend, nog recht te zetten', RECHTGEZET:'goedgekeurd, nog niet betaald door de zaak', AFGEWEZEN:'afgewezen' };
  async function laadPrijsgarantie(){
    const el = $('#prijsgarantie'); if (!el) return;
    let d;
    try { d = await call('/office/prijsgarantie', { open: true }); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const geld = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR' }).format(n);
    const tel = $('#pgTel'); if (tel) tel.textContent = d.meldingen.length || '';   // ook te zien als het paneel dicht is
    el.innerHTML = d.meldingen.length ? d.meldingen.map(m =>
      '<div class="vrow" data-pm="'+escHtml(m.id)+'"><div class="vi"><div class="nm">'+escHtml(m.zaak)+' <span class="bij">· '+escHtml(m.codenaam||'-')+'</span></div>'+
      '<div class="uitleg">'+escHtml(m.omschrijving)+(m.aantal>1?' · '+m.aantal+'×':'')+' · betaald '+geld(m.betaald)+', gezien '+geld(m.gezien)+' · '+timeAgo(m.at)+
        '<br><b>'+escHtml(T('bo.pg.'+m.status, PG_STAND[m.status]||m.status))+(m.boekfout?': '+escHtml(m.boekfout):'')+'</b>'+
        (m.bewijs?'<br>Lid: '+escHtml(m.bewijs):'')+(m.reden?'<br>Zaak: '+escHtml(m.reden):'')+'</div></div>'+
      (m.status==='ERKEND'
        ? '<button class="vbtn ok" data-pg="rechtzetten">'+T('bo.pg.recht','Zet recht')+' '+geld(m.verschil)+'</button>'
        : m.status==='RECHTGEZET' ? '' : '<button class="vbtn ok" data-pg="erken">'+T('bo.pg.erken','Lid krijgt gelijk')+'</button><button class="vbtn no" data-pg="afwijzen">'+T('bo.pg.af','Wijs af')+'</button>')+
      '</div>').join('') : '<div class="empty">'+T('bo.pg.leeg','Geen open prijsmeldingen.')+'</div>';
    el.querySelectorAll('[data-pg]').forEach(b => b.addEventListener('click', async () => {
      const body = { id: b.closest('.vrow').dataset.pm };
      if (b.dataset.pg === 'afwijzen'){
        body.reden = prompt(T('bo.pg.waarom','Waarom wijst u deze melding af? Het lid leest uw reden.'));
        if (!body.reden || !body.reden.trim()) return;
      }
      b.disabled = true;
      try { await call('/office/prijsgarantie/' + b.dataset.pg, body); } catch(e){ alert(e.message); }
      laadPrijsgarantie();
    }));
  }
  /* SHARED ASSETS: een lid vraagt een ticket aan of wil zijn geld terug, en daar
     beslist een mens over. Een aanvraag beoordeelt u op naam; de server weigert de
     gedeelde kantoorcode en uw eigen aanvraag. Lukt een uitbetaling niet, dan
     blijft het verzoek hier staan. Een terugkoop vraagt altijd meer dan een mens, elk
     met een eigen passkey; de laatste tekent bij RTG Rekening. */
  const metPasskey = (pad, body) => {
    const kaal = (p, b) => call(p, b).then(d => ({ status: 200, body: d }), e => { if (e.status === 401 && e.data) return { status: 401, body: e.data }; throw e; });
    return RTGZwaar.metVinger(x => kaal(pad, { ...body, ...x }), () => call(pad+'/opties', body))
      .then(r => { if (r.status >= 400) throw new Error(r.body.error); return r.body; });
  };
  async function laadSharedAssets(){
    const el = $('#sharedAssets'); if (!el) return;
    let a, o, risico = {}, opNaam = true;
    try { a = (await call('/office/asset/aanvragen')).aanvragen; o = (await call('/office/asset/overzicht')).objecten; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    // de gedeelde code ziet de lijst wel, maar beslist er niet over
    try { (await call('/office/asset/terugkoop/risico/open')).open.forEach(x => { risico[x.verzoekId] = x.voornemen; }); } catch(e){ opNaam = false; }
    const geld = n => new Intl.NumberFormat(document.documentElement.lang || undefined, { style:'currency', currency:'EUR', maximumFractionDigits:0 }).format(n);
    const terug = o.flatMap(x => x.terugkoopOpen.map(v => ({ ...v, naam: x.naam, taxatie: x.taxatie })));
    const tel = $('#saTel'); if (tel) tel.textContent = (a.length + terug.length) || '';
    const rij = (id, kop, wie, uitleg, knoppen) => '<div class="vrow" data-sa="'+escHtml(id)+'"><div class="vi"><div class="nm">'+escHtml(kop)+' <span class="bij">· '+escHtml(wie||'-')+'</span></div><div class="uitleg">'+uitleg+'</div></div>'+knoppen+'</div>';
    el.innerHTML = a.map(x => rij(x.id, x.assetNaam, x.codenaam,
        T('bo.sa.vraagt','Vraagt aan')+': '+x.aantal+'× '+escHtml(x.smaak === 'asset' ? 'Asset' : 'Access')+' · '+geld(x.totaal)+' · '+timeAgo(x.at),
        '<button class="vbtn ok" data-sadoe="goedgekeurd">'+T('bo.sa.goed','Keur goed')+'</button><button class="vbtn no" data-sadoe="afgewezen">'+T('bo.sa.af','Wijs af')+'</button>')).join('')+
      terug.map(v => rij(v.id, v.naam, v.codenaam,
        T('bo.sa.terug','Wil zijn ticket terug verkopen')+' · '+geld(v.waarde)+(v.uiterlijk ? ' · '+T('bo.sa.uiterlijk','uiterlijk')+' '+escHtml(v.uiterlijk) : '')+
        (v.betaald ? '<br>'+T('bo.sa.kocht','Betaalde er zelf voor')+' '+geld(v.betaald) : '')+
        (v.taxatie ? ' · '+T('bo.sa.taxatie','laatste taxatie')+' '+timeAgo(v.taxatie.at) : '')+
        (v.bezwaar ? '<br><b>'+escHtml(v.bezwaar)+'</b>' : '')+
        (risico[v.id] ? '<br>'+T('bo.sa.risicouitleg','Een collega vroeg deze uitbetaling aan. Zij is niet terug te draaien. Neem jij het risico, dan tekent daarna een derde collega.') : ''),
        !opNaam ? '' : (risico[v.id] ? '<button class="vbtn ok" data-sadoe="risico">'+T('bo.sa.risico','Neem het risico')+'</button>'
          : v.bezwaar ? '' : '<button class="vbtn ok" data-sadoe="uit">'+T('bo.sa.betaal','Betaal uit')+'</button>')+
          '<button class="vbtn no" data-sadoe="uit-nee">'+T('bo.sa.af','Wijs af')+'</button>')).join('')+
      (a.length || terug.length ? '' : '<div class="empty">'+T('bo.sa.leeg','Geen open aanvragen of terugkopen.')+'</div>')+
      '<p class="uitleg">'+o.map(x => escHtml(x.naam)+': '+x.verkocht+' '+T('bo.sa.verkocht','tickets verkocht')+', '+x.wachtenden+' '+T('bo.sa.wacht','op de wachtlijst')+', '+T('bo.sa.kas','poolkas')+' '+geld(x.kas)).join('<br>')+'</p>';
    el.querySelectorAll('[data-sadoe]').forEach(b => b.addEventListener('click', async () => {
      const id = b.closest('.vrow').dataset.sa, doe = b.dataset.sadoe;
      let reden;
      if (doe === 'afgewezen'){ reden = prompt(T('bo.sa.waarom','Waarom wijst u deze aanvraag af? De reden blijft bij de aanvraag bewaard.')); if (!reden || !reden.trim()) return; }
      if (doe === 'uit-nee'){ reden = prompt(T('bo.sa.waaromterug','Waarom betaalt RTG deze terugkoop niet uit? Het lid leest deze reden en houdt zijn ticket.')); if (!reden || !reden.trim()) return; }
      if (doe === 'risico'){ reden = prompt(T('bo.sa.waaromrisico','Wat heb je nagekeken, en waarom mag dit bedrag eruit?')); if (!reden || !reden.trim()) return; }
      if (doe === 'uit' && !confirm(T('bo.sa.zeker2','Deze uitbetaling klaarzetten? Er beweegt pas geld als je collega\'s ook tekenen.'))) return;
      b.disabled = true;
      try {
        if (doe === 'uit' || doe === 'risico') {
          const r = doe === 'uit' ? await metPasskey('/office/asset/terugkoop', { verzoekId: id, besluit: 'uitbetalen' })
            : await metPasskey('/office/asset/terugkoop/risico', { voornemen: risico[id], reden });
          alert(r.wachtOpRisico ? T('bo.sa.eerstrisico','Klaargezet. Een andere collega neemt hier eerst het risico; daarna tekent een derde. Er is nog niets betaald.')
            : T('bo.sa.tekent','Klaargezet. Een andere collega tekent nu bij Kantoren, RTG Rekening. Er is nog niets betaald.'));
        } else if (doe === 'uit-nee') await call('/office/asset/terugkoop', { verzoekId: id, besluit: 'afgewezen', reden });
        else await call('/office/asset/aanvraag/beslis', { id, besluit: doe, reden });
      }
      catch(e){ alert(e.message); }
      laadSharedAssets();
    }));
  }
  /* TWEE STAPELS WAAR EEN MENS OP HET KANTOOR WACHT: de voogdij van een jongere
     (alleen op naam) en de trainingskampen die een sportclub aanvraagt. */
  async function laadVoogdij(){
    const el = $('#voogdij'); if (!el) return;
    let open;
    try { open = (await call('/office/voogdij/open')).open; }
    catch(e){ if (!kluisDicht(el, e)) el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    el.innerHTML = open.length ? open.map(v =>
      '<div class="vrow" data-kind="'+escHtml(v.client)+'"><div class="vi"><div class="nm">'+escHtml(v.client)+'</div><div class="uitleg">'+T('bo.vg.wijst','Wijst aan als voogd')+': '+escHtml(v.voogd)+' · '+timeAgo(v.aanvaardAt||v.gevraagdAt)+'</div></div>'+
      '<button class="vbtn ok" data-vg="ja">'+T('bo.vg.ja','Bevestig')+'</button><button class="vbtn no" data-vg="nee">'+T('bo.vg.nee','Wijs af')+'</button></div>').join('')
      : '<div class="empty">'+T('bo.vg.leeg','Geen open voogdijverzoeken.')+'</div>';
    el.querySelectorAll('[data-vg]').forEach(b => b.addEventListener('click', async () => {
      const ja = b.dataset.vg === 'ja';
      const reden = prompt(ja ? T('bo.vg.stuk','Welk stuk heb je gezien waaruit het gezag blijkt? De jongere kan dit lezen.') : T('bo.vg.waarom','Waarom wijs je dit af? De jongere leest je reden.'));
      if (!reden || !reden.trim()) return;
      b.disabled = true;
      try { await call('/office/voogdij/besluit', { client: b.closest('.vrow').dataset.kind, akkoord: ja, reden: reden.trim() }); } catch(e){ alert(e.message); }
      laadVoogdij();
    }));
  }
  async function laadKampen(){
    const el = $('#kampen'); if (!el) return;
    let open;
    try { open = (await call('/office/sport/kampen')).open; }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    el.innerHTML = open.length ? open.map(k =>
      '<div class="vrow" data-kamp="'+escHtml(k.id)+'" data-club="'+escHtml(k.club)+'"><div class="vi"><div class="nm">'+escHtml(k.clubNaam)+' <span class="bij">· '+escHtml(k.team)+'</span></div><div class="uitleg">'+escHtml(k.bestemming)+' · '+escHtml(k.periode)+' · '+k.personen+' '+T('bo.km.pers','personen')+' · '+timeAgo(k.at)+'</div></div>'+
      '<button class="vbtn ok" data-km="ja">'+T('bo.km.ja','Bevestig')+'</button><button class="vbtn no" data-km="nee">'+T('bo.km.nee','Wijs af')+'</button></div>').join('')
      : '<div class="empty">'+T('bo.km.leeg','Geen open kampaanvragen.')+'</div>';
    el.querySelectorAll('[data-km]').forEach(b => b.addEventListener('click', async () => {
      const rij = b.closest('.vrow').dataset, body = { club: rij.club, id: rij.kamp, akkoord: b.dataset.km === 'ja' };
      if (body.akkoord){
        body.verblijf = (prompt(T('bo.km.waar','In welk verblijf? De club leest dit.')) || '').trim(); if (!body.verblijf) return;
        const kosten = prompt(T('bo.km.kosten','Totale kosten in euro?')); if (kosten === null) return;
        const n = Number(kosten.trim().replace(',', '.'));
        if (!kosten.trim() || !Number.isFinite(n) || n < 0){ alert(T('bo.km.getal','Vul een bedrag in, bijvoorbeeld 18000 of 18000,50.')); return; }
        body.kostenCenten = Math.round(n * 100);
      } else if (!confirm(T('bo.km.zeker','Deze aanvraag afwijzen?'))) return;
      b.disabled = true;
      try { await call('/office/sport/kamp/beslis', body); } catch(e){ alert(e.message); }
      laadKampen();
    }));
  }
  /* DE MALL OP HET KANTOOR: bestellingen van het eigen merk, en vragen van leden
     waar geen enkele zaak op reageerde. */
  function mallRetour(r){
    const K = (doe, tekst, nee) => '<button class="vbtn '+(nee?'no':'ok')+'" data-mr="'+doe+'">'+tekst+'</button>', b = r.besluit || {};
    const knoppen = r.stand === 'gevraagd' ? K('aanvaard', T('bo.ml.rneem','Neem terug'))+K('afgewezen', T('bo.ml.rnee','Wijs af'), 1)
      : r.stand === 'onderweg' ? K('beoordeeld:ongebruikt', T('bo.ml.rheel','Ontvangen, ongebruikt'))+K('beoordeeld:beschadigd', T('bo.ml.rstuk','Ontvangen, beschadigd'))
      : r.stand === 'beoordeeld' ? K('afgehandeld::geld-terug', T('bo.ml.rgeld','Geld terug'))+K('afgehandeld::vervanging', T('bo.ml.rnieuw','Stuur een nieuw exemplaar'))+K('afgehandeld::niets', T('bo.ml.rniets','Geen tegemoetkoming'), 1)
      : r.stand === 'afgehandeld' && b.geldTerug && !b.uitgevoerd ? K('terugbetaald', T('bo.ml.rbetaal','Betaal terug')) : '';
    return '<div class="vrow" data-mallretour="'+escHtml(r.id)+'"><div class="vi"><div class="nm">'+(r.aantal||1)+'× '+escHtml(r.titel)+' <span class="bij">· '+escHtml(r.standLabel)+'</span></div><div class="uitleg">'+
      escHtml(r.grondLabel)+(r.toelichting?' · '+escHtml(r.toelichting):'')+(b.geldTerug?' · € '+(b.centen/100).toFixed(2)+(b.uitgevoerd?' '+T('bo.ml.rterug','terugbetaald'):''):'')+'</div></div>'+knoppen+'</div>';
  }
  async function laadMallwerk(){
    const el = $('#mallwerk'); if (!el) return;
    let d;
    try { d = await call('/office/mall/bestellingen'); }
    catch(e){ el.innerHTML = '<div class="empty">'+escHtml(e.message)+'</div>'; return; }
    const KNOP = { aanvaard:T('bo.ml.aan','Neem aan'), klaar:T('bo.ml.klaar','Staat klaar'), afrond:T('bo.ml.af','Afgerond'), weiger:T('bo.ml.weiger','Weiger') };
    el.innerHTML = (d.open.length ? d.open.map(b =>
      '<div class="vrow" data-mallorder="'+escHtml(b.id)+'"><div class="vi"><div class="nm">'+b.aantal+'× '+escHtml(b.product)+' <span class="bij">· '+escHtml(b.statusLabel)+'</span></div><div class="uitleg">'+escHtml(b.codenaam)+(b.totaalCenten?' · € '+(b.totaalCenten/100).toFixed(2)+' '+(b.betaald?T('bo.ml.betaald','betaald'):T('bo.ml.nietbet','niet betaald')):'')+' · '+timeAgo(b.at)+(b.note?' · '+escHtml(b.note):'')+'</div></div>'+
      b.acties.map(a => '<button class="vbtn '+(a==='weiger'?'no':'ok')+'" data-ml="'+a+'">'+KNOP[a]+'</button>').join('')+'</div>').join('')
      : '<div class="empty">'+T('bo.ml.leeg','Geen open bestellingen van het eigen merk.')+'</div>')+
      '<p class="uitleg">'+T('bo.ml.vragen','Vragen zonder reactie')+'</p>'+
      (d.onbeantwoord.length ? d.onbeantwoord.map(a =>
      '<div class="vrow" data-mallvraag="'+escHtml(a.id)+'"><div class="vi"><div class="nm">'+escHtml(a.wat)+'</div><div class="uitleg">'+escHtml(a.codenaam)+(a.plek?' · '+escHtml(a.plek):'')+' · '+a.dagen+' '+T('bo.ml.dagen','dag(en) open')+' · '+
        (a.passendeZaken ? a.passendeZaken+' '+T('bo.ml.past','passende zaken') : T('bo.ml.geen','geen zaak past hierbij'))+'</div></div></div>').join('')
      : '<div class="empty">'+T('bo.ml.vleeg','Elke open vraag heeft een reactie.')+'</div>')+
      ((d.retouren||[]).length ? '<p class="uitleg">'+T('bo.ml.retour','Retouren van het eigen merk')+'</p>'+d.retouren.map(mallRetour).join('') : '');
    el.querySelectorAll('[data-mr]').forEach(b => b.addEventListener('click', async () => {
      const [naar, staat, uitkomst] = b.dataset.mr.split(':'); let reden = '';
      if (naar === 'afgewezen' || uitkomst === 'niets'){ reden = (prompt(T('bo.ml.rwaarom','Waarom? Het lid leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await call('/office/mall/retour', { id: b.closest('.vrow').dataset.mallretour, naar, staat, uitkomst, reden }); } catch(e){ alert(e.message); }
      laadMallwerk();
    }));
    el.querySelectorAll('[data-ml]').forEach(b => b.addEventListener('click', async () => {
      const actie = b.dataset.ml; let reden = '';
      if (actie === 'weiger'){ reden = (prompt(T('bo.ml.waarom','Waarom gaat dit niet door? Het lid leest dit.')) || '').trim(); if (!reden) return; }
      b.disabled = true;
      try { await call('/office/mall/bestelling', { id: b.closest('.vrow').dataset.mallorder, actie, reden }); } catch(e){ alert(e.message); }
      laadMallwerk();
    }));
  }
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
    pager.classList.toggle('h-weg', tl.pages <= 1);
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
        x.paid ? 'ja' : 'nee', x.status || ''])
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

  $('#docScrim').addEventListener('click', () => { $('#docScrim').classList.remove('open'); $('#docImg').src = ''; });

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
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await r.blob());
      a.download = 'rtg-backoffice-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {}
  });

  /* De knoppen van de reisbalie en de instellingen: één keer ophangen, niet bij
     elke render. Anders krijgt dezelfde knop bij elke verversing een extra
     luisteraar en zet één klik straks drie reizen neer. */
  reisaanbodKnop();
  instellingKnop();

  window.addEventListener('rtglang', () => { if (state){ render(); loadVerify(); } });
  /* de backoffice: RENDEZ-VOUS -- THE TABLE

     Curatie is mensenwerk: hier stelt het kantoor een tafel samen van zes of
     acht leden. Dit is de enige plek waar een gastenlijst zichtbaar is; de leden
     zelf zien alleen hun eigen uitnodiging (kern/rendezvous-tafels.js legt uit
     waarom die twee kanten uit elkaar staan).

     OP CODENAAM, zoals overal. Wie een echte naam nodig heeft gaat langs de
     kluis, met een reden en een regel in het inzagejournaal. */
  async function laadTafels(){
    const el = $('#rvTafels'); if (!el) return;
    try {
      const d = await call('/office/rendezvous/tafels');
      const lijst = d.tafels || [];
      el.innerHTML = lijst.length ? lijst.map(t =>
        '<div class="row"><div class="rl"><b>'+escHtml(t.naam)+'</b>'+
        '<span class="sub">'+escHtml([t.stad, t.datum, t.tijd].filter(Boolean).join(' · '))+
        (t.thema ? ' · ' + escHtml(t.thema) : '')+'</span>'+
        '<span class="sub">'+t.toegezegd+' van '+t.genodigden.length+' toegezegd, '+t.plaatsen+' plaatsen</span>'+
        '<span class="sub">'+t.genodigden.map(g => escHtml(g.codenaam)+' ('+g.status+')').join(', ')+'</span></div>'+
        '<div class="rr"><input data-nodig="'+escHtml(t.id)+'" placeholder="Codenaam erbij" class="backoffice-uitnodiging-code" >'+
        '<button class="hbtn" data-nodigknop="'+escHtml(t.id)+'">Uitnodigen</button></div></div>').join('')
        : '<div class="row"><div class="rl"><span class="sub">Nog geen tafels samengesteld.</span></div></div>';
      el.querySelectorAll('[data-nodigknop]').forEach(b => b.addEventListener('click', async () => {
        const inp = el.querySelector('[data-nodig="' + b.dataset.nodigknop + '"]');
        try { await call('/office/rendezvous/tafel/nodig', { id: b.dataset.nodigknop, codenaam: inp.value });
          inp.value = ''; laadTafels(); } catch(e){ alert(e.message); }
      }));
    } catch(e){ el.innerHTML = '<div class="row"><div class="rl"><span class="sub">'+escHtml(e.message)+'</span></div></div>'; }
  }
  function koppelTafelMaak(){
    const b = $('#tfMaak'); if (!b) return;
    b.addEventListener('click', async () => {
      const gasten = String(($('#tfGasten') || {}).value || '').split(',').map(x => x.trim()).filter(Boolean);
      try {
        await call('/office/rendezvous/tafel/maak', {
          naam: $('#tfNaam').value, stad: $('#tfStad').value, datum: $('#tfDatum').value,
          tijd: $('#tfTijd').value, thema: $('#tfThema').value,
          plaatsen: Number($('#tfPlaatsen').value) || 8, genodigden: gasten });
        $('#tfNaam').value = ''; $('#tfGasten').value = ''; $('#tfThema').value = '';
        laadTafels();
      } catch(e){ alert(e.message); }
    });
  }

  /* Alleen de knop koppelen; LADEN gebeurt pas na het inloggen, vanuit
     enterApp() in deel 01 -- net als de andere panelen. Riep dit bestand het
     zelf aan, dan vuurde de backoffice bij elke paginalading een verzoek af
     zonder token: een 401 in de console die echte fouten onder ruis bedelft. */
  koppelTafelMaak();
})();
