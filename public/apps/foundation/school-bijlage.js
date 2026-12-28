/* RTF School, gezinskant: foto's en pdf's bij een opdracht. Hoort bij
   ./school-opdrachten.js, dat de opdracht zelf tekent.

   Een foto wordt op het toestel al kleiner gemaakt; de server schrijft hem
   daarna nog eens zonder locatie. Kijken doe je hier, met een tik; een pdf
   opent niet op deze pagina maar komt als download. */
(function () {
  'use strict';
  var MEE = {}, NAAM = { foto: 'Foto', pdf: 'Pdf' };
  var esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function regel(s, b, i, eigen) {
    var naam = NAAM[b.soort] + ' ' + (i + 1);
    if (b.weg) return '<div class="mini">' + naam + ': ' + esc(b.weg) + '</div>';
    return '<div class="h-my35" data-bijlage="' + esc(b.id) + '"><span class="mini">' + naam + '</span> ' +
      '<button class="knop mini" data-bijtoon="' + s + '|' + esc(b.id) + '">' + (b.soort === 'pdf' ? 'Download' : 'Bekijk') + '</button>' +
      (eigen ? ' <button class="knop mini" data-bijweg="' + s + '|' + esc(b.id) + '">Haal weg</button>' : '') + '<div data-bijbeeld="' + esc(b.id) + '"></div></div>';
  }

  /* s is klas|opdracht. Wat klaarstaat en wat in de vorige versie zat, gaat met
     de volgende versie mee tot je het weghaalt. */
  function vak(s, o, ouder) {
    var bewerk = o.magBijlagen && o.kanInleveren && !ouder;
    var rij = o.bijlagen.concat(bewerk ? o.klaargezet : []);
    MEE[s] = rij.filter(function (b) { return !b.weg; }).map(function (b) { return b.id; });
    if (!rij.length && !bewerk) return '';
    return '<div class="h-my35" data-bijvak="' + s + '">' + rij.map(function (b, i) { return regel(s, b, i, bewerk); }).join('') +
      (bewerk ? '<label class="mini">Foto' + (o.anoniem ? '' : ' of pdf') + ' erbij<br><input type="file" data-bijkies="' + s + '" accept="image/*' + (o.anoniem ? '' : ',application/pdf') + '"></label>' +
        '<div class="mini">Maak een foto van je werk, niet van jezelf of een ander.' + (o.anoniem ? ' Je leraar kijkt zonder naam na: zorg dat je naam er niet op staat.' : '') +
        ' Tot 5 per keer. Alleen je leraar' + (o.groep.length ? ', je groep' : '') + ' en je ouders kunnen ze zien, en we bewaren ze niet voor altijd: tot ' + esc(o.bijlagenBlijven) + ' na het nakijken, en hooguit een jaar als er niet is nagekeken.</div>' : '') + '</div>';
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
      img.src = url;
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
  window.SchoolBijlage = { vak: vak, bind: bind, mee: function (s) { return MEE[s] || []; } };
})();
