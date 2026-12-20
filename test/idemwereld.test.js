/* DE WERELD VAN DE IDEMPOTENTIEPROEF (TAKEN.md 4.30), los van een server.

   scripts/lib/idemwereld.js zet voor de idemproef een echte wereld klaar --
   rekening, saldo, pas, vaste betaling, twee klompjes -- zodat de geldroutes
   werk DOEN in plaats van 404 te geven. Een route die niets doet, kun je niet
   betrappen op een tweede keer doen.

   WAT HIER HET ZWAARST WEEGT, en dat zijn twee dingen die precies tegengesteld
   voelen maar hetzelfde bewaken:

     1. Een route waarvan de wereld het benodigde stuk NIET heeft opgeleverd,
        krijgt GEEN half lijf. Anders reist er een `id: null` mee en strandt de
        route op een andere plek dan zonder deze laag -- de meting verschuift dan
        zonder dat iemand het ziet.
     2. `soort` en `id` gaan NOOIT in het gedeelde lijf. `bank/pas/uitgeven`
        bedoelt met `soort` een paskaartsoort en `bank/rekening/open` een
        rekeningsoort; een gedeelde waarde zou drieduizend andere routes een
        ander lijf geven en alle registers in een keer laten schuiven.

   Draai los: node --test test/idemwereld.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { zetWereldKlaar, gedeeldLijf, geldLijf, voorzieningVoor } = require('../scripts/lib/idemwereld');
const wereld = require('../scripts/lib/idemwereld');
const { alleRoutes } = require('../scripts/lib/routes');

/* Een nepserver: elk pad geeft terug wat het echte huis teruggeeft, maar dan
   zonder huis. Alleen de vorm doet ertoe -- de echte ronde meet de rest. */
function nepPost(antwoorden, journaal) {
  return async (pad, lijf, tok) => {
    if (journaal) journaal.push({ pad, lijf, tok });
    const a = antwoorden[pad];
    return { status: 200, data: typeof a === 'function' ? a(lijf, tok) : (a || { ok: true }) };
  };
}
const VOLLEDIG = {
  '/api/bank/akkoord': (l, tok) => ({ rekening: { iban: tok === 'ander' ? 'NL00TWEE' : 'NL00EEN' } }),
  '/api/login': { token: 'ander' },
  '/api/pay/overzicht': (l, tok) => ({ codenaam: tok === 'ander' ? 'Gouden Ibis' : 'Amberen Vos' }),
  '/api/bank/rekening/open': { rekening: { iban: 'NL00SPAAR' } },
  '/api/bank/pas/uitgeven': { pas: { id: 'PAS1' } },
  '/api/bank/terugkerend/zet': { terugkerend: { id: 'TK1' } },
  '/api/pay/verzoek': (l, tok) => ({ verzoeken: [{ id: tok === 'ander' ? 'VZAANMIJ' : 'VZVANMIJ' }] }),
  '/api/pay/kascode': { code: 'ABC123' },
  '/api/pay/tikcode': { code: 'TIK999' },
  /* De locatie in het Lab-fonds, waar vier lijven een `locId` uit halen. Zonder
     deze rij levert de wereld `labLocId: undefined` en haalt `heel()` die vier
     er terecht weer uit -- dan telt de keten 33 in plaats van 37, en dat is de
     fixture die achterloopt en niet de code. */
  '/api/labfonds/locatie/maak': { locatie: { id: 'LOC1' } },
  '/api/state': { state: { invoices: [{ id: 'RTG-2026-0001', status: 'paid' }, { id: 'RTG-2026-0002', status: 'open' }] } }
};

