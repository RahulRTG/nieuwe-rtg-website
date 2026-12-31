'use strict';
/* WAT EEN LID VOOR ZICHZELF BEWAART, EN WAT HIJ BIJ ANDERE LEDEN EN OP DE SALON ACHTERLAAT.

   De tweede wandeling van de bezem, naast ./zaaksporen.js. Die loopt langs de boeken van de
   zaken; deze langs zijn eigen laden (medicijnen, notities, doelen, boodschappen), zijn
   agenda, RTG Thuis en wat hij onder andermans werk zette. Dezelfde twee toetsen lezen haar:

   - test/vergeten.test.js veegt daarna door de hele opslag;
   - test/vergeten-eigen-route.test.js vraagt de schermen, op elke opslag, ook PostgreSQL.

   DE WOORDEN DIE HET LID ZELF INTYPT zijn merkwoorden, zoals in ./zaaksporen.js: een stam met
   de staart van dit lid. Elke stap MOET landen (`lukt` eist een 200): een spoor dat er niet
   komt, bewijst later niets.

   Twee leden lopen met elkaar op. `lid` laat de sporen na en `ander` is met wie hij het deed:
   de gast in zijn huis, de genodigde bij zijn afspraak, de vriend van zijn lijstje. */
const assert = require('node:assert/strict');

const { datumIn, plusDagen } = require('../../server/kern/tijdzone');

// 'vandaag' is de dag van het huis, niet die van UTC: na middernacht in Amsterdam is het in UTC nog gisteren
const dag = (n) => plusDagen(datumIn(), n);

/* Twee leden verbinden, zoals leden dat doen: een verzoek en een ja. Een keer is genoeg, ook
   als zij daarna in omgekeerde volgorde langskomen. */
async function verbind(lukt, lid, ander) {
  const a = await lukt('/api/member/connections', {}, lid.token), b = await lukt('/api/member/connections', {}, ander.token);
  if (a.connections.some((c) => c.key === b.me)) return;
  await lukt('/api/member/connect', { key: b.me }, lid.token);
  const r = await lukt('/api/member/connect/respond', { key: a.me, action: 'accept' }, ander.token);
  assert.equal(r.status, 'verbonden', 'de twee leden kennen elkaar');
}

