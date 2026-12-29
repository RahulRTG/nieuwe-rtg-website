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
    vak.innerHTML = '<label class="stil">Word-bestand of cursuspakket<br><input type="file" id="invBestand" accept=".docx,.imscc,.zip"></label>' +
      '<div id="invUit" role="status">' + (tekst ? '<p class="stil">' + esc(tekst) + '</p>' : '') + '</div>';
    q('invBestand').addEventListener('change', kies);
  }
  function url(blob) {
    return new Promise(function (ok, mis) {
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { mis(new Error('Dit bestand kan niet worden gelezen.')); };
      r.readAsDataURL(blob);
    });
  }
  async function kies() {
    var f = q('invBestand').files[0], klas = vak.dataset.klas; if (!f) return;
    q('invUit').innerHTML = '<p class="stil">Bezig met lezen.</p>';
    try {
      var r = await kl('/school/invoer/lees', { dataUrl: await url(await P.invoerPakket.licht(f)), naam: f.name });
      if (vak.dataset.klas !== klas) return;
      if (r.body.error) throw new Error(r.body.error);
      toon(r.body);
    } catch (e) { if (vak.dataset.klas === klas) begin(e.message); }
  }

  function toon(d) {
    q('invUit').innerHTML = '<p class="stil">' + esc(d.soort) + '. ' + esc(d.uitleg) + '</p>' +
      d.modules.map(function (m, i) {
        return '<div class="item"><label><input type="checkbox" data-invmee="' + i + '" checked> <b>' + esc(m.titel) + '</b> <span class="stil">' + m.stukken.length + (m.stukken.length === 1 ? ' stuk' : ' stukken') + '</span></label></div>' +
          '<details class="h-my40"><summary class="stil">Lees de inhoud</summary>' + m.stukken.map(function (s) {
            return '<div class="h-my40"><b>' + esc(s.titel) + '</b><div class="ds-schooltekst">' + esc(s.tekst || s.url) + '</div></div>';
          }).join('') + '</details>' +
          '<input class="veld h-mb50" data-invdoel="' + i + '" maxlength="80" placeholder="Leerdoel (mag leeg)" aria-label="Leerdoel van ' + esc(m.titel) + '">';
      }).join('') +
      (d.nietMee.length ? '<div class="kop h-mt50">Komt niet mee</div>' + d.nietMee.map(function (x) {
        return '<div class="stil">' + esc(x.wat) + ': ' + x.aantal + (x.titels.length ? ' (' + esc(x.titels.join(', ')) + (x.aantal > x.titels.length ? ' en meer' : '') + ')' : '') + '</div>';
      }).join('') : '') +
      '<div class="kop h-mt50">Van wie is dit materiaal?</div>' +
      (d.rechten ? '<p class="stil">In het bestand staat: ' + esc(d.rechten) + '</p>' : '') +
      '<p class="stil">Een licentie om een boek te gebruiken is nog geen toestemming om de tekst over te nemen. Kijk dat na bij de uitgever. Er horen geen gegevens van leerlingen in lesstof.</p>' +
      '<div class="rij"><select class="veld" id="invGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Kies het gebruiksrecht</option>' +
      '<option value="eigen-werk">Eigen werk</option><option value="open-licentie">Open licentie</option><option value="licentie">Licentie van de school</option></select>' +
      '<input class="veld" id="invHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
      '<label class="stil">Mag tot en met <input class="veld" id="invTot" type="date"></label></div>' +
      '<div class="rij h-mt50"><button class="knop p" id="invNeem" type="button">Zet als concept in de klas</button>' +
      '<button class="knop" id="invStop" type="button">Neem niets over</button></div>';
    q('invStop').addEventListener('click', function () { begin(''); });
    q('invNeem').addEventListener('click', function () {
      var mee = d.modules.filter(function (m, i) {
        m.doel = vak.querySelector('[data-invdoel="' + i + '"]').value.trim();
        return vak.querySelector('[data-invmee="' + i + '"]').checked;
      });
      if (!mee.length) return meld('Kies minstens een module.');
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
