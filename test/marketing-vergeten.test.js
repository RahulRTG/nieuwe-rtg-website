/* VERGETEN BIJ EEN ZAAK (AVG art. 17; MARKETING.md par. 3.2). Wie "verwijder
   mijn gegevens" kiest, staat daarna bij geen zaak meer aangemeld, en is uit de
   voorstellen op de marketingbalie verdwenen met alles wat hij schreef. Wat de
   zaak besloot blijft staan, en van een andere klant blijft alles staan.

   De wissers zelf staan hier; dat de route ze ook aanroept bewaken
   test/zaakpost-gast-routes.test.js en de bezem van test/vergeten.test.js.
   Draai: node --test test/marketing-vergeten.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const S = path.join(__dirname, '..', 'server', 'kern');
const keten = require('../server/lib/keten');
const WCN = 'Gouden Ibis · AEF1', BCN = 'Stille Reiger · 77B0';
const WILMA = 'user-901', BRAM = 'user-902';

/* `leestMee`: welke Werk OS-werkruimtes nu voor de zaak meelezen (server/kern/marketing/balie-bron.js).
   `merk`: het merkdossier, dat alleen een gewoon marketingvoorstel nodig heeft. */
const MERK = { versie: 1, uitgangen: ['salon', 'website'] };
function opzet(leestMee = ['W1A2B3'], merk = null) {
  const db = { data: {} };
  let opgeslagen = 0;
  const save = () => { opgeslagen++; };
  const journaal = require(path.join(S, 'marketing', 'journaal'))({ db, keten });
  const aanmelding = require(path.join(S, 'marketing', 'aanmelding'))({ db, save });
  /* Elke uitgang is aangesloten en doet niets: hier gaat het om wat er van de klant achterblijft. */
  const doet = () => ({ ok: true, uitkomst: 'gedaan' });
  const uitgangen = Object.fromEntries([...require(path.join(S, 'marketing', 'vorm')).KLANTAFDELINGEN.map((a) => a.uitgang), 'salon', 'website', 'facturen'].map((u) => [u, doet]));
  const balie = require(path.join(S, 'marketing', 'balie'))({ db, save, journaal, dossier: { huidig: () => merk }, meelezers: () => leestMee, uitgangen });
  const zaken = require(path.join(S, 'vergeten', 'zaken'))({ db, save });
  return { db, aanmelding, balie, journaal, zaken, bewaard: () => opgeslagen };
}
const antwoord = (balie, gast, key, vraag, extra, uitgang = 'gastchat') => balie.voorstel('KIKUNOI', { soort: 'antwoord', uitgang, agent: 'ticket-answering',
  concept: 'Dank voor uw bericht.' }, 'ticket-answering', { gastlijn: key, gast, afdeling: 'keuken', vraag, spoed: ['allergie'], ...extra }).voorstel;

test('1. de aanmeldingen en het journaal van een vergeten lid zijn weg, die van een ander niet', () => {
  const { db, aanmelding, zaken } = opzet();
  for (const zaak of ['KIKUNOI', 'HOSHI']) aanmelding.zet(zaak, WCN, true);
  aanmelding.zet('HOSHI', WCN, false);
  aanmelding.zet('KIKUNOI', BCN, true);
  assert.deepEqual(aanmelding.aangemeld('KIKUNOI'), [WCN, BCN].sort());

  assert.equal(zaken.wisBijZaken(WILMA, WCN).aanmeldingen, 3, 'twee zaken en het journaal');
  assert.equal(JSON.stringify(db.data).includes(WCN), false);
  assert.deepEqual(aanmelding.aangemeld('KIKUNOI'), [BCN], 'de zaak telt haar niet meer mee');
  assert.deepEqual(Object.keys(db.data.zaakpost), ['KIKUNOI'], 'een zaak zonder aanmeldingen laat geen lege kaart achter');
  assert.deepEqual(aanmelding.journaalVan(WCN), { regels: 0, klopt: true });
  assert.deepEqual(aanmelding.journaalVan(BCN), { regels: 1, klopt: true });
  assert.equal(zaken.wisBijZaken(WILMA, WCN).aanmeldingen, 0, 'een tweede keer vindt niets meer');
});

