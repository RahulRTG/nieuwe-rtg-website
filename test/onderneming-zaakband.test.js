/* DE BAND TUSSEN EEN ONDERNEMING EN HAAR ZAAK (kern/onderneming/zaakband.js).

   `onderneming.supplierCode` is een aantekening van toen: op die dag was de
   eigenaar beheerder van die zaak. Of hij dat NU nog is, stond nergens in de
   vraag. Veertien lagen lazen de koppeling elk met een eigen regel, en alle
   veertien gaven een weggehaalde beheerder nog de cijfers van zijn oude zaak.

   Deze toets draait de kern zonder server en geeft de vraag aan het
   personeelsregister met zoveel woorden mee (`beheertZaak`). Wat hij bewaakt:

   1. ontbreekt die vraag, dan is het antwoord nee;
   2. elke laag, elk beeld en elke schrijfweg volgt hetzelfde antwoord, en een
      nieuwe laag die de koppeling zelf leest, valt hier door de mand;
   3. een vervallen koppeling houdt de plek niet bezet, en een zaak heeft er
      nooit twee;
   4. het register wordt per beeld een keer gevraagd en niet dertig keer.

   De weg van een mens, met een draaiende server en de echte routes, staat in
   onderneming-oudbeheerder.test.js.

   Draai los: node --test test/onderneming-zaakband.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const maakOnderneming = require('../server/kern/onderneming');
const KETEN = require('../server/bedrijf/zaakketen');
const stubs = require('./lib/werkruimteketen');

const DAG = 86400000;
const NU = Date.parse('2026-06-15T10:00:00Z');
const terug = (n) => new Date(NU - n * DAG).toISOString();
const dag = (n) => new Date(NU + n * DAG).toISOString().slice(0, 10);
const kopie = (x) => JSON.parse(JSON.stringify(x));
const LID = 'user-7', NIEUW = 'user-8';
const schoon = (v, n) => String(v == null ? '' : v).trim().slice(0, n);

const factuur = (id, van, aan, klant) => ({ id, nummer: id, datum: dag(-20), vervaldatum: dag(-3), at: terug(20), betaald: false, valuta: 'EUR',
  verkoper: { code: van, naam: van }, koper: { naam: klant, supplierCode: aan }, regels: [], subtotaal: 1000, btwBedrag: 210, totaal: 1210 });

/* Een zaak waar in ELKE laag iets te lezen valt. Anders bewijst "hij geeft
   niets terug" alleen dat er niets was. */
