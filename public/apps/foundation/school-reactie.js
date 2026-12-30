/* RTF School, gezinskant: reageren bij een opdracht. Hoort bij
   school-opdrachten.js, dat dit vak tekent en na een handeling opnieuw laadt.
   De leraar leest elke reactie voordat de klas hem ziet. */
window.SchoolReactie = (function () {
  'use strict';
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var STAND = { wacht: 'je leraar leest hem eerst', door: 'je klas ziet hem', weg: 'niet doorgelaten' };

  function vak(sleutel, o, ouder, naam) {
    var r = o.reacties;
    if (!r || (ouder && !r.mijn.length)) return '';
    return '<div class="h-mt50"><div class="mini"><b>' + (ouder ? 'Reacties van ' + esc(naam) : 'Reacties') + '</b></div>' +
      r.klas.map(function (x) { return '<div class="h-my35"><div class="mini">' + esc(x.van) + '</div><div class="ds-schooltekst">' + esc(x.tekst) + '</div></div>'; }).join('') +
      r.mijn.map(function (x) {
        return '<div class="h-my35"><div class="mini">' + (ouder ? '' : 'Jij · ') + (ouder ? { wacht: 'de leraar leest hem eerst', door: 'de klas ziet hem', weg: 'niet doorgelaten' }[x.stand] : STAND[x.stand]) + '</div>' +
          '<div class="ds-schooltekst">' + esc(x.tekst) + '</div>' + (x.uitleg ? '<div class="mini">Je leraar schreef: ' + esc(x.uitleg) + '</div>' : '') +
          (ouder || x.stand === 'weg' ? '' : '<button class="knop mini" type="button" data-reactieterug="' + sleutel + '|' + esc(x.id) + '">Haal mijn reactie weg</button>') + '</div>';
      }).join('') +
      (ouder || !r.open ? '' : '<textarea class="ds-schoolschrijf veld" rows="3" maxlength="500" data-reactie="' + sleutel + '" aria-label="Jouw reactie bij ' + esc(o.titel) + '" placeholder="Schrijf een reactie voor je klas"></textarea>' +
        '<button class="knop mini" type="button" data-reactiestuur="' + sleutel + '">Stuur naar je leraar</button>' +
        '<div class="mini">Je leraar leest het eerst. Daarna ziet je klas het, met je naam erbij.</div>') + '</div>';
  }

  function bind(wortel, meldBij, opnieuw) {
    function knop(naam, doe) {
      wortel.querySelectorAll('[data-' + naam + ']').forEach(function (b) {
        b.addEventListener('click', async function () {
          var d = b.getAttribute('data-' + naam).split('|'), s = d[0] + '|' + d[1];
          b.disabled = true;
          try { await opnieuw(s, (await doe(d, s)).uitleg); } catch (e) { b.disabled = false; meldBij(s, e.message); }
        });
      });
    }
    knop('reactiestuur', async function (d, s) {
      var t = wortel.querySelector('[data-reactie="' + s + '"]');
      var r = await gezinApi('/school/opdracht/reactie', { klasCode: d[0], opdrachtId: d[1], tekst: t.value });
      t.value = ''; // verstuurd; de rest van wat er getypt staat blijft
      return r;
    });
    knop('reactieterug', function (d) { return gezinApi('/school/opdracht/reactie-terug', { klasCode: d[0], opdrachtId: d[1], reactieId: d[2] }); });
  }
  return { vak: vak, bind: bind };
})();
