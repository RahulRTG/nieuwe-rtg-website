/* RTG School Partner: toetsvragen uit een bestand. Hoort bij vragenbank.js. */
window.SPart = window.SPart || {};
window.SPart.vragenInvoer = function (d0) {
  var P = window.SPart, kl = P.kl, esc = P.esc, meld = P.meld;
  var vak = d0.vak, zelfde = d0.zelfde, doelkeuze = d0.doelkeuze, laad = d0.laad;
  var q = function (id) { return document.getElementById(id); };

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
    var over = d.nietMee.length ? '<div class="kop ds-inhoud-mt50">Komt niet mee</div>' + d.nietMee.map(function (x) { return '<div class="stil">' + esc(x.wat) + ': ' + x.aantal + '</div>'; }).join('') : '';
    if (!d.vragen.length) { q('vbUit').innerHTML = '<p class="stil">Geen van deze vragen kunnen wij overnemen.</p>' + over; return; }
    q('vbUit').innerHTML = '<p class="stil">' + esc(d.uitleg) + '</p>' + d.vragen.map(function (v, i) {
      return '<div class="item"><label><input type="checkbox" data-vbmee="' + i + '"' + (d.ai ? '' : ' checked') + '> <span class="ds-schooltekst">' + esc(v.vraag) + '</span><br><span class="stil">Goed: ' +
        esc([v.antwoord].concat(v.ook).join(' of ')) + (v.opties ? '. Keuzes: ' + esc(v.opties.join(', ')) : '') + '</span></label></div>';
    }).join('') + over +
      '<div class="kop ds-inhoud-mt50">Waar horen de gekozen vragen bij?</div>' + doelkeuze('vbInDoel', 'Leerdoel') + (d.ai ? '<p class="stil">Vink alleen vragen aan die u hebt nagelezen.</p>' :
      '<p class="stil">Horen ze bij verschillende leerdoelen, neem ze dan in delen over.</p>') + '<div class="kop ds-inhoud-mt50">Van wie zijn deze vragen?</div>' +
      '<div class="rij"><select class="veld" id="vbGrond" aria-label="Op welke grond gebruikt u dit"><option value="">Kies het gebruiksrecht</option>' +
      '<option value="eigen-werk">Eigen werk</option><option value="open-licentie">Open licentie</option><option value="licentie">Licentie van de school</option></select>' +
      '<input class="veld" id="vbHouder" maxlength="120" placeholder="Maker of uitgever" aria-label="Maker of uitgever">' +
      '<label class="stil">Mag tot en met <input class="veld" id="vbTot" type="date"></label></div>' +
      '<div class="rij ds-inhoud-mt50"><button class="knop p" id="vbNeem" type="button">Zet in de vragenbank</button><button class="knop" id="vbStop" type="button">Klaar met dit bestand</button></div>';
    if (d.ai) { q('vbInDoel').value = d.doel; q('vbGrond').value = 'eigen-werk'; }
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
        vak.querySelectorAll('[data-vbmee]').forEach(function (b) { if (vink.indexOf(b) >= 0) b.disabled = true; else if (!b.disabled) b.checked = !d.ai; });
        meld(r.body.bewaard + (r.body.bewaard === 1 ? ' vraag staat' : ' vragen staan') + ' in de vragenbank.' + (r.body.alAanwezig ? ' Er stonden er al ' + r.body.alAanwezig + '.' : '')); laad();
      }, function () { knop.disabled = false; meld('Overnemen lukte niet. Probeer het opnieuw.'); });
    });
  }
  q('vbBestand').addEventListener('change', kies);
  P.aiConcept.paneel(q('vbAi'), 'vbAi', 'vragen', vak.doelen, function (d) { voorstel(Object.assign({ nietMee: [] }, d)); q('vbUit').scrollIntoView({ block: 'start' }); });
  if (q('modAi')) P.aiConcept.paneel(q('modAi'), 'modAi', 'les', vak.alle, function (d) { P.lesconcept.neem(d); });
};
