/* RTMAIL voor de zaak: de bewaartermijn van sollicitatiepost bedienen.

   Sollicitatiepost op de leidingsplek vervalt na een vaste termijn. De manager
   kon dat per bericht verlengen of een juridische hold aanvragen, maar alleen
   via de route: het scherm had er geen knop voor. Dit zijn die twee knoppen,
   bij een geopend bericht van de leidingsplek.

   Het scherm beslist niets. Grondslag en noodzaak zijn verplicht en worden door
   de server getoetst; een hold is een AANVRAAG die het kantoor beoordeelt. De
   keuzes (grondslagen, termijn) komen uit /bewaarbeleid en staan hier niet
   nog een keer. */
(function () {
  'use strict';
  function kies(vraag, lijst) {
    var v = window.prompt(vraag + '\n' + lijst.map(function (g, i) { return (i + 1) + '. ' + g; }).join('\n'), '1');
    if (v == null) return null;
    return lijst[Number(v) - 1] || (lijst.indexOf(v.trim()) >= 0 ? v.trim() : '');
  }
  /* api: de aanroeper van /api/supplier/rtmail/; bericht: het geopende bericht;
     plek: het element waar de knoppen en de melding komen. */
  async function toon(api, bericht, plek) {
    if (!plek || !bericht || !bericht.beperkt) return;
    var beleid;
    try { beleid = (await api('bewaarbeleid', {})).leiding; } catch (e) { return; }
    if (!beleid) return; // geen manager van deze zaak: de server geeft de leidingsplek dan niet mee
    plek.textContent = '';
    var uitleg = document.createElement('p'); uitleg.className = 'meta'; uitleg.textContent = beleid.let;
    var meld = document.createElement('p'); meld.className = 'meta'; meld.setAttribute('role', 'status');
    var lopend = (beleid.verlengingen || []).filter(function (v) { return v.id === bericht.id; })[0];
    if (lopend) meld.textContent = 'Dit bericht is verlengd tot ' + lopend.dagen + ' dagen na binnenkomst (' + lopend.grondslag + ').';
    var langer = document.createElement('button'); langer.className = 'knop rand'; langer.type = 'button';
    langer.textContent = 'Bewaar dit bericht langer';
    langer.addEventListener('click', async function () {
      var dagen = window.prompt('Hoeveel dagen na binnenkomst moet dit bericht bewaard blijven? (' +
        beleid.termijnDagen + ' trekt een verlenging in, hoogstens ' + beleid.maxDagen + ')', '90');
      if (dagen == null) return;
      var grondslag = kies('Op welke grondslag?', beleid.grondslagen || []);
      if (grondslag == null) return;
      var noodzaak = window.prompt('Waarom is langer bewaren nodig?', '');
      if (noodzaak == null) return;
      try {
        var r = await api('leiding/verleng', { id: bericht.id, dagen: Number(dagen), grondslag: grondslag, noodzaak: noodzaak });
        meld.textContent = r.verlenging ? 'Verlengd tot ' + r.verlenging.dagen + ' dagen na binnenkomst.' : 'De verlenging is ingetrokken; de gewone termijn geldt weer.';
      } catch (e) { meld.textContent = e.message; }
    });
    var hold = document.createElement('button'); hold.className = 'knop rand'; hold.type = 'button';
    hold.textContent = 'Vraag een juridische hold aan';
    hold.addEventListener('click', async function () {
      var grondslag = kies('Een hold is een aanvraag; het kantoor beoordeelt hem. Op welke grondslag?', beleid.holdGrondslagen || []);
      if (grondslag == null) return;
      var doel = window.prompt('Waarvoor moet dit bericht bewaard blijven?', '');
      if (doel == null) return;
      var datum = window.prompt('Op welke datum moet de hold opnieuw beoordeeld worden? (JJJJ-MM-DD, hoogstens twaalf maanden vooruit)', '');
      if (datum == null) return;
      try {
        var h = await api('leiding/hold', { id: bericht.id, grondslag: grondslag, doel: doel, herbeoordeling: datum.trim() });
        meld.textContent = 'De hold is aangevraagd. ' + (h.let || '');
      } catch (e) { meld.textContent = e.message; }
    });
    plek.appendChild(uitleg); plek.appendChild(langer); plek.appendChild(hold); plek.appendChild(meld);
  }
  window.RTGMailLeiding = { toon: toon };
})();
