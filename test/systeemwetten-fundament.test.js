/* REPRODUCEERBAAR BEWIJS: RTG SYSTEEMWETTEN & RTG HORECA REFERENTIE-IMPLEMENTATIE.

   Toetst alle gedeelde systeemwetten in server/kern/systeemwetten/, de Edge
   Plan Twin-vooruitblik (taakbeeld-vooruitblik.js + public/shared/edge/taakbeeld.js)
   en RTG Horeca als eerste volledig aangesloten referentie-implementatie:
     1. Centrale frictie en gezag (geen tweede schaal, centrale bodem wint altijd)
     2. Cryptografische herkomstketen (aanmaak + uit-volgorde afwikkeling + knoeidetectie)
     3. Edge Plan Twin-vooruitblik + eerlijke onbekenden (geen /api/-pad, geen innerHTML)
     4. Horeca droogloop (verandertWerkelijkheid: false, nul opslagmutatie, nul bon)
     5. Horeca idempotentie (dubbele klik / offline herhaling -> geen dubbele korting of bon)
     6. Horeca soft-commit intrekken (append-only, blokkeert latere bevestiging, zegelketen klopt)
     7. Geen uitvoeringsweg in pure systeemwet- en vooruitblikmodules (structurele toets)

   Draai los: node --test test/systeemwetten-fundament.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ONGEMETEN } = require('./lib/ongemetenpad'); // de proef kwam hier niet bij
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { startServer } = require('./helper');
const { NIVEAUS } = require('../server/kern/frictie');
const { frictieVan } = require('../server/kern/systeemwetten/gezag');
const { verzegel, verzegelAfwikkeling, verifieerKeten } = require('../server/kern/systeemwetten/herkomst');
const { verzoekSleutel } = require('../server/kern/systeemwetten/uitvoering');
const { taakBeeld, zonderPlan } = require('../server/kern/stuur/taakbeeld');
const planStap = require('../server/kern/stuur/lusstap-plan');
const Tekenaar = require('../public/shared/edge/taakbeeld');

const ROOT = path.join(__dirname, '..');

function nepDocument() {
  const maak = (tag) => ({
    tagName: tag, kinderen: [], attrs: {}, className: '', _tekst: '',
    set textContent(t) { this._tekst = String(t); this.kinderen = []; },
    get textContent() { return this._tekst + this.kinderen.map((k) => k.textContent).join(''); },
    setAttribute(k, v) { this.attrs[k] = v; },
    get firstChild() { return this.kinderen[0] || null; },
    appendChild(k) { this.kinderen.push(k); return k; },
    get innerHTML() { throw new Error('innerHTML verboden'); },
    set innerHTML(_v) { throw new Error('innerHTML verboden'); }
  });
  return { createElement: maak, createTextNode: (t) => ({ textContent: t }) };
}

test('1. centrale frictie gebruikt uitsluitend kern/frictie NIVEAUS en wijkt nooit onder de bodem', () => {
  assert.equal(frictieVan({ laag: 'verboden' }).frictieNiveau, NIVEAUS.hand);
  assert.equal(frictieVan({ laag: 'mensbevestigt' }).frictieNiveau, NIVEAUS.assist);
  assert.equal(frictieVan({ laag: 'mag' }).frictieNiveau, NIVEAUS.auto);
  assert.equal(frictieVan({ laag: 'onbekend-woord' }).frictieNiveau, NIVEAUS.assist,
    'onbekend valt veilig terug op assist');
  // Centrale bodem op /api/bank/sepa (assist) en /api/aanmelding/beslis (hand) wint zelfs als domein `mag` zegt.
  const sepa = frictieVan({ laag: 'mag', pad: '/api/bank/sepa' });
  assert.equal(sepa.frictieNiveau, NIVEAUS.assist);
  assert.equal(sepa.bodemId, 'geld-het-huis-uit');
  const pas = frictieVan({ laag: 'mag', pad: '/api/aanmelding/beslis' });
  assert.equal(pas.frictieNiveau, NIVEAUS.hand);
  assert.equal(pas.bodemId, 'pasbesluit');
});

test('2. cryptografische herkomstketen blijft heel bij uit-volgorde afwikkeling en verraadt 1 byte manipulatie', () => {
  const b1 = { id: 'b1', at: '2026-12-25T10:00:00Z', handeling: 'korting.toekennen', gegevens: { centen: 1000 }, stand: 'wacht', bevestigdDoor: null, uitkomst: null };
  b1.herkomst = verzegel(b1, null, { domein: 'horeca.rahul' });
  b1.afwikkelingZegel = verzegelAfwikkeling(b1);

  const b2 = { id: 'b2', at: '2026-12-25T10:01:00Z', handeling: 'medewerker.beoordelen', gegevens: {}, stand: 'geweigerd', bevestigdDoor: null, uitkomst: null };
  b2.herkomst = verzegel(b2, b1, { domein: 'horeca.rahul' });
  b2.afwikkelingZegel = verzegelAfwikkeling(b2);

  // Bevestig oudere bon b1 NADAT b2 al is toegevoegd (nieuwste-eerst opslag zoals rahulBonnen).
  b1.stand = 'uitgevoerd';
  b1.bevestigdDoor = 'Manager';
  b1.uitkomst = 'Korting geboekt.';
  b1.afwikkelingZegel = verzegelAfwikkeling(b1);

  const ok = verifieerKeten([b2, b1], { volgorde: 'nieuwste-eerst' });
  assert.equal(ok.geldig, true);
  assert.equal(ok.gecontroleerd, 2);

  // Mutatie 1: wijzig bedrag achteraf -> aanmaakzegel breekt direct.
  const geknoeidAanmaak = JSON.parse(JSON.stringify([b2, b1]));
  geknoeidAanmaak[1].gegevens.centen = 9999;
  const fout1 = verifieerKeten(geknoeidAanmaak, { volgorde: 'nieuwste-eerst' });
  assert.equal(fout1.geldig, false);
  assert.match(fout1.reden, /aanmaakinhoud/);

  // Mutatie 2: wijzig bevestigdDoor achteraf -> afwikkelingszegel breekt direct.
  const geknoeidAfw = JSON.parse(JSON.stringify([b2, b1]));
  geknoeidAfw[1].bevestigdDoor = 'Iemand Anders';
  const fout2 = verifieerKeten(geknoeidAfw, { volgorde: 'nieuwste-eerst' });
  assert.equal(fout2.geldig, false);
  assert.match(fout2.reden, /afwikkeling/);
});

test('3. Edge taakbeeld projecteert Plan Twin droogloop en bewijszegel zonder /api/-pad of innerHTML', () => {
  const acties = [];
  planStap({
    input: {
      doel: 'betaal gecontroleerd en sla agenda op',
      stappen: [
        { id: 's1', capability: '/api/bank/sepa', uitkomst: 'SEPA-betaling voorbereiden' },
        { id: 's2', capability: ONGEMETEN, uitkomst: 'afspraak bewaren', afhankelijkVan: ['s1'] }
      ]
    }
  }, { wereld: 'member', acties, spoor: null, paden: () => ['/api/bank/sepa', '/api/agenda/bewaar'] });

  const taak = taakBeeld({ vraag: 'regel betaling en agenda', acties });
  assert.ok(taak.plan && taak.plan.vooruitblik, 'plan draagt een droogloop-vooruitblik');
  assert.equal(taak.plan.vooruitblik.verandertWerkelijkheid, false);
  assert.equal(taak.plan.vooruitblik.telling.benaderend, 1);
  assert.equal(taak.plan.vooruitblik.telling.nietBeschikbaar, 1);
  assert.equal(taak.plan.stappen[0].vooruitblik.simuleerbaarheid, 'benaderend');
  assert.equal(taak.plan.stappen[1].vooruitblik.simuleerbaarheid, 'niet-beschikbaar');

  const el = Tekenaar.teken(taak, nepDocument());
  const zichtbaar = el.textContent;
  assert.match(zichtbaar, /Vooruitblik \(droogloop\): 1 van 2 stappen vooraf gewogen; 1 stap nog ongemeten/);
  assert.match(zichtbaar, /nog niet gemeten of verklaard/);
  assert.ok(!/\/api\/|allowlist/.test(zichtbaar), 'geen intern pad of allowlist op het scherm');

  // zonderPlan stript het zware ruwe planobject zonder de originele actie te wijzigen.
  const gestript = acties.map(zonderPlan);
  assert.equal('plan' in gestript[0], false);
  assert.ok(acties[0].plan, 'originele actie blijft ongewijzigd');
});

test('4. pure systeemwet- en vooruitblikmodules hebben structureel geen uitvoeringsweg', () => {
  for (const rel of [
    'server/kern/systeemwetten/gezag.js',
    'server/kern/systeemwetten/herkomst.js',
    'server/kern/systeemwetten/uitvoering.js',
    'server/kern/stuur/taakbeeld-vooruitblik.js'
  ]) {
    const bron = fs.readFileSync(path.join(ROOT, rel), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ' ')
      .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');
    for (const verboden of [/\bfetch\s*\(/, /stuurRoep/, /https?\.request/, /child_process/, /\.schrijf\s*\(/]) {
      assert.ok(!verboden.test(bron), rel + ' heeft een verboden uitvoeringsweg: ' + verboden);
    }
  }
  assert.equal(verzoekSleutel({ idempotencyKey: '  abc-123 \n ' }), 'abc-123');
});

test('5. RTG Horeca referentie (HTTP): droogloop, idempotentie, soft-commit intrekken en geverifieerde zegelketen', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-systeemwetten-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: tmp, RTG_DEMO: '1' } });
  const post = (pad, body, token, extraHeaders) => fetch(base + pad, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' },
      token ? { Authorization: 'Bearer ' + token } : {}, extraHeaders || {}),
    body: JSON.stringify(body || {})
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));

  try {
    const roster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body;
    const mgr = (roster.staff || []).find((x) => x.role === 'manager') || roster.staff[0];
    const tok = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
    const H = (pad, body, hdr) => post(pad, body, tok, hdr);

    const rek = (await H('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: 'SW-1', gasten: 2 })).body.rekening;
    await H('/api/supplier/horeca/rekening/regel', { rekeningId: rek.id, naam: 'Menu', prijs: 100, aantal: 1, gang: 1, station: 'warm' });

    // A. Droogloop verandert niets en maakt nul bonnen aan.
    const voorBonnen = (await H('/api/supplier/horeca/rahul/bonnen', {})).body.aantal;
    const droog = await H('/api/supplier/horeca/rahul/doe', {
      droogloop: true,
      handeling: 'korting.toekennen',
      gegevens: { rekeningId: rek.id, centen: 1500, reden: 'drooglooptest' }
    });
    assert.equal(droog.status, 200);
    assert.equal(droog.body.droogloop, true);
    assert.equal(droog.body.verandertWerkelijkheid, false);
    assert.equal(droog.body.frictie.frictieNiveau, NIVEAUS.assist);
    assert.equal(droog.body.compensatie.voorUitvoering, 'intrekbaar');
    assert.equal((await H('/api/supplier/horeca/rahul/bonnen', {})).body.aantal, voorBonnen,
      'droogloop mag geen bon aanmaken');

    // B. Idempotentie op echte uitvoering (kortingsgrens op € 20 zodat korting van € 10 direct boekt).
    await H('/api/supplier/horeca/rahul/grens', { centen: 2000 });
    const k1 = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'korting.toekennen',
      idempotencyKey: 'horeca-korting-sw-1',
      gegevens: { rekeningId: rek.id, centen: 1000, reden: 'idempotente korting' },
      waarom: 'Eerste tik'
    });
    const k2 = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'korting.toekennen',
      idempotencyKey: 'horeca-korting-sw-1',
      gegevens: { rekeningId: rek.id, centen: 1000, reden: 'idempotente korting' },
      waarom: 'Dubbele tik of offline replay'
    });
    assert.equal(k1.body.bon.stand, 'uitgevoerd');
    assert.equal(k2.body.herhaald, true);
    assert.equal(k2.body.bon.id, k1.body.bon.id, 'herhaalde aanroep geeft exact dezelfde bon terug');
    const kConflict = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'korting.toekennen',
      idempotencyKey: 'horeca-korting-sw-1',
      gegevens: { rekeningId: rek.id, centen: 1500, reden: 'ander bedrag op zelfde sleutel' }
    });
    assert.equal(kConflict.status, 409, 'zelfde sleutel voor ander bedrag geeft 409 Conflict');
    const rekNa = (await H('/api/supplier/horeca/rekening', { rekeningId: rek.id })).body.rekening;
    assert.equal(rekNa.kortingen.length, 1, 'korting mag ondanks dubbele tik maar een keer geboekt zijn');

    // En via de HTTP Idempotency-Key-header weigert de serverpoort een afwijkende payload met 409.
    const h1 = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'werklijst.samenvatten', gegevens: { modus: 'alles' }
    }, { 'Idempotency-Key': 'horeca-hdr-sw-1' });
    const h2 = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'werklijst.samenvatten', gegevens: { modus: 'anders' }
    }, { 'Idempotency-Key': 'horeca-hdr-sw-1' });
    assert.equal(h1.status, 200);
    assert.equal(h2.status, 409, 'zelfde Idempotency-Key-header met gewijzigde payload wordt geweigerd');

    // C. Soft-commit intrekken van een wachtend voorstel (boven grens -> wacht).
    const wacht = await H('/api/supplier/horeca/rahul/doe', {
      handeling: 'korting.toekennen',
      gegevens: { rekeningId: rek.id, centen: 5000, reden: 'te hoog voorstel' },
      waarom: 'Voorstel boven grens'
    });
    assert.equal(wacht.body.bon.stand, 'wacht');
    const ingetrokken = await H('/api/supplier/horeca/rahul/bevestig', {
      bonId: wacht.body.bon.id, actie: 'intrekken', reden: 'gast koos voor kop koffie'
    });
    assert.equal(ingetrokken.status, 200);
    assert.equal(ingetrokken.body.bon.stand, 'ingetrokken');
    assert.ok(ingetrokken.body.bon.ingetrokkenDoor);

    // Een ingetrokken voorstel kan niet alsnog worden bevestigd.
    const alsnog = await H('/api/supplier/horeca/rahul/bevestig', { bonId: wacht.body.bon.id });
    assert.equal(alsnog.status, 409);

    // D. Zegelketen over alle bonnen is geverifieerd en geldig.
    const lijst = (await H('/api/supplier/horeca/rahul/bonnen', { hoeveel: 20 })).body;
    assert.equal(lijst.ketenGeldig, true);
    assert.ok(lijst.keten.gecontroleerd >= 2);
    assert.ok(lijst.bonnen[0].herkomst && lijst.bonnen[0].herkomst.zegelHash.length === 64);
  } finally {
    const exit = new Promise((r) => child.once('exit', r));
    child.kill('SIGTERM');
    await Promise.race([exit, new Promise((r) => setTimeout(r, 3000))]);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('6. RTG Geld: centrale frictie, droogloop zonder mutatie en cryptografisch geketend actielog', () => {
  const { maakGeldbeleid } = require('../server/kern/geldbeleid');
  const db = { data: {} };
  let saves = 0;
  const { geldbeleid } = maakGeldbeleid({ db, save: () => { saves++; } });

  // Droogloop op regelZet raakt geen opslag en schrijft geen logregel.
  const droog = geldbeleid.regelVooruitblik('LID-A', { soort: 'minimumbuffer', niveau: 'voorstellen', drempelCenten: 50000 });
  assert.equal(droog.droogloop, true);
  assert.equal(droog.verandertWerkelijkheid, false);
  assert.equal(droog.frictie.frictieNiveau, NIVEAUS.assist);
  assert.equal(saves, 0);
  assert.equal(geldbeleid.log('LID-A').length, 0);

  // Echte regelzetting projecteert canonieke frictie + compensatie en verzegelt het actielog.
  const r1 = geldbeleid.regelZet('LID-A', { soort: 'minimumbuffer', niveau: 'voorstellen', drempelCenten: 50000 });
  const r2 = geldbeleid.regelZet('LID-A', { soort: 'maanddrempel', niveau: 'klaarzetten', drempelCenten: 150000 });
  assert.equal(r1.regel.frictie.frictieNiveau, NIVEAUS.assist);
  assert.equal(r1.regel.compensatie.weg, '/api/geld/beleid/weg');
  assert.equal(r2.regel.frictie.frictieNiveau, NIVEAUS.assist);

  const keten = geldbeleid.verifieerLog('LID-A');
  assert.equal(keten.geldig, true);
  assert.equal(keten.gecontroleerd, 2);

  // Mutatieproef: knoei aan een opgeslagen logregel -> keten breekt direct.
  db.data.geldbeleid.perLid['LID-A'].log[0].wat = 'Geknoeid';
  assert.equal(geldbeleid.verifieerLog('LID-A').geldig, false);
});

test('7. TravelOS: droogloop op voorstel, zegelketen, soft-commit intrekken en canonieke werkruimte-frictie', () => {
  const crypto = require('node:crypto');
  const { maakInstemming } = require('../server/kern/reisgezelschap-instemming');
  const { projectie } = require('../server/kern/reisgezelschap-werkruimte');
  const db = { data: {} };
  let saves = 0;
  const optie = { id: 'opt-1', titel: 'Kyoto voorjaar', prijsPP: 180000, van: '2027-04-10', tot: '2027-04-18', kenmerken: ['rustig'] };
  const deelnemers = [{ key: 'LID-1', opgave: { maxPP: 200000 } }, { key: 'LID-2', opgave: { maxPP: 220000 } }];
  const inst = maakInstemming({
    db, save: () => { saves++; }, klok: { datum: () => new Date('2026-12-25T12:00:00Z') }, crypto,
    reisVan: (k, r) => (k === 'LID-1' && r === 'R-1' ? { id: r } : null),
    opgave: { voorDeBerekening: () => deelnemers, deelnameVan: (k) => ({ eigenaar: 'LID-1', key: k }) },
    optieVan: () => optie,
    pastBij: () => ({ past: true, redenen: [] })
  });

  // Droogloop maakt geen versie aan en roept save() niet aan.
  const droog = inst.legVoor('LID-1', 'R-1', 'opt-1', { droogloop: true });
  assert.equal(droog.droogloop, true);
  assert.equal(droog.verandertWerkelijkheid, false);
  assert.equal(droog.frictie.frictieNiveau, NIVEAUS.assist);
  assert.equal(saves, 0);
  assert.equal(inst.beeld('LID-1', 'R-1', 'LID-1').groep, null);

  // Echt voorleggen verzegelt de versie; intrekken (soft-commit) houdt de keten heel.
  const v1 = inst.legVoor('LID-1', 'R-1', 'opt-1');
  assert.equal(v1.ok, true);
  assert.ok(v1.herkomst && v1.herkomst.zegelHash.length === 64);
  assert.equal(inst.beeld('LID-1', 'R-1', 'LID-1').groep.ketenGeldig, true);

  inst.trekVoorstelIn('LID-1', 'R-1');
  const naTrek = inst.beeld('LID-1', 'R-1', 'LID-1');
  assert.equal(naTrek.groep.stand, 'ingetrokken');
  assert.equal(naTrek.groep.ketenGeldig, true);

  // Werkruimte projecteert canonieke frictie en expliciete compensatieweg per rol.
  const wrEig = projectie('eigenaar', {
    vastTeStellen: true, waaromNiet: null, venster: [], opties: [], toetsingen: [], nietGezegd: [],
    grens: null, voorlegging: naTrek, deelnemers: 2, ingevuld: 2, mijn: {}, berekendOp: '2026-12-25T12:00:00Z'
  });
  assert.equal(wrEig.werkruimte.frictie.frictieNiveau, NIVEAUS.assist);
  assert.equal(wrEig.werkruimte.compensatie.weg, '/api/reis/gezelschap/voorstel/trek');
});

test('de gedeelde ingang van de systeemwetten geeft de canonieke modules zelf door', () => {
  const ingang = require('../server/kern/systeemwetten');
  for (const naam of ['gezag', 'herkomst', 'uitvoering'])
    assert.equal(ingang[naam], require('../server/kern/systeemwetten/' + naam), naam);
  assert.equal(ingang.vooruitblik, require('../server/kern/stuur/taakbeeld-vooruitblik'));
});
