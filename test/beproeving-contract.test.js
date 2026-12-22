'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { alleRoutes, haal, rolproefBudget, draaiRolcontrole, rolproefGeslaagd } = require('../scripts/beproeving');
const { VERHALEN } = require('../scripts/verhalen');

function rolwereld(afwijking) {
  const { FIXTURE_ROUTES } = require('../scripts/lib/rolproeffixtures');
  const routes = [...Array.from({ length: 451 }, (_, i) => ({
    methode: 'POST', pad: '/api/rolcontract/' + i, rol: 'member'
  })), ...FIXTURE_ROUTES];
  const tokens = { member: 'lid', supplier: 'zaak', office: 'kantoor' };
  const gezien = []; let saldo = 0, geschiedenis = 0;
  const post = async (pad, lijf, token) => {
    gezien.push({ pad, lijf, token });
    const afwijkend = afwijking?.(pad, lijf, token);
    if (afwijkend) return afwijkend;
    let data = {};
    if (pad === '/api/auth/register') data = { token: 'apart-verificatielid' };
    else if (pad === '/api/techniek/inloggen') data = { token: 'eigenaar', eigenaar: true };
    else if (pad === '/api/techniek/functie') data = { status: 'ongewijzigd' };
    else if (pad === '/api/auth/me' && token === tokens.member) data = { user: { id: 42 } };
    else if (pad === '/api/supplier/backoffice' && token === tokens.supplier) data = { toppers: [], alerts: [],
      alertBron: { schema: 1, bereik: 'zaakcommand-signalen', sha256: 'a'.repeat(64) } };
    else if (pad === '/api/office/state' && token === tokens.office) data = { state: {} };
    else if (pad === '/api/pay/oplaad' && token === tokens.member) { saldo += lijf.centen; geschiedenis++; }
    else if (pad === '/api/pay/overzicht' && token === tokens.member) data = { saldo, geschiedenis, aanMij: [], vanMij: [] };
    else if (pad === '/api/verkoop/mijn' && token === tokens.member) data = { deals: [] };
    else if (pad === '/api/site/mijn' || pad === '/api/supplier/site/mijn') data = { lijst: [] };
    else if (pad.endsWith('/bewaar')) data = { design: { id: token + '-site' } };
    else if (!pad.endsWith('/publiceer')) {
      const r = routes.find(r => r.pad === pad);
      const eigenaar = r?.functie === 'verificatie' ? 'apart-verificatielid'
        : r?.rol === 'kantoor-op-naam' ? 'kantoor-op-naam' : tokens[r?.rol];
      if (!r || token !== eigenaar) return { status: 403, data: { error: 'Geen bevoegdheid.' } };
    }
    return { status: 200, data };
  };
  return { gezien, routes, draai: maxPogingen => draaiRolcontrole({
    post, postT: post, vraag: (_methode, pad, lijf, token) => post(pad, lijf, token),
    basis: 'http://127.0.0.1:1234', routes, tokens, proeflid: { token: tokens.member },
    kantoorVoor: async () => 'kantoor-op-naam', maxPogingen
  }) };
}

test('de E3-standaard meet ook na poging 900; alleen een expliciet positief budget begrenst', async () => {
  assert.equal(rolproefBudget({}), 0, 'nul betekent geen begrenzing in de gedeelde rolproef');
  assert.equal(rolproefBudget({ ROLPROEF_MAX: '0' }), 0, 'de bestaande expliciete onbeperkte stand blijft geldig');
  assert.equal(rolproefBudget({ ROLPROEF_MAX: '900' }), 900);
  for (const waarde of ['-1', 'NaN', '1.5']) assert.throws(() => rolproefBudget({ ROLPROEF_MAX: waarde }));
  const w = rolwereld(), r = await w.draai(rolproefBudget({}));
  assert.ok(r.pogingen > 900);
  assert.equal(Object.keys(r.perRoute).length, w.routes.length);
  assert.deepEqual(r.bevindingen.onbeslist, []);
  assert.equal(rolproefGeslaagd(r), true);
});

