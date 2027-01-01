/* BankingOS over HTTP: de hele keten van twee lijsten tot factuur en creditnota, met een
   tweede instelling ernaast die er niets van mag zien (BANKINGOS.md). Alles synthetisch. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { camt, bestand } = require('./lib/bankbestanden');
const { stopHard } = require('./helper');
const opzet = require('./lib/bankingos'), { VOORWAARDEN, nulmeting } = opzet;
let f, a, b, id, projectId, ref, factuur;
const rij = (r, centen) => ({ ref: r, centen, valuta: 'EUR', datum: '2027-01-10' });
const office = (pad = '', body) => f.api('/api/office/bankingos' + pad, body, f.eigenaar);
const stand = async () => (await a.beeld()).find(o => o.id === id).stand;
test.before(async () => { f = await opzet(); a = await f.instelling('O-HANDELSBANK', 'Synthetische Handelsbank'); b = await f.instelling('O-SPAARBANK', 'Synthetische Spaarbank'); });
test.after(async () => { if (f) await f.sluit(stopHard); });

test('RTG biedt aan, de instelling tekent; zonder kantoor of organisatie gebeurt er niets', async () => {
  assert.equal((await f.api('/api/office/bankingos/voorstel', { werkruimte: a.code, voorwaarden: VOORWAARDEN })).status, 401);
  assert.equal((await office('/voorstel', { werkruimte: 'BESTAATNIET', voorwaarden: VOORWAARDEN })).status, 409);
  assert.equal((await office('/voorstel', { werkruimte: a.code, voorwaarden: { ...VOORWAARDEN, bps: null } })).status, 400);
  const r = await office('/voorstel', { werkruimte: a.code, voorwaarden: VOORWAARDEN }); assert.equal(r.status, 200, JSON.stringify(r.body)); id = r.body.id;
  const nog = await office('/voorstel', { werkruimte: a.code, voorwaarden: { ...VOORWAARDEN } });
  assert.equal(nog.body.id, id, 'hetzelfde voorstel legt er één neer');
  const o = (await a.beeld())[0]; assert.equal(o.getekend, false);
  assert.equal((await a.doe('aanvaard', a.meter, { overeenkomstId: id, hash: o.hash, akkoord: true })).status, 403, 'tekenen vraagt goedkeuringsrecht');
  assert.equal((await a.doe('aanvaard', a.beheer, { overeenkomstId: id, hash: o.hash, akkoord: true })).status, 403, 'niet met het gedeelde token');
  await a.goed('aanvaard', a.directie, { overeenkomstId: id, hash: o.hash, akkoord: true });
  assert.equal((await a.beeld())[0].getekend, true);
});
test('van twee lijsten naar een gecontroleerde besparing, met drie mensen', async () => {
  projectId = (await a.goed('project', a.meter, { overeenkomstId: id, naam: 'Afstemming', onderdeel: 'Operatie', van: '2027-01', tot: '2028-12', besparing: 'terugkerend', volumeBron: 'afstemming' })).projectId;
  const p = { overeenkomstId: id, projectId };
  await a.goed('nulmeting', a.meter, { ...p, nulmeting: nulmeting(12000000) });
  assert.equal((await a.doe('nulmeting-besluit', a.directie, { ...p, nulmeting: 1, akkoord: true })).status, 200);
  const af = await a.goed('afstemming', a.meter, { ...p, maand: '2027-01', bronIntern: 'grootboek', bronExtern: 'afschrift', intern: [rij('A', 100), rij('B', 200)], extern: [rij('A', 100), rij('B', 250)] });
  assert.equal(af.aantal.verschillen, 1);
  await a.goed('afstemming-besluit', a.controleur, { ...p, afstemmingId: af.afstemmingId, verschilId: 'v1', reden: 'Kosten van de externe bank, apart geboekt' });
  const meting = { van: '2027-01', tot: '2027-01', werkelijk: [{ post: 'pakket', centen: 200000, bron: 'Factuur 2027-001' }], kwaliteit: { fout: 1 },
    aftrek: [{ soort: 'implementatie', centen: 133333, omschrijving: 'Inrichting', bron: 'Uren januari' }] };
  const vraag = { ...p, meting, idem: crypto.randomUUID(), versie: (await a.beeld())[0].versie };
  const [x, y] = [await a.doe('periode', a.meter, vraag), await a.doe('periode', a.meter, vraag)];
  assert.equal(x.status, 200, JSON.stringify(x.body)); assert.deepEqual(y.body, x.body, 'dezelfde sleutel, hetzelfde antwoord');
  assert.equal((await a.beeld())[0].projecten[projectId].perioden.length, 1);
  assert.equal(x.body.uitkomst.nettoCenten, 1000000 - 200000 - 133333);
  ref = { ...p, periodeId: x.body.periodeId };
  assert.equal((await a.doe('controle', a.meter, { ...ref, akkoord: true, reden: 'x' })).status, 409);
  await a.goed('controle', a.controleur, { ...ref, akkoord: true, reden: 'Stukken naast het grootboek gelegd' });
  assert.equal((await stand()).verschilCenten, 0, 'gecontroleerd is nog niet goedgekeurd');
  assert.equal((await a.doe('besluit', a.controleur, { ...ref, akkoord: true })).status, 403);
  await a.goed('besluit', a.directie, { ...ref, akkoord: true });
  assert.equal((await stand()).verschilCenten, 100000);
});
test('afrekenen maakt één factuur met precies het recht, ook bij twee keer tegelijk', async () => {
  const v = { werkruimte: a.code, id, gezienCenten: 100000 };
  assert.equal((await f.api('/api/office/bankingos/afrekenen', v)).status, 401);
  assert.equal((await office('/afrekenen', { ...v, gezienCenten: 99999 })).status, 409);
  const r = await Promise.all([office('/afrekenen', v), office('/afrekenen', { ...v, poging: 2 })]);
  assert.equal(r.filter(x => x.body.geboekt).length, 1, JSON.stringify(r.map(x => x.body)));
  const s = await stand(); assert.equal(s.facturen.length, 1); factuur = s.facturen[0];
  assert.deepEqual([factuur.exclCenten, factuur.btwCenten, factuur.totaalCenten], [100000, 21000, 121000]);
  assert.equal(s.verschilCenten, 0); assert.equal(s.voordeelBankCenten, 566667);
});
test('het kantoor ziet bedragen en standen, en niets van de administratie van de bank', async () => {
  const r = await office(); assert.equal(r.status, 200); const t = JSON.stringify(r.body);
  assert.equal(r.body.overeenkomsten[0].stand.nettoGoedgekeurdCenten, 666667);
  for (const geheim of ['Jaarrekening 2026', 'Factuur 2027-001', 'Mila Meter', 'kp 410', 'grootboek', 'lidToken']) assert.equal(t.includes(geheim), false, geheim + ' lekt');
});
test('een tweede instelling kan er langs geen enkele weg bij', async () => {
  assert.deepEqual(await b.beeld(), []);
  for (const wie of [b.directie, { ...b.directie, werkruimte: a.code }]) {
    assert.notEqual((await f.api('/api/bedrijf/bankingos/uitvoer', { ...wie, overeenkomstId: id })).status, 200);
    assert.notEqual((await f.api('/api/bedrijf/bankingos/doe', { ...wie, soort: 'betwist', ...ref, centen: 1, reden: 'x', versie: 1, idem: crypto.randomUUID() })).status, 200);
  }
  assert.equal((await office('/afrekenen', { werkruimte: b.code, id, gezienCenten: 0 })).status, 404);
  const extern = await a.lid('Externe', ['directie'], { extern: true });
  const r = await f.api('/api/bedrijf/bankingos/beeld', extern); if (r.status === 200) assert.fail('een externe ziet de besparingen');
  assert.equal((await f.api('/api/bedrijf/bankingos/beeld', a.beheer)).status, 403);
});
test('de uitvoer is zonder RTG na te rekenen en het journaal sluit', async () => {
  const u = (await f.ok('/api/bedrijf/bankingos/uitvoer', { ...a.meter, overeenkomstId: id })).uitvoer;
  assert.equal(u.journaalSluit, true);
  const p = u.overeenkomst.projecten[projectId], q = p.perioden[0], n = p.nulmetingen[0];
  const netto = Math.round(n.posten[0].centen / 12) - q.meting.werkelijk[0].centen - q.meting.aftrek[0].centen;
  assert.equal(netto, q.besluit.centen); assert.equal(Math.floor(netto * u.overeenkomst.voorwaarden.bps / 10000), u.stand.gefactureerdCenten);
  const c = await f.api('/api/bedrijf/bankingos/uitvoer', { ...a.meter, overeenkomstId: id, vorm: 'csv' });
  assert.match(c.body.tekst, /Factuur 2027-001/); assert.match(c.body.tekst, /NETTO/);
});
test('een terecht geschil wordt een creditnota op dezelfde factuur, en alles overleeft een herstart', async () => {
  await a.goed('betwist', a.meter, { ...ref, centen: 300000, reden: 'Onderhoud is doorgeschoven' });
  assert.equal((await stand()).verschilCenten, 0, 'een lopend geschil crediteert nog niet');
  await a.goed('geschil-besluit', a.directie, { ...ref, centen: 400000, reden: 'Deel van de besparing vervalt' });
  assert.equal((await stand()).verschilCenten, -40000);
  const r = await office('/afrekenen', { werkruimte: a.code, id, gezienCenten: -40000 });
  assert.equal(r.body.soort, 'creditnota', JSON.stringify(r.body));
  const voor = await stand(); assert.equal(voor.gefactureerdCenten, 60000); assert.equal(voor.verschilCenten, 0);
  const c = voor.facturen.find(x => x.soort === 'creditnota');
  assert.equal(c.creditVan, factuur.nummer); assert.deepEqual([c.exclCenten, c.btwCenten], [-40000, -8400]);
  await f.herstart(); assert.deepEqual(await stand(), voor);
});
test('de factuur en de creditnota als pdf: RTG is de verkoper, en alleen de twee partijen kunnen erbij', async () => {
  const haal = async (pad, body, token) => { const r = await fetch(f.base + pad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, soort: r.headers.get('content-type'), tekst: Buffer.from(await r.arrayBuffer()).toString('latin1') }; };
  const credit = (await stand()).facturen.find(x => x.soort === 'creditnota'), k = { werkruimte: a.code, id };
  const een = await haal('/api/bedrijf/bankingos/factuur', { ...a.meter, overeenkomstId: id, factuurId: factuur.id });
  assert.equal(een.status, 200); assert.match(een.soort, /pdf/);
  const koper = VOORWAARDEN.koper;
  for (const t of ['Factuur BankingOS, gemeten tot en met 2027-01', factuur.nummer, 'KvK 82273510', 'NL002291440B89', koper.naam, koper.adres, koper.btwNummer, 'Betalen op IBAN']) assert.ok(een.tekst.includes(t), t);
  assert.ok(!/bemiddelaar|via RTG|RTG-platform/.test(een.tekst), 'RTG bemiddelt hier niet');
  const twee = await haal('/api/office/bankingos/factuur', { ...k, factuurId: credit.id }, f.eigenaar);
  for (const t of ['Creditnota BankingOS', 'correctie op ' + factuur.nummer, koper.btwNummer, 'RTG betaalt dit bedrag aan u terug']) assert.ok(twee.tekst.includes(t), t);
  assert.equal((await haal('/api/office/bankingos/factuur', { ...k, factuurId: credit.id })).status, 401);
  for (const fout of [{ ...k, factuurId: 'bestaat-niet' }, { werkruimte: b.code, id, factuurId: factuur.id }, { werkruimte: '__proto__', id, factuurId: factuur.id }])
    assert.equal((await haal('/api/office/bankingos/factuur', fout, f.eigenaar)).status, 404);
  assert.notEqual((await haal('/api/bedrijf/bankingos/factuur', { ...b.meter, overeenkomstId: id, factuurId: factuur.id })).status, 200);
});
test('er is geen tweede factuur in dezelfde maand, en opzeggen laat het vastgestelde staan', async () => {
  const p = { overeenkomstId: id, projectId };
  await a.goed('afstemming', a.meter, { ...p, maand: '2027-02', bronIntern: 'grootboek', bronExtern: 'afschrift',
    intern: { bestand: bestand(camt({ versie: '08', regels: [{ ref: 'C', c: 1, dag: '2027-02-03' }] }), 'eigen.xml') }, extern: { bestand: bestand(camt({ regels: [{ ref: 'C', c: 1, dag: '2027-02-03' }] }), 'bank.xml') } });
  const gelezen = Object.values((await a.beeld())[0].projecten).flatMap(x => x.afstemmingen).find(x => x.maand === '2027-02').bestanden;
  assert.equal(gelezen.extern.vorm, 'camt.053.001.02'); assert.match(gelezen.extern.sha256, /^[0-9a-f]{64}$/); assert.doesNotMatch(JSON.stringify(gelezen), /Tegenpartij/);
  const zelfde = { bestand: bestand(camt({ regels: [{ ref: 'D', c: 1, dag: '2027-03-03' }] })) };
  assert.match((await a.doe('afstemming', a.meter, { ...p, maand: '2027-03', bronIntern: 'g', bronExtern: 'a', intern: zelfde, extern: zelfde })).body.error, /hetzelfde bestand/);
  const q = await a.goed('periode', a.meter, { ...p, meting: { van: '2027-02', tot: '2027-02', werkelijk: [{ post: 'pakket', centen: 0, bron: 'Opzegging pakket' }], aftrek: [], kwaliteit: { fout: 1 } } });
  await a.goed('controle', a.controleur, { ...p, periodeId: q.periodeId, akkoord: true, reden: 'gezien' });
  await a.goed('besluit', a.directie, { ...p, periodeId: q.periodeId, akkoord: true });
  const s = await stand(); assert.equal(s.verschilCenten, 150000);
  assert.match((await office('/afrekenen', { werkruimte: a.code, id, gezienCenten: 150000 })).body.error, /vaker is niet afgesproken/);
  await a.goed('beeindig', a.directie, { overeenkomstId: id, einde: '2027-02', reden: 'Overstap naar een andere leverancier' });
  await f.herstart('2027-07-02T10:00:00.000Z');
  assert.equal((await office('/afrekenen', { werkruimte: a.code, id, gezienCenten: 150000 })).body.geboekt, true);
  /* De lidsessie is na zo'n sprong verlopen; het kantoor leest dezelfde facturen. */
  assert.equal((await office()).body.overeenkomsten[0].stand.gefactureerdCenten, 210000);
});
