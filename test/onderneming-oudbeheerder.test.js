/* DE ONDERNEMING VAN EEN OUD-BEHEERDER OPENT DE ZAAK NIET MEER.

   Een beheerder koppelt zijn eigen onderneming aan de zaak waar hij werkt. Dat
   mag, want hij is er beheerder. Maar `onderneming.supplierCode` is een
   aantekening van toen; bevoegdheid is van nu (dezelfde regel als in
   server/bedrijf/zaakketen.js). Tot 22 december 2026 keek daar niemand meer
   naar: wie als beheerder was weggehaald, kon de zaak-app niet meer in, en las
   via zijn ledenaccount nog wel de debiteuren, de kas, de klanten en het
   dagbeeld, en zette er een notitie, een kassaldo en een factuur in.

   Deze toets loopt de weg van een mens, op een draaiende server en langs de
   gewone routes: uitgenodigd, gekoppeld, alles gelezen, weggehaald, en weer
   terug. De opsomming hieronder staat naast de routebestanden: een deur die er
   morgen bij komt en hier niet staat, laat de eerste toets zakken.

   De kern zonder server, laag voor laag, staat in onderneming-zaakband.test.js.

   Draai los: node --test test/onderneming-oudbeheerder.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const fixture = require('./lib/ondernemen');
const verkoper = require('./lib/ondernemen-verkoper');
const { kantoorAlsPersoon } = require('./helper');
const { WACHTWOORD, account, wordBeheerder, haalWeg } = require('./lib/beheerders');

/* Elke toets een eigen zaak: op PostgreSQL delen de toetsen van een bestand een
   database, en dan houdt de koppeling van de vorige de plek nog bezet. */
const ZAAK = 'KIKUNOI', ZAAK_OPVOLGER = 'MAISON', ZAAK_VERWIJDERD = 'AEGIS', ZAAK_KEUZE = 'HOSHI', ZAAK_STIL = 'FUEGO';

/* Alle deuren onder /api/onderneming/, in drie soorten. `zaak`: het antwoord komt
   uit de zaak en is leeg zonder haar. `schrijft`: legt iets IN de zaak vast.
   `eigen`: van de onderneming zelf, en dus van de eigenaar gebleven. */
const ZAAKDELEN = { relaties: 'relaties', debiteuren: 'debiteuren', crediteuren: 'crediteuren', belasting: 'belasting', kas: 'kas',
  capaciteit: 'capaciteit', werving: 'werving', pijplijn: 'pijplijn', voorraad: 'voorraad', klussen: 'klussen', eersteklant: 'eersteklant', mallprofiel: 'mall' };
/* Elke keer een ander bedrag en een andere tekst: twee dezelfde verzoeken kort na
   elkaar krijgen het vorige ANTWOORD terug (het tegen-dubbel-klikken van de server),
   en dan zou een geweigerde poging hier op een geslaagde lijken. */
let beurt = 0;
const schrijft = () => { beurt++; return { 'relaties/notitie': { codenaam: 'Rode Vos', tekst: 'aantekening ' + beurt }, 'kas/saldo': { bedrag: 4000 + beurt }, personeelsbudget: { bedrag: 4000 + beurt } }; };
const EIGEN = ['mijn', 'beeld', 'dagbeeld', 'toegang', 'intake', 'verkenning', 'oprichting', 'aanvraag/stand', 'contracten', 'bestuur', 'ontwerp/opdrachten'];
/* Schrijven aan de onderneming zelf, of een deur die hieronder apart wordt gelopen. */
const APART = ['rechtsvormen', 'nieuw', 'koppel', 'rechtsvorm', 'ingeschreven', 'oprichting/zet', 'aanvraag', 'werkruimte',
  'bestuur/zet', 'bestuur/af', 'aandeel/zet', 'aandeel/weg', 'ontwerp', 'plan/vastleggen'];

const roep = (f, token, id) => (pad, extra) => f.api('/api/onderneming/' + pad, { id, ...extra }, token);