function wereld(opties) {
  const o = opties || {};
  const zaak = (code, naam) => ({ code, name: naam, type: 'zzp', city: 'Haarlem', online: true, staff: [{ id: 1 }, { id: 2 }], vestigingen: [{ id: 'v' }],
    salon: { bio: 'Wij wassen al jaren ramen.', foto: 'f.jpg' }, rondleiding: { kassa: 'j', werk: 'j' }, services: [{ id: 's', name: 'Kozijn', price: 100 }],
    voorraad: [{ naam: 'Geheime zeem', aantal: 1, min: 5, kostprijs: 40, eenheid: 'stuk' }] });
  const glas = zaak('GLAS', 'Glashelder'), bakker = zaak('BAKKER', 'De Bakker');
  const boekingen = [
    { ref: 'B-1', supplierCode: 'GLAS', customerCodename: 'Rode Reiger', price: 1000, paid: true, status: 'afgerond', wanneer: dag(-3), finishedAt: terug(3), at: terug(5) },
    { ref: 'B-2', supplierCode: 'GLAS', customerCodename: 'Blauwe Specht', price: 80, paid: false, status: 'aangevraagd', wanneer: dag(2), at: terug(1) }];
  const data = { ondernemingen: [], suppliers: [glas, bakker], posts: [{ partnerCode: 'GLAS' }], thuisHuizen: {}, werkruimtes: {},
    facturen: [factuur('F-1', 'GLAS', null, 'Klant Geheim'), factuur('F-2', 'GROOTHANDEL', 'GLAS', 'Glashelder')],
    vakOffertes: [{ id: 'OF-1', supplierCode: 'GLAS', customerCodename: 'Rode Reiger', omschrijving: 'Ramen', status: 'akkoord', prijs: 1000, boekingRef: 'B-1', at: terug(9), antwoordAt: terug(8) },
      { id: 'OF-2', supplierCode: 'GLAS', customerCodename: 'Blauwe Specht', omschrijving: 'Serre', status: 'aangeboden', prijs: 400, at: terug(9), antwoordAt: terug(8) }],
    vacatures: { GLAS: [{ id: 'V', func: 'Glazenwasser', open: true, at: terug(30) }] }, applications: { GLAS: [{ id: 'A', func: 'Glazenwasser', status: 'nieuw', at: terug(20) }] },
    supplierTypes: { zzp: { label: 'Zelfstandige', caps: ['services', 'agenda'] } } };
  const db = require('../server/kern/werkvormen').haakAan({ data });
  const register = new Set(['GLAS ' + LID]), aanvragen = {}, tel = { vragen: 0, bewaard: 0 };
  const beheertZaak = (code, key) => { tel.vragen++; return register.has(code + ' ' + key); };
  const findSupplier = (code) => data.suppliers.find(s => s.code === code) || null;
  const K = maakOnderneming({ db, save: () => { tel.bewaard++; }, crypto, schoon, findSupplier,
    ordersVanZaak: (code) => (code === 'GLAS' ? [{ customerCodename: 'Rode Reiger', total: 25, paid: true, at: terug(4) }] : []),
    boekingenVanZaak: (code) => (code === 'GLAS' ? boekingen : []),
    ondernemerpoort: require('../server/opzet/salonregel')({ data }).ondernemerpoort,
    staffLijst: () => [{ role: 'manager', active: 1, member_id: 7 }, { role: 'staff', active: 1 }],
    aanmeldingen: { een: (id) => (aanvragen[id] ? { ok: true, aanmelding: aanvragen[id] } : { status: 404 }),
      aanvraag: () => ({ ok: true, aanmelding: { id: 'nieuw' } }) },
    ...(o.zonderVraag ? {} : { beheertZaak: o.beheertZaak || beheertZaak }) });
  const nieuw = (key, naam) => K.ondernemingVind(K.ondernemingNieuw(key, { naam: naam || 'Proef' }).onderneming.id);
  /* Het bewijs komt in de route uit de sessie en vraagt hetzelfde register. */
  const bewijs = (key) => (code) => (o.zonderVraag ? true : (o.beheertZaak || beheertZaak)(code, key));
  const koppel = (ond, code) => K.ondernemingKoppel(ond, code || 'GLAS', bewijs(ond.eigenaar));
  return { K, data, register, tel, aanvragen, findSupplier, nieuw, koppel, glas };
}

/* Alles wat uit de ZAAK komt. Elke regel geeft iets terug zolang de koppeling
   staat, en null zodra zij vervalt. */
const LAGEN = {
  relaties: (K, o) => K.ondernemingRelaties(o, NU), debiteuren: (K, o) => K.ondernemingDebiteuren(o, NU), crediteuren: (K, o) => K.ondernemingCrediteuren(o, NU),
  belasting: (K, o) => K.ondernemingBelasting(o, NU), kas: (K, o) => K.ondernemingKas(o, NU), kas13weken: (K, o) => K.ondernemingKas13Weken(o, NU),
  capaciteit: (K, o) => K.ondernemingCapaciteit(o, NU), werving: (K, o) => K.ondernemingWerving(o, NU), pijplijn: (K, o) => K.ondernemingPijplijn(o, NU),
  voorraad: (K, o) => K.ondernemingVoorraad(o), klussen: (K, o) => K.ondernemingKlussen(o, NU), eersteklant: (K, o) => K.ondernemingEersteKlant(o),
  mallprofiel: (K, o) => K.ondernemingMallProfiel(o), zaak: (K, o) => K.ondernemingZaak(o)
};
const SPOREN = ['GLAS', 'Geheime zeem', 'Klant Geheim', 'Rode Reiger', 'Blauwe Specht', 'Glazenwasser', 'F-1', 'F-2', 'OF-1'];
const lees = (K, o) => Object.fromEntries(Object.entries(LAGEN).filter(([n]) => n !== 'zaak' || K.ondernemingZaak).map(([naam, doe]) => [naam, kopie(doe(K, o))]));
/* `opgesteld` is het moment waarop het plan werd opgesteld, en dus elke keer anders. */
const beelden = (K, o) => JSON.parse(JSON.stringify({ beeld: K.ondernemingBeeld(o), dagbeeld: K.ondernemingDagbeeld(o, NU), verkenning: K.ondernemingVerkenning(o),
  toegang: K.ondernemingToegang(o, NU), feiten: K.ondernemingFeiten(o) }, (veld, w) => (veld === 'opgesteld' ? undefined : w)));

