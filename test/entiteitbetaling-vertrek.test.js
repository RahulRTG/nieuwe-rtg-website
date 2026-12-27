/* BETALEN VAN DE REKENING VAN IEMAND DIE WEG IS (bedrijf/entiteitkoppeling.js,
   bedrijf/entiteitbetaling.js, routes/concern/werkruimte.js), langs de echte deuren.

   Een werkruimte kan betalen vanaf de RTG-rekening van de entiteit waar zij aan
   hangt. Tot 22 december 2026 keek niemand of de eigenaar van die entiteit er nog
   werkte. Eva hing de werkruimte aan haar bv en ging uit dienst; daarna koos Dan,
   die bleef, "betalen vanaf de entiteit" en betaalde van HAAR rekening. Losmaken
   kon zij niet, want zij kwam niet meer binnen; en verwijderde zij haar entiteit,
   dan liepen de betalingen door en was zij haar eigen rekening kwijt.

   Wat hieronder telt is het SALDO van de entiteit, niet alleen het antwoord:

   1. alleen de eigenaar van de entiteit kiest ervoor; van de keuze af mag ieder die
      de betaalwijze mag zetten, en haar IBAN staat alleen bij haar;
   2. gaat zij uit dienst, dan gaat er niets meer van haar rekening;
   3. zij maakt de werkruimte zelf los, van buiten; wie daarna een andere entiteit
      koppelt, betaalt daar pas van als hij dat zelf kiest;
   4. een entiteit met een rekening of een werkruimte gaat niet weg, en het antwoord
      zegt wat er eerst moet gebeuren;
   5. laat een ander haar later weer toe, of krijgt zij haar rol terug, dan geldt haar
      keuze niet vanzelf weer: zij kiest opnieuw. Wie steeds bleef, merkt daar niets van.
      Hangt zij de werkruimte zelf aan een andere entiteit en weer terug, dan ook;
   6. koos zij dat het bestuur meetekent, dan zegt de werkruimte na haar vertrek wie
      haar kan losmaken, en gaat die tekenwijze bij het losmaken mee weg.

   Een betaling die al liep toen zij vertrok, staat in
   test/entiteitbetaling-gestart.test.js.

   Draai los: node --test test/entiteitbetaling-vertrek.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const { wereld, kort } = require('./lib/entiteitgeld');

test('1. alleen de eigenaar van de entiteit kiest voor betalen van haar rekening, en alleen zij ziet haar IBAN', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, eva, dan, iban } = w;
  try {
    for (const [wie, ctx] of [['een ander directielid', dan.context], ['het beheer-token', f.beheer]]) {
      const nee = await w.kies('entiteit', ctx);
      assert.equal(nee.status, 403, wie + ': ' + kort(nee));
      assert.match(nee.body.error, /eigenaar van de entiteit/i, 'en het antwoord zegt wie het wel mag');
      /* Een 403 zonder `recht` logt het lid uit (apps/werk/kern.js), en dat hoort hier niet. */
      assert.equal(nee.body.recht, 'werkruimte');
      assert.equal(JSON.stringify(nee.body).includes(iban), false, 'de weigering noemt haar rekening niet');
    }
    assert.equal((await w.stand(dan.context)).wijze, 'extern', 'geen van die pogingen zette iets om');

    const ja = await w.kies('entiteit', eva.context);
    assert.deepEqual([ja.status, ja.body.wijze, ja.body.iban], [200, 'entiteit', iban], kort(ja));
    assert.equal((await w.stand(eva.context)).iban, iban);
    const bij = await w.lijst(dan.context);
    assert.equal(bij.betaalwijze.wijze, 'entiteit', 'Dan ziet wel hoe er betaald wordt');
    assert.equal(JSON.stringify(bij).includes(iban), false, 'maar niet van welk rekeningnummer');

    /* Zolang Eva er werkt, betaalt Dan van haar rekening: dat koos zij. */
    const id = await w.uitgave(120);
    assert.equal((await w.betaal(id)).status, 200);
    assert.equal(await w.saldo(), 40000 - 12000);

    /* Eraf mag ieder die de betaalwijze mag zetten; erop alleen zij. */
    const af = await w.kies('extern', dan.context);
    assert.deepEqual([af.status, af.body.wijze, af.body.gekozen], [200, 'extern', 'extern']);
    assert.equal((await w.kies('entiteit', dan.context)).status, 403, 'en hij zet hem er niet zelf weer op');
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    assert.equal((await w.kies('extern', f.beheer)).status, 200, 'ook het beheer-token zet hem uit');
    assert.equal((await w.stand(eva.context)).gekozen, 'extern');
  } finally { await f.sluit(); }
});