test('2. een later lid met dezelfde codenaam erft geen aanmelding', () => {
  const { aanmelding, zaken } = opzet();
  aanmelding.zet('KIKUNOI', WCN, true);
  zaken.wisBijZaken(WILMA, WCN);
  assert.deepEqual(aanmelding.aanmeldingenVan(WCN), []);
  assert.equal(aanmelding.zet('KIKUNOI', WCN, false).aan, false);
  assert.equal(aanmelding.journaalVan(WCN).regels, 0);
});

test('3. een wachtend antwoord vervalt, met een regel in het journaal en zonder haar woorden', () => {
  const { db, balie, journaal, zaken } = opzet();
  const v = antwoord(balie, WCN, 'KIKUNOI|' + WILMA, 'Mijn zoon is allergisch voor noten.');
  assert.equal(zaken.wisBijZaken(WILMA, WCN).voorstellen, 1);
  const na = balie.lijst('KIKUNOI').voorstellen.find((x) => x.id === v.id);
  assert.equal(na.status, 'afgewezen');
  assert.equal(na.besluit.door, 'RTG');
  assert.equal(na.uitgangReden, 'vervallen', 'de zaak leest niet dat juist deze gast zijn gegevens liet verwijderen');
  assert.deepEqual(na.gastlijn, { key: '', gast: '(verwijderd)', afdeling: 'keuken', vraag: '', spoed: [] });
  assert.equal(na.concept, '(op verzoek verwijderd)');
  assert.equal(/noten|allerg/.test(JSON.stringify(db.data)), false, 'ook het spoedwoord zegt iets over haar gezondheid');
  assert.deepEqual(db.data.marketingjournaal.KIKUNOI.map((r) => r.stap).sort(), ['vervallen', 'voorstel']);
  assert.equal(journaal.stand('KIKUNOI').klopt, true, 'de keten van de balie blijft heel');
  assert.equal(balie.beslis('KIKUNOI', { id: v.id, actie: 'goedkeuren' }, 'Mika').status, 409, 'goedkeuren kan niet meer');
});

test('4. een vraag die per mail kwam staat onder haar adres, en gaat ook mee', () => {
  const { db, balie, zaken } = opzet();
  antwoord(balie, 'gouden-ibis-aef1@rtgpass.rtg', 'post:abc', 'Kan ik mijn reservering verzetten?', { afdeling: 'Mijn scheiding en de reservering' }, 'postvak');
  antwoord(balie, 'gouden-ibis-aef10@rtgpass.rtg', 'post:abd', 'Een ander met bijna dezelfde naam.', null, 'postvak');
  assert.equal(zaken.wisBijZaken(WILMA, WCN).voorstellen, 1);
  const tekst = JSON.stringify(db.data.marketingbalie);
  assert.equal(tekst.includes('verzetten'), false);
  assert.equal(tekst.includes('scheiding'), false, 'het onderwerp van een mail schreef zij ook zelf');
  assert.equal(tekst.includes('aef1@'), false);
  assert.ok(tekst.includes('aef10@') && tekst.includes('bijna dezelfde naam'), 'een ander adres blijft staan');
});

test('4b. was het antwoord al verstuurd, dan staat haar adres ook niet meer in de uitkomst', () => {
  /* Voorstellen van voor 22 december 2026 dragen haar adres in de uitkomst; die van
     daarna niet meer (test/zaakpost-gast-routes.test.js). */
  const { db, balie, zaken } = opzet();
  const oud = antwoord(balie, 'gouden-ibis-aef1@rtgpass.rtg', 'post:abc', 'Mag mijn hulphond mee?', null, 'postvak');
  const ander = antwoord(balie, 'stille-reiger-77b0@rtgpass.rtg', 'post:abd', 'Is er parkeerplek?', null, 'postvak');
  const factuur = balie.voorstel('KIKUNOI', { soort: 'factuur', uitgang: 'facturen', agent: 'handmatig', concept: 'Een factuur.' }, 'Mika', { factuur: 'f1' }).voorstel;
  const per = (id) => db.data.marketingbalie.KIKUNOI.find((x) => x.id === id);
  Object.assign(per(oud.id), { status: 'goedgekeurd', uitgevoerd: true, besluit: { door: 'Mika', op: '2026-12-20T10:00:00.000Z' }, uitkomst: 'als antwoord verstuurd in de draad met gouden-ibis-aef1@rtgpass.rtg' });
  Object.assign(per(ander.id), { status: 'goedgekeurd', uitgevoerd: true, uitkomst: 'als antwoord verstuurd in de draad met stille-reiger-77b0@rtgpass.rtg' });
  Object.assign(per(factuur.id), { status: 'goedgekeurd', uitgevoerd: true, uitkomst: 'factuur 2026-9 geboekt voor ' + WCN + ': EUR 90.00' });
  assert.equal(zaken.wisBijZaken(WILMA, WCN).voorstellen, 2);
  const v = balie.lijst('KIKUNOI').voorstellen.find((x) => x.id === oud.id);
  assert.deepEqual([v.status, v.besluit.door, v.uitgevoerd, v.uitkomst], ['goedgekeurd', 'Mika', true, 'uitgevoerd'], 'dat er geantwoord is blijft staan, aan wie niet');
  assert.equal(per(factuur.id).uitkomst, 'factuur 2026-9 geboekt voor (verwijderd): EUR 90.00');
  assert.equal(/gouden|ibis|hulphond/i.test(JSON.stringify(db.data.marketingbalie)), false);
  assert.match(per(ander.id).uitkomst, /stille-reiger-77b0@/, 'de uitkomst bij een ander blijft staan');
});