test('de keten levert alle stukken op die de geldroutes nodig hebben', async () => {
  const { wereld, extra, perRoute } = await zetWereldKlaar({
    post: nepPost(VOLLEDIG), tokens: { member: 'lid', office: 'kantoor' } });
  assert.equal(wereld.iban, 'NL00EEN');
  assert.equal(wereld.iban2, 'NL00TWEE', 'het tweede lid heeft een eigen rekening');
  assert.equal(wereld.spaarIban, 'NL00SPAAR');
  assert.equal(wereld.pasId, 'PAS1');
  assert.equal(wereld.terugkerendId, 'TK1');
  /* EN MET OPZET GEEN TIKCODE: die leeft vijf minuten en hoort dus in een
     voorziening, niet in een wereld die eenmalig aan het begin wordt opgezet. De
     volgende toets meet dat. */
  assert.equal(wereld.tikcode, undefined, 'de wereld draagt geen tikcode meer');
  assert.equal(wereld.factuurId, 'RTG-2026-0002', 'de OPENSTAANDE factuur, niet de eerste de beste');
  /* TWEEENTWINTIG, en de laatste twee staan er apart bij. Een kale telling laat
     een RUILING door: wie een lijf weghaalt en een ander toevoegt, houdt het
     getal gelijk. De twee kantoorroutes zijn erbij gekomen om de effect-as van
     `npm run kantoormacht` uit zijn blindheid te halen -- die was blind voor
     twaalf van de veertien zware kantoorroutes omdat de proef ze niet aan het
     werk kreeg, en bij deze twee kwam dat door een WOORD en niet door een deur
     (`soort` betekent bij een pas iets anders dan bij een rekening). */
  /* EENENDERTIG, en dit getal draagt twee waarschuwingen tegelijk.

     GETELD EN NIET OPGETELD. Drie takken breidden deze lijst onafhankelijk uit: de
     ledenkant met twee zware kantoorroutes (zie hierboven) en PR #242 met zes. De
     vereniging is 25 + 6 = 31 en niet 25 + 29, want #242 vertrok van dezelfde
     zaakkant die de vorige bundel al had opgenomen -- wie de getallen van de takken
     optelt, telt die overlap dubbel.

     EN HET IS BOVENDIEN EEN RUILING. PR #256 zette /api/office/bank/incasso erbij en
     haalde /api/pay/tik eruit -- die laatste hoort in een VOORZIENING, want zijn code
     leeft vijf minuten en een wereld die aan het begin van de ronde wordt opgezet
     levert hem verlopen af. Netto bleef 31 staan terwijl de verzameling veranderde,
     dus in deze bundel heeft de kale telling die wissel NIET gezien.

     Dat is precies waarom het getal de eis is en niet de versiering, en waarom het
     hem niet alleen kan: een dubbele sleutel in een objectliteraal verdwijnt STIL (de
     laatste wint), dus een te laag getal is het enige signaal dat er een lijf is
     overschreven -- maar tegen een gelijk blijvende ruiling is alleen de lijst
     hieronder bestand, plus de toets die vasthoudt dat de tik niet meer uit de wereld
     komt.

     ZEVENENDERTIG SINDS DE LABFONDSWERELD (14 september 2026). Er kwamen er zes
     bij en er ging er geen af: doneer en voorstel/maak aan BEIDE deuren (leden
     en gezin) plus de twee `stem`-lijven. Zes ledenroutes van het labfonds
     stonden op main op `ongemeten (404)` omdat er geen locatie in de wereld
     was; dat gat is hiermee dicht en `mutatiesZonderEnigeAs` daalde van 2789
     naar 2783. */
  /* ACHTENDERTIG SINDS DE KNELPUNTMOTOR (11 oktober 2026). Geen geldroute maar een
     leesroute die op de LEZEN-lijst van het stuur kwam: zonder doel weigert hij
     met 400 en heette hij `ongemeten`, en dan zou kern/stuur/gevolg.js zeggen dat
     niemand weet wat hij aanraakt. Er ging er geen af. */
  /* NEGENENDERTIG SINDS DE ALIASNAAM (17 december 2026). /api/supplier/rtmail/alias
     kreeg een eigen naam, omdat het plausibele lijf een adres vroeg dat al van
     een team was: drie keer 400, en dan meet de proef de wereld en niet de
     route. Er ging er geen af; de lijst in de toets over de lege wereld
     hieronder noemt hem bij naam. */
  assert.equal(Object.keys(perRoute).length, 39, 'negenendertig routes krijgen een eigen lijf');
  for (const pad of ['/api/office/bank/rekening/open', '/api/office/bank/rekening/rood']) {
    assert.ok(perRoute[pad], 'de zware kantoorroute ' + pad + ' hoort een eigen lijf te krijgen');
  }
  /* DE GOUDEN WEG (MACHINE.md par. 5a). Zonder `tot` weigert de incassoronde met 400
     ("Er staat geen enkele vaste betaling aan de beurt") en blijft de as `gevolg` van
     kern/kantoor/geldketen.js op onbekend staan -- dan is de keten niet rond. */
  assert.ok(perRoute['/api/office/bank/incasso'], 'de incassoronde hoort een grens mee te krijgen');
  assert.ok(Number.isFinite(perRoute['/api/office/bank/incasso'].tot),
    '`tot` is een tijdstip en geen belofte: ' + JSON.stringify(perRoute['/api/office/bank/incasso']));
  assert.deepEqual(extra, { iban: 'NL00EEN', aan: 'Gouden Ibis', codenaam: 'Gouden Ibis',
    naarCodenaam: 'Gouden Ibis', code: 'ABC123' });
});

