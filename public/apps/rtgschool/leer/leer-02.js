  /* ---- de leerlijn: vakken en doelen, met wat je al behaald hebt ---- */
  /* Het paspoort bewaart per behaald leerdoel alleen een id; de naam en het vak
     staan in de leerlijn. Wat de app opvraagt, onthoudt hij hier -- alleen dat,
     zodat de uitvoer leesbare namen kan geven zonder er iets bij te verzinnen. */
  var DOELINFO = {};
  async function toonVakken(vraag) {
    var el = document.getElementById('vakken');
    el.innerHTML = '<div class="leeg">De leerlijn wordt gehaald...</div>';
    try {
      var d = await api('/api/leerstof/vakken', vraag);
      (d.vakken || []).forEach(function (v) {
        (v.doelen || []).forEach(function (doel) { DOELINFO[doel.id] = { naam: doel.naam, vak: v.vak }; });
      });
      el.innerHTML = (d.vakken || []).map(function (v) {
        return '<div class="vakkop">' + esc(v.vak) + '</div>' + v.doelen.map(function (doel) {
          return '<div class="doel"><span>' + (doel.behaald ? '<span class="pil ok">behaald</span> ' : '') + esc(doel.naam) +
            (doel.ref ? ' <span class="leeg">(' + esc(doel.ref) + ')</span>' : '') + '</span>' +
            '<span class="rij">' +
            (doel.behaald ? '<button class="knop stil" data-waarom="' + esc(doel.id) + '">Waarom?</button>' : '') +
            '<button class="knop stil" data-les="' + esc(doel.id) + '">Les</button>' +
            (doel.oefenbaar === false ? '<span class="ds-inhoud-meta">met een opdracht van je leraar</span>'
              : '<button class="knop" data-oefen="' + esc(doel.id) + '">Oefenen</button>') + '</span></div>' +
            '<div class="leeg" id="waarom-' + esc(doel.id).replace(/[^A-Za-z0-9-]/g, '_') + '" hidden></div>';
        }).join('');
      }).join('') || '<div class="leeg">Voor deze keuze staat er nog geen leerlijn klaar.</div>';
      el.querySelectorAll('[data-les]').forEach(function (b) { b.addEventListener('click', function () { toonLes(b.dataset.les); }); });
      el.querySelectorAll('[data-oefen]').forEach(function (b) { b.addEventListener('click', function () { oefenStart(b.dataset.oefen); }); });
      el.querySelectorAll('[data-waarom]').forEach(function (b) { b.addEventListener('click', function () { toonBewijs(b.dataset.waarom); }); });
    } catch (e) { el.innerHTML = '<div class="leeg">' + esc(e.message) + '</div>'; }
  }

  /* PROOF OF LEARNING: "waarom denkt RTG dat ik dit kan?"

     Een leerdoel stond hier als "behaald" -- een bewering zonder onderbouwing,
     en precies de zwarte doos die een leerling niet kan navragen. Deze knop
     geeft het antwoord: het bewijs zelf, op volgorde, met wie het zag. Er komt
     geen cijfer uit en er wordt niets vergeleken met een ander. */
  var BEWIJSNAAM = { oefening: 'Zelf geoefend', huiswerk: 'Oefen-huiswerk', praktijk: 'Praktijkopdracht',
    toets: 'Toets op school', opdracht: 'Opdracht op school', observatie: 'Gezien door een leraar' };

  async function toonBewijs(doelId) {
    var vak = document.getElementById('waarom-' + doelId.replace(/[^A-Za-z0-9-]/g, '_'));
    if (!vak) return;
    if (!vak.hidden) { vak.hidden = true; return; }
    vak.hidden = false;
    vak.innerHTML = 'Bewijs wordt opgehaald...';
    try {
      var d = await api('/api/onderwijs/bewijs', { doel: doelId });
      vak.innerHTML = '<b>Beheersing: ' + esc(d.beheersing.woord) + '</b> &mdash; ' + esc(d.beheersing.uitleg) +
        '<div class="leer-detail">' + (d.bewijs || []).map(function (b) {
          return '&bull; ' + esc(BEWIJSNAAM[b.soort] || b.soort) +
            (b.detail ? ': ' + esc(b.detail) : '') +
            (b.door ? ' <span class="leer-bewijs-door" >(' + esc(b.door) + ')</span>' : '') +
            ' <span class="leer-bewijs-datum" >' + esc(String(b.at).slice(0, 10)) + '</span>';
        }).join('<br>') + '</div>' +
        '<div class="leer-doel-uitleg" >' + esc(d.uitleg) + '</div>';
    } catch (e) { vak.textContent = e.message; }
  }

  /* De les draagt sinds de Learning Fabric twee dingen meer: wat er ONDER dit
     leerdoel ligt (en wat daarvan nog open is), en dezelfde stof in andere
     vormen. Beide staan hier niet als extraatje maar als het antwoord op de
     twee vragen die een kind werkelijk stelt: "waarom lukt dit niet" en "kan
     het ook anders". Er wordt niets automatisch opengeklapt: de eerste uitleg
     blijft de eerste uitleg. */
  var UITLEGNAAM = { eenvoudig: 'Eenvoudiger', stap: 'Stap voor stap', visueel: 'Voor je zien',
    praktijk: 'Uit het echte leven', verhaal: 'Als verhaal', analogie: 'Vergelijking', hoger: 'Een stap verder' };

  async function toonLes(doelId, binnenkomst) {
    try {
      var d = await api('/api/leerstof/les', { doel: doelId });
      var k = document.getElementById('lesKaart');
      k.hidden = false;
      var uitleg = (d.doel.uitleg || []).map(function (u, i) {
        return '<button class="knop stil" data-uitleg="' + i + '" type="button">' + esc(UITLEGNAAM[u.soort] || u.soort) + '</button>';
      }).join('');
      var onder = (d.voorkennis || []).map(function (v) {
        return '<div class="doel"><span>' + esc(v.naam) + '</span>' +
          (v.behaald ? '<span class="pil ok">behaald</span>'
            : '<button class="knop stil" data-naar="' + esc(v.id) + '" type="button">Open</button>') + '</div>';
      }).join('');
      document.getElementById('lesInhoud').innerHTML = '<b>' + esc(d.doel.naam) + '</b> (' + esc(d.doel.vak) + ')' +
        '<p id="lesTekst" class="leer-les-tekst" >' + esc(d.doel.les) + '</p>' +
        (d.doel.oefenbaar ? '<div class="rij leer-detail"><button class="knop" id="lesOefen" type="button">Oefenen</button></div>' : '') +
        (uitleg ? '<div class="rij leer-detail"><span class="sec leer-uitleg-kop" >Leg anders uit</span>' + uitleg + '</div>' : '') +
        (d.doel.maken ? '<div class="sec leer-detail">Zo laat je het zien</div><p>' + esc(d.doel.maken.opdracht) + '</p>' +
          '<p class="leeg">Hier let je leraar op: ' + esc(d.doel.maken.punten.join('; ')) + '. Lever het in als je leraar de opdracht klaarzet.</p>' : '') +
        (onder ? '<div class="sec leer-detail">Wat hier onder ligt</div>' + onder +
          ((d.ontbreekt || []).length
            ? '<p class="leeg">Hiervan staat nog open: ' + esc(d.ontbreekt.map(function (x) { return x.naam; }).join(', ')) +
              '. Dat eerst doen scheelt hier veel gepuzzel.</p>'
            : '<p class="leeg">Alles wat hieronder ligt, heb je al behaald.</p>')
          : '');
      var oef = document.getElementById('lesOefen');
      if (oef) oef.addEventListener('click', function () { oefenStart(doelId); });
      var kern = d.doel.les;
      Array.prototype.forEach.call(document.querySelectorAll('[data-uitleg]'), function (b) {
        b.addEventListener('click', function () {
          var ix = Number(b.dataset.uitleg);
          var vak = document.getElementById('lesTekst');
          /* Nog eens op dezelfde knop zet de oorspronkelijke les terug: het
             leerdoel verandert niet, alleen de weg ernaartoe. */
          var aan = b.dataset.aan === '1';
          Array.prototype.forEach.call(document.querySelectorAll('[data-uitleg]'), function (x) { x.dataset.aan = '0'; });
          if (aan) { vak.textContent = kern; return; }
          b.dataset.aan = '1';
          vak.textContent = d.doel.uitleg[ix].tekst;
        });
      });
      Array.prototype.forEach.call(document.querySelectorAll('[data-naar]'), function (b) {
        b.addEventListener('click', function () { toonLes(b.dataset.naar); });
      });
      /* Binnenkomen op een les is een sprong, zoals een anker: glijden begint op een plek die
         tijdens het laden nog verschuift, en komt dan naast de les uit. */
      k.scrollIntoView(binnenkomst ? { block: 'start' } : { behavior: 'smooth', block: 'nearest' });
    } catch (e) { meld(e.message); }
  }

