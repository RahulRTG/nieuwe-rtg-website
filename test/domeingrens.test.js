/* ============================================================================
   DE DOMEINGRENS: laat hij door wat mag, en houdt hij tegen wat niet mag?

   Waar dit over gaat: server.js geeft elke router hetzelfde object `kern` met
   ruim negenhonderd eigenschappen, dus kan elk domein bij alles van elk ander.
   server/opzet/domeingrens.js legt daar een doorkijk over die alleen doorlaat
   wat een domein heeft opgeschreven (GRENZEN.json).

   DRIE BEWERINGEN DIE ALLE DRIE UIT EEN ECHTE OVERWEGING KOMEN, en de eerste
   twee zijn de reden dat het een Proxy is en geen gefilterde kopie:

   1. LATE BINDING BLIJFT. server/routes/supplier/genrepuls.js zegt het zelf: de
      genre-motoren hangen pas NA die routes aan de kern. Een kopie op
      mountmoment bevriest dat en levert undefined; dan neemt genrepuls stil de
      "geen motor"-tak en antwoordt de route vriendelijk het verkeerde.
   2. EEN VREEMDE NAAM GOOIT, hij wordt geen undefined. Undefined is de
      gevaarlijkste uitkomst, want `motor && motor.doeIets()` slaat er stil
      overheen.
   3. WAT NIET IN DE KERN ZIT is geen grensovertreding. Dan is het een typefout
      of een optionele naam, en die hoort zijn eigen undefined te krijgen zoals
      altijd -- anders verandert deze grens het gedrag van code die niets fout
      doet.
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakDoorkijk } = require('../server/opzet/domeingrens');

test('postidentiteit volgt alleen de actuele sessie en geeft geen opslag of rollenlijst prijs', () => {
  const db = { data: { accountRollen: { lid: [] } } };
  const rtmail = require('../server/kern/rtmail-adres');
  let terugval = 'Stille Vos';
  const wie = require('../server/kern/rtmail-wie')({ db, rtmail, codenaamVan: key => key === 'lid' ? terugval : null });
  assert.equal(Object.isFrozen(wie), true);
  assert.deepEqual(Object.keys(wie).sort(), ['lidAdres', 'lidCodenaam', 'lidSoort', 'zaakAdres']);
  const req = { session: { key: 'lid', tier: 'rtg', account: { codename: 'Gouden Panter' } },
    supplier: { code: 'EIGEN' }, body: { key: 'ander', codename: 'Vreemde Naam', rollen: ['kantoor'], code: 'ANDEREZAAK' } };
  assert.equal(wie.lidAdres(req), 'gouden-panter@rtgpass.rtg');
  assert.equal(wie.zaakAdres(req), 'eigen@partner.rtg');
  db.data.accountRollen.lid = ['personeel'];
  assert.equal(wie.lidSoort(req), 'personeel');
  assert.equal(wie.lidAdres(req), 'gouden-panter@rahultravelgroup.rtg');
  db.data = { accountRollen: { lid: [] } };
  assert.equal(wie.lidAdres(req), 'gouden-panter@rtgpass.rtg', 'intrekking en vervangen opslag worden opnieuw gelezen');
  delete req.session.account;
  assert.equal(wie.lidAdres(req), 'stille-vos@rtgpass.rtg');
  terugval = 'Blauwe Vogel';
  assert.equal(wie.lidAdres(req), 'blauwe-vogel@rtgpass.rtg', 'geen gecachte codenaam');
  req.session.key = 'onbekend';
  assert.equal(wie.lidAdres(req), null, 'de body maakt geen ontbrekende identiteit');
  assert.equal(Reflect.set(wie, 'lidAdres', () => 'ander@rtgpass.rtg'), false);
});

test('postidentiteit vervangt brede opslagrechten in alle vijf postrouters', async t => {
  for (const naam of ['rtmail', 'rtmail-vak', 'rtmail-schrijf', 'rtmail-bestuur', 'rtmail-team']) await t.test(naam, () => {
    const routes = [], db = { data: {} }, rtmail = { ...require('../server/kern/rtmail-adres') };
    const kern = { db, save() {}, codenaamVan: () => 'Gouden Panter', rtmail, accounts: {},
      app: { post: (pad, ...handlers) => routes.push({ pad, handlers }) }, auth() {}, supplierAuth() {}, boardroomAuth() {} };
    kern.rtmail.identiteit = require('../server/kern/rtmail-wie')(kern);
    const context = require('../server/opzet/domeingrens').maakVoor(kern)(naam);
    for (const verboden of ['db', 'save', 'codenaamVan']) {
      assert.equal(verboden in context, false, naam + ': geen ' + verboden);
      assert.equal(Reflect.ownKeys(context).includes(verboden), false);
      assert.throws(() => context[verboden], /domeingrens/);
      assert.throws(() => { context[verboden] = {}; }, /domeingrens/);
    }
    assert.equal(context.rtmail.identiteit, kern.rtmail.identiteit);
    assert.equal(Object.isFrozen(context.rtmail.identiteit), true);
    require('../server/routes/' + naam)(context);
    assert.ok(routes.length > 5, 'de werkelijke router en zijn submodules zijn gemonteerd');
    for (const { pad, handlers } of routes) {
      const poort = pad.startsWith('/api/supplier/') ? kern.supplierAuth
        : pad.startsWith('/api/office/') ? kern.boardroomAuth : kern.auth;
      assert.equal(handlers[0], poort, pad + ': bestaande authenticatie blijft');
    }
    assert.deepEqual(db.data, {}, 'montage schrijft geen postgegevens');
  });
});

test('zaakrouters hebben alleen hun actuele werkvormvraag, geen opslagrecht', async t => {
  const gevallen = [['vracht', 'vracht', 403, 9], ['journalistiek', 'redactie', 409, 13], ['reispolis', 'polis', 403, 3], ['zorgwallet', 'polis', 403, 6]];
  for (const [naam, cap, verboden, aantal] of gevallen) await t.test(naam, async () => {
    const routes = [], aanroepen = [], supplier = { code: 'EIGEN', caps: [] };
    const db = { data: {}, capsVan: s => s.caps };
    const hulp = { db, kern: {}, save() {}, crypto: require('node:crypto'),
      schoon: (v, n) => String(v ?? '').trim().slice(0, n),
      bewerkCollectie: (n, werk) => werk(db.data[n] || (db.data[n] = {})) };
    const dienst = naam === 'zorgwallet' ? 'zorgpolis' : naam;
    const bron = naam === 'zorgwallet' ? require('../server/kern/zorgpolis').maakZorgpolis(hulp).zorgpolis
      : naam === 'reispolis' ? require('../server/kern/reispolis').maakReispolis(hulp).reispolis
      : naam === 'vracht' ? require('../server/kern/vracht')(hulp).vracht : require('../server/kern/journalistiek')(hulp);
    const supplierAuth = () => {}, auth = () => {};
    const kern = { db, save: hulp.save, auth, supplierAuth,
      app: { post: (pad, ...stappen) => routes.push({ pad, stappen }) },
      [dienst]: new Proxy(bron, { get(doel, sleutel) {
        if (sleutel === 'magZaak') return doel.magZaak;
        if (naam === 'vracht' && sleutel === 'ontvanger') return new Proxy(doel.ontvanger, { get(ontvanger, actie) {
          assert.equal(typeof ontvanger[actie], 'function', 'ontvanger gebruikt een bestaande domeinfunctie');
          return (...args) => { aanroepen.push({ sleutel: 'ontvanger.' + actie, args }); return { ok: true }; };
        } });
        assert.equal(typeof doel[sleutel], 'function', 'de router gebruikt een bestaande domeinfunctie');
        return (...args) => { aanroepen.push({ sleutel, args }); return { ok: true }; };
      } }) };
    const context = require('../server/opzet/domeingrens').maakVoor(kern)(naam);
    assert.equal('db' in context, false, 'de router heeft geen breed opslagrecht');
    assert.equal(Reflect.ownKeys(context).includes('db'), false);
    assert.equal(Reflect.getOwnPropertyDescriptor(context, 'db'), undefined);
    assert.throws(() => context.db, /domeingrens/);
    assert.throws(() => { context.db = {}; }, /domeingrens/);
    assert.throws(() => context.save, /domeingrens/);
    assert.equal(kern.db, db, 'een geweigerde schrijfpoging laat de bron intact');
    supplier.caps = gevallen.map(g => g[1]).filter(c => c !== cap);
    assert.equal(bron.magZaak(supplier), false);
    supplier.caps = [cap];
    assert.equal(bron.magZaak(supplier), true);
    supplier.caps = [];
    assert.equal(bron.magZaak(supplier), false, 'intrekking wordt opnieuw gelezen');
    db.capsVan = s => { assert.equal(s, supplier); return [cap]; };
    assert.equal(bron.magZaak(supplier), true, 'ook de bevoegdheidsregel wordt opnieuw gelezen');
    db.capsVan = s => s.caps;
    require('../server/routes/' + naam)(context);
    const zaken = routes.filter(r => r.pad.startsWith('/api/supplier/'));
    assert.equal(zaken.length, aantal, 'iedere bestaande zaakhandeling wordt geraakt');
    for (const { pad, stappen } of zaken) {
      assert.equal(stappen[0], supplierAuth, pad + ': bestaande authenticatie');
      const start = aanroepen.length;
      for (const [caps, status, uitgevoerd] of [[gevallen.map(g => g[1]).filter(c => c !== cap), verboden, 0], [[cap], 200, 1], [[], verboden, 1]]) {
        supplier.caps = caps;
        const res = { statusCode: 200, status(v) { this.statusCode = v; return this; }, json(v) { this.body = v; return this; } };
        await stappen.at(-1)({ supplier, actor: { name: 'EIGENAAR' }, body: {} }, res);
        assert.equal(res.statusCode, status, pad);
        assert.equal(aanroepen.length, start + uitgevoerd, pad + ': alleen toegestaan eenmaal uitvoeren');
      }
    }
    assert.deepEqual(db.data, {}, 'bevoegdheidsvragen en registratie maken geen domeingegevens');
  });
});

test('reizigers en kantoor hebben ieder een beperkt reisdossiervenster', () => {
  const bron = { invoer: { SOORTEN: ['vlucht'], lees: key => key, leesVoor: tekst => tekst },
    reisuitnodiging: { nodigUit: key => key, zetKlaar: wie => wie } };
  const deuren = require('../server/opzet/reisdossiertoegang')({ invoer: () => bron.invoer,
    reisuitnodiging: () => bron.reisuitnodiging });
  const grenzen = require('../GRENZEN.json').domeinen;
  const kern = { ...bron, ...deuren };
  const lid = maakDoorkijk(kern, 'reis', grenzen.reis);
  const kantoor = maakDoorkijk(kern, 'kantoren', grenzen.kantoren);
  assert.equal(lid.reisDossierLid.invoer.lees('lid-1'), 'lid-1');
  assert.equal(kantoor.reisDossierKantoor.invoer.leesVoor('tekst'), 'tekst');
  assert.deepEqual(lid.reisDossierLid.invoer.SOORTEN, ['vlucht']);
  assert.equal(lid.reisDossierLid.invoer.leesVoor, undefined);
  assert.equal(kantoor.reisDossierKantoor.invoer.bevestig, undefined);
  assert.equal(kantoor.reisDossierKantoor.invoer.mijn, undefined);
  assert.equal(lid.reisDossierLid.reisuitnodiging.zetKlaar, undefined);
  assert.equal(lid.reisDossierLid.reisuitnodiging.bewaarProgramma, undefined);
  assert.equal(kantoor.reisDossierKantoor.reisuitnodiging.eisOp, undefined);
  assert.throws(() => lid.reisDossierKantoor, /domeingrens/);
  assert.throws(() => kantoor.reisDossierLid, /domeingrens/);
  for (const rol of [lid, kantoor]) {
    assert.throws(() => rol.invoer, /domeingrens/);
    assert.throws(() => rol.reisuitnodiging, /domeingrens/);
  }
  for (const port of Object.values(deuren)) {
    assert.equal(Object.isFrozen(port), true);
    for (const deel of Object.values(port)) assert.equal(Object.isFrozen(deel), true);
  }
});

test('communicatie en Salon bewaren rolgrenzen en late beschikbaarheid', () => {
  let comm, gast;
  const deuren = require('../server/opzet/communicatietoegang')({ comm: () => comm, commGast: () => gast });
  assert.equal(deuren.communicatieLid.comm, undefined);
  assert.equal(deuren.communicatieZaak.commGast, undefined);
  comm = { naam: 'actueel', gesprekMaak() { return this.naam; }, gesprekVan: () => 'draad',
    tussen: () => 'gesprek', LADEN: ['zaak'] };
  gast = { stuurGast: () => 'gast', stuurZaak: () => 'zaak', voorLid: key => key, voorZaak: code => code };
  assert.equal(deuren.communicatieLid.comm.gesprekMaak(), 'actueel');
  assert.equal(deuren.communicatieZaak.comm.gesprekMaak, undefined);
  assert.equal(deuren.communicatieLid.comm.gesprekVan, undefined);
  assert.equal(deuren.communicatieLid.commGast.stuurZaak, undefined);
  assert.equal(deuren.communicatieZaak.commGast.voorLid, undefined);
  assert.equal(deuren.communicatieZaak.commGast.stuurGast, undefined);
  assert.equal(deuren.communicatieLid.commGast.stuurGast(), 'gast');
  assert.equal(deuren.communicatieZaak.commGast.stuurZaak(), 'zaak');
  assert.deepEqual(deuren.communicatieZaak.comm.LADEN, ['zaak']);
  const salon = require('../server/opzet/salontoegang')({
    salon: () => ({ magLezen: () => true, kap: () => 'venster', publiek: () => 'kaart',
      ai: { bijschrift: () => 'voorstel' } }),
    salonItemsVan: () => 3, salonProfielCompleet: () => true
  });
  assert.equal(salon.salonLid.salon.kap, undefined);
  assert.equal(salon.salonZaak.salon.plaats, undefined);
  assert.equal(salon.salonKantoor.salon, undefined);
  assert.equal(salon.salonLid.salon.ai.bijschrift(), 'voorstel');
  assert.equal(salon.salonKantoor.salonItemsVan(), 3);
  const grenzen = require('../GRENZEN.json').domeinen;
  const kern = { ...deuren, ...salon, comm, commGast: gast, salon: {}, salonItemsVan() {}, salonProfielCompleet() {} };
  for (const [rol, toegestaan, verboden] of [
    ['member', 'communicatieLid', 'communicatieZaak'], ['supplier', 'salonZaak', 'salonLid'], ['office', 'salonKantoor', 'salonZaak']
  ]) {
    const venster = maakDoorkijk(kern, rol, grenzen[rol]);
    assert.equal(Object.isFrozen(venster[toegestaan]), true);
    assert.throws(() => venster[verboden], /domeingrens/);
  }
  for (const rol of ['member', 'supplier']) {
    const venster = maakDoorkijk(kern, rol, grenzen[rol]);
    assert.throws(() => venster.comm, /domeingrens/);
    assert.throws(() => venster.commGast, /domeingrens/);
    assert.throws(() => venster.salon, /domeingrens/);
  }
});

test('codehouders en verzilverende zaken ontvangen verschillende bevoegdheden', async () => {
  const ontvangen = [];
  let afhaal;
  const bronnen = {
    afhaalcode: () => afhaal,
    tickettoegang: () => ({ claim: () => 'entree', uitgeven: () => 'ticket', ruimLegacy() {} }),
    salonClaimcode: () => ({ verzilver: () => 'verzilverd', uitgeven: () => 'claim', publiek: () => ({ status: 'open' }) })
  };
  const deuren = require('../server/opzet/codebewijstoegang')(bronnen);
  afhaal = { id: 'actuele-eigenaar', uitgeven(arg) { ontvangen.push([this.id, arg]); return arg; },
    async claim(arg) { return { eigenaar: this.id, ...arg }; }, sluit() {} };
  const grenzen = require('../GRENZEN.json').domeinen;
  const kern = { ...deuren, afhaalcode: afhaal, tickettoegang: bronnen.tickettoegang(), salonClaimcode: bronnen.salonClaimcode() };
  const lid = maakDoorkijk(kern, 'member', grenzen.member);
  const zaak = maakDoorkijk(kern, 'supplier', grenzen.supplier);
  const vraag = { order: 'eigen-order', key: 'lid-1' };
  assert.equal(lid.codebewijsLid.afhaalcode.uitgeven(vraag), vraag);
  assert.deepEqual(ontvangen, [['actuele-eigenaar', vraag]]);
  assert.deepEqual(await zaak.codebewijsZaak.afhaalcode.claim({ supplierCode: 'zaak-1' }),
    { eigenaar: 'actuele-eigenaar', supplierCode: 'zaak-1' });
  assert.equal(lid.codebewijsLid.afhaalcode.claim, undefined);
  assert.equal(lid.codebewijsLid.cadeaukaart.verzilver, undefined);
  assert.equal(zaak.codebewijsZaak.cadeaukaart.mijn, undefined);
  assert.equal(lid.codebewijsLid.tickettoegang.claim, undefined);
  assert.equal(lid.codebewijsLid.salonClaimcode.verzilver, undefined);
  assert.equal(zaak.codebewijsZaak.afhaalcode.uitgeven, undefined);
  assert.equal(zaak.codebewijsZaak.salonClaimcode.roteer, undefined);
  assert.equal(zaak.codebewijsZaak.salonClaimcode.vindVanLid, undefined);
  assert.equal(zaak.codebewijsZaak.salonClaimcode.verzilver(), 'verzilverd');
  assert.throws(() => lid.codebewijsZaak, /domeingrens/);
  assert.throws(() => zaak.codebewijsLid, /domeingrens/);
  for (const rol of [lid, zaak]) for (const naam of ['afhaalcode', 'tickettoegang', 'salonClaimcode'])
    assert.throws(() => rol[naam], /domeingrens/);
  for (const port of Object.values(deuren)) {
    assert.equal(Object.isFrozen(port), true);
    for (const deel of Object.values(port)) {
      assert.equal(Object.isFrozen(deel), true);
      assert.equal(deel.migreerAlles, undefined);
      assert.equal(deel.lidHash, undefined);
      assert.equal(Reflect.set(deel, 'extra', () => true), false);
    }
  }
});

test('opvanglezers en vakvoorstellen bewaren de rol en de juiste late bron', () => {
  const kantoor = { bord: () => ({ dossiers: 2 }) };
  let kinderen, schema;
  const ontvangen = [];
  const deuren = require('../server/opzet/zorgtoegang')({ opvangKantoor: kantoor,
    opvang: () => kinderen, vakschema: () => schema,
    opvangwijzer: () => ({ overzicht: (...args) => {
      ontvangen.push(args); return { opvangen: [{ naam: 'De tuin' }], eigen: ['privaat'] };
    } }) });
  kinderen = { overzicht: code => ({ code }) };
  schema = { aanvaard: id => id, voorstel: () => 'voorstel' };
  assert.deepEqual(deuren.opvangKantoor.bord(), { dossiers: 2 });
  assert.deepEqual(deuren.kinderopvangZaak.overzicht('zaak-1'), { code: 'zaak-1' });
  const actor = { code: 'zaak-1' };
  kinderen.inrichting = { magZaak: wie => wie === actor };
  assert.equal(deuren.kinderopvangZaak.magZaak(actor), true);
  kinderen = { inrichting: { magZaak: () => false } };
  assert.equal(deuren.kinderopvangZaak.magZaak(actor), false, 'een vervangende bron wordt herlezen');
  assert.equal(deuren.kinderopvangZaak.inrichting, undefined, 'geen inrichtingsschrijvers of bronobject');
  assert.equal(deuren.kinderopvangZaak.dossierLijst, undefined);
  assert.equal(deuren.opvangKantoor.kindMeld, undefined);
  assert.equal(deuren.kinderopvangOuder.kindMeld, undefined);
  assert.deepEqual(deuren.kinderopvangAanbod.overzicht('ongewenste-identiteit'), { opvangen: [{ naam: 'De tuin' }] });
  assert.deepEqual(ontvangen, [[]], 'de anonieme bron kan geen identiteit doorgeven');
  assert.equal(deuren.kinderopvangAanbod.vraag, undefined);
  assert.equal(deuren.vakschemaLid.voorstel, undefined);
  assert.equal(deuren.vakschemaVakman.aanvaard, undefined);
  assert.equal(deuren.vakschemaVakman.voorstel(), 'voorstel');
  assert.equal(deuren.vakschemaLid.aanvaard('eigen-keuze'), 'eigen-keuze');
  for (const deur of Object.values(deuren)) assert.equal(Object.isFrozen(deur), true);
});

test('zaakhosts ontvangen geen ledenboekingen en leden geen zakelijk omzetbord', () => {
  let bron;
  const deuren = require('../server/opzet/thuistoegang')({ thuis: () => bron });
  bron = { thuisMijnHuizen: vlag => [vlag], thuisZakelijkBord: () => ({ omzet: 1 }) };
  assert.deepEqual(deuren.thuisZaak.thuisMijnHuizen('zaak:1'), ['zaak:1']);
  assert.equal(deuren.thuisZaak.thuisBoek, undefined);
  assert.equal(deuren.thuisZaak.thuisMijnReizen, undefined);
  assert.equal(deuren.thuisLid.thuisZakelijkBord, undefined);
  assert.equal(Object.isFrozen(deuren.thuisZaak), true);
});

test('transactieopslag geeft zaakroutes geen ledenhistorie en leden geen zaakorderlijst', () => {
  const ordersVanKlant = key => [{ customerKey: key }];
  const ordersVanZaak = code => [{ supplierCode: code }];
  const boekingenVoegToe = b => b;
  const bron = { ordersVanKlant, ordersVanZaak, boekingenVoegToe, db: { data: {} }, save() {} };
  const deuren = require('../server/opzet/transactietoegang')(bron);
  const grenzen = require('../GRENZEN.json').domeinen;
  const kern = { ...bron, ...deuren };
  const lid = maakDoorkijk(kern, 'member', grenzen.member);
  const zaak = maakDoorkijk(kern, 'supplier', grenzen.supplier);
  assert.deepEqual(lid.transactiesLid.ordersVanKlant('lid-1'), [{ customerKey: 'lid-1' }]);
  assert.deepEqual(zaak.transactiesZaak.ordersVanZaak('zaak-1'), [{ supplierCode: 'zaak-1' }]);
  assert.equal(zaak.transactiesZaak.ordersVanKlant, undefined);
  assert.equal(zaak.transactiesZaak.txLedgerVanKlant, undefined);
  assert.equal(lid.transactiesLid.ordersVanZaak, undefined);
  assert.equal(lid.transactiesLid.boekingenVoegToe, boekingenVoegToe);
  assert.throws(() => zaak.transactiesLid, /domeingrens/);
  assert.throws(() => lid.transactiesZaak, /domeingrens/);
  assert.throws(() => zaak.ordersVanKlant, /domeingrens/);
  for (const deur of Object.values(deuren)) {
    assert.equal(deur.db, undefined);
    assert.equal(deur.save, undefined);
    assert.equal(Object.isFrozen(deur), true);
  }
  assert.equal(Reflect.set(zaak.transactiesZaak, 'ordersVanKlant', ordersVanKlant), false);
});

test('sociale projecties en gastweb krijgen geen contactcode- of gezinsbeheer', () => {
  const bron = require('../server/kern/sociaal')({ db: { data: {} }, save() {},
    sseToCustomer() {}, rtf: {}, crypto: require('crypto'), gidsHaal() {},
    gidsHaalWacht() {}, gidsZoekCodenaam() {}, media: {}, commDm: () => null,
    dyncodeGeef: () => null });
  const deuren = require('../server/opzet/socialetoegang')(bron);
  const grenzen = require('../GRENZEN.json').domeinen;
  const lid = maakDoorkijk(deuren, 'member', grenzen.member);
  const web = maakDoorkijk(deuren, 'webbrowser', grenzen.webbrowser);
  const sociaal = maakDoorkijk(deuren, 'social', grenzen.social);
  assert.equal(lid.sociaalLid.zijnVrienden, bron.zijnVrienden);
  assert.equal(sociaal.sociaalRoutes.pinVernieuw, bron.pinVernieuw);
  assert.equal(lid.sociaalLid.pinVernieuw, undefined);
  assert.equal(lid.sociaalLid.ouderVerbind, undefined);
  assert.deepEqual(Object.keys(web.sociaalWeb).sort(), ['connectieTussen', 'verbActief']);
  assert.deepEqual(Object.keys(deuren.sociaalInzage), ['socialConnecties']);
  assert.equal(deuren.sociaalCodeLezer.pinUit, undefined);
  assert.equal(deuren.sociaalCodeLezer.pinVernieuw, undefined);
  assert.equal(deuren.sociaalCodeLezer.liveMaak, undefined);
  assert.throws(() => lid.sociaalRoutes, /domeingrens/);
  assert.throws(() => web.sociaalInzage, /domeingrens/);
  for (const deur of Object.values(deuren)) {
    assert.equal(Object.isFrozen(deur), true);
    assert.equal(deur.db, undefined);
    assert.equal(deur.save, undefined);
  }
  assert.equal(Reflect.set(lid.sociaalLid, 'pinUit', bron.pinUit), false);
});

test('werk houdt vacaturelezers en sollicitanten buiten werkgeversbezorging', () => {
  const bron = require('../server/kern/werk').maakWerk({
    db: { data: {} }, save() {}, findSupplier: () => null,
    i18n: { translate: async tekst => tekst }, sseToSupplier() {}, sseToCustomer() {},
    notifySupplier() {}, mail() {}, rtf: {}, meldLidVan: () => () => {} });
  const deuren = require('../server/opzet/werktoegang')(bron);
  const grenzen = require('../GRENZEN.json').domeinen;
  const lid = maakDoorkijk(deuren, 'member', grenzen.member);
  const zaak = maakDoorkijk(deuren, 'supplier', grenzen.supplier);
  const vacatures = maakDoorkijk(deuren, 'payroll', grenzen.payroll);
  assert.equal(lid.werkLid.chatStuur, bron.chatStuur);
  assert.equal(zaak.werkZaak.ensureApplyChat, bron.ensureApplyChat);
  assert.equal(lid.werkLid.ensureApplyChat, undefined);
  assert.equal(lid.werkLid.notifyApplicant, undefined);
  assert.deepEqual(Object.keys(vacatures.werkPayroll), ['openVacatures']);
  assert.throws(() => lid.werkZaak, /domeingrens/);
  assert.throws(() => vacatures.werkLid, /domeingrens/);
  for (const deur of Object.values(deuren)) {
    assert.equal(Object.isFrozen(deur), true);
    assert.equal(deur.db, undefined);
    assert.equal(deur.save, undefined);
    assert.equal(deur.werkgeverSollicitatie, undefined, 'de privacyprojectie is een interne verbinding');
  }
  assert.equal(Reflect.set(lid.werkLid, 'notifyApplicant', bron.notifyApplicant), false);
});

test('mobiliteit houdt opslag en intern beheer buiten reizigers en andere domeinen', () => {
  const db = { data: {} }, save = () => {};
  const state = { db, save, crypto: require('crypto'), schoon: String, accounts: {},
    findSupplier: () => null, bewerkCollectie: () => { throw Error('geen kaarttransactie in deze toets'); } };
  const bron = require('../server/kern/mobiliteit').maakMobiliteit(state);
  for (const naam of ['db', 'save', 'crypto', 'opslag', 'nu', 'id', 'ensureRegister', 'kaartClaim', 'kaartMet'])
    assert.equal(bron[naam], undefined, naam + ' blijft bij de eigenaar');
  assert.equal(Object.isFrozen(bron), true);
  assert.equal(Object.isFrozen(bron.mobToegang), true);
  const deuren = require('../server/opzet/mobiliteitsdiensten')(state);
  const kern = Object.assign({ db, save }, deuren);
  assert.equal(kern.save, save, 'mobiliteit vervangt nooit de algemene duurzaamheidscommit');
  assert.equal(kern.db, db);
  const g = require('../GRENZEN.json').domeinen;
  const routes = maakDoorkijk(kern, 'mobiliteit', g.mobiliteit);
  const lid = maakDoorkijk(kern, 'member', g.member);
  const bedrijf = maakDoorkijk(kern, 'bedrijf', g.bedrijf);
  assert.equal(routes.mobiliteitLid.mobVraag({ tier: 'guest' }, {}).status, 403);
  assert.equal(routes.mobiliteitLid.modZet, undefined);
  assert.equal(routes.mobiliteitLid.dispatchWijsToe, undefined);
  assert.equal(routes.mobiliteitZaak.mobVergeetLid, undefined);
  assert.deepEqual(Object.keys(lid.mobiliteitPrivacy), ['mobVergeetLid']);
  assert.deepEqual(Object.keys(bedrijf.mobiliteitBedrijf), ['assetMet', 'assetBeeld']);
  assert.throws(() => lid.mobiliteitKantoor, /domeingrens/);
  assert.throws(() => routes.mobiliteitPrivacy, /domeingrens/);
  assert.throws(() => bedrijf.mobiliteitLid, /domeingrens/);
  for (const [naam, deur] of Object.entries(deuren)) {
    if (naam === 'appbrug') continue;
    assert.equal(Object.isFrozen(deur), true);
    assert.equal(deur.save, undefined);
    assert.equal(deur.db, undefined);
  }
  assert.equal(Reflect.set(routes.mobiliteitLid, 'modZet', bron.modZet), false);
});

test('veiligheid geeft leden geen kringbeheer, bewaarklok of meldingsfilter', () => {
  const db = { data: { notifications: {} } };
  const bron = require('../server/kern/veiligheid')({ db, save() {}, crypto: require('crypto'),
    schoon: v => String(v || ''), sociaal: { codenaamVan: k => k, zijnVrienden: () => false },
    kluis: {}, meldAan() {}, mail() {}, appUrl: () => '' });
  const deuren = require('../server/opzet/veiligheidstoegang')(bron);
  const grenzen = require('../GRENZEN.json').domeinen;
  const lid = maakDoorkijk(deuren, 'member', grenzen.member);
  const route = maakDoorkijk(deuren, 'veiligheid', grenzen.veiligheid);
  assert.equal(lid.veiligheidLid.codewoordCheck, bron.codewoordCheck);
  assert.equal(lid.veiligheidLid.veiligVergeet, bron.veiligVergeet);
  assert.equal(lid.veiligheidLid.kringToevoegen, undefined);
  assert.equal(route.veiligheidRoutes.veiligVergeet, undefined);
  assert.equal(deuren.veiligheidLezen.wachtenVan, bron.wachtenVan);
  assert.equal(deuren.veiligheidLezen.wachtStart, undefined);
  assert.throws(() => lid.veiligheidRoutes, /domeingrens/);
  assert.throws(() => route.veiligheidBewaren, /domeingrens/);
  assert.throws(() => route.veiligheidMeldingen, /domeingrens/);
  for (const deur of Object.values(deuren)) {
    assert.equal(Object.isFrozen(deur), true);
    assert.equal(deur.db, undefined);
    assert.equal(deur.save, undefined);
    assert.equal(deur.veiligSweep, undefined, 'de klok blijft bij de eigenaar');
  }
  assert.equal(Reflect.set(lid.veiligheidLid, 'kringToevoegen', bron.kringToevoegen), false);
  const onvolledig = { ...bron }; delete onvolledig.veiligVergeetVerlopenPlekken;
  assert.throws(() => require('../server/opzet/veiligheidstoegang')(onvolledig), /Dienstinterface mist veiligVergeetVerlopenPlekken/);

  // De meldingsdienst bestaat eerder dan veiligheid; zijn filter blijft laat gebonden.
  const kern = {};
  const meldingen = require('../server/opzet/meldaan')({ kern, db, save() {}, crypto: require('crypto'),
    sseToCustomer() {}, sendPush() {}, sendPushToUser() {} });
  assert.ok(meldingen.meldLid('user-1', { scope: 'sociaal' }));
  kern.veiligheidMeldingen = deuren.veiligheidMeldingen;
  bron.rustAan('user-1', { stand: 'slaap', minuten: 10 });
  assert.equal(meldingen.meldLid('user-1', { scope: 'sociaal' }), null);
  assert.ok(meldingen.meldAan('user-1', { scope: 'veiligheid' }), 'de noodmelding gaat tijdens rust door');
});

test('een naam uit de eigen lijst komt door', () => {
  const kern = { app: 'APP', eigenDing: 42, vanEenAnder: 'nee' };
  const k = maakDoorkijk(kern, 'member', ['app', 'eigenDing']);
  assert.equal(k.app, 'APP', 'infrastructuur vereist ook een expliciete toekenning');
  assert.equal(k.eigenDing, 42, 'en wat het domein zelf heeft opgeschreven');
});

test('een naam van een ANDER domein gooit, en de fout noemt domein en naam', () => {
  const kern = { app: 1, vanEenAnder: 'geheim' };
  const k = maakDoorkijk(kern, 'member', []);
  let fout = null;
  try { void k.vanEenAnder; } catch (e) { fout = e; }
  assert.ok(fout, 'reiken naar een vreemde naam hoort te GOOIEN en niet undefined te geven');
  assert.equal(fout.domeingrens.domein, 'member');
  assert.equal(fout.domeingrens.naam, 'vanEenAnder');
  assert.match(fout.message, /GRENZEN\.json/, 'de fout zegt waar je het oplost');
});

test('wat NIET in de kern zit blijft gewoon undefined', () => {
  /* Anders verandert de grens het gedrag van code die niets fout doet: een
     optionele naam (`if (kern.misschien)`) zou ineens gooien. */
  const k = maakDoorkijk({ app: 1 }, 'member', []);
  assert.equal(k.bestaatNiet, undefined);
});