async function onderneming(f, a, naam) {
  const r = await f.api('/api/onderneming/nieuw', { naam }, a.token);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.onderneming.id;
}

test('0. de opsomming is compleet: elke deur onder /api/onderneming/ staat hierboven', () => {
  const map = path.join(__dirname, '..', 'server/routes/member');
  const bron = fs.readdirSync(map).filter(n => /^onderneming.*\.js$/.test(n)).map(n => fs.readFileSync(path.join(map, n), 'utf8')).join('\n');
  const paden = [...bron.matchAll(/app\.(?:get|post)\('\/api\/onderneming\/([^']+)'/g)].map(m => m[1]).sort();
  assert.ok(paden.length > 30, 'er zijn routes gevonden');
  assert.deepEqual(paden, [...Object.keys(ZAAKDELEN), ...Object.keys(schrijft()), ...EIGEN, ...APART].sort());
});

test('een weggehaalde beheerder leest en schrijft via zijn onderneming niets meer; weer beheerder is alles terug', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK });
  try {
    const v = await verkoper(f), ond = roep(f, v.token, v.onderneming);
    /* Iets van de zaak om te lezen: voorraad, een klant aan tafel en een open factuur. */
    assert.equal((await f.api('/api/supplier/voorraad/zet', { naam: 'Geheime sake', aantal: 2, min: 5, kostprijs: 80 }, v.supplier)).status, 200);
    const klant = await account(f, 'Klant aan tafel');
    const bon = await f.api('/api/order', { supplierCode: ZAAK, items: [{ id: 'm2', qty: 2 }], table: 'Tafel 3' }, klant.token);
    assert.equal(bon.status, 200, JSON.stringify(bon.body));
    const werk = await f.maakWerk('Klant Een');
    const factuur = { ...f.eigenaar.context, projectId: werk, betaaltermijn: 14, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
    const boek = async (b) => { const vb = await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', b);
      return { vb, boek: await f.api('/api/bedrijf/ondernemen/factuur/boek', { ...b, bronVersie: vb.body.bronVersie, idem: crypto.randomUUID(), akkoord: true }) }; };
    const eerste = await boek(factuur);
    assert.equal(eerste.boek.status, 200, JSON.stringify(eerste.boek.body));
    const verkocht = async () => (await f.api('/api/supplier/facturen/mijn', {}, v.supplier)).body.verkocht.length;
    const facturen = await verkocht();
    assert.ok(facturen >= 1);

    /* ---- de gewone eigenaar: alles staat er ---- */
    const sporen = [ZAAK, 'Geheime sake', 'Klant Een', eerste.boek.body.factuur.id];
    const alsBeheerder = async (moment) => {
      const beeld = (await ond('beeld')).body.onderneming;
      assert.equal(beeld.zaak.code, ZAAK, moment);
      assert.ok(!beeld.zaakVervallen, moment + ': er is niets uit te leggen');
      for (const [pad, veld] of Object.entries(ZAAKDELEN)) {
        const r = await ond(pad);
        assert.equal(r.status, 200, moment + ' ' + pad);
        if (pad !== 'klussen') assert.ok(r.body[veld], moment + ': ' + pad + ' leest de zaak');   // zonder offertes zijn er geen klussen
      }
      assert.equal((await ond('debiteuren')).body.debiteuren.bedrag, 120, moment);
      assert.equal((await ond('relaties')).body.relaties.totaal, 1, moment);
      assert.equal((await ond('toegang')).body.toegang.stand, 'bestaat', moment);
      assert.ok((await ond('dagbeeld')).body.cijfers.every(c => c.gemeten), moment);
      for (const [pad, b] of Object.entries(schrijft())) assert.equal((await ond(pad, b)).status, 200, moment + ' ' + pad);
      assert.equal((await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)).status, 200, moment);
      assert.equal((await f.api('/api/supplier/onderneming', {}, v.supplier)).body.onderneming.id, v.onderneming, moment);
    };
    await alsBeheerder('als beheerder');
    const naam = (await ond('beeld')).body.onderneming.naam, saldo = (await ond('kas')).body.kas.stand.start;
    assert.equal(saldo, 4000 + beurt);

    /* ---- weggehaald: niets van de zaak, wel een uitleg ---- */
    await haalWeg(f, ZAAK, v.supplier, 'Test ondernemer');
    const lek = [];
    for (const pad of [...Object.keys(ZAAKDELEN), ...EIGEN]) {
      const r = await ond(pad), tekst = JSON.stringify(r.body);
      assert.equal(r.status, 200, pad + ' blijft gewoon antwoorden: ' + tekst.slice(0, 200));
      if (ZAAKDELEN[pad] && r.body[ZAAKDELEN[pad]] !== null) lek.push(pad + ' leest de zaak');
      for (const spoor of sporen) if (tekst.includes(spoor)) lek.push(pad + ' draagt "' + spoor + '"');
    }
    assert.deepEqual(lek, [], 'na zijn vertrek geeft geen enkele deur nog iets van de zaak');
    const beeld = (await ond('beeld')).body.onderneming;
    assert.equal(beeld.zaak, null);
    assert.equal(beeld.naam, naam, 'de naam van de zaak is openbaar en blijft staan');
    assert.deepEqual([beeld.werkvormen, beeld.feiten.klanten, beeld.feiten.personeel], [[], 0, 0]);
    assert.match(beeld.zaakVervallen.uitleg, /niet \(meer\) als beheerder bij /);
    assert.ok(beeld.zaakVervallen.uitleg.includes(naam) && beeld.zaakVervallen.hoe, 'met de naam en met wat hij kan doen');
    assert.equal((await ond('toegang')).body.toegang.stand, 'geen-zaak');
    assert.match((await ond('toegang')).body.toegang.uitleg, /niet \(meer\) als beheerder/);
    const dag = (await ond('dagbeeld')).body;
    assert.deepEqual(dag.cijfers.map(c => c.gemeten), [false]);
    assert.match(dag.cijfers[0].reden, /niet \(meer\) als beheerder/);
    for (const opdracht of (await ond('ontwerp/opdrachten')).body.opdrachten.map(x => x.id)) {
      const r = await ond('ontwerp', { opdracht, vraag: 'Wat mist er nog?' });
      assert.equal(r.status, 200, opdracht);
      for (const spoor of sporen) assert.ok(!JSON.stringify(r.body).includes(spoor), 'ook het ontwerp (' + opdracht + ') draagt niets van de zaak');
    }

    /* ---- en hij schrijft er niets meer in ---- */
    const pogingen = [];
    for (const [pad, b] of Object.entries(schrijft())) pogingen.push([pad, await ond(pad, b)]);
    const werkos = { ...f.eigenaar.context, idem: crypto.randomUUID(), akkoord: true };
    const tweede = await f.maakWerk('Klant Twee'), nieuw = await boek({ ...factuur, projectId: tweede });
    pogingen.push(['factuur/voorbeeld', nieuw.vb], ['factuur/boek', nieuw.boek],
      ['factuur/beeld', await f.api('/api/bedrijf/ondernemen/factuur/beeld', { ...f.eigenaar.context, projectId: werk })],
      ['factuur/afwikkelen', await f.api('/api/bedrijf/ondernemen/factuur/afwikkelen', { ...werkos, projectId: werk, soort: 'ontvangst', versie: 0,
        bedragMinor: 4000, datum: new Date().toISOString().slice(0, 10), referentie: 'AFSCHRIFT-1', reden: 'Ontvangst gecontroleerd' })],
      ['financien', await f.api('/api/bedrijf/ondernemen/financien', f.eigenaar.context)],
      ['kassaldo', await f.api('/api/bedrijf/ondernemen/kassaldo', { ...werkos, bedragMinor: 100 })]);
    assert.deepEqual(pogingen.filter(([, r]) => r.status !== 403).map(([wat, r]) => wat + ' gaf ' + r.status), [], 'elke deur die iets van de zaak leest of schrijft, weigert');
    for (const [wat, r] of pogingen) assert.match(r.body.error, /niet \(meer\) als beheerder/, wat + ' zegt waarom');
    assert.equal(await verkocht(), facturen, 'er staat geen factuur bij in de boeken van de zaak');
    assert.equal((await f.api('/api/supplier/onderneming', {}, v.supplier)).body.onderneming, null, 'de zaak hangt niet meer aan zijn onderneming');
    assert.equal((await ond('koppel', { code: ZAAK })).status, 403, 'en opnieuw koppelen kan hij niet');
    const aanvraag = await ond('aanvraag', { naam: 'Test ondernemer', contact: '0612345678' });
    assert.equal(aanvraag.status, 409);
    assert.match(aanvraag.body.uitleg, /nieuwe onderneming/, 'een nieuwe zaak onder de naam van de oude vraagt hij niet aan');
    /* Wat van hem is, blijft van hem. */
    assert.equal((await ond('rechtsvorm', { rechtsvorm: 'bv' })).body.onderneming.rechtsvorm.id, 'bv');
    assert.equal((await ond('bestuur/zet', { codenaam: 'Van Dam Beheer', rol: 'commissaris', extern: true })).status, 200);
    assert.deepEqual((await ond('bestuur')).body.bestuur.bestuurders.map(x => x.codenaam), ['Van Dam Beheer']);
    const voorstel = (await f.api('/api/concern/discovery', { onderneming: v.onderneming }, v.token)).body.voorstel;
    assert.deepEqual([voorstel.naam, voorstel.vestigingen, voorstel.branche], [null, [], null], 'en een entiteit wordt niet uit de zaak voorgesteld');

    /* ---- weer beheerder: alles werkt weer, zonder opnieuw te koppelen ---- */
    await wordBeheerder(f, v.supplier, { naam: 'Test ondernemer', login: v.login });
    assert.equal((await ond('kas')).body.kas.stand.start, saldo, 'het saldo van voor zijn vertrek, niet dat van zijn poging');
    await alsBeheerder('weer beheerder');
    assert.equal((await boek({ ...factuur, projectId: tweede })).boek.status, 200, 'en factureren in naam van de zaak kan weer');
  } finally { await f.sluit(); }
});

