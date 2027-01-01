/* De gedeelde basis-laag: het vangnet dat elke app-pagina op 9+-niveau houdt.
   Eén klein script, gedeelde stille taken (RTGId woont in shared/id.js):
   1. offline: registreert de juiste service worker (leden-OS of RTFoundation),
      zodat elke pagina ook zonder bereik opent, en meldt rustig als de
      verbinding wegvalt of terugkomt
   2. rust: respecteert prefers-reduced-motion (alle animaties uit) en geeft
      toetsenbord-gebruikers een zichtbare focusrand
   3. begrenzing: zet een maxlength-vangnet op tekstvelden die er geen hebben
      (de server begrenst altijd al; dit voorkomt stil afgekapte invoer)
   4. leren: de app-gids (wat is dit, wat kun je hier, een leerzame tip) via
      /api/gids/app; te openen vanuit het bedieningspaneel via RTGGids.open()
   5. sfeer: laadt het lopende werk bij (shared/uurwerk.js), de gangreserve
      van het huis die als een stil verhaal over alle pagina's doorloopt
   6. kaart: laadt de kaart-uitwijk bij (shared/kaart.js), die geo:-links op
      desktop/iOS opvangt met een eigen paneeltje - coördinaten tonen en laten
      kopiëren, zonder ook maar iets naar een kaart-provider te sturen
   7. (vervallen) de OS-klok woont in shared/klok.js, de mechaniek in
      shared/horlogewerk.js
   8. navigatie: verzekert de centrale iOS-laag en het appmenu op iedere app
      die de basis laadt, tenzij het scherm zichzelf expliciet uitsluit
   9. overdracht: laadt shared/overdracht.js bij zodra er `?overdracht=` in het
      adres staat -- de balk met wat een lid uit zijn mand meenam naar dit
      scherm. Bevestigen doet het domein zelf; deze balk vertelt alleen wat er
      was gekozen (kern/commerce/overdracht.js)
   Geen inloggegevens nodig; werkt hetzelfde in beide werelden. */
