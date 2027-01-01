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
  var H = P.herkomst, C = P.lescasus, MODULES = [], KEUZE = { opdracht: [], toets: [], tekst: [] };
  var SOORT = { uitleg: 'Uitleg', link: 'Link', doel: 'Leerdoel', opdracht: 'Opdracht', toets: 'Toets', tekst: 'Tekst uit LibraryOS', casus: 'Praktijkcasus' };
  if (!q('modVorm')) return;
  var D = window.SPart.lesconcept = window.SPart.lesconcept || { id: null, stukken: [] };

  function optie(waarde, tekst, gekozen) {
    return '<option value="' + esc(waarde) + '"' + (waarde === gekozen ? ' selected' : '') + '>' + esc(tekst) + '</option>';
  }

  function vorm(m) {
    m = m || {};
    q('modVorm').innerHTML =
      '<input class="veld ds-inhoud-mb50" id="modTitel" maxlength="100" placeholder="Titel van de module" aria-label="Titel van de module" value="' + esc(m.titel || '') + '">' +
      '<input class="veld ds-inhoud-mb50" id="modIntro" maxlength="600" placeholder="Waar gaat het over? (mag leeg)" aria-label="Inleiding" value="' + esc(m.intro || '') + '">' +
      '<div class="rij"><label class="stil">Open vanaf <input class="veld" id="modVanaf" type="date" value="' + esc(m.vanaf || '') + '"></label>' +
      '<select class="veld" id="modNa" aria-label="Wat moet eerst af">' + optie('', 'Geen volgorde', m.na || '') +
      MODULES.filter(function (x) { return x.id !== m.id; }).map(function (x) { return optie(x.id, 'Na: ' + x.titel, m.na); }).join('') + '</select>' +
      '<label class="stil"><input type="checkbox" id="modZicht"' + (m.zichtbaar ? ' checked' : '') + '> Zichtbaar voor de klas</label></div>' +
      '<div id="modStukken"></div>' +
      '<div class="rij ds-inhoud-mt50"><select class="veld ds-inhoud-kolom9" id="stSoort" aria-label="Soort stuk">' +
      Object.keys(SOORT).map(function (s) { return optie(s, SOORT[s]); }).join('') + '</select>' +
      '<input class="veld" id="stTitel" maxlength="100" placeholder="Titel van dit stuk" aria-label="Titel van dit stuk"></div>' +
      '<div id="stInhoud" class="ds-inhoud-mt50"></div>' +
      '<div class="rij ds-inhoud-mt50"><button class="knop" id="stBij" type="button">Voeg dit stuk toe</button>' +
      '<button class="knop p" id="modBewaar" type="button">' + (D.id ? 'Bewaar de wijziging' : 'Bewaar de module') + '</button>' +
      (D.id ? '<button class="knop" id="modNieuw" type="button">Toch een nieuwe</button>' : '') + '</div>';
    q('stSoort').addEventListener('change', function () { C.begin(); inhoud(); });
    q('stBij').addEventListener('click', voegToe);
    q('modBewaar').addEventListener('click', bewaar);
    if (q('modNieuw')) q('modNieuw').addEventListener('click', schoon);
    inhoud(); stukken();
  }
  // een AI-voorstel komt erbij
  D.neem = function (d) {
    if (!q('modTitel').value) { q('modTitel').value = d.titel; q('modIntro').value = d.intro; }
    D.stukken = D.stukken.concat(d.stukken); stukken(); q('modStukken').scrollIntoView({ block: 'start' });
  };
  function schoon() { D.id = null; D.stukken = []; C.begin(); vorm(); }

  function inhoud(vers) {
    var s = q('stSoort').value;
    // een opdracht die u zojuist klaarzette, moet hier meteen te kiezen zijn
    if (KEUZE[s] && !vers) return H.keuzes(s).then(function (rij) { KEUZE[s] = rij; if (q('stSoort').value === s) inhoud(true); });
    q('stInhoud').innerHTML = s === 'casus' ? '<div id="stCasus"></div>' : s === 'uitleg' ? '<textarea class="ds-schoolschrijf veld" id="stIn" rows="4" maxlength="8000" placeholder="De uitleg zelf" aria-label="De uitleg zelf"></textarea>'
      : s === 'link' ? '<input class="veld" id="stIn" type="url" maxlength="500" placeholder="https://" aria-label="Adres">'
      : s === 'doel' ? '<input class="veld" id="stIn" maxlength="80" placeholder="Leerdoel uit de leerlijn, zoals rekenen.g3.optellen-tot-20" aria-label="Leerdoel">'
      : '<select class="veld" id="stIn" aria-label="Kies">' + KEUZE[s].map(function (x) { return optie(x.id, x.titel || x.naam); }).join('') + '</select>';
    q('stInhoud').insertAdjacentHTML('beforeend', H.velden(s, KEUZE.tekst));
    if (s === 'casus') C.teken(q('stCasus'));
  }

  function voegToe() {
    var s = q('stSoort').value, c = s === 'casus' ? C.lees() : null, w = c ? c.casus : q('stIn').value.trim();
    if (c && c.fout) return meld(c.fout);
    if (!w) return meld('Vul dit stuk eerst in.');
    var stuk = { soort: s, titel: q('stTitel').value.trim() };
    if (c) stuk.casus = w; else if (s === 'uitleg') stuk.tekst = w; else if (s === 'link') stuk.url = w; else stuk.ref = w;
    if (!stuk.titel && (c || s === 'uitleg' || s === 'link')) return meld('Geef dit stuk een titel.');
    H.lees(stuk);
    // een casus die u aanpaste, blijft op zijn plek
    var oud = c ? D.stukken.indexOf(c.bezig) : -1;
    if (oud < 0) D.stukken.push(stuk); else D.stukken[oud] = Object.assign({ id: c.bezig.id }, stuk);
    C.begin(); q('stTitel').value = ''; inhoud(); stukken();
  }

  function stukken() {
    q('modStukken').innerHTML = D.stukken.map(function (s, i) {
      return '<div class="item"><span><b>' + esc(s.titel || s.ref) + '</b> <span class="stil">' + SOORT[s.soort] + H.regel(s) + '</span></span><span>' + H.knop(s, i) +
        (i ? '<button class="knop" data-op="' + i + '" aria-label="Zet hoger">Hoger</button> ' : '') +
        '<button class="knop" data-eruit="' + i + '">Haal eruit</button></span></div>' + P.aiConcept.nakijk(s, i) + H.lezen(s);
    }).join('') || '<p class="stil">Er zit nog niets in deze module.</p>';
    H.bind(q('modStukken'), D.stukken, stukken); P.aiConcept.bind(q('modStukken'), D.stukken);
    q('modStukken').querySelectorAll('[data-casus]').forEach(function (b) {
      b.addEventListener('click', function () { var s = D.stukken[b.dataset.casus]; C.begin(s); q('stSoort').value = 'casus'; q('stTitel').value = s.titel; inhoud(); H.doel(s); q('stTitel').focus(); });
    });
    q('modStukken').querySelectorAll('[data-op]').forEach(function (b) {
      b.addEventListener('click', function () { var i = Number(b.dataset.op); D.stukken.splice(i - 1, 0, D.stukken.splice(i, 1)[0]); stukken(); });
    });
    q('modStukken').querySelectorAll('[data-eruit]').forEach(function (b) {
      b.addEventListener('click', function () { D.stukken.splice(Number(b.dataset.eruit), 1); stukken(); });
    });
  }

  function bewaar() {
    var d = { titel: q('modTitel').value, intro: q('modIntro').value, vanaf: q('modVanaf').value, na: q('modNa').value,
      zichtbaar: q('modZicht').checked, stukken: D.stukken.map(H.kaal) };
    var belofte = D.id ? kl('/school/module/zet', Object.assign({ moduleId: D.id }, d)) : kl('/school/module/maak', d);
    belofte.then(function (r) {
      if (r.body.error) return meld(r.body.error);
      meld(d.zichtbaar ? 'De module staat klaar voor de klas.' : 'Bewaard als concept; de klas ziet hem nog niet.');
      D.id = null; D.stukken = []; C.begin(); haal(true);
    });
  }

  var DOE = {
    open: function (id) { var m = MODULES.find(function (x) { return x.id === id; }); D.id = m.id; D.stukken = m.stukken.slice(); C.begin(); vorm(m); q('modTitel').focus(); },
    weg: function (id) { if (D.id === id) { D.id = null; D.stukken = []; } }
  };

  /* opnieuw: ook het formulier; anders blijft een half ingevuld concept staan. */
  function haal(opnieuw) {
    kl('/school/module/lijst').then(function (r) {
      if (r.body.error) return;
      MODULES = r.body.modules;
      P.modulelijst(r.body, DOE, haal);
      P.leerlijnVers(MODULES);
      if (opnieuw || !q('modTitel')) vorm();
    });
  }
  C.begin();
  kl('/school/klas').then(function (r) {
    var nieuw = q('modVorm').dataset.klas !== r.body.code;
    if (nieuw) { D.id = null; D.stukken = []; q('modVorm').dataset.klas = r.body.code || ''; }
    haal(nieuw);
  });
};