test('2. gaat de eigenaar uit dienst, dan gaat er niets meer van haar rekening, ook niet voor wat al rond was', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, eva, dan, iban } = w;
  try {
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    const klaar = await w.uitgave(200);
    await w.vertrekt(eva);
    assert.equal((await f.api('/api/bedrijf/uitgaven', eva.context)).status, 403, 'Eva komt de werkruimte niet meer in');

    const nee = await w.betaal(klaar);
    assert.equal(nee.status, 409, 'Dan betaalt niet meer van haar rekening: ' + kort(nee));
    assert.match(nee.body.error, /eigenaar van de gekoppelde entiteit/i, 'en leest waarom');
    assert.equal(await w.saldo(), 40000, 'er ging niets van de rekening van Eva');

    const stand = await w.stand(dan.context);
    assert.deepEqual([stand.wijze, stand.gekozen], ['extern', 'entiteit'], 'de keuze staat er nog, maar geldt niet');
    assert.match(stand.reden, /buiten RTG betaald/);
    assert.equal(JSON.stringify(stand).includes(iban), false);
    assert.equal((await w.kies('entiteit', dan.context)).status, 403, 'opnieuw kiezen helpt hem niet');
    assert.equal((await w.betaal(klaar)).status, 409);
    assert.equal(await w.saldo(), 40000);

    /* De werkruimte kan verder: buiten RTG betalen en dat noteren. */
    assert.equal((await f.api('/api/bedrijf/uitgave/betaald', { ...dan.context, id: klaar, kenmerk: 'BANK-77' })).status, 200);
  } finally { await f.sluit(); }
});

