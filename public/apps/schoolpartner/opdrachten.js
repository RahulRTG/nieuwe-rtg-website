/* RTG School Partner: inleveropdrachten.

   Klaarzetten met een rubric die de leerling vooraf ziet, beoordelen,
   terugsturen voor een nieuwe versie, uitstel voor een leerling, en feedback
   van klasgenoten die eerst langs u gaat.

   Het cijfer dat hier staat is een voorstel uit de rubric; pas uw tik zet het
   in het boek. Bij anoniem beoordelen stuurt de server geen naam mee, dus dit
   scherm kan hem ook niet per ongeluk tonen.

   Zelfde SPart-patroon; app.js roept SPart.opdrachten() aan. */
window.SPart = window.SPart || {};
window.SPart.opdrachten = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var KINDEREN = [], OPEN = null, TEGEN = {};
  if (!q('opdVorm')) return;
  function lees(oid, wid) { P.opdrachtwerk(oid, wid, TEGEN, function () { OPEN = null; P.werkbank(); }); }

  /* De rubric als tekst: een criterium per regel, "naam | niveau=punten,
     niveau=punten". Sneller te typen dan twintig vakjes. */
  function naarTekst(rubric) {
    return rubric.map(function (c) {
      return c.naam + ' | ' + c.niveaus.map(function (n) { return n.naam.replace(/,/g, '') + '=' + n.punten; }).join(', ');
    }).join('\n');
  }
  function naarRubric(tekst) {
    return tekst.split('\n').filter(function (r) { return r.trim(); }).map(function (r) {
      var ix = r.lastIndexOf('|');
      return { naam: (ix < 0 ? r : r.slice(0, ix)).trim(), niveaus: ix < 0 ? [] : r.slice(ix + 1).split(',').map(function (n) {
        var i = n.lastIndexOf('=');
        return { naam: (i < 0 ? n : n.slice(0, i)).trim(), punten: i < 0 ? NaN : Number(n.slice(i + 1)) };
      }) };
    });
  }

  function vorm() {
    q('opdVorm').innerHTML =
      '<input class="veld h-mb50" id="opdTitel" maxlength="80" placeholder="Titel" aria-label="Titel van de opdracht">' +
      '<textarea class="ds-schoolschrijf veld h-mb50" id="opdUitleg" rows="4" maxlength="4000" placeholder="Wat moet de leerling doen?" aria-label="Uitleg"></textarea>' +
      '<div class="rij">' +
      '<input class="veld" id="opdVak" maxlength="40" placeholder="Vak" aria-label="Vak">' +
      '<input class="veld" id="opdDoel" maxlength="80" placeholder="Leerdoel (mag leeg)" aria-label="Leerdoel uit de leerlijn">' +
      '<label class="stil">Inleverdag <input class="veld" id="opdDag" type="date"></label>' +
      '<label class="stil">Weging <input class="veld" id="opdWeging" type="number" min="1" max="10" value="1"></label></div>' +
      '<div class="rij h-mt50"><label class="stil"><input type="checkbox" id="opdAnoniem"> Anoniem beoordelen</label>' +
      '<button class="knop" id="opdConcept" type="button">Begin met een voorbeeldrubric</button></div>' +
      '<textarea class="ds-schoolschrijf veld h-mt50" id="opdRubric" rows="4" maxlength="12000" placeholder="Rubric (mag leeg). Een criterium per regel: De bron klopt | nee=0, deels=1, ja=2" aria-label="Rubric"></textarea>' +
      '<details class="h-mt50"><summary class="stil">In groepen laten werken</summary>' +
      '<p class="stil">Geef leerlingen in dezelfde groep hetzelfde nummer. Leeg is alleen.</p>' +
      KINDEREN.map(function (l) {
        return '<label class="item"><span>' + esc(l.naam) + '</span><input class="veld h-kolom9" type="number" min="1" max="20" data-groep="' + esc(l.sleutel) + '"></label>';
      }).join('') + '</details>' +
      '<div class="rij h-mt50"><button class="knop p" id="opdMaak" type="button">Zet de opdracht klaar</button></div>';
    q('opdConcept').addEventListener('click', function () {
      kl('/school/opdracht/rubric-concept', { doel: q('opdDoel').value.trim() }).then(function (r) {
        if (r.body.error) return meld(r.body.error);
        q('opdRubric').value = naarTekst(r.body.rubric); meld(r.body.uitleg);
      });
    });
    q('opdMaak').addEventListener('click', function () {
      var groepen = {};
      document.querySelectorAll('[data-groep]').forEach(function (v) {
        if (v.value) (groepen[v.value] = groepen[v.value] || []).push(v.dataset.groep);
      });
      kl('/school/opdracht/maak', { titel: q('opdTitel').value, uitleg: q('opdUitleg').value, vak: q('opdVak').value,
        doel: q('opdDoel').value.trim(), deadline: q('opdDag').value, weging: Number(q('opdWeging').value) || 1,
        anoniem: q('opdAnoniem').checked, rubric: naarRubric(q('opdRubric').value),
        groepen: Object.keys(groepen).map(function (n) { return groepen[n]; }) })
        .then(function (r) {
          if (r.body.error) return meld(r.body.error);
          meld('De opdracht staat klaar.'); vorm(); lijst();
        });
    });
  }

  var STAND = { ingeleverd: 'na te kijken', terug: 'teruggestuurd', beoordeeld: 'beoordeeld' };

  function lijst() {
    kl('/school/opdracht/lijst').then(function (r) {
      if (r.body.error) return meld(r.body.error);
      q('opdLijst').innerHTML = (r.body.opdrachten || []).map(function (o) {
        return '<div class="s-1s5ggrl"><div class="rij"><b>' + esc(o.titel) + '</b>' +
          (o.deadline ? '<span class="tag">voor ' + esc(o.deadline) + '</span>' : '') +
          (o.status === 'open' ? '<button class="knop" data-osluit="' + esc(o.id) + '">Sluit</button>' : '<span class="tag">gesloten</span>') +
          (o.peer ? '<span class="tag">feedback ' + o.peer.gegeven + ' van ' + o.peer.totaal + '</span>' +
              '<button class="knop" data-ovrij="' + esc(o.id) + '">Geef gelezen feedback door</button>'
            : '<button class="knop" data-overdeel="' + esc(o.id) + '">Laat klasgenoten lezen</button>') + '</div>' +
          o.inzendingen.map(function (w) {
            return '<div class="item"><span>' + esc(w.naam) + ' <span class="stil">' + STAND[w.stand] +
              (w.versies > 1 ? ' · versie ' + w.versies : '') + (w.naDeadline ? ' · na de inleverdag' : '') +
              (w.cijfer ? ' · ' + w.cijfer : '') + '</span></span>' +
              '<button class="knop" data-owerk="' + esc(o.id) + '|' + esc(w.id) + '">Lees</button></div>';
          }).join('') +
          '<p class="stil">' + (o.nogNiet ? o.nogNiet + ' nog niet ingeleverd' + (o.nogNietNamen ? ': ' + o.nogNietNamen.map(esc).join(', ') : '') : 'Alles is binnen') + '.</p>' +
          (o.nogNiet || o.status === 'open' ? '<div class="rij"><select class="veld" data-uitwie="' + esc(o.id) + '" aria-label="Uitstel voor">' +
            KINDEREN.map(function (l) { return '<option value="' + esc(l.sleutel) + '">' + esc(l.naam) + '</option>'; }).join('') +
            '</select><input class="veld" type="date" data-uitdag="' + esc(o.id) + '" aria-label="Nieuwe inleverdag">' +
            '<button class="knop" data-uitstel="' + esc(o.id) + '">Geef uitstel</button></div>' : '') +
          '<div data-werkvak="' + esc(o.id) + '"></div></div>';
      }).join('') || '<p class="stil">Nog geen opdrachten.</p>';
      bind();
      if (OPEN) lees(OPEN[0], OPEN[1]);
    });
  }

  function klik(attr, doe) {
    document.querySelectorAll('[data-' + attr + ']').forEach(function (b) {
      b.addEventListener('click', function () { doe(b.getAttribute('data-' + attr)); });
    });
  }
  function daarna(r, tekst) { meld(r.body.error || tekst || r.body.uitleg); if (!r.body.error) lijst(); }

  function bind() {
    klik('owerk', function (x) { OPEN = x.split('|'); lees(OPEN[0], OPEN[1]); });
    klik('osluit', function (id) {
      if (window.confirm('De opdracht sluiten? Alleen wie uitstel heeft, kan daarna nog inleveren.'))
        kl('/school/opdracht/sluit', { opdrachtId: id }).then(function (r) { daarna(r, 'De opdracht is gesloten.'); });
    });
    klik('overdeel', function (id) { kl('/school/opdracht/peer-verdeel', { opdrachtId: id, aantal: 1 }).then(function (r) { daarna(r); }); });
    klik('ovrij', function (id) {
      if (!window.confirm('Hebt u de feedback bij elke inzending gelezen? Wat u hebt aangevinkt als tegenhouden, gaat niet door.')) return;
      kl('/school/opdracht/peer-vrijgeven', { opdrachtId: id, gelezen: true, weg: TEGEN[id] || [] })
        .then(function (r) { daarna(r, r.body.doorgegeven + ' keer feedback doorgegeven, ' + r.body.tegengehouden + ' tegengehouden.'); });
    });
    klik('uitstel', function (id) {
      kl('/school/opdracht/uitstel', { opdrachtId: id, leerling: document.querySelector('[data-uitwie="' + id + '"]').value,
        deadline: document.querySelector('[data-uitdag="' + id + '"]').value }).then(function (r) { daarna(r); });
    });
  }

  kl('/school/klas').then(function (r) {
    if (r.body.error) return;
    KINDEREN = r.body.leerlingen || [];
    /* De werkbank herlaadt na elke handeling; een half ingevuld formulier mag
       daar niet van verdwijnen. */
    if (!q('opdTitel') || q('opdVorm').dataset.klas !== r.body.code) { vorm(); q('opdVorm').dataset.klas = r.body.code; }
    lijst();
  });
};