test('5. elke afdeling: de klant en zijn woorden eruit, het besluit van de zaak blijft', () => {
  const { balie, zaken } = opzet();
  const { KLANTAFDELINGEN } = require(path.join(S, 'marketing', 'vorm'));
  const rij = [];
  for (const a of KLANTAFDELINGEN) for (const klant of [WCN, BCN]) {
    const r = balie.voorstel('KIKUNOI', { soort: a.soorten[0], uitgang: a.uitgang, agent: 'proef', concept: 'Een bericht aan ' + klant }, 'proef',
      { [a.veld]: 'nr-1', werkruimte: 'W1A2B3', klant, omschrijving: 'over de trouwdag van ' + klant });
    assert.ok(r.ok, a.veld + ' ' + JSON.stringify(r));
    assert.ok(balie.beslis('KIKUNOI', { id: r.voorstel.id, actie: 'goedkeuren' }, 'Mika').ok);
    rij.push({ a, klant, id: r.voorstel.id });
  }
  assert.equal(zaken.wisBijZaken(WILMA, WCN).voorstellen, KLANTAFDELINGEN.length);
  const na = balie.lijst('KIKUNOI').voorstellen;
  for (const { a, klant, id } of rij) {
    const v = na.find((x) => x.id === id);
    assert.equal(v.status, 'goedgekeurd', a.veld + ': wat goedgekeurd was blijft goedgekeurd');
    assert.equal(v.besluit.door, 'Mika');
    if (klant === BCN) { assert.equal(v[a.veld].klant, BCN); assert.match(v.concept, /Stille Reiger/); continue; }
    assert.deepEqual(v[a.veld], { id: '', klant: '(verwijderd)', omschrijving: '' }, 'ook het nummer weg: in haar eigen lijst staat achter dat nummer soms nog een naam');
    assert.equal(v.concept, '(op verzoek verwijderd)');
  }
  assert.equal(JSON.stringify(na).includes(WCN), false);
});