test('3. de eigenaar maakt haar entiteit zelf los, ook als zij de werkruimte niet meer in komt', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, v, eva, dan } = w;
  try {
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);
    assert.equal((await f.api('/api/bedrijf/werkruimte/zaakafdelingen', { ...eva.context, stand: 'aan' })).status, 200);
    assert.equal((await w.lijst(dan.context)).zaakLeest.stand, 'aan');
    const klaar = await w.uitgave(200);
    await w.vertrekt(eva);
    assert.equal((await f.api('/api/bedrijf/werkruimte/entiteit', { ...eva.context, entiteitId: '' })).status, 403, 'langs de werkruimte kan zij niets losmaken');

    /* Zij ziet van buiten welke werkruimte er nog aan hangt. */
    const beeld = await w.goed('/api/concern/rekening', { entiteit: w.E }, v.token);
    assert.deepEqual(beeld.werkruimtes, [{ code: w.W, naam: 'Ondernemerswerk' }]);

    /* Alleen haar eigen entiteit, en alleen een werkruimte die er nu aan hangt. Een
       vreemde krijgt hetzelfde antwoord als bij een entiteit die niet bestaat. */
    assert.equal((await w.los()).status, 401, 'zonder account');
    const vreemd = await w.los(w.danToken), bestaatNiet = await w.los(v.token, { entiteit: 'ent_bestaatniet' });
    assert.equal(vreemd.status, 404);
    assert.deepEqual(vreemd.body, bestaatNiet.body);
    const ander = await f.maakRuimte('Een heel ander bedrijf');
    const mis = await w.los(v.token, { werkruimte: ander.werkruimte }), leeg = await w.los(v.token, { werkruimte: '' });
    assert.deepEqual([mis.status, leeg.status], [404, 404], 'een werkruimte die er niet aan hangt');
    assert.equal((await w.lijst(dan.context)).tekenwijze.gekoppeld, true, 'tot hier is er niets losgemaakt');

    const los = await w.los(v.token);
    assert.equal(los.status, 200, kort(los));
    assert.deepEqual((await w.goed('/api/concern/rekening', { entiteit: w.E }, v.token)).werkruimtes, []);
    const na = await w.lijst(dan.context);
    assert.deepEqual([na.tekenwijze.gekoppeld, na.betaalwijze.gekozen, na.zaakLeest.stand], [false, 'extern', 'uit'],
      'de koppeling, de betaalwijze en het meelezen zijn alle drie weg');
    assert.equal((await w.betaal(klaar)).status, 409);
    assert.equal(await w.saldo(), 40000);
    const regels = (await w.goed('/api/bedrijf/journaal', { ...f.beheer, wat: 'entiteit-los-van-buiten' })).regels;
    assert.equal(regels.length, 1, 'de werkruimte leest terug dat het gebeurde');
    assert.equal(regels[0].waarover, w.E);
    assert.equal((await w.los(v.token)).status, 404, 'een tweede keer valt er niets los te maken');

    /* Dan koppelt zijn EIGEN entiteit. De keuze van Eva gaat niet op zijn rekening over. */
    const D = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Dan BV', land: 'NL', rechtsvorm: 'bv' }, w.danToken)).entiteit.id;
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...dan.context, entiteitId: D }, w.danToken);
    assert.equal((await w.stand(dan.context)).gekozen, 'extern', 'wie een andere entiteit koppelt, kiest opnieuw');
  } finally { await f.sluit(); }
});

test('4. een entiteit met een rekening of een gekoppelde werkruimte gaat niet weg, en het antwoord zegt wat er eerst moet', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, v, eva } = w;
  try {
    const weg = (entiteit, token = v.token) => f.api('/api/concern/entiteit/verwijder', { entiteit, keer: crypto.randomUUID() }, token);
    const nee = await weg(w.E);
    assert.equal(nee.status, 409, 'met een rekening en een werkruimte: ' + kort(nee));
    assert.match(nee.body.error, /Ondernemerswerk/, 'het antwoord noemt de werkruimte');
    assert.match(nee.body.error, /los/, 'en dat zij eerst los moet');
    assert.match(nee.body.error, /rekening/, 'en de rekening');
    assert.equal(await w.saldo(), 40000, 'de eigenaar kan haar rekening nog openen');

    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...eva.context, entiteitId: '' }, v.token);
    const nog = await weg(w.E);
    assert.equal(nog.status, 409, 'de rekening staat er nog: ' + kort(nog));
    assert.match(nog.body.error, /rekening/);
    assert.doesNotMatch(nog.body.error, /Ondernemerswerk/);
    assert.equal(await w.saldo(), 40000);

    /* Een entiteit zonder rekening: eerst met een werkruimte eraan, dan zonder. */
    const T = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Tweede BV', land: 'NL', rechtsvorm: 'bv' }, v.token)).entiteit.id;
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...eva.context, entiteitId: T }, v.token);
    const vast = await weg(T);
    assert.equal(vast.status, 409, kort(vast));
    assert.match(vast.body.error, /Ondernemerswerk/);
    assert.doesNotMatch(vast.body.error, /rekening/);
    assert.equal((await w.los(v.token, { entiteit: T })).status, 200);
    assert.equal((await weg(T)).status, 200, 'zonder rekening en zonder werkruimte mag hij weg');
    assert.equal((await f.api('/api/concern/entiteit', { entiteit: T }, v.token)).status, 404);
  } finally { await f.sluit(); }
});