(function () {
  // Een gastprogramma is een zelfstandige leesweergave zonder accountshell.
  if (document.body && document.body.dataset.publicPlatform === 'travel-guest') return;
  'use strict';
  if (window.__rtgBasis) return; window.__rtgBasis = true;
  var rtf = location.pathname.indexOf('/apps/foundation/') === 0;
  /* html[data-ds] (/ds/shell.js): het gedrag blijft, de oude vormlagen niet
     (ONTWERPSYSTEEM.md par. 5: een blad buiten een cascadelaag wint). */
  var ds = document.documentElement.hasAttribute('data-ds');

  /* ---- vaste wereldidentiteit, voor alle andere gedeelde lagen -----------
     De toetsbare routekaart vult alleen een ontbrekende wereld aan. Het
     heritage-blad komt bewust LAAT in <head>, na de stijl van het scherm. */
  if (document.body && !ds) document.body.setAttribute('data-rtg-skin', 'heritage');

  function voegBasisStijlToe(pad, id) {
    if (document.documentElement.hasAttribute('data-ds')) return;
    var bestaandBlad = document.getElementById(id) || document.querySelector('link[href^="' + pad + '"]');
    if (bestaandBlad) { if (!bestaandBlad.id) bestaandBlad.id = id; return bestaandBlad; }
    var basisStyleNode = document.createElement('link');
    basisStyleNode.id = id; basisStyleNode.rel = 'stylesheet'; basisStyleNode.href = pad;
    document.head.appendChild(basisStyleNode);
    return basisStyleNode;
  }

  function laadEditorialBlad() {
    voegBasisStijlToe('/shared/rtg-editorial-v4.css', 'rtgEditorialV4Css');
  }

  function laadHeritageBlad() {
    voegBasisStijlToe('/shared/rtg-heritage.css', 'rtgHeritageCss');
    /* Een @import staat volgens CSS altijd vóór de regels van zijn eigenaar.
       V4 moet juist ná alle Heritage-regels komen om werkelijk de ene schil
       te zijn; daarom is dit bewust een volgend stylesheet in de DOM. */
    laadEditorialBlad();
  }

  function pasWereldIdentiteitToe() {
    try {
      if (window.RTGWorldIdentity && window.RTGWorldIdentity.apply) {
        window.RTGWorldIdentity.apply(document, location.href);
      }
    } finally { if (!ds) laadHeritageBlad(); }
  }

  if (window.RTGWorldIdentity) pasWereldIdentiteitToe();
  else {
    var identiteitScript = document.getElementById('rtgWorldIdentityJs') ||
      document.querySelector('script[src^="/shared/rtg-world-identity.js"]');
    if (!identiteitScript) {
      var nieuwIdentiteitScript = document.createElement('script');
      nieuwIdentiteitScript.id = 'rtgWorldIdentityJs';
      nieuwIdentiteitScript.src = '/shared/rtg-world-identity.js';
      nieuwIdentiteitScript.async = false;
      identiteitScript = nieuwIdentiteitScript;
    }
    identiteitScript.addEventListener('load', pasWereldIdentiteitToe, { once: true });
    identiteitScript.addEventListener('error', function () { if (!ds) laadHeritageBlad(); }, { once: true });
    if (!identiteitScript.parentNode) {
      (document.head || document.documentElement).appendChild(identiteitScript);
    }
  }

  if (!ds) voegBasisStijlToe('/ds/componenten/basis.css', 'rtgBasisComponentCss');

  /* ---- taal: elk echt appscherm krijgt dezelfde 114-talige laag ---------
     Vijf grote shells namen i18n.js zelf al op; alle andere schermen hadden
     daardoor geen taalkeuze en hielden hun hardcoded tekst. De basis ligt op
     ieder blijvend appscherm en laadt de taalrail precies één keer. */
  if (!window.RTGi18n && !document.querySelector('script[src^="/shared/i18n.js"]')) {
    var taalScript = document.createElement('script');
    taalScript.src = '/shared/i18n.js'; taalScript.async = false;
    (document.head || document.documentElement).appendChild(taalScript);
  }

  /* De Workspace Runtime begint pas NA identiteit, maar de weg naar binnen is
     ook productervaring. Iedere bestaande en toekomstige app met deze basis
     krijgt daarom dezelfde RTG Access Experience; de laag wordt alleen
     zichtbaar wanneer zij werkelijk een toegangspoort vindt. */
  if (!ds && !window.RTGAccessExperience && !document.querySelector('script[src^="/shared/toegang.js"]')) {
    var toegangScript = document.createElement('script');
    toegangScript.src = '/shared/toegang.js'; toegangScript.async = false;
    (document.head || document.documentElement).appendChild(toegangScript);
  }

  /* In een SPLIT-paneel (same-origin iframe uit shared/split.js) staat de app
     in een halve breedte naast een andere app. De vensterbeheerder en het
     desktopframe die deze class ook zetten bestaan niet meer -- het OS is iOS
     en kent geen zwevende vensters -- maar Split View is er nog, en daar is
     een volle kopbalk per paneel te veel. Vol scherm heeft geen iframe en
     houdt zijn eigen kop. */
  if (window.self !== window.top) {
    try { document.documentElement.classList.add('rtg-in-frame'); } catch (e) {}
  }

  /* ---- 8. centrale navigatie, ook voor iedere NIEUWE app -----------------
     Een app hoeft de veilige weg naar huis niet te onthouden. Vrijwel ieder
     scherm laadt basis.js al; daarom vult deze laag ios.js aan wanneer de
     pagina hem niet zelf heeft opgenomen. Bestaande pagina's houden hun
     expliciete volgorde, maatwerkschermen houden hun eigen uiterlijk en krijgen
     alleen de zwevende menuknop/home-veeg. data-ios-uit blijft de bewuste
     ontsnappingsroute voor een scherm dat echt alle OS-chrome zelf verzorgt. */
  if (!ds && document.body && !document.body.hasAttribute('data-ios-uit') &&
      !document.body.hasAttribute('data-ios-home') && !window.RTGiOS &&
      !document.querySelector('script[src^="/shared/ios.js"]')) {
    var ios = document.createElement('script');
    ios.src = '/shared/ios.js';
    ios.async = false;
    (document.head || document.documentElement).appendChild(ios);
  }

  /* ---- 0. toegankelijkheid: de instelling van het lid, voor alles ----
     Dit staat bovenaan omdat het over LEZEN gaat: wie grote tekst nodig heeft,
     heeft hem nodig vanaf het eerste beeld en niet na een rondje server. De
     stand staat daarom in localStorage en wordt hier meteen toegepast; de
     server is de eigenaar en synchroniseert hem bij (zie shared/toegankelijk.js,
     dat pas later en zonder haast laadt).

     De stand geldt op elke pagina die dit script laadt, en dat is de hele
     familie -- de leden-apps en de RTFoundation. Een app hoeft er niets voor
     te doen en kan er ook niet omheen: de regels staan op html.* en de
     opmaak-tokens van het huis. */
  try {
    var tg = JSON.parse(localStorage.getItem('rtg_toegankelijk') || 'null') || {};
    var el = document.documentElement;
    if (tg.tekst === 'groot' || tg.tekst === 'groter') el.classList.add('rtg-tekst-' + tg.tekst);
    if (tg.contrast === 'hoog') el.classList.add('rtg-contrast');
    if (tg.beweging === 'stil') el.classList.add('rtg-stil');
    if (tg.links === 'streep') el.classList.add('rtg-linkstreep');
    /* Twee die de gedeelde laag ook echt waarmaakt: rtg-rustig dempt de nadruk
       hieronder, en rtg-eending laat shared/deelmenu.js ook korte apps
       opsplitsen. */
    if (tg.nadruk === 'rustig') el.classList.add('rtg-rustig');
    if (tg.eenDing === 'altijd') el.classList.add('rtg-eending');
  } catch (e) {}

  /* ---- 0. het thema, VOOR al het andere ---------------------------------
     De vier thema's (champagne, onyx, bordeaux, royal) hingen aan een script
     dat maar op één pagina stond. Een themakeuze die niet meereist is geen
     thema maar een instelling van dat ene scherm, dus hij hoort in de laag die
     overal ligt -- net als de bladen die hij aanstuurt (die komen mee via de
     @import bovenaan shared/rtg-ui.css).

     ZO VROEG MOGELIJK. Dit script zet een attribuut op <html> en daar hangt de
     grondkleur aan; gebeurt dat pas na het tekenen, dan zie je de oude grond
     even staan. Vandaar hier, boven de service worker, en niet in de opstart
     onderaan.

     De sleutel is rtg_thema_v2. De oude gedeelde donker/licht-eigenaar is na
     migratie van zijn laatste host verwijderd. Een pagina die nog niet om is,
     merkt niets: zonder attribuut geldt gewoon wat de UI-kit al zei. */
  if (!ds && !document.documentElement.hasAttribute('data-rtg-thema') && !document.getElementById('rtgThemasJs')) {
    var th = document.createElement('script');
    th.id = 'rtgThemasJs';
    th.src = '/shared/rtg-themas.js';
    (document.head || document.documentElement).appendChild(th);
  }
/* Heritage Motion vult alleen declaratieve status en toegankelijkheid aan. De
   app houdt haar eigen klik, bevoegdheid en route; dubbel laden is uitgesloten. */
  if (!ds && !window.RTGHeritageMotion && !document.getElementById('rtgHeritageMotionJs') &&
      !document.querySelector('script[src^="/shared/rtg-heritage-motion.js"]')) {
    var bewegingScript = document.createElement('script');
    bewegingScript.id = 'rtgHeritageMotionJs';
    bewegingScript.src = '/shared/rtg-heritage-motion.js';
    bewegingScript.async = false;
    (document.head || document.documentElement).appendChild(bewegingScript);
  }
/* De Continue Key verrijkt uitsluitend de al gemarkeerde Edge-hoofdactie. De
   passieve kern staat ervoor; async=false bewaakt de toevoegvolgorde. */
  if (!ds && !window.RTGContinueKeyCore && !document.getElementById('rtgContinueKeyCoreJs') &&
      !document.querySelector('script[src^="/shared/rtg-continue-key-core.js"]')) {
    var verderKern = document.createElement('script');
    verderKern.id = 'rtgContinueKeyCoreJs';
    verderKern.src = '/shared/rtg-continue-key-core.js';
    verderKern.async = false;
    (document.head || document.documentElement).appendChild(verderKern);
  }
  if (!ds && !window.RTGContinueKey && !document.getElementById('rtgContinueKeyJs') &&
      !document.querySelector('script[src^="/shared/rtg-continue-key.js"]')) {
    var verderScript = document.createElement('script');
    verderScript.id = 'rtgContinueKeyJs';
    verderScript.src = '/shared/rtg-continue-key.js';
    verderScript.async = false;
    (document.head || document.documentElement).appendChild(verderScript);
  }
/* Routes mogen functionele CSS bijladen, maar Heritage blijft het laatste
   materiaalblad. De helper verplaatst alleen de bestaande link. */
  if (!ds && !window.RTGHeritageOrder && !document.getElementById('rtgHeritageOrderJs') &&
      !document.querySelector('script[src^="/shared/rtg-heritage-order.js"]')) {
    var heritageOrderScript = document.createElement('script');
    heritageOrderScript.id = 'rtgHeritageOrderJs';
    heritageOrderScript.src = '/shared/rtg-heritage-order.js';
    heritageOrderScript.async = false;
    (document.head || document.documentElement).appendChild(heritageOrderScript);
  }
/* Iedere echte wereldkamer gebruikt dezelfde Edge. Pagina's die randen.js al
   zelf opnemen blijven eigenaar van hun laadvolgorde; de basis vult hem alleen
   aan wanneer hij ontbreekt. Core bestaat niet als zichtbare vijfde wereld. */
(function () {
  'use strict';
  if (document.documentElement.hasAttribute('data-ds')) return;
  var b = document.body;
  if (!b || ['living', 'travel', 'work', 'foundation'].indexOf(b.getAttribute('data-rtg-world')) < 0) return;
  if (window.RTGRanden || window.__RTGRandenBoot || document.getElementById('rtgRandenJs') ||
      document.querySelector('script[src^="/shared/randen.js"],script[src^="../shared/randen.js"]')) return;
  var s = document.createElement('script');
  s.id = 'rtgRandenJs'; s.src = '/shared/randen.js'; s.async = true;
  (document.head || document.documentElement).appendChild(s);
}());
/* De centrale controllers laden één keer, ook als een route een adapter vóór
   basis nodig heeft. Ze behouden de bestaande nodes en bevoegdheden. De
   letterlijke callsites zijn tevens het controleerbare laadcontract. */
  function laadBasisController(pad, global) {
    if (document.documentElement.hasAttribute('data-ds')) return;
    if (window[global] || document.querySelector('script[src="' + pad + '"]')) return;
    var basisControllerNode = document.createElement('script');
    basisControllerNode.src = pad; basisControllerNode.async = false;
    document.head.appendChild(basisControllerNode);
  }
  laadBasisController('/shared/rtg-route-memory-core.js', 'RTGRouteMemoryCore');
  laadBasisController('/shared/rtg-route-memory.js', 'RTGRouteMemory');
  laadBasisController('/shared/rtg-heritage-transition.js', 'RTGHeritageTransition');
  laadBasisController('/shared/rtg-action-dock.js', 'RTGActionDock');
  laadBasisController('/shared/rtg-edge-preferences.js', 'RTGEdgePreferences');
  laadBasisController('/shared/rtg-heritage-registry.js', 'RTGHeritageRegistry');
  laadBasisController('/shared/rtg-heritage-components.js', 'RTGHeritageComponents');
  laadBasisController('/shared/rtg-editorial-v4-model.js', 'RTGEditorialV4Model');
  laadBasisController('/shared/rtg-editorial-v4-header.js', 'RTGEditorialV4Header');
  laadBasisController('/shared/rtg-editorial-v4.js', 'RTGEditorialV4');
/* De sessie van dit scherm, voor de app-gids (eigenaarsbesluit 19 oktober
   2026: gebruiken vraagt een account; server/kern/elkesessie.js). Elk soort
   scherm draagt zijn eigen token -- lid, zaak, kantoor of PDA -- en een
   Foundation-scherm een gezinsprofiel. Wat er is, reist mee; de server
   beslist. */
  function gidsSessie() {
    var L = window.localStorage, t = '', g = {};
    try {
      t = L.getItem('rtg_member_token') || L.getItem('rtg_sup_token') || L.getItem('rtg_office_token') || L.getItem('rtg_pda_token') || '';
      g = JSON.parse(L.getItem('rtf_sessie') || 'null') || {};
    } catch (e) { /* privévenster: zonder sessie */ }
    return { kop: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t }, code: g.code, token: g.token };
  }
/* Vervolg van basis-01 (op de 10 kB-grens geknipt na de thema-toevoeging van
   de consolidatieronde; de bundelvolgorde is alfabetisch, dus 01, 01b, 02).
   Sectie 1 en verder: offline, verbinding, en de rest. */
  /* ---- 1. offline: de service worker + een rustig verbindingsseintje ---- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    /* De worker neemt de open pagina's over op het moment dat hij actief wordt. Een pagina die
       juist dan nog aan het laden is, mist dat: de zaakpagina gaat na de inlog zelf naar
       ?sector=..., en bleef dan tot de volgende opening zonder offline-vangnet. Zo'n pagina
       vraagt er hier zelf om. */
    var vraagOvername = function (reg) {
      if (reg && reg.active && navigator.serviceWorker.controller !== reg.active) reg.active.postMessage({ type: 'rtg-neem-over' });
    };
    try {
      (rtf ? navigator.serviceWorker.register('/apps/foundation/sw.js', { scope: '/apps/foundation/' })
        : navigator.serviceWorker.register('/sw.js')).then(vraagOvername).catch(function () {});
    } catch (e) {}
  }

  var css = '@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important;}}' +
    ':focus-visible{outline:2px solid var(--gold,#A98F1C);outline-offset:2px;}' +
    /* Het toegankelijkheidsprofiel, inline en niet als apart blad: wie grote
       tekst nodig heeft hoort daar niet eerst een netwerkronde op te wachten.
       De tekstmaat werkt omdat de hele familie in rem meet (ruim drieduizend
       plekken, en precies een in px). Hoog contrast tilt de twee gedempte
       tinten van het huis op zonder een nieuwe kleur te verzinnen: zelfde
       #F4F1EC, alleen minder doorzichtig. */
    'html.rtg-tekst-groot{font-size:118%;}' +
    'html.rtg-tekst-groter{font-size:135%;}' +
    'html.rtg-contrast{--rtg-txt:#FFFFFF;--rtg-muted:rgba(244,241,236,0.94);--rtg-soft:rgba(244,241,236,0.88);--rtg-line:rgba(255,255,255,0.32);}' +
    'html.rtg-stil *,html.rtg-stil *::before,html.rtg-stil *::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important;}' +
    /* Rustig: alles even luid. De accentkleuren van het huis worden de gewone
       tekstkleur, en dikke randen worden dunne lijnen -- zodat niets aan de
       aandacht trekt dat dat niet verdient. */
    'html.rtg-rustig{--gold:var(--txt);--goud:var(--txt);--goldlicht:var(--muted,var(--soft));}' +
    'html.rtg-rustig [class*="badge"],html.rtg-rustig [class*="pill"]{filter:saturate(.35);}' +
    'html.rtg-rustig *{border-width:1px!important;box-shadow:none!important;}' +
    'html.rtg-linkstreep a{text-decoration:underline!important;text-underline-offset:.18em;}' +
    '.bss-net{position:fixed;left:50%;transform:translateX(-50%);top:.6rem;z-index:60;background:#0C0C0B;border:1px solid #444;border-radius:0;color:#eee;font:500 .8rem Inter,system-ui,sans-serif;padding:.45rem .8rem;box-shadow:0 8px 24px rgba(0,0,0,.5);max-width:92vw;}' +
    '.bss-sheet{position:fixed;left:1rem;bottom:1rem;z-index:38;width:min(340px,92vw);background:#151312;border:1px solid var(--gold,#A98F1C);border-radius:0;padding:1rem;color:#eee;font-family:Inter,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);display:flex;flex-direction:column;gap:.55rem;}' +
    '.bss-sheet[hidden]{display:none;}' +
    '.bss-kop{display:flex;align-items:center;justify-content:space-between;gap:.6rem;font-weight:600;font-size:.92rem;}' +
    '.bss-x{background:transparent;border:1px solid #444;border-radius:0;color:#eee;padding:.12rem .5rem;cursor:pointer;font:inherit;}' +
    '.bss-wat{font-size:.84rem;color:#ccc;line-height:1.55;}' +
    '.bss-doe{margin:0;padding-left:1.1rem;font-size:.82rem;color:#bbb;line-height:1.6;}' +
    '.bss-tip{font-size:.8rem;color:#d7c690;line-height:1.5;border-top:1px solid rgba(255,255,255,.08);padding-top:.55rem;}' +
    /* De hulplaag onder de uitleg. Eigen scheidingslijn, want het is een ander
       soort ding: hierboven staat wat dit scherm IS, hieronder wat je doet als
       het niet werkt. De knoppen halen 2,6rem zodat ze op telefoonformaat boven
       de 24x24 van WCAG 2.5.8 blijven; dat is de maat die de a11y-keuring op
       elk raakvlak natelt. */
    '.bss-hulp{border-top:1px solid rgba(255,255,255,.08);padding-top:.55rem;display:flex;flex-direction:column;gap:.45rem;}' +
    '.bss-hulp b{font-size:.72rem;letter-spacing:.14em;text-transform:uppercase;color:#d7c690;font-weight:600;}' +
    '.bss-hulp p{font-size:.8rem;color:#bbb;line-height:1.5;margin:0;}' +
    '.bss-rij{display:flex;gap:.4rem;flex-wrap:wrap;}' +
    '.bss-hulp button,.bss-zaak button{background:transparent;border:1px solid #555;border-radius:0;color:#eee;font:inherit;font-size:.8rem;padding:.5rem .7rem;min-height:2.6rem;min-width:2.6rem;cursor:pointer;}' +
    '.bss-hulp button.bss-ja,.bss-zaak button.bss-ja{background:#eee;color:#111;border-color:#eee;font-weight:600;}' +
    '.bss-zaak{font-size:.78rem;color:#bbb;line-height:1.5;border-left:2px solid #444;padding-left:.55rem;display:flex;flex-direction:column;gap:.35rem;}' +
    '.bss-zaak i{font-style:normal;color:#d7c690;}' +
    '.bss-veld{width:100%;background:transparent;color:#eee;border:1px solid #555;border-radius:0;font:inherit;font-size:.82rem;padding:.5rem;}' +
    /* In een split-paneel is de grote titel dubbelop: je hebt de app zelf net
// Beheert de toegankelijke titel en acties van het gekozen basispaneel.
       gekozen in de paneelkiezer. De titel en de terugknop gaan daarom uit het
       zicht maar blijven in de toegankelijkheidsboom (zelfde techniek als
       .vis-verborgen). De ACTIEknoppen in de balk (zoeken, uploaden, nieuw)
       blijven gewoon staan: dat is bediening, geen chrome. */
    'html.rtg-in-frame body>header{position:static!important;background:none!important;border:0!important;box-shadow:none!important;backdrop-filter:none!important;}' +
    'html.rtg-in-frame .ios-groot,html.rtg-in-frame body>header h1,' +
    'html.rtg-in-frame body>header .ios-terug,html.rtg-in-frame body>header .terug,' +
    'html.rtg-in-frame body>header>a[href^="/apps/app.html"]' +
    '{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;}';
  if (ds) document.documentElement.classList.add('ds-basis');
  else {
    var st = document.createElement('style'); st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  /* de gedeelde rustlaag: één ingetogen stijl die overal dezelfde kalmte legt
     (zachte, trage overgangen + een rustige focusrand). Als apart bestand zodat
     het cachet en pagina's het kunnen overschrijven. */
  if (!ds) {
    var rl = document.createElement('link');
    rl.rel = 'stylesheet'; rl.href = '/shared/rust.css';
    (document.head || document.documentElement).appendChild(rl);
  }

  /* de trage helft van de toegankelijkheid: bij de server ophalen wat het lid
     heeft ingesteld, zodat een tweede toestel het ook krijgt. Zonder haast --
     de stand van dit toestel staat hierboven al op het scherm. */
  var tgs = document.createElement('script');
  tgs.src = '/shared/toegankelijk.js'; tgs.async = true;
  (document.head || document.documentElement).appendChild(tgs);

  /* ---- de gebarenlaag: twee laden onder elke regel ----------------------
     Hij ligt op elk appscherm en DOET IN RUST NIETS. Geen element erbij, geen
     stijl erover; hij wordt pas wakker als een scherm zegt welke acties een
     regel draagt (RTGGebaar.zet / RTGGebaar.lijst). Zo staat de bediening op
     EEN plek in plaats van acht keer net anders (LAT.md regel 4), en kost een
     scherm dat hem niet gebruikt precies niets.

     Zonder haast: een veeg is een tweede handeling, nooit de eerste. Het blad
     laadt de laag zelf bij, dus een pagina hoeft er geen <link> voor te kennen. */
  /* Dit is gedragsinfrastructuur, geen legacy vormlaag. Ook een DS-scherm met
     een expliciete app-adapter (Bestanden, Notities, Mail) moet dezelfde
     omkeerbare veeg- en toetsenbordcontracten behouden. De laag blijft inert
     op schermen die geen acties registreren. */
  /* Bronbundeling vervangt losse <script>-nodes door één appbundel. De oude
     detectie op script[src] zag daardoor juist op productieachtige hosts niet
     dat Canvas of een app-adapter gebaren gebruikte. Laad het gedrag daarom
     als vaste, inerte basisvoorziening; zonder geregistreerde acties maakt het
     geen DOM en op DS-hosts komt de vorm uit het centrale component. */
  if (!window.RTGGebaar && !document.querySelector('script[src^="/shared/gebaar.js"]')) {
    var gb = document.createElement('script');
    gb.src = '/shared/gebaar.js'; gb.async = true;
    (document.head || document.documentElement).appendChild(gb);
  }

  function toost(t) {
    var actueleDs = document.documentElement.hasAttribute('data-ds');
    // Verbinding bezit op DS al de blijvende netwerkstatus. Basis blijft een
    // terugval voor schermen die die owner niet laden, zonder dubbele melding.
    if (actueleDs && window.RTGNet) return;
    var m = document.createElement('div'); m.className = actueleDs ? 'ds-melding toon' : 'bss-net'; m.setAttribute('role', 'status'); m.textContent = t;
    document.body.appendChild(m);
    setTimeout(function () { if (m.parentNode) m.parentNode.removeChild(m); }, 3500);
  }
  window.addEventListener('offline', function () { toost(rtf ? 'Even geen internet; de app werkt gewoon door waar dat kan.' : 'Geen verbinding; de app werkt door waar dat kan.'); });
  window.addEventListener('online', function () { toost('De verbinding is terug.'); });


  /* ---- 9. de overdracht: wat een lid uit zijn mand meenam naar dit scherm
     (shared/overdracht.js). Bevestigen gebeurt in het domein dat er al over
     gaat, en die deuren staan verspreid over tientallen schermen -- dus staat
     de balk op EEN plek en niet in elk van hen. Hij wordt alleen bijgeladen als
     er ook werkelijk een briefje in het adres staat; op elk ander scherm kost
     dit niets. De uitleg staat in kern/commerce/overdracht.js.

     Hij hoort hier en niet bij punt 5 en 6 in basis-02.js, waar de andere twee
     bijladers staan: dat deel zat op 9894 bytes en zou met dit blok over de
     10 kB-leesgrens gaan. Een deelbestand is een GROOTTE-grens en geen
     betekenisgrens -- alle delen draaien in dezelfde functie. ---- */
  if (location.search.indexOf('overdracht=') >= 0) {
    var ovdS = document.createElement('script');
    ovdS.src = '/shared/overdracht.js'; ovdS.async = true;
    (document.head || document.documentElement).appendChild(ovdS);
  }

  /* ---- de toestelsleutel: het bezitsbewijs bij zware handelingen ----
     NIET async: dit script haakt op fetch, en laadt het pas na het eerste
     betaalverzoek, dan gaat dat verzoek zonder bewijs de deur uit. De uitleg
     staat in shared/toestelsleutel.js; hier staat het omdat een regel die op
     elk scherm herhaald moet worden, over een half jaar op een scherm
     ontbreekt -- en dat is dan het scherm waar geld beweegt. */
  var tsl = document.createElement('script');
  tsl.src = '/shared/toestelsleutel.js';
  (document.head || document.documentElement).appendChild(tsl);
/* de toegankelijkheidshelpers van de gedeelde laag */
  var MELDPLEKKEN = '#toast,.toast,#melding,.melding,[data-toast],.status';
  /* ---- de toegankelijkheidshelpers van de gedeelde laag ----

     Twee dingen die op ELK scherm moeten gelden en die geen enkele pagina zelf
     hoeft te doen: een melding die wordt voorgelezen, en een venster waar je
     niet ongemerkt uit tabt. Ze staan in een eigen deel omdat basis-02.js met
     hen erbij op 14,6 KB kwam en de grens 10 is (check.js regel 13) -- en omdat
     ze samen een onderwerp zijn: wat de schil doet voor wie het scherm niet
     ziet of niet met een muis bedient.

     Ze worden aangeroepen vanuit start() in basis-02.js. Dat mag: alle delen
     van deze bundel zitten in EEN IIFE, dus een functie die hier staat is daar
     gewoon bekend. */

  /* MELDINGEN DIE NIEMAND HOORT.

     Bijna elk scherm hier heeft een toast of een statusregel: "bewaard",
     "netwerk weg", "dat mag niet". Ze verschijnen in beeld, en voor wie ze niet
     ZIET gebeurt er niets. Een schermlezer leest alleen voor wat in een live
     region staat, en dat is precies wat deze elementen niet waren -- gemeten
     over 259 schermen: 46 stille meldplekken op 42 schermen (25x #melding, 11x
     #toast, 9x .status).

     Waarom hier en niet per pagina: het zijn 42 schermen met dezelfde vorm, en
     42 losse reparaties lopen uiteen. `role="status"` is bovendien de zachte
     variant (aria-live=polite): hij onderbreekt niets en wacht tot de lezer
     uitgesproken is. Voor een echte fout is `alert` de juiste rol, maar die
     kiest een pagina zelf -- wie al een rol heeft, houdt hem.

     Een statische regel die nooit verandert wordt hier ook een status, en dat
     is onschadelijk: een live region meldt alleen WIJZIGINGEN. */
  function meldingenHoorbaar() {
    var kandidaten = document.querySelectorAll(MELDPLEKKEN);
    for (var i = 0; i < kandidaten.length; i++) {
      var el = kandidaten[i];
      if (el.getAttribute('role') || el.getAttribute('aria-live')) continue;   // eigen keuze wint
      el.setAttribute('role', 'status');
    }
  }

  /* EEN MODAAL WAAR JE UIT TABT, IS GEEN MODAAL.

     `aria-modal="true"` vertelt een schermlezer: negeer de rest van de pagina.
     Het doet NIETS aan de tabvolgorde. Staat de achtergrond dan nog open, dan
     tabt iemand met een toetsenbord de melding uit en landt op knoppen die zijn
     schermlezer niet meer voorleest -- hij hoort stilte en weet niet waar hij
     is. Dat is erger dan geen modaal.

     Gemeten over 259 schermen: twee eigen vensters, en het ene (de onboarding
     van app.html) liet dertien focusbare elementen buiten zich staan terwijl het
     aria-modal droeg.

     `inert` is de enige manier om dat in een keer waar te maken: het haalt een
     tak uit de tabvolgorde EN uit de toegankelijkheidsboom. Een browser zonder
     inert-ondersteuning valt terug op de oude situatie en niet op iets ergers.

     Dit doet BEWUST geen Escape-afhandeling: of een venster gesloten mag worden
     hangt af van wat het vraagt (een onboardingpoort is niet hetzelfde als een
     tip), en dat weet de pagina en niet deze laag. */
  var inertGezet = [], modaalGepland = false, kwamVan = null;

  /* WAAR DE FOCUS VANDAAN KWAM, bijgehouden terwijl het gebeurt.

     Eerste poging onthield hem op het moment dat deze laag de focus in het
     venster zette, en die kwam altijd te laat: een pagina die zijn venster
     opent, zet de focus er zelf al in (shared/uitvoer.js doet `laag.hidden =
     false; knop.focus()` in EEN tik). De waarnemer draait pas daarna, en ziet
     dan alleen nog een focus die al binnen staat. Wie wil weten waar iemand
     vandaan kwam, moet meekijken en niet achteraf vragen. */
  var kwamVanBuiten = null;
  function focusSpoor() {
    document.addEventListener('focusin', function (e) {
      var m = openModaal();
      if (!m || !m.contains(e.target)) kwamVanBuiten = e.target;
    }, true);
  }

  /* Welk venster staat er OPEN -- apart, want twee plekken hebben het nodig en
     de tweede mag niet wachten (zie modaalLos hieronder).

     DE LAATSTE WINT, EN DAT KOSTTE EEN TOETS. Eerst nam deze de EERSTE in de
     boom, en op app.html staat dat vast: de onboardingpoort staat in de markup,
     en een venster dat later opengaat wordt aan het eind van <body> gehangen.
     Toen pin-herstel zijn eigen scherm opende, sloot deze laag dus alles buiten
     de ONBOARDING af -- inclusief dat nieuwe scherm. Het stond bovenop, in
     beeld, en was onaanklikbaar; de tik viel door naar het veld eronder.
     test/pinherstel.e2e.js zakte erop.

     Later in de boom is bovenop, dus telt de laatste. */
  function openModaal() {
    var kandidaten = document.querySelectorAll('[aria-modal="true"]');
    for (var i = kandidaten.length - 1; i >= 0; i--) {
      var k = kandidaten[i];
      if (k.hidden || !k.getClientRects().length) continue;
      var cs = window.getComputedStyle(k);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      return k;
    }
    return null;
  }

  /* LOSLATEN MAG NOOIT EEN FRAME WACHTEN, en die regel komt uit een fout die ik
     zelf heb gemaakt. Het afsluiten hangt in een requestAnimationFrame om een
     regen van mutaties te bundelen, en het loslaten hing daar aan vast. Gevolg:
     na het sluiten van een venster stond de rest van de pagina nog een frame
     lang op inert. Een mens merkt dat zelden, maar wat er in dat frame gebeurt
     is niet niets -- een pagina die na het sluiten de focus terugzet op de knop
     waar de tik vandaan kwam, zet hem op een INERT element, en dan valt de focus
     terug op body. Twee schermtoetsen in test/premium.e2e.js zakten er precies
     op ("in een veld komt de letter gewoon in het veld", "de focus gaat terug
     naar de knop waar de tik vandaan kwam").

     Dus: sluiten mag wachten, loslaten niet.

     EN DE FOCUS TERUG, WANT WIJ HEBBEN HEM WEGGEHAALD. Zelfs zonder dat frame
     vertraging kan een pagina hem niet zelf terugzetten: zij sluit het venster
     en zet de focus op de knop waar de tik vandaan kwam, allebei in dezelfde
     tik -- en op dat moment staat die knop nog op inert, dus de focus valt op
     body. De waarnemer draait pas daarna. Dat is geen fout van de pagina: hij
     deed het goed voordat deze laag bestond.

     Dus onthoudt deze laag waar de focus vandaan kwam en zet hem terug als hij
     bij het loslaten NERGENS staat. Heeft de pagina hem intussen zelf ergens
     neergezet, dan blijft die keuze staan -- de pagina weet beter waar hij
     hoort dan wij. */
  function modaalLos() {
    if (!inertGezet.length || openModaal()) return false;
    for (var i = 0; i < inertGezet.length; i++) inertGezet[i].inert = false;
    inertGezet = [];
    /* "Nergens" is meer dan body. In het echte geval (shared/uitvoer.js) doet de
       pagina `laag.hidden = true; knop.focus();` in EEN tik: die focus valt weg
       omdat de knop nog inert is, en de focus BLIJFT dan staan op de knop in het
       zojuist verborgen venster -- een element zonder afmetingen, waar niemand
       iets aan heeft. Pas een tel later laat de browser hem los naar body. Wie
       alleen op body test, komt te laat. */
    var actief = document.activeElement;
    var nergens = !actief || actief === document.body ||
      !actief.getClientRects || !actief.getClientRects().length;
    var terug = kwamVan || kwamVanBuiten;
    if (terug && nergens && document.contains(terug)) {
      try { terug.focus({ preventScroll: true }); } catch (e) { try { terug.focus(); } catch (e2) {} }
    }
    kwamVan = null;
    return true;
  }

  function modaalAfsluiten() {
    var open = openModaal();
    // eerst terugdraaien wat we eerder hebben afgesloten
    for (var j = 0; j < inertGezet.length; j++) inertGezet[j].inert = false;
    inertGezet = [];
    if (!open || open.tagName === 'DIALOG') return;   // <dialog> doet dit zelf
    /* OP ELK NIVEAU, en niet alleen bovenaan. Eerste versie zocht de bovenste
       voorouder van het venster en sloot diens BUREN af -- gemeten op app.html:
       van de dertien focusbare elementen buiten het venster kwamen er zo maar
       twee achter inert te staan, want het venster hangt middenin dezelfde tak
       als de rest van de app. Wie de wereld buiten een venster wil afsluiten,
       loopt omhoog en sluit op iedere verdieping de buren af. */
    for (var k = open; k && k !== document.body; k = k.parentElement) {
      var ouder = k.parentElement; if (!ouder) break;
      for (var n = ouder.firstElementChild; n; n = n.nextElementSibling) {
        if (n === k || n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.contains(open)) continue;
        try { n.inert = true; inertGezet.push(n); } catch (e) { /* oude browser: laat staan */ }
      }
    }
    /* En de focus hoort erin te staan. Zonder dit blijft de focus achter op de
       knop die het venster opende -- in een inerte tak, dus nergens. */
    if (!open.contains(document.activeElement)) {
      // waar hij vandaan kwam, zodat modaalLos() hem straks kan teruggeven
      if (document.activeElement && document.activeElement !== document.body) kwamVan = document.activeElement;
      var eerste = open.querySelector('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])');
      var doel = eerste || open;
      if (!eerste && !open.hasAttribute('tabindex')) open.setAttribute('tabindex', '-1');
      try { doel.focus({ preventScroll: true }); } catch (e) { try { doel.focus(); } catch (e2) {} }
    }
  }

  /* Dezelfde behandeling voor een tak die er LATER bij komt: een scherm dat een
     kaart met een statusregel erin aanmaakt, gaf anders niets terug. Wordt
     aangeroepen vanuit de waarnemer in basis-02.js. */
  function meldingenIn(n) {
    if (!n || !n.querySelectorAll) return;
    var kandidaten = n.matches && n.matches(MELDPLEKKEN) ? [n] : [];
    kandidaten = kandidaten.concat([].slice.call(n.querySelectorAll(MELDPLEKKEN)));
    for (var i = 0; i < kandidaten.length; i++) {
      var m = kandidaten[i];
      if (!m.getAttribute('role') && !m.getAttribute('aria-live')) m.setAttribute('role', 'status');
    }
  }
  /* ---- 5. het lopende werk: de gangreserve-laag van het huis ---- */
  if (!ds) {
    var uw = document.createElement('script');
    uw.src = '/shared/uurwerk.js'; uw.async = true;
    (document.head || document.documentElement).appendChild(uw);
  }

  /* ---- 6. de kaart-uitwijk: geo:-links op desktop/iOS opvangen met een eigen
     paneeltje (coördinaten tonen + kopiëren), zonder iets naar derden ---- */
  if (!ds) {
    var km = document.createElement('script');
    km.src = '/shared/kaart.js'; km.async = true;
    (document.head || document.documentElement).appendChild(km);
  }

  /* ---- 3. het maxlength-vangnet, ook voor later gerenderde velden ---- */
  function zetGrens(v) {
    var t = (v.type || 'text').toLowerCase();
    if (v.tagName === 'TEXTAREA') v.setAttribute('maxlength', '6000');
    else if (['text', 'search', 'email', 'tel', 'url', 'password'].indexOf(t) >= 0) v.setAttribute('maxlength', '300');
  }
  function begrens(root) {
    // ook een kaal toegevoegd veld zelf meenemen (querySelectorAll kijkt alleen naar kinderen)
    if (root.matches && root.matches('input:not([maxlength]),textarea:not([maxlength])')) zetGrens(root);
    var velden = (root.querySelectorAll ? root.querySelectorAll('input:not([maxlength]),textarea:not([maxlength])') : []);
    for (var i = 0; i < velden.length; i++) zetGrens(velden[i]);
  }
  /* Eén springlink per scherm. tabindex=-1 verplaatst ook werkelijk de focus,
     zodat de volgende Tab bij de inhoud begint. De bundeldelen zijn de bron. */
  function springNaarInhoud() {
    function koppelSpring(anker, doel) {
      if (!anker || !doel || !doel.id) return false;
      anker.setAttribute('href', '#' + doel.id);
      return true;
    }
    var actueleDs = document.documentElement.hasAttribute('data-ds');
    var bestaandeSpring = document.querySelector('.rtg-spring');
    /* Een werkende route-eigen springlink blijft eigenaar. */
    var eigen = document.querySelector('a.skip, a.skiplink, a[href^="#"][class*="skip"]');
    if (eigen) {
      var eersteFocus = null;
      var kand = document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])');
      for (var i = 0; i < kand.length; i++) {
        var e = kand[i];
        if (!e.getClientRects().length) continue;
        var cs = window.getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (e.disabled || e.tabIndex < 0) continue;
        eersteFocus = e; break;
      }
      if (eersteFocus === eigen) return;                        // die van hen doet het werk al
    }
    var doel = document.querySelector('#main, main, [role="main"]') || document.querySelector('h1');
    if (!doel) return;                                          // niets om naartoe te springen
    if (!doel.id) doel.id = 'rtg-inhoud';
    if (!doel.hasAttribute('tabindex')) doel.setAttribute('tabindex', '-1');

    var basisSpringLink = bestaandeSpring || document.createElement('a');
    /* De centrale basiscomponent bezit de presentatie op beide soorten host.
       Legacy-schermen laden dit component al via basis-01; een tweede
       springlinkstijl in world-desktop maakte de laadgraaf weer dubbel. */
    var springKlasse = 'rtg-spring ds-basis__spring';
    if (basisSpringLink.className !== springKlasse) basisSpringLink.className = springKlasse;
    koppelSpring(basisSpringLink, doel);
    if (basisSpringLink.textContent !== 'Naar de inhoud') basisSpringLink.textContent = 'Naar de inhoud';
    if (basisSpringLink.hasAttribute('hidden')) basisSpringLink.removeAttribute('hidden');
    if (basisSpringLink.hasAttribute('inert')) basisSpringLink.removeAttribute('inert');
    if (basisSpringLink.hasAttribute('aria-hidden')) basisSpringLink.removeAttribute('aria-hidden');
    if (!basisSpringLink.dataset.rtgSpringGebonden) {
      basisSpringLink.dataset.rtgSpringGebonden = '1';
      basisSpringLink.addEventListener('click', function () {
        var id = (basisSpringLink.getAttribute('href') || '').slice(1);
        var actueelDoel = id && document.getElementById(id);
        if (!actueelDoel) return;
        try { actueelDoel.focus({ preventScroll: false }); } catch (e) { actueelDoel.focus(); }
      });
    }
    if (document.body.firstChild !== basisSpringLink) document.body.insertBefore(basisSpringLink, document.body.firstChild);
  }

  function start() {
    springNaarInhoud();
    /* de twee helpers uit basis-01c.js: meldingen die worden voorgelezen, en een
       venster dat de rest van de pagina afsluit zolang het open staat */
    meldingenHoorbaar();
    focusSpoor();
    modaalAfsluiten();
    begrens(document);
    try {
      new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) {
          var n = muts[i].addedNodes[j];
          if (n && n.nodeType === 1) { begrens(n); meldingenIn(n); }
        }
        /* Een venster gaat open door `hidden` of een klasse, niet door een nieuw
           element -- daarom ook op attributen letten, gebundeld in een frame.

           LOSLATEN GAAT WEL METEEN. Zie modaalLos() in basis-01c.js: een frame
           wachten met het opheffen van inert betekent dat een pagina die na het
           sluiten de focus terugzet, hem op een inert element zet.

           De springlink meet de opmaak. Per wijziging dwong dat tijdens het
           opbouwen telkens een volledige herberekening af; hij gaat nu mee. */
        modaalLos();
        if (!modaalGepland) { modaalGepland = true; requestAnimationFrame(function () { modaalGepland = false; springNaarInhoud(); modaalAfsluiten(); }); }
      }).observe(document.body, { childList: true, subtree: true,
        attributes: true, attributeFilter: ['hidden', 'class', 'style', 'aria-modal'] });
    } catch (e) {}

    /* ---- 4. de app-gids als rustige leerlaag ----
       Dit was een zwevend vraagteken linksonder, precies onder de themakiezer
       en de taalknop: drie losse knopjes op dezelfde vierkante centimeter. De
       gids zelf blijft ongewijzigd; alleen de ingang verhuisde naar het
       bedieningspaneel (shared/bediening.js), dat RTGGids.open() aanroept.

       HIJ HEET RTGGids EN NIET RTGUitleg. Die naam is van shared/uitleg.js --
       het uitlegknopje bij een besturing, met een heel andere vorm (.knop()).
       Op apps/spelen.html laadden ze allebei, uitleg.js eerst, en dan won deze
       en was .knop() weg. Geen foutmelding: shared/osmenu.js kijkt keurig of
       .knop bestaat, ziet van niet, en laat het knopje gewoon weg. */
    var sheet = null, gidsFocus = null;
    function sluit() {
      if (!sheet) return;
      if (ds && sheet.open) sheet.close();
      sheet.remove(); sheet = null;
      if (gidsFocus && gidsFocus.isConnected) gidsFocus.focus({ preventScroll: true });
      gidsFocus = null;
    }
    function openGids(opties) {
      var zaak = opties && typeof opties.zaak === 'string' ? opties.zaak : '';
      if (sheet && sheet.isConnected) { if (!zaak) return; sluit(); }
      gidsFocus = document.activeElement;
      sheet = document.createElement(ds ? 'dialog' : 'section');
      sheet.className = 'bss-sheet' + (ds ? ' ds-basis__gids ds-dialoog' : '');
      sheet.setAttribute('aria-label', 'Uitleg over deze app');
      sheet.innerHTML = '<div class="bss-kop"><span></span><button class="bss-x" type="button" aria-label="Sluiten">✕</button></div>' +
        '<div class="bss-wat">Even ophalen…</div>';
      sheet.querySelector('.bss-kop span').textContent = document.title || 'Deze app';
      document.body.appendChild(sheet);
      sheet.querySelector('.bss-x').addEventListener('click', sluit);
      if (ds) {
        sheet.addEventListener('cancel', function (e) { e.preventDefault(); sluit(); });
        sheet.showModal();
      }
      sheet.querySelector('.bss-x').focus();
      var gs = gidsSessie(); // de sessie van dit scherm: ./basis-01ae-sessie.js
      var eigenSheet = sheet;
      function actueel() { return sheet === eigenSheet && eigenSheet.isConnected && JSON.stringify(gidsSessie()) === JSON.stringify(gs); }
      fetch('/api/gids/app', { method: 'POST', headers: gs.kop, body: JSON.stringify({ pad: location.pathname, code: gs.code, token: gs.token }) })
        .then(function (r) { if (!r.ok) throw new Error('uitleg niet beschikbaar'); return r.json(); })
        .then(function (d) {
          if (!actueel()) return;
          if (!d || d.error || !d.gids) throw new Error('uitleg ontbreekt');
          var g = d.gids, wat = sheet.querySelector('.bss-wat');
          wat.textContent = g.wat;
          var ul = document.createElement('ul'); ul.className = 'bss-doe';
          (g.doe || []).forEach(function (x) { var li = document.createElement('li'); li.textContent = x; ul.appendChild(li); });
          sheet.appendChild(ul);
          var tip = document.createElement('div'); tip.className = 'bss-tip'; tip.textContent = '' + g.tip;
          sheet.appendChild(tip);
        })
        .catch(function () { if (actueel()) sheet.querySelector('.bss-wat').textContent = 'De uitleg is er zo weer; sluit dit venster en probeer opnieuw.'; });
      hulplaag(zaak);
    }

    /* De hulplaag (4b) staat in ./basis-02b.js: dit bestand ging er met 15,6 KB
       mee over de omvangsgrens van keuringsregel 13. De delen worden rauw
       aaneengeplakt op alfabet (scripts/bundel.js), dus de knip loopt gewoon
       midden door start() heen -- net als die tussen basis-01 en -01b. */
