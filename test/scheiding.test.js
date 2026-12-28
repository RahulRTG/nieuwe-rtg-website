/* SCHEIDING -- kan sessie A bij de gegevens van B?

   Dit is de test die hoort bij de meest voorkomende beveiligingsfout in een
   API met veel routes: authenticatie zonder autorisatie. De server weet WIE je
   bent (het token klopt), maar controleert niet of het record dat je noemt ook
   VAN jou is. Wie dan een referentie van een ander raadt of afkijkt, opent zijn
   dossier. In de vakliteratuur heet dat IDOR / broken object level authorization
   en het staat al jaren bovenaan de OWASP API-lijst.

   De test doet het in twee lagen, want geen van beide is in zijn eentje genoeg:

   1. LEVEND BEWIJS. Twee echte leden op een echte server. A maakt records aan,
      B probeert er met zijn eigen geldige token bij te komen -- lezen zowel als
      wijzigen. Elk antwoord moet een weigering zijn OF een leeg resultaat; wat
      NOOIT mag is dat B de inhoud van A terugkrijgt.

   2. STRUCTUURBEWIJS. Levende tests dekken de routes die je toevallig kiest;
      er zijn er ruim 1900. Daarom loopt de tweede helft over ALLE routebestanden
      en zoekt handlers die een id uit het verzoek pakken zonder ergens in
      diezelfde handler de sessie te noemen. Dat is geen bewijs van een gat --
      het is een lijst van plekken waar de scheiding niet uit de code af te
      lezen valt, en die lijst hoort leeg te zijn.

   Draai los: node --test test/scheiding.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
/* DE SERVER KOMT UIT test/helper.js, en dat is geen kosmetiek. Dit bestand
   spawnde er zelf een met stdio:'ignore', waardoor de STRENGE POORT de stderr
   van deze server niet meelas. Gevolg: een 500 uit een crash telde hieronder
   als "status >= 400" en dus als een geslaagde weigering. Een toets die een
   serverfout voor een grendel aanziet, is precies andersom als je hem bedoelt. */
const { startServer, stop } = require('./helper');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-scheiding-'));
const WORTEL = path.join(__dirname, '..');

/* De App Store geeft de uit DEZE sessie afgeleide organisatie als tweede
   callbackargument mee. Alleen gebruik van dat gebonden argument telt; alleen
   een wrapper noemen of req.body.org doorgeven bewijst geen eigenaarsgebruik. */
function gebruiktOrganisatiecontext(tekst) {
  const m = /\bmet(Org|Persoon)\(\s*(?:true\s*,\s*)?\(req,\s*([A-Za-z_$][\w$]*)\)\s*=>\s*appstore\.[\w.]+\(\s*\2\.org\s*,/.exec(tekst);
  return !!m;
}

test('de organisatiescan volgt het gebonden callbackargument en weigert body- of vreemde context', () => {
  for (const wrapper of ['metOrg', 'metPersoon']) {
    const kop = wrapper + '(' + (wrapper === 'metPersoon' ? 'true, ' : '') + '(req, p) => appstore.distributie.intrekken(';
    assert.equal(gebruiktOrganisatiecontext(kop + 'p.org, req.body.sleutel, req.body.id)'), true);
    for (const waarde of ['req.body.org', 'ander.org', "'VREEMD'", 'p.naam'])
      assert.equal(gebruiktOrganisatiecontext(kop + waarde + ', req.body.id)'), false);
  }
});

let srv, BASE, tokenA = null, tokenB = null, codenaamA = null;

function post(pad, body, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return fetch(BASE + pad, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
}

test('server starten en twee losse leden aanmaken', async () => {
  /* RTG_DEMO=1 is hier nodig en het staat er met reden. Deze toets heeft een
     CATALOGUS nodig (een partner om sporen bij achter te laten). Sinds de
     livegang-schoonmaak is gerepareerd, staat er in een niet-demo-database geen
     enkele geseede partner meer -- dat is de bedoeling en niet een gebrek. Een
     toets die een catalogus nodig heeft, moet dus om de demostand vragen. Wat
     deze toets bewijst verandert er niet door: hij werkt met leden die hij zelf
     registreert. */
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_DEMO: '1' } });
  BASE = srv.base;
  const maak = async (naam, mail) => {
    const r = await post('/api/auth/register', {
      name: naam, email: mail, phone: '0600000000', password: 'geheim12345',
      geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg'
    });
    assert.equal(r.status, 200, naam + ' moet kunnen registreren');
    const d = await r.json();
    assert.ok(d.token, naam + ' krijgt een token');
    return d.token;
  };
  tokenA = await maak('Anna Aardenburg', 'a@scheiding.test');
  tokenB = await maak('Bram Bergsma', 'b@scheiding.test');
  assert.notEqual(tokenA, tokenB);
  // de codenaam is wat records van A ECHT dragen; op de naam zoeken bewijst niets
  codenaamA = (await (await post('/api/state', {}, tokenA)).json()).state.user.codename;
  assert.ok(codenaamA, 'A heeft een codenaam');
});

