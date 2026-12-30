/* RTG Office, de app zelf: de drive en de schil om de drie editors heen.

   Vijf ingangen op hetzelfde pakket: het lid (eigen account), de zaak
   (?werk=zaak, de team-drive), de RTG-kantoren (?werk=kantoor), RTF-leden
   (?werk=rtf, per gezinsprofiel) en de werkplek (?werk=werkplek&bedrijf=rtg|rtf,
   de kantoordrive van dat huis). Alleen de sleutel verschilt; alles daarachter
   is voor alle vijf hetzelfde.

   De drie editors wonen in ./tekst.js, ./blad.js en ./pres.js; dit bestand
   houdt de drive bij, opent en bewaart, en regelt delen, versies, Rahul en
   export. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var glyf = function (naam) {
    return (window.RTGGlyf && RTGGlyf.svgHTML) ? RTGGlyf.svgHTML(String(naam || ''), {}) : '';
  };
  var GLYF_SOORT = { tekst: 'logboek', blad: 'grafiek', presentatie: 'podium', formulier: 'opties', schets: 'ontwerp', bord: 'agenda' };
  var NAAM_SOORT = { tekst: 'Document', blad: 'Rekenblad', presentatie: 'Presentatie', formulier: 'Formulier', schets: 'Schets', bord: 'Bord' };
  var FASE_NAAM = { concept: 'Concept', beoordeling: 'Ter beoordeling', goedgekeurd: 'Goedgekeurd', archief: 'Archief' };
  var AUDIT_NAAM = { aangemaakt: 'Aangemaakt', bewerkt: 'Bewerkt', 'beoordeling-gevraagd': 'Beoordeling gevraagd',
    goedgekeurd: 'Goedgekeurd', gearchiveerd: 'Gearchiveerd', 'concept-heropend': 'Heropend als concept',
    'status-teruggezet': 'Terug naar concept na wijziging', 'versie-teruggezet': 'Eerdere versie teruggezet',
    gedeeld: 'Gedeeld', 'deling-ingetrokken': 'Deling ingetrokken',
    'opmerking-toegevoegd': 'Opmerking toegevoegd', 'opmerking-opgelost': 'Actie opgelost',
    'opmerking-heropend': 'Actie heropend', 'opmerking-verwijderd': 'Opmerking verwijderd',
    'documentbeheer-gewijzigd': 'Documentbeleid gewijzigd', geexporteerd: 'Geëxporteerd',
    ingelezen: 'Ingelezen uit XLSX' };

  var PAR = new URLSearchParams(location.search);
  var WERK = PAR.get('werk') || '';
  var BEDRIJF = (PAR.get('bedrijf') || '').toLowerCase();
  var opzet = WERK === 'werkplek'
    /* Twee sleutels, in deze volgorde: de werkplek gaat open op een
       kantoorsessie OF op het eigen RTG-account (zo komt een RTF-medewerker
       zonder kantoorsessie ook binnen; zie routes/werkplek.js). Hier stond een
       sleutel die nergens gezet wordt, en dan bleef de drive van dit huis leeg
       zonder dat er iets misging in beeld. */
    ? { basis: '/api/werkplek/kantoorpakket/', tokenKey: ['rtg_office_token', 'rtg_member_token'],
        chip: BEDRIJF === 'rtf' ? 'RTFoundation-kantoor' : 'RTG-kantoor',
        terug: '/apps/werkplek.html', mijnKop: 'Documenten van dit huis',
        leeg: 'Log eerst in en kies een werkplek.' }
    : WERK === 'zaak'
    ? { basis: '/api/supplier/kantoorpakket/', tokenKey: ['rtg_sup_token', 'rtg_pda_token'], chip: 'Team-drive van de zaak',
        terug: '/apps/leverancier.html', mijnKop: 'Documenten van de zaak', leeg: 'Log eerst in op de zaak-app.' }
    : WERK === 'kantoor'
    ? { basis: '/api/office/kantoorpakket/', tokenKey: 'rtg_office_token', chip: 'RTG Kantoor-drive',
        terug: '/apps/kantoren.html', mijnKop: 'Documenten van het kantoor', leeg: 'Log eerst in op de backoffice.' }
    : WERK === 'rtf'
    ? { basis: '/api/rtf/kantoorpakket/', tokenKey: 'rtf_sessie', chip: 'RTFoundation',
        terug: '/apps/foundation/index.html', mijnKop: 'Mijn documenten', leeg: 'Log eerst in bij je gezin.' }
    : { basis: '/api/kantoorpakket/', tokenKey: 'rtg_member_token', chip: '',
        terug: '/apps/app.html', mijnKop: 'Mijn documenten', leeg: 'Log eerst in op de leden-app.' };

  var rtfSess = (function () { if (WERK !== 'rtf') return null;
    try { return JSON.parse(localStorage.getItem('rtf_sessie') || 'null'); } catch (e) { return null; } })();
  var token = WERK === 'rtf' ? (rtfSess && rtfSess.token)
    : (function () {
        var namen = [].concat(opzet.tokenKey);
        for (var i = 0; i < namen.length; i++) {
          try { var t = localStorage.getItem(namen[i]); if (t) return t; } catch (e) { return null; }
        }
        return null;
      })();

  function zetTerug(anker, adres) {
    if (!(anker instanceof HTMLAnchorElement)) return;
    anker.href = adres;
  }
  zetTerug(document.getElementById('terug'), opzet.terug);
  $('#kopMijn').textContent = opzet.mijnKop;
  if (opzet.chip) { $('#werkChip').textContent = opzet.chip; $('#werkChip').classList.remove('office-verborgen'); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-glyf]'), function (el) {
    el.innerHTML = glyf(el.dataset.glyf);
  });

  var api = function (pad, body) {
    return fetch(opzet.basis + pad, { method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' },
        WERK === 'rtf' ? {} : { Authorization: 'Bearer ' + token }),
      body: JSON.stringify(Object.assign(
        WERK === 'rtf' ? { code: rtfSess && rtfSess.code, token: rtfSess && rtfSess.token } : {},
        WERK === 'werkplek' ? { bedrijf: BEDRIJF } : {},
        body || {}))
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) { return { status: r.status, body: b }; });
    });
  };
  var meldT; var zeg = function (t) {
    var m = $('#melding'); m.textContent = t; m.classList.add('zien');
    clearTimeout(meldT); meldT = setTimeout(function () { m.classList.remove('zien'); }, 3000);
  };

  var open = null, magBewerken = false, bewaarT = null, vuil = false, leesT = null, stand = null;
  var tabs = [], conflict = null, openVolgorde = 0;
  var blad = null, pres = null, presLoop = null, formulier = null, schets = null, bord = null;

  /* ---------- de drive ---------- */
  var lijstAanvraag = 0;
  function laadLijst() {
    var aanvraag = ++lijstAanvraag;
    return api('mijn').then(function (r) {
      if (aanvraag !== lijstAanvraag) return;
      if (r.status !== 200) { zeg(r.body.error || opzet.leeg); return; }
      stand = r.body;
      tekenSjablonen(r.body.sjablonen || []);
      tekenOverzicht();
      tekenLijst();
    });
  }
  /* Meenemen: de drive kent zijn eigen model, dus geeft hij dat door in plaats
     van de gedeelde laag de documentregels te laten lezen -- daar staat
     "Rekenblad · 3 versies" als een stuk tekst, hier staan de velden. Eigen en
     gedeelde documenten samen, met de kolom "van" erbij. */
  if (window.RTGUitvoer) RTGUitvoer.bron(function () {
    if (!stand) return null;
    var dag = function (s) { var m = /^\d{4}-\d{2}-\d{2}/.exec(String(s || '')); return m ? m[0] : ''; };
    var rij = function (d, eigen) {
      return [d.titel || '', NAAM_SOORT[d.soort] || 'Document', dag(d.gemaakt), dag(d.gewijzigd),
        d.omvang || '', d.versies || 0, eigen ? 'van mij' : (d.door || 'gedeeld')];
    };
    return { naam: 'documenten',
      kolommen: ['titel', 'soort', 'gemaakt', 'gewijzigd', 'omvang', 'versies', 'van'],
      rijen: (stand.docs || []).map(function (d) { return rij(d, true); })
        .concat((stand.gedeeld || []).map(function (d) { return rij(d, false); })) };
  });
  function tekenSjablonen(lijst) {
    var groepen = {};
    lijst.forEach(function (s) { (groepen[s.groep || 'Algemeen'] = groepen[s.groep || 'Algemeen'] || []).push(s); });
    $('#sjablonen').innerHTML = Object.keys(groepen).sort().map(function (g) {
      return '<div class="sec office-afstand">' + esc(g) + '</div>' +
        groepen[g].map(function (s) {
          return '<button class="sjab" type="button" data-sjab="' + esc(s.id) + '" data-contextactie>' + esc(s.titel) + '</button>';
        }).join('');
    }).join('');
    Array.prototype.forEach.call($('#sjablonen').querySelectorAll('[data-sjab]'), function (b) {
      b.addEventListener('click', function () { nieuw(null, b.dataset.sjab); });
    });
  }
  var lijstSleutel = '';
  function tekenLijst() {
    if (!stand) return;
    var zoek = $('#zoek').value.trim().toLowerCase();
    var soort = $('#filterSoort').value;
    var fase = $('#filterFase').value;
    var op = $('#sorteer').value;
    var zeef = function (rij) {
      return rij.filter(function (d) {
        var vindbaar = String(d.titel || '') + ' ' + (d.tags || []).join(' ');
        return (!soort || d.soort === soort) && (!fase || (d.fase || 'concept') === fase) &&
          (!zoek || vindbaar.toLowerCase().indexOf(zoek) >= 0);
      }).sort(function (a, b) {
        // gemarkeerde documenten staan altijd bovenaan; daarna de gekozen orde
        if (!!a.ster !== !!b.ster) return a.ster ? -1 : 1;
        if (op === 'titel') return String(a.titel).localeCompare(String(b.titel), 'nl');
        if (op === 'soort') return String(a.soort).localeCompare(String(b.soort)) ||
          String(a.titel).localeCompare(String(b.titel), 'nl');
        if (op === 'gemaakt') return String(b.gemaakt).localeCompare(String(a.gemaakt));
        return String(b.gewijzigd).localeCompare(String(a.gewijzigd));
      });
    };
    var eigen = teken(zeef(stand.docs || []), true, zoek), gedeeld = teken(zeef(stand.gedeeld || []), false, zoek);
    var sleutel = eigen + '\n' + gedeeld;
    if (sleutel === lijstSleutel) return;
    lijstSleutel = sleutel;
    $('#mijnDocs').innerHTML = eigen;
    $('#gedeeldDocs').innerHTML = gedeeld;
    Array.prototype.forEach.call(document.querySelectorAll('[data-open]'), function (b) {
      b.addEventListener('click', function () { openen(b.dataset.open); });
      b.addEventListener('keydown', function (e) {
        if (e.target !== b) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openen(b.dataset.open); }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ster]'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        markeren(b.dataset.ster, b.dataset.aan !== '1');
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-weg]'), function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        verwijderen(b.dataset.weg);
      });
    });
  }
  function tekenOverzicht() {
    if (!stand) return;
    var alles = (stand.docs || []).concat(stand.gedeeld || []);
    var actief = alles.filter(function (d) { return (d.fase || 'concept') !== 'archief'; }).length;
    var beoordeling = alles.filter(function (d) { return (d.fase || 'concept') === 'beoordeling'; }).length;
    var gedeeld = (stand.gedeeld || []).length + (stand.docs || []).filter(function (d) { return Number(d.gedeeld) > 0; }).length;
    var acties = alles.reduce(function (n, d) { return n + Number(d.openActies || 0); }, 0);
    var vandaag = new Date().toISOString().slice(0, 10);
    var verlopen = alles.filter(function (d) { return d.herzienOp && d.herzienOp < vandaag; }).length;
    $('#officeActief').textContent = actief;
    $('#officeBeoordeling').textContent = beoordeling;
    $('#officeGedeeld').textContent = gedeeld;
    $('#officeActies').textContent = acties;
    $('#officeSamenvatting').textContent = verlopen
      ? verlopen + (verlopen === 1 ? ' document vraagt' : ' documenten vragen') + ' vandaag om herziening.'
      : beoordeling
      ? beoordeling + (beoordeling === 1 ? ' stuk wacht' : ' stukken wachten') + ' op een menselijke beslissing. De rest kan door.'
      : acties ? acties + (acties === 1 ? ' open actie staat' : ' open acties staan') + ' klaar voor opvolging.'
      : actief ? actief + (actief === 1 ? ' actief document' : ' actieve documenten') + '; niets wacht op goedkeuring.'
      : 'Uw rustige werkruimte staat klaar voor het eerste document.';
  }
  function teken(rij, eigen, zoek) {
    if (!rij.length) return '<p class="stil">' + (zoek ? 'Niets gevonden.' : 'Nog niets hier.') + '</p>';
    return rij.map(function (d) {
      return '<div class="doc" data-open="' + d.id + '" role="button" tabindex="0" aria-label="Open document: ' + esc(d.titel) + '">' +
        '<span class="ic">' + glyf(GLYF_SOORT[d.soort] || 'logboek') + '</span>' +
        '<span class="naam"><b>' + esc(d.titel) + '<span class="office-docmeta">' +
          ((d.classificatie && d.classificatie !== 'intern') ? '<i data-klasse="' + esc(d.classificatie) + '">' + esc(d.classificatie) + '</i>' : '') +
          (d.openActies ? '<i data-actie-open="1">' + d.openActies + ' actie' + (d.openActies === 1 ? '' : 's') + '</i>' : '') +
          '</span></b>' +
          '<small>' + esc(NAAM_SOORT[d.soort] || 'Document') +
          (d.gedeeld ? ' · gedeeld met ' + d.gedeeld : '') +
          (d.versies ? ' · ' + d.versies + ' versies' : '') +
          (d.laatstDoor && d.laatstDoor !== d.door ? ' · laatst door ' + esc(d.laatstDoor) : '') + '</small></span>' +
        '<span class="kol office-omvang">' + esc(d.omvang || '') + '</span>' +
        '<span class="office-status" data-fase="' + esc(d.fase || 'concept') + '">' + esc(FASE_NAAM[d.fase || 'concept']) + '</span>' +
        '<span class="kol van office-wie">' + (eigen ? datum(d.gewijzigd) : esc(d.door)) + '</span>' +
        '<span class="acties">' + (eigen
          ? '<button class="mini ster' + (d.ster ? ' aan' : '') + '" data-ster="' + d.id + '" data-aan="' + (d.ster ? '1' : '0') +
            '" data-contextactie title="Markeren" aria-label="Markeren">' + (d.ster ? '★' : '☆') + '</button>' +
            '<button class="mini weg" type="button" data-weg="' + d.id + '" data-contextactie>Verwijderen</button>'
          : '') + '</span></div>';
    }).join('');
  }
  function datum(s) {
    try {
      var d = new Date(s), nu = new Date();
      var zelfde = d.toDateString() === nu.toDateString();
      return zelfde ? 'vandaag ' + d.toLocaleTimeString('nl-NL').slice(0, 5) : d.toLocaleDateString('nl-NL');
    } catch (e) { return ''; }
  }
  ['#zoek', '#filterSoort', '#filterFase', '#sorteer'].forEach(function (s) {
    $(s).addEventListener('input', tekenLijst); $(s).addEventListener('change', tekenLijst);
  });

  /* Een sleutel per poging, pas na succes een nieuwe: een tweede tik of een
     herhaling na een afgebroken verbinding maakt geen tweede document
     (server/kern/office/herhaling.js). */
  var nieuwIdem = '', nieuwVoor = '';
  function nieuw(soort, sjabloon) {
    if (!nieuwIdem || nieuwVoor !== (sjabloon || soort)) { nieuwIdem = RTGId('doc'); nieuwVoor = sjabloon || soort; }
    api('maak', sjabloon ? { sjabloon: sjabloon, idem: nieuwIdem } : { soort: soort, idem: nieuwIdem }).then(function (r) {
      if (r.body.error) return zeg(r.body.error);
      nieuwIdem = '';
      openen(r.body.id);
    });
  }
  $('#nieuwTekst').addEventListener('click', function () { nieuw('tekst'); });
  $('#nieuwBlad').addEventListener('click', function () { nieuw('blad'); });
  $('#nieuwPres').addEventListener('click', function () { nieuw('presentatie'); });
  $('#nieuwFormulier').addEventListener('click', function () { nieuw('formulier'); });
  $('#nieuwSchets').addEventListener('click', function () { nieuw('schets'); });
  $('#nieuwBord').addEventListener('click', function () { nieuw('bord'); });
  /* One owner action for desktop buttons and mobile document gestures. */
  var documentActieBezig = new Set();
  async function markeren(id, aan) {
    var doc = stand && (stand.docs || []).find(function (x) { return x.id === id && x.vanMij; });
    if (!doc || documentActieBezig.has(id)) return false;
    documentActieBezig.add(id);
    try {
      var r = await api('ster', { id: id, aan: !!aan });
      if (r.status !== 200 || r.body.error || !r.body.ok) throw new Error(r.body.error || 'De markering kon niet worden bewaard.');
      await laadLijst();
      if (window.RTGDocs) await window.RTGDocs.vernieuw();
      return true;
    } catch (e) { zeg(e.message || 'De markering kon niet worden bewaard.'); return false; }
    finally { documentActieBezig.delete(id); }
  }
  async function verwijderen(id, bevestigd) {
    var doc = stand && (stand.docs || []).find(function (x) { return x.id === id && x.vanMij; });
    if (!doc || documentActieBezig.has(id)) return false;
    if (!bevestigd && !confirm('Wilt u "' + doc.titel + '" voorgoed verwijderen? Dit kunt u niet ongedaan maken.')) return false;
    documentActieBezig.add(id);
    try {
      var r = await api('weg', { id: id });
      if (r.status !== 200 || r.body.error || !r.body.ok) throw new Error(r.body.error || 'Het document kon niet worden verwijderd.');
      tabs = tabs.filter(function (tab) { return tab.id !== id; });
      if (open && open.id === id) { clearTimeout(bewaarT); sluitEditor(); }
      else tekenTabs();
      await laadLijst();
      if (window.RTGDocs) await window.RTGDocs.vernieuw();
      zeg('Het document is verwijderd.');
      return true;
    } catch (e) { zeg(e.message || 'Het document kon niet worden verwijderd. Probeer het opnieuw.'); return false; }
    finally { documentActieBezig.delete(id); }
  }

  /* ---------- openen ---------- */
  function zetTab(doc) {
    var tab = tabs.find(function (t) { return t.id === doc.id; });
    if (!tab) {
      if (tabs.length >= 6) {
        var weg = tabs.findIndex(function (t) { return !open || t.id !== open.id; });
        tabs.splice(weg < 0 ? 0 : weg, 1);
      }
      tab = { id: doc.id }; tabs.push(tab);
    }
    tab.titel = doc.titel; tab.soort = doc.soort;
    tab.fase = (doc.werkstroom && doc.werkstroom.fase) || tab.fase || 'concept';
    tekenTabs();
  }
  function tekenTabs() {
    // Rahul gebruikt dezelfde tabstrip. Bewaar zijn levende knop (met eigen
    // click-handler) wanneer Office de documenttabs opnieuw tekent.
    var rahulTab = $('#docTabs').querySelector('.rtg-rahul-tab');
    if (rahulTab) rahulTab.remove();
    $('#docTabs').innerHTML = tabs.map(function (t) {
      var actief = open && open.id === t.id;
      return '<button class="office-tab" type="button" role="tab" aria-selected="' + (actief ? 'true' : 'false') +
        '" data-tab="' + esc(t.id) + '" data-actief="' + (actief ? '1' : '0') + '">' +
        '<i>' + glyf(GLYF_SOORT[t.soort] || 'logboek') + '</i><span>' + esc(t.titel || 'Document') +
        '</span><b data-tab-dicht="' + esc(t.id) + '" aria-label="Sluit tab">×</b></button>';
    }).join('');
    if (rahulTab) $('#docTabs').appendChild(rahulTab);
    Array.prototype.forEach.call($('#docTabs').querySelectorAll('[data-tab]'), function (b) {
      b.addEventListener('click', function (e) {
        if (e.target && e.target.closest('[data-tab-dicht]')) return;
        openen(b.dataset.tab);
      });
    });
    Array.prototype.forEach.call($('#docTabs').querySelectorAll('[data-tab-dicht]'), function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); sluitTab(b.dataset.tabDicht); });
    });
  }
  function sluitTab(id) {
    var wasActief = open && open.id === id;
    Promise.resolve(wasActief && vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false) return;
      var plek = tabs.findIndex(function (t) { return t.id === id; });
      if (plek >= 0) tabs.splice(plek, 1);
      if (!wasActief) return tekenTabs();
      clearInterval(leesT); open = null; vuil = false;
      var volgende = tabs[Math.min(plek, tabs.length - 1)];
      if (volgende) openLaden(volgende.id); else sluitEditor();
    });
  }
  function openen(id, geforceerd) {
    if (!id) return Promise.resolve(false);
    if (!geforceerd && open && open.id === id) return Promise.resolve(true);
    return Promise.resolve(open && vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false) return false;
      return openLaden(id);
    });
  }
  function openLaden(id) {
    var volgorde = ++openVolgorde;
    return api('open', { id: id }).then(function (r) {
      if (volgorde !== openVolgorde) return false;
      if (r.status !== 200) return zeg(r.body.error || 'Kon niet openen.');
      // Een hulpvenster hoort bij het document waarin het werd geopend. Laat
      // zoeken, filteren of grafieken niet als vaste laag boven het volgende
      // document liggen en daar de bediening onderscheppen.
      Array.prototype.forEach.call(document.querySelectorAll('.bladpaneel'), function (paneel) {
        paneel.remove();
      });
      open = r.body; magBewerken = !!r.body.magBewerken; vuil = false;
      zetTab(open);
      $('#titel').value = r.body.titel; $('#titel').disabled = !r.body.eigenaar;
      $('#staat').textContent = magBewerken ? (r.body.eigenaar ? '' : 'meeschrijven · van ' + r.body.door)
        : 'alleen lezen · van ' + r.body.door;
      $('#deelBtn').style.display = r.body.eigenaar ? '' : 'none';
      // Rahul leest tekst en dia's; op een formulier of schets heeft hij niets te zoeken
      stopRegelSpraak();
      $('#aiScrim').classList.remove('open');
      $('#aiBtn').style.display = r.body.soort === 'tekst' || (magBewerken && ['blad', 'presentatie'].includes(r.body.soort)) ? '' : 'none';
      $('#regelHulpBtn').hidden = !['tekst', 'blad'].includes(r.body.soort) || (r.body.soort === 'blad' && !magBewerken);
      $('#presBtn').classList.toggle('office-verborgen', r.body.soort !== 'presentatie');
      $('#formBalk').classList.toggle('office-verborgen', r.body.soort !== 'blad');
      $('#tekstTools').classList.add('office-verborgen'); $('#bladTools').classList.add('office-verborgen');
      $('#tekst').style.display = 'none'; $('#bladWrap').classList.add('office-verborgen'); $('#presWrap').classList.add('office-verborgen');
      $('#formWrap').classList.add('office-verborgen'); $('#schetsWrap').classList.add('office-verborgen');
      $('#bordWrap').classList.add('office-verborgen');
      if (r.body.soort === 'blad') toonBlad(r.body.inhoud);
      else if (r.body.soort === 'presentatie') toonPres(r.body.inhoud);
      else if (r.body.soort === 'formulier') toonFormulier(r.body.inhoud);
      else if (r.body.soort === 'schets') toonSchets(r.body.inhoud);
      else if (r.body.soort === 'bord') toonBord(r.body.inhoud);
      else toonTekst(r.body.inhoud);
      $('#lijst').style.display = 'none'; $('#editor').classList.add('aan');
      tekenFase();
      startSamen();
      volgMee();
      return true;
    });
  }
  function volgMee() {
    clearInterval(leesT);
    leesT = setInterval(function () {
      if (!open || vuil) return;
      var doc = open;
      api('open', { id: doc.id }).then(function (v) {
        if (open !== doc || vuil || v.status !== 200 || v.body.werkstroomVersie === doc.werkstroomVersie) return;
        // wie een formulier aan het invullen is raakt zijn half getypte
        // antwoorden niet kwijt aan een verversing; nieuwe vragen komen
        // vanzelf bij de volgende keer openen
        if (open.soort === 'formulier' && !magBewerken) return;
        // Houd bij actieve tekstinvoer ook de oude versiecode vast. Als de
        // gebruiker daarna schrijft, ziet bewaren het conflict; de nieuwere
        // serverstand wordt nooit stil door de zichtbare oude tekst vervangen.
        if (document.activeElement && document.activeElement.id === 'tekst') return;
        open.gewijzigd = v.body.gewijzigd; open.inhoud = v.body.inhoud; open.werkstroom = v.body.werkstroom;
        open.werkstroomVersie = v.body.werkstroomVersie;
        open.titel = v.body.titel; $('#titel').value = v.body.titel;
        if (open.soort === 'blad') blad.laad(v.body.inhoud, magBewerken);
        else if (open.soort === 'presentatie') pres.laad(v.body.inhoud, magBewerken);
        else if (open.soort === 'formulier') formulier.laad(v.body.inhoud, magBewerken, open.id);
        else if (open.soort === 'schets') schets.laad(v.body.inhoud, magBewerken);
        else if (open.soort === 'bord') bord.laad(v.body.inhoud, magBewerken);
        else $('#tekst').innerHTML = (v.body.inhoud && v.body.inhoud.tekst) || '';
        zetTab(open); tekenFase();
        zeg('Bijgewerkt door ' + (v.body.door || 'een ander'));
      });
    }, 5000);
  }
  function sluitEditor() {
    stopRegelSpraak();
    clearInterval(leesT); stopSamen(); $('#editor').classList.remove('aan');
    open = null; vuil = false; $('#voetbalk').textContent = ''; tekenTabs();
    // Show only the refreshed rows; a pending reply must not erase an open gesture.
    return laadLijst().finally(function () { $('#lijst').style.display = ''; });
  }
  $('#editTerug').addEventListener('click', function () {
    Promise.resolve(vuil ? bewaarNu() : true).then(function (veilig) { if (veilig !== false) sluitEditor(); });
  });

  /* ---------- tekstdocument ---------- */
  function toonTekst(inhoud) {
    $('#tekst').style.display = '';
    $('#tekst').innerHTML = (inhoud && inhoud.tekst) || '';
    $('#tekst').contentEditable = magBewerken ? 'true' : 'false';
    if (magBewerken) {
      $('#tekstTools').classList.remove('office-verborgen');
      RTGOfficeTekst.bouwBalk($('#tekstTools'), $('#tekst'), markeer);
    }
    telBij();
  }
  $('#tekst').addEventListener('input', function () { markeer(); telBij(); });
  function telBij() {
    if (!open || open.soort !== 'tekst') return;
    $('#voetbalk').textContent = RTGOfficeTekst.tel($('#tekst')).regel;
  }

  /* ---------- rekenblad ---------- */
  function toonBlad(inhoud) {
    $('#bladWrap').classList.remove('office-verborgen');
    if (!blad) blad = RTGOfficeBlad.maak({ tabel: $('#blad'), refVak: $('#celRef'), invoer: $('#celInvoer'),
      voet: $('#voetbalk'), onWijzig: markeer });
    blad.laad(inhoud, magBewerken);
    if (magBewerken) { $('#bladTools').classList.remove('office-verborgen'); blad.bouwBalk($('#bladTools')); }
  }

  /* ---------- formulier en schets ---------- */
  function toonFormulier(inhoud) {
    $('#formWrap').classList.remove('office-verborgen');
    if (!formulier) formulier = RTGOfficeFormulier.maak({ wrap: $('#formWrap'), api: api, onWijzig: markeer, meld: zeg });
    formulier.laad(inhoud, magBewerken, open.id);
    var n = ((inhoud && inhoud.vragen) || []).length;
    $('#voetbalk').textContent = n + (n === 1 ? ' vraag' : ' vragen');
  }
  function toonSchets(inhoud) {
    $('#schetsWrap').classList.remove('office-verborgen');
    if (!schets) schets = RTGOfficeSchets.maak({ wrap: $('#schetsWrap'), onWijzig: markeer, meld: zeg, voet: $('#voetbalk') });
    schets.laad(inhoud, magBewerken);
  }
  function toonBord(inhoud) {
    $('#bordWrap').classList.remove('office-verborgen');
    if (!bord) bord = RTGOfficeBord.maak({ wortel: $('#bordWrap'), onWijzig: markeer, meld: zeg });
    bord.laad(inhoud, magBewerken);
    var n = ((inhoud && inhoud.lijsten) || []).reduce(function (a, l) { return a + ((l.kaarten || []).length); }, 0);
    $('#voetbalk').textContent = n + (n === 1 ? ' kaart' : ' kaarten');
  }

  /* ---------- presentatie ---------- */
  function toonPres(inhoud) {
    $('#presWrap').classList.remove('office-verborgen');
    if (!pres) pres = RTGOfficePres.maak({ rail: $('#diaRail'), vlak: $('#diaVlak'), onWijzig: markeer, meld: zeg });
    pres.laad(inhoud, magBewerken);
    $('#voetbalk').textContent = pres.dias().length + ' dia\'s';
  }
  $('#presBtn').addEventListener('click', function () {
    if (!pres) return;
    meldAanwezig('presenteert');
    presLoop = RTGOfficePres.presenteer({ doos: $('#toonDia'), titel: $('#tdTitel'), tekst: $('#tdTekst'),
      notitie: $('#tdNotitie'), teller: $('#tdTeller'), dias: pres.dias() });
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
  });
  $('#tdVorige').addEventListener('click', function () { presLoop && presLoop.stap(-1); });
  $('#tdVolgende').addEventListener('click', function () { presLoop && presLoop.stap(1); });
  $('#tdNotitieBtn').addEventListener('click', function () { presLoop && presLoop.notitie(); });
  $('#tdDicht').addEventListener('click', function () {
    $('#toonDia').className = ''; presLoop = null;
    meldAanwezig(magBewerken ? 'bewerkt' : 'bekijkt');
    if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
  });
  document.addEventListener('keydown', function (e) {
    if (!$('#toonDia').classList.contains('aan') || !presLoop) return;
    if (e.key === 'ArrowRight' || e.key === ' ') presLoop.stap(1);
    else if (e.key === 'ArrowLeft') presLoop.stap(-1);
    else if (e.key === 'n' || e.key === 'N') presLoop.notitie();
    else if (e.key === 'Escape') $('#tdDicht').click();
  });

  /* ---------- autosave ---------- */
  var bewaarLopend = null, wijziging = 0;
  function markeer() {
    wijziging++;
    vuil = true; $('#staat').textContent = 'Opslaan…';
    meldTypen();
    clearTimeout(bewaarT); bewaarT = setTimeout(bewaarNu, 900);
  }
  function inhoudNu() {
    return open.soort === 'blad' ? blad.inhoud()
      : open.soort === 'presentatie' ? pres.inhoud()
      : open.soort === 'formulier' ? formulier.inhoud()
      : open.soort === 'schets' ? schets.inhoud()
      : open.soort === 'bord' ? bord.inhoud()
      : { tekst: $('#tekst').innerHTML.slice(0, 500000) };
  }
  function bewaarNu() {
    if (bewaarLopend) return bewaarLopend.then(function (veilig) {
      return veilig === false ? false : bewaarNu();
    });
    if (!open || !magBewerken || !vuil) return Promise.resolve(true);
    // Het document vastpakken vóór de rondreis: wie tijdens het bewaren
    // teruggaat naar de lijst (open wordt dan null) of een ander document
    // opent, mag niet door het late antwoord worden ingehaald.
    clearTimeout(bewaarT);
    var doc = open, inhoud = JSON.parse(JSON.stringify(inhoudNu())), titel = $('#titel').value, generatie = wijziging;
    bewaarLopend = api('bewaar', { id: doc.id, titel: titel, inhoud: inhoud,
      verwachtGewijzigd: doc.gewijzigd }).then(function (r) {
      if (r.status === 409 && r.body.code === 'VERSIECONFLICT') {
        if (open !== doc) return false;
        conflict = { id: doc.id, soort: doc.soort, titel: $('#titel').value,
          inhoud: JSON.parse(JSON.stringify(inhoudNu())), laatstDoor: r.body.laatstDoor };
        $('#staat').textContent = 'Nieuwere versie gevonden';
        $('#conflictUitleg').textContent = 'Uw wijzigingen zijn niet overschreven. ' +
          (r.body.laatstDoor ? r.body.laatstDoor + ' bewerkte intussen de nieuwste versie. ' : '') +
          'Bewaar uw werk als aparte kopie of open bewust de nieuwste versie.';
        $('#conflictScrim').classList.add('open');
        return false;
      }
      if (r.status !== 200 || r.body.error) { if (open === doc) { $('#staat').textContent = ''; zeg(r.body.error || 'Bewaren is niet bevestigd. Probeer het opnieuw.'); } return false; }
      doc.gewijzigd = r.body.gewijzigd; doc.inhoud = inhoud;
      doc.werkstroomVersie = r.body.werkstroomVersie;
      if (doc.werkstroom) doc.werkstroom.fase = r.body.fase || 'concept';
      if (open === doc) {
        vuil = wijziging !== generatie;
        open.titel = titel;
        zetTab(open); tekenFase();
        meldAanwezig('bewerkt');
        $('#staat').textContent = vuil ? 'Nieuwe wijzigingen opslaan…' : 'Bewaard ' + new Date().toLocaleTimeString('nl-NL').slice(0, 5);
      }
      return true;
    }).catch(function () {
      if (open === doc) { $('#staat').textContent = 'Niet bewaard'; zeg('Bewaren lukte niet. Uw wijzigingen staan nog in de editor; probeer het opnieuw.'); }
      return false;
    }).finally(function () { bewaarLopend = null; });
    return bewaarLopend.then(function (veilig) { return veilig !== false && open === doc && vuil ? bewaarNu() : veilig; });
  }
  $('#titel').addEventListener('input', markeer);
  setInterval(function () { if (vuil) bewaarNu(); }, 8000);
  window.addEventListener('beforeunload', function () { if (vuil) bewaarNu(); });

  $('#conflictKopie').addEventListener('click', function () {
    if (!conflict) return;
    var lokaal = conflict;
    var kopieTitel = String(lokaal.titel || 'Document').slice(0, 102) + ' (kopie)';
    api('maak', { soort: lokaal.soort, titel: kopieTitel }).then(function (m) {
      if (m.status !== 200) throw new Error(m.body.error || 'Kon geen kopie maken.');
      return api('bewaar', { id: m.body.id, titel: kopieTitel, inhoud: lokaal.inhoud }).then(function (b) {
        if (b.status !== 200) throw new Error(b.body.error || 'Kon de kopie niet bewaren.');
        return m.body.id;
      });
    }).then(function (id) {
      conflict = null; vuil = false; $('#conflictScrim').classList.remove('open');
      zeg('Uw werk staat veilig in een aparte kopie.'); openen(id, true); laadLijst();
    }).catch(function (e) { zeg(e.message || 'Kon de kopie niet bewaren.'); });
  });
  $('#conflictNieuwste').addEventListener('click', function () {
    if (!conflict) return;
    var id = conflict.id; conflict = null; vuil = false;
    $('#conflictScrim').classList.remove('open'); openen(id, true);
  });

  /* ---------- menselijke documentwerkstroom ---------- */
  function faseNu() {
    return open && open.werkstroom && FASE_NAAM[open.werkstroom.fase] ? open.werkstroom.fase : 'concept';
  }
  function tekenFase() {
    if (!open) return;
    var fase = faseNu(), hoofd = $('#faseHoofd');
    $('#faseBadge').textContent = FASE_NAAM[fase];
    $('#faseBadge').dataset.fase = fase;
    hoofd.style.display = 'none';
    if (!magBewerken) return;
    if (fase === 'concept') { hoofd.textContent = 'Vraag beoordeling'; hoofd.dataset.naar = 'beoordeling'; hoofd.style.display = ''; }
    else if (fase === 'beoordeling' && open.eigenaar) { hoofd.textContent = 'Keur goed'; hoofd.dataset.naar = 'goedgekeurd'; hoofd.style.display = ''; }
    else if (fase === 'goedgekeurd' && open.eigenaar) { hoofd.textContent = 'Archiveer'; hoofd.dataset.naar = 'archief'; hoofd.style.display = ''; }
    else if (fase === 'archief' && open.eigenaar) { hoofd.textContent = 'Heropen'; hoofd.dataset.naar = 'concept'; hoofd.style.display = ''; }
  }
  function faseUitleg(fase) {
    return fase === 'beoordeling' ? 'Het stuk wacht op een menselijke controle. Alleen de eigenaar kan het formeel goedkeuren.'
      : fase === 'goedgekeurd' ? 'De eigenaar heeft dit stuk goedgekeurd. Een inhoudelijke wijziging zet het automatisch terug naar concept.'
      : fase === 'archief' ? 'Het stuk is afgesloten en blijft terugvindbaar. De eigenaar kan het weer openen.'
      : 'Dit is werk in uitvoering. Een schrijver kan het ter beoordeling aanbieden.';
  }
  function tekenAudit() {
    var audit = (open && open.werkstroom && open.werkstroom.audit) || [];
    $('#faseAudit').innerHTML = audit.length ? audit.map(function (a) {
      var details = a.van && a.naar ? ' · ' + (FASE_NAAM[a.van] || a.van) + ' → ' + (FASE_NAAM[a.naar] || a.naar) : '';
      return '<article><time>' + esc(datum(a.om)) + '</time><p><b>' + esc(AUDIT_NAAM[a.actie] || a.actie) +
        '</b>' + esc(details) + '<br>' + esc(a.door || '') + '</p></article>';
    }).join('') : '<p class="stil">Het beslisspoor is alleen zichtbaar voor de eigenaar.</p>';
  }
  function tekenFaseModal() {
    if (!open) return;
    var fase = faseNu(), acties = [];
    $('#faseKop').textContent = FASE_NAAM[fase];
    $('#faseUitleg').textContent = faseUitleg(fase);
    if (magBewerken && fase === 'concept') acties.push(['beoordeling', 'Vraag beoordeling', 'vol']);
    if (magBewerken && fase === 'beoordeling') acties.push(['concept', 'Terug naar concept', '']);
    if (open.eigenaar && fase === 'beoordeling') acties.push(['goedgekeurd', 'Keur als mens goed', 'vol']);
    if (open.eigenaar && fase === 'goedgekeurd') {
      acties.push(['concept', 'Heropen als concept', '']); acties.push(['archief', 'Archiveer', 'vol']);
    }
    if (open.eigenaar && fase === 'archief') acties.push(['concept', 'Heropen als concept', 'vol']);
    $('#faseActies').innerHTML = acties.map(function (a) {
      return '<button class="knop ' + a[2] + '" type="button" data-fase-naar="' + a[0] + '" data-rtg-adaptive-source="office-fase-' + a[0] + '"' +
        (a[2] === 'vol' ? ' data-hoofdactie' : '') + '>' + a[1] + '</button>';
    }).join('');
    Array.prototype.forEach.call($('#faseActies').querySelectorAll('[data-fase-naar]'), function (b) {
      b.addEventListener('click', function () { zetFase(b.dataset.faseNaar); });
    });
    tekenAudit();
  }
  function zetFase(naar) {
    if (!open) return Promise.resolve(false);
    var mens = naar === 'goedgekeurd' || naar === 'archief';
    if (mens && !confirm(naar === 'goedgekeurd'
      ? 'Keurt u dit document zelf goed? Rahul kan deze beslissing niet nemen.'
      : 'Wilt u dit document zelf archiveren?')) return Promise.resolve(false);
    var doc = open;
    return Promise.resolve(vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false || open !== doc) return false;
      return api('fase', { id: doc.id, naar: naar, mens: mens, werkstroomVersie: doc.werkstroomVersie }).then(function (r) {
        if (r.status !== 200) { zeg(r.body.error || 'Kon de werkstatus niet wijzigen.'); return false; }
        doc.gewijzigd = r.body.gewijzigd;
        doc.werkstroomVersie = r.body.werkstroomVersie;
        doc.werkstroom = doc.werkstroom || { audit: [] };
        doc.werkstroom.fase = r.body.fase; doc.werkstroom.laatstDoor = r.body.laatstDoor;
        if (r.body.actie && Array.isArray(doc.werkstroom.audit)) doc.werkstroom.audit.unshift(r.body.actie);
        zetTab(doc); tekenFase(); tekenFaseModal(); laadLijst();
        zeg('Werkstatus: ' + FASE_NAAM[r.body.fase] + '.');
        return true;
      });
    });
  }
  $('#faseBadge').addEventListener('click', function () {
    if (!open) return;
    var doc = open;
    Promise.resolve(vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false || open !== doc) return;
      return api('open', { id: doc.id }).then(function (r) {
        if (open !== doc) return;
        if (r.status === 200) {
          if (open.werkstroomVersie !== r.body.werkstroomVersie) {
            zeg('Dit document is gewijzigd. Open de nieuwste inhoud opnieuw voordat u beslist.'); return;
          }
          open.gewijzigd = r.body.gewijzigd; open.werkstroom = r.body.werkstroom;
          tekenFase(); tekenFaseModal(); $('#faseScrim').classList.add('open');
        }
      });
    });
  });
  $('#faseHoofd').addEventListener('click', function () { zetFase(this.dataset.naar); });
  $('#faseDicht').addEventListener('click', function () { $('#faseScrim').classList.remove('open'); });
  /* Escape sluit de werkstroom, zoals elk venster met role="dialog" hoort te
     doen; alleen de sluitknop liet een toetsenbordgebruiker erachter zitten
     (gemeten 27 september 2026, APPWERKT: de scrim bleef over de pagina liggen). */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && $('#faseScrim').classList.contains('open')) $('#faseDicht').click();
  });

  /* ---------- delen ---------- */
  $('#deelBtn').addEventListener('click', function () { if (!open) return; toonDeel(); $('#deelScrim').classList.add('open'); });
  $('#deelDicht').addEventListener('click', function () { $('#deelScrim').classList.remove('open'); });
  if (WERK === 'rtf') {
    $('#deelForm').style.display = 'none'; $('#gezinBlok').classList.remove('office-verborgen');
    $('#deelKop').textContent = 'Delen met je gezin';
    $('#deelUitleg').textContent = 'Een document blijft van jou; je kunt je gezin laten meelezen of er samen in schrijven. Buiten het gezin deelt RTF niets.';
  }
  function toonDeel() {
    api('open', { id: open.id }).then(function (r) {
      if (WERK === 'rtf') {
        var s = (r.body && r.body.kringDeel) || 'uit';
        $('#gezinRechten').value = s || 'uit';
        $('#deelLijst').textContent = s === 'bewerken' ? 'Jullie schrijven hier samen in.'
          : s === 'lezen' ? 'Je gezin leest mee.' : 'Alleen jij ziet dit document.';
        return;
      }
      var delingen = (r.body && r.body.delingen) || [];
      $('#deelLijst').innerHTML = delingen.length ? delingen.map(function (d) {
        return '<div class="vitem"><span class="rek"><b>' + esc(d.naam) + '</b><br><small>' +
          (d.rechten === 'bewerken' ? 'Meeschrijven' : 'Alleen lezen') + '</small></span>' +
          '<button class="mini weg" type="button" data-intrek="' + esc(d.codenaam) + '">Trek in</button></div>';
      }).join('') : 'Nog met niemand gedeeld.';
      Array.prototype.forEach.call($('#deelLijst').querySelectorAll('[data-intrek]'), function (b) {
        b.addEventListener('click', function () {
          api('deel', { id: open.id, codenaam: b.dataset.intrek, aan: false }).then(function (x) {
            if (x.body.error) return zeg(x.body.error);
            if (x.body.gewijzigd) open.gewijzigd = x.body.gewijzigd;
            zeg('Toegang ingetrokken.'); toonDeel();
          });
        });
      });
    });
  }
  $('#gezinZet').addEventListener('click', function () {
    api('gezin', { id: open.id, rechten: $('#gezinRechten').value }).then(function (r) {
      if (r.body.error) return zeg(r.body.error);
      if (r.body.gewijzigd) open.gewijzigd = r.body.gewijzigd;
      zeg('Bewaard.'); toonDeel();
    });
  });
  $('#deelForm').addEventListener('submit', function (e) {
    e.preventDefault();
    api('deel', { id: open.id, codenaam: $('#deelCode').value, aan: true, rechten: $('#deelRechten').value })
      .then(function (r) {
        if (r.body.error) return zeg(r.body.error);
        if (r.body.gewijzigd) open.gewijzigd = r.body.gewijzigd;
        $('#deelCode').value = ''; zeg('Gedeeld.'); toonDeel();
      });
  });

  /* ---------- versiegeschiedenis ---------- */
  $('#versiesBtn').addEventListener('click', function () {
    if (!open) return;
    var doc = open;
    api('versies', { id: doc.id }).then(function (r) {
      if (open !== doc) return;
      if (r.body.error) return zeg(r.body.error);
      $('#versieLijst').innerHTML = (r.body.versies || []).length ? r.body.versies.map(function (v) {
        return '<div class="vitem"><span class="rek">' + new Date(v.om).toLocaleString('nl-NL') + ' · ' + esc(v.door || '') + '</span>' +
          (open.eigenaar ? '<button class="knop" data-terug="' + v.nr + '">Zet terug</button>' : '') + '</div>';
      }).join('') : '<p class="stil">Nog geen eerdere versies.</p>';
      $('#versieScrim').classList.add('open');
      Array.prototype.forEach.call($('#versieLijst').querySelectorAll('[data-terug]'), function (b) {
        b.addEventListener('click', function () {
          if (open !== doc || vuil) return zeg('Bewaar eerst uw wijzigingen en open de versiegeschiedenis opnieuw.');
          api('terug', { id: doc.id, nr: b.dataset.terug, herstelVersie: r.body.herstelVersie }).then(function (t) {
            if (open !== doc || vuil) return;
            if (t.body.error) return zeg(t.body.error);
            open.gewijzigd = t.body.gewijzigd; open.inhoud = t.body.inhoud; vuil = false;
            open.werkstroomVersie = t.body.werkstroomVersie;
            open.werkstroom = open.werkstroom || {};
            open.werkstroom.fase = 'concept';
            if (open.soort === 'blad') blad.laad(t.body.inhoud, magBewerken);
            else if (open.soort === 'presentatie') pres.laad(t.body.inhoud, magBewerken);
            else if (open.soort === 'formulier') formulier.laad(t.body.inhoud, magBewerken, open.id);
            else if (open.soort === 'schets') schets.laad(t.body.inhoud, magBewerken);
            else if (open.soort === 'bord') bord.laad(t.body.inhoud, magBewerken);
            else { $('#tekst').innerHTML = (t.body.inhoud && t.body.inhoud.tekst) || ''; telBij(); }
            zetTab(open); tekenFase();
            $('#versieScrim').classList.remove('open'); zeg('Versie teruggezet.');
          });
        });
      });
    });
  });
  $('#versieDicht').addEventListener('click', function () { $('#versieScrim').classList.remove('open'); });

  /* ---------- live samenwerking en documentbeleid ---------- */
  var samenT = null, typenT = null, samenStand = null, laatsteTypMelding = 0;
  var samenClient = (function () {
    var sleutel = '';
    try { sleutel = sessionStorage.getItem('rtg_office_venster') || ''; } catch (e) {}
    if (!sleutel) {
      sleutel = RTGId('office');
      try { sessionStorage.setItem('rtg_office_venster', sleutel); } catch (e) {}
    }
    return sleutel;
  })();

  function samenAnkerNu() {
    if (!open) return 'Geheel document';
    if (open.soort === 'blad' && blad) return 'Cel ' + blad.actief();
    if (open.soort === 'presentatie' && pres) {
      var nr = pres.actief() + 1, d = pres.dias()[pres.actief()] || {};
      return 'Dia ' + nr + (d.titel ? ' · ' + d.titel.slice(0, 72) : '');
    }
    if (open.soort === 'tekst') {
      var sel = window.getSelection && window.getSelection();
      var tekst = sel ? String(sel.toString() || '').replace(/\s+/g, ' ').trim() : '';
      var knoop = sel && sel.anchorNode;
      if (tekst && knoop && $('#tekst').contains(knoop)) return 'Tekst · “' + tekst.slice(0, 78) + (tekst.length > 78 ? '…' : '') + '”';
      return 'Geheel document';
    }
    return NAAM_SOORT[open.soort] || 'Geheel document';
  }

  function meldAanwezig(standNu) {
    if (!open) return Promise.resolve(null);
    var did = open.id;
    return api('aanwezig', { id: did, client: samenClient, stand: standNu || 'bekijkt' }).then(function (r) {
      if (!open || open.id !== did || r.status !== 200) return null;
      samenStand = r.body; tekenSamenKop();
      if ($('#samenScrim').classList.contains('open')) tekenSamen();
      return r.body;
    });
  }
  function meldTypen() {
    if (!open || !magBewerken) return;
    var nuMs = Date.now();
    if (nuMs - laatsteTypMelding > 1800) { laatsteTypMelding = nuMs; meldAanwezig('typt'); }
    clearTimeout(typenT);
    typenT = setTimeout(function () { meldAanwezig('bewerkt'); }, 2600);
  }
  function startSamen() {
    clearInterval(samenT); clearTimeout(typenT); samenStand = null;
    $('#samenLabel').textContent = 'Verbinden…';
    meldAanwezig(magBewerken ? 'bewerkt' : 'bekijkt');
    samenT = setInterval(function () { meldAanwezig(presLoop ? 'presenteert' : (magBewerken ? 'bewerkt' : 'bekijkt')); }, 15000);
  }
  function stopSamen() {
    clearInterval(samenT); clearTimeout(typenT); samenT = null; typenT = null; samenStand = null;
    $('#samenLabel').textContent = 'Alleen u'; $('#samenBtn').dataset.typt = '0';
    $('#samenScrim').classList.remove('open');
  }
  function samenVervers() {
    if (!open) return Promise.resolve(null);
    var did = open.id;
    return api('samen', { id: did }).then(function (r) {
      if (!open || open.id !== did || r.status !== 200) return null;
      samenStand = r.body; tekenSamenKop(); tekenSamen(); return r.body;
    });
  }
  function tekenSamenKop() {
    var rij = (samenStand && samenStand.aanwezig) || [];
    var typt = rij.find(function (p) { return p.stand === 'typt'; });
    $('#samenBtn').dataset.typt = typt ? '1' : '0';
    $('#samenLabel').textContent = typt ? typt.naam + ' typt'
      : rij.length > 1 ? rij.length + ' aanwezig'
      : (samenStand && samenStand.openActies) ? samenStand.openActies + ' open actie' + (samenStand.openActies === 1 ? '' : 's')
      : 'Alleen u';
  }
  function samenDatum(s) {
    if (!s) return '';
    try { return new Date(s).toLocaleString('nl-NL', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }
  function tekenSamen() {
    if (!samenStand) return;
    var beheer = samenStand.beheer || {};
    var mensen = samenStand.aanwezig || [];
    $('#samenAanwezig').innerHTML = mensen.length ? mensen.map(function (p) {
      return '<span class="office-persoon" data-stand="' + esc(p.stand) + '"><b>' + esc(p.naam) + '</b> · ' + esc(p.stand) + '</span>';
    }).join('') : '<span>Niemand anders in dit document.</span>';
    $('#samenBeleid').innerHTML = '<span class="office-policychip">' + esc(beheer.classificatie || 'intern') + '</span>' +
      '<span class="office-policychip">bewaren: ' + esc(beheer.bewaartermijn || '7jaar') + '</span>' +
      (beheer.herzienOp ? '<span class="office-policychip">herzien: ' + esc(beheer.herzienOp) + '</span>' : '') +
      (beheer.tags || []).map(function (t) { return '<span class="office-policychip">#' + esc(t) + '</span>'; }).join('');
    $('#samenAantal').textContent = samenStand.openActies + ' open';
    $('#opmerkingLijst').innerHTML = (samenStand.opmerkingen || []).length
      ? samenStand.opmerkingen.map(function (o) {
        var meta = [o.actiehouder ? 'voor ' + o.actiehouder : '', o.voor ? 'deadline ' + o.voor : ''].filter(Boolean).join(' · ');
        return '<article class="office-opmerking" data-opgelost="' + (o.opgelost ? '1' : '0') + '"><div>' +
          '<div class="office-opmerkingkop"><b>' + esc(o.door) + '</b><span>' + esc(samenDatum(o.gemaakt)) + '</span>' +
          (meta ? '<span>' + esc(meta) + '</span>' : '') + (o.opgelost ? '<span>opgelost door ' + esc(o.opgelostDoor) + '</span>' : '') + '</div>' +
          '<p>' + esc(o.tekst) + '</p>' + (o.anker ? '<p class="office-opmerkinganker">' + esc(o.anker) + '</p>' : '') + '</div>' +
          (o.magBeheren ? '<div class="office-opmerkingactie"><button class="mini" type="button" data-opmerking="' + esc(o.id) + '" data-actie="' +
            (o.opgelost ? 'heropen">Heropen' : 'oplos">Oplossen') + '</button></div>' : '') + '</article>';
      }).join('') : '<p class="stil">Nog geen opmerkingen. Dit document kan zonder open eindjes door.</p>';
    Array.prototype.forEach.call($('#opmerkingLijst').querySelectorAll('[data-opmerking]'), function (b) {
      b.addEventListener('click', function () { wijzigOpmerking(b.dataset.opmerking, b.dataset.actie); });
    });
    $('#beheerBlok').style.display = samenStand.eigenaar ? '' : 'none';
    if (samenStand.eigenaar) {
      $('#beheerClassificatie').value = beheer.classificatie || 'intern';
      $('#beheerTermijn').value = beheer.bewaartermijn || '7jaar';
      $('#beheerHerzien').value = beheer.herzienOp || '';
      $('#beheerTags').value = (beheer.tags || []).join(', ');
    }
  }

  $('#samenBtn').addEventListener('click', function () {
    if (!open) return;
    $('#samenAnker').textContent = samenAnkerNu();
    $('#samenScrim').classList.add('open');
    var paneel = $('#samenScrim').querySelector('.office-samen'); if (paneel) paneel.scrollTop = 0;
    samenVervers();
  });
  $('#samenDicht').addEventListener('click', function () { $('#samenScrim').classList.remove('open'); });
  $('#opmerkingForm').addEventListener('submit', function (e) {
    e.preventDefault(); if (!open) return;
    var tekst = $('#opmerkingTekst').value.trim();
    if (!tekst) return zeg('Schrijf eerst een opmerking.');
    api('opmerking', { id: open.id, actie: 'nieuw', tekst: tekst, anker: $('#samenAnker').textContent,
      actiehouder: $('#opmerkingWie').value, voor: $('#opmerkingVoor').value }).then(function (r) {
      if (r.body.error) return zeg(r.body.error);
      $('#opmerkingTekst').value = ''; $('#opmerkingWie').value = ''; $('#opmerkingVoor').value = '';
      zeg('Opmerking geplaatst.'); samenVervers(); laadLijst();
    });
  });
  function wijzigOpmerking(id, actie) {
    api('opmerking', { id: open.id, opmerking: id, actie: actie }).then(function (r) {
      if (r.body.error) return zeg(r.body.error);
      zeg(actie === 'oplos' ? 'Actie opgelost.' : 'Actie heropend.'); samenVervers(); laadLijst();
    });
  }
  $('#beheerBewaar').addEventListener('click', function () {
    if (!open) return;
    api('beheer', { id: open.id, classificatie: $('#beheerClassificatie').value,
      bewaartermijn: $('#beheerTermijn').value, herzienOp: $('#beheerHerzien').value,
      tags: $('#beheerTags').value.split(',') }).then(function (r) {
      if (r.body.error) return zeg(r.body.error);
      zeg('Documentbeleid bewaard.'); samenVervers(); laadLijst();
    });
  });
/* Modelvrije briefhulp en regelgewijs voorlezen met de bestaande rechten en opslag. */
  function zetSpraak(media, adres) {
    if (!(media instanceof HTMLMediaElement)) return;
    media.src = adres;
  }

  /* Modelvrije briefopbouw en klassiek voorlezen delen de Office-rechten en
     opslag. Geluid is tijdelijk; nooit browser-speech of een fallbackmodel. */
  var regelUrl = null, regelStart = null, regelVersie = null, hulpGeneratie = 0;
  function stopRegelSpraak() {
    hulpGeneratie++;
    $('#regelAudio').pause(); $('#regelAudio').removeAttribute('src'); $('#regelAudio').load();
    if (regelUrl) URL.revokeObjectURL(regelUrl);
    regelUrl = null; regelStart = null; regelVersie = null;
    $('#regelTranscript').textContent = '';
    $('#regelSpraak').hidden = true; $('#regelVolgende').hidden = true;
  }
  function hulpKeuze() {
    stopRegelSpraak();
    var opdracht = $('#aiOpdracht').value;
    $('#briefVelden').hidden = opdracht !== 'brief';
    $('#formuleVelden').hidden = opdracht !== 'formule';
    $('#aiVraag').hidden = ['brief', 'formule', 'voorlezen', 'vaste-vertaling'].includes(opdracht);
    $('#aiUit').value = ''; $('#aiHerkomst').textContent = opdracht === 'vaste-vertaling'
      ? 'Alleen volledige boodschappen uit het vaste woordenboek, bijvoorbeeld Hallo! en Bedankt!, elk op een eigen regel. Onbekende tekst wordt niet vertaald. Geen AI, ook niet als AI aan staat.' : '';
    $('#aiToepas').classList.add('office-verborgen');
    $('#aiVraagBtn').textContent = opdracht === 'voorlezen' ? 'Maak voorleesgeluid' : 'Maak voorstel';
  }
  function hulpVraag() {
    if ($('#aiOpdracht').value === 'formule') {
      var bewerking = $('#formuleBewerking').value;
      if (bewerking === 'afronden') return { bewerking: bewerking, cel: $('#formuleCel').value, decimalen: Number($('#formuleDecimalen').value) };
      if (bewerking === 'als') return { bewerking: bewerking, cel: $('#formuleCel').value,
        operator: $('#formuleOperator').value, drempel: $('#formuleDrempel').value, ja: $('#formuleJa').value, nee: $('#formuleNee').value };
      return { bewerking: bewerking, van: $('#formuleVan').value, tot: $('#formuleTot').value };
    }
    if ($('#aiOpdracht').value !== 'brief') return $('#aiVraag').value;
    return { ontvanger: $('#briefOntvanger').value, onderwerp: $('#briefOnderwerp').value,
      feiten: $('#briefFeiten').value, vervolg: $('#briefVervolg').value, afzender: $('#briefAfzender').value };
  }
  async function leesRegelDeel(start) {
    if (!open) return;
    var did = open.id, generatie = ++hulpGeneratie;
    $('#regelAudio').pause(); $('#regelVolgende').hidden = true;
    $('#aiHerkomst').textContent = 'Klassiek voorleesgeluid maken…';
    try {
      if (vuil && await bewaarNu() === false) return;
      var r = await api('ai', { id: did, opdracht: 'voorlezen', vraag: { start: start } });
      if (!open || open.id !== did || generatie !== hulpGeneratie) return;
      if (r.body.error) { stopRegelSpraak(); $('#aiHerkomst').textContent = r.body.error; return; }
      if (start && regelVersie !== r.body.gewijzigd) {
        stopRegelSpraak(); $('#aiHerkomst').textContent = 'Het document is gewijzigd. Start opnieuw vanaf het begin.'; return;
      }
      if (regelUrl) URL.revokeObjectURL(regelUrl);
      regelUrl = URL.createObjectURL(new Blob([bytesVan(r.body.audio)], { type: r.body.mime }));
      zetSpraak(document.getElementById('regelAudio'), regelUrl); $('#regelSpraak').hidden = false;
      $('#regelTranscript').textContent = r.body.transcript;
      regelStart = r.body.volgende; regelVersie = r.body.gewijzigd;
      $('#regelVolgende').hidden = regelStart === null;
      $('#aiHerkomst').textContent = 'Zonder AI · ' + r.body.label + ' · tekstpositie ' + (start + 1) +
        ' tot ' + (regelStart === null ? r.body.totaal : regelStart) + ' van ' + r.body.totaal + '.';
    } catch (e) {
      if (generatie === hulpGeneratie) { stopRegelSpraak(); $('#aiHerkomst').textContent = 'Voorlezen niet gelukt. Probeer opnieuw.'; }
    }
  }
  $('#aiOpdracht').addEventListener('change', hulpKeuze);
  $('#formuleBewerking').addEventListener('change', function () {
    var soort = this.value, enkel = ['afronden', 'als'].includes(soort);
    $('#formuleBereik').hidden = enkel; $('#formuleEnkel').hidden = !enkel;
    $('#formuleAfronden').hidden = soort !== 'afronden'; $('#formuleAls').hidden = soort !== 'als';
  });
  $('#formuleVelden').addEventListener('input', function () {
    hulpGeneratie++; $('#aiUit').value = ''; $('#aiHerkomst').textContent = ''; $('#aiToepas').classList.add('office-verborgen');
  });
  $('#regelVolgende').addEventListener('click', function () { if (regelStart !== null) leesRegelDeel(regelStart); });
  window.addEventListener('pagehide', stopRegelSpraak);

  /* ---------- Rahul leest mee ---------- */
  var hulpIngang = null;
  function openHulp(modelvrij) {
    if (!open) return;
    $('#aiUit').value = ''; $('#aiToepas').classList.add('office-verborgen');
    // in een rekenblad is de formule de enige zinnige opdracht
    Array.prototype.forEach.call($('#aiOpdracht').options, function (o) {
      o.disabled = !magBewerken ? o.value !== 'voorlezen' : open.soort === 'blad' ? o.value !== 'formule' :
        (['brief', 'voorlezen', 'vaste-vertaling'].includes(o.value) && open.soort !== 'tekst') ||
        (modelvrij && ['herschrijven', 'engels', 'doorschrijven'].includes(o.value));
    });
    $('#aiOpdracht').value = !magBewerken ? 'voorlezen' : open.soort === 'blad' ? 'formule' : 'samenvatten';
    hulpKeuze();
    $('#aiScrim').classList.add('open');
    $('#officeMeer').open = false;
    hulpIngang = modelvrij ? '#regelHulpBtn' : '#aiBtn';
    $('#aiOpdracht').focus();
  }
  $('#aiBtn').addEventListener('click', function () { openHulp(false); });
  $('#regelHulpBtn').addEventListener('click', function () { openHulp(true); });
  function sluitHulp() {
    stopRegelSpraak(); $('#aiScrim').classList.remove('open');
    if (hulpIngang) { $('#officeMeer').open = true; $(hulpIngang).focus(); }
  }
  $('#aiDicht').addEventListener('click', sluitHulp);
  $('#aiScrim').addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); sluitHulp(); }
  });
  $('#aiVraagBtn').addEventListener('click', function () {
    if (!open) return;
    if ($('#aiOpdracht').value === 'formule') {
      var velden = Array.from($('#formuleVelden').querySelectorAll('input')).filter(function (e) { return !e.closest('[hidden]'); });
      if (velden.some(function (e) { return !e.reportValidity(); })) return;
    }
    if ($('#aiOpdracht').value === 'voorlezen') return leesRegelDeel(0);
    var did = open.id, opdracht = $('#aiOpdracht').value, vraag = hulpVraag(), generatie = ++hulpGeneratie;
    $('#aiToepas').classList.add('office-verborgen');
    Promise.resolve(vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false) return null;
      $('#aiUit').value = 'Rahul leest…';
      return api('ai', { id: did, opdracht: opdracht, vraag: vraag });
    }).then(function (r) {
      if (!r || !open || open.id !== did || generatie !== hulpGeneratie) return;
      if (r.body.error) { $('#aiUit').value = ''; return zeg(r.body.error); }
      $('#aiUit').value = r.body.voorstel;
      $('#aiHerkomst').textContent = r.body.onderbouwing ? r.body.onderbouwing.toelichting :
        r.body.handmatig ? 'Handmatige werkkaart; geen automatisch geschreven resultaat.' :
        r.body.stand === 'lokaal' ? 'Lokale regels; geen model gebruikt.' : 'Modelvoorstel; controleer de inhoud.';
      $('#aiToepas').classList.remove('office-verborgen');
    }).catch(function () { if (generatie === hulpGeneratie) { $('#aiUit').value = ''; zeg('Voorstel niet opgehaald. Probeer opnieuw.'); } });
  });
  $('#aiToepas').addEventListener('click', function () {
    if (!open || !magBewerken || $('#aiToepas').classList.contains('office-verborgen')) return;
    var stuk = $('#aiUit').value;
    if (open.soort === 'presentatie') pres.erbij({ indeling: 'punten', titel: 'Voorstel van Rahul', tekst: stuk });
    else if (open.soort === 'blad') blad.zetFormule(stuk.trim().split('\n')[0]);
    else $('#tekst').innerHTML += '<p>' + esc(stuk).replace(/\n/g, '<br>') + '</p>';
    markeer(); telBij(); $('#aiScrim').classList.remove('open');
    zeg('Toegevoegd; u kunt het gewoon bewerken.');
  });

  /* ---------- in en uit ----------
     De export loopt over de server (kern/office/formaten.js), langs de
     classificatiepoort: het bestand draagt de classificatie en het
     documentspoor noteert wie wat exporteerde. Wat er NIET meekwam, staat in
     het venster -- niet in een melding die na drie seconden weg is. */
  function laadNeer(data, naam, type) {
    var officeDownload = document.createElement('a');
    officeDownload.href = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
    officeDownload.download = naam; officeDownload.click(); URL.revokeObjectURL(officeDownload.href);
    zeg('Geëxporteerd: ' + naam);
  }
  function bytesVan(b64) {
    var bin = atob(b64), uit = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) uit[i] = bin.charCodeAt(i);
    return uit;
  }
  var FORMAAT = { docx: 'Word (DOCX)', html: 'Webpagina (HTML)', xlsx: 'Excel (XLSX)', csv: 'CSV',
    txt: 'Tekst (TXT)', svg: 'Afbeelding (SVG)' };
  var FORMATEN = { tekst: ['docx', 'html'], blad: ['xlsx', 'csv'], presentatie: ['txt'], schets: ['svg'], bord: ['csv'] };
  function toonTrouw(lijst, leegZin) {
    var ul = $('#formaatTrouw');
    ul.innerHTML = (lijst && lijst.length) ? lijst.map(function (t) {
      return '<li>' + esc(t.wat) + (t.aantal > 1 ? ' (' + t.aantal + '×)' : '') +
        (t.cel ? ' · cel ' + esc(t.cel) + ': ' + esc(t.reden || '') : '') +
        (t.cellen && t.cellen.length ? ' · ' + esc(t.cellen.join(', ')) : '') + '</li>';
    }).join('') : '<li>' + esc(leegZin) + '</li>';
  }
  function exporteer(formaat) {
    var extra = formaat === 'svg' ? { svg: schets.naarSvg() } : {};
    $('#formaatTrouw').innerHTML = '<li>Bezig…</li>';
    Promise.resolve(vuil ? bewaarNu() : true).then(function (veilig) {
      if (veilig === false) return null;
      return api('exporteer', Object.assign({ id: open.id, formaat: formaat }, extra));
    }).then(function (r) {
      if (!r) { $('#formaatTrouw').innerHTML = ''; return; }
      if (r.body.error) { toonTrouw([], r.body.error); return zeg(r.body.error); }
      laadNeer(bytesVan(r.body.bestand), r.body.naam, r.body.mime);
      toonTrouw(r.body.trouw, 'Alles kwam mee. Classificatie in het bestand: ' + r.body.label + '.');
    }).catch(function () {
      toonTrouw([], 'Er kwam geen verbinding met de server; er is niets geëxporteerd.');
    });
  }
  $('#exportBtn').addEventListener('click', function () {
    if (!open) return;
    var titel = $('#titel').value || 'document';
    if (open.soort === 'formulier') {
      // de beheerder krijgt de uitslag als CSV; wie alleen invult niets
      if (!magBewerken) return zeg('De uitslag is voor wie het formulier beheert.');
      return formulier.uitslagCsv().then(function (csv) {
        if (csv == null) return zeg('Kon de uitslag niet ophalen.');
        laadNeer(csv, titel + '.csv', 'text/csv');
      });
    }
    $('#formaatKop').textContent = 'Exporteren';
    $('#formaatUitleg').textContent = 'Het bestand draagt de classificatie van dit document, en het documentspoor noteert de export.';
    $('#formaatTrouw').innerHTML = '';
    $('#formaatKeuze').innerHTML = (FORMATEN[open.soort] || []).map(function (f) {
      return '<button class="knop" type="button" data-formaat="' + f + '">' + esc(FORMAAT[f]) + '</button>';
    }).join('');
    $('#formaatScrim').classList.add('open');
  });
  $('#formaatKeuze').addEventListener('click', function (e) {
    var k = e.target.closest('[data-formaat]');
    if (k && open) exporteer(k.dataset.formaat);
  });
  $('#formaatDicht').addEventListener('click', function () { $('#formaatScrim').classList.remove('open'); });

  /* Een XLSX inlezen maakt altijd een NIEUW rekenblad; er wordt nooit over
     een bestaand document heen geschreven. */
  $('#inleesXlsx').addEventListener('click', function () { $('#inleesBestand').click(); });
  $('#inleesBestand').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    var lezer = new FileReader();
    lezer.onload = function () {
      var b64 = String(lezer.result || '').replace(/^data:[^,]*,/, '');
      api('importeer', { bestand: b64, titel: f.name.replace(/\.xlsx$/i, '') }).then(function (r) {
        if (r.body.error) return zeg(r.body.error);
        $('#formaatKop').textContent = 'Ingelezen: ' + r.body.titel;
        $('#formaatUitleg').textContent = r.body.cellen + ' cellen staan in een nieuw rekenblad. Wat er niet meekwam:';
        $('#formaatKeuze').innerHTML = '';
        toonTrouw(r.body.trouw, 'Niets: het hele werkblad kwam mee.');
        $('#formaatScrim').classList.add('open');
        laadLijst();
        openen(r.body.id);
      }).catch(function () { zeg('Er kwam geen verbinding met de server; er is niets ingelezen.'); });
    };
    lezer.readAsDataURL(f);
  });

  /* RTDocs is de rustige voorzijde van deze documentmotor. De voorzijde
     gebruikt dezelfde API, dezelfde lijst en
     dezelfde editor. Zo ontstaan er geen tweede documentenmodel en geen
     schaduwversies naast RTG Office. */
  window.RTGOffice = Object.freeze({
    api: api,
    laad: laadLijst,
    openen: openen,
    nieuw: nieuw,
    verwijderen: verwijderen,
    markeren: markeren,
    stand: function () { return stand; }
  });

  if (!token) zeg(opzet.leeg); else laadLijst();
})();