test('LATE BINDING: een naam die er bij het ophangen nog niet was, komt later wel door', () => {
  /* Dit is de bewering waar het Proxy-ontwerp op staat. Bij een gefilterde kopie
     zou `motor` hier undefined blijven en zou genrepuls stil de verkeerde tak
     nemen -- zonder deze toets zou niemand het verschil zien. */
  const kern = { app: 1 };
  const k = maakDoorkijk(kern, 'supplier', ['golfclub']);
  assert.equal(k.golfclub, undefined, 'hij bestaat nog niet');
  kern.golfclub = { overzicht: () => 'ok' };            // een latere laag hangt hem op
  assert.equal(typeof k.golfclub.overzicht, 'function', 'en nu komt hij er wel door');
  assert.equal(k.golfclub.overzicht(), 'ok');
});

test('wie expliciet een naam krijgt mag daarop zijn bijdrage ophangen', () => {
  // Publicatie is vooraf benoemd; schrijven verleent geen nieuwe rechten.
  const kern = { app: 1 };
  const k = maakDoorkijk(kern, 'supplier', ['zaakBoard']);
  k.zaakBoard = () => 'bord';
  assert.equal(k.zaakBoard(), 'bord', 'eigen werk blijft leesbaar');
  assert.equal(kern.zaakBoard(), 'bord', 'en het landt op de ECHTE kern, niet in de doorkijk');
});

