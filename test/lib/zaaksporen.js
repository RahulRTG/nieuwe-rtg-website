'use strict';
/* WAT EEN LID BIJ DE ZAKEN ACHTERLAAT: een wandeling langs elke plek waar een zaak
   iets van hem in haar boeken krijgt, voor twee toetsen die er elk anders naar kijken.

   - test/vergeten.test.js veegt daarna door de hele opslag;
   - test/vergeten-zaken-route.test.js vraagt de schermen van de zaak en van een ander
     lid, op elke opslag, ook PostgreSQL.

   DE WOORDEN DIE HET LID ZELF INTYPT zijn merkwoorden: een stam met de staart van dit
   lid ("SCHAALDIERPROEF"). Zo'n woord komt nergens anders voor, dus elke vindplaats is
   van hem. Een tweede lid loopt dezelfde weg met een andere staart en moet er na de
   wissing van het eerste nog helemaal staan.

   Elke stap MOET landen (`lukt` eist een 200): een spoor dat er niet komt, bewijst
   later niets. */
const assert = require('node:assert/strict');

/* De managers van de twee zaken, met een merkdossier dat hun agents aan het werk laat. */
async function openZaken(lukt) {
  const baas = async (code) => {
    const rooster = await lukt('/api/supplier/roster', { code });
    return (await lukt('/api/supplier/login', { code, staffId: rooster.staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
  };
  const zaak = await baas('KIKUNOI'), vak = await baas('AYAKA');
  await lukt('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['salon', 'website', 'rtmail'] }, zaak);
  await lukt('/api/supplier/marketing/dossier/zet', { versie: 0, voice: { aanspreekvorm: 'u' }, uitgangen: ['rtmail'] }, vak);
  // een afwezigheidsbericht: het postvak onthoudt dan per afzender dat hij al antwoord kreeg
  await lukt('/api/supplier/rtmail/afwezig', { aan: true, tekst: 'Wij lezen uw bericht morgen.' }, zaak);
  return { zaak, vak };
}

/* EN DAARNA GAAT HET BIJ DE ZAKEN GEWOON DOOR: een nieuwe post op De Salon, en de afdelingen
   die voorstellen maken uit wat zij over klanten weten. Komt een gewist lid daarin terug, dan
   was er ergens iets blijven staan. */
async function leefDoor({ lukt, zaken }) {
  await lukt('/api/supplier/salon/post', { text: 'Ook op maandag open' }, zaken.zaak);
  for (const stap of ['outreach/openers', 'salon/reacties', 'support/antwoorden', 'support/helpdocs', 'finance/herinneringen', 'research/publiek'])
    await lukt('/api/supplier/marketing/' + stap, {}, zaken.zaak);
  for (const stap of ['pipeline/opvolgen', 'delivery/kickoff', 'delivery/updates', 'support/antwoorden'])
    await lukt('/api/supplier/marketing/' + stap, {}, zaken.vak);
  await lukt('/api/supplier/vak/pro', {}, zaken.vak);
}

async function laatSporen({ lukt, zaken, lid, staart = 'PROEF' }) {
  const { zaak, vak } = zaken, { token, codenaam } = lid;
  const woorden = [];
  const merk = (stam) => { woorden.push(stam + staart); return stam + staart; };
  const uit = { woorden, mall: {} };

  /* DE MALL. Een open vraag, een die het lid aan een zaak gunde (er is dan "nog niets
     geboekt of betaald"), en een die de zaak aannam en afrondde. */
  const vraag = async (wat) => (await lukt('/api/mall/aanvraag', { wat, verdieping: 'eten', plek: 'Ibiza', wanneer: '2027-03-04', budget: 175 }, token)).aanvraag;
  const reageer = async (a) => (await lukt('/api/supplier/mall/aanvraag/reageer',
    { id: a.id, versie: a.versie, tekst: 'Beste ' + codenaam + ', dat kan bij ons: ' + a.wat, prijs: 90 }, zaak)).aanvraag;
  const kies = async (a) => (await lukt('/api/mall/aanvraag/kies', { id: a.id, versie: a.versie, code: 'KIKUNOI' }, token)).aanvraag;
  const behandel = async (a, actie, tekst) => (await lukt('/api/supplier/mall/aanvraag/behandel', { id: a.id, versie: a.versie, actie, tekst }, zaak)).aanvraag;
  uit.mall.open = await vraag('Een diner zonder ' + merk('SCHAALDIER') + ' voor twee');
  uit.mall.gegund = await kies(await reageer(await vraag('Een tafel met ' + merk('HULPHOND') + ' erbij')));
  const klus = await behandel(await kies(await reageer(await vraag('Een taart voor de ' + merk('BRUILOFT') + ' van mijn zus'))), 'aanvaard');
  uit.mall.klus = await behandel(klus, 'afronden', 'Afgesproken met ' + codenaam);
  await lukt('/api/supplier/marketing/outreach/openers', {}, zaak);
  /* En een waar nog geen voorstel over is: van de andere onthoudt de balie dat ze er al
     een maakte, en dan bewijst een nieuwe druk op de Opener Writer niets. */
  uit.mall.vers = await vraag('Een plek voor mijn ' + merk('GELEIDEHOND') + ' bij het diner');

  /* EEN BESTELLING, HAAR BEOORDELING, en het antwoord van de zaak eronder. */
  const kaart = (await lukt('/api/supplier/state', {}, zaak)).state.menu;
  const gerecht = kaart.find((m) => !m.alcohol && m.station !== 'bar') || kaart[0];
  uit.bestelling = (await lukt('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: gerecht.id, qty: 1 }], achteraf: true, allergyNote: 'let op: ' + merk('LATEX') }, token)).order.ref;
  await lukt('/api/order/pay', { ref: uit.bestelling }, token);
  for (const status of ['in bereiding', 'klaar', 'geserveerd']) await lukt('/api/supplier/order/status', { ref: uit.bestelling, status }, zaak);
  await lukt('/api/review', { soort: 'order', ref: uit.bestelling, score: 2, tekst: 'Mijn zoon kreeg ' + merk('NOTEN') + ' in zijn eten' }, token);
  uit.beoordeling = (await lukt('/api/supplier/state', {}, zaak)).state.reviews.recent.find((r) => r.tekst.includes('NOTEN' + staart)).id;
  await lukt('/api/supplier/review/reageer', { id: uit.beoordeling, tekst: 'Dat spijt ons, ' + codenaam + '. We nemen contact op.' }, zaak);

  /* DE VAKZAAK: een offerte die een klus wordt en een die openstaat, een notitie in het
     klantenboek, een mail die in de conceptenlade blijft liggen, en een beoordeling. */
  const offerte = async (omschrijving) => (await lukt('/api/vak/offerte/vraag', { supplierCode: 'AYAKA', omschrijving }, token)).offerte.id;
  uit.offerte = await offerte('De badkamer aanpassen voor de ' + merk('ROLSTOEL') + ' van oma');
  await lukt('/api/supplier/vak/offerte/antwoord', { id: uit.offerte, toelichting: 'Zoals besproken met ' + codenaam,
    regels: [{ omschrijving: 'Drempel weg vanwege ' + merk('HEUP'), aantal: 1, stuk: 900 }] }, vak);
  uit.klus = (await lukt('/api/vak/offerte/akkoord', { id: uit.offerte }, token)).boeking.ref;
  uit.offerteOpen = await offerte('Een traplift voor mijn ' + merk('TRAPLIFT'));
  await lukt('/api/supplier/vak/klantnotitie', { codenaam, tekst: 'Oma heeft ' + merk('MSNOTITIE') }, vak);
  const lade = async () => (await lukt('/api/supplier/rtmail/concepten', {}, vak)).concepten.length;
  const voor = await lade();
  await lukt('/api/supplier/marketing/delivery/kickoff', {}, vak);
  for (const v of (await lukt('/api/supplier/marketing/balie', {}, vak)).voorstellen.filter((x) => x.status === 'wacht'))
    await lukt('/api/supplier/marketing/balie/beslis', { id: v.id, actie: 'goedkeuren' }, vak);
  assert.equal(await lade(), voor + 1, 'er ligt een mail aan dit lid klaar die niet verstuurd is');
  await lukt('/api/supplier/booking/status', { ref: uit.klus, status: 'afgerond' }, vak);
  await lukt('/api/vak/review', { supplierCode: 'AYAKA', ref: uit.klus, sterren: 4, tekst: 'Netjes gewerkt rond de ' + merk('ZUURSTOF') }, token);

  /* DE BEL, DE GASTLIJN EN DE VOLGERS. */
  await lukt('/api/partner/chat/send', { supplierCode: 'KIKUNOI', dept: 'Team', text: 'Is er plek voor een ' + merk('KINDERWAGEN') + '?' }, token);
  const lijn = (await lukt('/api/supplier/state', {}, zaak)).state.guestChats.find((g) => g.codename === codenaam);
  await lukt('/api/supplier/chat/send', { key: lijn.key, text: 'Dag ' + codenaam + ', dat is geen probleem.' }, zaak);
  await lukt('/api/reserveer', { supplierCode: 'KIKUNOI', datum: '2027-03-05', tijd: '19:15', personen: 2, notitie: 'graag bij de ' + merk('RAAM') }, token);
  await lukt('/api/salon/volg', { code: 'KIKUNOI' }, token);
  uit.zaakPost = (await lukt('/api/supplier/salon/post', { text: 'Een nieuw wintermenu' }, zaak)).postId;
  await lukt('/api/salon/reageer', { id: uit.zaakPost, tekst: 'Klinkt goed, ' + merk('WINTER') + '!' }, token);

  /* EN EEN MAIL VAN HET LID AAN DE ZAAK. Die ligt in het postvak, en wat daarmee gebeurt
     is een apart besluit; zie de uitzondering in test/vergeten.test.js. */
  const mail = await lukt('/api/member/rtmail/concept/bewaar', { naar: 'kikunoi@partner.rtg', onderwerp: 'Vooraf', tekst: 'Er komt een ' + merk('POSTVAK') + ' mee' }, token);
  await lukt('/api/member/rtmail/concept/verstuur', { id: mail.concept.id }, token);
  // en wat hij in zijn eigen postvak klaarzette: een concept aan een vriend en een ondertekening
  await lukt('/api/member/rtmail/concept/bewaar', { naar: 'een-vriend@rtgpass.rtg', onderwerp: 'Nog afmaken', tekst: 'Over de ' + merk('OPERATIE') }, token);
  await lukt('/api/member/rtmail/handtekening', { tekst: 'Groet van ' + merk('KOOR') }, token);
  return uit;
}

module.exports = { openZaken, laatSporen, leefDoor };
