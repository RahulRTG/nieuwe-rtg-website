/* 18 GEWORDEN: DE EIGEN INGANG (server: foundation/gezinachttien.js).

   Twee kanten van dezelfde stap, in het venster van eigen-gezin.js. De ouder opent het
   profiel niet meer en maakt een eenmalige link. De jongvolwassene opent die link, of kiest
   de knop in Mijn gezin op het toestel waar hij was ingelogd, en beslist met het eigen
   account wat meegaat. Het geheim staat achter het hekje: dat deel gaat nooit naar een
   server of logboek, en het verdwijnt uit het adres zodra het gelezen is. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  function el(soort, klas, tekst) { var e = document.createElement(soort); if (klas) e.className = klas; if (tekst) e.textContent = tekst; return e; }
  function lid() { try { return localStorage.getItem('rtg_member_token'); } catch (e) { return null; } }
  function vraag(pad, body) {
    return fetch('/api/rtf/eigen-ingang/' + pad, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + lid() }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error(d.error || 'Er ging iets mis.'); e.status = r.status; e.hoe = d.hoe; throw e; }
        return d;
      }); });
  }

  /* De ouder: geen knop om te openen, wel de link om door te geven. */
  function voorOuder(lijst, p, _, fout) {
    if (p.heeftIngang) { lijst.appendChild(el('p', 'mini', p.naam + ' heeft een eigen ingang.')); return; }
    var vak = el('div'), knop = el('button', 'knop grijs', 'Eigen ingang voor ' + p.naam);
    vak.appendChild(el('p', 'mini', p.naam + ' is 18 of ouder. U opent dit profiel niet meer. Geef de eigen ingang door.'));
    vak.appendChild(knop); lijst.appendChild(vak);
    knop.addEventListener('click', function () {
      fout(''); knop.disabled = true;
      vraag('uitnodig', { profielId: p.id }).then(function (d) {
        var veld = el('input', 'veld'); veld.readOnly = true; veld.setAttribute('aria-label', 'Link voor ' + p.naam);
        veld.value = location.origin + '/apps/foundation/index.html#ingang=' + d.uitnodiging;
        vak.appendChild(veld);
        vak.appendChild(el('p', 'mini', 'Stuur deze link naar ' + p.naam + '. Hij werkt een keer, zeven dagen lang, en alleen met het eigen gecontroleerde account van ' + p.naam + '.'));
        knop.hidden = true; veld.focus(); veld.select();
      }).catch(function (e) { knop.disabled = false; fout(e.message); });
    });
  }

  /* Op papier nog geen 18: de ouder kan veertien dagen bezwaar maken (server: gezinachttien-bezwaar.js). */
  function bezwaar(lijst, v, fout) {
    var vak = el('div'); vak.dataset.bezwaar = v.id;
    var dag = new Date(v.tot).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' });
    vak.appendChild(el('p', 'mini', 'Iemand met een gecontroleerd RTG-account zegt: het profiel van ' + v.naam + ' is van mij en ik ben 18. Op het document staat een andere geboortedatum dan in uw gezin.'));
    vak.appendChild(el('p', 'mini', v.bezwaar ? 'U maakte bezwaar: ' + v.bezwaar : v.kan ? 'Bent u het er niet mee eens? U kunt bezwaar maken tot ' + dag + '.' : 'De termijn voor bezwaar is voorbij.'));
    vak.appendChild(el('p', 'mini', 'Een tweede medewerker van RTG beslist' + (v.kan ? ' na ' + dag : '') + '. U krijgt bericht.'));
    lijst.appendChild(vak);
    if (!v.kan) return;
    var veld = el('input', 'veld'), knop = el('button', 'knop grijs', v.bezwaar ? 'Bezwaar aanpassen' : 'Bezwaar maken');
    veld.maxLength = 300; veld.placeholder = 'Waarom klopt dit niet?'; veld.setAttribute('aria-label', 'Waarom klopt dit niet?');
    vak.appendChild(veld); vak.appendChild(knop);
    knop.addEventListener('click', function () {
      fout(''); knop.disabled = true;
      vraag('bezwaar', { id: v.id, reden: veld.value }).then(function (d) {
        vak.remove(); d.vragen.forEach(function (x) { if (x.id === v.id) bezwaar(lijst, x, fout); });
      }).catch(function (e) { knop.disabled = false; fout(e.message); });
    });
  }

  function toon(dlg, bewijs, naarInlog, openSessie, fout) {
    if (!lid()) { naarInlog(); $('#aSub').appendChild(el('span', '', ' Open daarna deze link opnieuw.')); return; }
    try { if (!dlg.open) dlg.showModal(); } catch (e) {}
    ['#aMaak', '#aMee', '#aProfielen', '#aVrijw', '#aKind', '#aDoe', '#aIngang', '#aHulp'].forEach(function (s) { $(s).hidden = true; });
    $('#aTitel').textContent = 'Uw eigen ingang'; $('#aSub').textContent = ''; fout('');
    vraag('bekijk', bewijs).then(function (d) {
      $('#aSub').textContent = 'U bent 18, ' + d.naam + '. Dit profiel is van u. Kies wat u wilt houden.';
      var lijst = $('#aILijst'); lijst.textContent = '';
      d.stukken.filter(function (s) { return s.aantal; }).forEach(function (s) {
        var rij = el('div'), l = el('label', 'mini'), v = el('input');
        v.type = 'checkbox'; v.checked = true; v.dataset.stuk = s.id;
        l.appendChild(v); l.appendChild(document.createTextNode(' ' + s.naam)); rij.appendChild(l); lijst.appendChild(rij);
      });
      if (!lijst.firstChild) lijst.appendChild(el('p', 'mini', 'Er staat nog niets waar u over hoeft te kiezen.'));
      $('#aIUitleg').textContent = 'Wat u uitvinkt, wordt gewist en komt niet terug. ' +
        ((d.scholen || []).length ? 'Wat ' + d.scholen.join(' en ') + ' over u bewaart, blijft bij de school: inschrijving, cijfers, rapporten, aanwezigheid en ingeleverd werk. Vraag de school hoe lang. ' : '') +
        'Uw ouders openen dit profiel niet meer. U blijft op het gezinsbord staan. Overal waar dit profiel nog open staat, wordt u uitgelogd.';
      $('#aIngang').hidden = false;
      $('#aIDoe').onclick = function () {
        var weg = [].slice.call(lijst.querySelectorAll('[data-stuk]')).filter(function (v) { return !v.checked; }).map(function (v) { return v.dataset.stuk; });
        $('#aIDoe').disabled = true; fout('');
        vraag('kies', Object.assign({ akkoord: true, wissen: weg }, bewijs)).then(function () { return openSessie(null); })
          .catch(function (e) { $('#aIDoe').disabled = false; fout(e.message); });
      };
    }).catch(function (e) {
      if (e.status === 401) return naarInlog();
      fout(e.message);
      if (e.hoe === 'paspoort') { var a = el('a', '', 'Naar RTG iD'); a.href = '/apps/rtgid.html'; $('#aSub').appendChild(a); }
    });
  }

  /* De ouder werkt niet mee: een medewerker van RTG kijkt (server: gezinachttien-hulp.js). */
  function hulp(h, dlg, naarInlog, openSessie, fout) {
    $('#aHulp').hidden = false; $('#aHulp').open = !!h; ditToestel(dlg, naarInlog, openSessie, fout);
    var vrij = !!h && h.stand === 'vrij', ligt = !!h && h.stand === 'gevraagd';
    ['#aHNaam', '#aHKenmerk'].forEach(function (s) { $(s).hidden = vrij; if (ligt) $(s).value = ''; });
    var knop = $('#aHDoe'); knop.disabled = false;
    knop.textContent = vrij ? 'Mijn eigen ingang openen' : ligt ? 'Gegevens verbeteren' : 'Vraag RTG om hulp';
    $('#aHUitleg').textContent = !h ? 'Uw paspoort moet zijn gecontroleerd in RTG iD. Een medewerker bekijkt uw vraag en ziet niets uit uw gezin. Staat er in het gezin een andere geboortedatum, dan kan het langer dan 14 dagen duren. Geeft RTG uw profiel vrij, dan krijgt uw ouder bericht.'
      : h.stand === 'gevraagd' ? 'Uw vraag staat bij RTG. U krijgt bericht zodra een medewerker heeft beslist. Vulde u iets verkeerd in? Vul het hier opnieuw in.'
        : h.stand === 'vrij' ? 'RTG gaf uw profiel vrij. U kiest zelf wat u houdt. Dit kan tot ' + new Date(h.tot).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' }) + '.'
          : h.stand === 'geweigerd' ? 'RTG gaf uw profiel niet vrij: ' + h.reden + ' U kunt het opnieuw vragen.' : 'De vrijgave is verlopen. U kunt het opnieuw vragen.';
    knop.onclick = function () {
      fout('');
      if (h && h.stand === 'vrij') return toon(dlg, { vrijgave: true }, naarInlog, openSessie, fout);
      knop.disabled = true;
      vraag('hulp', { naam: $('#aHNaam').value, kenmerk: $('#aHKenmerk').value })
        .then(function (d) { hulp(d.hulp, dlg, naarInlog, openSessie, fout); })
        .catch(function (e) { knop.disabled = false; fout(e.message); });
    };
  }

  /* Op dit toestel stond het profiel open tot de verjaardag. De oude sessie opent niets meer, maar
     wijst nog wel aan welk profiel het is (server: gezinachttien-bewaak.js). */
  function ditToestel(dlg, naarInlog, openSessie, fout) {
    var s = window.Sessie && window.Sessie.huidig() || {}, t = s.token || s.wissel;
    if (!s.code || !t || $('#aIToestel')) return;
    fetch('/api/foundation/gezin/' + s.code + '/mij', { headers: { Authorization: 'Bearer ' + t } })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (!d.eigenIngang || $('#aIToestel') || $('#aHulp').hidden) return;
        var knop = el('button', 'knop', 'Mijn eigen ingang maken'); knop.id = 'aIToestel'; knop.type = 'button';
        knop.addEventListener('click', function () { knop.remove(); toon(dlg, { code: s.code, token: t }, naarInlog, openSessie, fout); });
        $('#aHulp').parentNode.insertBefore(knop, $('#aHulp'));
      }).catch(function () {});
  }

  function start(dlg, naarInlog, laad, openSessie, fout) {
    var m = /^#ingang=([A-Z0-9]{6}\.[A-Za-z0-9_-]{30,60})$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.pathname);
    toon(dlg, { uitnodiging: m[1] }, naarInlog, openSessie, fout);
    return true;
  }
  window.RTGEigenIngang = { voorOuder: voorOuder, bezwaar: bezwaar, start: start, hulp: hulp };
})();