test('een naam die het domein uitrekent, werkt zolang hij op de lijst staat', () => {
  /* Zo doen genrepuls/genreplan/genreblik het: kern[MOTOR[type]]. Een scanner
     ziet die naam niet, dus hij komt niet automatisch in GRENZEN.json -- en dan
     houdt deze grens hem tegen. Dat is de bedoeling: de lijst wordt compleet
     doordat hij knelt, niet doordat iemand goed heeft geraden. */
  const kern = { app: 1, fitclub: 'motor' };
  const met = maakDoorkijk(kern, 'supplier', ['fitclub']);
  assert.equal(met['fit' + 'club'], 'motor', 'uitgerekende naam op de lijst: door');
  const zonder = maakDoorkijk(kern, 'supplier', []);
  assert.throws(() => zonder['fit' + 'club'], /domeingrens/, 'niet op de lijst: tegengehouden, niet stil');
});

test('alle geregistreerde contexten krijgen uitsluitend hun expliciete rechten', () => {
  const grenzen = require('../GRENZEN.json').domeinen;
  const namen = [...new Set(Object.values(grenzen).flat())];
  const kern = Object.fromEntries(namen.map(n => [n, { naam: n }]));
  kern.onbekendeDienst = {};
  for (const [domein, rechten] of Object.entries(grenzen)) {
    const venster = maakDoorkijk(kern, domein, rechten);
    assert.deepEqual(Object.keys(venster).sort(), [...rechten].sort(), domein);
    for (const naam of ['db', 'save', 'accounts', 'app', 'fs', 'kern', 'onbekendeDienst']) {
      if (rechten.includes(naam)) assert.equal(venster[naam], kern[naam]);
      else {
        if (Object.hasOwn(kern, naam)) assert.throws(() => venster[naam], /domeingrens/);
        assert.equal(naam in venster, false);
        assert.equal(Object.getOwnPropertyDescriptor(venster, naam), undefined);
        assert.throws(() => { venster[naam] = {}; }, /domeingrens/);
      }
    }
  }
});

