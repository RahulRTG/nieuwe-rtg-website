/* Onderzoekslab premium: het Onderzoeksdossier -- een project als drukklaar
   dossier (fase-keten, veiligheids- en ethiektoets, logboek, bevindingen) in
   een nieuw tabblad, met een Print/PDF-knop. Zelfde patroon als het lookbook
   in de kantoren: een blob-URL, met een centraal vormgegeven afdruksjabloon. */
(function () {
  'use strict';
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); };
  // Projectwaarden zijn documentinhoud, nooit invoer voor automatische UI-vertaling.
  var eigenTekst = function (t) { return '<span data-user-content>' + esc(t) + '</span>'; };
  var dag = function (iso) { return String(iso || '').slice(0, 10); };

  // de fase-keten als strook: gepasseerde stappen goud, de huidige uitgelicht
  function keten(fasen, huidig) {
    var ix = fasen.indexOf(huidig);
    return '<div class="keten">' + fasen.map(function (f, i) {
      var kl = i < ix ? 'was' : (i === ix ? 'nu' : 'nog');
      return '<span class="stap ' + kl + '">' + eigenTekst(f) + '</span>';
    }).join('<span class="pijl">&rarr;</span>') + '</div>';
  }

  function open(p, fasen, bevindingen) {
    if (!p) return;
    fasen = fasen || [];
    var eigen = (bevindingen || []).filter(function (b) { return b.project === p.titel; });
    var v = p.veiligheid || {};
    var toetsKlasse = v.status === 'akkoord' ? 'ok' : 'wacht';
    var inhoud =
      '<div class="balk"><span>Onderzoeksdossier &middot; ' + eigenTekst(p.titel) + '</span><button id="pbtn" type="button">Print / PDF</button></div>' +
      '<div class="wrap"><div class="cover"><div class="ey">RTG + RTFoundation &middot; Onderzoekslab</div>' +
      '<h1>' + eigenTekst(p.titel) + '</h1>' +
      '<div class="sub">' + eigenTekst(p.veldNaam || p.veld) + ' &middot; voor ' + eigenTekst(p.voorWie) +
      (p.doel ? ' &middot; ' + eigenTekst(p.doel) : '') + '</div>' +
      keten(fasen, p.fase) + '</div>' +
      '<section><h2>Veiligheids- en ethiektoets</h2><div class="toets ' + toetsKlasse + '">' +
      '<span class="st">' + eigenTekst(v.status || 'open') + (v.door ? ' &middot; getekend door ' + eigenTekst(v.door) : ' &middot; wacht op een mens') + '</span>' +
      (v.notitie ? '<p>' + eigenTekst(v.notitie) + '</p>' : '') +
      '<p>Voor proef en uitrol tekent altijd een mens; de AI adviseert alleen.</p></div></section>' +
      '<section><h2>Logboek (' + (p.logboek || []).length + ')</h2>' +
      ((p.logboek || []).map(function (l) {
        return '<div class="log"><span class="d">' + eigenTekst(dag(l.at)) + '</span><span>' + eigenTekst(l.tekst) + '</span></div>';
      }).join('') || '<p class="leeg">Nog geen logboek-regels.</p>') + '</section>' +
      '<section><h2>Bevindingen (' + eigen.length + ')</h2>' +
      (eigen.map(function (b) {
        return '<div class="bev"><b>' + eigenTekst(b.titel) + '</b>' + (b.tekst ? '<span>' + eigenTekst(b.tekst) + '</span>' : '') + '</div>';
      }).join('') || '<p class="leeg">Nog geen bevindingen; de kennisbank wacht op de eerste.</p>') + '</section>' +
      '</div><script>document.getElementById("pbtn").addEventListener("click",function(){window.print();});<\/script>';
    var venster = window.open('', '_blank');
    if (!venster) return;
    venster.document.body.textContent = 'Dossier wordt voorbereid…';
    fetch('/ds/sjablonen/lab-dossier.html').then(function (antwoord) {
      if (!antwoord.ok) throw new Error('Dossier niet beschikbaar');
      return antwoord.text();
    }).then(function (sjabloon) {
      if (venster.closed) return;
      var html = sjabloon.replace(/<main id="dossierStart">[\s\S]*?<\/main>/, '').replace('<!-- BASIS -->', '<base href="' + esc(location.origin) + '/">').replace(/<template id="dossiertaal">([\s\S]*?)<\/template>/, '$1').replace('<!-- DOSSIER -->', function () { return inhoud; });
      var blob = new Blob([html], { type: 'text/html' });
      var url = URL.createObjectURL(blob);
      venster.location.replace(url);
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function () {
      if (venster.closed) return;
      venster.document.body.textContent = 'Het dossier kon niet worden geopend. Sluit dit venster en probeer opnieuw.';
    });
  }

  window.LabDossier = { open: open };
})();