test('de tikcode komt van de ANDER en uit een VOORZIENING, niet uit de wereld', () => {
  /* TWEE BEWERINGEN IN EEN TOETS, en ze horen bij elkaar.

     1. De code moet van het TWEEDE lid komen: `pay/tik` betaalt naar de eigenaar van
        de code, dus met een eigen tikcode weigert de kern terecht ("Dit is je eigen
        tik") en met de KASCODE (een andere codesoort) volgt een 404.
     2. Hij mag NIET uit de wereld komen. Een tikcode leeft vijf minuten (KASCODE_MS)
        en de wereld wordt eenmalig aan het begin van een ronde van tientallen minuten
        opgezet -- gemeten op 14 september 2026 gaf /api/pay/tik dan drie keer 404
        "Deze tik is niet (meer) geldig". De voorziening draait NA de
        pasladder-ijkoproep en is dus per definitie vers.

     De eerste bewering stond hier al en verhuist mee naar het nieuwe adres; de tweede
     is de reparatie. Zet de tikcode terug in zetWereldKlaar() en deze toets zakt op de
     eerste assertie. */
  const journaal = [];
  const nep = nepPost(VOLLEDIG, journaal);
  return zetWereldKlaar({ post: nep, tokens: { member: 'lid', office: 'kantoor' } }).then(async ({ wereld, perRoute }) => {
    assert.equal(journaal.some(x => x.pad === '/api/pay/tikcode'), false,
      'de WERELD haalt geen tikcode meer: die verloopt voordat de meetlus er is');
    assert.equal(perRoute['/api/pay/tik'], undefined,
      'en geldLijf() draagt hem dus ook niet meer -- anders zijn er twee mechanismen');

    const voorziening = voorzieningVoor('/api/pay/tik');
    assert.equal(typeof voorziening, 'function', 'de tik hoort een voorziening te hebben');
    const eigen = [];
    const lijf = await voorziening({ post: nepPost(VOLLEDIG, eigen), w: wereld });
    const tik = eigen.find(x => x.pad === '/api/pay/tikcode');
    assert.ok(tik, 'de voorziening haalt een verse tikcode');
    assert.equal(tik.tok, 'ander', 'en wel bij het tweede lid');
    assert.equal(lijf.code, 'TIK999');
    assert.notEqual(lijf.code, 'ABC123', 'niet de kascode');
    assert.equal(lijf.centen, 100);
  });
});

test('zonder tweede lid weigert de tik-voorziening met een reden', async () => {
  /* Een voorziening die stil `undefined` teruggeeft, laat de route meten met een half
     lijf en dat leest daarna als een routefout. `fout` is hier de juiste uitkomst. */
  const uit = await voorzieningVoor('/api/pay/tik')({ post: nepPost(VOLLEDIG), w: {} });
  assert.match(String(uit.fout || ''), /tweede lid/);
});

test('TWEE klompjes, want betalen en intrekken vragen tegengestelde kanten', () => {
  /* Je kunt geen verzoek intrekken dat je zelf moet betalen. Met een klompje
     bleef de andere route op 404 staan -- gemeten, dat was de eerste vorm. */
  const p = geldLijf({ cn2: 'X', verzoekAanMij: 'A', verzoekVanMij: 'B' });
  assert.deepEqual(p['/api/pay/verzoek/betaal'], { id: 'A' });
  assert.deepEqual(p['/api/pay/verzoek/intrek'], { id: 'B' });
});

