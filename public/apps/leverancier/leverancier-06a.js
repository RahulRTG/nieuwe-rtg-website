/* inloggen met het eigen RTG-account, met de tweede stap, en de app openen */
  // de werkplek-zone kan om een positie vragen: dan een keer ophalen en
  // opnieuw proberen; de server vergelijkt en bewaart er niets van
  const vraagPositie = () => new Promise(af => {
    if (!navigator.geolocation) return af(null);
    navigator.geolocation.getCurrentPosition(
      p => af({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => af(null), { enableHighAccuracy: true, timeout: 8000 });
  });

  /* DE TWEEDE STAP (N19). Staat de tweede factor van het account aan, dan geeft
     het wachtwoord alleen een bewijs, en DEZELFDE route ruilt dat met een code
     om (server/routes/supplier/pda/posities-inlog.js). Het codeveld staat in
     leverancier.html (#codeForm); de rest van de poort wacht zolang. Geeft een
     belofte op de werksessie. Terug, een verlopen bewijs of geen werkplek meer
     wijst af met een fout die `tweede` draagt, zodat de aanroeper de echte reden
     toont en niet "onjuiste inloggegevens". Een verkeerde code blijft staan. */
  function vraagCode(d, body){
    const vorm = $('#codeForm'), veld = $('#liCode'), fout = $('#codeFout');
    const weg = [$('#loginForm'), document.getElementById('gateGesprek'), $('#gate .enroll-box')].filter(Boolean);
    const was = weg.map(x => x.style.display);
    weg.forEach(x => { x.style.display = 'none'; });
    vorm.hidden = false; fout.textContent = ''; veld.value = '';
    try { veld.focus(); } catch(e){}
    return new Promise((af, mis) => {
      const sluit = (dan) => {
        vorm.hidden = true; vorm.onsubmit = null; $('#codeTerug').onclick = null;
        weg.forEach((x, i) => { x.style.display = was[i]; });
        dan();
      };
      const stop = (tekst) => sluit(() => mis(Object.assign(new Error(tekst), { tweede: true })));
      $('#codeTerug').onclick = () => stop(T('gate.code.terug', 'De inlog is afgebroken. Log opnieuw in.'));
      vorm.onsubmit = async (e) => {
        e.preventDefault(); fout.textContent = '';
        const knop = vorm.querySelector('button[type="submit"]'); knop.disabled = true;
        try {
          const r = await API.call('/supplier/mijn/login', { bewijs: d.bewijs, code: veld.value.trim(), bedrijf: (body && body.bedrijf) || '' });
          knop.disabled = false;
          sluit(() => af(r));
        } catch (err) {
          knop.disabled = false; veld.value = '';
          // verlopen, of geen werkplek meer: terug naar de inlog, met de reden
          if (err.status === 401 || err.status === 404) return stop(err.message);
          fout.textContent = err.message || T('login.failed', 'Inloggen mislukt.');
          try { veld.focus(); } catch(e2){}
        }
      };
    });
  }

  /* "DIT WAS UW LAATSTE HERSTELCODE" (N19). Een herstelcode als tweede stap
     zegt hoeveel er over zijn (`let` in het antwoord), en dat hoort de
     medewerker te horen, zoals in de personeels-app. Na het inloggen laadt de
     sectorwissel de pagina vaak opnieuw, en dan is een toast weg voor hij
     gelezen is: daarom reist het bericht via sessionStorage mee en toont de
     pagina die de app opent het. Zonder sessionStorage meteen. */
  const HERSTELBERICHT = 'rtg_sup_herstelbericht';
  function bewaarBericht(m){ try { sessionStorage.setItem(HERSTELBERICHT, m); } catch(e){ toast(m); } }
  function toonBericht(){
    let m = null;
    try { m = sessionStorage.getItem(HERSTELBERICHT); sessionStorage.removeItem(HERSTELBERICHT); } catch(e){}
    if (m) toast(m);
  }

  // Productie gebruikt uitsluitend /supplier/mijn/login. Alleen de expliciete
  // Magnaat Test-kiezer mag nog naar de oude /supplier/login.
  async function login(body, legacy, silent){
    if (!API.enabled){ toast(T('sup.needserver','Start de server (npm start) om de leverancier-app te gebruiken.')); return false; }
    let bericht = null;
    try {
      let d;
      const route = legacy ? '/supplier/login' : '/supplier/mijn/login';
      try { d = await API.call(route, body); }
      catch(e1){
        if (!(e1.data && e1.data.locatieNodig)) throw e1;
        const pos = await vraagPositie();
        if (!pos) throw e1;
        d = await API.call(route, Object.assign({ positie: pos }, body));
      }
      if (!legacy && d.tweedeFactorNodig) { d = await vraagCode(d, body); bericht = d.let || null; }
      API.token = d.token;
      applyState(d.state);
      if (legacy) koppelAanRtgAccount(body, false); // uitsluitend testmigratie
    } catch(e){
      // de tweede stap heeft een eigen reden; de poort en de aanmelding tonen hem zelf
      if (silent) { if (e.tweede) throw e; return false; }
      toast(e.tweede ? e.message : !legacy ? T('login.bad','Onjuiste RTG-inloggegevens.') : (e.message||T('login.failed','Inloggen mislukt.')));
      return false;
    }
    try { localStorage.setItem('rtg_sup_token', API.token); } catch(e){}
    if (bericht) bewaarBericht(bericht);
    // de zaak opent zijn eigen sector-app (behalve midden in een kassa-station)
    if (!pendingStation && naarEigenSector(S)) return true;
    if (pendingStation){
      try { localStorage.setItem('rtg_sup_station', pendingStation); } catch(e){}
      enterStation(pendingStation);
    } else {
      try { localStorage.removeItem('rtg_sup_station'); } catch(e){}
      enterApp();
    }
    toonBericht();
    return true;
  }

  function enterApp(){
    if (kantoorKamer()) return;
    $('#staffPick').classList.remove('open');
    $('#spPin').classList.remove('open');
    $('#gate').style.display = 'none';
    $('#app').classList.add('active');
    buildTabs();
    renderAll();
    startStream();
    loadNotifs();
    // RTMAIL deep-link: een Office-actie landt direct op het juiste zakelijke
    // werkblad. Alleen bestaande tab-id's worden geaccepteerd.
    try {
      const rtmailTab = (new URLSearchParams(location.search).get('rtmail') || '').toLowerCase();
      if (rtmailTab && TABDEF[rtmailTab]) setTimeout(() => openTab(rtmailTab, true), 0);
      const tab = (/^#tab=([a-z]+)$/.exec(location.hash) || [])[1]; // vanuit een melding
      if (tab) setTimeout(() => naarTab(tab), 0);
    } catch (e) {}
    // de moedertaal van de ingelogde medewerker: het hele scherm en de
    // bonnen volgen (de keuze zelf zet hij in de personeels-app)
    if (window.MoederTaal) MoederTaal.start((p, b) => API.call(p, b), () => { try { renderAll(); } catch(e){} });
  }

  // Blijf ingelogd: met een bewaard token direct de app in, zonder PIN.
  async function restoreSession(){
    if (!API.enabled) return;
    let t = null; try { t = localStorage.getItem('rtg_sup_token'); } catch(e){}
    if (!t) return;
    API.token = t;
    try {
      const st = (await API.call('/supplier/state')).state;
      // de bewaarde sessie weet bij welke sector hij hoort: verkeerde (of
      // ontbrekende) ingang stuurt meteen door naar de eigen sector-app
      if (st.supplier && naarEigenSector(st.supplier)) return;
      // vangnet voor zaken zonder eigen sector-ingang
      if (SDEF && st.supplier && !sectorVan(st.supplier) && !SDEF.codes.includes(st.supplier.code)){ API.token = null; return; }
      applyState(st);
      let stn = null; try { stn = localStorage.getItem('rtg_sup_station'); } catch(e2){}
      if (stn && !KAMERS[location.hash]) enterStation(stn); else enterApp();
      toonBericht();   // na de sectorwissel: het bericht van de inlog hierboven
    } catch(e){
      API.token = null;
      try { localStorage.removeItem('rtg_sup_token'); } catch(e2){}
    }
  }

  /* Alleen de reiswerktafels: geen antwoord of herhaling uit een vorige
     sessie. Een authfout maakt beide panelen en hun lopende antwoorden oud. */
  function maakReisApi(el){
    const token = API.token;
    const panelen = ['#zaakReisContracten', '#zaakReisOpdrachten'].map(s => el.querySelector(s)).filter(Boolean);
    let geldig = true;
    function actueel(){
      try { return geldig && !!token && API.token === token && localStorage.getItem('rtg_sup_token') === token; }
      catch (_) { return false; }
    }
    function wis(){
      geldig = false;
      window.removeEventListener('storage', sessieWissel);
      panelen.forEach(p => {
        p._reisGeneratie = (p._reisGeneratie || 0) + 1;
        p._reisOpdrachtGeneratie = (p._reisOpdrachtGeneratie || 0) + 1;
        p.replaceChildren('Uw reissessie is niet meer bevoegd. Open uw werkplek opnieuw.');
      });
    }
    function sessieWissel(e){
      if (e.key !== 'rtg_sup_token' && e.key !== null) return;
      if (!actueel()) wis();
    }
    // Eén bewaker per werkplek. Vernieuwen vervangt de vorige bewaker;
    // een ander tabblad mag zijn nieuwe token behouden terwijl dit beeld wist.
    if (el._reisStop) el._reisStop();
    el._reisStop = () => window.removeEventListener('storage', sessieWissel);
    window.addEventListener('storage', sessieWissel);
    const verlopen = () => Object.assign(new Error('De reissessie is gewijzigd. Open uw werkplek opnieuw.'), { status: 401 });
    return async (pad, body) => {
      try {
        if (!actueel()) throw verlopen();
        const r = await API.call('/supplier/reisbureau/' + pad, body);
        if (!actueel()) throw verlopen();
        return r;
      } catch (e) {
        if ([401, 403].includes(e.status)) wis();
        throw e;
      }
    };
  }

  // Wissel van gebruiker: sessie loslaten, terug naar het inlogscherm.
  function switchUser(){
    if (source){ try{ source.close(); }catch(_){} source = null; }
    stationMode = null; pendingStation = null;
    $('#station').classList.remove('on');
    // Verbergen alleen houdt oude dossiers en pending reishosts verbonden.
    $('#stBody').replaceChildren();
    RTGApp.meldAf([API.token]); // ook op de server uit, alleen dit toestel
    API.token = null; state = null; S = null; notifs = [];
    try { localStorage.removeItem('rtg_sup_token'); localStorage.removeItem('rtg_sup_station'); } catch(e){}
    $('#app').classList.remove('active');
    $('#gate').style.display = '';
