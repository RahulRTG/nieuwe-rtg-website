function schoolFotoBron(foto, bron) {
  if (!(foto instanceof HTMLImageElement)) return;
  foto.src = bron;
}
/* RTF School, gezinskant: foto's, pdf's en opnames bij een opdracht. Hoort bij
   ./school-opdrachten.js, dat de opdracht zelf tekent.

   Een foto wordt op het toestel al kleiner gemaakt; de server schrijft hem
   daarna nog eens zonder locatie. Kijken doe je hier, met een tik; een pdf
   opent niet op deze pagina maar komt als download. */
(function () {
  'use strict';
  var MEE = {}, NAAM = { foto: 'Foto', pdf: 'Pdf', geluid: 'Geluid', video: 'Video' }, TOON = { foto: 'Bekijk', pdf: 'Download', geluid: 'Luister', video: 'Bekijk' };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function regel(s, b, i, eigen) {
    var naam = NAAM[b.soort] + ' ' + (i + 1);
    if (b.weg) return '<div class="mini">' + naam + ': ' + esc(b.weg) + '</div>';
    return '<div class="h-my35" data-bijlage="' + esc(b.id) + '"><span class="mini">' + naam + '</span> ' +
      '<button class="knop mini" data-bijtoon="' + s + '|' + esc(b.id) + '">' + TOON[b.soort] + '</button>' +
      (eigen ? ' <button class="knop mini" data-bijweg="' + s + '|' + esc(b.id) + '">Haal weg</button>' : '') + '<div data-bijbeeld="' + esc(b.id) + '"></div>' + (b.over ? '<div class="mini">' + esc(b.over) + '</div>' : '') + '</div>';
  }

  /* s is klas|opdracht. Wat klaarstaat en wat in de vorige versie zat, gaat met
     de volgende versie mee tot je het weghaalt. */
  function vak(s, o, ouder) {
    var bewerk = (o.magBijlagen || o.magOpname) && o.kanInleveren && !ouder;
    var rij = o.bijlagen.concat(bewerk ? o.klaargezet : []);
    MEE[s] = rij.filter(function (b) { return !b.weg; }).map(function (b) { return b.id; });
    if (!rij.length && !bewerk) return '';
    return '<div class="h-my35" data-bijvak="' + s + '">' + rij.map(function (b, i) { return regel(s, b, i, bewerk); }).join('') + (bewerk ? erbij(s, o) : '') + '</div>';
  }
  /* Wat de leraar insprak, met in woorden wat er gezegd wordt. */
  function gesproken(s, o) {
    return o.gesproken.length ? '<div class="mini h-my35"><b>Je leraar zegt:</b>' + o.gesproken.map(function (b, i) { return regel(s, b, i, false); }).join('') + '</div>' : '';
  }
  function erbij(s, o) {
    return (o.magBijlagen ? '<label class="mini">Foto' + (o.anoniem ? '' : ' of pdf') + ' erbij<br><input type="file" data-bijkies="' + s + '" accept="image/*' + (o.anoniem ? '' : ',application/pdf') + '"></label>' : '') +
      (o.magOpname ? (window.SchoolOpname.kan() ? '<div class="rij"><button class="knop mini" type="button" data-bijopname="' + s + '|geluid">Neem geluid op</button>' +
        (o.magOpname === 'video' ? '<button class="knop mini" type="button" data-bijopname="' + s + '|video">Neem een video op</button>' : '') + '</div><div data-opnameplek="' + s + '"></div>'
        : '<div class="mini">Dit toestel kan niet opnemen. Probeer het op een telefoon of een andere computer.</div>') : '') +
      '<div class="mini">' + (o.magBijlagen ? 'Maak een foto van je werk, niet van jezelf of een ander. ' : '') +
      (o.magOpname ? 'Zorg dat er geen anderen te horen' + (o.magOpname === 'video' ? ' of te zien' : '') + ' zijn die dat niet weten. Geluid mag tot 5 minuten' + (o.magOpname === 'video' ? ', een video tot 1 minuut' : '') + '. ' : '') +
      (o.anoniem ? 'Je leraar kijkt zonder naam na: zorg dat je naam er niet op staat. ' : '') +
      'Tot 5 bijlagen per keer. Alleen je leraar' + (o.groep.length ? ', je groep' : '') + ' en je ouders kunnen ze openen, en we bewaren ze niet voor altijd: tot ' + esc(o.bijlagenBlijven) + ' na het nakijken, en hooguit een jaar als er niet is nagekeken.</div>';
  }

  function lees(file) {
    return new Promise(function (ok, mis) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { mis(new Error('Dit bestand kan niet worden gelezen.')); }; r.readAsDataURL(file); });
  }
  async function klein(file) {
    if (file.type === 'application/pdf') {
      if (file.size > 4 * 1024 * 1024) throw new Error('Deze pdf is te groot. Hij mag tot 4 MB zijn.');
      return lees(file);
    }
    var url = await lees(file);
    return new Promise(function (ok, mis) {
      var img = new Image();
      img.onerror = function () { mis(new Error('Dit is geen foto die je toestel kan openen.')); };
      img.onload = function () {
        var sc = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * sc)); c.height = Math.max(1, Math.round(img.height * sc));
        var x = c.getContext('2d'); x.fillStyle = 'white'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/jpeg', 0.8));
      };
      schoolFotoBron(img, url);
    });
  }

  /* opnieuw(s, tekst) tekent de opdrachten opnieuw en houdt getypt werk vast. */
  function bind(wortel, lijf, meld, opnieuw) {
    function klik(attr, doe) {
      wortel.querySelectorAll('[data-' + attr + ']').forEach(function (b) {
        b.addEventListener('click', async function () {
          var d = b.getAttribute('data-' + attr).split('|'), s = d[0] + '|' + d[1];
          b.disabled = true;
          try { await doe(s, Object.assign({ klasCode: d[0], opdrachtId: d[1], bijlageId: d[2] }, lijf(d[0])), d[2]); }
          catch (e) { meld(s, e.message); }
          b.disabled = false;
        });
      });
    }
    klik('bijtoon', async function (s, body, id) {
      var plek = wortel.querySelector('[data-bijbeeld="' + id + '"]');
      if (plek.firstChild) { plek.textContent = ''; return; }
      window.toonSchoolbijlage(await gezinApi('/school/opdracht/bijlage/toon', body), plek);
    });
    klik('bijweg', async function (s, body) {
      if (!window.confirm('Deze bijlage weghalen? Hij is dan echt weg, ook uit een versie die je al hebt ingeleverd.')) return;
      await gezinApi('/school/opdracht/bijlage/weg', body);
      await opnieuw(s, 'De bijlage is weg.');
    });
    wortel.querySelectorAll('[data-bijopname]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.dataset.bijopname.split('|'), s = d[0] + '|' + d[1];
        window.SchoolOpname.start(d[2], wortel.querySelector('[data-opnameplek="' + s + '"]'), async function (dataUrl, over) {
          await gezinApi('/school/opdracht/bijlage/kies', { klasCode: d[0], opdrachtId: d[1], dataUrl: dataUrl, over: over });
          await opnieuw(s, 'De opname staat klaar. Hij gaat mee als je inlevert.');
        }, function (tekst) { meld(s, tekst); });
      });
    });
    wortel.querySelectorAll('[data-bijkies]').forEach(function (v) {
      v.addEventListener('change', async function () {
        var s = v.dataset.bijkies, d = s.split('|');
        if (!v.files[0]) return;
        v.disabled = true; meld(s, 'Bezig met toevoegen.');
        try {
          await gezinApi('/school/opdracht/bijlage/kies', { klasCode: d[0], opdrachtId: d[1], dataUrl: await klein(v.files[0]) });
          await opnieuw(s, 'De bijlage staat klaar. Hij gaat mee als je inlevert.');
        } catch (e) { v.disabled = false; v.value = ''; meld(s, e.message); }
      });
    });
  }
  window.SchoolBijlage = { vak: vak, gesproken: gesproken, bind: bind, mee: function (s) { return MEE[s] || []; } };
})();