test('DE HALVE-LIJF-REGEL: een route zonder zijn stuk krijgt niets in plaats van null', () => {
  /* Dit is de belangrijkste van dit stel. Zou `pas/betaal` een lijf met
     `id: null` krijgen, dan strandt hij op "de pas bestaat niet" in plaats van
     op wat er zonder deze laag zou gebeuren -- en dan meet de proef iets anders
     dan hij denkt te meten, zonder dat het ergens uitkomt. */
  const zonderPas = geldLijf({ iban: 'NL00EEN', iban2: 'NL00TWEE', cn2: 'X' });
  assert.equal(zonderPas['/api/bank/pas/betaal'], undefined, 'geen pas -> geen lijf');
  assert.equal(zonderPas['/api/bank/pas/sluit'], undefined);
  assert.ok(zonderPas['/api/bank/overboek'], 'maar wat er wel is, gaat gewoon door');
  assert.equal(zonderPas['/api/bank/spaardoel'], undefined, 'geen spaarrekening -> geen spaardoel');
});

test('`soort` en `id` blijven uit het GEDEELDE lijf', () => {
  /* Een gedeelde `soort` zou bank/rekening/open en bank/pas/uitgeven met elkaar
     verwarren en meteen drieduizend andere routes een ander lijf geven. Ze horen
     per route, en daar staan ze ook. */
  const g = gedeeldLijf({ iban: 'NL00EEN', cn2: 'X', code: 'C', pasId: 'PAS1', spaarIban: 'NL00SPAAR' });
  assert.equal(g.soort, undefined);
  assert.equal(g.id, undefined);
  assert.equal(g.pasId, undefined, 'ook niet onder een andere naam');
  const p = geldLijf({ iban: 'NL00EEN', spaarIban: 'NL00SPAAR', pasId: 'PAS1', iban2: 'NL00TWEE', cn2: 'X' });
  assert.equal(p['/api/bank/pas/uitgeven'].soort, 'debit', 'een paskaartsoort');
  assert.equal(p['/api/bank/rekening/open'].soort, 'spaar', 'en een rekeningsoort, allebei op hun eigen plek');
});

test('DE KREDIETROUTES WORDEN NIET OPENGEBROKEN', () => {
  /* Die geven 503 met "hiervoor is een vergunning nodig die nog niet is
     vastgelegd" -- een bewuste, eerlijke stop. Een proef die zijn eigen
     meetobject openbreekt om een getal te halen, meet niets meer. Ze horen
     ongemeten te blijven, en dus mag hier geen lijf voor ze staan. */
  const p = geldLijf({ iban: 'NL00EEN', iban2: 'NL00TWEE', spaarIban: 'NL00SPAAR', pasId: 'PAS1',
    terugkerendId: 'TK1', cn2: 'X', verzoekAanMij: 'A', verzoekVanMij: 'B' });
  for (const pad of ['/api/bank/krediet', '/api/bank/krediet/aanvraag', '/api/bank/krediet/aflossing']) {
    assert.equal(p[pad], undefined, pad + ' hoort niet in de lijst te staan');
  }
});

test('de bank gaat LIVE voor er iets anders gebeurt', async () => {
  /* In een verse database staat de leden-bank niet live, en dan geven 31
     bankroutes een 403 -- voor alle stappen hieronder. De volgorde is dus de
     inhoud, niet een detail. */
  const journaal = [];
  await zetWereldKlaar({ post: nepPost(VOLLEDIG, journaal), tokens: { member: 'lid', office: 'kantoor' } });
  assert.equal(journaal[0].pad, '/api/office/bank/leden');
  assert.deepEqual(journaal[0].lijf, { aan: true });
  assert.equal(journaal[0].tok, 'kantoor', 'en dat kan alleen het kantoor');
  const opStap = journaal.findIndex(x => x.pad === '/api/bank/storten');
  const opRekening = journaal.findIndex(x => x.pad === '/api/bank/pas/uitgeven');
  assert.ok(opStap > 0 && opRekening > opStap, 'eerst saldo, dan de pas erop');
});