test('ontbreekt de vraag aan het personeelsregister, dan is het antwoord nee', () => {
  const w = wereld({ zonderVraag: true }), o = w.nieuw(LID);
  assert.equal(w.koppel(o).ok, true, 'het bewijs bij het koppelen is er');
  for (const [naam, uitkomst] of Object.entries(lees(w.K, o))) assert.equal(uitkomst, null, naam + ' leest niets');
  assert.equal(w.K.ondernemingBeeld(o).zaak, null);
  assert.equal(w.K.ondernemingVanZaak('GLAS'), null);
  assert.equal(w.K.ondernemingKlantNotitie(o, { codenaam: 'Rode Reiger', tekst: 'x' }).status, 403);
  /* Een functie die iets anders teruggeeft dan een echte ja, zegt ook nee. */
  for (const bijna of [1, 'ja', {}, Promise.resolve(true)]) {
    const v = wereld({ beheertZaak: () => bijna }), p = v.nieuw(LID); p.supplierCode = 'GLAS';
    assert.equal(v.K.ondernemingDebiteuren(p, NU), null, 'geen ja: ' + String(bijna));
  }
});

test('elke laag en elk beeld leest de zaak zolang de koppeling staat, en daarna niets', () => {
  const w = wereld(), o = w.nieuw(LID);
  assert.equal(w.koppel(o).ok, true);
  const voor = lees(w.K, o), beeldVoor = beelden(w.K, o);
  for (const [naam, uitkomst] of Object.entries(voor)) assert.ok(uitkomst, 'als beheerder geeft ' + naam + ' iets terug');
  assert.equal(beeldVoor.beeld.zaak.code, 'GLAS');
  assert.ok(!beeldVoor.beeld.zaakVervallen, 'er is niets uit te leggen');
  assert.deepEqual([beeldVoor.feiten.klanten, beeldVoor.feiten.personeel, beeldVoor.feiten.vestigingen], [2, 1, 1]);
  assert.equal(w.K.ondernemingVanZaak('GLAS').id, o.id);
  assert.equal(w.K.ondernemingAchterZaak('GLAS').onderneming.id, o.id);

  w.register.delete('GLAS ' + LID);
  const stand = kopie(w.data);
  for (const [naam, uitkomst] of Object.entries(lees(w.K, o))) assert.equal(uitkomst, null, naam + ' leest niets meer');
  const na = beelden(w.K, o);
  for (const [naam, b] of Object.entries(na)) for (const spoor of SPOREN)
    assert.ok(!JSON.stringify(b).includes(spoor), naam + ' draagt geen "' + spoor + '"');
  assert.deepEqual([na.feiten.klanten, na.feiten.personeel, na.feiten.vestigingen], [0, 0, 0]);
  assert.deepEqual(na.dagbeeld.acties.filter(a => a.waarheen === 'zaak'), [], 'en geen aansporing om een zaak aan te vragen');
  assert.equal(w.K.ondernemingVanZaak('GLAS'), null);
  assert.equal(w.K.ondernemingAchterZaak('GLAS').onderneming, null);
  assert.deepEqual(kopie(w.data), stand, 'lezen verandert niets, ook de koppeling niet');

  /* Wat er wel staat: de naam, die openbaar is, en wat hij kan doen. */
  assert.equal(na.beeld.naam, 'Glashelder');
  assert.match(na.beeld.zaakVervallen.uitleg, /niet \(meer\) als beheerder bij Glashelder/);
  assert.ok(na.beeld.zaakVervallen.hoe.length > 20);
  assert.equal(na.dagbeeld.cijfers[0].reden, na.beeld.zaakVervallen.uitleg);
  assert.deepEqual(na.dagbeeld.gezondheid.grondslag.ontbreekt.map(x => /beheerder/.test(x.reden)), [true, true, true]);
  assert.deepEqual([na.toegang.stand, na.toegang.uitleg], ['geen-zaak', na.beeld.zaakVervallen.uitleg]);

  w.register.add('GLAS ' + LID);
  assert.deepEqual(lees(w.K, o), voor, 'weer beheerder: alles staat er weer');
  assert.deepEqual(beelden(w.K, o), beeldVoor);
});

