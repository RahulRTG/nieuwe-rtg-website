/* RTF Living Lab, scherm deel 13: de onderzoekscoach.

   Drie dingen, en het verschil ertussen is precies de grens die dit lab trekt:

   1. MEEDENKEN. Een vrije vraag; de coach antwoordt in gewone taal. Zonder
      model geeft het scherm een brongebonden handmatige werkkaart, zodat het
      team zelf verder kan zonder een nagebootste coachstem.
   2. METHODEADVIES. Welke methoden passen bij deze soort en deze ambitie. Dat is
      PUUR REKENWERK uit het kader (server/kern/livinglab/kader.js) en heeft
      helemaal geen AI nodig; het is dezelfde tabel waarmee de poort straks
      rekent. Vandaar dat dit altijd werkt en altijd klopt.
   3. EEN CONCLUSIE VOORSTELLEN. Alleen met een model kan de coach tekst
      voorstellen. De AI-vrije route bewaart niets: zij opent een werkkaart om
      de bewering en bewijsdragers zelf vast te leggen.

   Afgesplitst uit ./livinglab-studie.js, dat daarmee onder de 10 KB blijft. */
(function () {
  'use strict';
  var api, KADER, esc, meld;

  function init(o) { api = o.api; KADER = o.kader; esc = o.esc; meld = o.meld; }

  function blok(s) {
    return '<div class="kaart"><div class="sec">Onderzoekscoach</div>' +
      '<div class="rij"><input class="veld" data-cvraag placeholder="Vraag de coach mee te denken" maxlength="400">' +
        '<button class="knop stil" data-coach type="button">Vraag</button></div>' +
      '<div class="ai" data-cuit hidden></div>' +

      '<div class="sec ds-labruimte">Welke methode past hierbij?</div>' +
      '<div class="rij">' +
        '<select class="veld" data-cambitie aria-label="Hoe sterk wilt u het maken?">' +
          KADER.bewijs.map(function (b) {
            return '<option value="' + esc(b.graad) + '"' + (b.graad === 'indicatie' ? ' selected' : '') + '>' +
              esc(b.naam) + '</option>';
          }).join('') + '</select>' +
        '<button class="knop stil" data-cmethoden type="button">Toon passende methoden</button></div>' +
      '<div class="leeg" data-cmuit></div>' +

      (s.stap === 'resultaten' || s.stap === 'besluit'
        ? '<div class="sec ds-labruimte">Conclusie handmatig opstellen</div>' +
          '<div class="rij"><input class="veld" data-cctekst placeholder="Waar moet hij naar kijken?" maxlength="300">' +
            '<button class="knop stil" data-cconc type="button">Open werkkaart</button></div>' +
          '<div class="leeg">Een bewijsgraad eraan hangen blijft mensenwerk. Zonder model wordt geen voorstel als conclusie opgeslagen.</div>' +
          '<div class="ai" data-cconcuit hidden></div>'
        : '') +
      '</div>';
  }

  function bind(el, s, doe) {
    var q = function (x) { return el.querySelector(x); };

    q('[data-coach]').addEventListener('click', function () {
      var v = q('[data-cvraag]').value.trim(); if (!v) return;
      q('[data-cuit]').hidden = false;
      q('[data-cuit]').textContent = 'Werkkaart ophalen...';
      api('coach', { id: s.id, vraag: v })
        .then(function (r) {
          q('[data-cuit]').textContent = (r.ai === false
            ? 'AI-vrije werkkaart · bron: ' + (r.bron || 'dossier') + '. '
            : '') + r.antwoord;
        })
        .catch(function (e) { q('[data-cuit]').textContent = e.message; });
    });

    q('[data-cmethoden]').addEventListener('click', function () {
      api('coach/methoden', { soort: s.soort, ambitie: q('[data-cambitie]').value })
        .then(function (r) {
          q('[data-cmuit]').innerHTML =
            '<b>Kan dit dragen:</b> ' + (r.passend.length
              ? r.passend.map(function (m) { return esc(m.naam) + ' (min. ' + m.minN + ')'; }).join(', ')
              : 'geen enkele methode') +
            (r.teLicht.length ? '<br><b>Te licht hiervoor:</b> ' +
              r.teLicht.map(function (m) { return esc(m.naam); }).join(', ') : '') +
            '<br>' + esc(r.let);
        }).catch(function (e) { q('[data-cmuit]').textContent = e.message; });
    });

    if (q('[data-cconc]')) q('[data-cconc]').addEventListener('click', function () {
      var uit = q('[data-cconcuit]');
      uit.hidden = false; uit.textContent = 'Werkkaart ophalen...';
      api('coach/conclusie', { id: s.id, vraag: q('[data-cctekst]').value }).then(function (r) {
        if (r.ai === false || r.handmatig) {
          uit.textContent = 'AI-vrije werkkaart · bron: ' + (r.bron || 'dossier') + '. ' + r.antwoord;
          return;
        }
        doe(Promise.resolve(r));
      }).catch(function (e) { uit.textContent = e.message; });
    });
  }

  window.LivingLabCoach = { init: init, blok: blok, bind: bind };
})();
