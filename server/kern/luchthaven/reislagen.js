/* Wat de luchthaven van buiten haar eigen domein nodig heeft. Bijna alles is
   LEZEN: de andere delen van een reis, de landregels en tot wanneer het
   paspoort van dit lid geldig is. Eén ding doet iets: `vervoerVan` laat de
   ritten van een hele reis meebewegen (kern/mobiliteit/heelreis-volg), en dat
   gebeurt pas na het akkoord van het lid. (`meldLid` stuurt alleen een bericht.) `kern` is laat gebonden, want deze
   lagen worden later opgebouwd dan de luchthaven. Ontbreekt er een, dan gooit
   de aanroep en zegt het antwoord dat we het niet weten. */
'use strict';

const { agendaLidSleutel } = require('../agenda');

module.exports = kern => ({
  reiswijzerVan: bestemming => kern().reiswijzer(bestemming),
  paspoortTotVan: key => kern().paspoortLevensloop.paspoortVervaldatumVan(key),
  meldLid: (key, title, body) => kern().notify(key, { icon: 'vluchten', title, body, scope: 'vluchten' }),
  vervoerVan: () => kern().mobiliteitReis,
  // de gekoppelde reisverzekeraar, als het lid er een heeft
  polisVan: () => kern().reispolis,
  // wie een vervanger kan zoeken, per soort; elk domein regelt zijn eigen aanvraag
  herstelVan: soort => ({ verblijf: kern().verblijfHerstel, reservering: (kern().ervaringLid || {}).tafelHerstel })[soort] || null,
  /* De bronnen waar een andere vlucht iets mee doet, elk apart zodat een kapotte
     bron met naam gemeld wordt en de rest niet meeneemt. */
  lagenVan: key => ({
    'reizen en verblijven': () => {
      const w = kern().reiswereld.komend(key);
      return Object.assign(w.komend.slice(), { onvolledig: w.stil.length > 0 });
    },
    'tafels en evenementen': () => kern().ervaringLid.agendaVoor(key).dagen.flatMap(d => d.items)
      .filter(i => ['reservering', 'event', 'rit'].includes(i.soort))
      .map(i => ({ soort: i.soort, titel: i.titel, van: i.datum, tijd: i.tijd || null, kenmerk: i.ref,
        link: i.soort === 'reservering' ? '/apps/foodcourt.html' : null })),
    'uw eigen agenda': () => kern().agenda.lijst(agendaLidSleutel(key)).filter(i => !i.gedaan)
      .map(i => ({ soort: 'agenda', titel: i.titel, van: i.datum, tijd: i.tijd, kenmerk: i.id, link: '/apps/agenda.html' }))
  })
});