test('reflectie, symbolen en schrijven openen geen weg naar een andere eigenaar', () => {
  const geheim = Symbol('geheim');
  const kern = Object.create({ geerfd: 'privaat' });
  Object.defineProperty(kern, 'vastGeheim', { value: 'privaat' });
  kern[geheim] = 'privaat';
  kern.eigen = 1;
  const venster = maakDoorkijk(kern, 'test', ['eigen', 'later']);
  assert.equal(Object.getPrototypeOf(venster), null);
  assert.equal(venster.geerfd, undefined);
  assert.equal(venster[geheim], undefined);
  assert.deepEqual(Reflect.ownKeys(venster), ['eigen']);
  assert.deepEqual({ ...venster }, { eigen: 1 });
  assert.throws(() => venster.vastGeheim, /domeingrens/);
  assert.equal(Reflect.defineProperty(venster, 'eigen', { value: 99 }), false);
  assert.equal(Reflect.deleteProperty(venster, 'eigen'), false);
  assert.equal(Reflect.setPrototypeOf(venster, { gelekt: kern }), false);
  assert.equal(Reflect.preventExtensions(venster), false);
  assert.throws(() => { venster.nieuw = 2; }, /domeingrens/);
  assert.throws(() => { venster[geheim] = 2; }, /domeingrens/);
  assert.equal(kern.eigen, 1);
  venster.later = 3;
  assert.equal(kern.later, 3);
  assert.equal(venster.later, 3);
});

