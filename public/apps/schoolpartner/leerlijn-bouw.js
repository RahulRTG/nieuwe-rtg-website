/* RTG School Partner: een leerlijn of cursus samenstellen. Hoort bij
   ./leerlijnen.js, dat de lijst toont en dit scherm opent; ./leerlijn-deel.js
   tekent de onderdelen.

   Blokken in volgorde, met per blok de leerdoelen, eigen doelen en lessen. Wat
   nog niet bewaard is, staat er met zoveel woorden bij. */
window.SPart = window.SPart || {};
(function () {
  'use strict';
  /* `x` is wat ./leerlijnen.js meegeeft: vak (de plek), lijn (of null), doelen,
     directie, klasLessen() (of null buiten een klas), stuur(), dicht(), esc, meld. */
  window.SPart.leerlijnBouw = function (x) {
    var esc = x.esc, meld = x.meld, vak = x.vak, lijn = x.lijn, VUIL = false, D = window.SPart.leerlijnDeel;
    x.lessen = [];
    var O = lijn ? JSON.parse(JSON.stringify(lijn.opzet)) : { soort: 'leerlijn', naam: '', voor: '', vak: '', eind: '', blokken: [] };
    var q = function (s) { return vak.querySelector(s); }, alle = function (s, f) { Array.prototype.forEach.call(vak.querySelectorAll(s), f); };

    // de velden terug in O, voordat het scherm opnieuw getekend of bewaard wordt
    function lees() {
      ['soort', 'naam', 'voor', 'vak', 'eind'].forEach(function (n) { O[n] = q('[data-l="' + n + '"]').value; });
      alle('[data-blok]', function (el) {
        var b = O.blokken[Number(el.dataset.blok)];
        ['titel', 'weken', 'tekst'].forEach(function (n) { b[n] = el.querySelector('[data-v="' + n + '"]').value; });
        b.eigen = el.querySelector('[data-v="eigen"]').value.split('\n').map(function (t) { return t.trim(); }).filter(Boolean);
      });
    }
    function vuil() { VUIL = true; var s = q('[data-vuil]'); if (s) s.textContent = 'Nog niet bewaard.'; }

    function veld(tekst, n, max) {
      return '<div class="ds-inhoud-my40"><label class="stil">' + tekst + '<input class="veld vol" data-l="' + n + '" maxlength="' + max + '" value="' + esc(O[n]) + '"></label></div>';
    }
    function teken(terugNaar) {
      x.lijn = lijn;
      vak.innerHTML = '<div class="kop ds-inhoud-mt60">' + (lijn ? esc(lijn.naam) : 'Nieuwe leerlijn of cursus') + '</div>' +
        '<div class="ds-inhoud-my40"><label class="stil">Soort <select class="veld" data-l="soort"><option value="leerlijn"' + (O.soort === 'leerlijn' ? ' selected' : '') + '>Leerlijn</option><option value="cursus"' + (O.soort === 'cursus' ? ' selected' : '') + '>Cursus</option></select></label></div>' +
        veld('Naam', 'naam', 100) + veld('Voor wie, zoals groep 7 of avondgroep (mag leeg)', 'voor', 80) + veld('Vak (mag leeg)', 'vak', 40) +
        '<div class="ds-inhoud-my40"><label class="stil">Wat kan een leerling aan het eind? (mag leeg)<textarea class="ds-schoolschrijf veld" data-l="eind" rows="2" maxlength="600">' + esc(O.eind) + '</textarea></label></div>' +
        O.blokken.map(function (b, i) { return D.blok(x, b, i); }).join('') +
        '<div class="rij ds-inhoud-mt60"><button class="knop" type="button" data-blokbij>Voeg een blok toe</button><button class="knop p" type="button" data-bewaar>Bewaar</button>' +
        '<button class="knop" type="button" data-dicht>Sluit</button><span class="stil" role="status" data-vuil>' + (VUIL ? 'Nog niet bewaard.' : '') + '</span></div>' + D.nakijken(x) + D.besluit(x);
      bind();
      if (terugNaar && q(terugNaar)) q(terugNaar).focus();
    }
    function verander(f, terugNaar) { lees(); f(); VUIL = true; teken(terugNaar); }
    function paar(t) { var p = t.split('|'); return [Number(p[0]), p.slice(1).join('|')]; }
    function wissel(rij, i) { rij.splice(i - 1, 0, rij.splice(i, 1)[0]); }

    function neem(r, tekst) { lijn = r.body.leerlijn; O = JSON.parse(JSON.stringify(lijn.opzet)); VUIL = false; teken(); if (tekst) meld(tekst); x.veranderd(); }
    function bewaar() {
      lees();
      return x.stuur('/school/leerlijn/zet', Object.assign({}, O, lijn ? { leerlijnId: lijn.id, rev: lijn.rev } : {})).then(function (r) {
        if (r.body.error) { meld(r.body.error); return false; }
        neem(r); return true;
      });
    }
    function bind() {
      alle('[data-l],[data-v]', function (el) { el.addEventListener('input', vuil); });
      q('[data-blokbij]').addEventListener('click', function () { verander(function () { O.blokken.push({ titel: '', tekst: '', weken: '', doelen: [], eigen: [], lessen: [] }); }, '[data-blok="' + O.blokken.length + '"] input'); });
      q('[data-bewaar]').addEventListener('click', function () { bewaar().then(function (ok) { if (ok) meld('Bewaard als concept.'); }); });
      q('[data-dicht]').addEventListener('click', function () { if (!VUIL || window.confirm('Sluiten zonder te bewaren? Uw laatste wijzigingen gaan verloren.')) x.dicht(); });
      alle('[data-doel]', function (el) { el.addEventListener('change', function () { var i = Number(el.dataset.doel), w = el.value; if (w) verander(function () { O.blokken[i].doelen.push(w); }, '[data-doel="' + i + '"]'); }); });
      alle('[data-doelweg]', function (el) { el.addEventListener('click', function () { var p = paar(el.dataset.doelweg); verander(function () { O.blokken[p[0]].doelen = O.blokken[p[0]].doelen.filter(function (d) { return d !== p[1]; }); }, '[data-doel="' + p[0] + '"]'); }); });
      alle('[data-lesop]', function (el) { el.addEventListener('click', function () { var p = paar(el.dataset.lesop); verander(function () { wissel(O.blokken[p[0]].lessen, Number(p[1])); }); }); });
      alle('[data-lesweg]', function (el) { el.addEventListener('click', function () { var p = paar(el.dataset.lesweg); verander(function () { O.blokken[p[0]].lessen.splice(Number(p[1]), 1); }); }); });
      alle('[data-blokop]', function (el) { el.addEventListener('click', function () { var i = Number(el.dataset.blokop); verander(function () { wissel(O.blokken, i); }, '[data-blok="' + (i - 1) + '"] input'); }); });
      alle('[data-blokweg]', function (el) { el.addEventListener('click', function () {
        var i = Number(el.dataset.blokweg);
        if (O.blokken[i].lessen.length && !window.confirm('Dit blok met ' + O.blokken[i].lessen.length + ' les(sen) uit de leerlijn halen? In de klassen verandert er niets.')) return;
        verander(function () { O.blokken.splice(i, 1); }, '[data-blokbij]');
      }); });
      alle('[data-lesbij]', function (el) { el.addEventListener('click', function () {
        var i = Number(el.dataset.lesbij), m = q('[data-lesuit="' + i + '"]').value;
        // de plek van het blok ligt pas vast als het bewaard is
        (VUIL || !lijn ? bewaar() : Promise.resolve(true)).then(function (ok) {
          if (!ok) return;
          x.stuur('/school/leerlijn/les', { leerlijnId: lijn.id, blokId: O.blokken[i].id, moduleId: m }).then(function (r) {
            if (r.body.error) return meld(r.body.error);
            neem(r, (r.body.wat === 'erbij' ? 'De les staat in het blok.' : r.body.wat === 'vervangen' ? 'De les stond er al en is bijgewerkt.' : 'Deze les staat er al zo in.') + (r.body.overgeslagen ? ' Een toets gaat niet mee; die hoort bij de klas.' : ''));
          });
        });
      }); });
      alle('[data-stand]', function (el) { el.addEventListener('click', function () {
        var naar = el.dataset.stand;
        if (naar === 'vastgesteld' && VUIL) return meld('Bewaar eerst uw wijzigingen en lees ze na.');
        if (naar === 'weg' && !window.confirm('Dit concept verwijderen? De lessen in uw klas blijven staan.')) return;
        x.stuur('/school/leerlijn/stand', { leerlijnId: lijn.id, naar: naar, rev: lijn.rev }).then(function (r) {
          if (r.body.error) return meld(r.body.error);
          if (naar === 'weg') { meld('Het concept is weg.'); x.veranderd(); return x.dicht(); }
          neem(r, naar === 'vastgesteld' ? 'Vastgesteld. Klassen kunnen er nu mee werken.' : naar === 'gesloten' ? 'Gesloten. Klassen die ermee werken, houden hun lessen.' : 'Weer open voor klassen.');
        });
      }); });
    }
    /* De lessen van de klas die nu open staat. ./lesmodules.js roept dit aan als
       daar iets verandert; wat u hier typte, blijft staan. */
    window.SPart.leerlijnLessen = function (modules) {
      if (!q('[data-l]')) return;
      var l = modules.filter(function (m) { return m.stukken.length; });
      if (JSON.stringify(l.map(function (m) { return [m.id, m.titel]; })) === JSON.stringify(x.lessen.map(function (m) { return [m.id, m.titel]; }))) return;
      lees(); x.lessen = l; teken();
    };
    if (x.klasLessen) x.klasLessen().then(window.SPart.leerlijnLessen);
    teken();
  };
})();