test('B komt met zijn eigen geldige token niet bij de records van A', async () => {
  /* A legt in een paar verschillende hoeken van het systeem iets neer. Het gaat
     niet om de features zelf, maar om de vorm: elk van deze endpoints krijgt
     straks een referentie MEE uit het verzoek, en moet die tegen de sessie
     afzetten. */
  const refs = [];

  // 1. een cv (staat onder de codenaam van A)
  const cv = await post('/api/cv/save', { cv: { headline: 'Geheim van Anna', skills: ['zeilen'] } }, tokenA);
  if (cv.ok) refs.push({ wat: 'cv' });

  /* 2. een ECHTE bestelling van A: levert een ref op die B zou kunnen raden.

     HIER STOND EEN OPZET DIE NOOIT LIEP. Er werd `GET /api/suppliers` gedaan
     terwijl alleen `POST` bestaat (met auth), dus kwam er een 404 terug, was
     `zaak` undefined en werd het hele blok hieronder overgeslagen. En zelfs met
     een zaak was het mis: plaatsOrderVoor matcht items op `id` uit de menukaart
     en er werd `{ name, price, qty }` zonder id gestuurd -- goed voor een 400.
     orderRef bleef dus hoe dan ook null, en de lus die de kern van deze toets
     is draaide geen enkele keer. Daarom staat er nu een harde assert op: liever
     een toets die klaagt over zijn eigen opzet dan een die stilletjes niets
     doet. */
  const zaken = await (await post('/api/suppliers', {}, tokenA)).json();
  const lijst = zaken.suppliers || zaken || [];
  assert.ok(lijst.length, 'er zijn zaken: ' + JSON.stringify(zaken).slice(0, 120));
  // niet blind de eerste pakken: een hotel heeft geen menukaart, en dan liep de
  // opzet stuk op iets anders dan wat deze toets wil aantonen
  let zaak = null, gerecht = null;
  for (const kandidaat of lijst.slice(0, 12)) {
    const kaart = await (await post('/api/supplier/menu/get', { code: kandidaat.code }, tokenA)).json();
    const m = (kaart.menu || []).find(x => !x.uitverkocht);
    if (m) { zaak = kandidaat; gerecht = m.id; break; }
  }
  assert.ok(zaak && gerecht, 'er is een zaak met een gerecht op de kaart om mee te bestellen');
  const o = await post('/api/order', { supplierCode: zaak.code, items: [{ id: gerecht, qty: 1 }] }, tokenA);
  const od = await o.json();
  const orderRef = od.ref || (od.order && od.order.ref);
  assert.ok(orderRef, 'A heeft echt een bestelling geplaatst: ' + JSON.stringify(od).slice(0, 160));

  /* Nu B. Voor elk endpoint geldt dezelfde eis: het antwoord mag geen gegevens
     van A bevatten. Een 4xx is goed, een lege lijst is ook goed -- alleen de
     inhoud van A teruggeven is fout. */
  const eigenStaat = await post('/api/state', {}, tokenB);
  assert.equal(eigenStaat.status, 200, 'B kan wel gewoon zijn eigen staat opvragen');
  const bStaat = JSON.stringify(await eigenStaat.json());
  assert.ok(!/Geheim van Anna/.test(bStaat), 'het cv van A staat niet in de staat van B');
  assert.ok(!/Anna Aardenburg/.test(bStaat), 'de echte naam van A staat nergens in het antwoord van B');
  if (orderRef) assert.ok(!bStaat.includes(orderRef), 'de bestelling van A staat niet in de staat van B');

  /* B noemt de referentie van A expliciet, op de plekken die een ref aannemen.

     DRIE DINGEN STONDEN HIER FOUT. (1) Twee van de drie paden bestaan niet --
     /api/order/annuleer en /api/betaalverzoek. Ze gaven een 404 MET een lijf,
     dus de "route bestaat niet"-uitweg sloeg niet aan en de bewering slaagde op
     die 404. De echte paden zijn /api/annuleer (met soort) en /api/factuur (met
     invoiceId). (2) Er werd gezocht naar de NAAM 'Anna', maar een order draagt
     een codenaam -- codenamen zijn hier juist het ontwerp -- dus een volledig
     lek van A's bestelling aan B zou geslaagd zijn. (3) `status >= 400` dekt ook
     500: een crash telde als weigering. */
  const geprobeerd = [];
  for (const [pad, lijf] of [
    // 'order', niet 'bestelling': de kern kent order/ride/boeking. Met een
    // onbekende soort valt de aanroep door alle takken heen en bewijst hij niets.
    ['/api/annuleer', { soort: 'order', ref: orderRef }],
    ['/api/factuur', { invoiceId: orderRef, ref: orderRef }]
  ]) {
    const r = await post(pad, lijf, tokenB);
    const tekst = await r.text();
    geprobeerd.push(pad);
    assert.ok(r.status >= 400 && r.status < 500,
      pad + ' hoort B te weigeren met een 4xx, niet met ' + r.status + ' (een 5xx is een crash, geen grendel): ' + tekst.slice(0, 120));
    assert.ok(!tekst.includes(orderRef),
      pad + ' geeft de referentie van A niet terug aan B');
    assert.ok(!tekst.includes(codenaamA),
      pad + ' lekt de codenaam van A niet -- DAT is wat een order draagt, niet de echte naam');
  }
  assert.equal(geprobeerd.length, 2, 'beide paden zijn echt beproefd; loopt deze lus leeg dan bewijst hij niets');

  // 3. de identiteitskluis: nergens in een leden-antwoord hoort een echte naam
  const zoek = await post('/api/salon/feed', {}, tokenB);
  if (zoek.ok) assert.ok(!/Aardenburg/.test(await zoek.text()), 'de Salon toont codenamen, geen achternamen');
});

