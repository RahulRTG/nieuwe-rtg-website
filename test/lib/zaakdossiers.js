'use strict';
/* WAT EEN LID BIJ DE ZAKEN ACHTERLAAT, DEEL TWEE. ./zaaksporen.js loopt langs wat een lid
   vroeg, schreef en bestelde. Deze wandeling loopt langs wat een zaak zelf over hem
   bijhoudt en wat zij voor hem klaarhoudt: een vaste afspraak, een wachtlijst, het dossier
   van de modezaak, het gastprofiel van een restaurant, een bezorging met zijn adres, de
   gastenlijst van een avond, een hulpvraag aan tafel en een bericht via haar eigen site.

   Dezelfde twee soorten toetsen gebruiken haar: de bezem (test/vergeten.test.js) en de
   schermen (test/vergeten-zaakdossiers-route.test.js). Elke stap MOET landen, en wat er
   over het lid wordt ingetypt is een merkwoord: een stam met de staart van dit lid. */
const dag = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
/* De eerstvolgende werkdag en het eerste tijdvak: een vaste afspraak gaat door de agenda van de
   zaak (kern/vakwerk/agenda.js), en die is in het weekend dicht. */
const werkdag = () => { let n = 1; while (new Date(dag(n) + 'T12:00:00Z').getUTCDay() % 6 === 0) n++; return dag(n); };

/* De modezaak erbij, een bezorgzone voor het restaurant en een eigen site. De zaak zet ook
   haar capaciteit voor RTG Eten: doet zij dat niet, dan legt het werkblad die bij het eerste
   openen aan zonder op te slaan, en op PostgreSQL is dat een 500 (server/kern/eten/partnerwerk.js). */