/* Vervolg van basis-02: de algemene hulp van de app-gids. Het gekozen gesprek
   en de afsluiting staan in basis-02c. Geknipt omdat basis-02.js met 15,6 KB over de
   grens van keuringsregel 13 ging; de delen worden rauw aaneengeplakt op
   alfabet, dus dit bestand begint en eindigt midden in een scope. Zelfde vorm
   als de knip tussen basis-01, -01b en -01c.

   WAT HIER STAAT is de ledenkant van RTG Service: wat er klaarstaat om te
   bevestigen, welke zaken er lopen, iets melden, en de knop die er niet was --
   "ik wil een mens". Zie server/kern/service/mens.js voor waarom die knop een
   contract is en geen beleefdheid. */
    /* Servicehulp blijft bij de bestaande gids. Alleen een actuele leden-
       sessie mag eigen servicegegevens publiceren of een opdracht sturen. */
    function tok() { try { return localStorage.getItem('rtg_member_token'); } catch (e) { return null; } }
    function hulpActueel(blok) {
      return !!blok && blok.isConnected && sheet === blok._sheet && tok() === blok._token;
    }
    function hulpFout(blok, doel) {
      if (hulpActueel(blok)) doel.textContent = 'Niet gelukt. Probeer opnieuw.';
      else if (blok) blok.remove();
    }
    function svc(pad, lijf, blok) {
      var t = tok();
      if (!t || !hulpActueel(blok)) return Promise.reject(new Error('sessie gewijzigd'));
      return fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
        body: JSON.stringify(lijf || {}) }).then(function (r) {
        return r.json().then(function (d) {
          if (!hulpActueel(blok)) { blok.remove(); throw new Error('sessie gewijzigd'); }
          if (!r.ok || !d || d.error || d.ok === false || (/\/(bevestig|weiger|mens|open|bericht)$/.test(pad) && d.ok !== true)) throw new Error('service niet bevestigd');
          return d;
        });
      });
    }
    function el(soort, klasse, tekst) {
      var n = document.createElement(soort);
      if (klasse) n.className = klasse;
      if (tekst != null) n.textContent = tekst;
      return n;
    }
    function knop(klasse, tekst, doe) {
      var b = el('button', klasse, tekst);
      b.type = 'button';
      b.addEventListener('click', doe);
      return b;
    }
    function hulplaag(zaak) {
      if (!tok() || !sheet) return;
      var blok = el('div', 'bss-hulp');
      blok._token = tok(); blok._sheet = sheet; blok._zaak = zaak || '';
      blok.appendChild(el('b', null, 'Hulp nodig?'));
      sheet.appendChild(blok);
      Promise.all([
        svc('/api/service/bevestigingen', null, blok).catch(function () { return null; }),
        svc('/api/service/mijn', null, blok).catch(function () { return null; }),
        svc('/api/service/stand', null, blok).catch(function () { return null; }),
        svc('/api/service/bel/mijn', null, blok).catch(function () { return null; })
      ]).then(function (uit) { teken(blok, uit[0], uit[1], uit[2], uit[3]); })
        .catch(function () { blok.remove(); });
    }

    function teken(blok, verzoeken, mijn, stand, bel) {
      if (!hulpActueel(blok)) { blok.remove(); return; }

      /* DE PERSOONLIJKE STAND, en alleen als hij iets ZEGT. Raakt er geen
         storing aan uw zaken, dan staat er niets -- geen groen vinkje en geen
         "alles werkt". Dat laatste zou een bewering zijn over beschikbaarheid,
         en die wordt niet per lid gemeten; een geruststelling zonder meting is
         precies wat BESTUUR.md verbiedt. De server zegt hetzelfde in zijn
         `let`, dus dit scherm verzint er niets bij. */
      ((stand && stand.raakt) || []).forEach(function (r) {
        var w = el('div', 'bss-zaak');
        w.appendChild(el('i', null, 'Storing ' + r.incident));
        w.appendChild(el('p', null, r.zin));
        blok.appendChild(w);
      });
      /* HET VERZOEK OM EEN BEVESTIGING GAAT VOOR. Er zit een medewerker aan de
         telefoon te wachten; al het andere kan wachten. */
      ((verzoeken && verzoeken.verzoeken) || []).forEach(function (v) {
        var z = el('div', 'bss-zaak');
        /* WIE VRAAGT DIT. `v.machine` komt van de server en wordt daar afgeleid
           uit een voorvoegsel dat niemand zelf kan zetten. Zonder deze regel
           las een lid hier "ai:onderzoeker vraagt toegang" -- een technische
           sleutel waar een naam hoort te staan, en niets dat zegt dat er geen
           mens meekijkt. */
        z.appendChild(el('i', null, (v.machine ? 'Rahul AI' : v.mens) + ' vraagt toegang'));
        if (v.machine) z.appendChild(el('p', null, 'Dit is een machine, geen medewerker.'));
        z.appendChild(el('p', null, v.reden));
        z.appendChild(el('p', null, 'Opent: ' + v.capabilities.join(', ') + '. Zaak ' + v.zaak + '.'));
        var rij = el('div', 'bss-rij');
        rij.appendChild(knop('bss-ja', 'Bevestigen', function () {
          svc('/api/service/bevestig', { id: v.id }, blok).then(function () { z.textContent = 'Bevestigd.'; }).catch(function () { hulpFout(blok, z); });
        }));
        rij.appendChild(knop(null, 'Nee', function () {
          svc('/api/service/weiger', { id: v.id }, blok).then(function () { z.textContent = 'Geweigerd.'; }).catch(function () { hulpFout(blok, z); });
        }));
        z.appendChild(rij);
        // de terugvalcode bestaat pas als het lid erom vraagt (kern/service/bevestiging-code.js)
        var cr = el('p', null, 'Kunt u niet bevestigen? ');
        cr.appendChild(knop(null, 'Toon een code om voor te lezen', function () {
          svc('/api/service/bevestiging/toon', { id: v.id }, blok).then(function (d) {
            cr.textContent = d && d.code ? 'Lees deze code voor: ' + d.code + ' (' + v.minuten + ' minuten, een keer).'
              : ((d && d.error) || 'Er is nu geen code te krijgen.');
          }).catch(function () { hulpFout(blok, cr); });
        }));
        z.appendChild(cr);
        blok.appendChild(z);
      });

      var lopend = zaakRijen(blok, (mijn && mijn.zaken) || []); // ./basis-02c.js
      var rij = el('div', 'bss-rij');
      rij.appendChild(knop(null, lopend.length ? 'Nog iets melden' : 'Iets melden', function () { meldForm(blok); }));
      /* "IK WIL EEN MENS", en dit is de knop die er niet was. Een lid kon wel
         geholpen worden en niet zelf om een mens vragen; kern/service/mens.js
         legt uit waarom dat twee verschillende dingen waren. */
      if (lopend.length) {
        rij.appendChild(knop(null, 'Ik wil een mens', function () {
          svc('/api/service/mens', { id: lopend[0].id }, blok).then(function (d) {
            rij.replaceWith(el('p', null, (d && d.let) || 'Doorgezet.'));
          }).catch(function () { hulpFout(blok, rij); });
        }));
        /* MEEKIJKEN IS GEEN STILLE BEVOEGDHEID. De gebruiker opent zelf een
           zaakgebonden sessie en kiest daarna in de browser welk scherm wordt
           gedeeld. De sessie is beschikbaar naast schriftelijke hulp en hangt
           niet aan de betaalde belpas. */
        rij.appendChild(knop(null, 'Veilig scherm delen', function () {
          location.href = '/apps/service-bel.html?ondersteuning=1&zaak=' + encodeURIComponent(lopend[0].id);
        }));
      }
      /* DE BELKNOP, alleen waar hij bestaat (Lifestyle en Business: de ladder,
         geen weglating). Een mens vragen staat er al; dat is een ondergrens
         (kern/service/mens.js). Een eigen scherm, want deze la verdwijnt zodra
         je navigeert, en een gesprek dat daarmee wegvalt is erger dan geen knop. */
      if (bel && bel.mag && bel.mag.mag && (!blok._zaak || lopend.length)) {
        rij.appendChild(knop(null, 'Bel RTG', function () {
          var z = lopend.length ? ('?zaak=' + encodeURIComponent(lopend[0].id)) : '';
          location.href = '/apps/service-bel.html' + z;
        }));
      }
      blok.appendChild(rij);
    }

    /* Het formulier is met opzet EEN veld. Een melder die eerst een categorie,
       een prioriteit en een subonderwerp moet kiezen, kiest ze verkeerd, en de
       routering leest ze toch liever uit wat hij typt plus waar hij stond
       (kern/service/router.js). */
    function meldForm(blok) {
      if (!hulpActueel(blok)) { blok.remove(); return; }
      var f = el('div', 'bss-zaak');
      var veld = el('textarea', 'bss-veld');
      veld.rows = 3;
      veld.setAttribute('aria-label', 'Wat is er aan de hand?');
      veld.placeholder = 'Wat is er aan de hand?';
      f.appendChild(veld);
      f.appendChild(knop('bss-ja', 'Versturen', function () {
        var t = String(veld.value || '').trim();
        if (t.length < 3) { veld.focus(); return; }
        svc('/api/service/open', { titel: t.slice(0, 110), tekst: t,
          betrokken: { soort: 'scherm', code: location.pathname } }, blok)
          .then(function (d) {
            f.textContent = (d && d.zaak)
              ? 'Genoteerd als ' + d.zaak.id + '. U hoort van ons.'
              : ((d && d.error) || 'Er ging iets mis.');
          }).catch(function () { hulpFout(blok, f); });
      }));
      blok.appendChild(f);
      veld.focus();
    }