test('6. een voorstel dat haar alleen noemt, verliest alleen haar naam', () => {
  const { balie, zaken } = opzet();
  const maak = (nr) => balie.voorstel('KIKUNOI', { soort: 'herinnering', uitgang: 'facturen', agent: 'invoice-chaser',
    concept: 'Beste ' + WCN + ', factuur ' + nr + ' staat nog open.' }, 'invoice-chaser', { factuur: 'f' + nr, nummer: nr });
  const weg = maak('2026-13'), r = maak('2026-14');
  assert.equal(balie.beslis('KIKUNOI', { id: weg.voorstel.id, actie: 'goedkeuren' }, 'Mika').voorstel.uitgevoerd, true);
  zaken.wisBijZaken(WILMA, WCN);
  const klaar = balie.lijst('KIKUNOI').voorstellen.find((x) => x.id === weg.voorstel.id);
  assert.deepEqual([klaar.concept, klaar.versie, klaar.aangepast], ['Beste (verwijderd), factuur 2026-13 staat nog open.', 1, undefined],
    'wat al weg was houdt zijn versie: anders leest het alsof er iets anders is verstuurd dan Mika goedkeurde');
  const v = balie.lijst('KIKUNOI').voorstellen.find((x) => x.id === r.voorstel.id);
  assert.equal(v.concept, 'Beste (verwijderd), factuur 2026-14 staat nog open.');
  assert.equal(v.status, 'wacht', 'de factuur zelf blijft van de zaak');
  assert.equal(v.factuur.nummer, '2026-14');

  /* "Beste (verwijderd)" gaat niet de deur uit: eerst de zin aanpassen. */
  assert.deepEqual(v.treffers.map((t) => [t.id, t.gevonden]), [['lege-plek', ['(verwijderd)']]], 'het voorstel zegt het zelf, voor de manager drukt');
  const doe = (b) => balie.beslis('KIKUNOI', { id: v.id, ...b }, 'Mika'), nee = doe({ actie: 'goedkeuren', versie: 2 });
  assert.deepEqual([nee.status, nee.treffers[0].id], [422, 'lege-plek']);
  // een scherm dat de oude tekst nog open had, zet haar naam niet terug
  const oud = { actie: 'aanpassen', concept: 'Beste ' + WCN + ', factuur 2026-14 staat nog open. Groet.' };
  assert.deepEqual([doe(oud).status, doe({ ...oud, versie: 1 }).status, JSON.stringify(balie.lijst('KIKUNOI')).includes(WCN)], [409, 409, false]);
  assert.equal(v.aangepast.door, 'RTG', 'het scherm ziet er een wijziging van RTG in, en niet van het model');
  assert.deepEqual(doe({ actie: 'aanpassen', versie: 2, concept: 'Goedendag, factuur 2026-14 staat nog open.' }).voorstel.treffers, []);
  assert.equal(doe({ actie: 'goedkeuren', versie: 3 }).ok, true);
});

test('6b. de woorden die de zaak zelf niet wil, blijven aangemerkt als er een naam uit het concept gaat', () => {
  const { db, balie, zaken } = opzet(undefined, MERK);
  const { voorstel: v } = balie.voorstel('KIKUNOI', { soort: 'post', uitgang: 'salon', concept: WCN + ' koos voor onze topdeal.' }, 'Mika');
  const zaakTreffer = { bron: 'zaak', id: 'niet-woorden', regel: 'Woorden die deze zaak niet gebruikt.', gevonden: ['topdeal'] };
  db.data.marketingbalie.KIKUNOI[0].treffers = [zaakTreffer];
  zaken.wisBijZaken(WILMA, WCN);
  const na = balie.lijst('KIKUNOI').voorstellen[0];
  assert.equal(na.id, v.id);
  assert.deepEqual(na.treffers.map((t) => t.id), ['niet-woorden', 'lege-plek'], 'deze laag kent het merkdossier niet en laat die treffer dus staan');
});

test('7. zonder codenaam gebeurt er niets, en er wordt niet apart opgeslagen', () => {
  const { db, aanmelding, zaken, bewaard } = opzet();
  assert.deepEqual(zaken.wisBijZaken(BRAM, null), { aanmeldingen: 0, voorstellen: 0 });
  assert.deepEqual(db.data, {}, 'een leeg huis blijft leeg');
  aanmelding.zet('KIKUNOI', BCN, true);
  const voor = bewaard();
  zaken.wisBijZaken(BRAM, BCN);
  assert.equal(bewaard(), voor, 'kern/vergeten.js legt de hele wissing in een keer vast');
});

test('8. het antwoord van een zaak onder een Salon-post houdt haar codenaam niet vast', () => {
  const db = { data: { posts: [{ id: 'p1', partnerCode: 'KIKUNOI', comments: [
    { id: 'c1', key: WILMA, who: WCN, text: 'Heerlijk!' },
    { id: 'c2', who: 'Kikunoi', zaak: 'KIKUNOI', antwoordOp: 'c1', text: 'Dank voor uw reactie, ' + WCN + '. Wij lezen alles.' },
    { id: 'c3', key: BRAM, who: BCN, text: 'Eens met ' + WCN }] }] } };
  const anoniem = require(path.join(S, 'vergeten', 'anoniem'))({ db, accounts: { emailOf: () => '' } });
  anoniem.anonimiseer(WILMA, WCN, { key: WILMA });
  const [c1, c2, c3] = db.data.posts[0].comments;
  assert.equal(c1.who, '(verwijderd)');
  assert.equal(c2.text, 'Dank voor uw reactie, (verwijderd). Wij lezen alles.');
  assert.equal(c3.who, BCN, 'wat een ander lid schreef blijft van dat lid');
});