test('de plek komt vrij voor de beheerder van nu, en de weigering verklapt niets aan een buitenstaander', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK_OPVOLGER });
  try {
    const buiten = await account(f, 'Buitenstaander'), idBuiten = await onderneming(f, buiten, 'Nieuwsgierig');
    const vrij = await f.api('/api/onderneming/koppel', { id: idBuiten, code: ZAAK_OPVOLGER }, buiten.token);
    const v = await verkoper(f);
    const bezet = await f.api('/api/onderneming/koppel', { id: idBuiten, code: ZAAK_OPVOLGER }, buiten.token);
    assert.equal(vrij.status, 403);
    assert.deepEqual([bezet.status, bezet.body], [vrij.status, vrij.body], 'of er al een onderneming aan hangt, gaat hem niet aan');

    const nieuw = await account(f, 'Nieuwe directeur'), idNieuw = await onderneming(f, nieuw, 'De opvolger');
    await wordBeheerder(f, v.supplier, nieuw);
    const wacht = await f.api('/api/onderneming/koppel', { id: idNieuw, code: ZAAK_OPVOLGER }, nieuw.token);
    assert.equal(wacht.status, 409, 'zolang de vorige nog beheerder is, houdt hij de plek');
    assert.match(wacht.body.error, /weg als beheerder.*vervalt dan vanzelf/, 'en de foutmelding zegt wat de weg is: ' + JSON.stringify(wacht.body));

    await haalWeg(f, ZAAK_OPVOLGER, v.supplier, 'Test ondernemer');
    const raak = await f.api('/api/onderneming/koppel', { id: idNieuw, code: ZAAK_OPVOLGER }, nieuw.token);
    assert.equal(raak.status, 200, JSON.stringify(raak.body));
    assert.equal(raak.body.onderneming.zaak.code, ZAAK_OPVOLGER);
    assert.equal((await f.api('/api/supplier/onderneming', {}, v.supplier)).body.onderneming.id, idNieuw, 'de zaak hangt aan de onderneming van nu');

    /* Komt de oude terug als beheerder, dan heeft de zaak nog steeds een onderneming en geen twee. */
    await wordBeheerder(f, v.supplier, { naam: 'Test ondernemer', login: v.login });
    const oud = (await f.api('/api/onderneming/beeld', { id: v.onderneming }, v.token)).body.onderneming;
    assert.equal(oud.zaak, null);
    assert.ok(oud.zaakVervallen.uitleg, 'hij ziet nog steeds waarom');
    assert.equal((await f.api('/api/onderneming/debiteuren', { id: v.onderneming }, v.token)).body.debiteuren, null);
    assert.equal((await f.api('/api/onderneming/koppel', { id: v.onderneming, code: ZAAK_OPVOLGER }, v.token)).status, 409);
    assert.equal((await f.api('/api/onderneming/beeld', { id: idNieuw }, nieuw.token)).body.onderneming.zaak.code, ZAAK_OPVOLGER);
  } finally { await f.sluit(); }
});