test('een onderneming die nooit een zaak had, houdt haar eigen woorden', () => {
  const w = wereld(), o = w.nieuw(LID, 'Mijn idee'); o.kvk = '12345678';
  const b = beelden(w.K, o);
  assert.deepEqual([b.beeld.naam, b.beeld.zaak, !!b.beeld.zaakVervallen], ['Mijn idee', null, false]);
  assert.equal(b.dagbeeld.cijfers[0].reden, 'Er is nog geen zaak gekoppeld, dus er valt nog niets te meten.');
  assert.match(b.toegang.uitleg, /^Zolang er geen zaak is gekoppeld/);
  assert.deepEqual(b.dagbeeld.acties.filter(a => a.waarheen === 'zaak').map(a => a.id), ['vraag-zaak-aan']);
  assert.deepEqual(w.K.ondernemingKlantNotitie(o, { codenaam: 'X', tekst: 'y' }), { status: 409, error: 'Er is nog geen zaak gekoppeld.' });
  assert.equal(w.K.ondernemingKasSaldo(o, 100).ok, true, 'een banksaldo opgeven kon al voor er een zaak was');
});

/* Zonder uitleg, zodat een zin over de koppeling niet meetelt. */
const kaal = (p) => fs.readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const SERVER = path.join(__dirname, '..', 'server');
const regelsMet = (p, wat) => kaal(p).split('\n').filter(r => wat.test(r)).map(r => r.trim());

test('geen laag leest de koppeling zelf: die vraag staat op een plek', () => {
  /* Elke regel in deze map die `supplierCode` noemt, staat hieronder: zaakband.js leest de
     koppeling, levensloop.js schrijft haar, en de rest gaat over iets ANDERS dan een
     onderneming (een factuur, een offerte, een boeking). Hoe de variabele heet maakt niet uit.
     Komt er een regel bij? Is het een onderneming, vraag dan zaakVan(o). Anders zet je hem hier. */
  const map = path.join(SERVER, 'kern/onderneming'), gevonden = {};
  for (const n of fs.readdirSync(map).filter(n => n.endsWith('.js') && !['zaakband.js', 'levensloop.js'].includes(n))) {
    const r = regelsMet(path.join(map, n), /supplierCode/); if (r.length) gevonden[n] = r;
  }
  assert.deepEqual(gevonden, {
    'belasting.js': ['const gekocht = jaarFacturen.filter(f => f.koper && f.koper.supplierCode === s.code);'],
    'grootboek-bronnen.js': ['const verkoop = f.verkoper?.code === code, inkoop = f.koper?.supplierCode === code;',
      'koper: f.koper?.supplierCode || null, totaal: f.totaal, btw: f.btwBedrag, netto: f.subtotaal,'],
    'klussen.js': [".filter(x => x && x.supplierCode === s.code && x.status === 'akkoord' && x.boekingRef);"],
    'pijplijn.js': ['.filter(x => x && x.supplierCode === code);'],
    'relaties.js': ["return alle.filter(x => x && x.supplierCode === code && x.status === 'aangevraagd');"]
  });
  /* Buiten de laag: wie een onderneming opzoekt, vraagt de zaak ook daar. De
     keten naar de werkruimte (bedrijf/zaakketen.js) heeft haar eigen schakels
     en vraagt daarbij hetzelfde register. */
  const buiten = [];
  (function loop(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (p !== map && e.name !== 'data') loop(p); continue; }
      if (e.name.endsWith('.js') && /onderneming(Vind|VanEigenaar|VanZaak|AchterZaak)\b/.test(kaal(p)) && regelsMet(p, /supplierCode/).length) buiten.push(path.relative(SERVER, p));
    }
  })(SERVER);
  assert.deepEqual(buiten, ['bedrijf/zaakketen.js']);
});

test('de routes hebben geen eigen versie van "is hij hier beheerder": dat vraagt bedrijf/zaakketen.js', () => {
  /* Een kopie die alleen naar de rol kijkt, laat een gesloten account door. */
  const routes = ['routes/concern.js', 'routes/member/onderneming.js', ...['concern', 'member'].flatMap(m =>
    fs.readdirSync(path.join(SERVER, 'routes', m)).filter(n => m === 'concern' || /^onderneming.*\.js$/.test(n)).map(n => 'routes/' + m + '/' + n))];
  const eigen = [...new Set(routes)].flatMap(r => regelsMet(path.join(SERVER, r), /staffByMember|\.role\b/).map(x => r + ': ' + x));
  assert.deepEqual(eigen, ["routes/concern/mensen.js: rol: st.func || (st.role === 'manager' ? 'Manager' : ''), memberId: st.member_id }));"],
    'alleen de functie van een medewerker, als er geen functienaam staat; het is geen toegang');
  for (const r of ['routes/concern.js', 'routes/member/onderneming.js'])
    assert.ok(regelsMet(path.join(SERVER, r), /KETEN\.beheertZaak\(accounts, code, req\.session\.key\)/).length, r + ' vraagt het aan de gedeelde functie');
});