test('een beperkt E3-budget blijft rood en bewaart alle ongemeten routes en ruwe antwoorden', async () => {
  const r = await rolwereld().draai(900);
  assert.equal(r.pogingen, 900);
  assert.ok(r.bevindingen.onbeslist.length > 0);
  assert.equal(rolproefGeslaagd(r), false);
  const bewaard = JSON.parse(JSON.stringify({ rolproef: r })).rolproef;
  assert.deepEqual(bewaard.bevindingen.onbeslist, r.bevindingen.onbeslist);
  assert.deepEqual(bewaard.perRoute['POST /api/rolcontract/0'].antwoorden.map(a =>
    [a.status, a.eigenVoor, a.eigenNa]), [[403, 200, 200], [403, 200, 200]]);
  assert.deepEqual(bewaard.perRoute['POST /api/rolcontract/450'].antwoorden, []);
  const bron = require('node:fs').readFileSync(require.resolve('../scripts/beproeving'), 'utf8');
  assert.match(bron, /rolproef:\s*rp,/, 'de echte LAATSTE_METING-producent bewaart deze ruwe rolrijen');
});

test('E3 bouwt de bestaande eigen fixtures vóór ijking; een mislukte positieve controle blijft onbeslist', async () => {
  const w = rolwereld((pad, _lijf, token) => pad === '/api/verify/upload' && token === 'apart-verificatielid'
    ? { status: 503, data: { error: 'Proefuitval.' } } : null);
  const r = await w.draai(0);
  const rij = r.perRoute['POST /api/verify/upload'];
  assert.equal(rij.eigenRoute.status, 503);
  assert.equal(rij.acl, 'onbeslist');
  assert.equal(rolproefGeslaagd(r), false);
  assert.ok(r.bevindingen.onbeslist.includes('POST /api/verify/upload'));
  assert.equal(r.perRoute['POST /api/verify/status'].eigenRoute.status, 200);
  const ijking = w.gezien.findIndex(x => x.pad === '/api/pay/oplaad');
  assert.ok(ijking > w.gezien.findIndex(x => x.pad === '/api/supplier/site/domein'));
});

test('de antwoordadapter bewaart een niet-JSON weigering voor de lekscan', async () => {
  const { EventEmitter } = require('node:events');
  const { weegAntwoord } = require('../scripts/lib/rolproef');
  const vraag = (_opties, antwoord) => {
    const req = new EventEmitter();
    req.setTimeout = () => {}; req.write = () => {};
    req.end = () => queueMicrotask(() => {
      const res = new EventEmitter(); res.statusCode = 403; antwoord(res);
      res.emit('data', 'Dit dossier hoort bij jan@voorbeeld.nl'); res.emit('end');
    });
    return req;
  };
  const r = await haal('POST', '/api/proef', 'tok', {}, {}, vraag);
  assert.equal(r.status, 403);
  assert.equal(r.data, 'Dit dossier hoort bij jan@voorbeeld.nl');
  assert.equal(weegAntwoord(r.status, r.data).lek, 'e-mailadres');
});