/* RTG zet een zaak stil: haar eigen deur gaat dicht (opzet/leverancierpoort.js). Via het
   ledenaccount van de beheerder bleef er een tweede open, en daar boekte zij gewoon door. */
test('een door RTG stilgezette zaak boekt, crediteert en verstuurt niets meer via Werk OS; lezen kan nog', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK_STIL });
  try {
    const v = await verkoper(f), werk = await f.maakWerk(), tweede = await f.maakWerk('Klant Twee');
    const regels = { betaaltermijn: 14, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
    const os = (pad, b = {}, projectId = werk) => f.api('/api/bedrijf/ondernemen/' + pad, { ...f.eigenaar.context, projectId, ...b }, v.token);
    const vast = () => ({ idem: crypto.randomUUID(), akkoord: true });
    const vb = await os('factuur/voorbeeld', regels), geboekt = await os('factuur/boek', { ...regels, ...vast(), bronVersie: vb.body.bronVersie });
    assert.equal(geboekt.status, 200, JSON.stringify(geboekt.body));
    const klaar = await os('factuur/voorbeeld', regels, tweede);
    assert.equal(klaar.status, 200, JSON.stringify(klaar.body));

    const kantoor = await kantoorAlsPersoon(f.base, 'RTG-OFFICE');
    const zet = (status, reden) => f.api('/api/office/partner/status', { code: ZAAK_STIL, status, reden }, kantoor);
    assert.equal((await zet('geschorst', 'toets')).status, 200);
    assert.equal((await f.api('/api/supplier/facturen/mijn', {}, v.supplier)).status, 401, 'haar eigen deur is dicht');
    const ontvangst = { soort: 'ontvangst', versie: 0, bedragMinor: 4000, datum: new Date().toISOString().slice(0, 10), referentie: 'AFSCHRIFT-1', reden: 'Ontvangst gecontroleerd' };
    const pogingen = {
      'relaties/notitie': await f.api('/api/onderneming/relaties/notitie', { id: v.onderneming, codenaam: 'Rode Vos', tekst: 'belt terug' }, v.token),
      'voorbeeld': await os('factuur/voorbeeld', { ...regels, betaaltermijn: 15 }, tweede),
      'boek': await os('factuur/boek', { ...regels, ...vast(), bronVersie: klaar.body.bronVersie }, tweede),
      'creditnota': await os('factuur/boek', { documentSoort: 'creditnota', ...vast(), bronVersie: 'x', reden: 'fout' }),
      'afwikkelen': await os('factuur/afwikkelen', { ...ontvangst, ...vast() }),
      'herinnering/voorbeeld': await os('factuur/herinnering/voorbeeld', { contactIndex: 0 }),
      'herinnering/verstuur': await os('factuur/herinnering/verstuur', { contactIndex: 0, ...vast() })
    };
    assert.deepEqual(Object.entries(pogingen).filter(([, r]) => r.status !== 403 || !/^RTG heeft de werkplek van /.test(r.body.error)).map(([wat, r]) => wat + ' ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 160)), []);
    const beeld = await os('factuur/beeld');
    assert.deepEqual([beeld.status, beeld.body.factuur && beeld.body.factuur.id, beeld.body.afwikkeling.versie], [200, geboekt.body.factuur.id, 0], 'lezen kan nog, en er kwam niets bij');
    assert.equal((await os('financien')).status, 200);

    assert.equal((await zet('actief')).status, 200);
    assert.equal((await os('factuur/afwikkelen', { ...ontvangst, ...vast(), reden: 'Weer open' })).status, 200, 'weer open: de ontvangst staat erin');
    const weer = await os('factuur/boek', { ...regels, ...vast(), bronVersie: klaar.body.bronVersie }, tweede);
    assert.equal(weer.status, 200, JSON.stringify(weer.body));
  } finally { await f.sluit(); }
});

test('een verwijderd account houdt de zaak niet vast en factureert niet meer', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK_VERWIJDERD });
  try {
    const v = await verkoper(f), werk = await f.maakWerk();
    const factuur = { ...f.eigenaar.context, projectId: werk, betaaltermijn: 14, regels: [{ omschrijving: 'Workshop', aantal: 1, stukMinor: 12000, btw: 21 }] };
    assert.equal((await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', factuur)).status, 200, 'tegenproef: met een account gaat het');
    assert.equal((await f.api('/api/supplier/onderneming', {}, v.supplier)).body.onderneming.id, v.onderneming);
    const weg = await f.api('/api/privacy/delete', { password: WACHTWOORD, bevestig: true, akkoord: true }, v.token);
    assert.equal(weg.status, 200, JSON.stringify(weg.body));
    /* Zijn regel in het personeelsregister bleef staan; het account erachter is weg. */
    assert.equal((await f.api('/api/supplier/onderneming', {}, v.supplier)).body.onderneming, null);
    assert.ok((await f.api('/api/bedrijf/ondernemen/factuur/voorbeeld', factuur)).status >= 400);
    const nieuw = await account(f, 'Nieuwe directeur'), idNieuw = await onderneming(f, nieuw, 'De opvolger');
    await wordBeheerder(f, v.supplier, nieuw);
    assert.equal((await f.api('/api/onderneming/koppel', { id: idNieuw, code: ZAAK_VERWIJDERD }, nieuw.token)).status, 200, 'de plek is vrij');
  } finally { await f.sluit(); }
});