/* Een besluit over iets van het lid zelf, en een keer bezwaar (server/kern/moderatie-bezwaar.js).
   In de gids, want die staat op elk scherm: de melding opent `#bezwaar=<soort>.<nummer>` op het
   scherm waar het over gaat. Rauw vervolg van basis-02c. */
    function besluitGids(soort, id) {
      openGids({});
      var eigen = sheet, blok = el('section', 'bss-zaak');
      if (!eigen) return;
      blok.dataset.besluit = soort + '.' + id;
      blok.setAttribute('aria-label', 'Het besluit over uw bericht');
      eigen.insertBefore(blok, eigen.querySelector('.bss-wat'));
      function er() { return sheet === eigen && blok.isConnected; }
      function regel(kop, tekst) { if (tekst) { blok.appendChild(el('b', null, kop)); blok.appendChild(el('p', null, tekst)); } }
      function vraag(pad, extra) {
        return fetch(pad, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok() },
          body: JSON.stringify(Object.assign({ soort: soort, id: id }, extra || {})) }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok || !d.besluit) throw new Error(d.error || 'Dit is nu niet beschikbaar. Probeer het zo opnieuw.');
            return d.besluit;
          });
        });
      }
      /* Een besluit over het lid zelf (server/kern/moderatie-maatregel.js): wat geldt er, en tot wanneer. */
      function maatregel(b, terug) {
        var m = b.maatregel, op = function (d) { return new Date(d).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }); };
        blok.appendChild(el('h3', null, terug ? 'Dit besluit is ingetrokken' : b.naam));
        if (terug) return;
        if (m.soort === 'dicht' || m.account) { blok.appendChild(el('p', null, m.soort === 'dicht'
          ? 'U kunt niet plaatsen, reageren of een gesprek beginnen. Er is geen einddatum. Lezen, boeken, betalen en hulp vragen kan wel.'
          : m.uitgevoerd ? 'Uw account is beëindigd. Uw geld, facturen en lopende bestellingen blijven bereikbaar.'
            : 'Twee medewerkers besloten dit. ' + (b.bezwaar && !b.uitkomst ? 'Zolang uw bezwaar loopt, gaat uw account niet dicht.' : 'Op ' + op(m.uitvoerAt) + ' gaat uw account dicht. Uw geld, facturen en lopende bestellingen blijven bereikbaar.'))); return; }
        blok.appendChild(el('p', null, m.soort === 'beeindigen'
          ? (m.uitgevoerd ? 'Uw lidmaatschap is opgezegd en loopt tot ' + op(m.uitgevoerd) + '.'
            : 'Twee medewerkers besloten dit. ' + (b.bezwaar && !b.uitkomst ? 'Zolang uw bezwaar loopt, zeggen wij niets op.' : 'Op ' + op(m.uitvoerAt) + ' zeggen wij uw lidmaatschap op, met de gewone opzegtermijn.'))
          : !m.loopt ? 'Dit liep tot ' + op(m.tot) + ' en is voorbij.'
            : m.soort === 'schorsing' ? 'Tot ' + op(m.tot) + ' kunt u niet plaatsen, reageren of een gesprek beginnen. Lezen, boeken, betalen en hulp vragen kan wel. Daarna gaat het vanzelf weer open.'
              : 'Deze waarschuwing geldt tot ' + op(m.tot) + ' en vervalt dan vanzelf.'));
      }
      function toon(b) {
        if (!er()) return;
        blok.textContent = '';
        var terug = b.uitkomst && b.uitkomst.teruggezet;
        if (b.gezin) { // een melding over een kind; de ouder leest mee (server/kern/moderatie-gezin.js)
          blok.appendChild(el('h3', null, terug ? 'Dit besluit is ingetrokken' : b.naam));
          if (!terug) blok.appendChild(el('p', null, b.gezin.weggehaald ? 'Een medewerker haalde een verhaal van uw kind weg.' : 'De melding klopte. Er is niets weggehaald.'));
          blok.appendChild(el('p', null, 'Hulp nodig? Vraag het hieronder aan een medewerker, of kijk in de Hulpwijzer.'));
          var hulp = el('a', null, 'Hulpwijzer openen'); hulp.href = '/apps/foundation/hulpwijzer.html'; blok.appendChild(hulp);
        }
        else if (b.maatregel) maatregel(b, terug);
        else {
          blok.appendChild(el('h3', null, terug ? 'Dit staat er weer' : 'Dit is weggehaald'));
          blok.appendChild(el('p', null, b.naam + ': ' + b.tekst));
        }
        regel('Waarom', b.reden);
        if (b.bezwaar) regel('Uw bezwaar', b.bezwaar.tekst);
        if (b.uitkomst) return regel('Een andere medewerker keek opnieuw', b.uitkomst.reden);
        if (b.bezwaar) { blok.appendChild(el('p', null, 'Een andere medewerker kijkt opnieuw. U krijgt bericht.')); return; }
        if (!b.magBezwaar) return;
        var veld = el('textarea', 'bss-veld'), melding = el('p');
        veld.rows = 3; veld.maxLength = 1000; veld.setAttribute('aria-label', 'Waarom bent u het er niet mee eens?');
        veld.placeholder = 'Waarom bent u het er niet mee eens?';
        melding.setAttribute('role', 'status');
        blok.appendChild(el('p', null, 'Niet mee eens? Dan kijkt een andere medewerker opnieuw. Dit kan een keer.'));
        blok.appendChild(veld);
        var stuur = knop('bss-ja', 'Bezwaar versturen', function () {
          stuur.disabled = true;
          vraag('/api/bezwaar', { tekst: veld.value.trim() }).then(toon).catch(function (e) {
            if (er()) { stuur.disabled = false; melding.textContent = e.message; }
          });
        });
        blok.appendChild(stuur); blok.appendChild(melding);
      }
      blok.appendChild(el('p', null, 'Even ophalen…'));
      vraag('/api/bezwaar/stand').then(toon).catch(function (e) { if (er()) { blok.textContent = ''; blok.appendChild(el('p', null, e.message)); } });
    }