/* EEN WERK OS-WERKRUIMTE DIE WORDT VERNIETIGD (kern/tenant/levensloop.js) neemt
   haar kopieen op de balie van een zaak mee: het bewijs zegt dat de gegevens niet
   meer bestaan, en dan staat de vraag van een melder ook niet meer bij een zaak. */
test('9. een vernietigde werkruimte laat geen kopie achter op de balie; die van een andere werkruimte blijft', () => {
  const { db, balie, journaal } = opzet(['W1A2B3', 'W9F9F9']);
  const ticket = (w, vraag) => antwoord(balie, 'Rode Vos', 'ticket:' + w + ':t1', vraag, { werkruimte: w, afdeling: 'Over ' + vraag }, 'tickets');
  const weg = ticket('W1A2B3', 'GEHEIM-A'), blijft = ticket('W9F9F9', 'ANDERS-B');
  const kans = balie.voorstel('KIKUNOI', { soort: 'opvolging', uitgang: 'kansen', agent: 'proef', concept: 'Offerte GEHEIM-A' }, 'proef',
    { kans: 'W1A2B3:k1', werkruimte: 'W1A2B3', klant: 'Atelier GEHEIM-A', omschrijving: 'kassa GEHEIM-A' }).voorstel;
  balie.beslis('KIKUNOI', { id: kans.id, actie: 'goedkeuren' }, 'Mika');
  const chat = antwoord(balie, BCN, 'KIKUNOI|' + BRAM, 'Gewone vraag');
  const { wisRuimtes } = require(path.join(S, 'marketing', 'balie-wissen'))({ db, save: () => {} });

  assert.equal(wisRuimtes([]), 0);
  assert.equal(wisRuimtes(['W0ANDER']), 0, 'een werkruimte zonder kopieen raakt niets');
  assert.equal(wisRuimtes(['W1A2B3']), 2);
  const rij = db.data.marketingbalie.KIKUNOI, per = (id) => rij.find((v) => v.id === id);
  assert.equal(JSON.stringify(rij).includes('GEHEIM-A'), false);
  assert.deepEqual(per(weg.id).gastlijn, { key: '', gast: '(verwijderd)', afdeling: '', vraag: '', spoed: [] });
  assert.deepEqual([per(weg.id).status, per(weg.id).uitgangReden], ['afgewezen', 'de werkruimte waar dit uit kwam is vernietigd']);
  assert.deepEqual([per(kans.id).status, per(kans.id).besluit.door], ['goedgekeurd', 'Mika'], 'wat de zaak besloot blijft staan');
  assert.deepEqual(per(kans.id).kans, { id: '', klant: '(verwijderd)', omschrijving: '' });
  assert.deepEqual([per(blijft.id).status, per(blijft.id).gastlijn.vraag], ['wacht', 'ANDERS-B']);
  assert.deepEqual([per(chat.id).status, per(chat.id).gastlijn.vraag], ['wacht', 'Gewone vraag']);
  assert.equal(journaal.stand('KIKUNOI').klopt, true);
  assert.equal(db.data.marketingjournaal.KIKUNOI.filter((r) => r.stap === 'vervallen').length, 1);
  assert.equal(db.data.marketinggewist, undefined, 'de werkruimte is weg: daar komt niets van terug, dus er is niets te onthouden');
});

/* EEN PAGINA MET VEELGESTELDE VRAGEN herhaalt de woorden van gasten. Ze is een
   gewoon marketingvoorstel zonder naam erop, en bleef daarom staan. */
