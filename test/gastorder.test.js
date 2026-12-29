/* RTG HOSPITALITY GUEST OS -- de gastkant van de horecatoren.

   WAT DIT BESTAND BEWAAKT, en waarom juist deze dingen. De gastkant zet regels
   op DEZELFDE rekening die de bediening ziet. Dat maakt drie soorten fouten
   mogelijk die geen enkele foutmelding geven, en die staan hier alle drie als
   toets:

   1. EEN TWEEDE ADMINISTRATIE. Als een gastbestelling in een eigen opslag zou
      landen, ziet de zaak hem niet en klopt de omzet niet. De toets bestelt als
      gast en leest hem terug via de LEVERANCIERSROUTE -- dezelfde rij of geen
      geslaagde toets.
   2. EEN PRIJS UIT DE TELEFOON. Wie het bedrag mag meesturen, mag zijn eigen
      korting verzinnen. De toets stuurt een eigen prijs mee en eist dat de
      kaartprijs wint.
   3. EEN BELOFTE ZONDER GRENDEL. "Een ernstige allergie gaat eerst langs een
      medewerker" is pas waar als de keuken er ook echt niet aan mag beginnen.
      De toets kijkt op het KEUKENBORD of de regel er weg blijft.

   Verder: de somdiscipline van het splitsen (10,00 door drie is 3,34+3,33+3,33)
   en de idempotentie (twee keer bestellen met dezelfde sleutel is een keer
   bestellen). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer } = require('./helper');
const { registreerGratis } = require('../scripts/lib/gratisaccount');

let BASE, child, ZAAK;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-gast-'));
/* De gast aan tafel heeft een gratis account (eigenaarsbesluit 19 oktober 2026):
   de QR is een extra sleutel bij de sessie, nooit een vervanging. Een /api/gast-
   aanroep zonder eigen token reist met dat account mee; een expliciete null is
   een aanroep zonder account. */
const gastLeden = new Map();
async function post(pad, body, token) {
  if (token === undefined && String(pad).startsWith('/api/gast/')) {
    if (!gastLeden.has(BASE)) gastLeden.set(BASE, await registreerGratis(BASE));
    token = (gastLeden.get(BASE) || {}).token;
  }
  return postKaal(pad, body, token);
}
const postKaal = (pad, body, token) => fetch(BASE + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' } }));
  const roster = (await post('/api/supplier/roster', { code: 'KIKUNOI' })).body;
  const mgr = roster.staff.find(x => x.role === 'manager') || roster.staff[0];
  ZAAK = (await post('/api/supplier/login', { code: 'KIKUNOI', staffId: mgr.id, pin: '1234' })).body.token;
  assert.ok(ZAAK, 'de zaak-inlog werkt');
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

/* Elke toets krijgt zijn EIGEN tafel. Anders erven ze elkaars open rekening --
   per tafel is er hooguit een -- en dan slaagt een toets om de verkeerde reden
   of zakt hij door de buurman. */
let tafelTeller = 0;
async function opstelling() {
  const tafel = 'Tafel ' + (++tafelTeller);
  const qr = await post('/api/supplier/horeca/gast/qr', { tafel }, ZAAK);
  assert.equal(qr.status, 200, 'de zaak moet een QR voor een tafel kunnen uitgeven');
  return { zaak: ZAAK, token: qr.body.token, tafel };
}

test('de QR wijst een tafel aan, en een onbekende code doet dat niet', async () => {
  const { token, tafel } = await opstelling();
  const goed = await post('/api/gast/tafel', { token });
  assert.equal(goed.status, 200);
  assert.equal(goed.body.tafel, tafel);
  assert.ok(goed.body.kaart.length > 0, 'de kaart van de zaak hoort mee te komen');
  assert.ok(goed.body.kaart.every(k => typeof k.centen === 'number'), 'elke kaartregel draagt een prijs in centen');

  const fout = await post('/api/gast/tafel', { token: 'zomaarwatlettersxx' });
  assert.equal(fout.status, 404);
  assert.equal(fout.body.code, 'qr-onbekend');
});

test('een gastbestelling komt op dezelfde rekening die de zaak ziet, en de prijs komt van de kaart', async () => {
  const { zaak, token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);

  const aan = await post('/api/gast/aanschuiven', { token, naam: 'Sam' });
  assert.equal(aan.status, 200);
  const sleutel = aan.body.sleutel;
  assert.ok(sleutel && sleutel.length >= 24, 'aanschuiven levert een tafelsleutel');
  // op de rekening staat de codenaam van het account, niet een zelfgekozen naam
  assert.equal(aan.body.ik.handle, gastLeden.get(BASE).codenaam);

  /* De telefoon stuurt een eigen prijs mee. Die hoort genegeerd te worden:
       de kaart van de zaak bepaalt wat iets kost. */
  const best = await post('/api/gast/bestel', {
      sleutel, items: [{ itemId: item.id, aantal: 2, centen: 1 }] });
  assert.equal(best.status, 200, JSON.stringify(best.body).slice(0, 200));
  assert.equal(best.body.toegevoegd, 1);
  assert.equal(best.body.centen, item.centen * 2,
      'de prijs komt van de kaart en niet uit de telefoon');

  /* En nu het punt van deze hele laag: ziet de ZAAK dezelfde regel? */
  const lijst = await post('/api/supplier/horeca/rekeningen', { status: 'open' }, zaak);
  const opTafel = lijst.body.rekeningen.find(r => r.tafel === tafel);
  assert.ok(opTafel, 'de gastrekening hoort in de lijst van de zaak te staan');
  assert.equal(opTafel.regels, 1);
  assert.equal(opTafel.totalen.netto, item.centen * 2,
      'de zaak telt hetzelfde bedrag als de gast ziet');
});

test('twee keer bestellen met dezelfde sleutel is een keer bestellen', async () => {
  const { token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Noor' });

  const een = await post('/api/gast/bestel', { sleutel: aan.sleutel, idem: 'abc-123',
      items: [{ itemId: item.id, aantal: 1 }] });
  const twee = await post('/api/gast/bestel', { sleutel: aan.sleutel, idem: 'abc-123',
      items: [{ itemId: item.id, aantal: 1 }] });
  assert.equal(een.status, 200);
  assert.equal(twee.status, 200);
  assert.equal(twee.body.herhaald, true, 'de tweede keer wordt herkend als dezelfde handeling');

  const rek = await post('/api/gast/rekening', { sleutel: aan.sleutel });
  assert.equal(rek.body.rekening.regels.length, 1,
      'er hoort een regel op de rekening te staan, niet twee');
});

test('een ernstige allergie gaat langs een medewerker, en de keuken mag er niet aan beginnen', async () => {
  const { zaak, token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Rik' });

  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel,
      allergie: 'ernstige notenallergie', items: [{ itemId: item.id, aantal: 1 }] });
  assert.equal(best.status, 200, 'de bestelling wordt niet geweigerd, hij wacht');
  assert.ok(best.body.bevestiging, 'er hoort een bevestiging gevraagd te worden');
  assert.equal(best.body.bevestiging.code, 'allergie-ernstig');

  // de zaal geeft de gang vrij; zonder de grendel zou de keuken nu beginnen
  const rekId = best.body.rekening.rekeningId;
  await post('/api/supplier/horeca/gang/vrij', { rekeningId: rekId, gang: 0 }, zaak);
  const bord1 = await post('/api/supplier/horeca/keuken/bord', {}, zaak);
  const opBord = (b) => (b.body.bonnen || []).filter(x => x.rekeningId === rekId);
  assert.equal(opBord(bord1).length, 0,
      'zolang niemand heeft bevestigd, hoort deze regel NIET op het keukenbord te staan');

  // de wachtrij van de zaak toont hem wel, met de reden erbij
  const wacht = await post('/api/supplier/horeca/gast/wachtrij', {}, zaak);
  assert.equal(wacht.body.aantal, 1);
  assert.equal(wacht.body.wachtrij[0].allergie, 'ernstige notenallergie');

  // na bevestiging staat hij er wel
  const regelId = wacht.body.wachtrij[0].regelId;
  const bev = await post('/api/supplier/horeca/gast/bevestig', { rekeningId: rekId, regelId, akkoord: true }, zaak);
  assert.equal(bev.status, 200);
  const bord2 = await post('/api/supplier/horeca/keuken/bord', {}, zaak);
  assert.equal(opBord(bord2).length, 1, 'na bevestiging hoort de keuken hem wel te zien');
});

test('afwijzen kan niet zonder reden, en de gast leest die reden', async () => {
  const { zaak, token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Ines' });
  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel,
      allergie: 'schaaldieren, ernstig', items: [{ itemId: item.id, aantal: 1 }] });
  const rekId = best.body.rekening.rekeningId;
  assert.equal(best.body.rekening.regels.length, 1, 'de bestelde regel staat eerst op de rekening');
  const wacht = await post('/api/supplier/horeca/gast/wachtrij', {}, zaak);
  const regelId = wacht.body.wachtrij[0].regelId;

  const zonder = await post('/api/supplier/horeca/gast/bevestig',
      { rekeningId: rekId, regelId, akkoord: false }, zaak);
  assert.equal(zonder.status, 400, 'afwijzen zonder reden hoort niet te kunnen');

  const met = await post('/api/supplier/horeca/gast/bevestig',
      { rekeningId: rekId, regelId, akkoord: false, reden: 'De saus bevat garnalenpasta.' }, zaak);
  assert.equal(met.status, 200);
  const rek = await post('/api/gast/rekening', { sleutel: aan.sleutel });
  assert.equal(rek.body.rekening.regels.length, 0, 'de afgewezen regel gaat van de rekening af');
});

test('uitverkocht is uitverkocht, en de gast krijgt te horen waarom', async () => {
  const { zaak, token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Bo' });

  await post('/api/supplier/horeca/gast/uitverkocht', { itemId: item.id, uit: true }, zaak);
  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel, items: [{ itemId: item.id, aantal: 1 }] });
  assert.equal(best.status, 409);
  assert.equal(best.body.code, 'uitverkocht');
  assert.match(best.body.error, /uitverkocht/i);

  const waarom = await post('/api/gast/waarom', { sleutel: aan.sleutel, itemId: item.id });
  const overDit = waarom.body.antwoorden.find(a => a.code === 'uitverkocht');
  assert.ok(overDit, 'de waarom-route hoort dezelfde reden te geven als de weigering');

  /* En weer terugzetten. De toetsen delen een zaak, en "uitverkocht" is een
     eigenschap van de ZAAK en niet van deze tafel -- laten staan liet de
     tijdlijn-toets hieronder zakken op een gerecht dat er niet meer was. Een
     toets die de wereld vuil achterlaat, laat de volgende om de verkeerde
     reden zakken. */
  await post('/api/supplier/horeca/gast/uitverkocht', { itemId: item.id, uit: false }, zaak);
});

test('alcohol kan een gast niet zelf openzetten door een leeftijd te beweren', async () => {
  const { token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const drank = zicht.body.kaart.find(k => k.alcohol);
  assert.ok(drank, 'de demozaak hoort iets met alcohol op de kaart te hebben');
  // de gast beweert dat hij 40 is
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Cas', leeftijd: 40 });
  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel, items: [{ itemId: drank.id, aantal: 1 }] });
  assert.equal(best.status, 409);
  assert.equal(best.body.code, 'leeftijd',
      'een beweerde leeftijd hoort de alcoholdeur niet te openen; alleen een geverifieerde');
});

test('gelijk delen verliest geen cent: 10,00 door drie is 3,34 + 3,33 + 3,33', async () => {
  const { zaak, token, tafel } = await opstelling();
  const { body: a } = await post('/api/gast/aanschuiven', { token, naam: 'Een' });
  const { body: b } = await post('/api/gast/aanschuiven', { token, naam: 'Twee' });
  await post('/api/gast/aanschuiven', { token, naam: 'Drie' });

  /* Precies 10,00 op de rekening zetten doet de ZAAK, want de kaartprijzen
       zijn wat ze zijn. Dat mag: het gaat hier om de verdeling, niet om wie
       heeft besteld. */
  const rekId = (await post('/api/gast/rekening', { sleutel: a.sleutel })).body.rekening.rekeningId;
  await post('/api/supplier/horeca/rekening/regel',
      { rekeningId: rekId, naam: 'Tafelwater', centen: 1000, aantal: 1 }, zaak);

  const verd = await post('/api/gast/verdeel', { sleutel: a.sleutel, wijze: 'gelijk' });
  assert.equal(verd.status, 200, JSON.stringify(verd.body).slice(0, 200));
  const centen = verd.body.delen.map(d => d.centen).sort((x, y) => y - x);
  assert.deepEqual(centen, [334, 333, 333]);
  assert.equal(centen.reduce((t, x) => t + x, 0), 1000, 'de delen tellen exact op tot het geheel');
  assert.ok(verd.body.delen.some(d => d.ik), 'de gast ziet welk deel van hem is');

  // en met een fooi erbij klopt de som nog steeds
  await post('/api/gast/fooi', { sleutel: b.sleutel, centen: 500 });
  const verd2 = await post('/api/gast/verdeel', { sleutel: a.sleutel, wijze: 'gelijk' });
  assert.equal(verd2.body.delen.reduce((t, d) => t + d.centen, 0), 1500,
      'na een fooi van 5,00 verdelen we 15,00 en geen cent minder');
});

test('een verdeling die niet optelt wordt geweigerd in plaats van rechtgetrokken', async () => {
  const { zaak, token, tafel } = await opstelling();
  const { body: a } = await post('/api/gast/aanschuiven', { token, naam: 'Een' });
  const { body: b } = await post('/api/gast/aanschuiven', { token, naam: 'Twee' });
  const rekId = (await post('/api/gast/rekening', { sleutel: a.sleutel })).body.rekening.rekeningId;
  await post('/api/supplier/horeca/rekening/regel',
      { rekeningId: rekId, naam: 'Tafelwater', centen: 1000, aantal: 1 }, zaak);

  const scheef = await post('/api/gast/verdeel', { sleutel: a.sleutel, wijze: 'persoon',
      delen: [{ nr: 1, centen: 400 }, { nr: 2, centen: 400 }] });
  assert.equal(scheef.status, 409);
  assert.match(scheef.body.error, /8,00.*10,00|niets gewijzigd/);

  const perc = await post('/api/gast/verdeel', { sleutel: b.sleutel, wijze: 'percentage',
      delen: [{ nr: 1, procent: 60 }, { nr: 2, procent: 30 }] });
  assert.equal(perc.status, 400, 'percentages die niet op 100 uitkomen horen te worden geweigerd');
});

