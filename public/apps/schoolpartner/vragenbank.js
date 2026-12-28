/* RTG School Partner: de eigen vragenbank van deze klas. */
window.SPart = window.SPart || {};
window.SPart.vragenbank = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var vak = q('vbVak');
  if (!vak || vak.dataset.klas === P.klasCode()) return;
  var klas = vak.dataset.klas = P.klasCode(), bewerk = null, lijst = [];
  var zelfde = function () { return vak.dataset.klas === klas; };
  var regels = function (id) { return q(id).value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };

  function doelkeuze(id, label) {
    return '<label class="stil ds-schoolveld">' + label + '<select class="veld" id="' + id + '"><option value="">Kies het leerdoel</option>' + vak.doelen + '</select></label>';
  }
  function kader() {
    vak.innerHTML =
      '<div class="kop" id="vbKop">Nieuwe vraag</div>' + doelkeuze('vbDoel', 'Leerdoel') +
      '<label class="stil ds-schoolveld">Vraag<textarea class="veld" id="vbVraag" rows="3" maxlength="1000"></textarea></label>' +
      '<label class="stil ds-schoolveld">Keuzes, elk op een eigen regel. Leeg betekent: de leerling typt het antwoord.<textarea class="veld" id="vbOpties" rows="4"></textarea></label>' +
      '<label class="stil ds-schoolveld">Goede antwoord<input class="veld" id="vbGoed" maxlength="200"></label>' +
      '<label class="stil ds-schoolveld">Ook goed bij een getypt antwoord, elk op een eigen regel. Hoofdletters tellen niet.<textarea class="veld" id="vbOok" rows="2"></textarea></label>' +
      '<div class="rij h-mt50"><button class="knop p" id="vbBewaar" type="button">Bewaar de vraag</button>' +
      '<button class="knop" id="vbLeeg" type="button">Maak leeg</button></div>' +
      '<div class="kop h-mt50">Vragen uit een ander systeem</div>' +
      '<label class="ds-schoolveld">Toetsvragen als QTI of Moodle XML<input class="veld" type="file" id="vbBestand" accept=".zip,.imscc,.xml"></label><div id="vbUit" role="status"></div>' +
      '<div class="kop h-mt50">In de vragenbank</div><div id="vbLijst"></div>';
    q('vbBewaar').addEventListener('click', bewaar);
    q('vbLeeg').addEventListener('click', leeg);
    q('vbBestand').addEventListener('change', kies);
    laad();
  }
  function leeg() {
    bewerk = null; q('vbKop').textContent = 'Nieuwe vraag';
    ['vbVraag', 'vbOpties', 'vbGoed', 'vbOok'].forEach(function (id) { q(id).value = ''; });
  }
  function bewaar() {
    var knop = q('vbBewaar'); knop.disabled = true;
    kl('/school/vraag/bewaar', { vraagId: bewerk || undefined, vragen: [{ doel: q('vbDoel').value, vraag: q('vbVraag').value,
      opties: regels('vbOpties'), antwoord: q('vbGoed').value.trim(), ook: regels('vbOok') }] }).then(function (r) {
      if (!zelfde()) return;
      knop.disabled = false;
      if (r.body.error) return meld(r.body.error);
      leeg(); meld(r.body.bewaard ? 'De vraag staat in de vragenbank.' : 'Deze vraag stond er al.'); laad();
    }, function () { knop.disabled = false; meld('Bewaren lukte niet. Probeer het opnieuw.'); });
  }

  function laad() {
    kl('/school/vraag/lijst').then(function (r) {
      if (!zelfde()) return;
      if (r.body.error) { q('vbLijst').innerHTML = '<p class="stil">' + esc(r.body.error) + '</p>'; return; }
      lijst = r.body.vragen;
      var per = {};
      lijst.forEach(function (v) { (per[v.doelNaam] = per[v.doelNaam] || []).push(v); });
      q('vbLijst').innerHTML = Object.keys(per).map(function (naam) {
        return '<details class="h-my40"><summary>' + esc(naam) + ' <span class="stil">' + per[naam].length + (per[naam].length === 1 ? ' vraag' : ' vragen') + '</span></summary>' +
          per[naam].map(function (v) {
            return '<div class="item"><span><span class="ds-schooltekst">' + esc(v.vraag) + '</span><br><span class="stil">Goed: ' + esc([v.antwoord].concat(v.ook).join(' of ')) +
              (v.opties ? '. Keuzes: ' + esc(v.opties.join(', ')) : '') + (v.gebruik ? '. Van ' + esc(v.gebruik.houder) : '') + (v.dicht ? '. ' + esc(v.dicht) : '') + '</span></span>' +
              '<span><button class="knop" type="button" data-vbzet="' + esc(v.id) + '">Wijzig</button> <button class="knop" type="button" data-vbweg="' + esc(v.id) + '">Verwijder</button></span></div>';
          }).join('') + '</details>';
      }).join('') || '<p class="stil">Nog geen eigen vragen.</p>';
      q('vbLijst').querySelectorAll('[data-vbzet]').forEach(function (b) { b.addEventListener('click', function () { open(b.dataset.vbzet); }); });
      q('vbLijst').querySelectorAll('[data-vbweg]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!window.confirm('Deze vraag uit de vragenbank verwijderen? Een toets die al klaarstaat, houdt hem.')) return;
          kl('/school/vraag/weg', { vraagId: b.dataset.vbweg }).then(function (r2) {
            if (r2.body.error) return meld(r2.body.error);
            if (bewerk === b.dataset.vbweg) leeg();
            meld('De vraag is verwijderd.'); laad();
          });
        });
      });
    });
  }
  function open(id) {
    var v = lijst.filter(function (x) { return x.id === id; })[0]; if (!v) return;
    bewerk = id; q('vbKop').textContent = 'Vraag wijzigen';
    q('vbDoel').value = v.doel; q('vbVraag').value = v.vraag; q('vbOpties').value = (v.opties || []).join('\n');
    q('vbGoed').value = v.antwoord; q('vbOok').value = v.ook.join('\n'); q('vbVraag').focus();
  }

  async function kies() {
    var f = q('vbBestand').files[0]; if (!f) return;
    q('vbUit').innerHTML = '<p class="stil">Bezig met lezen.</p>';
    try {
      if (/\.xml$/i.test(f.name) && f.size > 4 * 1024 * 1024) throw new Error('Dit bestand is groter dan 4 MB. Voer het in delen in.');
      var los = /\.xml$/i.test(f.name) ? new Blob([f], { type: 'text/xml' }) : await P.invoerPakket.licht(f);
      var r = await kl('/school/vraag/lees', { dataUrl: await P.invoerPakket.dataUrl(los) });
      if (!zelfde()) return;
      if (r.body.error) throw new Error(r.body.error);
      voorstel(r.body);
    } catch (e) { if (zelfde()) q('vbUit').innerHTML = '<p class="stil">' + esc(e.message) + '</p>'; }
    if (zelfde()) q('vbBestand').value = '';
  }
  function voorstel(d) {
    var over = d.nietMee.length ? '<div class="kop h-mt50">Komt niet mee</div>' + d.nietMee.map(function (x) { return '<div class="stil">' + esc(x.wat) + ': ' + x.aantal + '</div>'; }).join('') : '';
    if (!d.vragen.length) { q('vbUit').innerHTML = '<p class="stil">Geen van deze vragen kunnen wij overnemen.</p>' + over; return; }
    q('vbUit').innerHTML = '<p class="stil">' + esc(d.uitleg) + '</p>' + d.vragen.map(function (v, i) {
      return '<div class="item"><label><input type="checkbox" data-vbmee="' + i + '" checked> <span class="ds-schooltekst">' + esc(v.vraag) + '</span><br><span class="stil">Goed: ' +
        esc([v.antwoord].concat(v.ook).join(' of ')) + (v.opties ? '. Keuzes: ' + esc(v.opties.join(', ')) : '') + '</span></label></div>';
    }).join('') + over +
      '<div class="kop h-mt50">Waar horen de gekozen vragen bij?</div>' + doelkeuze('vbInDoel', 'Leerdoel') +
      '<p class="stil">Horen ze bij verschillende leerdoelen, neem ze dan in delen over.</p><div class="kop h-mt50">Van wie zijn deze vragen?</div>' +
      '<div class="rij"><select class="veld" id="vbGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Kies het gebruiksrecht</option>' +
      '<option value="eigen-werk">Eigen werk</option><option value="open-licentie">Open licentie</option><option value="licentie">Licentie van de school</option></select>' +
      '<input class="veld" id="vbHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
      '<label class="stil">Mag tot en met <input class="veld" id="vbTot" type="date"></label></div>' +
      '<div class="rij h-mt50"><button class="knop p" id="vbNeem" type="button">Zet in de vragenbank</button><button class="knop" id="vbStop" type="button">Klaar met dit bestand</button></div>';
    q('vbStop').addEventListener('click', function () { q('vbUit').innerHTML = ''; });
    q('vbNeem').addEventListener('click', function () {
      var vink = Array.prototype.slice.call(vak.querySelectorAll('[data-vbmee]:checked:not(:disabled)')), doel = q('vbInDoel').value;
      if (!vink.length) return meld('Kies minstens een vraag.');
      if (!doel) return meld('Kies eerst het leerdoel.');
      if (!q('vbGrond').value) return meld('Kies eerst het gebruiksrecht.');
      var knop = q('vbNeem'); knop.disabled = true;
      kl('/school/vraag/bewaar', { ingevoerd: true, gebruik: { grond: q('vbGrond').value, houder: q('vbHouder').value.trim(), tot: q('vbTot').value },
        vragen: vink.map(function (b) { return Object.assign({ doel: doel }, d.vragen[Number(b.dataset.vbmee)]); }) }).then(function (r) {
        if (!zelfde()) return;
        knop.disabled = false;
        if (r.body.error) return meld(r.body.error);
        // wat al in de bank staat, gaat uit; de rest kan bij een ander leerdoel
        vak.querySelectorAll('[data-vbmee]').forEach(function (b) { if (vink.indexOf(b) >= 0) b.disabled = true; else if (!b.disabled) b.checked = true; });
        meld(r.body.bewaard + (r.body.bewaard === 1 ? ' vraag staat' : ' vragen staan') + ' in de vragenbank.' + (r.body.alAanwezig ? ' Er stonden er al ' + r.body.alAanwezig + '.' : '')); laad();
      }, function () { knop.disabled = false; meld('Overnemen lukte niet. Probeer het opnieuw.'); });
    });
  }

  kl('/school/toets/bibliotheek').then(function (r) {
    if (!zelfde()) return;
    if (r.body.error) { vak.textContent = r.body.error; return; }
    vak.doelen = r.body.groepen.map(function (g) { return { naam: 'Groep ' + g.groep, doelen: g.doelen }; })
      .concat(r.body.fasen.map(function (f) { return { naam: f.trapNaam + ', ' + f.naam, doelen: f.doelen }; }))
      .map(function (b) {
        return '<optgroup label="' + esc(b.naam) + '">' + b.doelen.filter(function (d) { return d.oefenbaar; }).map(function (d) {
          return '<option value="' + esc(d.id) + '">' + esc(d.naam) + ' (' + esc(d.vak) + ')</option>';
        }).join('') + '</optgroup>';
      }).join('');
    kader();
  });
};
