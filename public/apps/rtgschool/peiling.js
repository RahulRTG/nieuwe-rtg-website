/* RTG School, de startcheck: "kijk wat ik al kan".

   Voor wie begint zonder school of na lange tijd terugkomt. De server kiest de
   vragen en zegt aan het eind waar je kunt beginnen; dit scherm toont dat. Er
   staat tussendoor niet of een antwoord goed was, en er komt geen cijfer uit. */
(function () {
  'use strict';
  var kaart = null, stand = null, getoond = null;
  var vakNaam = function (v) { return v.charAt(0).toUpperCase() + v.slice(1); };

  function maak() {
    var dag = document.getElementById('dagLijst');
    if (!dag) return null;
    var el = document.createElement('section');
    el.className = 'kaart'; el.id = 'peilKaart'; el.hidden = true;
    el.innerHTML = '<div class="sec">Kijk wat ik al kan</div><p class="leeg ds-inhoud-mb50">Begin je zonder school, of is het lang geleden? ' +
      'Beantwoord een paar vragen; dan weet je waar je het best begint. Het is geen toets en er komt geen cijfer uit.</p><div id="peilInhoud"></div><div id="peilKeuze" class="rij"></div>';
    var sectie = dag.closest('section');
    sectie.parentNode.insertBefore(el, sectie.nextSibling);
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.peil) start(b.dataset.peil);
      else if (b.dataset.peilantw != null) antwoord(b.dataset.peilantw);
      else if (b.id === 'peilStuur') antwoord(document.getElementById('peilIn').value);
    });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'peilIn') antwoord(e.target.value); });
    return el;
  }
  var vul = function (html) { document.getElementById('peilInhoud').innerHTML = html; };

  /* De vakken komen van de server. Een lopende check of een uitslag blijft staan. */
  function toon(vakken) {
    kaart = kaart || maak();
    if (!kaart) return;
    kaart.hidden = !vakken.length && !document.getElementById('peilInhoud').firstChild;
    /* Dezelfde vakken: laat de knoppen staan. Het dagplan ververst vaker, en een knop die
       onder een tik wordt vervangen slikt die tik in. */
    var lijst = JSON.stringify(vakken);
    if (lijst === getoond) return;
    getoond = lijst;
    document.getElementById('peilKeuze').innerHTML = vakken.map(function (v) {
      return '<button class="knop stil" type="button" data-peil="' + esc(v) + '">' + esc(vakNaam(v)) + '</button>';
    }).join('');
  }

  function vraag(d) {
    stand = d;
    document.getElementById('peilKeuze').hidden = true;
    vul('<div class="sec" id="peilStand">' + esc(vakNaam(d.vak)) + ' · stap ' + d.stap + ' van hooguit ' + d.hooguit + '</div>' +
      '<div class="vraagblok" id="peilVraag" tabindex="-1">' + esc(d.vraag) + '</div>' +
      (d.opties && d.opties.length
        ? '<div class="opties">' + d.opties.map(function (o) { return '<button class="knop stil" type="button" data-peilantw="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>'
        : '<div class="rij"><input class="veld" id="peilIn" aria-labelledby="peilVraag" placeholder="Jouw antwoord"><button class="knop" id="peilStuur" type="button">Antwoord</button></div>') +
      '<div class="rij ds-inhoud-mt60"><button class="knop stil" type="button" data-peilantw="">Weet ik nog niet</button></div>');
    (document.getElementById('peilIn') || document.getElementById('peilVraag')).focus();
  }

  function klaar(d) {
    stand = null;
    vul('<div class="uitslag" id="peilUit" tabindex="-1"><b>' + esc(d.slot) + '</b>' +
      (d.getoond.length ? '<br>Dit liet je zien: ' + esc(d.getoond.map(function (x) { return x.naam; }).join(', ')) + '. Wat daaronder ligt, sla je over.' : '') +
      '<br>' + esc(d.eerlijk) + '</div>');
    document.getElementById('peilUit').focus();
    document.getElementById('peilKeuze').hidden = false;
    RTGSchool.toonDag();
  }

  async function start(vak) {
    try { vraag(await api('/api/leerstof/peiling', { vak: vak })); } catch (e) { meld(e.message); }
  }
  async function antwoord(a) {
    if (!stand || stand.bezig) return;
    stand.bezig = true;
    try {
      var d = await api('/api/leerstof/peiling-antwoord', { nr: stand.nr, antwoord: a });
      if (d.klaar) klaar(d); else vraag(d);
    } catch (e) { if (stand) stand.bezig = false; meld(e.message); }
  }

  window.RTGSchoolPeiling = { toon: toon };
})();