test('schrijven in de zaak wordt geweigerd zodra de koppeling vervalt, en er verandert niets', () => {
  const w = wereld(), o = w.nieuw(LID);
  w.koppel(o);
  assert.equal(w.K.ondernemingKlantNotitie(o, { codenaam: 'Rode Reiger', tekst: 'belt graag terug' }).ok, true);
  assert.equal(w.K.ondernemingRelaties(o, NU).top.find(k => k.codenaam === 'Rode Reiger').notitie, 'belt graag terug');
  assert.equal(w.K.ondernemingKasSaldo(o, 500).ok, true);
  w.register.delete('GLAS ' + LID);
  const stand = kopie(w.data), bewaard = w.tel.bewaard;
  for (const r of [w.K.ondernemingKlantNotitie(o, { codenaam: 'Rode Reiger', tekst: 'gewist' }), w.K.ondernemingKasSaldo(o, 999999)]) {
    assert.equal(r.status, 403);
    assert.match(r.error, /niet \(meer\) als beheerder bij Glashelder/);
    assert.ok(r.uitleg);
  }
  assert.deepEqual([kopie(w.data), w.tel.bewaard], [stand, bewaard]);
});

test('heeft RTG de zaak stilgezet, dan leest haar beheerder haar nog, en schrijft hij er niets meer in', () => {
  const w = wereld(), o = w.nieuw(LID), zaak = () => w.data.suppliers.find(s => s.code === 'GLAS');
  w.koppel(o);
  for (const partnerStatus of ['geschorst', 'beeindigd']) {
    zaak().partnerStatus = partnerStatus;
    const stand = kopie(w.data), bewaard = w.tel.bewaard, r = w.K.ondernemingKlantNotitie(o, { codenaam: 'Rode Reiger', tekst: partnerStatus });
    assert.equal(r.status, 403, partnerStatus);
    assert.match(r.error, /^RTG heeft de werkplek van Glashelder gesloten\. .*lezen kan hier nog wel\.$/);
    assert.deepEqual([kopie(w.data), w.tel.bewaard], [stand, bewaard]);
    assert.ok(w.K.ondernemingRelaties(o, NU), 'lezen wel');
  }
  zaak().partnerStatus = 'actief';
  assert.equal(w.K.ondernemingKlantNotitie(o, { codenaam: 'Rode Reiger', tekst: 'weer open' }).ok, true);
});

test('het register wordt per beeld een keer gevraagd, en het antwoord wordt niet onthouden', () => {
  const w = wereld(), o = w.nieuw(LID);
  w.koppel(o);
  const vragen = (doe) => { w.tel.vragen = 0; doe(); return w.tel.vragen; };
  const per = { ...LAGEN, beeld: (K) => K.ondernemingBeeld(o), dagbeeld: (K) => K.ondernemingDagbeeld(o, NU), verkenning: (K) => K.ondernemingVerkenning(o),
    toegang: (K) => K.ondernemingToegang(o, NU), achterDeZaak: (K) => K.ondernemingAchterZaak('GLAS') };
  for (const [naam, doe] of Object.entries(per)) assert.equal(vragen(() => doe(w.K, o)), 1, naam);
  w.register.delete('GLAS ' + LID);
  for (const [naam, doe] of Object.entries(per)) assert.equal(vragen(() => doe(w.K, o)), 1, naam + ' vraagt het opnieuw nadat hij is weggehaald');
  assert.equal(w.K.ondernemingDagbeeld(o, NU).debiteuren, null);
  /* Ook een beeld dat halverwege omvalt, laat geen antwoord achter. */
  w.register.add('GLAS ' + LID);
  const heel = w.data.facturen; w.data.facturen = [{ get verkoper() { throw new Error('stuk'); } }];
  assert.throws(() => w.K.ondernemingDagbeeld(o, NU), /stuk/);
  w.data.facturen = heel; w.register.delete('GLAS ' + LID);
  assert.equal(w.K.ondernemingDagbeeld(o, NU).debiteuren, null);
});