test('afrekenen doet alleen wat er echt kan, en zegt wat er niet kan', async () => {
  const { zaak, token, tafel } = await opstelling();
  const { body: a } = await post('/api/gast/aanschuiven', { token, naam: 'Sam' });
  const rekId = (await post('/api/gast/rekening', { sleutel: a.sleutel })).body.rekening.rekeningId;
  await post('/api/supplier/horeca/rekening/regel',
      { rekeningId: rekId, naam: 'Tafelwater', centen: 1000, aantal: 1 }, zaak);

  /* Eerst staat hij open bij de zaak; zonder deze helft zou "niet meer open"
     hieronder ook slagen als de zaak nooit een open rekening te zien kreeg. */
  const voorBetalen = await post('/api/supplier/horeca/rekeningen', { status: 'open' }, zaak);
  assert.ok(voorBetalen.body.rekeningen.some(r => r.id === rekId), 'voor het betalen staat de rekening open bij de zaak');

  // kaart en online bestaan hier niet vanaf de telefoon: dat wordt gezegd
  const pin = await post('/api/gast/betaal', { sleutel: a.sleutel, wijze: 'pin' });
  assert.equal(pin.status, 501);
  assert.equal(pin.body.code, 'rail-ontbreekt');
  assert.deepEqual(pin.body.rails, ['bon', 'tegoed', 'kamer']);

  // met een echte cadeaubon van de zaak lukt het wel, en dan is hij ook echt betaald
  const bon = await post('/api/supplier/horeca/bon/maak', { soort: 'cadeaubon', centen: 1000 }, zaak);
  const bonCode = bon.body.bon.code;
  // de bon hangt eerst aan DEZE sessie (koppelen met de code in de hand); betalen noemt geen code
  const los = await post('/api/gast/betaal', { sleutel: a.sleutel, wijze: 'bon', bonCode });
  assert.equal(los.status, 409, 'een code in het betaalverzoek opent niets');
  assert.equal(los.body.code, 'bon-niet-gekoppeld');
  assert.equal((await post('/api/gast/band', { sleutel: a.sleutel, bonCode })).status, 200);
  const betaal = await post('/api/gast/betaal', { sleutel: a.sleutel, wijze: 'bon' });
  assert.equal(betaal.status, 200, JSON.stringify(betaal.body).slice(0, 200));
  assert.equal(betaal.body.gesloten, true);
  assert.equal(betaal.body.openstaand, 0);

  // en de zaak ziet hem als betaald, niet als open
  const open = await post('/api/supplier/horeca/rekeningen', { status: 'open' }, zaak);
  assert.ok(!open.body.rekeningen.some(r => r.id === rekId), 'de rekening staat niet meer open bij de zaak');

  // de sessie is daarna niets meer waard
  const na = await post('/api/gast/rekening', { sleutel: a.sleutel });
  assert.equal(na.status, 401, 'een tafelsessie vervalt zodra de rekening voldaan is');
});

test('de tijdlijn van de gast volgt de keuken, zonder een tweede administratie', async () => {
  const { zaak, token, tafel } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Sam' });
  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel, items: [{ itemId: item.id, aantal: 1 }] });
  const rekId = best.body.rekening.rekeningId;
  const regelId = best.body.rekening.regels[0].id;

  await post('/api/supplier/horeca/gang/vrij', { rekeningId: rekId, gang: 0 }, zaak);
  await post('/api/supplier/horeca/keuken/stand', { rekeningId: rekId, regelId, stand: 'gestart' }, zaak);
  await post('/api/supplier/horeca/keuken/stand', { rekeningId: rekId, regelId, stand: 'klaar' }, zaak);

  const log = await post('/api/gast/logboek', { sleutel: aan.sleutel });
  const watten = log.body.tijdlijn.map(t => t.wat);
  assert.ok(watten.includes('Bestelling ontvangen'));
  assert.ok(watten.includes('De keuken is begonnen'), 'wat de keuken doet, ziet de gast');
  assert.ok(watten.includes('Klaar in de keuken'));
  assert.ok(log.body.logboek.some(a => a.wat === 'regel-erop'), 'de audit legt de bestelling vast');
});

/* ---- HORECA.md grens 7, op de kant waar het het meest telt ----------------
   De servicebalk op de telefoon van de gast liep op vaste percentages
   (10 / 28 / 34 / 50 / 68 / 82 / 100) die uit een toestandslabel kwamen. Een
   gast kijkt naar die balk om te weten hoe ver zijn avond is, en hij zei niets.
   Nu draagt de stap een BREUK die de gast kan natellen aan zijn eigen tafel. */
test('de servicebalk van de gast draagt een breuk, geen verzonnen percentage', async () => {
  const { zaak, token } = await opstelling();
  const zicht = await post('/api/gast/tafel', { token });
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  const { body: aan } = await post('/api/gast/aanschuiven', { token, naam: 'Kim' });

  // nog niets besteld: geen breuk, en dus geen balk
  const leeg = await post('/api/gast/rekening', { sleutel: aan.sleutel });
  assert.equal(leeg.body.rekening.service.voortgang, undefined, 'geen percentage meer');
  assert.deepEqual(leeg.body.rekening.service.geserveerd, { uitgegeven: 0, besteld: 0 },
      'nul van nul: het scherm hoort hier geen balk te tekenen');

  const best = await post('/api/gast/bestel', { sleutel: aan.sleutel, items: [{ itemId: item.id, aantal: 2 }] });
  const rekId = best.body.rekening.rekeningId;
  const regelId = best.body.rekening.regels[0].id;

  const besteld = await post('/api/gast/rekening', { sleutel: aan.sleutel });
  assert.equal(besteld.body.rekening.service.geserveerd.besteld, 1, 'een regel op de rekening');
  assert.equal(besteld.body.rekening.service.geserveerd.uitgegeven, 0, 'en er staat nog niets');

  await post('/api/supplier/horeca/gang/vrij', { rekeningId: rekId, gang: 0 }, zaak);
  await post('/api/supplier/horeca/keuken/stand', { rekeningId: rekId, regelId, stand: 'klaar' }, zaak);
  await post('/api/supplier/horeca/keuken/stand', { rekeningId: rekId, regelId, stand: 'uitgegeven' }, zaak);

  const na = await post('/api/gast/rekening', { sleutel: aan.sleutel });
  assert.deepEqual(na.body.rekening.service.geserveerd, { uitgegeven: 1, besteld: 1 },
      'wat op tafel staat is te tellen, en het klopt met de keuken');
  assert.equal(na.body.rekening.service.stap, 'Genieten');

  /* En de harde vorm: nergens in het gastbeeld staat nog een getal waarvan de
     naam een schaal van nul tot honderd belooft. */
  const verdacht = [];
  (function loop(x, pad) {
    if (x && typeof x === 'object') { for (const k of Object.keys(x)) loop(x[k], pad + '.' + k); return; }
    if (typeof x === 'number' && /score|procent|percent|voortgang/i.test(pad)) verdacht.push(pad + ' = ' + x);
  })(na.body.rekening, 'rekening');
  assert.deepEqual(verdacht, [], 'score-achtig getal in het gastbeeld: ' + verdacht.join(', '));
});

/* Diner-tegenproeven: twee echte accounts, ieder met zijn eigen tafelsleutel.
   De bonnen worden uitsluitend via de bestaande zaakroute uitgegeven. Alle
   betalingen zijn gedeeltelijk: herstel na een gesloten rekening hoort bij
   een afzonderlijke proef en mag deze contextgrenzen niet verbergen. */
let dinerTweedeLid;
async function dinerGast(tweede = false, plek = null) {
  if (!gastLeden.has(BASE)) gastLeden.set(BASE, await registreerGratis(BASE));
  if (tweede && !dinerTweedeLid) dinerTweedeLid = await registreerGratis(BASE);
  const lid = tweede ? dinerTweedeLid : gastLeden.get(BASE);
  assert.ok(lid && lid.token && lid.codenaam, 'de gast gebruikt een echt geregistreerd fixture-account');
  if (tweede) assert.notEqual(lid.codenaam, gastLeden.get(BASE).codenaam, 'twee verschillende accounts');
  plek = plek || await opstelling();
  const zicht = await post('/api/gast/tafel', { token: plek.token }, lid.token);
  assert.equal(zicht.status, 200);
  const item = zicht.body.kaart.find(k => !k.alcohol && !k.uitverkocht);
  assert.ok(item, 'er staat een bestelbaar gerecht op de echte kaart');
  const aan = await post('/api/gast/aanschuiven', { token: plek.token }, lid.token);
  assert.equal(aan.status, 200);
  assert.equal(aan.body.ik.handle, lid.codenaam);
  return { plek, lid, item, sleutel: aan.body.sleutel, ik: aan.body.ik,
    rekeningId: aan.body.rekening.rekeningId };
}
const dinerPost = (gast, route, body = {}) => post('/api/gast/' + route,
  { sleutel: gast.sleutel, ...body }, gast.lid.token);
async function dinerRekening(gast) {
  const uit = await dinerPost(gast, 'rekening');
  assert.equal(uit.status, 200, 'de eigen tafel blijft open en bereikbaar');
  return uit.body.rekening;
}
async function dinerRegel(gast, centen = 1000) {
  const uit = await post('/api/supplier/horeca/rekening/regel',
    { rekeningId: gast.rekeningId, naam: 'Diner-tafelwater', centen, aantal: 1 }, gast.plek.zaak);
  assert.equal(uit.status, 200);
}
async function dinerBon(gast, centen = 2000) {
  const uit = await post('/api/supplier/horeca/bon/maak', { soort: 'cadeaubon', centen }, gast.plek.zaak);
  assert.equal(uit.status, 200);
  assert.ok(uit.body.bon.code, 'de lokale testbon is werkelijk uitgegeven');
  const gekoppeld = await dinerPost(gast, 'band', { bonCode: uit.body.bon.code });
  assert.equal(gekoppeld.status, 200);
  assert.equal(gekoppeld.body.saldo, centen);
  return uit.body.bon;
}
async function dinerBonbeeld(gast, bon) {
  const uit = await post('/api/supplier/horeca/bon', { bonCode: bon.code }, gast.plek.zaak);
  assert.equal(uit.status, 200);
  return uit.body.bon;
}

test('Diner: dezelfde idem bij twee gebruikers aan verschillende tafels houdt rekening, deelnemers en bon gescheiden', async () => {
  const a = await dinerGast(), b = await dinerGast(true);
  assert.notEqual(a.rekeningId, b.rekeningId);
  await dinerRegel(a); await dinerRegel(b);
  const bonA = await dinerBon(a), bonB = await dinerBon(b);
  const een = await dinerPost(a, 'betaal', { wijze: 'bon', centen: 100, idem: 'diner-tafels-1' });
  assert.equal(een.status, 200);
  assert.equal(een.body.betaald, 100);
  assert.equal(een.body.gesloten, false);
  const twee = await dinerPost(b, 'betaal', { wijze: 'bon', centen: 200, idem: 'diner-tafels-1' });
  const rekA = await dinerRekening(a), rekB = await dinerRekening(b);
  const saldoA = await dinerBonbeeld(a, bonA), saldoB = await dinerBonbeeld(b, bonB);

  assert.equal(twee.status, 200);
  assert.equal(twee.body.rekening.rekeningId, b.rekeningId, 'B ontvangt nooit de rekening van A');
  assert.equal(twee.body.rekening.tafel, b.plek.tafel);
  assert.deepEqual(twee.body.rekening.ik, b.ik);
  assert.deepEqual(twee.body.rekening.deelnemers.map(d => d.handle), [b.lid.codenaam]);
  for (const geheim of [a.rekeningId, a.lid.codenaam, bonA.id, bonA.code])
    assert.equal(JSON.stringify(twee.body).includes(geheim), false, 'geen rekening-, deelnemer- of bongegeven van A');
  assert.notEqual(twee.body.herhaald, true, 'een andere betaler begint zijn eigen handeling');
  assert.equal(twee.body.betaald, 200);
  assert.equal(twee.body.bonSaldo, 1800);
  assert.equal(rekA.openstaand, 900); assert.equal(rekB.openstaand, 800);
  assert.deepEqual(rekA.betaald.map(x => x.centen), [100]);
  assert.deepEqual(rekB.betaald.map(x => x.centen), [200]);
  assert.equal(saldoA.saldo, 1900); assert.equal(saldoB.saldo, 1800);
  assert.deepEqual(saldoA.mutaties.map(x => x.centen), [-100]);
  assert.deepEqual(saldoB.mutaties.map(x => x.centen), [-200]);
});

test('Diner: een andere deelnemer aan dezelfde tafel bestelt met een eigen idemcontext', async () => {
  const a = await dinerGast(), b = await dinerGast(true, a.plek);
  assert.equal(a.rekeningId, b.rekeningId);
  assert.notEqual(a.ik.nr, b.ik.nr);
  const een = await dinerPost(a, 'bestel', { idem: 'diner-deelnemer-1', items: [{ itemId: a.item.id, aantal: 1 }] });
  assert.equal(een.status, 200);
  const twee = await dinerPost(b, 'bestel', { idem: 'diner-deelnemer-1', items: [{ itemId: a.item.id, aantal: 2 }] });
  const rek = await dinerRekening(b);

  assert.equal(twee.status, 200);
  assert.deepEqual(twee.body.rekening.ik, b.ik, 'de gedeelde rekening houdt de werkelijke aanvrager aan');
  assert.notEqual(twee.body.herhaald, true);
  assert.equal(twee.body.centen, a.item.centen * 2);
  assert.deepEqual(rek.regels.map(r => [r.gastNr, r.aantal]), [[a.ik.nr, 1], [b.ik.nr, 2]],
    'beide bestellingen staan precies eenmaal op de gedeelde rekening');
  assert.deepEqual(rek.regels.map(r => r.doorHandle), [a.lid.codenaam, b.lid.codenaam]);
  assert.equal(rek.openstaand, a.item.centen * 3);
});

test('Diner: gewijzigde bestelinhoud onder dezelfde intentie wordt geweigerd zonder extra regel', async () => {
  const gast = await dinerGast();
  const body = { idem: 'diner-bestelinhoud-1', items: [{ itemId: gast.item.id, aantal: 1 }] };
  const een = await dinerPost(gast, 'bestel', body);
  assert.equal(een.status, 200);
  const anders = await dinerPost(gast, 'bestel', { ...body, items: [{ itemId: gast.item.id, aantal: 2 }] });
  const herhaal = await dinerPost(gast, 'bestel', body);
  const rek = await dinerRekening(gast);

  assert.equal(anders.status, 409, 'dezelfde intentie is geen akkoord op een ander mandje');
  assert.ok(anders.body.error);
  assert.equal(herhaal.status, 200);
  assert.equal(herhaal.body.herhaald, true, 'de ongewijzigde intentie blijft herhaalbaar');
  assert.equal(rek.regels.length, 1);
  assert.equal(rek.regels[0].aantal, 1);
  assert.equal(rek.openstaand, gast.item.centen);
});

test('Diner: gewijzigd betaalbedrag onder dezelfde intentie wordt geweigerd zonder tweede bonafboeking', async () => {
  const gast = await dinerGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const body = { wijze: 'bon', centen: 100, idem: 'diner-betaalinhoud-1' };
  const een = await dinerPost(gast, 'betaal', body);
  assert.equal(een.status, 200);
  assert.equal(een.body.betaald, 100);
  const anders = await dinerPost(gast, 'betaal', { ...body, centen: 200 });
  const herhaal = await dinerPost(gast, 'betaal', body);
  const rek = await dinerRekening(gast), saldo = await dinerBonbeeld(gast, bon);

  assert.equal(anders.status, 409, 'een gewijzigd bedrag vraagt een nieuwe betaalintentie');
  assert.ok(anders.body.error);
  assert.equal(herhaal.status, 200);
  assert.equal(herhaal.body.herhaald, true);
  assert.equal(herhaal.body.betaald, 100);
  assert.deepEqual(rek.betaald.map(x => x.centen), [100]);
  assert.equal(rek.openstaand, 900);
  assert.equal(saldo.saldo, 1900);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-100]);
});