/* Er is geen uitzondering voor de oprichter, en die is ook niet nodig: RTG maakt
   hem beheerder van de zaak die uit zijn aanvraag ontstaat, op zijn eigen
   account. Valt die band ergens weg, dan staat hij hier voor een dichte deur. */
test('wie zijn zaak uit de eigen aanvraag kreeg, is er beheerder en leest haar gewoon', { timeout: 240000 }, async () => {
  const f = await fixture();
  try {
    const o = await account(f, 'Oprichter'), id = await onderneming(f, o, 'Glasheldere Ramen'), ond = roep(f, o.token, id);
    await ond('intake', { persoon: { urenPerWeek: 32, ervaringJaren: 8, startkapitaal: 15000, verkoopervaring: true },
      idee: { branche: 'zzp', wat: 'Ramen wassen bij bedrijven', doelgroep: 'Kantoren', plaats: 'Haarlem', onderscheid: 'Vaste ploeg, avondwerk, geen onderaannemers',
        verkoopmodel: 'abonnement', prijs: 120, kostprijs: 30, verwachtPerMaand: 60, vasteLasten: 1800 } });
    assert.equal((await ond('plan/vastleggen')).status, 200);
    const aanvraag = await ond('aanvraag', { naam: 'Oprichter', contact: o.login });
    assert.equal(aanvraag.status, 200, JSON.stringify(aanvraag.body));
    assert.ok(!(await ond('beeld')).body.onderneming.zaakVervallen, 'zonder zaak is er niets vervallen');

    /* Een mens van RTG beslist en tekent de eerste termijn af; daarna staat de zaak er. */
    const eig = (await f.api('/api/auth/login', { login: require('../server/eigenaar').OWNER_EMAIL, password: 'Imran', pasApp: 'business' })).body.token;
    const kantoor = (await f.api('/api/account/start', { rol: 'kantoor' }, eig)).body.token, aid = aanvraag.body.aanmelding.id;
    const besluit = await f.api('/api/aanmelding/beslis', { id: aid, besluit: 'geaccepteerd', notitie: 'welkom', contractEuro: 5000 }, kantoor);
    assert.equal(besluit.status, 200, JSON.stringify(besluit.body));
    const termijn = await f.api('/api/aanmelding/termijn-voldaan', { id: aid, maand: 1 }, kantoor);
    assert.ok(termijn.body.zaak && termijn.body.zaak.code, JSON.stringify(termijn.body));

    const stand = (await ond('aanvraag/stand')).body;
    assert.equal(stand.stand, 'gekoppeld', JSON.stringify(stand));
    assert.ok(stand.onderneming.zaak, 'hij is beheerder van zijn eigen zaak: ' + JSON.stringify(stand.onderneming.zaakVervallen));
    assert.equal(stand.onderneming.zaak.code, termijn.body.zaak.code);
    for (const pad of ['relaties', 'debiteuren', 'crediteuren', 'kas']) assert.ok((await ond(pad)).body[ZAAKDELEN[pad]], pad + ' leest zijn eigen zaak');
    assert.equal((await ond('toegang')).body.toegang.stand, 'bestaat');

    /* Zijn medebeheerder haalt hem weg. Zijn scherm vraagt de stand van de aanvraag bij elk
       bezoek op: dat blijft een antwoord met een reden, en wordt geen foutcode. */
    const code = termijn.body.zaak.code, alsZaak = async (a) => (await f.api('/api/account/start', { rol: 'personeel', code }, a.token)).body.token;
    const mede = await account(f, 'Medebeheerder');
    await wordBeheerder(f, await alsZaak(o), mede);
    await haalWeg(f, code, await alsZaak(mede), 'Oprichter');
    for (const keer of [1, 2]) {
      const r = await ond('aanvraag/stand');
      assert.deepEqual([r.status, r.body.stand], [200, 'koppelen-mislukt'], 'keer ' + keer + ': ' + JSON.stringify(r.body));
      assert.match(r.body.error, /niet \(meer\) als beheerder/); assert.ok(r.body.uitleg);
    }
  } finally { await f.sluit(); }
});

/* De keuzelijst op het Concern-scherm. Wie er gewoon werkt, hoort daar geen zaak te
   zien staan: koppelen wordt hem toch geweigerd. */
test('alleen wie de zaak nu beheert, krijgt haar aangeboden om te koppelen', { timeout: 240000 }, async () => {
  const f = await fixture({ DEMO_SUPPLIER: ZAAK_KEUZE });
  try {
    const v = await verkoper(f), mijn = async (a) => (await f.api('/api/onderneming/mijn', {}, a.token)).body.zaken.map((z) => z.code);
    const m = await account(f, 'Gewone medewerker'), b = await account(f, 'Tweede beheerder');
    assert.deepEqual(await mijn(m), []);
    await wordBeheerder(f, v.supplier, m, 'staff'); await wordBeheerder(f, v.supplier, b);
    assert.deepEqual(await mijn(m), [], 'hij werkt er, en beheert haar niet');
    assert.deepEqual(await mijn(b), [ZAAK_KEUZE]);
    await haalWeg(f, ZAAK_KEUZE, v.supplier, b.naam);
    assert.deepEqual(await mijn(b), [], 'weggehaald, dus ook uit de lijst');
  } finally { await f.sluit(); }
});