async function openDossiers(lukt, zaken) {
  const rooster = await lukt('/api/supplier/roster', { code: 'MAISON' });
  const winkel = (await lukt('/api/supplier/login', { code: 'MAISON', staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  await lukt('/api/supplier/horeca/bezorg/zone', { open: true,
    zones: [{ id: 'z1', naam: 'Centrum', postcodes: ['1011'], kosten: 3.5, minimum: 5, gratisVanaf: 40, minuten: 30 }] }, zaken.zaak);
  await lukt('/api/supplier/eten/capaciteit', { wijzig: true, open: true }, zaken.zaak);
  return { ...zaken, winkel, site: (await lukt('/api/supplier/site/genereer', {}, zaken.zaak)).adres };
}

/* `buur` is een ander lid: hij opent de tafel waar dit lid bij aanschuift. */
async function laatDossiers({ lukt, zaken, lid, buur, staart = 'PROEF' }) {
  const { zaak, vak, winkel, site } = zaken, { token, codenaam, key } = lid;
  const woorden = [], uit = { woorden };
  const merk = (stam) => { woorden.push(stam + staart); return stam + staart; };

  /* DE VAKZAAK. De eerste afspraak gaat niet door; de volgende plant de zaak zodra zij haar
     bord opent, zolang de vaste afspraak er staat. */
  const dienst = (await lukt('/api/suppliers', {}, token)).suppliers.find((s) => s.code === 'AYAKA').services[0].id;
  const ritme = await lukt('/api/vak/ritme/start', { supplierCode: 'AYAKA', serviceId: dienst, intervalWeken: 1, tijd: '09:00', start: werkdag() }, token);
  uit.ritme = ritme.ritme.id;
  await lukt('/api/supplier/booking/status', { ref: ritme.boeking.ref, status: 'geweigerd' }, vak);
  await lukt('/api/vak/wachtlijst/zet', { supplierCode: 'AYAKA', serviceId: dienst, datum: dag(9) }, token);

  /* DE MODEZAAK: het lid zet iets op zijn lijst en vraagt een paskamer, de winkel schrijft
     maten en een notitie op, legt een stuk apart en stuurt een voorstel. */
  const artikel = (await lukt('/api/retail/catalogus', { supplierCode: 'MAISON' }, token)).artikelen.find((a) => (a.beschikbaar || []).length);
  uit.vsku = artikel.beschikbaar[0].vsku; uit.artikel = artikel.id;
  await lukt('/api/retail/wishlist', { supplierCode: 'MAISON', artikelId: artikel.id }, token);
  await lukt('/api/retail/paskamer', { supplierCode: 'MAISON', vsku: uit.vsku, paskamer: '2' }, token);
  await lukt('/api/supplier/retail/klant/maten', { key, maten: { taille: merk('MAAT') }, voorkeuren: 'Draagt een ' + merk('STOMA') }, winkel);
  await lukt('/api/supplier/retail/klant/notitie', { key, tekst: 'Zoekt iets voor de ' + merk('UITVAART') }, winkel);
  await lukt('/api/supplier/retail/apart', { key, vsku: uit.vsku }, winkel);
  await lukt('/api/supplier/retail/styling', { key, artikelIds: [artikel.id], titel: 'Voor u', bericht: 'Voor bij de ' + merk('ROUWBAND') }, winkel);

  /* HET RESTAURANT: het gastprofiel dat de bediening bijhoudt (op naam, in kleine letters). */
  await lukt('/api/supplier/horeca/gast', { naam: codenaam, allergie: merk('GLUTEN'), voorkeur: 'Aan de ' + merk('HOEKTAFEL'),
    notitie: 'Kwam met een ' + merk('VERPLEGER'), bezoek: true }, zaak);

  /* RTG ETEN: een bezorging op zijn adres, geleverd en met een klacht, en iets om af te halen
     waar de zaak nog aan moet beginnen. Geen van beide is betaald, dus beide rekeningen staan
     nog open. */
  const kaartje = await lukt('/api/gegevens/start', { soort: 'bezorging' }, token);
  if (kaartje.id) await lukt('/api/gegevens/zeg', { id: kaartje.id, tekst: 'Damstraat 1, 1011AB Amsterdam' }, token);
  const gerecht = (await lukt('/api/gast/bezorg/kaart', { zaak: 'KIKUNOI' }, token)).kaart
    .filter((x) => !x.alcohol && !x.uitverkocht).sort((a, b) => b.centen - a.centen)[0];
  uit.gerecht = gerecht.id;
  const buitenshuis = async (kanaal, velden) => (await lukt('/api/gast/' + kanaal + '/bestel', { zaak: 'KIKUNOI', idem: kanaal + '-' + staart,
    items: [{ itemId: gerecht.id, aantal: 2, notitie: velden.notitie }], ...velden }, token)).rekening.rekeningId;
  uit.bezorging = await buitenshuis('bezorg', { postcode: '1011AB', adres: 'Damstraat 18 ' + merk('ACHTERHUIS'), opmerking: 'Bel bij ' + merk('BUURVROUW'),
    allergie: merk('SCHELPDIER'), notitie: 'Zonder ' + merk('KNOFLOOK') });
  await lukt('/api/gast/eten/probleem', { zaak: 'KIKUNOI', rekeningId: uit.bezorging, tekst: 'Mijn dochter vond een ' + merk('HAARSPELD') }, token);
  for (const status of ['geaccepteerd', 'in-bereiding', 'klaar', 'overgedragen', 'onderweg', 'geleverd']) await lukt('/api/supplier/eten/status', { rekeningId: uit.bezorging, status }, zaak);
  uit.afhaal = await buitenshuis('afhaal', { opmerking: 'Mijn ' + merk('OPPAS') + ' haalt het op', allergie: merk('SELDERIJ'), notitie: 'Met ' + merk('RIETJE') });

  /* EEN TAFEL VAN EEN ANDER: de buur zit er, dit lid schuift aan en bestelt mee. */
  const plek = 'Tafel ' + staart;
  const qr = (await lukt('/api/supplier/horeca/gast/qr', { tafel: plek }, zaak)).token;
  const stoel = async (wie) => (await lukt('/api/gast/aanschuiven', { token: qr }, wie)).sleutel;
  const vanBuur = await stoel(buur), vanLid = await stoel(token);
  const bestel = (sleutel, notitie, allergie, tok) => lukt('/api/gast/bestel', { sleutel, allergie, items: [{ itemId: gerecht.id, aantal: 1, notitie }] }, tok);
  uit.tafel = (await bestel(vanBuur, 'Gewoon zoals op de kaart', '', buur)).rekening.rekeningId;
  await bestel(vanLid, 'Fijn gesneden voor mijn ' + merk('KUNSTGEBIT'), merk('LUPINE'), token);

  /* DE BEL EN DE WERKLIJST: een aanvraag die een medewerker doorzet, en een bericht via de
     eigen site van de zaak. Geen van beide meldingen noemt een codenaam. */
  uit.reservering = (await lukt('/api/reserveer', { supplierCode: 'KIKUNOI', datum: dag(40), tijd: '18:45', personen: 3 }, token)).reservering.id;
  await lukt('/api/supplier/reservering/doorzetten', { id: uit.reservering, reden: 'Er komt een ' + merk('GEBARENTOLK') + ' mee' }, zaak);
  await lukt('/api/browser/bericht', { adres: site, soort: 'vraag', idem: 'web-' + staart, tekst: 'Kan mijn moeder met haar ' + merk('INFUUS') + ' bij u terecht?' }, token);

  /* EEN HULPVRAAG AAN TAFEL. */
  await lukt('/api/aandacht', { supplierCode: 'KIKUNOI', table: 'Tafel 4', reden: 'Mijn man heeft een ' + merk('AANVAL') }, token);

  /* TWEE AVONDEN: een die al geweest is en een die nog komt. De komende is vol, en dit lid
     staat ook nog op de wachtlijst voor een plek erbij. */
  const avond = async (naam, date, capacity) => {
    const id = (await lukt('/api/supplier/event', { action: 'add', event: { name: naam, date, time: '20:00', capacity } }, zaak)).events[0].id;
    await lukt('/api/supplier/event', { action: 'publish', id }, zaak);
    await lukt('/api/event/rsvp', { supplierCode: 'KIKUNOI', eventId: id, qty: 2 }, token);
    return id;
  };
  uit.geweest = await avond('Proeverij ' + staart, dag(-20), 8);
  uit.komend = await avond('Wijnavond ' + staart, dag(30), 2);
  await lukt('/api/wachtlijst', { supplierCode: 'KIKUNOI', eventId: uit.komend }, token);
  return uit;
}

/* EN DAARNA WERKEN DE ZAKEN DOOR: elk scherm waar iets van hem op stond gaat weer open. Het
   vakbord staat hier niet bij. Dat openen plant de volgende vaste afspraak in, en elke toets
   doet het zelf, op het moment waarop zij daarna kijkt. */
async function leefDoorDossiers({ lukt, zaken }) {
  await lukt('/api/supplier/retail', {}, zaken.winkel);
  await lukt('/api/supplier/horeca/gasten', {}, zaken.zaak);
  await lukt('/api/supplier/eten/werkblad', { rol: 'management' }, zaken.zaak);
  await lukt('/api/supplier/aandacht', {}, zaken.zaak);
}

module.exports = { openDossiers, laatDossiers, leefDoorDossiers };