test('Diner: bestellen en betalen met dezelfde idem blijven afzonderlijke handelingen', async () => {
  const gast = await dinerGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const body = { idem: 'diner-handeling-1', items: [{ itemId: gast.item.id, aantal: 1 }] };
  const bestel = await dinerPost(gast, 'bestel', body);
  assert.equal(bestel.status, 200);
  const betaling = { idem: body.idem, wijze: 'bon', centen: 100 };
  const betaal = await dinerPost(gast, 'betaal', betaling);
  const herhaalBetaling = await dinerPost(gast, 'betaal', betaling);
  const herhaalBestelling = await dinerPost(gast, 'bestel', body);
  const rek = await dinerRekening(gast), saldo = await dinerBonbeeld(gast, bon);

  assert.equal(betaal.status, 200);
  assert.equal(betaal.body.betaald, 100, 'betalen geeft een werkelijk geboekte betaling, geen bestelantwoord');
  assert.notEqual(betaal.body.herhaald, true);
  assert.equal(betaal.body.toegevoegd, undefined);
  assert.equal(herhaalBetaling.status, 200);
  assert.equal(herhaalBestelling.status, 200);
  assert.equal(herhaalBetaling.body.herhaald, true);
  assert.equal(herhaalBetaling.body.betaald, 100);
  assert.equal(herhaalBestelling.body.herhaald, true);
  assert.equal(herhaalBestelling.body.toegevoegd, 1);
  assert.equal(herhaalBestelling.body.betaald, undefined);
  assert.equal(rek.regels.length, 2, 'de zaakregel en één gastbestelling blijven precies eenmaal bestaan');
  assert.deepEqual(rek.betaald.map(x => x.centen), [100]);
  assert.equal(rek.openstaand, 1000 + gast.item.centen - 100);
  assert.equal(saldo.saldo, 1900);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-100]);
});

test('Diner: nieuwe bediening- en offlinerekeningen blijven na QR-overname bestelbaar en betaalbaar', async () => {
  for (const bron of ['bediening', 'offline']) {
    const plek = await opstelling();
    let rekeningId;
    if (bron === 'bediening') {
      const open = await post('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: plek.tafel }, plek.zaak);
      assert.equal(open.status, 200);
      rekeningId = open.body.rekening.id;
      await dinerRegel({ plek, rekeningId });
    } else {
      const sync = await post('/api/supplier/horeca/offline/sync', { bonnen: [{
        clientId: 'diner-offline-' + tafelTeller, soort: 'opgenomen', kanaal: 'tafel', tafel: plek.tafel,
        regels: [{ naam: 'Diner-tafelwater', centen: 1000, aantal: 1 }]
      }] }, plek.zaak);
      assert.equal(sync.status, 200);
      assert.equal(sync.body.nieuw, 1);
      rekeningId = sync.body.bonnen[0].id;
    }
    const gast = await dinerGast(false, plek);
    assert.equal(gast.rekeningId, rekeningId, 'de gast neemt dezelfde bestaande bedieningsrekening over');
    const bestelbody = { idem: 'diner-overname-' + bron, items: [{ itemId: gast.item.id, aantal: 1 }] };
    assert.equal((await dinerPost(gast, 'bestel', bestelbody)).status, 200);
    const bon = await dinerBon(gast);
    const betaalbody = { wijze: 'bon', centen: 100, idem: 'diner-overname-' + bron };
    assert.equal((await dinerPost(gast, 'betaal', betaalbody)).status, 200);
    for (const [route, body] of [['bestel', bestelbody], ['betaal', betaalbody]]) {
      const nog = await dinerPost(gast, route, body);
      assert.equal(nog.status, 200); assert.equal(nog.body.herhaald, true);
    }
    const rek = await dinerRekening(gast), saldo = await dinerBonbeeld(gast, bon);
    assert.equal(rek.regels.length, 2);
    assert.equal(rek.openstaand, 1000 + gast.item.centen - 100);
    assert.deepEqual(rek.betaald.map(x => x.centen), [100]);
    assert.equal(saldo.saldo, 1900);
  }
});

test('Diner: een bewezen nieuwe samenvoeging en splitsrekening blijft via QR door de gast betaalbaar', async () => {
  const plek = await opstelling();
  const open = await post('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: plek.tafel }, plek.zaak);
  assert.equal(open.status, 200);
  const rekeningId = open.body.rekening.id;
  await dinerRegel({ plek, rekeningId });
  const buur = await opstelling();
  const tweede = await post('/api/supplier/horeca/rekening/open', { kanaal: 'tafel', tafel: buur.tafel }, plek.zaak);
  assert.equal(tweede.status, 200);
  await dinerRegel({ plek, rekeningId: tweede.body.rekening.id });
  const samen = await post('/api/supplier/horeca/rekening/voeg-samen', {
    rekeningId, metId: tweede.body.rekening.id
  }, plek.zaak);
  assert.equal(samen.status, 200);
  const splits = await post('/api/supplier/horeca/rekening/splits', { rekeningId, perPersoon: 2 }, plek.zaak);
  assert.equal(splits.status, 200);
  const nieuwPlek = await opstelling(), deel = splits.body.delen[0];
  assert.equal((await post('/api/supplier/horeca/rekening/verplaats', {
    rekeningId: deel.id, naarTafel: nieuwPlek.tafel
  }, plek.zaak)).status, 200);
  const gast = await dinerGast(false, nieuwPlek);
  assert.equal(gast.rekeningId, deel.id);
  const bon = await dinerBon(gast);
  const betaald = await dinerPost(gast, 'betaal', { wijze: 'bon', centen: 100, idem: 'diner-nieuw-splits' });
  assert.equal(betaald.status, 200);
  assert.equal(betaald.body.openstaand, 900);
  assert.equal((await dinerBonbeeld(gast, bon)).saldo, 1900);
});

test('Diner: een bonwissel maakt een voltooide gastintentie niet tot een tweede afboeking', async () => {
  const gast = await dinerGast();
  await dinerRegel(gast);
  const bonA = await dinerBon(gast);
  const body = { wijze: 'bon', centen: 100, idem: 'diner-bonwissel' };
  const eerste = await dinerPost(gast, 'betaal', body);
  assert.equal(eerste.status, 200);
  const bonB = await dinerBon(gast);
  assert.notEqual(bonA.id, bonB.id);
  const nog = await dinerPost(gast, 'betaal', body);
  assert.equal(nog.status, 200);
  assert.deepEqual(nog.body, { ...eerste.body, herhaald: true });
  const a = await dinerBonbeeld(gast, bonA), b = await dinerBonbeeld(gast, bonB);
  assert.equal(a.saldo, 1900); assert.equal(b.saldo, 2000);
  assert.deepEqual(a.mutaties.map(x => x.centen), [-100]);
  assert.deepEqual(b.mutaties, []);
  assert.deepEqual((await dinerRekening(gast)).betaald.map(x => x.centen), [100]);
});

test('Diner: de publieke bedieningsrekening toont geen interne gastontvangsten na een betaling', async () => {
  const gast = await dinerGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const body = { wijze: 'bon', centen: 100, idem: 'diner-prive-ontvangst' };
  const betaald = await dinerPost(gast, 'betaal', body);
  assert.equal(betaald.status, 200);
  const lees = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  const regel = await post('/api/supplier/horeca/rekening/regel', {
    rekeningId: gast.rekeningId, naam: 'Diner-nazorg', centen: 100, aantal: 1
  }, gast.plek.zaak);
  for (const uit of [lees, regel]) {
    assert.equal(uit.status, 200);
    assert.equal(uit.body.rekening.id, gast.rekeningId);
    assert.equal(uit.body.rekening.betalingen.length, 1);
    assert.equal(Object.hasOwn(uit.body.rekening, 'gastherhaling'), false);
    assert.equal(JSON.stringify(uit.body).includes(body.idem), false, 'de interne opdrachtsleutel blijft intern');
  }
  const nog = await dinerPost(gast, 'betaal', body);
  assert.equal(nog.status, 200);
  assert.deepEqual(nog.body, { ...betaald.body, herhaald: true }, 'projectie wist de interne ontvangst niet');
  assert.equal((await dinerBonbeeld(gast, bon)).saldo, 1900);
});

/* Historische tussenstanden worden alleen in deze lokale fixture aangebracht.
   De echte bon-eigenaar en collectiepoort voeren de afboekingen uit; geen
   nieuwe HTTP-route kan een bestaande rekening een startmarkering geven. */
function dinerHistorie(data) {
  let klok = Date.parse('2026-12-20T12:00:00.000Z'), saves = 0;
  const db = { data: data || {}, writable: true }, save = () => { saves++; };
  const schoon = (v, n) => String(v == null ? '' : v).slice(0, n);
  const crypto = require('node:crypto');
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'json', db, save });
  const bonlaag = require('../server/kern/horeca/bon')({ db, bewerkCollectie, crypto,
    nu: () => new Date(klok).toISOString() });
  const horeca = require('../server/kern/horeca')({ db, crypto, horecaBonlaag: bonlaag });
  const beleid = require('../server/kern/gast/beleid')({ horeca });
  const regelbouw = require('../server/kern/horeca/regel')({ horeca, schoon });
  const orderlaag = require('../server/kern/gast/order')({ horeca, schoon, save, beleid, regelbouw });
  const verdeling = require('../server/kern/gast/verdeling')({ horeca, save, orderlaag });
  const betalen = require('../server/kern/gast/betalen')({ horeca, schoon, save, beleid, orderlaag, verdeling });
  const h = horeca.H('DINER');
  if (!h.rekeningen.R) h.rekeningen.R = { id: 'R', kanaal: 'tafel', tafel: 'Historie', status: 'open',
    regels: [{ id: 'water', naam: 'Tafelwater', centen: 1000, aantal: 1 }], kortingen: [], betalingen: [],
    deelnemers: [{ nr: 1, account: 'Gast-A', handle: 'Gast-A', hash: 'sessie-A' }],
    gastherhaling: require('../server/kern/horeca/gastherhaling').nieuw() };
  const rek = h.rekeningen.R, deelnemer = rek.deelnemers[0];
  const betaal = body => betalen.betaal('DINER', rek, deelnemer, { wijze: 'bon', centen: 100,
    toegang: () => true, ...body });
  async function bon(centen = 2000, gast = deelnemer) {
    const uit = await bonlaag.maak({ zaak: 'DINER', centen, geldigTot: '2026-12-20' });
    assert.equal(uit.ok, true);
    const aan = await bonlaag.koppel({ zaak: 'DINER', code: uit.code, rekeningId: rek.id,
      deelnemer: gast.hash, leeft: () => true });
    assert.equal(aan.ok, true);
    return uit.bon.id;
  }
  return { db, h, rek, deelnemer, bonlaag, betaal, betalen, bon, orderlaag, horeca, save, schoon,
    schuif: ms => { klok += ms; }, saves: () => saves };
}

test('Diner: een opgeslagen ontvangst overleeft herladen en een verlopen bon zonder tweede debit', async () => {
  const w = dinerHistorie(), bon = await w.bon();
  const eerste = await w.betaal({ idem: 'bewaarde-intentie' });
  assert.equal(eerste.ok, true); assert.equal(eerste.betaald, 100);
  const ontvangst = Object.values(w.rek.gastherhaling.intenties)[0];
  ontvangst.at = '2026-12-19T00:00:00.000Z';
  const herladen = dinerHistorie(JSON.parse(JSON.stringify(w.db.data)));
  herladen.schuif(2 * 86400000);
  const voor = JSON.stringify(herladen.db.data), saves = herladen.saves();
  const nog = await herladen.betaal({ idem: 'bewaarde-intentie' });
  assert.deepEqual(nog, JSON.parse(JSON.stringify({ ...eerste, herhaald: true })));
  assert.equal(JSON.stringify(herladen.db.data), voor);
  assert.equal(herladen.saves(), saves);
  assert.equal(herladen.db.data.horecaBonnen[bon].saldo, 1900);
  assert.equal(herladen.rek.betalingen.length, 1);
});

test('Diner: oude ongebonde of verdwenen ontvangst blijft herstelwerk ondanks bonwissel en ontbrekende historie', async () => {
  for (const stand of ['oude-ontvangst', 'zonder-ontvangst', 'zonder-historie']) {
    const w = dinerHistorie(), bonA = await w.bon();
    delete w.rek.gastherhaling;
    const oud = await w.bonlaag.boek({ zaak: 'DINER', centen: 100, idem: 'gast:R:oude-intentie',
      bron: 'gast R', vind: w.bonlaag.opSessie('DINER', 'R', w.deelnemer.hash) });
    assert.equal(oud.ok, true);
    w.h.idem = stand === 'oude-ontvangst' ? { 'oude-intentie': { at: '2026-12-19T00:00:00.000Z',
      uit: { ok: true, rekening: { rekeningId: 'rekening-van-andere-gast', ik: 'andere-gast' } } } } : {};
    if (stand !== 'zonder-historie') w.rek.betalingen.push({ id: 'oud', wijze: 'bon', centen: 100,
      gastNr: 1, door: 'Gast-A', bonId: bonA, bonRef: oud.ref });
    else w.db.data.horecaBonnen[bonA].mutaties = [];
    const bonB = await w.bon();
    w.schuif(2 * 86400000);
    const voor = JSON.stringify(w.db.data), saves = w.saves();
    const uit = await w.betaal({ idem: 'oude-intentie' });
    assert.equal(uit.status, 409); assert.equal(uit.code, 'gast-herstel-nodig');
    assert.equal(uit.rekening, undefined, 'een oude ongebonde ontvangst geeft geen gastbeeld terug');
    assert.equal(JSON.stringify(w.db.data), voor, 'geen nieuwe versie, ontvangst, regel of debit');
    assert.equal(w.saves(), saves);
    assert.equal(w.db.data.horecaBonnen[bonA].saldo, 1900);
    assert.equal(w.db.data.horecaBonnen[bonB].saldo, 2000);
  }
});

test('Diner: onbesliste afboeking blijft geblokkeerd na bonwissel en opslagherladen', async () => {
  const w = dinerHistorie(), bonA = await w.bon();
  const intentie = w.orderlaag.herhaling.zoek('DINER', w.rek, w.deelnemer, 'betaal', 'onderweg',
    { wijze: 'bon', centen: 100, kamer: null, apparaat: null });
  assert.match(intentie.railIdem, /^gast-v2:[a-f0-9]{64}$/);
  assert.ok(intentie.railIdem.length <= 128);
  w.orderlaag.herhaling.begin(intentie);
  const geboekt = await w.bonlaag.boek({ zaak: 'DINER', centen: 100, idem: intentie.railIdem,
    bron: 'gast R', vind: w.bonlaag.opSessie('DINER', 'R', w.deelnemer.hash) });
  assert.equal(geboekt.ok, true);
  const bonB = await w.bon();
  const herladen = dinerHistorie(JSON.parse(JSON.stringify(w.db.data)));
  const voor = JSON.stringify(herladen.db.data);
  for (const idem of ['onderweg', 'andere-intentie']) {
    const uit = await herladen.betaal({ idem });
    assert.equal(uit.status, 409); assert.equal(uit.code, 'gast-herstel-nodig');
    assert.equal(uit.rekening, undefined);
  }
  assert.equal(JSON.stringify(herladen.db.data), voor);
  assert.equal(herladen.db.data.horecaBonnen[bonA].saldo, 1900);
  assert.equal(herladen.db.data.horecaBonnen[bonB].saldo, 2000);
  assert.deepEqual(herladen.rek.betalingen, []);
});