/* Het gekozen Servicegesprek blijft in de bestaande gids en bij de ledenbron.
   Rauw vervolg van basis-02b; geen eigen opslag of tweede zaakschrijver. */
    function afgerond(z) { return z.stand === 'opgelost' || z.stand === 'gesloten'; }

    /* DE EIGEN ZAKEN, MET EEN WEG NAAR HET GESPREK. Elke rij is een knop: tot
       hiertoe stond er alleen een nummer, en dan kon een lid het antwoord van RTG
       nergens lezen. Afgeronde zaken staan achter "Alle zaken": opgelost is geen
       einde als het lid het er niet mee eens is. Geeft terug wat er nog loopt. */
    function zaakRijen(blok, zaken) {
      var lopend = zaken.filter(function (z) { return !afgerond(z); });
      function rij(z) {
        var r = el('div', 'bss-zaak');
        r.appendChild(el('i', null, z.id + ' / ' + z.standNaam));
        r.appendChild(el('p', null, z.titel));
        if (!blok._zaak) r.appendChild(knop(null, 'Gesprek openen', function () { openGids({ zaak: z.id }); }));
        return r;
      }
      if (blok._zaak) {
        var mijne = zaken.filter(function (z) { return z.id === blok._zaak; });
        mijne.slice(0, 1).forEach(function (z) { blok.appendChild(rij(z)); });
        if (mijne.length) zaakGesprek(blok, blok._zaak);
        else blok.appendChild(el('p', null, 'Deze zaak is niet beschikbaar.'));
        return lopend.filter(function (z) { return z.id === blok._zaak; });
      }
      var eerst = lopend.slice(0, 3), rest = zaken.filter(function (z) { return eerst.indexOf(z) < 0; });
      eerst.forEach(function (z) { blok.appendChild(rij(z)); });
      if (rest.length) {
        var meer = knop(null, 'Alle zaken (' + zaken.length + ')', function () {
          rest.forEach(function (z) { blok.insertBefore(rij(z), meer); });
          meer.remove();
        });
        blok.appendChild(meer);
      }
      return lopend;
    }

    function zaakGesprek(blok, id) {
      var gesprek = el('section', 'bss-zaak'); gesprek.dataset.serviceGesprek = id;
      gesprek.setAttribute('aria-label', 'Gesprek over deze zaak');
      gesprek.appendChild(el('h3', null, 'Uw gesprek'));
      var lijst = el('div'), melding = el('p'), formulier = el('div');
      melding.setAttribute('role', 'status');
      var veld = el('textarea', 'bss-veld'); veld.rows = 3; veld.maxLength = 4000;
      veld.setAttribute('aria-label', 'Uw reactie op deze zaak');
      veld.placeholder = 'Schrijf uw reactie op deze zaak.';
      var bezig = false, beschikbaar = false, lezing = 0;
      function actueel() { return hulpActueel(blok) && gesprek.isConnected; }
      function bediening() { stuur.disabled = bezig || !beschikbaar; }
      var stuur = knop('bss-ja', 'Reactie versturen', function () {
        if (!actueel() || bezig || !beschikbaar) return;
        var invoer = veld.value, tekst = invoer.trim();
        if (tekst.length < 2) { melding.textContent = 'Schrijf uw reactie voordat u verstuurt.'; veld.focus(); return; }
        bezig = true; bediening(); melding.textContent = 'Reactie wordt verstuurd…';
        svc('/api/service/bericht', { id: id, tekst: tekst }, blok).then(function (r) {
          if (!actueel()) return;
          if (!r.zaak || r.zaak.id !== id) throw new Error('andere zaak');
          if (veld.value === invoer) veld.value = '';
          melding.textContent = 'Reactie ontvangen.';
          return laad();
        }).catch(function () {
          if (actueel()) melding.textContent = 'Geen bevestiging ontvangen. Controleer het gesprek voordat u opnieuw verstuurt.';
        }).finally(function () { bezig = false; if (actueel()) bediening(); });
      });
      formulier.appendChild(veld); formulier.appendChild(stuur); formulier.hidden = true;
      gesprek.appendChild(lijst);
      gesprek.appendChild(knop(null, 'Gesprek verversen', laad));
      gesprek.appendChild(formulier); gesprek.appendChild(melding); blok.appendChild(gesprek);
      function laad() {
        var beurt = ++lezing; beschikbaar = false; bediening();
        lijst.textContent = 'Gesprek ophalen…';
        return svc('/api/service/zaak', { id: id }, blok).then(function (r) {
          if (!actueel() || beurt !== lezing) return;
          var zaak = r.zaak;
          if (r.ok !== true || !zaak || zaak.id !== id || !Array.isArray(zaak.tijdlijn) || typeof zaak.stand !== 'string')
            throw new Error('geen geldig gesprek');
          var berichten = zaak.tijdlijn.filter(function (regel) { return regel.wat === 'bericht' && typeof regel.tekst === 'string'; });
          lijst.textContent = '';
          berichten.forEach(function (regel) {
            var rij = el('div');
            rij.appendChild(el('b', null, ({ melder: 'U', mens: 'Medewerker', ai: 'Rahul AI', systeem: 'RTG' })[regel.van] || 'RTG'));
            rij.appendChild(el('p', null, regel.tekst)); lijst.appendChild(rij);
          });
          if (!berichten.length) lijst.appendChild(el('p', null, 'Nog geen berichten in deze zaak.'));
          // ook na het einde: de reactie komt terug in de rij van het kantoor (kern/service/zaak.js)
          beschikbaar = true;
          formulier.hidden = false; bediening();
          if (afgerond(zaak)) melding.textContent = 'Deze zaak is afgerond. Klopt dat niet, schrijf het hier. Een medewerker leest het.';
        }).catch(function () {
          if (!actueel() || beurt !== lezing) return;
          lijst.textContent = 'Het gesprek is nu niet beschikbaar. Probeer opnieuw.';
          beschikbaar = false; bediening();
        });
      }
      laad();
    }

    window.RTGGids = { open: openGids, sluit: sluit };
    /* Een melding over een hulpvraag wijst naar `#hulp=<zaak>` (server/lib/meldingsdoel.js). */
    function uitAdres() {
      var b = /^#bezwaar=([a-z]+)\.([A-Za-z0-9_%-]{1,60})$/.exec(location.hash);
      if (b && tok()) { sluit(); besluitGids(b[1], decodeURIComponent(b[2])); return; }
      var m = /^#hulp=([A-Za-z0-9-]{4,40})$/.exec(location.hash);
      if (!m || !tok()) return;
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* dan blijft het adres staan */ }
      openGids({ zaak: m[1].toUpperCase() });
    }
    window.addEventListener('hashchange', uitAdres);
    // pas als de pagina staat: de wereldschil verhuist bij het opbouwen alles wat dan al in de body hangt
    if (document.readyState === 'complete') uitAdres(); else window.addEventListener('load', uitAdres);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') sluit(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
