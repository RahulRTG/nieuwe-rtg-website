/* Standaardwaarden voor elk partnerbedrijf: lege collecties, sector-specifieke
   velden (kamers/deuren/minibar, tafels, events, vloot+tarief), de ledenprijs-
   garantie op de menukaart en het verplichte Salon-profiel. Draait bij het
   opstarten (migratie van bestaande zaken) en voor elke nieuw goedgekeurde
   partner. Afgesplitst uit server.js; db en ledenPrijs komen via de context. */
const { demoAan } = require('./demostand');
/* Voorbeeldvloot voor Magnaat Test. Een echte vervoerder begint zonder vloot en
   zonder tarief; staat het voorbeeld er nog precies zo, dan gaat het weg. */
const vlootVan = jet => jet
  ? [{ id: 'v1', name: 'Cessna Citation XLS', plate: 'PH-RTG', seats: 8, active: true },
     { id: 'v2', name: 'Embraer Phenom 300', plate: 'PH-RTE', seats: 9, active: true }]
  : [{ id: 'v1', name: 'Mercedes S-klasse', plate: 'RT-01-GX', seats: 3, active: true },
     { id: 'v2', name: 'Mercedes V-klasse', plate: 'RT-02-GX', seats: 6, active: true }];
const tariefVan = jet => jet ? { start: 0, perKm: 9, minimum: 7500 } : { start: 15, perKm: 2.4, minimum: 25 };
const gelijk = (a, b) => JSON.stringify(a) === JSON.stringify(b);
module.exports = ({ db, ledenPrijs }) => {
function ensureSupplierDefaults(s) {
  if (!Array.isArray(s.menu)) s.menu = [];
  // De ophaal/bezorgdienst: horeca en zelfstandigen kunnen een eigen
  // bezorg-assortiment voeren, los van de menukaart ter plaatse.
  if (!s.bezorg || typeof s.bezorg !== 'object') s.bezorg = { aan: false, ophalen: true, bezorgen: true, producten: [] };
  if (s.type === 'activiteit' && !Array.isArray(s.activiteiten)) s.activiteiten = [];
  // de eigen transferdienst: prijs 0 = inclusief bij het ticket, anders het
  // afgesproken vaste bedrag per rit
  if (s.type === 'activiteit' && (!s.transfer || typeof s.transfer !== 'object')) s.transfer = { aan: false, prijs: 0 };
  if (s.type === 'verhuur' && !Array.isArray(s.autos)) s.autos = [];
  if (s.type === 'charter' && !Array.isArray(s.boten)) s.boten = [];
  if (s.type === 'vastgoed' && !Array.isArray(s.panden)) s.panden = [];
  if (s.type === 'groothandel' && (!s.groothandel || typeof s.groothandel !== 'object')) s.groothandel = { functies: {}, producten: [] };
  if (!Array.isArray(s.bezorg.producten)) s.bezorg.producten = [];
  if (!Array.isArray(s.photos)) s.photos = [];
  if ((s.type === 'hotel' || s.type === 'apartment') && !Array.isArray(s.rooms)) s.rooms = [];
  if (s.type === 'apartment' && !Array.isArray(s.doors)) s.doors = [];
  if ((s.type === 'hotel' || s.type === 'apartment') && !Array.isArray(s.minibar))
    s.minibar = !demoAan() ? [] : [
      { id: 'mb1', name: 'Mineraalwater', price: 5 },
      { id: 'mb2', name: 'Frisdrank', price: 6 },
      { id: 'mb3', name: 'Mini-drank', price: 12 },
      { id: 'mb4', name: 'Snack', price: 7 }
    ];
  for (const r of (s.rooms || [])) if (!r.hk) r.hk = { status: 'schoon' };
  if (!s.settings) s.settings = { ordersOpen: true, reservationsOpen: true };
  /* Connection-programma's worden hier niet automatisch aangezet. Afwezig is
     bewust dezelfde betekenis als expliciet uit; deelname vraagt een keuze van
     de partner en mag niet uit een algemene reserveringsinstelling volgen. */
  if (!s.settings.connectionParticipation) s.settings.connectionParticipation = { version: 1, programs: {} };
  // land van het bedrijf (voor btw, alcoholgrens en het zoeken op land in de
  // RTFoundation-vacatures). RTG is internationaal; onze demopartners staan op
  // Ibiza en horen dus bij Spanje.
  if (!s.settings.land) s.settings.land = /ibiza|spanje|spain|españa/i.test(s.city || '') ? 'ES' : 'NL';
  const caps = ((db.data.supplierTypes || {})[s.type] || {}).caps || [];
  if (caps.includes('menu') && !Array.isArray(s.tables))
    s.tables = !demoAan() ? [] : [1, 2, 3, 4, 5, 6].map(n => ({ id: 't' + n, name: 'Tafel ' + n, seats: n % 3 === 0 ? 6 : n % 2 === 0 ? 4 : 2, status: 'vrij' }));
  // horecazaken kunnen events organiseren (het Kantoor maakt ze, leden melden zich aan)
  if (['restaurant', 'bar', 'club'].includes(s.type) && !Array.isArray(s.events)) s.events = [];
  if (['restaurant', 'bar', 'club'].includes(s.type) && !s.dailyMeps) s.dailyMeps = {}; // dagelijkse mise en place (a la carte)
  for (const e of (s.events || [])) {
    if (!Array.isArray(e.runsheet)) e.runsheet = [];
    for (const it of e.runsheet) if (typeof it.daysBefore !== 'number') it.daysBefore = 0;
    if (!e.catering) e.catering = { mode: 'geen', itemIds: [], note: '' };
    if (!Array.isArray(e.allergies)) e.allergies = [];
  }
  // elk gerecht hoort bij een werkplek: de keuken of de bar; de manager kan
  // dit per item omzetten onder Menu. Bars/clubs bereiden standaard aan de bar.
  for (const m of (s.menu || [])) {
    // ledenprijsgarantie: publieke prijs als referentie, ledenprijs nooit hoger
    if (typeof m.publiekePrijs !== 'number' || m.publiekePrijs < 0) m.publiekePrijs = Math.max(0, Number(m.price) || 0);
    m.price = ledenPrijs(m.publiekePrijs, m.price);
    if (m.station !== 'keuken' && m.station !== 'bar')
      m.station = (s.type === 'bar' || s.type === 'club') ? 'bar' : 'keuken';
    /* BEVAT DIT ALCOHOL? Dat is een EIGENSCHAP van het gerecht en geen gevolg
       van waar het wordt gemaakt.

       De leeftijdspoort in kern/lidacties/bestellen.js las hiervoor de
       WERKPLEK: alles met `station: 'bar'` gold als alcohol. In een restaurant
       klopt dat ongeveer, want daar staat alleen drank aan de bar. In een bar
       of club krijgt ELK item die werkplek -- de regel hierboven zet hem zo --
       en dan telt een Virgin Colada 0% als alcohol, en de patatas bravas ook.
       Een zestienjarige kon aan een strandbar geen frietjes bestellen.

       De standaard blijft met opzet STRENG: wat we niet weten van een bar-item
       telt als alcohol. Fout gokken naar de milde kant betekent drank aan een
       minderjarige; fout gokken naar de strenge kant is lastig maar veilig. Wat
       de zaak zelf opgeeft wint, en een item dat zichzelf alcoholvrij noemt ook
       -- dat is geen gok maar wat er op de kaart staat. */
    if (typeof m.alcohol !== 'boolean') {
      const t = ((m.cat || '') + ' ' + (m.name || '') + ' ' + (m.desc || '')).toLowerCase();
      const vrij = /alcoholvrij|zonder alcohol|non-?alcoholic|mocktail|virgin|0\s*%|0\.0/.test(t);
      m.alcohol = m.station === 'bar' && !vrij;
    }
    // binnen de keuken: de sectie (warme kant, koude kant, snacks, dessert)
    if (m.station === 'keuken' && !['warm', 'koud', 'snack', 'dessert'].includes(m.sectie)) {
      const t = ((m.cat || '') + ' ' + (m.name || '') + ' ' + (m.desc || '')).toLowerCase();
      m.sectie = /dessert|zoet|wagashi|matcha|ijs|patisserie|sweet|taart/.test(t) ? 'dessert'
        : /sashimi|salade|koud|tartaar|carpaccio|oester|ceviche/.test(t) ? 'koud'
        : /snack|bites|friet|fries|nacho|bitterbal|kroket/.test(t) ? 'snack' : 'warm';
    }
  }
  /* De partnervergoeding over omzet is nul (kern/commercie/vergoeding.js). Hier
     stond 0.12 als terugval; dat was het vierde antwoord op dezelfde vraag,
     naast de boardroomknop, de seed-tarieven en de 10% in Thuis. Het veld blijft
     bestaan omdat opgeslagen zaken het dragen, maar niemand rekent er meer mee:
     commissieVoor() geeft nul, wat hier ook staat. */
  if (typeof s.rate !== 'number') s.rate = 0;
  // vervoerders: met een vloot en een tarief krijgt elke rit direct een vaste
  // nettoprijs krijgt en het kantoor voertuigen aan chauffeurs kan koppelen
  const caps2 = db.capsVan(s);
  if (caps2.includes('rides')) {
    const jet = s.type === 'jet';
    s.settings = s.settings || {};
    if (demoAan()) {
      if (!Array.isArray(s.fleet)) s.fleet = vlootVan(jet);
      if (!s.settings.tarief) s.settings.tarief = tariefVan(jet);
    } else {
      const voorbeeld = gelijk(s.fleet, vlootVan(jet));
      if (voorbeeld || !Array.isArray(s.fleet)) s.fleet = [];
      if (voorbeeld && gelijk(s.settings.tarief, tariefVan(jet))) delete s.settings.tarief;
    }
  }
  // verplicht onderdeel van elk RTG-partnerschap: een bedrijfsaccount op De
  // Salon, met volgers en marketinggereedschap (folders, aanbiedingen, polls)
  if (!s.salon) s.salon = { bio: '', foto: null, volgers: [], sinds: new Date().toISOString() };
  if (!Array.isArray(s.salon.volgers)) s.salon.volgers = [];
  // De ondernemer-poort: bestaande zaken zijn online (undefined telt als aan);
  // alleen een nieuw goedgekeurde partner krijgt online === false meegegeven en
  // moet eerst door de poort (Salon-pagina + rondleidingen). De rondleiding-
  // stempels leven hier zodat de app ze kan aftikken.
  if (s.online === undefined) s.online = true;
  if (!s.rondleiding || typeof s.rondleiding !== 'object') s.rondleiding = {};
}
  return ensureSupplierDefaults;
};
