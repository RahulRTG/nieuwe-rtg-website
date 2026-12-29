/* RTG School Partner: lesmodules -- het lesmateriaal van deze klas, in volgorde.

   Een module is eerst een concept. U zet er stukken in (uitleg, een link, een
   leerdoel, een opdracht of een toets), kiest eventueel een dag en wat er eerst
   af moet, en maakt hem dan zichtbaar. U ziet hoeveel leerlingen hem af hebben,
   niet wie of hoe lang ze keken.

   Zelfde SPart-patroon; app.js roept SPart.lesmodules() aan. */
window.SPart = window.SPart || {};
window.SPart.lesmodules = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var H = P.herkomst, MODULES = [], KEUZE = { opdracht: [], toets: [] };
  var SOORT = { uitleg: 'Uitleg', link: 'Link', doel: 'Leerdoel', opdracht: 'Opdracht', toets: 'Toets' };
  if (!q('modVorm')) return;
  var D = window.SPart.lesconcept = window.SPart.lesconcept || { id: null, stukken: [] };

  function optie(waarde, tekst, gekozen) {
    return '<option value="' + esc(waarde) + '"' + (waarde === gekozen ? ' selected' : '') + '>' + esc(tekst) + '</option>';
  }

  function vorm(m) {
    m = m || {};
    q('modVorm').innerHTML =
      '<input class="veld h-mb50" id="modTitel" maxlength="100" placeholder="Titel van de module" aria-label="Titel van de module" value="' + esc(m.titel || '') + '">' +
      '<input class="veld h-mb50" id="modIntro" maxlength="600" placeholder="Waar gaat het over? (mag leeg)" aria-label="Inleiding" value="' + esc(m.intro || '') + '">' +
      '<div class="rij"><label class="stil">Open vanaf <input class="veld" id="modVanaf" type="date" value="' + esc(m.vanaf || '') + '"></label>' +
      '<select class="veld" id="modNa" aria-label="Wat moet eerst af">' + optie('', 'Geen volgorde', m.na || '') +
      MODULES.filter(function (x) { return x.id !== m.id; }).map(function (x) { return optie(x.id, 'Na: ' + x.titel, m.na); }).join('') + '</select>' +
      '<label class="stil"><input type="checkbox" id="modZicht"' + (m.zichtbaar ? ' checked' : '') + '> Zichtbaar voor de klas</label></div>' +
      '<div id="modStukken"></div>' +
      '<div class="rij h-mt50"><select class="veld h-kolom9" id="stSoort" aria-label="Soort stuk">' +
      Object.keys(SOORT).map(function (s) { return optie(s, SOORT[s]); }).join('') + '</select>' +
      '<input class="veld" id="stTitel" maxlength="100" placeholder="Titel van dit stuk" aria-label="Titel van dit stuk"></div>' +
      '<div id="stInhoud" class="h-mt50"></div>' +
      '<div class="rij h-mt50"><button class="knop" id="stBij" type="button">Voeg dit stuk toe</button>' +
      '<button class="knop p" id="modBewaar" type="button">' + (D.id ? 'Bewaar de wijziging' : 'Bewaar de module') + '</button>' +
      (D.id ? '<button class="knop" id="modNieuw" type="button">Toch een nieuwe</button>' : '') + '</div>';
    q('stSoort').addEventListener('change', function () { inhoud(); });
    q('stBij').addEventListener('click', voegToe);
    q('modBewaar').addEventListener('click', bewaar);
    if (q('modNieuw')) q('modNieuw').addEventListener('click', schoon);
    inhoud(); stukken();
  }
  function schoon() { D.id = null; D.stukken = []; vorm(); }

  function neem(s, body) {
    KEUZE[s] = s === 'opdracht' ? body.opdrachten || [] : (body.toetsen || []).filter(function (t) { return t.soort !== 'mo'; });
  }

  function inhoud(vers) {
    var s = q('stSoort').value;
    // een opdracht die u zojuist klaarzette, moet hier meteen te kiezen zijn
    if (KEUZE[s] && !vers) return kl('/school/' + s + '/lijst').then(function (r) { neem(s, r.body); if (q('stSoort').value === s) inhoud(true); });
    q('stInhoud').innerHTML = s === 'uitleg' ? '<textarea class="ds-schoolschrijf veld" id="stIn" rows="4" maxlength="8000" placeholder="De uitleg zelf" aria-label="De uitleg zelf"></textarea>'
      : s === 'link' ? '<input class="veld" id="stIn" type="url" maxlength="500" placeholder="https://" aria-label="Adres">'
      : s === 'doel' ? '<input class="veld" id="stIn" maxlength="80" placeholder="Leerdoel uit de leerlijn, zoals rekenen.g3.optellen-tot-20" aria-label="Leerdoel">'
      : '<select class="veld" id="stIn" aria-label="Kies">' + KEUZE[s].map(function (x) { return optie(x.id, x.titel || x.naam); }).join('') + '</select>';
    q('stInhoud').insertAdjacentHTML('beforeend', H.velden(s));
  }

  function voegToe() {
    var s = q('stSoort').value, w = q('stIn').value.trim();
    if (!w) return meld('Vul dit stuk eerst in.');
    var stuk = { soort: s, titel: q('stTitel').value.trim() };
    if (s === 'uitleg') stuk.tekst = w; else if (s === 'link') stuk.url = w; else stuk.ref = w;
    if (!stuk.titel && (s === 'uitleg' || s === 'link')) return meld('Geef dit stuk een titel.');
    H.lees(stuk);
    D.stukken.push(stuk);
    q('stTitel').value = ''; inhoud(); stukken();
  }

  function stukken() {
    q('modStukken').innerHTML = D.stukken.map(function (s, i) {
      return '<div class="item"><span><b>' + esc(s.titel || s.ref) + '</b> <span class="stil">' + SOORT[s.soort] + H.regel(s) + '</span></span><span>' + H.knop(s, i) +
        (i ? '<button class="knop" data-op="' + i + '" aria-label="Zet hoger">Hoger</button> ' : '') +
        '<button class="knop" data-eruit="' + i + '">Haal eruit</button></span></div>';
    }).join('') || '<p class="stil">Er zit nog niets in deze module.</p>';
    H.bind(q('modStukken'), D.stukken, stukken);
    q('modStukken').querySelectorAll('[data-op]').forEach(function (b) {
      b.addEventListener('click', function () { var i = Number(b.dataset.op); D.stukken.splice(i - 1, 0, D.stukken.splice(i, 1)[0]); stukken(); });
    });
    q('modStukken').querySelectorAll('[data-eruit]').forEach(function (b) {
      b.addEventListener('click', function () { D.stukken.splice(Number(b.dataset.eruit), 1); stukken(); });
    });
  }

  function bewaar() {
    var d = { titel: q('modTitel').value, intro: q('modIntro').value, vanaf: q('modVanaf').value, na: q('modNa').value,
      zichtbaar: q('modZicht').checked, stukken: D.stukken };
    var belofte = D.id ? kl('/school/module/zet', Object.assign({ moduleId: D.id }, d)) : kl('/school/module/maak', d);
    belofte.then(function (r) {
      if (r.body.error) return meld(r.body.error);
      meld(d.zichtbaar ? 'De module staat klaar voor de klas.' : 'Bewaard als concept; de klas ziet hem nog niet.');
      D.id = null; D.stukken = []; haal(true);
    });
  }

  function lijst(aantal, uitleg, school) {
    var M = P.meeleesModule;
    q('modLijst').innerHTML = (MODULES.map(function (m) {
      return '<div class="item"><span><b>' + esc(m.titel) + '</b> <span class="stil">' + m.stukken.length + (m.stukken.length === 1 ? ' stuk · ' : ' stukken · ') +
        (m.zichtbaar ? m.af + ' van ' + aantal + ' klaar' : 'concept') + (m.vanaf ? ' · vanaf ' + esc(m.vanaf) : '') + (m.lijn ? ' · ' + esc(m.lijn) : '') + '</span>' + M.regel(m) + '</span><span>' + M.knop(m, school) +
        '<button class="knop" data-mod="' + esc(m.id) + '">Pas aan</button> <button class="knop" data-modweg="' + esc(m.id) + '">Verwijder</button></span></div>';
    }).join('') || '<p class="stil">Nog geen modules.</p>') +
      '<p class="stil">' + esc(uitleg) + '</p>' +
      '<div class="rij"><input class="veld" id="modVan" maxlength="8" placeholder="Code van uw andere klas" aria-label="Code van uw andere klas">' +
      '<button class="knop" id="modHaal" type="button">Bekijk de modules daar</button></div><div id="modVanLijst"></div>';
    q('modLijst').querySelectorAll('[data-mod]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = MODULES.find(function (x) { return x.id === b.dataset.mod; });
        D.id = m.id; D.stukken = m.stukken.slice(); vorm(m); q('modTitel').focus();
      });
    });
    q('modLijst').querySelectorAll('[data-modweg]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!window.confirm('Deze module verwijderen? De opdrachten en toetsen erin blijven bestaan.')) return;
        kl('/school/module/weg', { moduleId: b.dataset.modweg }).then(function (r) {
          if (r.body.error) return meld(r.body.error);
          if (D.id === b.dataset.modweg) { D.id = null; D.stukken = []; }
          meld('De module is weg.'); haal(true);
        });
      });
    });
    M.bind(q('modLijst'), haal);
    q('modHaal').addEventListener('click', function () {
      var van = q('modVan').value.trim().toUpperCase();
      kl('/school/module/lijst', { klasCode: van }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        q('modVanLijst').innerHTML = r.body.modules.map(function (m) {
          return '<div class="item"><span>' + esc(m.titel) + '</span><button class="knop" data-neem="' + esc(m.id) + '">Neem over</button></div>';
        }).join('') || '<p class="stil">Die klas heeft nog geen modules.</p>';
        q('modVanLijst').querySelectorAll('[data-neem]').forEach(function (b) {
          b.addEventListener('click', function () {
            kl('/school/module/kopieer', { vanKlas: van, moduleId: b.dataset.neem }).then(function (r2) { meld(r2.body.error || r2.body.uitleg); haal(); });
          });
        });
      });
    });
  }

  /* opnieuw: ook het formulier. Zonder dat blijft een half ingevuld concept
     staan als de werkbank na een andere handeling herlaadt. */
  function haal(opnieuw) {
    kl('/school/module/lijst').then(function (r) {
      if (r.body.error) return;
      MODULES = r.body.modules;
      lijst(r.body.leerlingen, r.body.uitleg, r.body.school);
      P.leerlijnVers(MODULES);
      if (opnieuw || !q('modTitel')) vorm();
    });
  }
  kl('/school/klas').then(function (r) {
    var nieuw = q('modVorm').dataset.klas !== r.body.code;
    if (nieuw) { D.id = null; D.stukken = []; q('modVorm').dataset.klas = r.body.code || ''; }
    haal(nieuw);
  });
};