test('Diner: splitsen en samenvoegen maken een onzekere oude bron niet tot een bewezen nieuwe rekening', () => {
  const w = dinerHistorie();
  delete w.rek.gastherhaling;
  const routes = new Map();
  require('../server/routes/supplier/horeca/schuif')({ horeca: w.horeca, schoon: w.schoon, save: w.save,
    app: { post: (pad, ...handlers) => routes.set(pad, handlers.at(-1)) }, supplierAuth() {},
    logActivity() {}, sseToSupplier() {}, horecaRekVan: () => w.rek, horecaPubliek: r => r });
  let antwoord;
  routes.get('/api/supplier/horeca/rekening/splits')({ supplier: { code: 'DINER' }, actor: { name: 'Bediening' },
    body: { perPersoon: 2 } }, { json: x => { antwoord = x; }, status: n => { assert.fail('Splitsen faalde: ' + n); } });
  assert.equal(antwoord.ok, true);
  assert.equal(antwoord.delen.length, 2);
  const herhaling = require('../server/kern/horeca/gastherhaling');
  for (const deel of antwoord.delen) {
    const rek = w.h.rekeningen[deel.id];
    assert.equal(rek.gastherhaling, undefined, 'een oud deel krijgt geen ongefundeerde nieuwe markering');
    const uit = w.orderlaag.herhaling.zoek('DINER', rek, w.deelnemer, 'bestel', 'nieuw-mandje', {});
    assert.equal(uit.fout.code, 'gast-herstel-nodig');
  }
  const samen = { id: 'samen', gastherhaling: herhaling.nieuw(), samengevoegdUit: [{ id: w.rek.id }] };
  w.h.rekeningen.samen = samen;
  const voor = JSON.stringify(w.db.data);
  assert.equal(herhaling.bewezen(samen, w.h.rekeningen), false);
  assert.equal(w.orderlaag.herhaling.zoek('DINER', samen, w.deelnemer, 'betaal', 'nieuwe-intentie', {}).fout.code,
    'gast-herstel-nodig');
  assert.equal(JSON.stringify(w.db.data), voor);
});

test('Diner: ontbrekende, cyclische en te lange rekeningafstamming weigert begrensd zonder opslagwijziging', () => {
  const herhaling = require('../server/kern/horeca/gastherhaling');
  for (const soort of ['ontbrekend', 'cyclus', 'verkeerde-vorm', 'te-lang']) {
    const w = dinerHistorie();
    if (soort === 'ontbrekend') w.rek.gesplitstUit = 'onbekend';
    if (soort === 'cyclus') {
      w.rek.gesplitstUit = 'bron';
      w.h.rekeningen.bron = { id: 'bron', gastherhaling: herhaling.nieuw(), samengevoegdUit: [{ id: 'R' }] };
    }
    if (soort === 'verkeerde-vorm') w.rek.samengevoegdUit = { id: 'R' };
    if (soort === 'te-lang') {
      let r = w.rek;
      for (let i = 0; i < 301; i++) {
        const id = 'bron-' + i;
        r.gesplitstUit = id;
        r = w.h.rekeningen[id] = { id, gastherhaling: herhaling.nieuw() };
      }
    }
    const voor = JSON.stringify(w.db.data);
    const uit = w.orderlaag.herhaling.zoek('DINER', w.rek, w.deelnemer, 'bestel', 'afstamming', {});
    assert.equal(uit.fout.code, 'gast-herstel-nodig', soort);
    assert.equal(JSON.stringify(w.db.data), voor);
  }
});

/* Bonherstel: de eerste debit loopt door de echte bonlaag en geheugencollectie.
   Alleen de rekeningwijziging op het await-moment en de hersteluitkomst worden
   geïnjecteerd. JSON-herladen bewijst de opgeslagen intentievorm, geen echte
   procescrash, PostgreSQL-commit of transportgarantie. */
async function dinerBonherstelProef(soort) {
  const w = dinerHistorie(), bonId = await w.bon();
  const boekEcht = w.bonlaag.boek, herstelEcht = w.bonlaag.herstel;
  const herstelvragen = [];
  let debit = null, herstelbewijs = null;
  w.bonlaag.boek = async vraag => {
    const uit = await boekEcht(vraag);
    if (uit.ok && !uit.herhaald && !debit) {
      debit = uit;
      // De medewerker verlaagt de nog open rekening van 1000 naar 50 cent
      // nadat 100 cent van de bon afging, vóór de gastbetaling wordt afgerond.
      w.rek.regels[0].centen = 50;
      w.save();
    }
    return uit;
  };
  w.bonlaag.herstel = async vraag => {
    herstelvragen.push({ ...vraag });
    if (soort === '404') return { status: 404, error: 'Fixture: herstelreferentie niet gevonden.' };
    if (soort === 'expliciet-falen') return { ok: false, status: 409, error: 'Fixture: herstel geweigerd.' };
    if (soort === 'throw-voor-herstel') throw new Error('Fixture: hersteltransport onderbroken vóór bevestiging.');
    herstelbewijs = await herstelEcht(vraag);
    if (soort === 'throw-na-herstel') throw new Error('Fixture: herstelantwoord onderbroken na terugboeking.');
    return herstelbewijs;
  };
  return { w, bonId, herstelvragen, debit: () => debit, herstelbewijs: () => herstelbewijs };
}
const dinerBetaaluitkomst = promise => promise.then(uit => ({ uit }), fout => ({ fout }));

for (const soort of ['404', 'expliciet-falen', 'throw-voor-herstel', 'throw-na-herstel']) {
  test('Diner: bonherstel ' + soort + ' blijft onbeslist en blokkeert nieuwe debit ook na herladen', async t => {
    const proef = await dinerBonherstelProef(soort), { w, bonId } = proef;
    const eerste = await dinerBetaaluitkomst(w.betaal({ idem: 'herstel-eerste' }));
    const snapshot = JSON.parse(JSON.stringify(w.db.data));
    const ontvangst = Object.values(snapshot.horeca.DINER.rekeningen.R.gastherhaling.intenties)[0];
    const saldoNaPoging = snapshot.horecaBonnen[bonId].saldo;
    const herladen = dinerHistorie(JSON.parse(JSON.stringify(snapshot)));
    // Beide werelden beginnen bij dezelfde onzekere uitkomst. Tien cent past
    // nog op de rekening; alleen de herstelgrens mag de nieuwe debit stoppen.
    const [zelfde, nieuw, zelfdeNaHerlaad, nieuwNaHerlaad] = [
      await dinerBetaaluitkomst(w.betaal({ idem: 'herstel-eerste' })),
      await dinerBetaaluitkomst(w.betaal({ idem: 'herstel-nieuw', centen: 10 })),
      await dinerBetaaluitkomst(herladen.betaal({ idem: 'herstel-eerste' })),
      await dinerBetaaluitkomst(herladen.betaal({ idem: 'herstel-nieuw', centen: 10 }))
    ];
    t.diagnostic(JSON.stringify({ injectie: soort, eerste: eerste.uit ? {
      status: eerste.uit.status, code: eerste.uit.code
    } : { gegooid: eerste.fout?.message }, ontvangst: ontvangst?.stand,
    saldoNaPoging, saldoNaNieuweSleutel: w.db.data.horecaBonnen[bonId].saldo,
    saldoNaHerlaad: herladen.db.data.horecaBonnen[bonId].saldo }));

    assert.equal(proef.debit()?.geboekt, 100, 'de eerste debit is werkelijk door de bonlaag uitgevoerd');
    assert.deepEqual(proef.herstelvragen, [{ zaak: 'DINER', id: bonId, ref: proef.debit().ref }]);
    const verwachtSaldo = soort === 'throw-na-herstel' ? 2000 : 1900;
    assert.equal(saldoNaPoging, verwachtSaldo, 'werkelijk saldo staat los van de ontvangen herstelbevestiging');
    if (soort === 'throw-na-herstel') {
      assert.equal(proef.herstelbewijs().ok, true, 'de bon-eigenaar heeft werkelijk teruggeboekt vóór de foutinjectie');
      assert.deepEqual(snapshot.horecaBonnen[bonId].mutaties.map(x => x.centen), [-100, 100]);
    } else assert.deepEqual(snapshot.horecaBonnen[bonId].mutaties.map(x => x.centen), [-100]);

    for (const [label, resultaat] of [['eerste', eerste], ['zelfde sleutel', zelfde], ['nieuwe sleutel', nieuw],
      ['herladen zelfde sleutel', zelfdeNaHerlaad], ['herladen nieuwe sleutel', nieuwNaHerlaad]]) {
      assert.equal(resultaat.fout, undefined, label + ': de gast krijgt een beheerst herstelantwoord');
      assert.equal(resultaat.uit.status, 409, label);
      assert.ok(['gast-herstel-nodig', 'bon-herstel-onzeker'].includes(resultaat.uit.code),
        label + ': zonder bevestiging geen definitief rekening-veranderd-antwoord');
      assert.ok(resultaat.uit.error);
      assert.equal(resultaat.uit.betaald, undefined);
      assert.equal(resultaat.uit.rekening, undefined);
    }
    assert.equal(ontvangst.stand, 'onbeslist', 'een onbevestigde compensatie is geen voltooide ontvangst');
    for (const wereld of [w, herladen]) {
      assert.equal(wereld.db.data.horecaBonnen[bonId].saldo, verwachtSaldo);
      assert.deepEqual(wereld.db.data.horecaBonnen[bonId].mutaties, snapshot.horecaBonnen[bonId].mutaties);
      assert.deepEqual(wereld.rek.betalingen, []);
      assert.deepEqual(wereld.rek.gastherhaling, snapshot.horeca.DINER.rekeningen.R.gastherhaling);
    }
  });
}

test('Diner: bonherstel met echte bevestigde compensatie voltooit alleen de eigen ontvangst', async () => {
  const proef = await dinerBonherstelProef('echt'), { w, bonId } = proef;
  const uit = await w.betaal({ idem: 'herstel-bevestigd' });
  assert.equal(uit.status, 409);
  assert.equal(uit.code, 'rekening-veranderd');
  assert.equal(proef.debit().geboekt, 100);
  assert.equal(proef.herstelbewijs().ok, true);
  assert.equal(proef.herstelbewijs().saldo, 2000);
  assert.deepEqual(proef.herstelvragen, [{ zaak: 'DINER', id: bonId, ref: proef.debit().ref }]);
  const bon = w.db.data.horecaBonnen[bonId];
  assert.equal(bon.saldo, 2000);
  assert.deepEqual(bon.mutaties.map(x => x.centen), [-100, 100]);
  assert.ok(bon.mutaties[0].hersteld);
  assert.deepEqual(w.rek.betalingen, []);
  assert.equal(Object.values(w.rek.gastherhaling.intenties)[0].stand, 'voltooid');

  const voor = JSON.stringify(w.db.data);
  const nog = await w.betaal({ idem: 'herstel-bevestigd' });
  assert.deepEqual(nog, { ...uit, herhaald: true });
  assert.equal(JSON.stringify(w.db.data), voor, 'eigen replay voert geen tweede debit of compensatie uit');
  assert.equal(proef.herstelvragen.length, 1);
  const vervolg = await w.betaal({ idem: 'herstel-daarna', centen: 10 });
  assert.equal(vervolg.ok, true, 'na bevestigd herstel mag de gast een nieuwe passende opdracht geven');
  assert.equal(vervolg.betaald, 10);
  assert.equal(w.db.data.horecaBonnen[bonId].saldo, 1990);
  assert.deepEqual(w.db.data.horecaBonnen[bonId].mutaties.map(x => x.centen), [-100, 100, -10]);
  assert.deepEqual(w.rek.betalingen.map(x => x.centen), [10]);
});


for (const geval of [{ naam: 'ontbrekende', idem: undefined, injectie: '404' },
  { naam: 'lege', idem: '', injectie: 'throw-na-herstel' }]) {
  test('Diner: bonherstel met ' + geval.naam + ' opdrachtsleutel bewaart onzekerheid vóór nieuw verzoek', async t => {
    const proef = await dinerBonherstelProef(geval.injectie), { w, bonId } = proef;
    const eerste = await dinerBetaaluitkomst(w.betaal({ idem: geval.idem }));
    const snapshot = JSON.parse(JSON.stringify(w.db.data));
    const herladen = dinerHistorie(JSON.parse(JSON.stringify(snapshot)));
    const vervolg = await dinerBetaaluitkomst(w.betaal({ centen: 10 }));
    const opnieuw = await dinerBetaaluitkomst(herladen.betaal({ idem: 'nieuwe-na-herstel', centen: 10 }));
    t.diagnostic(JSON.stringify({ sleutel: geval.naam, eerste: eerste.uit?.code || eerste.fout?.message,
      ontvangsten: Object.values(snapshot.horeca.DINER.rekeningen.R.gastherhaling.intenties).map(x => x.stand),
      saldoVoor: snapshot.horecaBonnen[bonId].saldo, saldoNa: w.db.data.horecaBonnen[bonId].saldo,
      saldoHerladen: herladen.db.data.horecaBonnen[bonId].saldo }));
    assert.equal(proef.debit().geboekt, 100);
    const saldo = geval.injectie === '404' ? 1900 : 2000;
    assert.equal(snapshot.horecaBonnen[bonId].saldo, saldo);
    for (const resultaat of [eerste, vervolg, opnieuw]) {
      assert.equal(resultaat.fout, undefined, 'onzekerheid geeft een beheerst antwoord');
      assert.equal(resultaat.uit.status, 409);
      assert.ok(['gast-herstel-nodig', 'bon-herstel-onzeker'].includes(resultaat.uit.code));
      assert.doesNotMatch(resultaat.uit.error, /er is niets van je bon afgegaan/i);
    }
    const ontvangsten = Object.values(snapshot.horeca.DINER.rekeningen.R.gastherhaling.intenties);
    assert.equal(ontvangsten.length, 1, 'ook zonder clientsleutel is de eerste opdracht bewaard');
    assert.equal(ontvangsten[0].stand, 'onbeslist');
    for (const wereld of [w, herladen]) {
      assert.equal(wereld.db.data.horecaBonnen[bonId].saldo, saldo);
      assert.deepEqual(wereld.db.data.horecaBonnen[bonId].mutaties, snapshot.horecaBonnen[bonId].mutaties);
      assert.deepEqual(wereld.rek.betalingen, []);
      assert.deepEqual(wereld.rek.gastherhaling, snapshot.horeca.DINER.rekeningen.R.gastherhaling);
    }
  });
}