test('ontbrekende of ongeldige domeincontracten stoppen bij opbouw', () => {
  const { maakVoor } = require('../server/opzet/domeingrens');
  const voor = maakVoor({}, () => JSON.stringify({ domeinen: { leeg: [] } }));
  assert.deepEqual(Object.keys(voor('leeg')), []);
  assert.throws(() => voor('nieuw'), /onbekend domein/);
  for (const rechten of [null, {}, ['constructor'], ['__proto__'], [42]])
    assert.throws(() => maakDoorkijk({}, 'stuk', rechten), /ongeldige expliciete rechten/);
});

test('destructureren werkt zoals een router het doet', () => {
  /* Elke router begint met `const { app, db, ... } = kern`. Dat leest via de
     Proxy, dus als has/ownKeys niet kloppen breekt alles bij het opstarten. */
  const kern = { app: 1, db: 2, eigen: 3, vreemd: 4 };
  const k = maakDoorkijk(kern, 'member', ['app', 'db', 'eigen']);
  const { app, db, eigen } = k;
  assert.deepEqual([app, db, eigen], [1, 2, 3]);
  assert.throws(() => { const { vreemd } = k; void vreemd; }, /domeingrens/);
});

test('handelsinterfaces behouden de bronfuncties zonder beheer of opslag aan leden te geven', () => {
  const db = { data: {}, capsVan: s => s.caps || [] };
  const hulp = { db, save() {}, crypto: require('crypto') };
  const bron = require('../server/kern/retail').maakRetail(hulp);
  const retail = { ...bron, ...require('../server/kern/retail'), db, save: hulp.save,
    retailIsRetail: bron.isRetail, retailCatalogus: bron.catalogus,
    retailVerkoop: bron.verkoop,
    retailAnnuleer: bron.annuleerVerkoop, retailBon: bron.bonBeeld };
  const autoverkoop = require('../server/kern/autoverkoop').maakAutoverkoop(hulp);
  const beveiliging = require('../server/kern/beveiliging').maakBeveiliging(hulp);
  const deuren = require('../server/opzet/handelstoegang')({ retail, autoverkoop, beveiliging });
  const grenzen = require('../GRENZEN.json').domeinen;
  const lid = maakDoorkijk(deuren, 'member', grenzen.member);
  const zaak = maakDoorkijk(deuren, 'supplier', grenzen.supplier);
  assert.equal(lid.retailLid.retailIsRetail({ caps: ['retail'] }), true);
  assert.equal(lid.retailLid.retailIsRetail({ caps: [] }), false);
  assert.equal(zaak.retailZaak.zetArtikel === bron.zetArtikel, true);
  assert.equal(lid.retailLid.zetArtikel, undefined, 'leden krijgen geen assortimentsbeheer');
  assert.equal(lid.autoverkoopLid.avBeslis, undefined, 'het lid kan geen dealerbesluit nemen');
  assert.equal(zaak.autoverkoopZaak.avTeken, undefined, 'de dealer kan niet tekenen als lid');
  for (const deur of Object.values(deuren)) {
    assert.equal(deur.db, undefined, 'de opslagcontext blijft bij de producent');
    assert.equal(deur.save, undefined, 'de opslagbevoegdheid blijft bij de producent');
    assert.equal(Object.isFrozen(deur), true);
  }
  assert.equal(Reflect.set(lid.retailLid, 'zetArtikel', bron.zetArtikel), false);
  assert.throws(() => lid.retailZaak, /domeingrens/);
  assert.throws(() => zaak.retailLid, /domeingrens/);
  assert.throws(() => zaak.beveiligingPlaatsen, /domeingrens/);
  assert.throws(() => lid.retailLevering, /domeingrens/);
  const onvolledig = { ...retail }; delete onvolledig.retailCatalogus;
  assert.throws(() => require('../server/opzet/handelstoegang')({ retail: onvolledig, autoverkoop, beveiliging }),
    /Dienstinterface mist retailCatalogus/, 'onvolledige bedrading faalt bij opbouw');
});

