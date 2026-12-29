/* inloggen en de staat binnenhalen: token, pas en het eerste scherm */
    API.token = t;
    try {
      if (!applyState((await API.call('/state')).state)) return;
      if (wervingscode) {
        try {
          await API.call('/werving/verbind', { kassacode: wervingscode });
          toast('U bent met uw werkgever verbonden.');
        } catch (wout) { toast(wout.message || 'De personeelsuitnodiging is niet meer geldig.'); }
        wervingscode = '';
      }
      const doelPas = user.tier === 'guest' ? 'rtg' : user.tier;
      const magHier = vastePas ? (vastePas === 'rtg' ? ['rtg','guest'] : [vastePas]) : [];
      if (!magHier.includes(user.tier)){
        if (!['rtg','lifestyle','business'].includes(doelPas)){ API.token = null; return; } // onbekende pas: poort tonen
        if (vastePas){ location.replace(pasAdres(doelPas)); return; } // de app van een andere pas: daarheen
        neemPasAan(doelPas); // een kale werktafel: de pas aannemen zonder herladen (app-main-02b.js)
      }
      /* De server heeft deze sessie op DEZE pas bevestigd. Onthoud dat, zodat
         de volgende kale /apps/app.html het adres al in de kop van de pagina
         goed zet (zie app.html, "de pas van deze werktafel") in plaats van
         na een volledige opstart nog eens te herladen. Klopt het geheugen
         ooit niet meer, dan stuurt de regel hierboven gewoon door. */
      try { localStorage.setItem('rtg_werktafel_pas', vastePas); } catch(e){}
      $('#gate').style.display = 'none';
      $('#app').classList.add('active');
      await laadPersonalOS();
      renderAll();
      await verwerkWebsiteAanvraag();
      if (window.RTGRealtime) RTGRealtime.start(API.token, { onSync: syncScope, onChange: renderBell, onSocial: opSociaal, onCall: opBelsignaal, onBezorg: opBezorg, onOntmoetSignaal: opOntmoetSignaal });
      loadSocial();
      checkOnboarding(); laadAgendaLid();
    } catch(e){
      if (API.token !== t) return; // een oude restore mag een nieuwe login niet afmelden
      API.token = null;
      // A lost connection is not a revoked session. Keep the stored token for
      // an explicit retry, while the existing gate keeps the workspace closed.
      if (e && (e.status === 401 || e.status === 403)) {
        try { localStorage.removeItem('rtg_member_token'); } catch(e2){}
      } else window.dispatchEvent(new Event('rtg-pass-unavailable'));
    }
  }

  async function doLogout(){
    personalOSLaadnummer++; personalOSComposition=null; personalOSPreferences=null;
    try { delete window.RTGPersonalOS; } catch(e) { window.RTGPersonalOS=null; }
    try { if (API.live) await API.call('/logout'); } catch(e){}
    /* Het werk op DIT toestel wordt ook op de server beeindigd: een gekopieerde
       sleutel werkt daarna niet meer. De kassa op een ander toestel heeft een eigen
       sleutel en blijft open. */
    try {
      const lees = k => localStorage.getItem(k);
      let werk = null; try { werk = JSON.parse(lees('rtg_werk_sessie') || 'null'); } catch(e){}
      await RTGApp.meldAf([lees('rtg_pda_token'), lees('rtg_sup_token'), lees('rtg_office_token'), werk && werk.lidToken]
        .filter(t => t && t !== lees('rtg_member_token')));
    } catch(e){}
    try { localStorage.removeItem('rtg_member_token'); } catch(e){}
    try { localStorage.removeItem('rtg_actieve_tab'); } catch(e){} // de volgende gast begint op het beginscherm
    try { localStorage.removeItem('rtg_werktafel_pas'); } catch(e){} // en zijn pas reist niet mee naar de volgende
    /* En zijn werktafel staat leeg. Sinds WERELD.md hervat de werktafel je
       laatste bladen (shared/command/geheugen.js); zonder deze regel zou de
       volgende mens op een gedeeld toestel de titels van de vorige zien. */
    try { localStorage.removeItem('rtg_cmd_bladen'); } catch(e){}
    /* EN ZIJN WERK GAAT MEE DE DEUR UIT. Uitloggen wiste alleen de ledensleutel.
       Wie op hetzelfde toestel ook in de kassa, de leveranciersapp, het kantoor
       of de werkruimte was ingelogd, liet die sessies staan: de volgende mens
       op een gedeeld toestel opende /apps/personeel.html en zat erin, op naam
       van de vorige. De lijst staat in shared/adaptief/register.js; de test
       test/uitloggen-werksleutels.test.js houdt de twee gelijk. */
    ['rtg_pda_token', 'rtg_pda_code', 'rtg_sup_token', 'rtg_sup_station', 'rtg_office_token', 'rtg_werk_sessie']
      .forEach(function(k){ try { localStorage.removeItem(k); } catch(e){} });
    location.reload();
  }

  /* One access portal, using the existing authentication and onboarding routes.
     Draft details stay in memory; passwords go directly to auth, never to chat. */
  (function aanmeldPortaal(){
    const gate = document.getElementById('gate');
    if (!gate || !API.enabled) return;
    gate.dataset.rtgAccess = 'true';
    gate.classList.add('ds-beleving');
    gate.dataset.dsBeleving = 'publiek';
    gate.setAttribute('data-i18n-ignore','');
    gate.innerHTML =
      '<section class="access-brand" aria-label="RTG">' +
        '<div class="access-brand-head"><a href="https://www.rahultravelgroup.com/" aria-label="Rahul Travel Group website"><span translate="no">Rahul Travel Group</span></a>' +
          '<span class="access-brand-actions"><button class="access-language" id="agLanguage" type="button" aria-label="Taal kiezen">NL</button>' +
          '<button class="access-menu" id="agMenu" type="button" aria-label="RTG-menu openen"><i></i><i></i></button></span></div>' +
        '<div class="access-brand-copy"><small>' + 'VEILIGE TOEGANG' + '</small><p id="agBrandLine">Technologie voor het leven.</p></div>' +
        '<div class="access-system" aria-hidden="true"><i class="access-system-ring access-system-ring-one"></i><i class="access-system-ring access-system-ring-two"></i>' +
          '<span class="access-system-node access-system-personal"><b>Personal</b><em>Account</em></span>' +
          '<span class="access-system-node access-system-travel"><b>Travel</b><em>Journey</em></span>' +
          '<span class="access-system-node access-system-work"><b>Work</b><em>Role</em></span>' +
          '<span class="access-system-node access-system-connect"><b>Connect</b><em>People</em></span>' +
          '<span class="access-system-core"><b translate="no">RTG</b><em>Account</em><i></i></span>' +
        '</div>' +
        '<p class="access-brand-principles"><span>Account</span><span>Trust</span><span>Human control</span></p>' +
      '</section>' +
      '<div class="access-content">' +
        '<button class="access-secondary access-back" id="agBack" type="button" hidden>' + 'Terug' + '</button>' +
        '<p class="access-progress" id="agStappen" role="status" aria-live="polite" hidden></p>' +
        '<h1 class="access-title" id="agTitle" tabindex="-1"></h1>' +
        '<p class="access-description" id="agZin"></p>' +
        '<p class="access-language-notice" id="agLanguageNotice" lang="en" hidden></p>' +
        '<p class="ag-experience" id="agExperience" hidden></p>' +
        '<div id="agWelcome">' +
          '<button class="access-primary" id="agPasskey" type="button">' +
            '<svg viewBox="0 0 24 24" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M12 11a2 2 0 0 0-2 2c0 2-.4 3.6-1 5M8 9a4 4 0 0 1 7 2c0 3-.5 5.4-1.5 7.5M12 13c0 3-.6 5.6-1.6 7.7M5.5 8a7 7 0 0 1 12 3c0 3.4-.5 6.4-1.5 9"/></svg>' +
            '<span>' + 'Verder met passkey' + '</span></button>' +
          '<p class="access-hint">' + 'U gebruikt de beveiliging van uw apparaat.' + '</p>' +
          '<button class="access-link" id="agAnders" type="button"><span>' + 'Andere manier' + '</span><span aria-hidden="true">→</span></button>' +
          '<p class="access-new"><span>' + 'Bent u nieuw bij RTG?' +
            '</span> <button id="agNieuw" type="button">' + 'Maak uw RTG' + '</button></p>' +
        '</div>' +
        '<form id="agForm" hidden novalidate>' +
          '<label class="access-field" id="agLabel"><span id="agFieldLabel"></span><input id="agIn" aria-describedby="agZin agError" required></label>' +
          '<div class="access-summary" id="agPersonal" hidden></div>' +
          '<label class="access-field" id="agCodeLabel" hidden><span>' + 'Sms-code, als u die heeft ontvangen' +
            '</span><input id="agCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label>' +
          '<button id="agShowPassword" class="access-secondary" type="button" hidden aria-pressed="false">' + 'Toon wachtwoord' + '</button>' +
          '<details class="access-summary" id="agSummary" hidden><summary>' + 'Controleer uw gegevens' + '</summary><div id="agReview"></div></details>' +
          '<button class="access-primary" id="agGo" type="submit"></button>' +
          '<button class="access-secondary" id="agForgot" type="button" hidden>' + 'Wachtwoord vergeten' + '</button>' +
        '</form>' +
        '<p class="access-status" id="agStatus" role="status" aria-live="polite"></p>' +
        '<p class="access-error" id="agError" role="alert"></p>' +
        '<a class="access-foundation" id="agFoundation" href="/apps/foundation/os-publiek.html" hidden>' +
          'Ontdek FoundationOS. Dit is en blijft altijd 100% gratis.' + '</a>' +
        '<footer class="access-meta"><span class="access-protected" id="agProtected"><i></i>Beveiligde verbinding</span>' +
          '<a id="agPrivacy" href="/apps/juridisch/privacy.html">Privacy</a><a id="agHelp" href="https://www.rahultravelgroup.com/support/">Hulp</a></footer>' +
      '</div>';
    const el = id => gate.querySelector('#' + id);
    const inp = el('agIn'), form = el('agForm'), title = el('agTitle');
    const draft = { name: '', email: '', geboortedatum: '', goals: [], layout: 'balanced' };
    let view = 'welcome', step = 0, busy = false, accountName = '', secondProof = '';
    let passkeyAbort = null, passkeyAttempt = 0;
    let resetToken = new URLSearchParams(location.search).get('reset') || '';
    const interests = window.RTGExperienceHandoff && window.RTGExperienceHandoff.consume();
    let lastMessage = null;
    function message(text, error){
      lastMessage = { text, error:!!error };
      el(error ? 'agStatus' : 'agError').textContent = '';
      el(error ? 'agError' : 'agStatus').textContent = typeof text === 'function' ? text() : (text || '');
      if (error && !form.hidden) inp.setAttribute('aria-invalid', 'true');
    }
    function waiting(on){
      busy = on; form.setAttribute('aria-busy', String(on));
      gate.querySelectorAll('button,input').forEach(button => { button.disabled = on; });
    }
