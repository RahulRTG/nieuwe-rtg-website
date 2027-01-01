/* RTG School Partner: de vragenbank van deze klas. Vragen uit een bestand:
   vragenbank-invoer.js. De vragen van de hele school: vragenbank-school.js. */
window.SPart = window.SPart || {};
window.SPart.vragenbank = function () {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var q = function (id) { return document.getElementById(id); };
  var vak = q('vbVak');
  if (!vak || vak.dataset.klas === P.klasCode()) return;
  var klas = vak.dataset.klas = P.klasCode(), bewerk = null, van = null, lijst = [];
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
      '<div class="rij ds-inhoud-mt50"><button class="knop p" id="vbBewaar" type="button">Bewaar de vraag</button>' +
      '<button class="knop" id="vbLeeg" type="button">Maak leeg</button></div>' +
      '<div class="kop ds-inhoud-mt50">Vragen uit een ander systeem</div>' +
      '<label class="ds-schoolveld">Vraagbestand (QTI, Moodle)<input class="veld" type="file" id="vbBestand" accept=".zip,.imscc,.xml"></label><div class="kop ds-inhoud-mt50">Vragen laten voorbereiden</div><div id="vbAi"></div><div id="vbUit" role="status"></div>' +
      '<div class="kop ds-inhoud-mt50">In uw vragenbank</div><div id="vbLijst"></div><div id="vbSchool"></div>';
    q('vbBewaar').addEventListener('click', bewaar);
    q('vbLeeg').addEventListener('click', leeg);
    P.vragenInvoer({ vak: vak, zelfde: zelfde, doelkeuze: doelkeuze, laad: laad });
    laad();
  }
  function leeg() {
    bewerk = van = null; q('vbKop').textContent = 'Nieuwe vraag';
    ['vbVraag', 'vbOpties', 'vbGoed', 'vbOok'].forEach(function (id) { q(id).value = ''; });
  }
  function bewaar() {
    var knop = q('vbBewaar'); knop.disabled = true;
    kl('/school/vraag/bewaar', { vraagId: bewerk || undefined, overgenomenVan: van || undefined, vragen: [{ doel: q('vbDoel').value, vraag: q('vbVraag').value,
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
      var per = {}, deelt = r.body.heeftSchool;
      lijst.forEach(function (v) { (per[v.doelNaam] = per[v.doelNaam] || []).push(v); });
      q('vbLijst').innerHTML = Object.keys(per).map(function (naam) {
        return '<details class="ds-inhoud-my40"><summary>' + esc(naam) + ' <span class="stil">' + per[naam].length + (per[naam].length === 1 ? ' vraag' : ' vragen') + '</span></summary>' +
          (deelt && per[naam].length > 1 ? '<button class="knop ds-inhoud-mt50" type="button" data-vbdeel="' + esc(per[naam].map(function (v) { return v.id; }).join(' ')) + '">Deel deze ' + per[naam].length + ' met de school</button>' : '') +
          per[naam].map(function (v) { return regel(v, (deelt ? knop('deel', v.id, 'Deel met de school') : '') + knop('zet', v.id, 'Wijzig') + knop('weg', v.id, 'Verwijder')); }).join('') + '</details>';
      }).join('') || '<p class="stil">Nog geen eigen vragen.</p>';
      q('vbLijst').querySelectorAll('[data-vbzet]').forEach(function (b) { b.addEventListener('click', function () { open(b.dataset.vbzet); }); });
      q('vbLijst').querySelectorAll('[data-vbdeel]').forEach(function (b) { b.addEventListener('click', function () { deel(b.dataset.vbdeel.split(' '), true); }); });
      P.vragenSchool({ zelfde: zelfde, regel: regel, knop: knop, deel: deel, open: vul, weg: weg }, r.body);
      q('vbLijst').querySelectorAll('[data-vbweg]').forEach(function (b) { b.addEventListener('click', function () { weg(b.dataset.vbweg); }); });
    });
  }
  function knop(wat, id, tekst) { return '<button class="knop" type="button" data-vb' + wat + '="' + esc(id) + '">' + tekst + '</button> '; }
  function regel(v, knoppen) {
    return '<div class="item"><span><span class="ds-schooltekst">' + esc(v.vraag) + '</span><br><span class="stil">Goed: ' + esc([v.antwoord].concat(v.ook).join(' of ')) +
      (v.opties ? '. Keuzes: ' + esc(v.opties.join(', ')) : '') + (v.gebruik ? '. Van ' + esc(v.gebruik.houder) : '') + (v.ai ? '. Met AI voorbereid' : '') + (v.van ? '. Gedeeld door ' + esc(v.van) : '') + (v.dicht ? '. ' + esc(v.dicht) : '') +
      '</span></span><span class="rij">' + knoppen + '</span></div>';
  }
  function weg(id) {
    if (!window.confirm('Deze vraag uit de vragenbank verwijderen? Een toets die al klaarstaat, houdt hem.')) return;
    kl('/school/vraag/weg', { vraagId: id }).then(function (r) {
      if (r.body.error) return meld(r.body.error);
      if (bewerk === id) leeg();
      meld('De vraag is verwijderd.'); laad();
    });
  }
  function deel(ids, aan) {
    kl('/school/vraag/deel', { vraagIds: ids, gedeeld: aan }).then(function (r) {
      if (!zelfde()) return;
      if (r.body.error) return meld(r.body.error);
      var n = r.body.verplaatst;
      meld(n ? n + (n === 1 ? ' vraag staat' : ' vragen staan') + (aan ? ' nu in de vragenbank van de school.' : ' weer alleen in uw vragenbank.') : 'Daar stond precies dezelfde vraag al.'); laad();
    }, function () { meld('Dat lukte niet. Probeer het opnieuw.'); });
  }
  function open(id) {
    var v = lijst.filter(function (x) { return x.id === id; })[0]; if (v) vul(v, true);
  }
  // `zelf`: deze vraag wijzigen; anders wordt het een nieuwe in uw eigen vragenbank
  function vul(v, zelf) {
    bewerk = zelf ? v.id : null; van = zelf ? null : v.id; q('vbKop').textContent = zelf ? 'Vraag wijzigen' : 'Nieuwe vraag, overgenomen van een collega';
    q('vbDoel').value = v.doel; q('vbVraag').value = v.vraag; q('vbOpties').value = (v.opties || []).join('\n');
    q('vbGoed').value = v.antwoord; q('vbOok').value = v.ook.join('\n'); q('vbVraag').focus();
  }

  kl('/school/toets/bibliotheek').then(function (r) {
    if (!zelfde()) return;
    if (r.body.error) { vak.textContent = r.body.error; return; }
    var blokken = r.body.groepen.map(function (g) { return { naam: 'Groep ' + g.groep, doelen: g.doelen }; })
      .concat(r.body.fasen.map(function (f) { return { naam: f.trapNaam + ', ' + f.naam, doelen: f.doelen }; }));
    // een toetsvraag kan alleen bij een oefenbaar doel; een les bij elk doel
    function keuzes(alle) {
      return blokken.map(function (b) {
        return '<optgroup label="' + esc(b.naam) + '">' + b.doelen.filter(function (d) { return alle || d.oefenbaar; }).map(function (d) {
          return '<option value="' + esc(d.id) + '">' + esc(d.naam) + ' (' + esc(d.vak) + ')</option>';
        }).join('') + '</optgroup>';
      }).join('');
    }
    vak.doelen = keuzes(false); vak.alle = keuzes(true);
    kader();
  });
};