test('een wereld die niets oplevert laat de proef meten als vanouds', async () => {
  /* Geen uitzondering, geen halve waarheid: geeft het huis niets terug, dan
     krijgt de proef geen verzonnen waarden. Wat overblijft is alleen wat NIETS
     uit de wereld nodig had -- `rekening/open` vraagt om een geldige
     rekeningsoort en verder niets, en die mag gewoon blijven staan.

     SINDS DE BUNDELRONDE VAN 13 SEPTEMBER STAAN ER ZES. Ze dragen allemaal een
     volledig constant lijf, zonder een enkel veld uit de wereld. Dat zij een
     lege wereld overleven is dus de regel en geen gat. `giftcard/sell` kwam mee
     uit PR #242; de vier jongste routes staan er met hun eigen bronuitleg naast
     in geldLijf(). */
  const { extra, perRoute } = await zetWereldKlaar({ post: async () => ({ status: 500, data: {} }),
    tokens: { member: 'lid', office: 'kantoor' } });
  assert.deepEqual(extra, {});
  /* ACHT SINDS DE LABFONDSWERELD. De twee `stem`-lijven dragen alleen `keuze`,
     en dat is met opzet een constante: het VOORSTEL-id komt uit een
     voorziening, want `beslis` sluit het voorstel en een gedeeld voorstel laat
     de volgende route een toestandscontrole meten. Een lijf dat niets uit de
     wereld leest, overleeft een lege wereld -- dat is hier de regel en geen
     gat, precies zoals bij de zes hierboven. */
  assert.deepEqual(Object.keys(perRoute).sort(), [
    '/api/bank/rekening/open',
    '/api/boardroom/betalingen/proef',
    /* Een constant doel en verder niets: hij overleeft een lege wereld. */
    '/api/knelpunt',
    '/api/labfonds/locatie/maak',
    '/api/labfonds/stem',
    '/api/pay/oplaad',
    '/api/rtf/labfonds/stem',
    '/api/supplier/giftcard/sell',
    /* Een constante naam en verder niets: hij overleeft een lege wereld. */
    '/api/supplier/rtmail/alias',
    '/api/wallet/voeg'
  ]);
});

test('de halve-lijf-regel kijkt ook IN lijsten en posten', () => {
  /* Een platte controle liet `aan: [null]` erdoor -- een lijst is immers geen
     null -- en dan reisde er alsnog een lege ontvanger mee. Gemeten toen de
     toets hierboven een route te veel vond. */
  const p = geldLijf({ iban: 'NL00EEN' });   // geen tweede lid, dus geen cn2 en geen iban2
  assert.equal(p['/api/pay/verzoek'], undefined, 'aan: [null] is geen geldig lijf');
  assert.equal(p['/api/bank/bulk'], undefined, 'en posten[].naarIban: null ook niet');
  assert.equal(p['/api/bank/salaris'], undefined);
});

/* ============================================================================
   WORDT ALLES WAT WORDT GEBOUWD OOK DOORGEGEVEN?

   Hierboven staat wat de wereld OPLEVERT; hieronder of het ook AANKOMT. Dat
   bleek een aparte vraag: `personeelToken` kwam gewoon klaar -- een leraar met
   een geldig token stond in de wereld -- maar werd nergens in een lijf gezet.
   Achttien schoolroutes gaven daardoor "Onbekende school of verkeerd
   personeel-token" terwijl het token bestond, en de melding NIET KLAARGEKOMEN
   zweeg, want het object was er wel.

   Dat is de stilste manier waarop deze proef onderrapporteert: geen fout, geen
   lege sleutel, geen melding. Alleen een kolom `ongemeten` die groter is dan hij
   hoeft te zijn -- en die kolom bepaalt in kern/isolatie/leesset.js wat er onder
   isolatie dichtgaat.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - `personeelToken` weer uit het schoollijf halen  -> A ZAKT (RAAK); dit is de
     bug waar deze toetsen voor zijn geschreven. DE EERSTE VERSIE VING HEM NIET:
     die nam aan dat elke sleutel op -Token een rol-token is en dus niet in een
     lijf hoeft, en `personeelToken` eindigt op -Token. De uitzondering hangt nu
     aan wat de code DOET (belandt hij in `tokens`?) en niet aan hoe hij heet.
   - `leerlingId` uit het schoollijf halen           -> A ZAKT (RAAK).
   - `tokens[genre] = ...` uit de genre-lus halen    -> B ZAKT (RAAK).
   - het voorvoegsel /api/lucht/ naar /api/luchthaven/ -> C ZAKT (RAAK).
   - `alleenRol` weghalen bij /api/overheid/ of /api/gemeente/ -> D ZAKT (RAAK).
   ========================================================================= */