test('5. komt de eigenaar terug, dan betaalt de werkruimte pas weer van haar rekening als zij dat zelf opnieuw kiest', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, v, eva, dan, iban } = w;
  try {
    const rollen = (namen) => w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: eva.id, rollen: namen });
    const dicht = async (wat, id) => {
      const nee = await w.betaal(id), stand = await w.stand(dan.context);
      assert.equal(nee.status, 409, wat + ': ' + kort(nee));
      assert.match(nee.body.error, /moet \(opnieuw\) kiezen/, wat + ': het antwoord zegt wat er moet gebeuren');
      assert.deepEqual([stand.wijze, stand.gekozen], ['extern', 'entiteit'], wat);
      assert.equal(JSON.stringify([nee.body, stand]).includes(iban), false, wat);
    };
    assert.equal((await w.kies('entiteit', eva.context)).status, 200);

    /* Wie steeds bleef, merkt niets: dezelfde rol nog eens bewaard, een rol erbij, een
       einddatum erop, en nog eens "toelaten" voor wie er al is. */
    const net = await w.uitgave(10);
    await rollen(['directie']); await rollen(['directie', 'hr']); await rollen([{ id: 'directie', tot: '2999-12-31' }]);
    await w.goed('/api/bedrijf/lid/besluit', { ...f.beheer, lidId: eva.id, akkoord: true });
    assert.equal((await w.stand(eva.context)).iban, iban);
    /* En Dan ook niet: zijn eigen rol opnieuw bewaren laat zijn goedkeuring staan. */
    await w.goed('/api/bedrijf/lid/rollen', { ...f.beheer, lidId: dan.id, rollen: ['directie'] });
    assert.equal((await w.betaal(net)).status, 200);
    let over = 40000 - 1000;
    assert.equal(await w.saldo(), over);

    /* Haar rol gaat eraf en komt terug: niet door haar. */
    const een = await w.uitgave(20);
    await rollen(['hr']);
    assert.match((await w.betaal(een)).body.error, /geen beheerder van deze werkruimte/);
    await rollen(['directie']);
    await dicht('rol weg en terug', een);
    assert.equal((await w.kies('entiteit', dan.context)).status, 403, 'Dan kiest niet voor haar');
    assert.equal(await w.saldo(), over, 'er ging niets van haar rekening');
    assert.equal((await w.kies('entiteit', eva.context)).status, 200, 'zij kiest zelf opnieuw');
    assert.equal((await w.betaal(een)).status, 200); over -= 2000;

    /* Een gepland gat: de rol loopt vandaag nog, een volgende begint later. */
    const gat = (dagen) => new Date(Date.now() + dagen * 86400000).toISOString().slice(0, 10);
    await rollen([{ id: 'directie', tot: gat(0) }, { id: 'directie', van: gat(30) }]);
    const twee = await w.uitgave(30);
    assert.equal((await w.stand(dan.context)).wijze, 'entiteit', 'vandaag geldt de keuze nog');

    /* Uit dienst en weer toegelaten, terwijl zij zelf nergens aan te pas komt. */
    await rollen(['directie']);
    await w.vertrekt(eva);
    await w.goed('/api/bedrijf/lid/besluit', { ...f.beheer, lidId: eva.id, akkoord: true });
    assert.equal((await f.api('/api/bedrijf/uitgaven', eva.context)).status, 403, 'haar oude sleutel blijft ingetrokken');
    await dicht('uit dienst en weer toegelaten', twee);
    assert.equal(await w.saldo(), over, 'er ging niets van haar rekening');
    const regels = (await w.goed('/api/bedrijf/journaal', { ...f.beheer, wat: 'lid-teruggekeerd' })).regels;
    assert.deepEqual(regels.map((r) => r.waarover), [eva.id], 'de werkruimte leest terug dat zij is teruggehaald');

    /* Zij komt langs haar eigen account binnen, en kiest dan zelf. */
    const eigen = (await w.goed('/api/bedrijf/mijn', {}, v.token)).werkruimtes.find((x) => x.werkruimte === w.W);
    const terug = { werkruimte: w.W, lidToken: eigen.lidToken };
    assert.match((await w.stand(terug)).reden, /moet \(opnieuw\) kiezen/, 'ook zij leest waarom');
    assert.deepEqual([(await w.kies('entiteit', terug)).status, (await w.stand(terug)).iban], [200, iban]);
    assert.equal((await w.betaal(twee)).status, 200);
    assert.equal(await w.saldo(), over - 3000);

    /* Zij hangt de werkruimte aan een andere entiteit van zichzelf, en weer terug. */
    const T = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Tweede BV', land: 'NL', rechtsvorm: 'bv' }, v.token)).entiteit.id;
    for (const entiteitId of [T, w.E]) {
      await w.goed('/api/bedrijf/werkruimte/entiteit', { ...terug, entiteitId }, v.token);
      const stand = await w.stand(terug);
      assert.deepEqual([stand.wijze, stand.gekozen, stand.iban], ['extern', 'extern', undefined], 'omhangen is opnieuw kiezen, ook bij terugkeer');
    }
  } finally { await f.sluit(); }
});