test('de beproeving zoekt psql zonder vaste major, zodat een nieuwere client niet wordt overgeslagen', () => {
  const bron = require('node:fs').readFileSync(require.resolve('../scripts/beproeving'), 'utf8');
  const zoeklijst = bron.match(/for \(const p of \[([^\]]+)\]\) \{\s+try \{ execFileSync\(p, \['--version'\]/);
  assert.ok(zoeklijst, 'de zoeklijst van vindPsql is niet gevonden');
  assert.doesNotMatch(zoeklijst[1], /\d/);
});

test('de storm ontvangt de HTTP-methode die de server registreert', () => {
  const routes = alleRoutes();
  assert.ok(routes.length > 100);
  for (const r of routes) assert.match(r.methode, /^(GET|POST|PUT|DELETE)$/);
  assert.ok(routes.some(r => r.pad === '/api/state' && r.methode === 'POST'));
  assert.ok(routes.some(r => r.pad === '/api/metrics' && r.methode === 'GET'));
});

test('herhaalde geldverhalen blijven binnen de walletlimiet en controleren elke boeking', async () => {
  const p = { ploeg: { beursA: { token: 'A' }, beursB: { token: 'B' } } };
  const saldi = { A: 0, B: 0 }, sleutels = new Set();
  let stortingen = 0, overboekingen = 0, eisen = 0;
  const wb = {
    eis(naam, ok, fout) { eisen++; assert.ok(ok, naam + ': ' + fout); },
    async stap(_naam, _m, pad, token, lijf) {
      if (pad === '/api/verify/status') return { data: { status: 'verified' } };
      if (pad === '/api/pay/overzicht') return { data: { saldo: saldi[token], codenaam: token } };
      if (pad === '/api/pay/oplaad' && !sleutels.has(lijf.idem)) {
        assert.ok(saldi[token] + lijf.centen <= 1000000, 'de proef stort zelf de wallet vol');
        saldi[token] += lijf.centen; stortingen++;
      }
      if (pad === '/api/pay/stuur' && !sleutels.has(lijf.idem)) {
        assert.ok(saldi[token] >= lijf.centen);
        saldi[token] -= lijf.centen; saldi[lijf.aan] += lijf.centen; overboekingen++;
      }
      if (lijf.idem) sleutels.add(lijf.idem);
      return { data: {} };
    }
  };
  for (let i = 0; i < 12; i++) await VERHALEN.find(v => v.id === 'portemonnee-klopt').doe(wb, p);
  assert.equal(stortingen, 1);
  assert.equal(overboekingen, 72);
  assert.ok(eisen >= 84);
  assert.deepEqual(saldi, { A: 200000, B: 0 });
});

test('het onderweg-verhaal maakt van een positie alleen een voorstel en bevestigt aankomst apart', async () => {
  const verhaal = VERHALEN.find(v => v.id === 'onderweg-en-aankomen');
  const bestemming = { code: 'PONTO', loc: { lat: 38.92, lng: 1.44 } };
  const aanroepen = [];
  const wb = {
    eis(naam, ok, fout) { assert.ok(ok, naam + ': ' + fout); },
    async stap(naam, methode, pad, token, body) {
      aanroepen.push({ naam, methode, pad, token, body });
      if (pad === '/api/live/start') return { data: { live: { active: true, dest: bestemming } } };
      if (pad === '/api/live/update' && body.lat !== bestemming.loc.lat) {
        return { data: { live: { active: true, nabij: false, arrived: false } } };
      }
      if (pad === '/api/live/update') {
        return { data: { live: { active: true, nabij: true, arrived: false } } };
      }
      /* Het verhaal (uit #444) leest de bevestigde aankomst ook terug en
         bevestigt haar een tweede keer: beide moeten dezelfde stand geven. */
      if (pad === '/api/live/aangekomen' || pad === '/api/live/state') {
        return { data: { live: { active: true, nabij: false, arrived: true, aankomstDoor: 'lid',
          aankomstAt: '2026-10-04T10:00:00.000Z' } } };
      }
      assert.fail('onverwachte verhaalstap: ' + pad);
    }
  };

  await verhaal.doe(wb, { ploeg: { gast: { token: 'lid-token' } }, supCode: 'PONTO' });

  assert.deepEqual(aanroepen.map(r => r.pad), [
    '/api/live/start',
    '/api/live/update',
    '/api/live/update',
    '/api/live/aangekomen',
    '/api/live/state',
    '/api/live/aangekomen'
  ]);
  assert.equal(aanroepen.at(-1).token, 'lid-token');
});

/* Zakt als, in de telling zelf (lusBemonstering, hier los gedraaid): een
   monster dat null geeft of faalt niet als gemist telt, de rij monsters iets
   anders bevat dan wat er kwam (dan rekenen eventLoopP99Ms en eventLoopMaxMs
   over iets anders dan voorheen), of een ontbrekend LAATSTE monster niet te
   zien is. lusVanServer geeft een time-out als null; dat laatste monster is
   het einde van de storm, en dat haalt niemand meer in.

   En in de bron van de storm, zonder commentaar gelezen, zakt hij als een van
   deze regels ontbreekt of alleen nog in een string staat: de regel die `lus`
   met lusBemonstering en lusVanServer maakt, `const lusMonsters =
   lus.monsters;`, de lezing lusNaStorm, `const lusBijCijfers = lus.stand();`
   en de drie velden die de meting daaruit vult. Verder zakt hij als de rij
   (lusMonsters, of lus.monsters of lus[...], ook met ?. of spaties) ergens
   anders staat dan in die tweede regel en in de bekende lezingen:
   `if (lusMonsters.length) {`, hetzelfde na `lusNaStorm && `,
   `+ lusMonsters.length + ` (niet direct na nog een +, want dan staat er
   ++), `: lusMonsters.length ? ` en Math.max over lusMonsters.map met max of
   p99. Zo zakt schrijven buiten de telling om zodra het een van die namen
   letterlijk noemt: push, unshift, splice, fill, copyWithin, pop, shift of
   delete; een toewijzing aan een index of aan length, ook samengesteld, met
   ++ of --, destructurerend of als doel van for-of; de rij als argument van
   bijvoorbeeld Array.prototype.push.call, Object.assign, Reflect.set of
   Object.defineProperty; en een kopie onder een andere naam. De prijs: een
   nieuwe, onschuldige lezing zakt ook, tot hij op deze lijst staat. Ook zakt
   hij als de naam lusVanServer niet precies twee keer staat (op die regel en
   bij lusNaStorm), of als `lus.vraag();` in de setInterval van de storm niet
   als losse opdracht op het bovenste niveau van die functie staat (dus achter
   een if, else, && of pijl, in een eigen blok, of alleen in een string).

   Hij eist ook de importregel `const { lusBemonstering } =
   require('./lib/lusmonsters');` letterlijk en als code (staat hij alleen in
   een template-string, dan zakt hij), lusBemonstering precies twee keer
   (daar en in de regel van `lus`), lusBijCijfers precies vier keer (de
   lezing en de drie velden) en de veldnamen eventLoopMonsters,
   eventLoopMonstersGemist en eventLoopLaatsteMonster elk precies een keer;
   ook een naam in een string telt daarbij mee, behalve direct na een escape
   die op een letter of cijfer eindigt ('{\neventLoopLaatsteMonster: ...}':
   de n plakt dan voor hem aan de naam). Zo zakt ook een tweede
   sleutel met precies zo'n naam in de meting, en de meting achteraf
   bijwerken als die naam er letterlijk staat
   (cijfers.meters.eventLoopLaatsteMonster = ...). En voor `lus` zelf geldt
   een witte lijst: haal de regel die hem maakt, die van de rij,
   `lus.vraag();` op een eigen regel en de twee lezingen `= lus.stand();`
   elk een keer weg, en dan mag het woord lus nergens meer staan, ook niet
   in een template-string of een regex-literal; hij zoekt lus als los woord,
   dus direct na zo'n escape ("\nlus...") ziet hij het niet. Zo zakt ook
   lus.vraag of
   lus.stand overschrijven, lus overschaduwen, lus onder een andere naam,
   (lus).monsters, with (lus), de rij uit lus destructureren, en een tweede
   kopie van een bekende regel, ook als die nooit loopt. De prijs is dezelfde
   als bij de rij. Daarnaast mag er buiten commentaar geen toewijzing staan
   in de vorm lus.vraag = ... of lus.stand = ..., ook niet samengesteld (&&=
   en dergelijke); die leest hij met de strings en regex-literals erin. Dat
   is een tekstpatroon: hij ziet alleen lus, een punt, vraag of stand en de =
   (met of zonder operator ervoor), met hooguit witruimte ertussen, en alleen
   als lus los staat: een escape direct ervoor die op een letter of cijfer
   eindigt (eval("\nlus.stand = ...")) plakt voor hem aan het woord. Alleen =
   en &&= kunnen een functie stil door een andere vervangen (||= en ??=
   wijzen dan niet toe, de rest gooit of maakt er iets van dat geen functie
   is); de andere operatoren staan er voor de volledigheid. Zo zakt die
   tekst, buiten wat de veeg voor commentaar houdt, ook letterlijk en aaneen
   in een gewone string (eval("lus.stand = ...")) en in wat de veeg voor een
   string houdt omdat hij een deling of regex-literal verkeerd leest
   ({} / 2, '/', lus.stand = ..., /'/; zie hieronder). Een andere vorm ziet
   hij in een string met ' of " niet, ook niet in wat de veeg daarvoor houdt,
   en de witte lijst leest daar niet: (lus).stand = ..., commentaar tussen
   lus, de punt, de naam en de =, een escape (lus.st\u0061nd = ...), een
   gesplitste string (eval("lus.stand" + " = ...")), lus.stand als doel van
   for-of of van een destructurering ([lus.stand] = [...]) en
   Object.assign(lus, ...). Staat zo'n vorm er als code of in een
   template-string, dan vangt de witte lijst hem, tenzij lus daar direct na
   zo'n escape staat.

   Strings en regex-literals zijn daarbij een eenheid: de `//` van 'http://'
   of van /^https?:\/\// is geen commentaar, en een haakje, accolade of
   puntkomma erin telt niet mee voor de bemonsteraar. Een backslash voor een
   regeleinde in een string leest hij zoals V8: de string loopt door.
   Commentaar wordt een spatie, of een regeleinde als het er een bevat, zodat
   er geen tokens aan elkaar plakken en geen regeleinde wegvalt. De rij, de
   import, de tellingen, de veldnamen en de toewijzingen aan lus.vraag en
   lus.stand leest hij met de strings erin, zodat ook de `${}` van een
   template-string meetelt; `lus` met de template-strings en de regex-literals
   erin. Een regex-literal herkent hij aan wat ervoor staat: een van ( , = : [
   ! & | ? { } ; < > * % ~ ^, een + of - die niet bij een ++ of -- hoort (in
   x+++/re/ hoort de laatste + er niet bij), of een van de woorden return,
   typeof, void, delete, in, of, instanceof, new, throw, case, do, else, yield
   en await. Dat lezen is een veeg en geen parser, en het kan uit de pas
   raken, bijvoorbeeld bij een backtick in de `${}` van een template-string
   (in een string of in een geneste template-string), bij een deling direct na
   een } of na zo'n woord als naam (o.in / 2), die hij als regex-literal
   leest, en bij een // in een regex-literal na een ). Daarom eist hij dat
   beide uitkomsten van de veeg, met en zonder de strings, nog JavaScript
   zijn; is een van de twee dat niet meer, dan zakt hij. Twee dingen die V8
   anders leest dan de veeg, terwijl beide uitkomsten JavaScript blijven,
   mogen er daarom niet staan: <!-- en --> (V8 leest in CommonJS <!-- als
   begin van commentaar, en --> aan het begin van een regel ook) nergens
   buiten commentaar, ook niet in een string, en een ander regeleinde dan \n
   (\r, U+2028, U+2029) nergens in de bron.

   Wat hij niet ziet: code die er staat maar niet loopt (een kopie van de
   bemonsteraar achter if (0) of in een functie die niemand aanroept),
   terwijl wat wel loopt iets anders doet en lus niet noemt; een return of
   throw voor `lus.vraag();`; een clearInterval(mon) voor het einde van de
   storm; een naam met een escape (lusMonst\u0065rs, lu\u0073, of een tweede
   sleutel 'eventLoopM\x6fnstersGemist' in de meting); een naam direct na
   een escape die op een letter of cijfer eindigt, in een string of
   template-string ("\nlus.stand = ...", "\nlusMonsters.push(...)",
   '{\neventLoopLaatsteMonster: ...}'); een naam die alleen
   berekend wordt (belasting['lusVan' + 'Server'], of lusBemonstering in
   ./lib/lusmonsters vervangen langs ['lusBemon' + 'stering'] voor de import);
   de meting achteraf bijwerken zonder zo'n naam letterlijk te noemen (langs
   een berekende naam, cijfers.meters['eventLoop' + 'LaatsteMonster'] = ...,
   met een lus over de sleutels of in de JSON-tekst); lus als gewone string
   (een nep onder globalThis['lus'], terwijl de echte regel van lus in een
   functie staat die niemand aanroept); een ingebouwde of de require van het
   script vervangen, of er iets bij hangen, waar de telling, de bemonsteraar
   of de import doorheen loopt (Array.prototype.push, Promise.prototype.catch,
   setInterval of require vervangen, een index-setter op Array.prototype): dan
   kan de meting liegen zonder dat een van deze namen valt; en de uitvoer: of
   lusStand en de LET OP-regel er staan, leest hij niet. Een regex-literal na
   iets anders, zoals na de ) in `if (x) /}/`, na een deling (1 / /'/), direct
   na commentaar (een blokcommentaar en dan /'/) of na ... (.../'/), leest hij
   als deling: hij kijkt naar wat er in de bron zelf voor staat, en daar is
   commentaar niet weg. Een accolade erin telt dan mee voor de diepte, en een
   aanhalingsteken erin opent voor hem een string die code verbergt, ook een
   toewijzing aan lus.stand als Object.assign(lus, ...) of [lus.stand] =
   [...]. Een /* erin (if (1) /[/*]/; of .../[/*]/) opent voor hem een
   blokcommentaar tot de eerstvolgende ster met een schuine streep erachter,
   bijvoorbeeld in een tweede regex-literal. Wat daartussen staat is voor hem
   commentaar en valt weg: ook lus.stand = ... of lus.vraag = ..., een push in
   de rij, een extra lusVanServer en de meting bijwerken langs de letterlijke
   naam. En een bron die bewust zo gebouwd is dat de veeg uit de pas raakt
   terwijl beide uitkomsten JavaScript blijven: zo kan een `/*` in een geneste
   template-string een push of een toewijzing aan lus.stand, ook in de vorm
   lus.stand = ..., als commentaar laten wegvallen; kan een deling na {} of na
   zo'n woord als naam een accolade van een if verbergen of, met een
   aanhalingsteken erachter ({} / 2, '/', ...), een toewijzing aan lus.vraag
   of lus.stand als Object.assign(lus, ...) of [lus.stand] = [...]; en kan een
   regel die alleen in een geneste template-string staat als code tellen. */
test('de lusmonsters tellen wat er kwam, wat er wegviel en hoe het laatste afliep', async () => {
  const { lusBemonstering } = require('../scripts/lib/lusmonsters');
  const open = [];
  const lus = lusBemonstering(() => new Promise((ja, nee) => open.push({ ja, nee })));
  assert.deepEqual(lus.stand(), { gevraagd: 0, ontvangen: 0, gemist: 0, onderweg: 0, laatste: null });
  const vragen = [lus.vraag(), lus.vraag(), lus.vraag(), lus.vraag()];
  assert.equal(open.length, 4, 'elke vraag gaat meteen de deur uit');
  open[1].ja({ p99: 5, max: 12 });          // de tweede komt het eerst terug
  open[0].ja(null);                          // de eerste: vier seconden stilte
  open[2].nee(new Error('verbinding weg'));  // de derde: een fout is ook gemist
  await Promise.all(vragen.slice(0, 3));
  assert.deepEqual(lus.monsters, [{ p99: 5, max: 12 }], 'alleen wat er kwam, in de volgorde van aankomst');
  assert.deepEqual(lus.stand(), { gevraagd: 4, ontvangen: 1, gemist: 2, onderweg: 1, laatste: 'onderweg' });
  open[3].ja(null);
  await vragen[3];
  assert.deepEqual(lus.stand(), { gevraagd: 4, ontvangen: 1, gemist: 3, onderweg: 0, laatste: 'gemist' },
    'het laatste monster ontbreekt, en dat staat er');
  const nog = lus.vraag();
  open[4].ja({ p99: 7, max: 20 });
  await nog;
  assert.equal(lus.stand().laatste, 'ontvangen');
  assert.deepEqual(lus.monsters.map(m => m.max), [12, 20]);
  const gooit = lusBemonstering(() => { throw new Error('stuk voor de aanroep'); });
  await gooit.vraag();
  assert.deepEqual(gooit.stand(), { gevraagd: 1, ontvangen: 0, gemist: 1, onderweg: 0, laatste: 'gemist' });
  /* En de echte storm gebruikt precies deze rij, vraagt zijn monsters via de
     telling en zet die in zijn meters. Haalt hij er een buiten de telling om,
     of vraagt hij er een die nooit de deur uit gaat, dan staat een gemist of
     ontbrekend laatste monster nergens, ook al klopt de rekenkunde hierboven.
     Gelezen zonder commentaar, zodat een regel die alleen nog in een
     commentaar staat niet meetelt. Strings, regex-literals en commentaar gaan
     in een veeg, van links naar rechts: wat eerst begint wint, dus de `//` in
     'http://' blijft string en die in /^https?:\/\// regex. Commentaar wordt
     een spatie, of een regeleinde als het er een bevat, zodat er geen tokens
     aan elkaar plakken en geen regeleinde wegvalt. `kaal` maakt strings en
     regex-literals leeg; daarop lezen de verplichte regels, de importregel
     als code en de bemonsteraar, zodat een regel, haakje of `lus.vraag();`
     in een string niet als code telt. `code` houdt ze; daarop lezen de rij,
     de import, de tellingen van lusVanServer, lusBemonstering,
     lusBijCijfers en de drie veldnamen, en de toewijzingen aan lus.vraag en
     lus.stand, zodat een naam in een string of in de `${}` van een
     template-string meetelt. `half` maakt alleen de strings
     met ' en " leeg en houdt template-strings en regex-literals; daarop
     leest de witte lijst van `lus`, zodat het woord in een gewone string
     niet telt en in een template-string of regex-literal wel. */
  const bron = require('node:fs').readFileSync(require.resolve('../scripts/beproeving'), 'utf8');
  assert.doesNotMatch(bron, /[\r\u2028\u2029]/, 'alleen \\n als regeleinde: V8 leest ook \\r, U+2028 en U+2029 als regeleinde, de veeg niet');
  const veeg = /('(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*"|`(?:\\[\s\S]|[^`\\])*`)|((?<=(?:[(,=:[!&|?{};<>*%~^]|(?<!\+)(?:\+\+)*\+|(?<!-)(?:--)*-|\b(?:return|typeof|void|delete|in|of|instanceof|new|throw|case|do|else|yield|await))\s*)\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
  const weg = (m) => (m.includes('\n') ? '\n' : ' ');
  const code = bron.replace(veeg, (m, str, re) => str || re || weg(m));
  const kaal = bron.replace(veeg, (m, str, re) => (str ? str[0] + str[0] : re ? '/ /' : weg(m)));
  const half = bron.replace(veeg, (m, str, re) => (str ? (str[0] === '`' ? str : str[0] + str[0]) : re || weg(m)));
  for (const [naam, tekst] of [['code', code], ['kaal', kaal]]) {
    assert.doesNotMatch(tekst, /<!--|-->/, 'geen HTML-commentaar in ' + naam + ': V8 leest <!-- en --> als commentaar, de veeg niet');
  }
  /* Is een van de twee uitkomsten geen JavaScript meer, dan raakte de veeg
     uit de pas en zakt hij hier; blijven ze het toch, dan zegt dat niets (zie
     de kop). Alleen compileren, niets uitvoeren. */
  const { compileFunction } = require('node:vm');
  for (const [naam, tekst] of [['code', code], ['kaal', kaal]]) {
    assert.doesNotThrow(() => compileFunction(tekst, ['exports', 'require', 'module', '__filename', '__dirname']),
      'de veeg raakte uit de pas: ' + naam + ' is geen JavaScript meer');
  }
  assert.match(kaal, /\n  const lus = lusBemonstering\(\(\) => belasting\.lusVanServer\('', PORT\)\);\n/,
    'de storm telt met deze bemonstering');
  assert.match(kaal, /\n  const lusMonsters = lus\.monsters;\n/, 'eventLoopP99Ms rekent over de rij van de telling');
  /* Een witte lijst en geen zwarte: haal de regel van de rij en de bekende
     lezingen weg, en dan mag de rij nergens meer staan. Een + direct voor
     `+ lusMonsters.length + ` maakt er ++ van, en dat is schrijven. */
  const rijRest = code.replace('\n  const lusMonsters = lus.monsters;\n', '\n').replace(
    /\bif \((?:lusNaStorm && )?lusMonsters\.length\) \{|(?<!\+)\+ lusMonsters\.length \+ |: lusMonsters\.length \? |Math\.max\(\.\.\.lusMonsters\.map\(([vx]) => \1\.(?:max|p99) \|\| 0\)\)/g, '');
  assert.doesNotMatch(rijRest, /\blusMonsters\b|\blus\s*\??\.\s*monsters\b|\blus\s*(?:\?\.)?\s*\[/,
    'de rij staat alleen in de bekende lezingen: niemand schrijft buiten de telling om in de rij');
  assert.match(kaal, /\n  const lusNaStorm = await belasting\.lusVanServer\(/, 'de lezing na de storm staat er');
  assert.equal((code.match(/\blusVanServer\b/g) || []).length, 2,
    'lusVanServer staat alleen in de bemonstering en bij lusNaStorm: elke andere lezing gaat buiten de telling om');
  const bemonsteraar = (kaal.match(/\n  const mon = setInterval\(\(\) => \{\n[\s\S]*?\n  \}, \d+\);\n/) || [''])[0];
  assert.ok(bemonsteraar, 'de bemonsteraar van de storm is gevonden');
  /* Een losse opdracht op het bovenste niveau van de functie: de haakjesdiepte
     is daar nul, en wat ervoor staat is leeg of eindigt op ; of }. */
  const losBovenaan = (blok, opdracht) => {
    const begin = blok.indexOf('{') + 1;
    for (let i = begin, diepte = 0; i < blok.length; i++) {
      if (diepte === 0 && blok.startsWith(opdracht, i) && /(^|[;}])\s*$/.test(blok.slice(begin, i))) return true;
      if ('{(['.includes(blok[i])) diepte++;
      else if ('})]'.includes(blok[i])) diepte--;
    }
    return false;
  };
  assert.ok(losBovenaan(bemonsteraar, 'lus.vraag();'), 'de bemonsteraar vraagt elk lusmonster via de telling, bij elke tik');
  assert.match(kaal, /\n  const lusBijCijfers = lus\.stand\(\);/, 'de meting leest de telling zelf');
  /* De import letterlijk en als code, lusBemonstering, lusBijCijfers en de
     drie veldnamen alleen op hun plekken, en voor `lus` zelf een witte lijst:
     elke bekende plek gaat er een keer uit, en dan mag het woord nergens meer
     staan. Zo zakt ook een tweede kopie van een bekende regel, ook als die
     nooit loopt. Daarna op `code` geen lus.vraag = ... of lus.stand = ...,
     ook niet samengesteld: zo'n toewijzing in een string met ' of " ziet de
     witte lijst niet, ook niet als de veeg zo'n string verkeerd afbakent.
     Het patroon ziet alleen lus, een punt, vraag of stand en de =, met
     hooguit witruimte ertussen; een andere vorm ziet het in een string niet
     (zie de kop). */
  assert.match(code, /\nconst \{ lusBemonstering \} = require\('\.\/lib\/lusmonsters'\);\n/, 'de bemonstering komt uit ./lib/lusmonsters');
  assert.match(kaal, /\nconst \{ lusBemonstering \} = require\(''\);\n/, 'de importregel is code en staat niet alleen in een template-string');
  assert.equal((code.match(/\blusBemonstering\b/g) || []).length, 2, 'lusBemonstering staat alleen bij de import en bij lus');
  assert.equal((code.match(/\blusBijCijfers\b/g) || []).length, 4, 'lusBijCijfers staat alleen bij de lezing en in de drie velden');
  for (const veld of ['eventLoopMonsters', 'eventLoopMonstersGemist', 'eventLoopLaatsteMonster']) {
    assert.equal((code.match(new RegExp('\\b' + veld + '\\b', 'g')) || []).length, 1,
      veld + ' staat er een keer: geen tweede sleutel en geen latere toewijzing langs deze naam');
  }
  let lusRest = half;
  for (const bekend of ['\n  const lus = lusBemonstering(', '\n  const lusMonsters = lus.monsters;\n', '\n    lus.vraag();\n',
    '\n  const lusStand = lus.stand();\n', '\n  const lusBijCijfers = lus.stand();']) lusRest = lusRest.replace(bekend, '\n');
  assert.doesNotMatch(lusRest, /\blus\b/, 'lus staat alleen op zijn vijf bekende plekken');
  assert.doesNotMatch(code, /\blus\s*\.\s*(?:vraag|stand)\s*(?:\*\*|<<|>>>?|&&|\|\||\?\?|[-+*\/%&|^])?=(?!=)/,
    'niemand wijst lus.vraag of lus.stand toe, ook niet in een string of in wat de veeg voor een string houdt');
  assert.match(kaal, /eventLoopMonsters: lusBijCijfers\.ontvangen,\s*eventLoopMonstersGemist: lusBijCijfers\.gemist,\s*eventLoopLaatsteMonster: lusBijCijfers\.laatste,/,
    'het aantal ontvangen en gemiste monsters en het laatste staan in de meting');
});