test('koppelen vraagt eerst het bewijs en dan pas of de plek vrij is', () => {
  const w = wereld(), buiten = w.nieuw('user-99');
  const vrij = w.koppel(buiten);
  const a = w.nieuw(LID); w.koppel(a);
  assert.equal(vrij.status, 403);
  assert.deepEqual(w.koppel(buiten), vrij, 'bezet: hetzelfde antwoord');
  w.register.delete('GLAS ' + LID);
  assert.deepEqual(w.koppel(buiten), vrij, 'vervallen: hetzelfde antwoord');
  w.register.add('GLAS ' + LID);

  w.register.add('GLAS ' + NIEUW);
  const b = w.nieuw(NIEUW, 'De opvolger'), bezet = w.koppel(b);
  assert.equal(bezet.status, 409);
  /* In `error` en niet in `uitleg`: het scherm waar iemand koppelt (Concern) toont alleen de foutmelding. */
  assert.match(bezet.error, /andere beheerder.*weg als beheerder.*vervalt dan vanzelf/, 'hij hoort wat de weg is');
  const tweede = w.nieuw(LID, 'Mijn tweede'), eigen = w.koppel(tweede);
  assert.equal(eigen.status, 409);
  assert.match(eigen.error, /op uw naam/, 'zit hij zichzelf in de weg, dan staat dat er');
  assert.doesNotMatch(eigen.error, /andere beheerder/);
  assert.equal(w.K.ondernemingVanZaak('GLAS').id, a.id, 'geen van de pogingen veranderde iets');
  assert.deepEqual([b.supplierCode, b.naam, tweede.supplierCode], [null, 'De opvolger', null]);
});

test('een vervallen koppeling maakt plaats, en een zaak heeft er nooit twee', () => {
  const w = wereld(), a = w.nieuw(LID, 'Van de oude');
  w.koppel(a); w.K.ondernemingKasSaldo(a, 500); a.plan = { vastgelegd: true }; a.kvk = '12345678';
  w.register.delete('GLAS ' + LID); w.register.add('GLAS ' + NIEUW);
  const zelfde = w.koppel(a);
  assert.equal(zelfde.status, 403);
  assert.match(zelfde.error, /niet \(meer\) als beheerder/, 'dezelfde code opnieuw koppelen is geen achterdeur');

  const b = w.nieuw(NIEUW, 'Van de nieuwe');
  assert.equal(w.koppel(b).onderneming.zaak.code, 'GLAS');
  assert.equal(w.K.ondernemingVanZaak('GLAS').id, b.id);
  w.register.add('GLAS ' + LID);
  assert.deepEqual(w.data.ondernemingen.filter(x => x.supplierCode === 'GLAS').map(x => x.id), [b.id], 'ook als de oude terugkomt is er een koppeling');
  assert.equal(w.K.ondernemingDebiteuren(a, NU), null);
  assert.equal(w.K.ondernemingKasSaldo(a, 1).status, 403);
  assert.equal(w.koppel(a).status, 409);
  const beeld = w.K.ondernemingBeeld(a);
  assert.deepEqual([beeld.naam, beeld.zaak], ['Glashelder', null]);
  assert.match(beeld.zaakVervallen.uitleg, /andere onderneming/, 'hij is weer beheerder, dus de uitleg zegt wat er echt aan de hand is');
  assert.deepEqual([a.plan, a.kvk, a.kasSaldo], [{ vastgelegd: true }, '12345678', undefined], 'het plan blijft van hem, het saldo van de zaak gaat weg');

  /* De oud-beheerder mag met zijn onderneming naar een andere zaak. */
  w.register.add('BAKKER ' + LID);
  const door = w.koppel(a, 'BAKKER');
  assert.deepEqual([door.ok, door.onderneming.zaak.code, door.onderneming.naam, door.onderneming.zaakVervallen], [true, 'BAKKER', 'De Bakker', null]);
  assert.equal(w.K.ondernemingVanZaak('GLAS').id, b.id);
  assert.equal(w.koppel(a, 'GLAS').status, 409, 'staat zijn koppeling, dan geldt de oude regel: een onderneming, een zaak');
});

