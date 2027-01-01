/* RTG School Partner: bestaand lesmateriaal invoeren. Een bestand wordt eerst
   een voorstel; pas als u zegt van wie het is, komt het als concept in de klas.

   Zelfde SPart-patroon; app.js roept SPart.invoer() aan. */
window.SPart = window.SPart || {};
window.SPart.invoer = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var vak = q('invVak');
  // een andere klas: dan hoort een oud voorstel hier niet meer te staan
  if (!vak || vak.dataset.klas === P.klasCode()) return;
  vak.dataset.klas = P.klasCode();

  function begin(tekst) {
    vak.innerHTML = '<label class="ds-schoolveld">Word, PowerPoint, pdf of cursusexport<input class="veld" type="file" id="invBestand" accept=".docx,.pptx,.pdf,.imscc,.zip"></label>' +
      '<div id="invUit" role="status">' + (tekst ? '<p class="stil">' + esc(tekst) + '</p>' : '') + '</div>';
    q('invBestand').addEventListener('change', kies);
  }
  async function kies() {
    var f = q('invBestand').files[0], klas = vak.dataset.klas; if (!f) return;
    q('invUit').innerHTML = '<p class="stil">Bezig met lezen.</p>';
    try {
      var r = await kl('/school/invoer/lees', { dataUrl: await P.invoerPakket.dataUrl(await ((await P.invoerPdf.is(f)) ? P.invoerPdf : P.invoerPakket).licht(f)), naam: f.name });
      if (vak.dataset.klas !== klas) return;
      if (r.body.error) throw new Error(r.body.error);
      toon(r.body);
    } catch (e) { if (vak.dataset.klas === klas) begin(e.message); }
  }

  /* Wat u hier verandert, staat meteen in het voorstel; bewaren gebeurt pas bij
     het overnemen. */
  function stukken(m, in_) {
    in_.innerHTML = m.stukken.map(function (s, j) {
      return '<div class="ds-inhoud-my50"><label class="ds-schoolveld">Kop<input class="veld" data-kop="' + j + '" maxlength="100" value="' + esc(s.titel) + '"></label>' +
        (s.soort === 'link' ? '<div class="stil ds-schooltekst">' + esc(s.url) + '</div>'
          : '<label class="ds-schoolveld">Tekst<textarea class="veld" data-tekst="' + j + '" maxlength="8000" rows="' + Math.min(14, 3 + Math.ceil(s.tekst.length / 70)) + '">' + esc(s.tekst) + '</textarea></label>') +
        '<button class="knop ds-inhoud-mt50" type="button" data-weg="' + j + '" aria-label="Haal weg: ' + esc(s.titel) + '">Haal dit stuk weg</button></div>';
    }).join('') || '<p class="stil">Deze module is nu leeg.</p>';
    in_.querySelectorAll('[data-kop]').forEach(function (e) { e.addEventListener('input', function () { m.stukken[e.dataset.kop].titel = e.value; }); });
    in_.querySelectorAll('[data-tekst]').forEach(function (e) { e.addEventListener('input', function () { m.stukken[e.dataset.tekst].tekst = e.value; }); });
    in_.querySelectorAll('[data-weg]').forEach(function (e) { e.addEventListener('click', function () {
      var j = Number(e.dataset.weg); m.stukken.splice(j, 1); stukken(m, in_);
      var na = in_.querySelectorAll('[data-weg]'); if (na.length) na[Math.min(j, na.length - 1)].focus();
    }); });
  }

  function toon(d) {
    q('invUit').innerHTML = '<p class="stil">' + esc(d.soort) + '. ' + esc(d.uitleg) + '</p>' +
      d.modules.map(function (m, i) {
        return '<fieldset class="item"><legend class="stil">' + (d.modules.length > 1 ? 'Module ' + (i + 1) + ' van ' + d.modules.length : 'Module') + ', ' + m.stukken.length + (m.stukken.length === 1 ? ' stuk' : ' stukken') + '</legend>' +
          '<label class="ds-schoolkeuze"><input type="checkbox" data-invmee="' + i + '" checked> Neem deze module over</label>' +
          '<label class="ds-schoolveld">Titel<input class="veld" data-invtitel="' + i + '" maxlength="100" value="' + esc(m.titel) + '"></label>' +
          '<label class="ds-schoolveld">Leerdoel (mag leeg)<input class="veld" data-invdoel="' + i + '" maxlength="80"></label>' +
          '<details class="ds-schoolveld" data-invopen="' + i + '"><summary>Lees en verbeter de inhoud</summary><div></div></details></fieldset>';
      }).join('') +
      (d.nietMee.length ? '<div class="kop ds-inhoud-mt50">Komt niet mee</div>' + d.nietMee.map(function (x) {
        return '<div class="stil">' + esc(x.wat) + ': ' + x.aantal + (x.titels.length ? ' (' + esc(x.titels.join(', ')) + (x.aantal > x.titels.length ? ' en meer' : '') + ')' : '') + '</div>';
      }).join('') : '') +
      '<div class="kop ds-inhoud-mt50">Van wie is dit materiaal?</div>' +
      (d.rechten ? '<p class="stil">In het bestand staat: ' + esc(d.rechten) + '</p>' : '') +
      '<p class="stil">Een licentie om een boek te gebruiken is nog geen toestemming om de tekst over te nemen. Kijk dat na bij de uitgever. Er horen geen gegevens van leerlingen in lesstof.</p>' +
      '<div class="rij"><select class="veld" id="invGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Kies het gebruiksrecht</option>' +
      '<option value="eigen-werk">Eigen werk</option><option value="open-licentie">Open licentie</option><option value="licentie">Licentie van de school</option></select>' +
      '<input class="veld" id="invHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
      '<label class="stil">Mag tot en met <input class="veld" id="invTot" type="date"></label></div>' +
      '<div class="rij ds-inhoud-mt50"><button class="knop p" id="invNeem" type="button">Zet als concept in de klas</button>' +
      '<button class="knop" id="invStop" type="button">Neem niets over</button></div>';
    // pas opbouwen als u kijkt: een boek heeft honderden velden
    vak.querySelectorAll('[data-invopen]').forEach(function (det) {
      det.addEventListener('toggle', function () { if (det.open && !det.lastChild.firstChild) stukken(d.modules[det.dataset.invopen], det.lastChild); });
    });
    q('invStop').addEventListener('click', function () { begin(''); });
    q('invNeem').addEventListener('click', function () {
      var mee = d.modules.filter(function (m, i) {
        m.titel = vak.querySelector('[data-invtitel="' + i + '"]').value.trim();
        m.doel = vak.querySelector('[data-invdoel="' + i + '"]').value.trim();
        return vak.querySelector('[data-invmee="' + i + '"]').checked;
      });
      if (!mee.length) return meld('Kies minstens een module.');
      if (mee.some(function (m) { return !m.titel || !m.stukken.length; })) return meld('Elke module heeft een titel en minstens een stuk nodig.');
      if (mee.some(function (m) { return m.stukken.some(function (s) { return !s.titel.trim() || (s.soort !== 'link' && !s.tekst.trim()); }); })) return meld('Een stuk heeft een titel en tekst nodig. Haal een leeg stuk weg.');
      if (!q('invGrond').value) return meld('Kies eerst het gebruiksrecht.');
      var knop = q('invNeem'), klas = vak.dataset.klas; knop.disabled = true;
      kl('/school/invoer/neem', { modules: mee, gebruik: { grond: q('invGrond').value, houder: q('invHouder').value.trim(), tot: q('invTot').value } }).then(function (r) {
        if (vak.dataset.klas !== klas) return;
        if (r.body.error) { knop.disabled = false; return meld(r.body.error); }
        begin(r.body.uitleg); meld('Het lesmateriaal staat klaar als concept.');
        P.lesmodules();
      }, function () { knop.disabled = false; meld('Overnemen lukte niet. Probeer het opnieuw.'); });
    });
  }
  begin('');
};