/* ZIJN EIGEN LADEN. Alles hieronder schreef hij voor zichzelf. */
async function eigenLaden({ lukt, lid, ander, merk }) {
  const t = lid.token, uit = {};
  await lukt('/api/medicatie/zet', { naam: merk('MEDICIJN'), sterkte: '5 mg', momenten: ['08:00'], notitie: 'tegen ' + merk('KWAAL') }, t);
  await lukt('/api/gemoed/zet', { stemming: 'zwaar', notitie: 'Slecht geslapen om ' + merk('ZORGEN') }, t);
  await lukt('/api/noodkaart/zet', { contactNaam: 'Oma ' + merk('CONTACT'), contactTel: '0611223344', watNodig: merk('EPILEPSIE'), aan: true }, t);
  await lukt('/api/metingen/zet', { onderwerp: 'slaap', waarde: 5 }, t);
  await lukt('/api/voeding/zet', { wanneer: 'diner', wat: 'Soep met ' + merk('PREI') }, t);
  await lukt('/api/training/zet', { naam: merk('KNIEOEFENING'), dagen: [1, 3] }, t);
  await lukt('/api/notities/bewaar', { titel: 'Thuis', tekst: 'De code is ' + merk('KLUISCODE') }, t);
  uit.lijstje = (await lukt('/api/notities/bewaar', { soort: 'lijst', titel: 'Samen', items: [{ t: merk('BOODSCHAP') }] }, t)).id;
  await lukt('/api/notities/deel', { id: uit.lijstje, codenaam: ander.codenaam }, t);
  uit.lijstVanAnder = (await lukt('/api/notities/bewaar', { soort: 'lijst', titel: 'Van de ander', items: [{ t: 'melk' }] }, ander.token)).id;
  await lukt('/api/notities/deel', { id: uit.lijstVanAnder, codenaam: lid.codenaam }, ander.token);
  await lukt('/api/gedachten/zet', { tekst: 'Ik dacht vandaag aan ' + merk('VERLIES') }, t);
  await lukt('/api/doelen/maak', { titel: 'Minder ' + merk('ROKEN'), reden: 'Voor mijn longen', eenheid: 'per dag', nulmeting: 10, streef: 0, streefOp: dag(90) }, t);
  await lukt('/api/klok/wekker', { tijd: '07:00', label: 'Tijd voor ' + merk('INSULINE') }, t);
  await lukt('/api/gewoonten/maak', { naam: merk('WANDELEN'), waarom: 'Voor het hoofd' }, t);
  await lukt('/api/mall/lijst/nieuw', { naam: 'Cadeau voor ' + merk('TANTE'), soort: 'cadeau' }, t);
  await lukt('/api/home/onderhoud/meld', { titel: merk('LEKKAGE'), plek: 'badkamer', notitie: 'Bij de buren ook' }, t);
  await lukt('/api/home/scene/bewaar', { naam: merk('FILMAVOND'), standen: { 'lamp-woon': { aan: true } } }, t);
  await lukt('/api/avond/voorkeuren', { zet: { waarden: { toegankelijkheid: merk('DOVENTOLK') } } }, t);
  await lukt('/api/ov/regie/zet', { automaat: 'verstoring', aan: false }, t);
  await lukt('/api/member/naam/zet', { codenaam: ander.codenaam, naam: 'Neef ' + merk('BIJNAAM') }, t);
  await lukt('/api/leven/beleid/zet', { stuk: (await lukt('/api/leven/beleid', {}, t)).stukken[0] }, t);
  await lukt('/api/mall/rtf/installeer', { id: (await lukt('/api/mall/rtf/catalogus', {}, t)).items[0].id }, t);
  await lukt('/api/mediaos/lijst/maak', { naam: merk('AFSPEELLIJST') }, t);
  await lukt('/api/galerij/album', { naam: merk('FOTOALBUM') }, t);
  uit.toestel = (await lukt('/api/toestellen/koppel', { naam: merk('HORLOGE') }, t)).sleutel;
  const gelezen = await lukt('/api/reis/invoer/lees', { tekst: 'Vlucht KL1693 op ' + dag(40) + ' van Amsterdam naar Lissabon' }, t);
  await lukt('/api/reis/invoer/bevestig', { id: (gelezen.voorstel || gelezen).id,
    velden: { soort: 'vlucht', titel: 'Naar huis', bestemming: merk('BESTEMMING'), van_datum: dag(40) } }, t);
  uit.mailsleutel = await lukt('/api/member/rtmail/imap/sleutel', { naam: merk('TELEFOON') }, t);
  await lukt('/api/onboarding/opslaan', { velden: { adres: merk('STRAATNAAM') + ' 12' } }, t);
  await lukt('/api/onboarding/paspoort', { nummer: merk('NXPASPOORT'), vervaldatum: '2031-01-01' }, t);
  const versie = (await lukt('/api/onboarding/status', {}, t)).contract.versie;
  await lukt('/api/onboarding/teken', { naam: 'W. ' + merk('TEKENAAR'), akkoord: true, contractVersion: versie }, t);
  await lukt('/api/salon/bio', { bio: 'Ik verzamel ' + merk('VLINDERS') }, t);
  await lukt('/api/connect/signaal', { onderwerp: merk('STERRENKUNDE'), signaal: 'meer' }, t);
  await lukt('/api/connect/noteer', { trede: 'begrepen', onderwerp: merk('BROODBAKKEN') }, t);
  return uit;
}

/* DE AGENDA, IN BEIDE RICHTINGEN: een afspraak voor zichzelf, een waar hij de ander voor
   uitnodigt, en een van de ander waar hij ja op zegt. */
async function inDeAgenda({ lukt, lid, ander, merk, staart }) {
  const t = lid.token, bereik = { van: dag(1), tot: dag(60) }, titel = 'Verjaardag ' + staart;
  await lukt('/api/agenda/bewaar', { titel: 'Controle bij ' + merk('CARDIOLOOG'), datum: dag(20), tijd: '10:00' }, t);
  const chemo = await lukt('/api/agenda/bewaar', { titel: merk('CHEMO'), datum: dag(21), tijd: '09:00', plek: merk('ZAALVIER'), notitie: 'Neem mee: ' + merk('MEENEEM') }, t);
  await lukt('/api/agenda/uitnodig', { id: chemo.id, codenaam: ander.codenaam }, t);
  const feest = await lukt('/api/agenda/bewaar', { titel, datum: dag(22), tijd: '20:00' }, ander.token);
  await lukt('/api/agenda/uitnodig', { id: feest.id, codenaam: lid.codenaam }, ander.token);
  const mijn = (await lukt('/api/agenda/bereik', bereik, t)).items.find((i) => i.titel === titel);
  await lukt('/api/agenda/antwoord', { id: mijn.id, ja: true }, t);
  return { chemo: chemo.id, feest: feest.id };
}