test('6. koos de vertrokken eigenaar dat het bestuur meetekent, dan zegt de werkruimte wie haar losmaakt, en gaat die keuze mee weg', { timeout: 240000 }, async () => {
  const w = await wereld(), { f, v, eva, dan } = w;
  try {
    await w.goed('/api/bedrijf/werkruimte/tekenwijze', { ...eva.context, wijze: 'bestuur' }, v.token);
    assert.doesNotMatch((await w.lijst(dan.context)).tekenwijze.uitleg, /losmaken/, 'zolang zij er is, valt daar niets over te zeggen');
    await w.vertrekt(eva);
    const id = (await w.goed('/api/bedrijf/uitgave/maak', { ...w.fin.context, omschrijving: 'Drukwerk', begunstigde: 'Drukkerij BV', bedrag: 100, iban: 'NL91ABNA0417164300' })).uitgave.id;
    await f.api('/api/bedrijf/keur', { ...dan.context, soort: 'uitgave', id, recht: 'geld.goedkeuren' });
    assert.equal((await w.noteer(id, 'BANK-1')).status, 409, 'haar bestuur ontbreekt, dus niemand rondt af');
    const vast = await w.lijst(dan.context);
    assert.equal(vast.tekenwijze.wijze, 'bestuur', 'een vertrek maakt de afspraak niet vanzelf losser');
    for (const tekst of [vast.tekenwijze.uitleg, vast.entiteit.uitleg])
      assert.match(tekst, /Alleen die eigenaar kan de werkruimte losmaken, vanuit RTG Concern/, 'maar Dan leest wel wie dit oplost');
    assert.equal((await f.api('/api/bedrijf/werkruimte/entiteit', { ...dan.context, entiteitId: '' }, w.danToken)).status, 404, 'zelf kan hij het niet');

    assert.equal((await w.los(v.token)).status, 200);
    const na = (await w.lijst(dan.context)).tekenwijze;
    assert.deepEqual([na.wijze, na.gekoppeld], ['versmallen', false], 'haar tekenwijze ging mee weg');
    await w.goed('/api/bedrijf/keur', { ...dan.context, soort: 'uitgave', id, recht: 'geld.goedkeuren' });
    assert.equal((await w.noteer(id, 'BANK-1')).status, 200, 'en de uitgave kan worden afgerond');
    const D = (await w.goed('/api/concern/entiteit/nieuw', { naam: 'Dan BV', land: 'NL', rechtsvorm: 'bv' }, w.danToken)).entiteit.id;
    await w.goed('/api/bedrijf/werkruimte/entiteit', { ...dan.context, entiteitId: D }, w.danToken);
    assert.equal((await w.lijst(dan.context)).tekenwijze.wijze, 'versmallen', 'de entiteit van Dan begint zonder haar keuze');
  } finally { await f.sluit(); }
});