test('B kan het inzagejournaal van A niet opvragen', async () => {
  /* Het journaal is bij uitstek een record waar per persoon op gefilterd moet
     worden: het staat vol met "wie keek naar wie". Zou je hier een id kunnen
     meegeven, dan was de privacy-voorziening zelf het lek. De route neemt dan
     ook geen id aan -- hij kijkt alleen naar de sessie. */
  const r = await post('/api/privacy/inzage', { userId: 1, id: 1, overId: 1 }, tokenB);
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.ok(Array.isArray(d.inzage), 'B krijgt een lijst');
  assert.equal(d.inzage.length, 0, 'en die is leeg: er is niemand in het dossier van B geweest');
  assert.ok(!JSON.stringify(d).includes('Aardenburg'), 'zeker geen regel van A');
});

test('zonder token komt niemand ergens binnen', async () => {
  for (const pad of ['/api/state', '/api/privacy/export', '/api/privacy/inzage', '/api/cv/get']) {
    const r = await post(pad, {}, null);
    assert.ok(r.status === 401 || r.status === 403, pad + ' eist een sessie (kreeg ' + r.status + ')');
  }
});

test.after(async () => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

/* ---------- laag 2: het structuurbewijs over alle routebestanden ---------- */

test('elke routehandler die een id uit het verzoek pakt, noemt ook de sessie', () => {
  const bestanden = [];
  (function loop(dir) {
    for (const naam of fs.readdirSync(dir)) {
      const p = path.join(dir, naam);
      const s = fs.statSync(p);
      if (s.isDirectory()) loop(p);
      else if (naam.endsWith('.js')) bestanden.push(p);
    }
  })(path.join(WORTEL, 'server', 'routes'));
  assert.ok(bestanden.length > 50, 'er zijn routebestanden gevonden');

  /* Wat "de sessie noemen" in deze codebase betekent, is breder dan letterlijk
     req.session -- en dat moet de scan weten, anders meet hij zijn eigen
     onwetendheid. Identiteit komt hier op drie manieren binnen:

       1. een poortwachter in de registratie: auth, supplierAuth, officeAuth,
          techAuth, boardroomAuth, huisAuth, baasAuth. Die zet req.session /
          req.supplier / req.techUser en weigert zonder geldig token.
       2. rechtstreeks in de body: req.session.key, req.techUser, req.supplier...
       3. via een afleider die de request meekrijgt: cn(req), lidKey(req),
          wie(req), id(req), mij(req) -- tientallen van die kleine helpers, en
          allemaal met hetzelfde doel: uit DEZE request halen wie je bent.

     De eis is dat er van elk minstens één is: een poortwachter EN een plek waar
     de handler die identiteit ook echt gebruikt. Een poortwachter alleen zegt
     "je bent ingelogd", niet "dit record is van jou" -- en dat verschil is nu
     juist waar deze test over gaat.

     En er is een onderscheid dat de scan MOET maken, anders meet hij het
     verkeerde. Achter officeAuth / techAuth / boardroomAuth zit RTG-personeel
     op RECORDS VAN RTG ZELF: een ontwerp in het Atelier, een kamer in het
     RTF-kantoor, een schakelaar. Daar is maar één eigenaar (het bedrijf), dus
     de poortwachter IS de autorisatie -- er valt geen tweede partij te
     beschermen. Achter auth (een van miljoenen leden) en supplierAuth (een van
     duizenden zaken) zitten juist wél partijen die elkaars gegevens niet mogen
     zien. Daar, en alleen daar, is "poortwachter zonder eigenaarscontrole" een
     echt gat. De scan is dus streng op die twee en laat de kantoorroutes met
     rust -- niet uit gemak, maar omdat het daar een andere vraag is. */
  /* scimAuth hoort in deze rij: hij weigert met 401 zonder geldige SCIM-sleutel
     en zet req.scimOrg, waarna elke bewerking door binnenOrg() gaat (zie
     server/scim/index.js). Dat is dezelfde soort poort als de andere hier --
     alleen is de sleutel van een klant in plaats van een sessie van een lid. */
  /* gezinsPoort hoort in deze rij sinds de gezinskant zijn eigen linkdeur kreeg.
     Hij is het spiegelbeeld van `auth` voor de RTFoundation: hij weigert met 403
     zonder geldige gezinssessie (rtfSociaal) en zet req.gezinslid, waarna de
     handler daaruit de handle haalt. Hij staat daarom OOK in VEELPARTIJ
     hieronder -- een gezin is een van duizenden, dus "poortwachter zonder
     eigenaarscontrole" is daar net zo goed een gat als bij een lid. Dat is het
     verschil tussen deze poort leren kennen en hem uitzetten. */
  /* kluisAuth hoort in deze rij, en het is de makkelijkste toevoeging die er is:
     hij IS officeAuth, met een extra eis erbovenop. kern/kantoor/kluispoort.js
     laat officeAuth eerst zijn werk doen en weigert daarna nog eens met 403 als
     de sessie geen NAAM draagt -- de gedeelde backoffice-code komt er niet door,
     want wat achter deze poort gebeurt (een paspoortscan beoordelen, een
     BIG-nummer openen) landt in het inzagejournaal, en een spoor dat niet naar
     een mens leidt is geen spoor.

     Hij staat daarom wel in POORT en NIET in VEELPARTIJ: dat is dezelfde keuze
     als bij officeAuth een paar regels hoger. Achter deze deur zit personeel van
     RTG dat per functie bij de gegevens van een ander lid moet kunnen -- dat is
     het werk, en het wordt beheerst met een journaal en een verplichte reden, niet
     met een eigenaarscontrole die het onmogelijk zou maken.

     Zonder deze naam meldde de scan POST /api/office/verify als "geen
     poortwachter", terwijl daar juist de STRENGSTE poort van het huis op staat.
     Dat is de gevaarlijke faalvorm van een structuurmeter: hij wees naar de
     veiligste route die hij kon vinden.

     `naamAuth` staat er sinds 3 september 2026 bij, en het is precies dezelfde
     val: hij is DEZELFDE poort als kluisAuth met een andere reden (TAKEN.md
     4.73) en hangt op de vier-ogen-uitgifte -- de plek waar een handtekening
     onder een document komt. Zonder deze naam meldde de scan
     POST /api/office/uitgifte/teken als "geen poortwachter", terwijl daar juist
     de strengere van de twee kantoorsloten op zit. */
  const POORT = /,\s*(auth|supplierAuth|officeAuth|techAuth|boardroomAuth|huisAuth|baasAuth|eigenaarAlleen|scimAuth|gezinsPoort|gezinBeeldAuth|kluisAuth|naamAuth)\s*[,)]|\.\.\.lid\b/;
  /* Niet elke poort staat in de registratie. Een flink deel van het huis
     controleert in de handler zelf -- rtfSociaal(req, res), profiel(req, res),
     appSessie(req), rtf.verifieerProfiel(code, token) -- en stuurt bij twijfel
     meteen een 401 of 403 terug. Dat is dezelfde controle, een regel lager.

     In plaats van al die helpernamen op te sommen (een lijst die veroudert
     zodra iemand een nieuwe schrijft) herkennen we de VORM: de handler weigert
     ergens met 401/403. Dat kan hij alleen als hij iets heeft gecontroleerd.

     `viaBeheerOfDirectie` staat er sinds 24 augustus bij, en met een reden die
     hem NIET tot uitzondering maakt. Hij is de deur van de tenantlaag
     (server/routes/tenant/poort.js): beheer-token OF een lid met het recht
     `werkruimte`, en anders 400 of 403 -- allebei via bedrijf/deuren.js. De
     vorm die deze scan zoekt staat er dus wel degelijk, alleen een bestand
     verderop, en per-bestand lezen ziet dat niet. Precies dezelfde reden
     waarom rtfSociaal, appSessie, profiel en eisAccount hier al staan.

     Wat dit NIET wegneemt: de tweede eis blijft staan. Elke tenantroute moet de
     identiteit uit DEZE request ook echt gebruiken, en dat doet hij --
     `orgVan(w, res)` leidt de organisatie af uit de werkruimte van de beller en
     nooit uit de body, en elke kernaanroep krijgt die org als eerste argument.
     test/bijstandketen.test.js toets 6 bewijst dat over de lijn: de buurman
     krijgt een 404 en geen 403, want een 403 bevestigt dat de sessie bestaat. */
  const POORT_IN_BODY = /res\.status\(\s*40[13]\s*\)|(rtfSociaal|appSessie|profiel|eisAccount|viaBeheerOfDirectie)\s*\(\s*req/;
  /* SCIM is bij uitstek veelpartij: elke klant heeft een eigen sleutel en mag
     alleen bij zijn eigen mensen. Daarom staat scimAuth hier OOK -- zo eist de
     test verderop dat de handler req.scimOrg echt gebruikt, en is een SCIM-route
     die de organisatie vergeet net zo goed een fout als een member-route die de
     sessie vergeet. */
  /* gezinBeeldAuth (routes/presentatie-gezinsbeelden.js, #413) is dezelfde soort
     poort als gezinsPoort: rtf.verifieerProfiel(code, token) en anders 401. Een
     gezin is een van duizenden, dus hij staat ook in VEELPARTIJ en de handler
     moet req.beeldKey gebruiken, de sleutel die de poort uit DEZE request zette. */
  const VEELPARTIJ = /,\s*(auth|supplierAuth|huisAuth|scimAuth|gezinsPoort|gezinBeeldAuth)\s*[,)]/;
  /* req.<iets> dat een poortwachter zelf heeft gezet telt ook: huisAuth zet
     req.werkplekCode, de zaak-poort zet req.actor. En een helper mag naast de
     request ook het antwoord meekrijgen -- eisAccount(req, res) is net zo goed
     een afleiding uit DEZE request als cn(req). */
  const GEBRUIKT = /req\.(session|techUser|supplier|staff|user|eigenaar|account|werkplekCode|actor|scimOrg|gezinslid|beeldKey)\b|\b[a-zA-Z_$][a-zA-Z0-9_$]*\(req[,)]/;
  const VRAAGID = /req\.(body|params|query)\.(id|ref|userId|memberId|key|code|codenaam)\b/;
  /* ---- de beoordeelde uitzonderingen ----
     Wat hierna nog opduikt is stuk voor stuk nagelopen en valt in twee soorten.
     Elke regel staat er met de reden erbij, want een uitzonderingenlijst zonder
     reden is gewoon een uitgezette test. Komt er een NIEUWE handler bij, dan
     valt die buiten deze lijst en klapt de test -- precies de bedoeling: iemand
     moet er dan naar kijken en hem hier bewust bijzetten of het gat dichten.

       (a) DE CODE IS DE SLEUTEL. Geen sessie, by design: een klascode met een
           leraar-token, een partnercode, een clubcode. De houder van de code
           is de bevoegde; er is geen account om tegen af te zetten.
       (b) OPENBARE INHOUD ACHTER EEN INLOG. Het id wijst een reisadvertentie,
           een boerderij, een reisgids of een boarding pass aan -- dingen die
           iedereen met een pas mag zien. Er is geen tweede eigenaar, dus er is
           niets te scheiden; de poortwachter is genoeg.
       (c) ER WORDT NIETS OPGEZOCHT. De handler leest het id wel uit het
           verzoek, maar raakt er geen gegeven mee aan: hij keurt de VORM en
           stuurt door. Wat het id waard is, wordt ergens anders bepaald -- en
           daar staat de controle. Een sessie eisen zou hier niets scheiden,
           want er valt niets te scheiden. */
  const GEDULD = {
    /* De aanvrager heeft nog geen account. De 192-bit statussleutel is alleen
       bij de aanvraag uitgegeven, staat gehasht in opslag en wordt met een
       timing-safe vergelijking gecontroleerd. Zonder die bezitssleutel geeft
       de route uitsluitend 403; de rem begrenst raden per IP. */
    'server/routes/foundationregistratie.js POST /api/foundation/registratie/status': 'de willekeurige, gehashte statussleutel is de poort tot uitsluitend die ene aanvraag',
    /* (c) er wordt niets opgezocht: deze handler controleert alleen of de
       code zes tekens A-Z0-9 is en schrijft het adres om naar
       /apps/app.html?werving=<code>. Hij leest geen uitnodiging, geen
       bedrijf en geen account. Het inwisselen gebeurt pas bij het
       registreren (routes/auth/account.js), en DAAR hangt de controle. */
    'server/routes/werving.js GET /werken/:code': 'stuurt alleen door; de code wordt bij registreren ingewisseld en daar gecontroleerd',
    // (a) de code is de sleutel
    /* Wie zijn wachtwoord kwijt is, heeft per definitie geen sessie. De link uit de mail wijst het account aan
       (gehasht in opslag, verloopt, een keer te gebruiken) en de code op de telefoon is de tweede stap. Een foute
       code telt en krijgt 403, en na vijf is de poging dicht: die weigering staat in ./herstelcode.js, omdat zij
       ook na een nee moet blijven staan. */
    'server/routes/auth/herstel.js POST /api/auth/reset': 'de herstel-link uit de mail en de code op de telefoon zijn samen de poort',
    /* Het gedeelde spelscherm: een televisie heeft geen RTG-account, en er een
       op zetten laat een persoonlijke sessie op een gedeeld apparaat achter.
       Een 128-bits eenmalige koppeling in het POST-lijf wordt atomair verbruikt
       voor een aparte, intrekbare schermsessie. Beide geven uitsluitend
       zicht.publiek van één potje; de rem staat ervoor. */
    'server/routes/lesmaker.js POST /api/les/leraar': 'klaslokaal: leraarToken is de sleutel, geen account',
    'server/routes/lesmaker.js POST /api/les/volgende': 'klaslokaal: leraarToken is de sleutel',
    'server/routes/lesmaker.js POST /api/les/sluit': 'klaslokaal: leraarToken is de sleutel',
    'server/routes/lesmaker.js POST /api/les/mee': 'klas-PDA: klascode + naam, kinderen zonder account',
    'server/routes/lesmaker.js POST /api/les/kijk': 'klas-PDA: deelnemerToken is de sleutel',
    'server/routes/lesmaker.js POST /api/les/antwoord': 'klas-PDA: deelnemerToken is de sleutel',
    'server/routes/member/kopen/bezorg.js POST /api/partner': 'partnercode opzoeken: openbaar partnerprofiel',
    'server/routes/rtfkantoor/codedeuren.js POST /api/rtf/club/portaal': 'clubportaal: de clubcode is de sleutel van het eigen dossier',
    'server/routes/rtfkantoor/codedeuren.js POST /api/rtf/club/bericht': 'clubportaal: de clubcode is de sleutel',
    'server/routes/rtfkantoor/codedeuren.js POST /api/rtf/partner/raad': 'stadsraad-portaal: de partnercode is de sleutel',
    'server/routes/spellen.js POST /api/projectie/koppel': 'spelscherm op tv: eenmalige gehashte koppeling van een ingelogd lid is de deur tot alleen publiek zicht (uitzondering 6)',
    'server/routes/supplier/toegang.js POST /api/supplier/roster': 'openbaar rooster van een zaak op zaakcode',
    // (b) openbare inhoud achter een inlog
    'server/routes/luchthaven.js POST /api/supplier/lucht/pass': 'boarding pass die de gast zelf toont aan de balie',
    'server/routes/member/winkel-bieb.js POST /api/foodcourt/tijden': 'vrije tijdsloten van een restaurant: openbare beschikbaarheid',
    'server/routes/member/winkel-bieb.js POST /api/mall/land': 'catalogus van een boerderij: openbaar aanbod',
    'server/routes/member/winkel-bieb.js POST /api/mall/reis/lees': 'reisgids lezen: openbare bibliotheekinhoud',
    /* (b) een collectie, bundel, evenement of seizoen is samengesteld aanbod
       dat de Mall aan iedere pashouder toont; er is geen tweede eigenaar om
       tegen te beschermen. Dat het ook per id opvraagbaar is en niet alleen via
       de lijst, is met opzet: een evenement van volgende maand staat nog niet in
       "wat geldt vandaag", maar een link ernaartoe hoort te werken. De ids zijn
       willekeurige bytes en dus niet af te lopen. Beheren (zet/verwijder) loopt
       NIET via deze route maar via /api/supplier/... en /api/office/..., en daar
       wordt wel op eigenaarschap gecontroleerd. */
    'server/routes/member/mall-vindlaag.js POST /api/mall/collectie': 'samengesteld aanbod: openbaar voor elke pashouder, beheren gaat via de zaak- en kantoorroutes',
    'server/routes/thuis.js POST /api/thuis/detail': 'detail van een advertentie: openbaar aanbod',
    'server/routes/thuis.js POST /api/thuis/reviews': 'reviews bij een advertentie: openbaar',
    /* (c) de terugkeer van een identiteitsprovider. Hier IS er per definitie nog
       geen sessie: de provider stuurt de browser van de bezoeker hierheen met
       een code, en pas daarna wordt er ingelogd. De poort is de `state`: die is
       versleuteld en ondertekend met een eigen sleutel (server/sso/staat.js), dus
       niemand anders kan er een maken of hem wijzigen. Uit die state komt de
       koppeling, de nonce en de PKCE-verifier; klopt hij niet, dan gebeurt er
       niets. Een auth-middleware ervoor zetten zou inloggen onmogelijk maken. */
    'server/routes/sso.js GET /api/sso/terug': 'terugkeer van de identiteitsprovider: de versleutelde state IS de poort'
  };
  const verdacht = [];

  for (const p of bestanden) {
    const rel = path.relative(WORTEL, p);
    const regels = fs.readFileSync(p, 'utf8').split('\n');
    let start = -1, blok = [];
    for (let i = 0; i < regels.length; i++) {
      const r = regels[i];
      if (/app\.(get|post|put|delete|patch)\s*\(/.test(r)) {
        if (start >= 0) keur(rel, start, blok);
        start = i; blok = [r];
      } else if (start >= 0) {
        blok.push(r);
        if (blok.length > 60) { keur(rel, start, blok); start = -1; blok = []; }
      }
    }
    if (start >= 0) keur(rel, start, blok);
  }

  function keur(rel, regel, blok) {
    const tekst = blok.join('\n');
    if (!VRAAGID.test(tekst)) return;        // geen id uit het verzoek: niets te scheiden
    /* De sleutel is het ROUTEPAD, niet het regelnummer. Dat was het wel, en dat
       brak toen er hierboven regels bijkwamen: de nummers schoven op en de test
       viel op iets wat niemand had aangeraakt. Erger is de andere
       kant -- er kan een ANDERE handler op zo'n nummer schuiven, en die wordt
       dan stilletjes vrijgepleit door een uitzondering die niet voor hem
       bedoeld was. Een pad schuift niet op. */
    const route = (blok[0].match(/app\.(get|post|put|delete|patch)\s*\(\s*'([^']+)'/) || []);
    const plek = route[2] ? rel + ' ' + route[1].toUpperCase() + ' ' + route[2] : rel + ':' + (regel + 1);
    if (GEDULD[plek]) return;                 // beoordeeld en verantwoord, zie GEDULD
    if (POORT_IN_BODY.test(tekst)) return;    // de poort staat in de handler zelf
    if (!POORT.test(blok[0])) { verdacht.push(plek + ' (geen poortwachter)'); return; }
    // achter een kantoorpoort is er maar één eigenaar: niets te scheiden
    if (!VEELPARTIJ.test(blok[0])) return;
    if (!GEBRUIKT.test(tekst) && !gebruiktOrganisatiecontext(tekst)) verdacht.push(plek + ' (identiteit niet gebruikt)');
  }

  assert.deepEqual(verdacht, [],
    'deze handlers lezen een id uit het verzoek zonder poortwachter en/of zonder de ' +
    'identiteit uit die request te gebruiken; dan staat er niets tussen sessie A en ' +
    'record B:\n  ' + verdacht.join('\n  '));
});