/* RTG THUIS, ALS GAST EN ALS VERHUURDER. Als gast: een verblijf dat voorbij is, met een
   gesprek en een beoordeling over en weer, en een dat nog moet beginnen. Als verhuurder: een
   aanvraag die wacht en een verblijf dat hij toezegde. */
async function inThuis({ lukt, lid, ander, merk }) {
  const huis = async (wie, extra) => (await lukt('/api/thuis/huis', { huis: { titel: 'Finca aan zee', plaats: 'Ibiza', land: 'Spanje',
    type: 'villa', prijs: 100, maxGasten: 4, minNachten: 1, ...extra } }, wie.token)).huis.id;
  const boek = async (wie, id, van, tot, bericht) => (await lukt('/api/thuis/boek', { id, van: dag(van), tot: dag(tot), gasten: 2, bericht }, wie.token)).boeking.ref;
  // sinds 30 december 2026 gaat een verblijf pas door als het via RTG Pay is betaald
  const betaal = async (wie, ref) => { const b = (await lukt('/api/thuis/mijn', {}, wie.token)).reizen.find((r) => r.ref === ref); await lukt('/api/thuis/betaal', { ref, totaal: b.prijsopbouw.totaal }, wie.token); };
  const uit = { vanAnder: await huis(ander, { instant: true }), vanLid: await huis(lid, { instant: false, huisregels: 'De sleutel ligt onder de ' + merk('BLOEMPOT') }) };

  uit.voorbij = await boek(lid, uit.vanAnder, 0, 1, 'Wij komen met een ' + merk('ROLLATOR'));
  await lukt('/api/thuis/bericht', { ref: uit.voorbij, tekst: 'Is er een ' + merk('DREMPEL') + '?' }, lid.token);
  await lukt('/api/thuis/bericht', { ref: uit.voorbij, tekst: 'Nee hoor, ' + lid.codenaam + ', alles is gelijkvloers.' }, ander.token);
  await betaal(lid, uit.voorbij);
  await lukt('/api/thuis/checkin', { ref: uit.voorbij }, lid.token);
  await lukt('/api/thuis/checkuit', { ref: uit.voorbij }, lid.token);
  await lukt('/api/thuis/review', { ref: uit.voorbij, sterren: 2, tekst: 'Mijn dochter viel van de ' + merk('ZOLDERTRAP') }, lid.token);
  await lukt('/api/thuis/review', { ref: uit.voorbij, sterren: 5, tekst: lid.codenaam + ' liet alles netjes achter' }, ander.token);
  uit.open = await boek(lid, uit.vanAnder, 10, 12, 'Graag een ' + merk('BEDHEK'));
  await betaal(lid, uit.open);
  await lukt('/api/thuis/wens', { id: uit.vanAnder }, lid.token);

  uit.toegezegd = await boek(ander, uit.vanLid, 30, 32, 'Mag de hond mee?');
  await lukt('/api/thuis/beslis', { ref: uit.toegezegd, akkoord: true }, lid.token);
  await betaal(ander, uit.toegezegd);
  await lukt('/api/thuis/bericht', { ref: uit.toegezegd, tekst: 'Ja, maar let op de ' + merk('KIPPEN') }, lid.token);
  uit.wacht = await boek(ander, uit.vanLid, 40, 42, '');
  return uit;
}

/* DE SALON VAN EEN ZAAK: een poll, een aanbieding die hij claimde en een die hij al gebruikte,
   en wat de zaak over hem schreef: geplaatst, gepland, en in de titel van een aanbieding. */