test('de plaatslaag verdraagt een ontbrekende beveiligingsdienst en leest een latere koppeling', () => {
  const bronnen = {};
  const kern = { plaats: { plaatsBron: (id, doel, lees) => { bronnen[id] = lees; } },
    werkplekken: { zakenVan: key => key === 'user-bewaker' ? [{ code: 'WACHT' }] : [] } };
  const hulp = { accounts: {}, findSupplier: code => code === 'WACHT' ? { code, type: 'beveiliging' } : null };
  assert.doesNotThrow(() => require('../server/opzet/plaatsbronnen')(kern, hulp));
  assert.deepEqual(bronnen.bevpost('bewaker', 'user-bewaker'), []);
  kern.beveiligingPlaatsen = Object.freeze({ bevIsBeveiliging: s => s.type === 'beveiliging',
    bevPosten: () => [{ id: 'P1', naam: 'Post 1', lat: 12, lng: -68 }] });
  assert.equal(bronnen.bevpost('bewaker', 'user-bewaker')[0].id, 'bevpost:WACHT:P1');
  assert.deepEqual(bronnen.bevpost('ander', 'user-ander'), [], 'alleen de eigen werkplekken worden zichtbaar');
});

test('gastdiensten scheiden toestemming, uitvoering en incidentbeoordeling met echte bronfuncties', t => {
  const fs = require('fs');
  const dataDir = fs.mkdtempSync(require('path').join(require('os').tmpdir(), 'rtg-gastdeur-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const db = { data: {} }, hulp = { db, save() {}, crypto: require('crypto'), accounts: {}, dataDir,
    bewerkCollectie: (naam, werk) => werk(db.data[naam] || (db.data[naam] = {})) };
  const ervaring = require('../server/kern/ervaring').maakErvaring(hulp);
  const modebezorg = require('../server/kern/modebezorg').maakModebezorg(hulp);
  const bron = require('../server/kern/paspoort').maakPaspoort(hulp);
  const paspoort = { PASPOORT_NIVEAUS: bron.NIVEAUS,
    paspoortStatus: bron.mijnStatus, paspoortVraag: bron.vraag, paspoortBeslis: bron.beslis,
    paspoortTrekIn: bron.trekIn, paspoortBekijk: bron.bekijk, paspoortIncident: bron.dienIncidentIn,
    paspoortBeoordeel: bron.beoordeelIncident, paspoortMijn: bron.mijnVerzoeken,
    paspoortPartner: bron.partnerVerzoeken, paspoortIncidenten: bron.incidentenVoorOffice,
    paspoortVervaldatumVan: bron.paspoortVervaldatumVan, paspoortGeboortejaarVan: bron.paspoortGeboortejaarVan };
  const directpay = require('../server/kern/directpay').maakDirectpay({ ...hulp,
    directBetalingMetRef() {}, directBetalingenVanKlant() {}, directBetalingenVanZaak() {}, directBetalingenVoegToe() {},
    betaalVerzoekMetRef() {}, betaalVerzoekenVoorCodenaam() {}, betaalVerzoekenVanZaak() {}, betaalVerzoekenVoegToe() {} });
  const bronnen = { ervaring, paspoort, directpay, modebezorg };
  const deuren = require('../server/opzet/gastentoegang')(bronnen);
  const grenzen = require('../GRENZEN.json').domeinen;
  const lid = maakDoorkijk(deuren, 'member', grenzen.member);
  const zaak = maakDoorkijk(deuren, 'supplier', grenzen.supplier);
  const kantoor = maakDoorkijk(deuren, 'office', grenzen.office);
  assert.equal(lid.paspoortLid.paspoortBeslis, bron.beslis);
  assert.equal(zaak.paspoortZaak.paspoortBekijk, bron.bekijk);
  assert.equal(kantoor.paspoortKantoor.paspoortBeoordeel, bron.beoordeelIncident);
  assert.equal(lid.ervaringLid.reserveerTafel, ervaring.reserveerTafel);
  assert.equal(zaak.ervaringZaak.beslisReservering, ervaring.beslisReservering);
  assert.equal(lid.directpayLid.dpBetaalDirect, directpay.dpBetaalDirect);
  assert.equal(zaak.directpayZaak.dpVerzoekMaak, directpay.dpVerzoekMaak);
  assert.equal(zaak.modebezorgZaak.mbOverhandig, modebezorg.mbOverhandig);
  assert.equal(lid.modebezorgLid.mbCode, modebezorg.mbCode);
  assert.equal(zaak.paspoortZaak.paspoortBeslis, undefined, 'de zaak kan niet namens het lid toestemmen');
  assert.equal(zaak.paspoortZaak.paspoortBeoordeel, undefined, 'de zaak kan haar eigen incident niet vrijgeven');
  assert.equal(lid.ervaringLid.beslisReservering, undefined, 'het lid kan de reservering niet bevestigen als zaak');
  assert.equal(zaak.directpayZaak.dpBetaalDirect, undefined, 'de zaak kan niet via deze interface als lid betalen');
  assert.equal(lid.modebezorgLid.mbOverhandig, undefined, 'het lid kan geen overdracht uitvoeren als koerier');
  assert.equal(deuren.paspoortLevensloop.paspoortBekijk, undefined, 'levensloop krijgt geen documentinzage');
  assert.equal(deuren.puntenPlafond.verzilverPunten, undefined, 'de plafondkoppeling kan geen punten besteden');
  for (const deur of Object.values(deuren)) {
    assert.equal(deur.db, undefined); assert.equal(deur.save, undefined);
    assert.equal(Object.isFrozen(deur), true);
  }
  assert.equal(Reflect.set(lid.paspoortLid, 'paspoortBeoordeel', bron.beoordeelIncident), false);
  assert.throws(() => zaak.paspoortKantoor, /domeingrens/);
  assert.throws(() => lid.paspoortLevensloop, /domeingrens/);
  assert.throws(() => lid.puntenPlafond, /domeingrens/);
  assert.throws(() => kantoor.paspoortLid, /domeingrens/);
  const niveaus = [...bron.NIVEAUS];
  assert.throws(() => lid.paspoortLid.PASPOORT_NIVEAUS.push('ongecontroleerd'), TypeError);
  assert.deepEqual(bron.NIVEAUS, niveaus, 'een afnemer kan geen deelklasse toevoegen aan de paspoortbron');
  const onvolledig = { ...modebezorg }; delete onvolledig.mbOverhandig;
  assert.throws(() => require('../server/opzet/gastentoegang')({ ...bronnen, modebezorg: onvolledig }),
    /Dienstinterface mist mbOverhandig/);
});

test('een dienstinterface weigert geerfde of ontbrekende bevoegdheden', () => {
  const deur = require('../server/opzet/dienstinterface');
  assert.throws(() => deur(Object.create({ beslis() {} }), ['beslis']), /Dienstinterface mist beslis/);
  assert.throws(() => deur({ beslis: undefined }, ['beslis']), /Dienstinterface mist beslis/);
});

test('eventdiensten geven de zaak geen cachemap of interne planningshelpers', () => {
  const eventsZaak = require('../server/opzet/eventsdiensten')({ crypto: require('crypto'), sectiesForOrder: () => [] });
  const grenzen = require('../GRENZEN.json').domeinen;
  const kern = { eventsZaak };
  const zaak = maakDoorkijk(kern, 'supplier', grenzen.supplier);
  assert.equal(zaak.eventsZaak.runItem('18:30', 'keuken', 'Voorbereiden').text, 'Voorbereiden');
  assert.equal(zaak.eventsZaak.coachCache, undefined);
  assert.equal(zaak.eventsZaak.vuurplan, undefined);
  assert.equal(zaak.eventsZaak.runKey, undefined);
  assert.equal(Object.isFrozen(zaak.eventsZaak), true);
  assert.throws(() => zaak.eventsZaak.ALT_IDEE.noten.push('eigen alternatief'), TypeError);
  assert.throws(() => maakDoorkijk(kern, 'member', grenzen.member).eventsZaak, /domeingrens/);
});

test('leerinterfaces begrenzen handelingen en volgen pas later beschikbare bibliotheken', () => {
  const maak = require('../server/opzet/leertoegang');
  let bibliotheek = null;
  const paspoort = { mijn: key => ({ key }), doelBehaald: () => { throw Error('geen schrijfrecht'); } };
  const bronnen = { onderwijs: () => paspoort, bijles: () => ({ vraag: () => 'antwoord', gesprek: () => [] }),
    appbieb: () => bibliotheek, bibliothecaris: () => ({ adviseer: () => [] }),
    beroepenbieb: () => null, leerstof: () => null, reisbieb: () => null,
    rtfbieb: () => null, schoolbieb: () => null, vervolg: () => null };
  const toegang = maak(bronnen);
  assert.deepEqual(toegang.leerBijles.onderwijs.mijn('lid-1'), { key: 'lid-1' });
  assert.equal(toegang.leerBijles.onderwijs.doelBehaald, undefined);
  assert.equal(toegang.leerLesmaker.appbieb.installeer, undefined);
  assert.throws(() => toegang.leerLesmaker.appbieb.catalogus({}), /niet beschikbaar/);
  bibliotheek = { waarde: 1, catalogus() { return this.waarde; }, installeer: () => 'geinstalleerd' };
  assert.equal(toegang.leerLesmaker.appbieb.catalogus({}), 1);
  assert.equal(toegang.leerLidApps.appbieb.installeer('app'), 'geinstalleerd');
  bibliotheek = { waarde: 2, catalogus() { return this.waarde; } };
  assert.equal(toegang.leerLesmaker.appbieb.catalogus({}), 2, 'de actuele bron wordt gelezen');
  assert.equal(Object.isFrozen(toegang.leerLesmaker.appbieb), true);
  assert.equal(Reflect.set(toegang.leerLesmaker.appbieb, 'installeer', () => {}), false);
  assert.equal(toegang.leerLesmaker.appbieb.bron, undefined);
});

test('Atelier-Salonbeeld blijft begrensd, los van opslag en volgt actuele toestemming', () => {
  const post = { photo: '/media/eigen.jpg', author: 'Gouden Panter', featured: true,
    promoMag: true, tekst: 'privaat', key: 'geheime-sleutel' };
  const db = { data: { posts: [post,
    { photo: '/media/geweigerd.jpg', featured: true, promoMag: false },
    { photo: '/media/niet-uitgelicht.jpg', promoMag: true },
    { photo: 'https://extern.invalid/foto.jpg', featured: true, promoMag: true }] } };
  const bron = require('../server/kern/atelierweb')({ db, save() { throw Error('alleen lezen'); }, crypto: require('node:crypto') });
  const fotos = bron.salonFotos();
  assert.deepEqual(fotos.find(f => f.src === post.photo), { src: post.photo, naam: post.author });
  assert.ok(fotos.every(f => Object.keys(f).sort().join(',') === 'naam,src'));
  assert.equal(fotos.some(f => /geweigerd|niet-uitgelicht|extern/.test(f.src)), false);
  fotos[0].naam = 'overschrijven';
  assert.equal(post.author, 'Gouden Panter', 'projectie bevat geen bronrijen');
  post.promoMag = false;
  assert.equal(bron.salonFotos().some(f => f.src === post.photo), false, 'intrekking werkt direct');
  db.data = { posts: Array.from({ length: 130 }, (_, i) => ({ photo: '/media/partner-' + i + '.jpg', partner: true, author: 'Zaak' })) };
  assert.equal(bron.salonFotos().length, 60, 'vaste begrenzing van de bestaande eigenaar');
  db.data = {};
  assert.ok(bron.salonFotos().every(f => f.src.startsWith('/campagne/')), 'vervangen of ontbrekende bron lekt geen oude posts');
});

test('Atelierrouter ontvangt Salonbeeld zonder algemene opslagbevoegdheid', () => {
  const routes = [], db = { data: {} };
  const atelierweb = require('../server/kern/atelierweb')({ db, save() {}, crypto: require('node:crypto') });
  const kern = { db, save() {}, app: { post: (pad, ...handlers) => routes.push({ pad, handlers }) },
    officeAuth() {}, webAtelier: { atelierweb } };
  const context = require('../server/opzet/domeingrens').maakVoor(kern)('atelierweb');
  for (const naam of ['db', 'save']) {
    assert.equal(naam in context, false);
    assert.equal(Reflect.ownKeys(context).includes(naam), false);
    assert.throws(() => context[naam], /domeingrens/);
    assert.throws(() => { context[naam] = {}; }, /domeingrens/);
  }
  require('../server/routes/atelierweb')(context);
  assert.ok(routes.every(r => r.handlers[0] === kern.officeAuth));
  const route = routes.find(r => r.pad === '/api/office/atelierweb/salon');
  let antwoord;
  route.handlers[1]({ body: { max: 10000, promoMag: true } }, { json: x => { antwoord = x; } });
  assert.deepEqual(antwoord, { fotos: atelierweb.salonFotos() });
  assert.deepEqual(db.data, {}, 'alleen lezen');
});

test('webinterfaces scheiden etalagebeheer, publicatie en bezoek', () => {
  const maak = require('../server/opzet/webtoegang');
  const plan = {"webAtelier": {"atelierweb": ["bewaar", "fotoBewaar", "fotoWeg", "fotos", "haal", "lijst", "salonFotos", "verwijder", "zetEtalage"]}, "webBezoeker": {"webmaker": ["adresVanZaak", "eigenaarVanAdres", "gids", "idVanAdres", "open", "telFormulier", "zaakVanAdres", "zoek"], "webplatform": ["losSite", "zaakInfo", "zoekZaken"]}, "webOntwerper": {"webmaker": ["bewaar", "fotoBewaar", "fotoHerhaling", "fotoWeg", "fotos", "haal", "herstel", "mijn", "offline", "plan", "publiceer", "slug", "spoorVan", "versies", "verwijder", "wacht", "zetLive"], "webplatform": ["genereerPersoon"], "webmakerAi": ["schrijf"], "atelierweb": ["etalage", "etalageHaal"]}, "webBeheer": {"webmaker": ["cijfers", "domein", "webOverzicht"]}, "webZaak": {"webmaker": ["bewaar", "haal", "herstel", "mijn", "offline", "plan", "publiceer", "slug", "spoorVan", "versies", "wacht", "zetLive"], "webplatform": ["genereer"], "webmakerAi": ["schrijf"]}};
  const bronnen = {};
  for (const diensten of Object.values(plan)) for (const [naam, methoden] of Object.entries(diensten)) {
    bronnen[naam] ||= {};
    for (const methode of methoden) bronnen[naam][methode] = function (...args) { return { bron: this, args }; };
  }
  const toegang = maak(bronnen);
  for (const [venster, diensten] of Object.entries(plan)) for (const [naam, methoden] of Object.entries(diensten))
    assert.deepEqual(Object.keys(toegang[venster][naam]).sort(), [...methoden].sort());
  assert.equal(toegang.webOntwerper.atelierweb.salonFotos, undefined);
  assert.equal(toegang.webOntwerper.atelierweb.zetEtalage, undefined);
  assert.equal(toegang.webBeheer.webmaker.publiceer, undefined);
  assert.equal(toegang.webBezoeker.webmaker.bewaar, undefined);
  assert.equal(Object.isFrozen(toegang.webOntwerper.atelierweb), true);
  assert.equal(Reflect.set(toegang.webBeheer.webmaker, 'publiceer', () => {}), false);
  const r = toegang.webZaak.webmaker.publiceer('zaak-1', 'ontwerp-2');
  assert.equal(r.bron, bronnen.webmaker);
  assert.deepEqual(r.args, ['zaak-1', 'ontwerp-2']);
});

test('serviceinterfaces houden baliebevoegdheden en de zaakbak buiten de melder', () => {
  const maak = require('../server/opzet/servicetoegang');
  let signalen = null;
  const bron = { voorLid: key => [key], MINUTEN: 5, vraag: () => 'verzoek' };
  const toegang = maak({ serviceBevestiging: () => bron, serviceFoutsignaal: () => signalen });
  assert.deepEqual(toegang.hulpMelder.serviceBevestiging.voorLid('lid-1'), ['lid-1']);
  assert.equal(toegang.hulpMelder.serviceBevestiging.MINUTEN, 5);
  assert.equal(toegang.hulpMelder.serviceBevestiging.vraag, undefined);
  assert.equal(toegang.hulpMelder.serviceMachtiging, undefined);
  assert.equal(toegang.hulpOnderzoek.serviceZaken.bak, undefined);
  assert.equal(toegang.hulpOnderzoek.serviceZaken.open, undefined);
  assert.equal(toegang.hulpBrowserFout.lijst, undefined);
  assert.equal(toegang.hulpBrowserFout.meld({ soort: 'start' }), undefined);
  const gemeld = [];
  signalen = { meld: x => gemeld.push(x), lijst: () => [] };
  toegang.hulpBrowserFout.meld({ soort: 'laat' });
  assert.deepEqual(gemeld, [{ soort: 'laat' }]);
  assert.equal(Object.isFrozen(toegang.hulpMelder.serviceBevestiging), true);
  assert.equal(Reflect.set(toegang.hulpMelder.serviceBevestiging, 'vraag', () => {}), false);
});

test('het AI-controlebeeld geeft alleen handelingen terug en bezit geen bronrijen', () => {
  const bron = [{ id: 'zaak-1', melder: 'privaat', tekst: 'niet tonen', rahul: { versie: 3 },
    tijdlijn: [{ wat: 'bericht', tekst: 'privaat' }, { wat: 'rahulAdvies', at: '2026-01-01', door: 'medewerker' }] }];
  const lees = require('../server/kern/service/rahulcontrole')(() => bron);
  const r = lees();
  assert.equal(r.length, 1);
  assert.equal(r[0].zaak, 'zaak-1');
  assert.equal(r[0].versie, 3);
  assert.equal(JSON.stringify(r).includes('privaat'), false);
  r[0].door = 'overschrijven';
  assert.equal(bron[0].tijdlijn[1].door, 'medewerker');
});

test('werelduitleg kan beleid en relaties lezen zonder beslissingen te bevestigen', () => {
  const maak = require('../server/opzet/werelduitlegtoegang');
  let beleid = { regels: key => [{ key }], regelZet: () => { throw Error('geen AI-schrijfrecht'); } };
  const toegang = maak({ geldbeleid: () => beleid, geldgraaf: () => ({ cockpit: () => ({}) }),
    socialecommand: () => ({ command: key => ({ key }), bevestig: () => { throw Error('mens nodig'); } }),
    socialegraaf: () => ({ beeld: () => ({}) }) });
  assert.deepEqual(toegang.geldUitleg.geldbeleid.regels('lid-1'), [{ key: 'lid-1' }]);
  assert.equal(toegang.geldUitleg.geldbeleid.regelZet, undefined);
  assert.equal(toegang.geldUitleg.geldbeleid.potReserveer, undefined);
  assert.equal(toegang.socialeUitleg.socialecommand.bevestig, undefined);
  assert.deepEqual(toegang.socialeUitleg.socialecommand.command('lid-1'), { key: 'lid-1' });
  assert.equal(Object.isFrozen(toegang.socialeUitleg.socialecommand), true);
  beleid = { regels: () => [] };
  assert.deepEqual(toegang.geldUitleg.geldbeleid.regels('lid-1'), []);
});


test('bevoegdheidsratels tellen breedte, opslag en identiteit onafhankelijk', () => {
  const { meetToekenningen } = require('../scripts/grenzen');
  const meting = meetToekenningen({ klok: ['app', 'auth', 'klok'], beheer: ['db', 'save', 'accounts'] });
  assert.equal(meting.grensToekenningen, 6);
  assert.equal(meting.grensOpslagContexten, 1);
  assert.equal(meting.grensIdentiteitContexten, 1);
  const breder = meetToekenningen({ klok: ['db', 'accounts'], beheer: ['db', 'save', 'accounts'] });
  assert.ok(breder.grensToekenningen < meting.grensToekenningen);
  assert.ok(breder.grensOpslagContexten > meting.grensOpslagContexten);
  assert.ok(breder.grensIdentiteitContexten > meting.grensIdentiteitContexten);
  for (const stuk of [null, {}, [], { fout: 'db' }, { fout: ['db', 'db'] }])
    assert.throws(() => meetToekenningen(stuk), /GRENZEN/);
});


test('de inventarisatiemeldstand verleent in productie nooit extra toegang', () => {
  const oud = { NODE_ENV: process.env.NODE_ENV, RTG_GRENS_MELD: process.env.RTG_GRENS_MELD };
  try {
    process.env.NODE_ENV = 'test'; process.env.RTG_GRENS_MELD = '1';
    const venster = maakDoorkijk({ privaat: 1 }, 'inventarisatie', []);
    assert.equal(venster.privaat, 1, 'lokale inventarisatie kan een bestaande afhankelijkheid melden');
    process.env.NODE_ENV = 'production';
    assert.throws(() => venster.privaat, /domeingrens/, 'ook een later gewijzigde omgeving verleent geen toegang');
    assert.throws(() => maakDoorkijk({}, 'productie', []), /meldstand is verboden/);
  } finally {
    for (const [k, v] of Object.entries(oud)) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
});


test('de aankooprouter monteert met expliciete identiteit en zonder opslagrechten', () => {
  const routes = [], auth = () => {}, supplierAuth = () => {};
  const kern = { app: { post: (pad, ...stappen) => routes.push({ pad, stappen }) },
    auth, supplierAuth, managerOnly: () => true, logActivity() {}, sseToSupplier() {},
    gegevensStop: () => false, aankoop: {}, db: { data: {} }, save() {}, accounts: {} };
  const context = require('../server/opzet/domeingrens').maakVoor(kern)('aankoop');
  require('../server/routes/aankoop')(context);
  assert.equal(routes.length, 14, 'alle lid- en zaakdeuren zijn gemonteerd');
  for (const { pad, stappen } of routes)
    assert.equal(stappen[0], pad.startsWith('/api/supplier/') ? supplierAuth : auth, pad);
  for (const naam of ['db', 'save', 'accounts']) {
    assert.equal(naam in context, false, 'geen breed recht op ' + naam);
    assert.throws(() => context[naam], /domeingrens/);
  }
});