test('zonder dat iemand het overnam mag de oud-beheerder ook door, en zijn oude saldo gaat niet mee', () => {
  const w = wereld(), a = w.nieuw(LID);
  w.koppel(a); w.K.ondernemingKasSaldo(a, 500);
  w.register.clear(); w.register.add('BAKKER ' + LID);
  assert.equal(w.koppel(a, 'BAKKER').onderneming.zaak.code, 'BAKKER');
  assert.equal(a.kasSaldo, undefined, 'het saldo van de oude zaak staat er niet meer');
  assert.equal(w.K.ondernemingKas(a).stand, null);
  assert.equal(w.K.ondernemingVanZaak('GLAS'), null);
});

test('de zaak uit de eigen aanvraag koppelt zichzelf, maar wie geen beheerder is verdringt niemand', () => {
  const w = wereld(), a = w.nieuw(LID, 'Uit mijn aanvraag');
  w.data.suppliers.push({ ...kopie(w.glas), code: 'EIGEN', name: 'Eigen zaak' });
  a.aanmeldingId = 'aan1'; w.aanvragen.aan1 = { id: 'aan1', status: 'geaccepteerd', gezaakt: { code: 'EIGEN' } };
  w.register.add('EIGEN ' + LID);
  assert.equal(w.K.ondernemingAanvraagStand(a).stand, 'gekoppeld');
  assert.equal(w.K.ondernemingBeeld(a).zaak.code, 'EIGEN');

  /* De oprichter gaat weg, een ander neemt de zaak over en vertrekt ook. Alleen
     zijn scherm openen haalt de plek niet terug. */
  w.register.delete('EIGEN ' + LID); w.register.add('EIGEN ' + NIEUW);
  const b = w.nieuw(NIEUW); assert.equal(w.koppel(b, 'EIGEN').ok, true);
  w.register.delete('EIGEN ' + NIEUW);
  const stand = w.K.ondernemingAanvraagStand(a);
  assert.deepEqual([stand.stand, stand.onderneming, stand.status], ['koppelen-mislukt', undefined, undefined]);
  assert.match(stand.error, /niet \(meer\) als beheerder/);
  assert.deepEqual([a.supplierCode, b.supplierCode], [null, 'EIGEN']);
  assert.equal(w.K.ondernemingKoppel(a, 'EIGEN', () => false).status, 403);
  w.register.add('EIGEN ' + NIEUW);
  assert.equal(w.K.ondernemingVanZaak('EIGEN').id, b.id, 'komt die terug, dan staat zijn koppeling er nog');
  const nu = w.K.ondernemingAanvraagStand(a);
  assert.doesNotMatch(nu.error + nu.uitleg, /weg als beheerder/, 'iemand anders weghalen kan hij niet, dus dat raadt niemand hem aan');
});

test('een oprichter die al weg is voor hij zijn scherm opent, leest elke keer hetzelfde', () => {
  const w = wereld(), a = w.nieuw(LID, 'Uit mijn aanvraag');
  w.data.suppliers.push({ ...kopie(w.glas), code: 'EIGEN', name: 'Eigen zaak' });
  a.aanmeldingId = 'aan1'; w.aanvragen.aan1 = { id: 'aan1', status: 'geaccepteerd', gezaakt: { code: 'EIGEN' } };
  const keer = [1, 2, 3].map(() => { const r = w.K.ondernemingAanvraagStand(a); return [r.ok, r.stand, r.status, r.onderneming, r.error, r.uitleg]; });
  assert.deepEqual(keer[0].slice(0, 4), [true, 'koppelen-mislukt', undefined, undefined], 'en geen "gekoppeld" naast een leeg scherm');
  assert.match(keer[0][4], /niet \(meer\) als beheerder bij Eigen zaak/); assert.ok(keer[0][5]);
  assert.equal(keer[1][4].startsWith(keer[0][4]), true, 'de tweede keer dezelfde reden');
  assert.deepEqual(keer[2], keer[1]);
  w.register.add('EIGEN ' + LID);
  assert.equal(w.K.ondernemingAanvraagStand(a).stand === 'koppelen-mislukt', false, 'staat hij in het register, dan is er niets mislukt');
  assert.equal(w.K.ondernemingBeeld(a).zaak.code, 'EIGEN');
});

test('wie nog gewoon in het team staat, leest dat hij daar eerst uit moet', () => {
  const w = wereld(), o = w.nieuw(LID); w.koppel(o); w.register.clear();
  assert.match(w.K.ondernemingBeeld(o).zaakVervallen.hoe, /opnieuw als beheerder uit te nodigen\. Staat u er nu als medewerker in het team, dan haalt die beheerder u daar eerst uit/);
});

