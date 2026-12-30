/* RTG School Partner: een inzending lezen en beoordelen. Hoort bij
   ./opdrachten.js, dat de lijst tekent en dit vak opent.

   TEGEN houdt per opdracht bij welke feedback van klasgenoten u tegenhoudt; die
   keuze gaat pas mee als u de gelezen feedback doorgeeft. */
window.SPart = window.SPart || {};
window.SPart.opdrachtwerk = function (oid, wid, TEGEN, klaar) {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  kl('/school/opdracht/inzending', { opdrachtId: oid, inzendingId: wid }).then(function (r) {
    var vak = document.querySelector('[data-werkvak="' + oid + '"]');
    if (r.body.error || !vak) return meld(r.body.error);
    var w = r.body.inzending, b = w.beoordeling || { scores: {}, feedback: '' };
    TEGEN[oid] = TEGEN[oid] || [];
    r.body.feedback.forEach(function (f) { if (f.weg && TEGEN[oid].indexOf(f.id) < 0) TEGEN[oid].push(f.id); });
    /* Alleen een bijlage die er nog is, krijgt knoppen; anders staat er waarom niet. */
    function bijlagen(rij) {
      return rij.map(function (x, i) {
        var naam = ({ pdf: 'Pdf ', geluid: 'Geluid ', video: 'Video ' }[x.soort] || 'Foto ') + (i + 1);
        if (x.weg) return '<p class="stil">' + naam + ': ' + esc(x.weg) + '</p>';
        return '<div class="rij ds-inhoud-mt50"><span>' + naam + '</span><button class="knop" type="button" data-bijlees="' + esc(x.id) + '">' + ({ pdf: 'Download', geluid: 'Luister' }[x.soort] || 'Bekijk') + '</button>' +
          '<button class="knop" type="button" data-bijwis="' + esc(x.id) + '">Haal weg</button></div><div data-bijplek="' + esc(x.id) + '"></div>' + (x.over ? '<p class="stil">' + esc(x.over) + '</p>' : '');
      }).join('');
    }
    vak.innerHTML = '<div class="kaart ds-inhoud-mt50"><div class="kop">' + esc(w.naam) + '</div>' +
      '<div class="ds-schooltekst">' + esc(w.werk[w.werk.length - 1].tekst) + '</div>' + bijlagen(w.werk[w.werk.length - 1].bijlagen) +
      (w.werk.length > 1 ? '<details><summary class="stil">Eerdere versies</summary>' + w.werk.slice(0, -1).map(function (x, i) {
        return '<p class="stil">Versie ' + (i + 1) + '</p><div class="ds-schooltekst">' + esc(x.tekst) + '</div>' + bijlagen(x.bijlagen);
      }).join('') + '</details>' : '') +
      r.body.rubric.map(function (c) {
        return '<label class="item"><span>' + esc(c.naam) + '</span><select class="veld" data-crit="' + c.id + '"><option value="">Kies</option>' +
          c.niveaus.map(function (n, i) {
            return '<option value="' + i + '"' + (b.scores[c.id] === i ? ' selected' : '') + '>' + esc(n.naam) + ' (' + n.punten + ')</option>';
          }).join('') + '</select></label>';
      }).join('') +
      '<textarea class="ds-schoolschrijf veld ds-inhoud-mt50" id="opdFeedback" rows="3" maxlength="2000" placeholder="Feedback" aria-label="Feedback">' +
        esc(b.feedback || (w.stand === 'terug' && r.body.inzending.terug ? r.body.inzending.terug.feedback : '')) + '</textarea>' +
      P.gesproken.vak(w, bijlagen) +
      '<div class="rij ds-inhoud-mt50"><input class="veld ds-inhoud-kolom9" id="opdCijfer" type="number" min="1" max="10" step="0.1" placeholder="Cijfer" aria-label="Cijfer" value="' + (b.cijfer || '') + '">' +
      '<span class="stil" id="opdVoorstel"></span>' +
      (w.stand === 'terug' ? '<span class="tag">wacht op een nieuwe versie</span>'
        : '<button class="knop p" id="opdOordeel" type="button">' + (w.beoordeling ? 'Stel het oordeel bij' : 'Leg het oordeel vast') + '</button>' +
          (w.beoordeling ? '' : '<button class="knop" id="opdTerug" type="button">Stuur terug voor een nieuwe versie</button>')) + '</div>' +
      r.body.feedback.map(function (f) {
        return '<div class="item ds-inhoud-boven"><span><b>Klasgenoot' + (f.van ? ' (' + esc(f.van) + ')' : '') + '</b><br>Sterk: ' + esc(f.sterk) + '<br>Tip: ' + esc(f.tip) + '</span>' +
          '<label class="stil"><input type="checkbox" data-tegen="' + esc(f.id) + '"' + (TEGEN[oid].indexOf(f.id) >= 0 ? ' checked' : '') + '> tegenhouden</label></div>';
      }).join('') + '</div>';

    bindKijk(vak); bindWis(vak);
    P.gesproken.bind(vak, oid, wid, bijlagen, function (plek) { bindKijk(plek); bindWis(plek); });
    function bindKijk(deel) { deel.querySelectorAll('[data-bijlees]').forEach(function (k) {
      k.addEventListener('click', function () {
        var plek = k.parentNode.nextElementSibling;
        if (plek.firstChild) { plek.textContent = ''; return; }
        kl('/school/opdracht/bijlage/lees', { opdrachtId: oid, bijlageId: k.dataset.bijlees }).then(function (r2) {
          if (r2.body.error) return meld(r2.body.error);
          window.toonSchoolbijlage(r2.body, plek);
        });
      });
    }); }
    function bindWis(deel) { deel.querySelectorAll('[data-bijwis]').forEach(function (k) {
      k.addEventListener('click', function () {
        if (!window.confirm(k.closest('[data-gesproken]') ? 'Deze opname voorgoed weghalen?' : 'Deze bijlage voorgoed weghalen? De leerling ziet dat u dat deed.')) return;
        kl('/school/opdracht/bijlage/wis', { opdrachtId: oid, bijlageId: k.dataset.bijwis }).then(function (r2) {
          if (r2.body.error) return meld(r2.body.error);
          meld('De bijlage is weg.');
          // alleen deze regel; wat u al aan feedback typte, blijft staan
          var rij = k.parentNode; rij.nextElementSibling.textContent = '';
          rij.querySelectorAll('button').forEach(function (x) { x.remove(); });
          rij.firstChild.textContent += ': weggehaald door de leraar';
        });
      });
    }); }

    function scores() {
      var uit = {};
      vak.querySelectorAll('[data-crit]').forEach(function (s) { if (s.value !== '') uit[s.dataset.crit] = Number(s.value); });
      return uit;
    }
    /* Zelfde som als kern/rubric.js, alleen om te laten zien; wat telt is
       het cijfer dat u zelf laat staan. */
    function reken() {
      var s = scores(), punten = 0, max = 0;
      if (!r.body.rubric.length || Object.keys(s).length < r.body.rubric.length) { q('opdVoorstel').textContent = ''; return; }
      r.body.rubric.forEach(function (c) {
        punten += c.niveaus[s[c.id]].punten;
        max += Math.max.apply(null, c.niveaus.map(function (n) { return n.punten; }));
      });
      q('opdVoorstel').textContent = 'De rubric stelt ' + Math.round((1 + 9 * punten / max) * 10) / 10 + ' voor';
    }
    vak.querySelectorAll('[data-crit]').forEach(function (s) { s.addEventListener('change', reken); });
    reken();
    vak.querySelectorAll('[data-tegen]').forEach(function (c) {
      c.addEventListener('change', function () {
        TEGEN[oid] = TEGEN[oid].filter(function (x) { return x !== c.dataset.tegen; });
        if (c.checked) TEGEN[oid].push(c.dataset.tegen);
      });
    });
    function stuur(terug) {
      kl('/school/opdracht/beoordeel', { opdrachtId: oid, inzendingId: wid, scores: scores(),
        feedback: q('opdFeedback').value, cijfer: q('opdCijfer').value, terug: terug }).then(function (r2) {
        if (r2.body.error) return meld(r2.body.error);
        meld(terug ? 'Teruggestuurd met uw uitleg.' : r2.body.cijfer ? 'Cijfer ' + r2.body.cijfer + ' staat in het boek.' : 'De feedback staat bij de leerling.');
        klaar();
      });
    }
    if (q('opdOordeel')) q('opdOordeel').addEventListener('click', function () { stuur(false); });
    if (q('opdTerug')) q('opdTerug').addEventListener('click', function () { stuur(true); });
  });
};