test('10. een pagina met haar vraag erop gaat mee, of ze nu wacht of al goedgekeurd is; een pagina zonder haar blijft', () => {
  const { db, balie, zaken } = opzet(undefined, MERK);
  const vanHaar = antwoord(balie, WCN, 'KIKUNOI|' + WILMA, 'Mijn zoon is allergisch voor noten, kan dat?');
  const vanHem = antwoord(balie, BCN, 'KIKUNOI|' + BRAM, 'Is er parkeerplek?');
  const ookVanHem = antwoord(balie, BCN, 'KIKUNOI|' + BRAM, 'Mag mijn hond mee?');
  const pagina = (uit, tekst) => balie.voorstel('KIKUNOI', { soort: 'pagina', uitgang: 'website', agent: 'help-docs', concept: '# Veelgestelde vragen\n' + tekst }, 'help-docs', { uitVoorstellen: uit.map((v) => v.id) }).voorstel;
  const wacht = pagina([vanHem, vanHaar], 'Vraag: Mijn zoon is allergisch voor noten, kan dat?'), klaar = pagina([vanHaar, vanHem], 'Vraag: Mijn zoon is allergisch voor noten, kan dat?');
  const zonder = pagina([vanHem, ookVanHem], 'Vraag: Is er parkeerplek?');
  /* Van voor 22 december 2026: deze noemt haar bronnen niet, dus of er iets van haar in staat is niet te zien. */
  const oud = pagina([vanHaar, vanHem], 'Vraag: Mijn zoon is allergisch voor noten, kan dat?');
  delete db.data.marketingbalie.KIKUNOI.at(-1).uitVoorstellen;
  assert.ok(balie.beslis('KIKUNOI', { id: klaar.id, actie: 'goedkeuren' }, 'Mika').ok);
  const stil = structuredClone(db.data.marketingbalie.KIKUNOI);
  assert.equal(zaken.wisBijZaken('user-99', 'Vreemde Gast').voorstellen, 0, 'wie hier nooit iets vroeg, raakt geen oude pagina');
  assert.deepEqual(db.data.marketingbalie.KIKUNOI, stil);
  assert.equal(zaken.wisBijZaken(WILMA, WCN).voorstellen, 4, 'haar vraag, de twee paginas en de oude');
  assert.equal(db.data.marketingbalie.KIKUNOI.find((v) => v.id === oud.id).concept, '(op verzoek verwijderd)');
  const na = (v) => balie.lijst('KIKUNOI').voorstellen.find((x) => x.id === v.id);
  assert.deepEqual([na(wacht).status, na(wacht).concept], ['afgewezen', '(op verzoek verwijderd)']);
  assert.deepEqual([na(klaar).status, na(klaar).besluit.door, na(klaar).concept], ['goedgekeurd', 'Mika', '(op verzoek verwijderd)']);
  assert.deepEqual([na(zonder).status, na(zonder).concept], ['wacht', '# Veelgestelde vragen\nVraag: Is er parkeerplek?']);
  assert.equal(/allergisch|noten/.test(JSON.stringify(db.data)), false);
});

/* HAAR MAIL BLIJFT IN HET POSTVAK VAN DE ZAAK, en een klus of aanvraag soms ook.
   Zonder deze aantekening legde de afdeling hem bij de volgende druk gewoon weer
   op de balie, met alles erin. */
test('11. de balie onthoudt apart welke mail of klus gewist is, en zegt dat nooit', () => {
  const { db, balie, zaken } = opzet();
  const uit = antwoord(balie, 'gouden-ibis-aef1@rtgpass.rtg', 'post:abc', 'Kan ik verzetten?', null, 'postvak');
  antwoord(balie, 'stille-reiger-77b0@rtgpass.rtg', 'post:abd', 'Is er parkeerplek?', null, 'postvak');
  antwoord(balie, WCN, 'KIKUNOI|' + WILMA, 'Een vraag in de chat.');
  balie.voorstel('KIKUNOI', { soort: 'update', uitgang: 'klussen', agent: 'proef', concept: 'Een update.' }, 'proef', { klus: 'k7', klant: WCN, omschrijving: 'dak' });
  assert.equal(balie.isGewist('KIKUNOI', 'postvak', 'post:abc'), false);
  zaken.wisBijZaken(WILMA, WCN);
  assert.deepEqual(db.data.marketinggewist, { KIKUNOI: ['postvak|post:abc', 'klussen|k7'] }, 'alleen het nummer; van de chat niets, want daar zit haar sleutel in');
  assert.equal(balie.isGewist('KIKUNOI', 'postvak', 'post:abc'), true);
  for (const [code, uitgang, id] of [['HOSHI', 'postvak', 'post:abc'], ['KIKUNOI', 'tickets', 'post:abc'], ['KIKUNOI', 'postvak', 'post:abd']])
    assert.equal(balie.isGewist(code, uitgang, id), false, [code, uitgang, id].join(' '));
  const lijst = JSON.stringify(balie.lijst('KIKUNOI'));
  assert.equal(/post:abc|k7|gewist/.test(lijst), false, 'de zaak ziet niet welk nummer het was');
  assert.equal(lijst.includes(uit.id), true, 'tegenproef: het voorstel zelf staat er nog');
  zaken.wisBijZaken(WILMA, WCN);
  assert.equal(db.data.marketinggewist.KIKUNOI.length, 2, 'een tweede keer telt niet dubbel');
});