test('een eigen aanvraag wint van een vervallen koppeling, en zonder eigen zaak begint hij een nieuwe onderneming', () => {
  const w = wereld(), a = w.nieuw(LID);
  w.koppel(a); a.plan = { vastgelegd: true }; a.intake = { persoon: {}, idee: { branche: 'zzp' } };
  assert.equal(w.K.ondernemingAanvraag(a, 7, {}).error, 'Deze onderneming heeft al een zaak.');
  w.register.delete('GLAS ' + LID);
  const nee = w.K.ondernemingAanvraag(a, 7, {});
  assert.equal(nee.status, 409, 'de aanvraag zou de naam van zijn oude werkgever dragen');
  assert.match(nee.uitleg, /nieuwe onderneming/);
  assert.equal(a.aanmeldingId, undefined);

  a.aanmeldingId = 'aan2'; w.aanvragen.aan2 = { id: 'aan2', status: 'geaccepteerd', gezaakt: { code: 'BAKKER' } }; w.register.add('BAKKER ' + LID);
  assert.equal(w.K.ondernemingAanvraagStand(a).stand, 'gekoppeld');
  assert.equal(w.K.ondernemingBeeld(a).zaak.code, 'BAKKER');
});

test('met de echte vraag ervoor (bedrijf/zaakketen.js): rol weg, account uit of account weg telt niet', () => {
  const rekeningen = { 7: { id: 7, actief: 1 } }, staf = { GLAS: { 7: { role: 'manager' } } };
  const accounts = stubs.kern({ rekeningen, staf }).accounts;
  const w = wereld({ beheertZaak: (code, key) => KETEN.beheertZaak(accounts, code, key) }), o = w.nieuw(LID);
  const staat = () => [!!w.K.ondernemingDebiteuren(o, NU), !!w.K.ondernemingVanZaak('GLAS')];
  assert.equal(w.koppel(o).ok, true);
  assert.deepEqual(staat(), [true, true]);
  rekeningen[7].actief = 0; assert.deepEqual(staat(), [false, false], 'een uitgezet account');
  rekeningen[7].actief = 1; assert.deepEqual(staat(), [true, true]);
  delete rekeningen[7]; assert.deepEqual(staat(), [false, false], 'een verwijderd account');
  rekeningen[7] = { id: 7, actief: 1 }; staf.GLAS[7].role = 'staff';
  assert.deepEqual(staat(), [false, false], 'medewerker en geen beheerder');
  delete staf.GLAS[7]; assert.deepEqual(staat(), [false, false], 'niet in het register');
});

test('het concern stelt niets voor uit een zaak waar de eigenaar geen beheerder meer is', () => {
  const w = wereld(), o = w.nieuw(LID);
  w.koppel(o); o.rechtsvorm = 'eenmanszaak';
  const concern = (extra) => require('../server/kern/concern')({ db: { data: {}, writable: true, capsVan: () => [] }, save() {}, crypto, schoon, findSupplier: w.findSupplier,
    vandaag: () => '2026-06-15', ondernemingVind: w.K.ondernemingVind, ...extra });
  const C = concern({ ondernemingZaak: w.K.ondernemingZaak });
  const goed = C.concernDiscovery(LID, o.id).voorstel;
  assert.deepEqual([goed.naam, goed.vestigingen.map(v => v.unit), goed.branche], ['Glashelder', ['GLAS'], 'zzp']);
  w.register.delete('GLAS ' + LID);
  const leeg = C.concernDiscovery(LID, o.id).voorstel;
  assert.deepEqual([leeg.naam, leeg.vestigingen, leeg.branche, leeg.rechtsvorm], [null, [], null, 'eenmanszaak'], 'zijn rechtsvorm blijft van hem');
  assert.equal(C.concernDiscoveryNeem(LID, o.id, {}).status, 400, 'de naam geeft hij dan zelf op');
  const e = C.concernDiscoveryNeem(LID, o.id, { naam: 'Mijn eigen BV' });
  assert.deepEqual([e.ok, e.gedaan.vestigingen], [true, 0], 'en de zaak komt er niet als vestiging onder');
  /* Zonder de vraag weet het concern van geen zaak. */
  w.register.add('GLAS ' + LID);
  assert.deepEqual(concern({}).concernDiscovery(LID, o.id).voorstel.vestigingen, []);
});