async function opDeSalon({ lukt, lid, zaak }) {
  const t = lid.token, plaats = (pad, body) => lukt('/api/supplier/salon/' + pad, body, zaak), uit = {};
  uit.poll = (await plaats('poll', { vraag: 'Rood of wit?', opties: ['Rood', 'Wit'] })).postId;
  await lukt('/api/salon/poll/stem', { postId: uit.poll, optie: 1 }, t);
  uit.deal = (await plaats('deal', { titel: 'Een glas cava', text: 'Bij het diner' })).postId;
  uit.claim = (await lukt('/api/salon/deal/claim', { postId: uit.deal, idem: 'eigensporen-open-' + lid.codenaam }, t)).code;
  uit.dealGebruikt = (await plaats('deal', { titel: 'Een toetje', text: 'Van het huis' })).postId;
  const code = (await lukt('/api/salon/deal/claim', { postId: uit.dealGebruikt, idem: 'eigensporen-klaar-' + lid.codenaam }, t)).code;
  await plaats('deal/redeem', { code, idem: 'eigensporen-kassa-' + lid.codenaam });
  uit.post = (await plaats('post', { text: 'Dank aan ' + lid.codenaam + ' voor de mooie avond' })).postId;
  await lukt('/api/salon/bewaar', { id: uit.post, aan: true }, t);
  const plan = async (lijf) => (await lukt('/api/supplier/pr/plan', { publiceerOp: new Date(Date.now() + 3 * 86400000).toISOString(), ...lijf }, zaak)).campagne.id;
  uit.gepland = await plan({ soort: 'post', tekst: 'Zaterdag kookt ' + lid.codenaam + ' bij ons mee' });
  uit.geplandeDeal = await plan({ soort: 'deal', titel: 'Menu ' + lid.codenaam, tekst: 'Vijf gangen' });
  return uit;
}

/* WERK OS: hij werkt mee in de werkruimte van de ander, met zijn RTG-account eraan, en zette daar
   een project op. (Wie alleen op de wachtlijst staat draagt zijn account pas in productie:
   vergeten-samenloop.pg.test.js.) */
async function inWerkOs({ lukt, lid, ander, merk }) {
  const { werkruimte, beheerToken } = await lukt('/api/bedrijf/werkruimte/maak', { naam: 'Atelier' }, ander.token);
  const { lidId, lidToken } = await lukt('/api/bedrijf/lid/aanmeld', { werkruimte, naam: 'W. ' + merk('WERKNAAM') }, lid.token);
  const beheer = { werkruimte, beheerToken }, zelf = { werkruimte, lidToken };
  await lukt('/api/bedrijf/lid/besluit', { ...beheer, lidId, akkoord: true });
  await lukt('/api/bedrijf/lid/rollen', { ...beheer, lidId, rollen: [{ id: 'projectleider' }] });
  await lukt('/api/bedrijf/lid/koppel', zelf, lid.token);
  const { project } = await lukt('/api/bedrijf/project/maak', { ...zelf, naam: 'Winteretalage' });
  return { beheer, zelf, lidId, projectId: project.id };
}

/* ZIJN EIGEN SITE, twee keer bewaard: de tekst van de eerste keer ligt als oude stand klaar om
   terug te zetten. */
async function opEigenSite({ lukt, lid, merk }) {
  const bewaar = (design) => lukt('/api/site/bewaar', { design }, lid.token);
  const eerst = await bewaar({ titel: 'Mijn hoekje', blokken: [{ type: 'tekst', tekst: merk('EERSTEVERSIE') }] });
  const id = (eerst.design || eerst).id;
  await bewaar({ id, titel: 'Mijn hoekje', blokken: [{ type: 'tekst', tekst: merk('TWEEDEVERSIE') }] });
  return { id };
}

/* Alles achter elkaar. `lid` en `ander` zijn { token, codenaam }, `zaak` is een manager. */
async function laatEigenSporen({ lukt, lid, ander, zaak, staart = 'PROEF' }) {
  const woorden = [];
  const merk = (stam) => { woorden.push(stam + staart); return stam + staart; };
  await verbind(lukt, lid, ander);
  const w = { lukt, lid, ander, zaak, merk, staart };
  return { woorden, laden: await eigenLaden(w), agenda: await inDeAgenda(w), thuis: await inThuis(w), salon: await opDeSalon(w), werk: await inWerkOs(w), site: await opEigenSite(w) };
}

module.exports = { dag, verbind, eigenLaden, laatEigenSporen };
