/* Wat de luchthaven van buiten haar eigen domein nodig heeft. Bijna alles is
   LEZEN: de andere delen van een reis, de landregels en tot wanneer het
   paspoort van dit lid geldig is. Eén ding doet iets: `vervoerVan` laat de
   ritten van een hele reis meebewegen (kern/mobiliteit/heelreis-volg), en dat
   gebeurt pas na het akkoord van het lid. (`meldLeden` stuurt alleen berichten.) `kern` is laat gebonden, want deze
   lagen worden later opgebouwd dan de luchthaven. Ontbreekt er een, dan gooit
   de aanroep en zegt het antwoord dat we het niet weten. */
'use strict';

const { agendaLidSleutel } = require('../agenda');
const tz = require('../tijdzone');
const V = require('./verbinding');
/* Wat niet doorgaat, hoort niet bij de reis. */
const OVER = ['geweigerd', 'afgewezen', 'geannuleerd', 'no-show', 'uitgecheckt'];

module.exports = (kern, db) => {
  const zaken = () => (db && db.data.suppliers) || [];
  /* Een tijd bij een zaak is de tijd op haar klok. */
  const huis = code => (code && zaken().find(s => s.code === code)) || null;
  const zone = code => (code ? tz.zaakZoneOfHuis(huis(code)) : null);
  return {
    reiswijzerVan: bestemming => kern().reiswijzer(bestemming),
    paspoortTotVan: key => kern().paspoortLevensloop.paspoortVervaldatumVan(key),
    // [wie, titel, tekst]; de vlucht is dan al gewijzigd, dus dit heeft een eigen vastlegging
    meldLeden: lijst => kern().notify.vast(lijst.map(([key, title, body]) => [key, { icon: 'vluchten', title, body, scope: 'vluchten' }])),
    vervoerVan: () => kern().mobiliteitReis,
    // de gekoppelde reisverzekeraar, als het lid er een heeft
    polisVan: () => kern().reispolis,
    /* De stad waar u bent als u ergens landt: RTG Airport is geen stad, en hotels
       en restaurants staan in de stad van de luchthaven. */
    stadVan: plaats => (V.norm(plaats) === V.norm(V.VELD) && (zaken().find(s => s.type === 'luchthaven') || {}).city) || plaats,
    // wie een vervanger kan zoeken, per soort; elk domein regelt zijn eigen aanvraag
    herstelVan: soort => ({ verblijf: kern().verblijfHerstel, reservering: (kern().ervaringLid || {}).tafelHerstel })[soort] || null,
    /* De bronnen waar een andere vlucht iets mee doet, elk apart zodat een kapotte
       bron met naam gemeld wordt en de rest niet meeneemt. */
    lagenVan: key => ({
      'reizen en verblijven': () => {
        const w = kern().reiswereld.komend(key);
        return Object.assign(w.komend.filter(x => !OVER.includes(x.status)).map(x => Object.assign({}, x, { zone: zone(x.plek && x.soort !== 'vlucht' && x.plek.zaak) })), { onvolledig: w.stil.length > 0 });
      },
      'tafels en evenementen': () => kern().ervaringLid.agendaVoor(key).dagen.flatMap(d => d.items)
        .filter(i => ['reservering', 'event', 'rit'].includes(i.soort))
        .map(i => ({ soort: i.soort, titel: i.titel, van: i.datum, tijd: i.tijd || null, kenmerk: i.ref, zone: zone(i.zaak), bestemming: (huis(i.zaak) || {}).city || null, personen: i.personen || null,
          link: i.soort === 'reservering' ? '/apps/foodcourt.html' : null })),
      'uw eigen agenda': () => kern().agenda.lijst(agendaLidSleutel(key)).filter(i => !i.gedaan)
        .map(i => ({ soort: 'agenda', titel: i.titel, van: i.datum, tijd: i.tijd, kenmerk: i.id, link: '/apps/agenda.html' }))
    })
  };
};