const BRON = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'lib', 'idemwereld.js'), 'utf8');

/* De lijst VERWACHT staat in de bron en wordt niet geexporteerd; hem hier
   overtypen zou betekenen dat een nieuw voorwerp deze toets ontloopt. Hij wordt
   dus uit de bron gelezen, met de sleutelnaam als anker. */
function verwachteSleutels() {
  const blok = BRON.slice(BRON.indexOf('const VERWACHT = ['), BRON.indexOf('function gemist('));
  return [...blok.matchAll(/sleutel:\s*'([^']+)'/g)].map(m => m[1]);
}

/* Een wereld waarin ALLES is gelukt, zodat voorvoegselLijf() zijn volledige
   uitkomst geeft. De waarden zijn herkenbaar aan hun naam, zodat de toets kan
   zien WELKE sleutel waar terechtkwam. */
function volleWereld(sleutels) {
  const w = {};
  for (const k of sleutels) w[k] = 'X-' + k;
  /* De hulpsleutels die geen eigen VERWACHT-regel hebben maar wel voorwaarde
     zijn voor een lijf. Ze staan hier apart zodat zichtbaar blijft dat ze geen
     voorwerp zijn maar een bijproduct. */
  for (const k of ['gezinToken', 'schoolBeheerToken', 'beheerToken', 'lidToken', 'concern',
    'iban2', 'cn1', 'cn2', 'spaarIban', 'pasId', 'anderToken', 'rijkCode'])
    if (!w[k]) w[k] = 'X-' + k;
  return w;
}

test('A. elk gebouwd voorwerp wordt ook ergens doorgegeven', () => {
  const sleutels = verwachteSleutels();
  assert.ok(sleutels.length > 15, 'VERWACHT hoort gevuld te zijn; gelezen: ' + sleutels.length);

  const w = volleWereld(sleutels);
  const gebruikt = JSON.stringify([
    wereld.voorvoegselLijf(w),
    wereld.gedeeldLijf(w),
    wereld.geldLijf(w)
  ]);

  /* WELKE SLEUTELS ALS ROL MEEGAAN IN PLAATS VAN IN EEN LIJF. Die hoeven niet
     in een lijf te staan -- ze worden aan `tokens` toegevoegd en de proef kiest
     ze op rol. Maar de uitzondering moet SMAL zijn: hij geldt alleen voor
     sleutels die aantoonbaar in `tokens` belanden.

     DE EERSTE VERSIE VAN DEZE TOETS LIET HIER DE BUG DOOR waarvoor hij is
     geschreven. Hij nam aan dat elke sleutel op -Token een rol-token was, en
     `personeelToken` eindigt op -Token. Die sleutel gaat NIET naar `tokens`: hij
     hoort in een lijf, en dat is precies wat er ontbrak. Een uitzondering op een
     NAAM in plaats van op wat de code doet, is hoe een toets zijn eigen
     onderwerp mist. */
  const alsRol = new Set();
  for (const m of BRON.matchAll(/tokens\.(\w+)\s*=\s*w\.(\w+)/g)) alsRol.add(m[2]);
  /* En de lus die er meer in een keer zet: de sleutelnaam staat daar in de
     middelste kolom van de tabel waarover hij loopt. */
  const lus = BRON.slice(BRON.indexOf('for (const [genre, sleutel, naam] of ['));
  if (lus) for (const m of lus.slice(0, 600).matchAll(/'(\w+Token)'/g)) alsRol.add(m[1]);

  const ongebruikt = sleutels.filter(k => {
    if (gebruikt.includes('X-' + k)) return false;
    return !alsRol.has(k);
  });

  assert.deepEqual(ongebruikt, [],
    'deze voorwerpen worden gebouwd en nergens doorgegeven: ' + ongebruikt.join(', ') +
    ' -- dat is de stilste manier waarop deze proef onderrapporteert');
});