test('Diner: twee nieuwe keyloze bonbetalingen bewaren ieder hun eigen voltooide ontvangst', async () => {
  const w = dinerHistorie(), bonId = await w.bon();
  for (const idem of [undefined, '']) {
    const uit = await w.betaal({ idem });
    assert.equal(uit.ok, true);
    assert.equal(uit.betaald, 100);
  }
  assert.equal(w.db.data.horecaBonnen[bonId].saldo, 1800);
  assert.deepEqual(w.rek.betalingen.map(x => x.centen), [100, 100]);
  const ontvangsten = Object.values(w.rek.gastherhaling.intenties);
  assert.equal(ontvangsten.length, 2);
  assert.ok(ontvangsten.every(x => x.stand === 'voltooid'));
  assert.equal(new Set(w.rek.betalingen.map(x => x.gastIntentie)).size, 2);
  assert.ok(w.rek.betalingen.every(x => x.gastIntentie));
});

/* Een verloren betaalantwoord blijft opvraagbaar via dezelfde intentie. De
   gewone tafelsleutel blijft gesloten; alleen de eigen voltooide ontvangst
   kan terugkomen. Deze HTTP-proeven gebruiken de echte lokale bonrail. */
test('Diner: gesloten rekening herhaalt het eigen definitieve betaalbewijs zonder tweede debit', async () => {
  const gast = await dinerGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const opdracht = { wijze: 'bon', centen: 1000, idem: 'diner-gesloten-ontvangst-1' };
  const eerste = await dinerPost(gast, 'betaal', opdracht);
  assert.equal(eerste.status, 200);
  assert.equal(eerste.body.gesloten, true);
  assert.equal(eerste.body.rekening.openstaand, 0);
  const voor = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(voor.status, 200);
  assert.equal((await dinerPost(gast, 'rekening')).status, 401, 'gewone tafeltoegang is verlopen');

  const herhaald = await dinerPost(gast, 'betaal', opdracht);
  const saldo = await dinerBonbeeld(gast, bon);
  const na = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(saldo.saldo, 1000);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-1000], 'precies één afschrijving');
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body, 'de gesloten rekening wordt niet opnieuw gewijzigd');
  assert.equal(herhaald.status, 200, 'het verloren antwoord is ook na sluiting terug te vinden');
  assert.deepEqual(herhaald.body, { ...eerste.body, herhaald: true }, 'exact het oorspronkelijke eigen bewijs');
});

test('Diner: gesloten betaalbewijs verleent geen nieuwe opdracht of toegang aan een andere gast', async t => {
  const a = await dinerGast(), b = await dinerGast(true, a.plek);
  assert.equal(a.rekeningId, b.rekeningId);
  await dinerRegel(a);
  const bon = await dinerBon(a);
  const opdracht = { wijze: 'bon', centen: 1000, idem: 'diner-gesloten-grenzen-1' };
  const betaald = await dinerPost(a, 'betaal', opdracht);
  assert.equal(betaald.status, 200);
  assert.equal(betaald.body.gesloten, true);
  const voor = await post('/api/supplier/horeca/rekening', { rekeningId: a.rekeningId }, a.plek.zaak);
  assert.equal(voor.status, 200);
  const gevallen = [
    ['gewijzigde inhoud', await dinerPost(a, 'betaal', { ...opdracht, centen: 900 }), 409, 'gast-idem-inhoud'],
    ['nieuwe opdracht', await dinerPost(a, 'betaal', { ...opdracht, idem: 'diner-gesloten-nieuw' }), 409, 'gesloten'],
    ['zonder opdrachtsleutel', await dinerPost(a, 'betaal', { wijze: 'bon', centen: 1000 }), 409, 'gesloten'],
    ['andere deelnemer', await dinerPost(b, 'betaal', opdracht), 409, 'gesloten'],
    ['vreemd account met sleutel A', await post('/api/gast/betaal', { sleutel: a.sleutel, ...opdracht }, b.lid.token), 403],
    ['zonder account', await post('/api/gast/betaal', { sleutel: a.sleutel, ...opdracht }, null), 401],
    ['gewone rekening', await dinerPost(a, 'rekening'), 401],
    ['nieuwe bestelling', await dinerPost(a, 'bestel', { idem: 'na-sluiten', items: [{ itemId: a.item.id, aantal: 1 }] }), 401]
  ];
  t.diagnostic(JSON.stringify(gevallen.map(([geval, uit]) => ({ geval, status: uit.status, code: uit.body.code }))));
  const saldo = await dinerBonbeeld(a, bon);
  assert.equal(saldo.saldo, 1000);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-1000]);
  const na = await post('/api/supplier/horeca/rekening', { rekeningId: a.rekeningId }, a.plek.zaak);
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body, 'alle weigeringen laten de rekening onveranderd');
  for (const [geval, uit, status, code] of gevallen) {
    assert.equal(uit.status, status, geval);
    if (code) assert.equal(uit.body.code, code, geval);
    assert.equal(uit.body.rekening, undefined, geval + ': geen rekeningbeeld');
    assert.equal(uit.body.betaald, undefined, geval + ': geen betaalbewijs van een ander');
  }
});

/* Een nieuwe echte inlog heeft een andere Authorization-kop. Daardoor kan de
   generieke dubbeltikcache van het eerste token deze ontvangst niet leveren.
   Registratie, inlog, accountcontrole en betaling lopen via HTTP; geen token-
   of opslagmock. Dit bewijst geen procesherstart of PostgreSQL-commit. */
test('Diner: nieuwe echte sessie van dezelfde gast herhaalt het gesloten betaalbewijs zonder tweede debit', async t => {
  const uniek = require('node:crypto').randomUUID().replace(/-/g, '').slice(0, 12);
  const username = 'dinerherinlog' + uniek, email = username + '@voorbeeld.test';
  const password = 'DinerFixture2026!';
  const registratie = await postKaal('/api/auth/register', { name: 'Diner Herinlog',
    username, email, password, geboortedatum: '1985-05-05', tier: 'guest' });
  assert.equal(registratie.status, 200, 'de eigen fixture registreert via de echte accountingang');
  assert.equal(registratie.body.state.user.tier, 'guest');
  const lid = { token: registratie.body.token, codenaam: registratie.body.state.user.codename };
  assert.ok(lid.token && lid.codenaam);
  const plek = await opstelling();
  const aan = await post('/api/gast/aanschuiven', { token: plek.token }, lid.token);
  assert.equal(aan.status, 200);
  assert.equal(aan.body.ik.handle, lid.codenaam);
  assert.ok(aan.body.sleutel);
  const gast = { plek, lid, sleutel: aan.body.sleutel, ik: aan.body.ik,
    rekeningId: aan.body.rekening.rekeningId };
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const opdracht = { wijze: 'bon', centen: 1000, idem: 'diner-gesloten-nieuwe-sessie-1' };
  const eerste = await dinerPost(gast, 'betaal', opdracht);
  assert.equal(eerste.status, 200);
  assert.equal(eerste.body.gesloten, true);
  assert.equal(eerste.body.rekening.openstaand, 0);
  const voor = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, plek.zaak);
  assert.equal(voor.status, 200);

  const inlog = await postKaal('/api/auth/login', { login: email, password });
  assert.equal(inlog.status, 200, 'opnieuw inloggen met het bekende fixture-adres, niet met de codenaam');
  assert.ok(inlog.body.token);
  assert.notEqual(inlog.body.token, lid.token, 'een nieuwe echte sessie passeert de oude tokengebonden antwoordcache');
  assert.equal(inlog.body.state.user.codename, lid.codenaam);
  assert.equal(inlog.body.state.user.tier, 'guest');
  const me = await postKaal('/api/auth/me', {}, inlog.body.token);
  assert.equal(me.status, 200, 'het nieuwe token is een geldige accountsession');
  assert.equal(me.body.user.codename, lid.codenaam);
  assert.equal(me.body.user.tier, 'guest');
  const heringelogd = { ...gast, lid: { ...lid, token: inlog.body.token } };
  assert.equal((await dinerPost(heringelogd, 'rekening')).status, 401,
    'een nieuwe accountsession opent de gesloten tafel niet opnieuw');

  const herhaald = await dinerPost(heringelogd, 'betaal', opdracht);
  const saldo = await dinerBonbeeld(gast, bon);
  const na = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, plek.zaak);
  t.diagnostic(JSON.stringify({ nieuweSessieGeldig: me.status, herhaling: herhaald.status,
    code: herhaald.body.code, saldo: saldo.saldo, mutaties: saldo.mutaties.map(x => x.centen) }));
  assert.equal(saldo.saldo, 1000);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-1000], 'ook met het nieuwe token precies één debit');
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body, 'de gesloten rekening is niet opnieuw gewijzigd');
  assert.equal(herhaald.status, 200, 'de domeinontvangst blijft voor hetzelfde account beschikbaar');
  assert.deepEqual(herhaald.body, { ...eerste.body, herhaald: true }, 'exact het oorspronkelijke eigen betaalbewijs');
});

/* Eigen accounts voor intrekking: deze proeven loggen nooit het gedeelde
   fixturelid uit. Registratie, aanschuiven en intrekken lopen via echte HTTP. */
async function dinerOntvangstGast() {
  const lid = await registreerGratis(BASE), plek = await opstelling();
  const aan = await post('/api/gast/aanschuiven', { token: plek.token }, lid.token);
  assert.equal(aan.status, 200);
  assert.equal(aan.body.ik.handle, lid.codenaam);
  return { plek, lid, sleutel: aan.body.sleutel, ik: aan.body.ik,
    rekeningId: aan.body.rekening.rekeningId };
}

for (const bron of ['body', 'header']) test('Diner: ingetrokken accountsessie krijgt geen gecacht betaalbewijs via ' + bron, async () => {
  const gast = await dinerOntvangstGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const idem = 'diner-actuele-auth-' + bron;
  const body = { sleutel: gast.sleutel, wijze: 'bon', centen: 1000,
    ...(bron === 'body' ? { idem } : {}) };
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + gast.lid.token,
    ...(bron === 'header' ? { 'Idempotency-Key': idem } : {}) };
  const betaal = () => fetch(BASE + '/api/gast/betaal', { method: 'POST', headers, body: JSON.stringify(body) })
    .then(async r => ({ status: r.status, body: await r.json() }));
  const eerste = await betaal();
  assert.equal(eerste.status, 200);
  assert.equal(eerste.body.gesloten, true);
  const herhaald = await betaal();
  assert.equal(herhaald.status, 200, 'ook de headersleutel bereikt de eigen domeinontvangst');
  assert.deepEqual(herhaald.body, { ...eerste.body, herhaald: true });
  const voor = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(voor.status, 200);
  assert.equal((await postKaal('/api/logout', {}, gast.lid.token)).status, 200);
  assert.equal((await postKaal('/api/auth/me', {}, gast.lid.token)).status, 401, 'het accounttoken is echt ingetrokken');

  const geweigerd = await betaal();
  assert.equal(geweigerd.status, 401, 'exact dezelfde token, body en headers krijgen actuele auth');
  assert.equal(geweigerd.body.betaald, undefined);
  assert.equal(geweigerd.body.rekening, undefined);
  assert.equal(geweigerd.body.herhaald, undefined);
  const saldo = await dinerBonbeeld(gast, bon);
  assert.equal(saldo.saldo, 1000);
  assert.deepEqual(saldo.mutaties.map(x => x.centen), [-1000]);
  const na = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body);
});

test('Diner: zelf afrekenen uit laat alleen bestaande betaalbewijzen lezen en geen nieuwe betaling', async t => {
  const beleidPad = '/api/supplier/horeca/gast/beleid';
  const oorspronkelijk = await post(beleidPad, {}, ZAAK);
  assert.equal(oorspronkelijk.status, 200);
  t.after(async () => {
    const terug = await post(beleidPad, { zet: oorspronkelijk.body.beleid }, ZAAK);
    assert.equal(terug.status, 200);
  });
  const gevallen = [];
  for (const centen of [100, 1000]) {
    const gast = await dinerOntvangstGast();
    await dinerRegel(gast);
    const bon = await dinerBon(gast);
    const opdracht = { wijze: 'bon', centen, idem: 'diner-beleid-uit-' + centen };
    const eerste = await dinerPost(gast, 'betaal', opdracht);
    assert.equal(eerste.status, 200);
    assert.equal(eerste.body.gesloten, centen === 1000);
    const voor = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
    assert.equal(voor.status, 200);
    gevallen.push({ gast, bon, opdracht, eerste, voor });
  }
  const uit = await post(beleidPad, { zet: { zelfAfrekenen: false } }, ZAAK);
  assert.equal(uit.status, 200);
  assert.equal(uit.body.beleid.zelfAfrekenen, false);
  for (const { gast, bon, opdracht, eerste, voor } of gevallen) {
    const herhaald = await dinerPost(gast, 'betaal', opdracht);
    assert.equal(herhaald.status, 200);
    assert.deepEqual(herhaald.body, { ...eerste.body, herhaald: true });
    const nieuw = await dinerPost(gast, 'betaal', { ...opdracht, idem: opdracht.idem + '-nieuw' });
    assert.equal(nieuw.status, eerste.body.gesloten ? 409 : 403);
    assert.equal(nieuw.body.code, eerste.body.gesloten ? 'gesloten' : 'afrekenen-uit');
    assert.equal(nieuw.body.betaald, undefined);
    if (eerste.body.gesloten) {
      const gewoon = await dinerPost(gast, 'rekening', { betaalbewijs: true, route: { path: '/api/gast/betaal' } });
      assert.equal(gewoon.status, 401, 'clientvelden maken de gewone rekeningroute niet tot de betaalroute');
      assert.equal(gewoon.body.rekening, undefined);
    }
    const saldo = await dinerBonbeeld(gast, bon);
    assert.equal(saldo.saldo, 2000 - opdracht.centen);
    assert.deepEqual(saldo.mutaties.map(x => x.centen), [-opdracht.centen]);
    const na = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
    assert.equal(na.status, 200);
    assert.deepEqual(na.body, voor.body);
  }
});

