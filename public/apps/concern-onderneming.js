/* Concern (scherm): WELKE ONDERNEMING, EN WELKE ZAAK, ACHTER DEZE ENTITEIT.

   WAAROM DIT VAK ER IS. Werk OS stuurt een eigenaar hierheen: "wijs in Concern uw
   onderneming aan en koppel daar de zaak waar u beheerder van bent". Factureren uit
   een werkruimte en het meelezen van de zaak lopen namelijk langs werkruimte,
   entiteit, onderneming en zaak. De twee routes bestonden, maar geen enkel scherm
   riep ze aan: wie de keten wilde leggen, kon dat nergens doen.

   EERST ZEGGEN WAT ER VERANDERT, DAN PAS DOEN, net als bij een vestiging
   (./concern-vestigingen.js). Geen van beide koppelingen is op een scherm terug te
   draaien, dus een misklik mag er geen leggen. Wie wat mag, beslist de server. */
(function () {
  'use strict';
  var GEVOLG = {
    onderneming: function (naam) {
      return 'Onderneming ' + naam + ' bij deze entiteit zetten? U kunt daarna vanuit een werkruimte die aan deze entiteit hangt ' +
        'op naam van haar zaak factureren. Op dit scherm kunt u dit niet ongedaan maken.';
    },
    zaak: function (naam) {
      return 'Zaak ' + naam + ' aan deze onderneming koppelen? De onderneming heet daarna zoals de zaak, en u ziet haar cijfers op ' +
        'Mijn onderneming. Er leest nog niemand mee met een werkruimte. Op dit scherm kunt u dit niet ongedaan maken.';
    }
  };

  function kies(soort, label, rijen, knop, esc) {
    return '<div class="raster r10"><label class="veld">' + label + '<select data-keten-keuze><option value="">Maak een keuze</option>' +
      rijen.map(function (r) { return '<option value="' + esc(r.waarde) + '">' + esc(r.naam) + '</option>'; }).join('') +
      '</select></label></div><div class="rij r8"><button class="knop" type="button" data-keten-knop="' + soort + '">' + knop + '</button></div>';
  }

  /* `mijn` is het antwoord van /api/onderneming/mijn, of null als dat niet lukte. */
  function vak(e, mijn, esc) {
    if (!e) return '';
    var eigen = (mijn && mijn.ondernemingen) || [], binnen;
    var o = eigen.find(function (x) { return x.id === e.onderneming; });
    var bezet = eigen.map(function (x) { return x.zaak && x.zaak.code; });
    var zaken = ((mijn && mijn.zaken) || []).filter(function (z) { return bezet.indexOf(z.code) === -1; });
    if (!mijn) binnen = '<p class="stil">Uw ondernemingen konden niet worden geladen. Vernieuw de pagina.</p>';
    else if (!e.onderneming) {
      binnen = eigen.length
        ? kies('onderneming', 'Uw onderneming', eigen.map(function (x) { return { waarde: x.id, naam: x.naam || 'Onderneming zonder naam' }; }), 'Onderneming aanwijzen', esc)
        : '<p class="stil">U heeft nog geen onderneming bij RTG. <a href="/apps/onderneming.html">Begin er een op Mijn onderneming</a> en kom dan hier terug.</p>';
    } else if (!o) binnen = '<p class="stil">Bij deze entiteit staat een onderneming die niet op uw naam staat.</p>';
    else {
      /* Hij was beheerder van de zaak en is dat niet meer: dan is een nieuwe aanvraag de weg niet. */
      var weg = !o.zaak && o.zaakVervallen;
      binnen = '<div class="regel"><strong>' + esc(o.naam || 'Onderneming zonder naam') + '</strong><span class="sp"></span>' +
        '<span class="meta">' + (o.zaak ? 'zaak ' + esc(o.zaak.code) : weg ? 'niet meer gekoppeld' : 'nog geen zaak') + '</span></div>';
      if (weg) binnen += '<p class="stil r8">' + esc(weg.uitleg) + '</p><p class="stil r8">' + esc(weg.hoe) + '</p>';
      if (o.zaak) binnen += '<p class="stil r8">Of de afdelingen van deze zaak met een werkruimte meelezen, zet u in <a href="/apps/werk.html">Werk OS</a> aan: Uitgaven, &ldquo;Zaak laten meelezen&rdquo;.</p>';
      else if (zaken.length) binnen += kies('zaak', 'Zaak waar u beheerder van bent', zaken.map(function (z) { return { waarde: z.code, naam: z.naam + ' (' + z.code + ')' }; }), 'Zaak koppelen', esc);
      else if (!weg) binnen += '<p class="stil r8">U bent van geen enkele vrije zaak beheerder. <a href="/apps/onderneming.html">Vraag uw zaak aan op Mijn onderneming.</a></p>';
    }
    return '<div class="vak" data-keten data-entiteit="' + esc(e.id) + '" data-onderneming="' + esc(o ? o.id : '') + '"><h2>Onderneming en zaak</h2>' +
      '<p class="subtxt">Een entiteit is uw bedrijf op papier. Uw onderneming is wat u ermee bij RTG doet, en haar zaak is waar u verkoopt.</p>' +
      binnen + '<div data-keten-bevestiging role="status" aria-live="polite"></div></div>';
  }

  function knopen(h) {
    var root = document.querySelector('[data-keten]'), knop = root && root.querySelector('[data-keten-knop]');
    if (!knop) return;
    var soort = knop.getAttribute('data-keten-knop'), keuze = root.querySelector('[data-keten-keuze]');
    var paneel = root.querySelector('[data-keten-bevestiging]');
    keuze.addEventListener('change', function () { paneel.replaceChildren(); });
    knop.addEventListener('click', function () {
      var waarde = keuze.value;
      if (!waarde) { h.meld(soort === 'zaak' ? 'Kies eerst een zaak.' : 'Kies eerst een onderneming.'); return; }
      paneel.innerHTML = '<p class="r8"></p><div class="rij r8"><button class="knop prim" type="button" data-keten-ja>Bevestigen</button>' +
        '<button class="knop" type="button" data-keten-nee>Annuleren</button></div>';
      paneel.querySelector('p').textContent = GEVOLG[soort](keuze.options[keuze.selectedIndex].textContent);
      paneel.querySelector('[data-keten-nee]').addEventListener('click', function () { paneel.replaceChildren(); knop.focus(); });
      paneel.querySelector('[data-keten-ja]').addEventListener('click', async function (ev) {
        ev.target.disabled = true;
        try {
          if (soort === 'zaak') await h.roep('/api/onderneming/koppel', { id: root.getAttribute('data-onderneming'), code: waarde });
          else await h.roep('/api/concern/entiteit/onderneming', { entiteit: root.getAttribute('data-entiteit'), onderneming: waarde });
          h.meld(soort === 'zaak' ? 'Zaak gekoppeld.' : 'Onderneming aangewezen.');
          await h.herlaad();
        } catch (fout) { paneel.textContent = fout.message; }
      });
    });
  }
  window.ConcernOnderneming = { vak: vak, knopen: knopen };
})();