test('B. een voorvoegsel met een rol wijst naar een token dat de opbouw ook zet', () => {
  const sleutels = verwachteSleutels();
  const w = volleWereld(sleutels);
  const rollen = [...new Set(wereld.voorvoegselLijf(w).map(v => v.rol).filter(Boolean))];
  assert.ok(rollen.length >= 4, 'er horen rol-voorvoegsels te zijn; gevonden: ' + rollen.join(', '));

  for (const rol of rollen) {
    /* `member`, `office`, `supplier`, `boardroom` en de andere basisrollen komen
       uit scripts/lib/proefsleutels.js en worden niet door de wereld gezet. Wat
       deze toets bewaakt zijn de rollen die de WERELD aanmaakt. */
    if (['member', 'office', 'supplier', 'boardroom', 'techniek', 'werkplekbaas', 'scim'].includes(rol)) continue;
    const gezet = new RegExp("tokens\\." + rol + "\\s*=|tokens\\[genre\\]\\s*=|tokens\\['" + rol + "'\\]").test(BRON);
    assert.ok(gezet, 'de rol "' + rol + '" wordt als voorvoegsel doorgegeven maar nergens in ' +
      '`tokens` gezet; dan roept de proef die routes ZONDER token aan');
  }
});

test('C. elk voorvoegsel wijst naar routes die bestaan', () => {
  const sleutels = verwachteSleutels();
  const w = volleWereld(sleutels);
  const paden = alleRoutes().map(r => r.pad);
  const leeg = [];
  for (const v of wereld.voorvoegselLijf(w)) {
    const raak = paden.filter(p => p.startsWith(v.voorvoegsel)).length;
    if (!raak) leeg.push(v.voorvoegsel);
  }
  assert.deepEqual(leeg, [],
    'deze voorvoegsels raken geen enkele route: ' + leeg.join(', ') +
    ' -- een pad dat nergens heen wijst, meet niets en zegt dat niet');
});

test('D. een voorvoegsel dat een rol oplegt, doet dat niet aan twee publieken tegelijk', () => {
  /* DE INVARIANT DIE DEZE HELE RONDE OPLEVERDE. Een voorvoegsel mag de rol
     overnemen -- /api/overheid/ hoort bij het rijk, dus het rijkstoken hoort daar.
     Maar onder datzelfde voorvoegsel wonen 33 routes voor een BURGER, en die
     kregen dat token ook. Alle 33 antwoordden "Niet ingelogd als lid" en stonden
     in de kolom `ongemeten` om een reden die niets met de route te maken had.

     Dat is niet te zien aan de uitslag: een 401 ziet eruit als een route die nu
     eenmaal een andere sleutel wil. Het viel alleen op doordat /api/gemeente/
     dezelfde fout herhaalde en daarbij vijf routes van GEMETEN naar ONGEMETEN
     duwde -- een toevoeging die de meting verslechtert is het ergste wat hier kan
     gebeuren, want hij ziet er van buiten uit als vooruitgang.

     De regel: legt een voorvoegsel een rol op, dan moet hij of maar EEN soort
     actor bedienen, of met `alleenRol` zeggen welke. */
  const sleutels = verwachteSleutels();
  const w = volleWereld(sleutels);
  const routes = alleRoutes().filter(r => r.methode !== 'GET');

  /* De rol per route komt uit de proefuitslag: dat is dezelfde bron als waar de
     proef zelf zijn token op kiest. Ontbreekt hij, dan telt de route niet mee --
     over een route die nooit is aangeroepen valt hier niets te zeggen. */
  let rolVan = {};
  try {
    const proef = require('../IDEMPROEF.json').perRoute || {};
    for (const r of Object.values(proef)) if (r.rol) rolVan[r.pad] = r.rol;
  } catch (e) { rolVan = {}; }
  if (!Object.keys(rolVan).length) return;   // geen uitslag om op te steunen

  const gemengd = [];
  for (const v of wereld.voorvoegselLijf(w)) {
    if (!v.rol || v.alleenRol) continue;
    const rollen = new Set();
    for (const r of routes) if (r.pad.startsWith(v.voorvoegsel) && rolVan[r.pad]) rollen.add(rolVan[r.pad]);
    if (rollen.size > 1) gemengd.push(v.voorvoegsel + ' bedient ' + [...rollen].join(' en '));
  }
  assert.deepEqual(gemengd, [],
    'deze voorvoegsels leggen een rol op aan meer dan een soort actor: ' + gemengd.join('; ') +
    ' -- zet er `alleenRol` bij, anders krijgt het verkeerde publiek het verkeerde token');
});