test('Diner: een gesplitste tafel geeft via de betaalroute geen toegang tot de oude rekening', async () => {
  const gast = await dinerOntvangstGast();
  await dinerRegel(gast);
  const bon = await dinerBon(gast);
  const splits = await post('/api/supplier/horeca/rekening/splits',
    { rekeningId: gast.rekeningId, perPersoon: 2 }, gast.plek.zaak);
  assert.equal(splits.status, 200);
  const voor = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(voor.status, 200);
  assert.equal(voor.body.rekening.status, 'gesplitst');
  const uit = await dinerPost(gast, 'betaal', { wijze: 'bon', centen: 100, idem: 'diner-gesplitst-dicht' });
  assert.equal(uit.status, 401);
  assert.equal(uit.body.code, 'sessie-weg');
  assert.equal(uit.body.rekening, undefined);
  assert.equal((await dinerPost(gast, 'rekening')).status, 401);
  const saldo = await dinerBonbeeld(gast, bon);
  assert.equal(saldo.saldo, 2000);
  assert.deepEqual(saldo.mutaties, []);
  const na = await post('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, gast.plek.zaak);
  assert.equal(na.status, 200);
  assert.deepEqual(na.body, voor.body);
});

/* De volgende lokale kernproeven zetten expliciet historische bronstanden.
   Zij gebruiken echte sessie-/betaallagen, tellen save-aanroepen en vergelijken
   alle mutable data; geen HTTP-, procesherstart- of PostgreSQL-bewijs. */
test('Diner: alleen betaald laat de bestaande ontvangst lezen; andere gesloten statussen blijven dicht', async () => {
  const w = dinerHistorie();
  const sessie = require('../server/kern/gast/sessie')({ db: w.db, save: w.save,
    crypto: require('node:crypto'), schoon: w.schoon, horeca: w.horeca });
  const sleutel = 'lokale-tafelsleutel-gesloten-ontvangst';
  w.deelnemer.hash = sessie.afdruk(sleutel);
  const bon = await w.bon(), opdracht = { idem: 'diner-statusbewijs', centen: 1000 };
  const eerste = await w.betaal(opdracht);
  assert.equal(eerste.ok, true);
  assert.equal(w.rek.status, 'betaald');
  w.h.instel.gastbeleid = { zelfAfrekenen: false };
  assert.equal(sessie.herken(sleutel), null, 'de gewone tafeldeur blijft dicht');
  assert.equal(sessie.herken(sleutel, { betaalbewijs: true }).rekening, w.rek);
  let voor = JSON.stringify(w.db.data), saves = w.saves();
  assert.deepEqual(await w.betaal(opdracht), JSON.parse(JSON.stringify({ ...eerste, herhaald: true })));
  assert.equal(JSON.stringify(w.db.data), voor, 'teruglezen verandert ook interne ontvangsten niet');
  assert.equal(w.saves(), saves, 'teruglezen roept geen save aan');
  for (const status of ['geannuleerd', 'gesplitst', 'samengevoegd', 'gesloten']) {
    w.rek.status = status;
    voor = JSON.stringify(w.db.data); saves = w.saves();
    assert.equal(sessie.herken(sleutel, { betaalbewijs: true }), null, status);
    const uit = await w.betaal(opdracht);
    assert.equal(uit.status, 409, status);
    assert.equal(uit.code, 'gesloten', status);
    assert.equal(uit.betaald, undefined, status);
    assert.equal(JSON.stringify(w.db.data), voor, status + ': geen mutatie');
    assert.equal(w.saves(), saves, status + ': geen save');
  }
  assert.equal(w.db.data.horecaBonnen[bon].saldo, 1000);
});

for (const stand of ['legacy', 'onbeslist']) test('Diner: betaald met ' + stand + ' ontvangst blijft herstelwerk zonder mutatie', async () => {
  const w = dinerHistorie(), bon = await w.bon();
  const opdracht = { idem: 'diner-betaald-herstel', centen: 1000 };
  assert.equal((await w.betaal(opdracht)).ok, true);
  assert.equal(w.rek.status, 'betaald');
  if (stand === 'legacy') delete w.rek.gastherhaling;
  else Object.values(w.rek.gastherhaling.intenties)[0].stand = 'onbeslist';
  const voor = JSON.stringify(w.db.data), saves = w.saves();
  const uit = await w.betaal(opdracht);
  assert.equal(uit.status, 409);
  assert.equal(uit.code, 'gast-herstel-nodig');
  assert.equal(uit.betaald, undefined);
  assert.equal(uit.rekening, undefined);
  assert.equal(JSON.stringify(w.db.data), voor);
  assert.equal(w.saves(), saves);
  assert.equal(w.db.data.horecaBonnen[bon].saldo, 1000);
});

/* DIN-REGELCLAIM: een bedrag is geen selectie. Twee regels van 1000 laten
   dezelfde geselecteerde regel tweemaal betalen zonder de rekeningsom te
   overschrijden. Daarom blijven zowel de regelontvangst als de resterende
   andere regel zichtbaar. Dit contract gebruikt één regelId per opdracht;
   geen tweede rekening, betaalrail of zelfbedachte prijs uit de telefoon. */
test('Diner-betaalselectie: twee echte gasten kiezen tegelijk dezelfde regel en de andere regel blijft open', async () => {
  const a = await dinerGast(), b = await dinerGast(true, a.plek);
  assert.equal(a.rekeningId, b.rekeningId);
  assert.notEqual(a.lid.codenaam, b.lid.codenaam);
  assert.notEqual(a.sleutel, b.sleutel);
  await dinerRegel(a); await dinerRegel(a);
  const voor = await dinerRekening(a), [regel, andere] = voor.regels;
  assert.equal(voor.openstaand, 2000);
  assert.notEqual(regel.id, andere.id);
  const bonnen = [await dinerBon(a), await dinerBon(b)], gasten = [a, b];
  const opdrachten = gasten.map((gast, i) => ({ wijze: 'bon', centen: 1000,
    regelId: regel.id, idem: 'diner-selectie-samen-' + i }));
  const uit = await Promise.all(gasten.map((gast, i) => dinerPost(gast, 'betaal', opdrachten[i])));
  assert.deepEqual(uit.map(x => x.status).sort(), [200, 409], 'precies één geselecteerde betaling slaagt');
  const winnaar = uit.findIndex(x => x.status === 200), tweede = 1 - winnaar;
  assert.equal(uit[winnaar].body.betaald, 1000);
  assert.equal(uit[winnaar].body.openstaand, 1000);
  assert.equal(uit[winnaar].body.gesloten, false);

  // Tijdens een onbesliste debit kan de bestaande herstelpoort weigeren.
  // Zodra de eerste ontvangst bestaat moet dezelfde selectie definitief dicht
  // blijven; een toevallig gelijke totale rest is geen tweede betaalrecht.
  const opnieuw = await dinerPost(gasten[tweede], 'betaal', opdrachten[tweede]);
  assert.equal(opnieuw.status, 409);
  assert.equal(opnieuw.body.code, 'selectie-voldaan');
  assert.equal(opnieuw.body.openstaand, 1000, 'de gast krijgt de actuele rekeningrest');
  assert.equal(opnieuw.body.betaald, undefined);
  const herhaald = await dinerPost(gasten[winnaar], 'betaal', opdrachten[winnaar]);
  assert.equal(herhaald.status, 200);
  assert.deepEqual(herhaald.body, { ...uit[winnaar].body, herhaald: true });
  const anders = await dinerPost(gasten[winnaar], 'betaal', {
    ...opdrachten[winnaar], regelId: andere.id
  });
  assert.equal(anders.status, 409, 'de geselecteerde regel hoort bij de intentieinhoud');
  assert.equal(anders.body.code, 'gast-idem-inhoud');

  const na = await dinerRekening(a);
  const saldos = await Promise.all(gasten.map((gast, i) => dinerBonbeeld(gast, bonnen[i])));
  assert.deepEqual(na.betaald.map(x => x.centen), [1000]);
  assert.equal(na.totalen.betaald + na.openstaand, na.totalen.teBetalen);
  assert.equal(saldos[winnaar].saldo, 1000); assert.equal(saldos[tweede].saldo, 2000);
  assert.deepEqual(saldos[winnaar].mutaties.map(x => x.centen), [-1000]);
  assert.deepEqual(saldos[tweede].mutaties, [], 'de tweede bon is nooit aangesproken');

  const rest = await dinerPost(gasten[tweede], 'betaal', { wijze: 'bon', regelId: andere.id,
    idem: 'diner-selectie-andere-regel' });
  assert.equal(rest.status, 200, 'een andere regel blijft zelfstandig betaalbaar');
  assert.equal(rest.body.betaald, 1000, 'zonder clientbedrag rekent de server de geselecteerde regel');
  assert.equal(rest.body.openstaand, 0); assert.equal(rest.body.gesloten, true);
  const eind = await post('/api/supplier/horeca/rekening', { rekeningId: a.rekeningId }, a.plek.zaak);
  assert.equal(eind.status, 200);
  assert.deepEqual(eind.body.rekening.betalingen.map(x => [x.regelId, x.centen]),
    [[regel.id, 1000], [andere.id, 1000]], 'de bestaande ontvangsten dragen hun eigen regel');
  assert.equal((await dinerBonbeeld(gasten[tweede], bonnen[tweede])).saldo, 1000);
});

test('Diner-betaalselectie: een regel van een vreemde tafel geeft geen afboeking of tafelgegevens', async () => {
  const a = await dinerGast(), b = await dinerGast(true);
  await dinerRegel(a); await dinerRegel(b);
  const vreemde = await dinerRekening(a), eigen = await dinerRekening(b), bon = await dinerBon(b);
  const uit = await dinerPost(b, 'betaal', { wijze: 'bon', centen: 1000,
    regelId: vreemde.regels[0].id, idem: 'diner-selectie-vreemde-tafel' });
  assert.equal(uit.status, 409);
  assert.equal(uit.body.code, 'selectie-onbekend');
  assert.equal(uit.body.betaald, undefined);
  for (const geheim of [a.rekeningId, a.plek.tafel, a.lid.codenaam, vreemde.regels[0].id])
    assert.equal(JSON.stringify(uit.body).includes(geheim), false, 'geen informatie over de vreemde tafel');
  assert.deepEqual(await dinerRekening(b), eigen, 'de eigen rekening is geheel ongewijzigd');
  assert.deepEqual(await dinerRekening(a), vreemde, 'de andere rekening is geheel ongewijzigd');
  const saldo = await dinerBonbeeld(b, bon);
  assert.equal(saldo.saldo, 2000); assert.deepEqual(saldo.mutaties, []);
});

test('Diner-betaalselectie: gecontroleerde overlap houdt de bon en regelontvangst eenmalig', async () => {
  const w = dinerHistorie(), bonA = await w.bon();
  w.rek.regels.push({ id: 'soep', naam: 'Soep', centen: 1000, aantal: 1 });
  const tweede = { nr: 2, account: 'Gast-B', handle: 'Gast-B', hash: 'sessie-B' };
  w.rek.deelnemers.push(tweede);
  const gemaakt = await w.bonlaag.maak({ zaak: 'DINER', centen: 2000, geldigTot: '2026-12-20' });
  assert.equal(gemaakt.ok, true);
  const gekoppeld = await w.bonlaag.koppel({ zaak: 'DINER', code: gemaakt.code,
    rekeningId: w.rek.id, deelnemer: tweede.hash, leeft: () => true });
  assert.equal(gekoppeld.ok, true);
  const bonB = gemaakt.bon.id, boekEcht = w.bonlaag.boek;
  let vrijgeven, begonnen, debits = 0;
  const wacht = new Promise(resolve => { vrijgeven = resolve; });
  const bezig = new Promise(resolve => { begonnen = resolve; });
  w.bonlaag.boek = async vraag => {
    const uit = await boekEcht(vraag);
    debits++;
    if (debits === 1) { begonnen(); await wacht; }
    return uit;
  };
  const opdrachtA = { idem: 'selectie-overlap-A', regelId: 'water', centen: 1000 };
  const opdrachtB = { wijze: 'bon', idem: 'selectie-overlap-B', regelId: 'water', centen: 1000 };
  const betaalB = () => w.betalen.betaal('DINER', w.rek, tweede, { toegang: () => true, ...opdrachtB });
  const onderweg = w.betaal(opdrachtA);
  await Promise.race([bezig, onderweg.then(uit => {
    assert.fail('De eerste betaling bereikte de bonrail niet: ' + JSON.stringify(uit));
  })]);
  let tijdens;
  try { tijdens = await betaalB(); } finally { vrijgeven(); }
  const eerste = await onderweg;
  assert.equal(tijdens.status, 409, 'een onbesliste debit blijft aan de bestaande herstelpoort hangen');
  assert.equal(eerste.ok, true); assert.equal(eerste.betaald, 1000);
  assert.equal(debits, 1);
  const tweedePoging = await betaalB();
  assert.equal(tweedePoging.status, 409);
  assert.equal(tweedePoging.code, 'selectie-voldaan');
  assert.equal(tweedePoging.openstaand, 1000);
  assert.equal(debits, 1, 'ook na de eerste ontvangst geen tweede railaanroep');
  assert.deepEqual(w.rek.betalingen.map(x => [x.regelId, x.centen]), [['water', 1000]]);
  assert.equal(w.db.data.horecaBonnen[bonA].saldo, 1000);
  assert.equal(w.db.data.horecaBonnen[bonB].saldo, 2000);
  const herladen = dinerHistorie(JSON.parse(JSON.stringify(w.db.data)));
  const bewijs = await herladen.betaal(opdrachtA);
  assert.deepEqual(bewijs, JSON.parse(JSON.stringify({ ...eerste, herhaald: true })));
  assert.equal(herladen.horeca.totaal(herladen.rek).betaald + herladen.horeca.openstaand(herladen.rek), 2000);
});

async function dinerSelectieFixture(saldo = 2000) {
  const w = dinerHistorie();
  w.rek.regels.push({ id: 'soep', naam: 'Soep', centen: 1000, aantal: 1 });
  return { w, bon: await w.bon(saldo) };
}

test('Diner-betaalselectie: een deelsaldo betaalt alleen zijn eigen deel van de regel en een tweede gast het restant', async () => {
  const { w, bon } = await dinerSelectieFixture(600);
  const opdracht = { regelId: 'water', centen: 1000, idem: 'selectie-deelsaldo-A' };
  const eerste = await w.betaal(opdracht);
  assert.equal(eerste.ok, true); assert.equal(eerste.betaald, 600);
  assert.deepEqual(eerste.selectie, { regelId: 'water', betaald: 600, openstaand: 400 });
  assert.equal(eerste.openstaand, 1400);
  const tweede = { nr: 2, account: 'Gast-B', handle: 'Gast-B', hash: 'sessie-B' };
  w.rek.deelnemers.push(tweede);
  const bonB = await w.bon(2000, tweede);
  const betaald = await w.betalen.betaal('DINER', w.rek, tweede, { wijze: 'bon', regelId: 'water',
    centen: 400, idem: 'selectie-deelsaldo-B', toegang: () => true });
  assert.equal(betaald.ok, true); assert.equal(betaald.betaald, 400);
  assert.equal(betaald.selectie.openstaand, 0); assert.equal(betaald.openstaand, 1000);
  assert.deepEqual(await w.betaal(opdracht), JSON.parse(JSON.stringify({ ...eerste, herhaald: true })),
    'herhaling blijft de eigen deelontvangst, ook nadat iemand anders het restant betaalde');
  const nog = await w.betaal({ ...opdracht, idem: 'selectie-deelsaldo-nog' });
  assert.equal(nog.code, 'selectie-voldaan'); assert.equal(nog.openstaand, 1000);
  assert.deepEqual(w.rek.betalingen.map(b => [b.regelId, b.centen]), [['water', 600], ['water', 400]]);
  assert.equal(w.db.data.horecaBonnen[bon].saldo, 0);
  assert.equal(w.db.data.horecaBonnen[bonB].saldo, 1600);
  assert.equal(w.horeca.totaal(w.rek).betaald + w.horeca.openstaand(w.rek), 2000);
});

test('Diner-betaalselectie: een eerdere bedragbetaling krijgt geen verzonnen regeltoewijzing', async () => {
  const { w, bon } = await dinerSelectieFixture();
  const opdracht = { idem: 'selectie-oude-bedragdeur', centen: 100 };
  const eerste = await w.betaal(opdracht);
  assert.equal(eerste.ok, true);
  const voor = JSON.stringify(w.db.data), saves = w.saves();
  const uit = await w.betaal({ regelId: 'water', centen: 1000, idem: 'selectie-na-bedrag' });
  assert.equal(uit.code, 'selectie-afstemmen'); assert.equal(uit.openstaand, 1900);
  assert.equal(JSON.stringify(w.db.data), voor); assert.equal(w.saves(), saves);
  assert.deepEqual(await w.betaal(opdracht), JSON.parse(JSON.stringify({ ...eerste, herhaald: true })));
  assert.equal((await w.betaal({ idem: 'selectie-bedrag-blijft', centen: 20 })).ok, true,
    'de bestaande bedragdeur behoudt zijn eigen contract');
  assert.equal(w.db.data.horecaBonnen[bon].saldo, 1880);
  assert.ok(w.rek.betalingen.every(b => b.regelId === undefined));
});

for (const wijziging of ['prijs', 'korting', 'fooi', 'correctie', 'teruggave']) {
  test('Diner-betaalselectie: ' + wijziging + ' na een ontvangst vraagt afstemming en herschrijft die ontvangst niet', async () => {
    const { w, bon } = await dinerSelectieFixture();
    const opdracht = { regelId: 'water', centen: 1000, idem: 'selectie-basis-' + wijziging };
    const eerste = await w.betaal(opdracht);
    assert.equal(eerste.ok, true);
    const ontvangst = JSON.stringify(w.rek.betalingen);
    if (wijziging === 'prijs') w.rek.regels[1].centen = 500;
    if (wijziging === 'korting') w.rek.kortingen.push({ centen: 100, reden: 'Fixture korting' });
    if (wijziging === 'fooi') w.rek.fooiCenten = 1;
    if (wijziging === 'correctie') {
      const correctie = require('../server/kern/horeca/correctie')({ horeca: w.horeca, schoon: w.schoon });
      assert.equal(correctie.corrigeer(w.rek, { regelId: 'soep', grond: 'niet-gebracht',
        reden: 'Dit gerecht is niet geleverd', door: 'Fixture bediening' }).ok, true);
    }
    if (wijziging === 'teruggave') w.rek.terugbetalingen = [{ betalingId: w.rek.betalingen[0].id,
      centen: 100, stand: 'bij-provider' }];
    const voor = JSON.stringify(w.db.data);
    const uit = await w.betaal({ ...opdracht, idem: opdracht.idem + '-nieuw' });
    assert.equal(uit.code, 'selectie-afstemmen');
    assert.equal(JSON.stringify(w.db.data), voor);
    assert.equal(JSON.stringify(w.rek.betalingen), ontvangst);
    assert.deepEqual(await w.betaal(opdracht), JSON.parse(JSON.stringify({ ...eerste, herhaald: true })));
    assert.equal(w.db.data.horecaBonnen[bon].saldo, 1000);
  });
}

test('Diner-betaalselectie: ongeldige selectie of ander bedrag bereikt de bonrail niet', async () => {
  const { w, bon } = await dinerSelectieFixture();
  const voor = JSON.stringify(w.db.data), saves = w.saves();
  for (const [body, code] of [
    [{ regelId: null }, 'selectie-ongeldig'], [{ regelId: ['water'] }, 'selectie-ongeldig'],
    [{ regelId: 'vreemd' }, 'selectie-onbekend'], [{ regelId: 'water', centen: 1 }, 'selectie-bedrag'],
    [{ regelId: 'water', centen: 1000.4 }, 'selectie-bedrag'],
    [{ regelId: 'water', centen: true }, 'selectie-bedrag'],
    [{ regelId: 'water', toegang: undefined }, 'gast-toegang-veranderd']
  ]) {
    const uit = await w.betaal({ idem: 'selectie-ongeldige-invoer', centen: 1000, ...body });
    assert.equal(uit.code, code); assert.equal(uit.betaald, undefined);
    assert.equal(JSON.stringify(w.db.data), voor); assert.equal(w.saves(), saves);
  }
  assert.equal(w.db.data.horecaBonnen[bon].saldo, 2000);
});

/* Alleen de timing en de veranderende bron worden geïnjecteerd. De bestaande
   bontransactie voert de debit en eventuele compensatie werkelijk uit. De
   lokale toegangcallback is géén bewijs van echte accountauthenticatie; dat
   blijft bij de HTTP-proeven met twee geregistreerde accounts hierboven. */
for (const moment of ['voor-debit', 'na-debit']) for (const verandering of ['toegang', 'deelnemer', 'rekening', 'beleid', 'correctie', 'prijs']) {
  test('Diner-betaalselectie: ' + verandering + ' wijzigt ' + moment + ' zonder blijvende afboeking', async () => {
    const { w, bon } = await dinerSelectieFixture();
    let toegestaan = true, debits = 0, hersteld = 0;
    const boekEcht = w.bonlaag.boek, herstelEcht = w.bonlaag.herstel;
    function wijzig() {
      if (verandering === 'toegang') toegestaan = false;
      if (verandering === 'deelnemer') w.rek.deelnemers = [];
      if (verandering === 'rekening') w.h.rekeningen.R = JSON.parse(JSON.stringify(w.rek));
      if (verandering === 'beleid') w.h.instel.gastbeleid = { zelfAfrekenen: false };
      if (verandering === 'prijs') w.rek.regels[1].centen = 1100;
      if (verandering === 'correctie') {
        const correctie = require('../server/kern/horeca/correctie')({ horeca: w.horeca, schoon: w.schoon });
        assert.equal(correctie.corrigeer(w.rek, { regelId: 'water', grond: 'niet-gebracht',
          reden: 'De geselecteerde regel is niet geleverd', door: 'Fixture bediening' }).ok, true);
      }
    }
    w.bonlaag.boek = async vraag => {
      if (moment === 'voor-debit') wijzig();
      const uit = await boekEcht(vraag);
      if (uit.ok && !uit.herhaald) debits++;
      if (moment === 'na-debit') wijzig();
      return uit;
    };
    w.bonlaag.herstel = async vraag => { hersteld++; return herstelEcht(vraag); };
    const uit = await w.betaal({ regelId: 'water', centen: 1000, idem: 'selectie-wacht-' + verandering,
      toegang: () => toegestaan });
    assert.ok(uit.error); assert.equal(uit.betaald, undefined); assert.equal(uit.rekening, undefined);
    assert.equal(debits, moment === 'voor-debit' ? 0 : 1);
    assert.equal(hersteld, debits);
    assert.equal(w.db.data.horecaBonnen[bon].saldo, 2000);
    assert.deepEqual(w.db.data.horecaBonnen[bon].mutaties.map(m => m.centen), debits ? [-1000, 1000] : []);
    assert.deepEqual(w.rek.betalingen, []); assert.deepEqual(w.h.rekeningen.R.betalingen, []);
    if (['toegang', 'deelnemer', 'rekening'].includes(verandering)) {
      assert.equal(uit.code, 'gast-toegang-veranderd'); assert.equal(uit.openstaand, undefined);
    }
  });
}

for (const uitkomst of ['geweigerd', 'antwoord-verloren']) {
  test('Diner-betaalselectie: onzeker herstel ' + uitkomst + ' bewaart de blokkade ook na herladen', async () => {
    const { w, bon } = await dinerSelectieFixture();
    const boekEcht = w.bonlaag.boek, herstelEcht = w.bonlaag.herstel;
    w.bonlaag.boek = async vraag => {
      const uit = await boekEcht(vraag);
      w.rek.regels[0].gecorrigeerd = { reden: 'Fixture correctie tijdens afboeking' };
      return uit;
    };
    w.bonlaag.herstel = async vraag => {
      if (uitkomst === 'geweigerd') return { status: 409, error: 'Fixture herstel geweigerd.' };
      assert.equal((await herstelEcht(vraag)).ok, true);
      throw new Error('Fixture: herstelantwoord verloren na de terugboeking.');
    };
    const opdracht = { regelId: 'water', centen: 1000, idem: 'selectie-onzeker-' + uitkomst };
    const uit = await w.betaal(opdracht);
    assert.equal(uit.code, 'bon-herstel-onzeker'); assert.equal(uit.betaald, undefined);
    assert.deepEqual(w.rek.betalingen, []);
    assert.deepEqual(Object.values(w.rek.gastherhaling.intenties).map(i => i.stand), ['onbeslist']);
    const herladen = dinerHistorie(JSON.parse(JSON.stringify(w.db.data))), voor = JSON.stringify(herladen.db.data);
    for (const poging of [opdracht, { regelId: 'soep', centen: 1000, idem: 'selectie-onzeker-nieuw' }]) {
      assert.equal((await herladen.betaal(poging)).code, 'gast-herstel-nodig');
      assert.equal(JSON.stringify(herladen.db.data), voor);
    }
    assert.equal(herladen.db.data.horecaBonnen[bon].saldo, uitkomst === 'geweigerd' ? 1000 : 2000);
  });
}

test('Diner-betaalselectie: routehercontrole en foutprojectie geven alleen de huidige eigen tafelrest', async () => {
  // Dit is een adapterproef na gastAuth, geen bewijs van een accountloze
  // HTTP-ingang. De bestaande gastAuth-deur is ongewijzigd accountgebonden.
  for (const account of ['Gast-A', null]) {
    let handler, toestemming = true, wijzig = () => {};
    const rekening = { id: 'Eigen' }, deelnemer = { nr: 1, account };
    let actueel = { zaakcode: 'DINER', rekening, deelnemer };
    const req = { gast: actueel, body: { sleutel: 'fixture-tafelsleutel', regelId: 'water', idem: 'adapter' },
      get: () => undefined, ...(account ? { lidAuthority: pad => {
        assert.equal(pad, '/api/gast/betaal'); return toestemming;
      } } : {}) };
    require('../server/routes/gast/afrekenen')({
      app: { post: (pad, ...fns) => { if (pad === '/api/gast/betaal') handler = fns.at(-1); } },
      gastAuth: () => {}, orderlaag: {}, folioBoek: null,
      sessie: { herken: (sleutel, opties) => {
        assert.equal(sleutel, 'fixture-tafelsleutel'); assert.equal(opties.betaalbewijs, true); return actueel;
      } },
      afrekenlaag: { betaal: async (zaak, rek, gast, opties) => {
        assert.equal(opties.toegang(), true, 'de reeds toegelaten tafelsessie blijft op zichzelf voldoende');
        wijzig();
        return { status: 409, code: 'selectie-voldaan', error: 'Deze regel is betaald.', openstaand: 1000,
          rekening: { geheim: 'nooit-meesturen' }, bonSaldo: 1234 };
      } },
      stuur: () => assert.fail('dit geselecteerde antwoord heeft een expliciete veilige projectie')
    });
    let status, body;
    const res = { status: s => { status = s; return res; }, json: b => { body = b; return res; } };
    await handler(req, res);
    assert.equal(status, 409);
    assert.deepEqual(body, { error: 'Deze regel is betaald.', code: 'selectie-voldaan', openstaand: 1000 });
    wijzig = account ? () => { toestemming = false; } : () => { actueel = null; };
    await handler(req, res);
    assert.equal(status, 403); assert.equal(body.code, 'gast-toegang-veranderd');
    assert.equal(body.openstaand, undefined); assert.equal(body.rekening, undefined);
    assert.equal(body.bonSaldo, undefined);
  }
});

/* De uitzondering van 20 december is een expliciet uitgegeven Diner-context.
   postKaal registreert geen account en stuurt zonder token geen Authorization.
   De oudere proeven hierboven blijven hun echte accountdeur controleren. */
test('Diner-accountloos: expliciete tafelcode geeft zes eigen gasten toegang zonder account- of kanaalverruiming', async () => {
  const tafel = 'Diner zonder account ' + (++tafelTeller);
  const qr = await postKaal('/api/supplier/horeca/gast/qr', { tafel, gastToegang: 'diner-tafel' }, ZAAK);
  assert.equal(qr.status, 200);
  assert.ok(qr.body.token);
  const zicht = await postKaal('/api/gast/tafel', { token: qr.body.token });
  assert.equal(zicht.status, 200, 'de expliciete Diner-tafelcode vraagt geen RTG-account');
  assert.equal(zicht.body.tafel, tafel);
  assert.equal(qr.body.lifecycle.scope.gastToegang, 'diner-tafel');
  const item = zicht.body.kaart.find(x => !x.alcohol && !x.uitverkocht);
  assert.ok(item);

  const gasten = [];
  for (let i = 0; i < 6; i++) {
    const aan = await postKaal('/api/gast/aanschuiven', { token: qr.body.token,
      naam: 'Niet overnemen', codenaam: 'Niet overnemen', account: 'Vreemd account', lid: true,
      leeftijd: 40, leeftijdGeverifieerd: true });
    assert.equal(aan.status, 200);
    assert.match(aan.body.ik.handle, /^Gast \d+$/, 'de server kiest de tijdelijke identiteit');
    gasten.push(aan.body);
  }
  assert.equal(new Set(gasten.map(g => g.sleutel)).size, 6);
  assert.equal(new Set(gasten.map(g => g.ik.nr)).size, 6);
  assert.equal(new Set(gasten.map(g => g.rekening.rekeningId)).size, 1);
  const rekeningId = gasten[0].rekening.rekeningId, sleutel = gasten[0].sleutel;
  const zaakbeeld = await postKaal('/api/supplier/horeca/rekening', { rekeningId }, ZAAK);
  assert.equal(zaakbeeld.status, 200);
  assert.equal(zaakbeeld.body.rekening.deelnemers.length, 6);
  for (const d of zaakbeeld.body.rekening.deelnemers) {
    assert.equal(d.account, null); assert.equal(d.lid, false); assert.equal(d.leeftijdGeverifieerd, false);
    assert.equal(d.hash, undefined); assert.equal(d.plekbewijs, undefined, 'interne QR-binding blijft bij de bron');
  }
  const besteld = await postKaal('/api/gast/bestel', { sleutel, idem: 'accountloos-eerste-order',
    items: [{ itemId: item.id, aantal: 1, centen: 1 }] });
  assert.equal(besteld.status, 200);
  assert.equal(besteld.body.centen, item.centen);
  const drank = zicht.body.kaart.find(x => x.alcohol);
  assert.ok(drank);
  const alcohol = await postKaal('/api/gast/bestel', { sleutel, idem: 'accountloos-geen-leeftijd',
    leeftijd: 40, leeftijdGeverifieerd: true, items: [{ itemId: drank.id, aantal: 1 }] });
  assert.equal(alcohol.status, 409); assert.equal(alcohol.body.code, 'leeftijd');
  for (const gast of gasten) {
    const beeld = await postKaal('/api/gast/rekening', { sleutel: gast.sleutel });
    assert.equal(beeld.status, 200);
    assert.equal(beeld.body.rekening.rekeningId, rekeningId);
    assert.equal(beeld.body.rekening.regels.length, 1);
    assert.equal(beeld.body.rekening.ik.nr, gast.ik.nr);
  }

  // Een niet-bestaande accountsessie valt nooit terug op de Diner-uitzondering.
  const ongeldigAccount = await postKaal('/api/gast/rekening', { sleutel }, 'ongeldige-accountsessie');
  assert.equal(ongeldigAccount.status, 401);
  assert.equal(ongeldigAccount.body.rekening, undefined);
  for (const pad of ['/api/gast/club/tafel', '/api/gast/pols', '/api/gast/pols/meld',
    '/api/gast/bezorg/checkout', '/api/pay/overzicht']) {
    const uit = await postKaal(pad, { sleutel });
    assert.ok([401, 403].includes(uit.status), pad + ' blijft buiten de accountloze tafelcontext');
    assert.equal(uit.body.rekening, undefined);
  }
  const kamer = await postKaal('/api/gast/betaal', { sleutel, wijze: 'kamer', kamer: '308',
    centen: item.centen, idem: 'accountloos-geen-kamer' });
  assert.equal(kamer.status, 403, 'een kamernummer in de body geeft geen recht om op een folio te boeken');
  assert.equal(kamer.body.betaald, undefined);

  // Een account kan nog steeds bewust aanschuiven, maar houdt zijn eigen binding.
  const lid = await registreerGratis(BASE);
  assert.ok(lid && lid.token);
  const gebonden = await postKaal('/api/gast/aanschuiven', { token: qr.body.token }, lid.token);
  assert.equal(gebonden.status, 200);
  assert.equal(gebonden.body.ik.handle, lid.codenaam);
  assert.equal((await postKaal('/api/gast/rekening', { sleutel: gebonden.body.sleutel })).status, 401);
  assert.equal((await postKaal('/api/gast/rekening', { sleutel: gebonden.body.sleutel }, lid.token)).status, 200);

  const oud = await opstelling();
  const nepContext = await postKaal('/api/gast/aanschuiven', { token: oud.token, gastToegang: 'diner-tafel' });
  assert.equal(nepContext.status, 401, 'alleen de uitgegeven scope telt, niet de gastbody');
  const intrek = await postKaal('/api/supplier/horeca/gast/qr', { tafel, intrek: true, reden: 'Diner afgelopen' }, ZAAK);
  assert.equal(intrek.status, 200);
  const naIntrek = await postKaal('/api/gast/rekening', { sleutel });
  assert.equal(naIntrek.status, 401, 'intrekken stopt ook de eerder gemaakte anonieme tafelsessie');
  assert.equal(naIntrek.body.rekening, undefined);
});

const dinerKoppen = (pad, body, headers = {}) => fetch(BASE + '/api/gast/' + pad, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body)
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

async function dinerAnoniem(plek = null) {
  if (!plek) {
    const tafel = 'Accountloos ' + (++tafelTeller);
    const qr = await postKaal('/api/supplier/horeca/gast/qr', { tafel, gastToegang: 'diner-tafel' }, ZAAK);
    assert.equal(qr.status, 200);
    plek = { tafel, token: qr.body.token, zaak: ZAAK };
  }
  const aan = await postKaal('/api/gast/aanschuiven', { token: plek.token });
  assert.equal(aan.status, 200);
  return { plek, lid: { token: null }, sleutel: aan.body.sleutel, ik: aan.body.ik,
    rekeningId: aan.body.rekening.rekeningId };
}

test('Diner-accountloos: bestaande accountjoins en gesloten verzoeken behouden alle body-herhaalsleutels', async () => {
  const plek = await opstelling(), lid = await registreerGratis(BASE);
  assert.ok(lid && lid.token);
  const headers = { Authorization: 'Bearer ' + lid.token };
  let rekeningId, laatsteVraag;
  const gasten = [];
  for (const veld of ['idem', 'idempotentieSleutel', 'idempotencyKey']) {
    const body = { token: plek.token, [veld]: 'bestaand-' + veld };
    const eerste = await dinerKoppen('aanschuiven', body, headers);
    assert.equal(eerste.status, 200, 'een bestaande accountjoin houdt zijn korte sleutelformaat');
    const her = await dinerKoppen('aanschuiven', body, headers);
    assert.equal(her.status, 200); assert.deepEqual(her.body, { ...eerste.body, herhaald: true });
    rekeningId = eerste.body.rekening.rekeningId; gasten.push(eerste.body.sleutel);
    const vraag = { sleutel: eerste.body.sleutel, soort: 'bestek', tekst: 'Een servet', [veld]: 'vraag-' + veld };
    const gevraagd = await dinerKoppen('verzoek', vraag, headers);
    assert.equal(gevraagd.status, 200);
    assert.equal((await postKaal('/api/supplier/horeca/verzoeken/zet', {
      verzoek: gevraagd.body.verzoek.id, stand: 'klaar'
    }, ZAAK)).status, 200);
    const weer = await dinerKoppen('verzoek', vraag, headers);
    assert.equal(weer.status, 200); assert.equal(weer.body.verzoek.id, gevraagd.body.verzoek.id);
    assert.equal(weer.body.herhaald, true);
    laatsteVraag = vraag;
  }
  assert.equal(new Set(gasten).size, 3, 'verschillende opdrachten krijgen eigen deelnemers');
  const rekening = await postKaal('/api/supplier/horeca/rekening', { rekeningId }, ZAAK);
  assert.equal(rekening.body.rekening.deelnemers.length, 3, 'de drie herhalingen hebben geen extra deelnemers gemaakt');
  const qr = await postKaal('/api/supplier/horeca/gast/qr', { tafel: plek.tafel }, ZAAK);
  assert.equal(qr.body.lifecycle.useCount, 3);
  const wachtrij = await postKaal('/api/supplier/horeca/verzoeken', {}, ZAAK);
  assert.equal(wachtrij.body.verzoeken.some(v => v.rekeningId === rekeningId), false,
    'body-retry opent geen verzoek nadat de bediening het sloot');
  assert.equal((await postKaal('/api/logout', {}, lid.token)).status, 200);
  const ingetrokken = await dinerKoppen('verzoek', laatsteVraag, headers);
  assert.equal(ingetrokken.status, 401); assert.equal(ingetrokken.body.verzoek, undefined);
});

test('Diner-accountloos: header-only join, bestelling en afgehandeld verzoek herhalen pas na actuele toegang', async () => {
  const tafel = 'Header ' + (++tafelTeller), nonce = require('node:crypto').randomUUID();
  const qr = await postKaal('/api/supplier/horeca/gast/qr', { tafel, gastToegang: 'diner-tafel' }, ZAAK);
  assert.equal(qr.status, 200);
  const joinBody = { token: qr.body.token }, joinKop = { 'Idempotency-Key': nonce };
  const eerste = await dinerKoppen('aanschuiven', joinBody, joinKop);
  assert.equal(eerste.status, 200);
  const her = await dinerKoppen('aanschuiven', joinBody, joinKop);
  assert.deepEqual(her.body, { ...eerste.body, herhaald: true });
  const zaakbeeld = await postKaal('/api/supplier/horeca/rekening', {
    rekeningId: eerste.body.rekening.rekeningId
  }, ZAAK);
  assert.equal(zaakbeeld.body.rekening.deelnemers.length, 1);
  const qrNa = await postKaal('/api/supplier/horeca/gast/qr', { tafel }, ZAAK);
  assert.equal(qrNa.body.lifecycle.useCount, 1);
  assert.equal((await dinerKoppen('aanschuiven', { ...joinBody, leeftijd: 25 }, joinKop)).status, 409);

  const sleutel = eerste.body.sleutel;
  const kaart = await dinerKoppen('kaart', { sleutel });
  const item = kaart.body.kaart.find(x => !x.alcohol && !x.uitverkocht);
  assert.ok(item);
  const bestelling = { sleutel, items: [{ itemId: item.id, aantal: 1 }] }, bestelKop = { 'Idempotency-Key': 'bestelling-' + nonce };
  const bestel = await dinerKoppen('bestel', bestelling, bestelKop);
  assert.equal(bestel.status, 200);
  assert.deepEqual((await dinerKoppen('bestel', bestelling, bestelKop)).body, { ...bestel.body, herhaald: true });
  assert.equal((await dinerKoppen('bestel', { ...bestelling, items: [{ itemId: item.id, aantal: 2 }] }, bestelKop)).status, 409);
  const rekening = await dinerKoppen('rekening', { sleutel });
  assert.equal(rekening.body.rekening.regels.length, 1);
  assert.equal(rekening.body.rekening.openstaand, item.centen);

  const vraag = { sleutel, soort: 'bestek', tekst: 'Een servet' }, vraagKop = { 'Idempotency-Key': 'verzoek-' + nonce };
  const gevraagd = await dinerKoppen('verzoek', vraag, vraagKop);
  assert.equal(gevraagd.status, 200);
  assert.equal((await postKaal('/api/supplier/horeca/verzoeken/zet', {
    verzoek: gevraagd.body.verzoek.id, stand: 'klaar'
  }, ZAAK)).status, 200);
  const weer = await dinerKoppen('verzoek', vraag, vraagKop);
  assert.equal(weer.status, 200); assert.equal(weer.body.verzoek.id, gevraagd.body.verzoek.id);
  const wachtrij = await postKaal('/api/supplier/horeca/verzoeken', {}, ZAAK);
  assert.equal(wachtrij.body.verzoeken.some(v => v.rekeningId === eerste.body.rekening.rekeningId), false,
    'een headerretry opent geen nieuw verzoek nadat de bediening het vorige sloot');

  assert.equal((await postKaal('/api/supplier/horeca/gast/qr', { tafel, intrek: true }, ZAAK)).status, 200);
  for (const [pad, body, kop] of [['aanschuiven', joinBody, joinKop], ['bestel', bestelling, bestelKop], ['verzoek', vraag, vraagKop]]) {
    const uit = await dinerKoppen(pad, body, kop);
    assert.ok([401, 404].includes(uit.status)); assert.equal(uit.body.sleutel, undefined);
    assert.equal(uit.body.rekening, undefined); assert.equal(uit.body.verzoek, undefined);
  }
});

test('Diner-accountloos: lege, verkeerde en echt ingetrokken Authorization vallen nooit terug op anoniem', async () => {
  const gast = await dinerAnoniem(), lid = await registreerGratis(BASE);
  assert.ok(lid && lid.token);
  assert.equal((await postKaal('/api/logout', {}, lid.token)).status, 200);
  const voor = await postKaal('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, ZAAK);
  for (const authorization of ['', 'Basic ongeldige-credential', 'Bearer ' + lid.token]) {
    for (const [pad, body] of [['tafel', { token: gast.plek.token }],
      ['aanschuiven', { token: gast.plek.token }], ['rekening', { sleutel: gast.sleutel }]]) {
      const uit = await dinerKoppen(pad, body, { Authorization: authorization });
      assert.equal(uit.status, 401, pad + ': aangeboden credential wordt getoetst');
      assert.equal(uit.body.sleutel, undefined); assert.equal(uit.body.rekening, undefined);
    }
  }
  const na = await postKaal('/api/supplier/horeca/rekening', { rekeningId: gast.rekeningId }, ZAAK);
  assert.deepEqual(na.body.rekening.deelnemers, voor.body.rekening.deelnemers);
  assert.equal((await dinerKoppen('rekening', { sleutel: gast.sleutel }, { Cookie: 'rtg_hand=links' })).status, 200,
    'een voorkeurcookie is geen accountcredential');
});

test('Diner-accountloos: twee anonieme gasten betalen één geselecteerde regel eenmaal en QR-rotatie sluit betaalreplay', async () => {
  const a = await dinerAnoniem(), b = await dinerAnoniem(a.plek), gasten = [a, b];
  assert.equal(a.rekeningId, b.rekeningId); assert.notEqual(a.sleutel, b.sleutel);
  await dinerRegel(a); await dinerRegel(a);
  const voor = await dinerRekening(a), regelId = voor.regels[0].id;
  const bonnen = [await dinerBon(a), await dinerBon(b)];
  const opdrachten = gasten.map((gast, i) => ({ sleutel: gast.sleutel, wijze: 'bon', regelId,
    idem: 'anoniem-regel-' + i }));
  const koppen = gasten.map((_, i) => ({ 'Idempotency-Key': 'anoniem-transport-' + i }));
  const antwoorden = await Promise.all(gasten.map((_, i) => dinerKoppen('betaal', opdrachten[i], koppen[i])));
  assert.deepEqual(antwoorden.map(r => r.status).sort(), [200, 409]);
  const winnaar = antwoorden.findIndex(r => r.status === 200), tweede = 1 - winnaar;
  const nog = await dinerKoppen('betaal', opdrachten[tweede], koppen[tweede]);
  assert.equal(nog.status, 409); assert.equal(nog.body.openstaand, 1000);
  const her = await dinerKoppen('betaal', opdrachten[winnaar], koppen[winnaar]);
  assert.equal(her.status, 200); assert.equal(her.body.herhaald, true);
  const rekening = await dinerRekening(a);
  assert.deepEqual(rekening.betaald.map(x => x.centen), [1000]);
  assert.equal(rekening.totalen.betaald + rekening.openstaand, rekening.totalen.teBetalen);
  assert.equal((await dinerBonbeeld(gasten[winnaar], bonnen[winnaar])).saldo, 1000);
  assert.equal((await dinerBonbeeld(gasten[tweede], bonnen[tweede])).saldo, 2000);

  const band = await postKaal('/api/supplier/horeca/club/band', {
    nummer: 'accountloos-band-' + tafelTeller, bedrag: 20
  }, ZAAK);
  assert.equal(band.status, 200); assert.ok(band.body.band.bonCode);
  const geenBand = await dinerPost(gasten[tweede], 'band', { bonCode: band.body.band.bonCode });
  assert.equal(geenBand.status, 403); assert.equal(geenBand.body.saldo, undefined);
  const rest = await dinerPost(gasten[tweede], 'betaal', { wijze: 'bon', regelId: voor.regels[1].id,
    idem: 'anoniem-rest' });
  assert.equal(rest.status, 200, 'weigeren van een band laat de eerder gekoppelde gewone bon intact');
  assert.equal(rest.body.gesloten, true);
  assert.equal((await dinerBonbeeld(gasten[tweede], bonnen[tweede])).saldo, 1000);
  assert.equal((await dinerKoppen('betaal', opdrachten[winnaar], koppen[winnaar])).status, 200,
    'een betaald-bewijs is bereikbaar zolang de exacte QR geldig is');
  const rotatie = await postKaal('/api/supplier/horeca/gast/qr', {
    tafel: a.plek.tafel, vernieuw: true
  }, ZAAK);
  assert.equal(rotatie.status, 200);
  const naRotatie = await dinerKoppen('betaal', opdrachten[winnaar], koppen[winnaar]);
  assert.equal(naRotatie.status, 401); assert.equal(naRotatie.body.betaald, undefined);
  assert.equal(naRotatie.body.rekening, undefined); assert.equal(naRotatie.body.bonSaldo, undefined);
});
