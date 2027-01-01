/* Gedeeld testgereedschap: start een echte server op een GEGARANDEERD vrije
   poort en wacht robuust tot hij gezond is. Zo botsen parallelle of snel
   opeenvolgende tests niet meer op dezelfde poort (de oude oorzaak van
   sporadische "fetch failed"), en kan de suite weer met concurrency draaien. */
const { randomUUID } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const dekkingsvang = require('./lib/dekkingsvang');
const { isBrowserruis } = require('../scripts/lib/browserruis');

/* DE BROWSER VOOR EEN SCHERMTOETS, en waarom dit hier staat en niet 32 keer.

   EEN GEVONDEN PAKKET IS NIET HETZELFDE ALS EEN WERKENDE BROWSER, en dat is
   precies waar dit op stukliep. Tweeendertig e2e-bestanden droegen elk een eigen
   `laadPlaywright()` -- in zes verschillende varianten -- die zo begon:

       try { return require('playwright') } catch (e) {}
       try { const eigen = require('../server/lib/browser'); ... } catch (e) {}

   Het pakket staat er, dus de eerste regel slaagt altijd en de tweede werd nooit
   bereikt. Alleen: het pakket wijst naar een chromium-build die er niet staat
   (`chromium-1234` terwijl 1194 geinstalleerd is). Elke toets in die 32
   bestanden viel daardoor om op een INSTALLATIEBANNER van Playwright, en die
   ziet eruit als een omgevingsmelding en niet als een rode toets.

   Wat dat kostte: de zes bestanden die de werktafel bewaken konden niet meer
   zakken. Een hernoeming in de bank (Bedieningspaneel -> Instellingen) stond
   twee commits lang stuk zonder dat iets rood werd -- LAT.md regel 2, een toets
   die je niet hebt zien zakken is geen toets.

   De reparatie is een regel: neem het pakket alleen als zijn binary er ECHT
   staat, en val anders terug op onze eigen driver (server/lib/browser, CDP over
   een pipe, geen dependency). Waar Playwright netjes geinstalleerd is verandert
   er niets. */
/* De vindwijze staat in scripts/lib/scherm.js, want scripts/a11y.js heeft hem
   ook nodig en twee laders van dezelfde browser lopen uiteen (LAT.md regel 4).
   Daar staat ook wat er hier tweeendertig keer misging. */
/* EEN LADER VOOR ALLE SCHERMTOETSEN. laadScherm() was de ene helft van een
   dubbeling en laadBrowser() de andere; ze kwamen uit twee takken die allebei
   dezelfde 94-voudige kopie opruimden. Hier komen ze samen: laadBrowser doet
   het werk (hij probeert te STARTEN, niet te laden), laadScherm is de naam
   waaronder drieendertig toetsen hem al aanroepen. scripts/lib/scherm.js blijft
   bestaan voor scripts/a11y.js, dat buiten test/ draait. */
const laadScherm = (opties) => laadPlaywright(opties);

// Een vrije poort van het besturingssysteem: bind op 0, lees de toegewezen
// poort, laat hem meteen weer los en geef hem door aan de kindserver.
function vrijePoort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
}

/* EEN REEKS AANEENGESLOTEN VRIJE POORTEN, BUITEN HET EFEMERE BEREIK.

   Voor een fixture die uit EEN poort meer poorten afleidt (het trio: PORT, en
   RTG_TRIO_BASIS+0..2 voor de drie servers). vrijePoort() bewijst alleen die
   ene, en de afgeleide buren liggen precies verkeerd: op Linux geeft bind(0)
   bij voorkeur ONEVEN poorten en krijgt een uitgaande connect() bij voorkeur
   EVEN bronpoorten (raakt een helft op, dan valt de kernel op de andere
   terug), dus poort+1 en poort+3 zitten in de bronpoortruimte van elke fetch()
   van elke toets die tegelijk draait. Een clientsocket die daar nog staat
   (open keep-alive, of 60 s TIME_WAIT nadat de client als eerste sloot) laat
   de listen() van server 1 zakken met EADDRINUSE; de hoofd herstart hem dan
   om de 2 s en wacht 30 + 10 s voordat hij verder gaat -- hij logt dat wel,
   maar de toets las zijn regels niet -- en de telling van
   test/trio-wees.test.js viel in CI in het herstartgat van die server
   (5 !== 6, 24 september 2026 -- drie keer onafhankelijk gereproduceerd, zie
   de kop van dat bestand).

   Daarom twee dingen tegelijk. De reeks ligt BUITEN ip_local_port_range: daar
   landt nooit een bind(0) en nooit een autobind, dus die klasse botsingen
   bestaat er niet -- een bindproef binnen het bereik verkleint alleen het
   venster (server 1 bindt pas seconden na de spawn). En alle n poorten worden
   TEGELIJK gebonden op 0.0.0.0, want dat ziet ook een 127.0.0.1-luisteraar van
   een andere toets; bij een botsing komt er een nieuwe basis. De poorten gaan
   pas los vlak voor de teruggave, dus de aanroeper spawnt meteen.

   RESTRISICO, UITGESCHREVEN. Spawnen is niet binden: server 1 bindt pas ~3,6 s
   na het loslaten (de hoofd start hem na zijn eigen listen), servers 2 en 3 pas
   ~7 s later. In dat venster kan een TWEEDE kiezer in een ander proces (een
   andere toets in dezelfde scherf) dezelfde basis trekken; de bindproef dekt
   het proefmoment en niet het venster. De kans is klein (twee reeksen van 4 en
   14 op ~12.700 bases) en de uitkomst is luid -- EADDRINUSE in de laatste regels
   van de hoofd, die elke melding meedraagt -- dus dit is bewust niet met een
   slot in os.tmpdir() dichtgezet. Wie het wel wil: een atomaire mkdirSync per
   basis, met een TTL, is de goedkoopste vorm. */
const EFEMEER_STANDAARD = [32768, 60999];
const EFEMEER_BESTAND = '/proc/sys/net/ipv4/ip_local_port_range';
/* `lees` is injecteerbaar, zodat een toets een andere kernelinstelling kan
   voorleggen zonder aan de machine te komen (test/poortreeks.test.js).

   EEN GESLAAGDE LEZING WORDT VERTROUWD. De kernel weigert zelf alles wat niet
   kan (lo onder ip_unprivileged_port_start, hi onder lo), dus wat in /proc
   staat is echt; hier wordt alleen nog getoetst dat het twee gehele getallen
   in 1..65535 zijn met hi boven lo. De eerste versie eiste `lo > 1024` en
   behandelde daarmee de gangbare tuning "1024 65535" (1024 is de standaard
   ondergrens van de kernel, en precies wat hosts met veel uitgaande
   verbindingen instellen) als leesfout: die ECHTE lezing viel stil terug op de
   Linux-standaard, en dan koos de reeks 20000-32767 -- middenin het werkelijke
   efemere bereik -- terwijl toets 0 van trio-wees groen bleef, want die meet de
   helper tegen zichzelf (reviewronde 24 september 2026). */
function efemeerBereik(lees) {
  try {
    const tekst = (lees || (() => fs.readFileSync(EFEMEER_BESTAND, 'utf8')))();
    const [lo, hi] = String(tekst).trim().split(/\s+/).map(Number);
    if (Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && hi > lo && hi <= 65535) return [lo, hi];
  } catch (e) {
    /* Geen /proc (macOS, FreeBSD): terugval op de Linux-standaard. Alleen voor
       macOS is dat onderbouwd (49152-65535 ligt boven het onderste venster); op
       FreeBSD (10000-65535) niet -- maar de botsingsklasse hierboven is
       Linux-bindsemantiek, dus daar telt alleen dat de reeks vrij en
       aaneengesloten is, en dat bewijst de bindproef ook zonder bereik. */
  }
  return EFEMEER_STANDAARD;
}
const bindProef = (p) => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.unref();
  s.on('error', reject);
  s.listen(p, '0.0.0.0', () => resolve(s));
});
/* `opties.bereik` vervangt de kernellezing -- alleen voor een toets die wil zien
   wat deze functie doet bij een bereik dat deze machine niet heeft. */
async function vrijePoortReeks(n, opties) {
  const [lo, hi] = (opties && opties.bereik) || efemeerBereik();
  const ONDER = 20000;                       // onder de 20000 wonen de vaste diensten (3000-3003, 5432, 6379)
  const BOVEN = 65535;
  if (!(n > 0)) throw new Error('vrijePoortReeks: n moet positief zijn');
  /* Eerst onder het bereik (de Linux-standaard laat daar 12.000 poorten vrij),
     en pas als dat venster er niet is of dertig keer bezet blijkt erboven
     (tuning "1024 61000"). Is er geen van beide, dan bestaat er op deze host
     geen poort waar nooit een autobind landt, en dat zeggen we hardop: een reeks
     die stil in het bereik valt is de flake in een nieuwe jas. */
  const vensters = [];
  if (lo - n > ONDER) vensters.push([ONDER, lo - n]);          // basis + n - 1 < lo
  if (BOVEN - n > hi) vensters.push([hi + 1, BOVEN - n]);      // basis + n - 1 < 65535
  if (!vensters.length) {
    throw new Error('vrijePoortReeks: ip_local_port_range ' + lo + '-' + hi + ' laat geen ' + n +
      ' poorten buiten het efemere bereik over (boven ' + ONDER + '); op deze host is de poortbotsing niet te vermijden');
  }
  for (let poging = 0; poging < 60; poging++) {
    const [van, tot] = vensters[Math.min(Math.floor(poging / 30), vensters.length - 1)];
    const basis = van + Math.floor(Math.random() * (tot - van + 1));
    const open = [];
    try {
      for (let i = 0; i < n; i++) open.push(await bindProef(basis + i));
    } catch (e) {
      for (const s of open) s.close();
      continue;                                // iets staat er al; een andere basis
    }
    await Promise.all(open.map(s => new Promise(r => s.close(r))));
    return Array.from({ length: n }, (_, i) => basis + i);
  }
  throw new Error('vrijePoortReeks: na 60 pogingen geen ' + n + ' aaneengesloten vrije poorten buiten ' + lo + '-' + hi);
}

/* Start server/server.js (of een ander script) en wacht tot hij gezond is.
   Geeft { child, base, port } terug. Gooit als de server niet gezond wordt.

   Belangrijk: tussen het vrijgeven van de poort en het binden door de kindserver
   zit een gaatje waarin een parallelle test dezelfde poort kan krijgen. Dan
   antwoordt op onze poort de server van een ANDERE test (met andere env!) en
   crasht ons eigen kind op EADDRINUSE. Daarom checken we via /api/health dat de
   pid van de antwoordende server echt ons kind is, en proberen we bij een
   verloren poort gewoon opnieuw op een verse poort. */
async function startServer(opts = {}) {
  let laatste;
  for (let poging = 0; poging < 3; poging++) {
    try { return await startEens(opts); }
    catch (e) {
      laatste = e;
      if (!/stopte tijdens opstarten/.test(e.message)) throw e; // echte startfout: niet maskeren
    }
  }
  throw laatste;
}

/* Strenge poort: een geslaagde test mag de server nooit een echte fout laten
   loggen -- een uncaughtException, een niet-opgevangen belofte (unhandledRejection),
   of een onverwachte 5xx uit een route (een geworpen fout -> 500). Die glippen
   anders stil door, want de test checkt alleen zijn eigen verzoeken. We lezen de
   stderr van elke kind-server mee, tonen hem gewoon, en onthouden zulke regels.
   Aan het eind van de testrun faalt het proces (exit 1) als er ook maar één is
   geweest. Client-invoerfouten (400/413 via de express error-middleware) tellen
   NIET mee -- die markeert de server niet als serverfout -- zodat normale negatieve
   tests gewoon blijven werken. */
const serverUitzonderingen = [];
const FATAAL = /"bron":"(uncaughtException|unhandledRejection)"|"serverfout":true/;

/* EEN STORING DIE JE ZELF UITLOKT, en waarom daar een deur voor is die niet
   openblijft staan.

   De poort hierboven laat een toetsbestand zakken zodra een kindserver een echte
   5xx logt. Dat is goed, en het maakt een hele klasse toetsen onmogelijk: wie wil
   BEWIJZEN dat een storing ergens aankomt -- in een teller, in een alarm, in een
   logregel -- moet er een veroorzaken. test/metingpoort.test.js doet dat om aan te
   tonen dat `rtg_fouten_totaal` werkelijk oploopt (TAKEN.md 7.10), en zonder deze
   deur zou zo'n toets alleen met een eigen spawn kunnen bestaan -- naast de helper
   om, en daarmee ook naast alles wat de helper verder bewaakt.

   TWEE DINGEN HOUDEN HEM EERLIJK, en zonder die twee is dit gewoon een dempknop:

     1. De verwachting is SMAL. Je geeft een patroon op; alleen regels die daaraan
        voldoen worden niet meegeteld. Al het andere zakt gewoon.
     2. Een verwachting die NIET uitkomt, laat de toets net zo hard zakken. Zeg je
        "ik ga hier een storing uitlokken" en gebeurt dat niet, dan is er iets
        anders mis dan je dacht -- en dat is precies de situatie waarin een toets
        stilletjes niets meer bewijst.

   De regel wordt nog steeds gewoon getoond op stderr. Wat hier verandert is of hij
   de run laat zakken, niet of je hem ziet. */
const verwachteFouten = [];
function verwachtServerfout(patroon, waarom) {
  wapenStrengePoort();
  verwachteFouten.push({ patroon, waarom: waarom || String(patroon), geraakt: 0 });
}
const verwachtingVoor = (regel) => verwachteFouten.find(v => v.patroon.test(regel));

let poortGewapend = false;
function wapenStrengePoort() {
  if (poortGewapend) return;
  poortGewapend = true;
  process.on('exit', () => {
    /* Een verwachting die nooit is uitgekomen, is zelf een gezakte bewering. */
    const gemist = verwachteFouten.filter(v => !v.geraakt);
    if (gemist.length) {
      const wie = require('path').basename(process.argv[1] || 'onbekend');
      process.stderr.write('\n\x1b[31mSTRENGE POORT (' + wie + '): ' + gemist.length +
        ' verwachte serverfout(en) zijn NOOIT opgetreden. De run faalt.\x1b[0m\n');
      for (const v of gemist) process.stderr.write('  - verwacht maar niet gezien: ' + v.waarom + '\n');
      if (!process.exitCode) process.exitCode = 1;
    }
    if (!serverUitzonderingen.length) return;
    /* WELK TOETSBESTAND, en dat stond er niet. In een volle, parallelle run
       schrijven tientallen kindprocessen door elkaar heen; deze melding kwam dan
       tussen de regels van vier andere bestanden terecht en de TAP-uitslag zei
       alleen "not ok test/x.test.js -- exitCode 1", terwijl al zijn subtoetsen
       ok waren. Dat kost een half uur zoeken in een logbestand van 55.000
       regels, en dat is een keer gebeurd: twee bestanden leken flaky onder
       belasting en waren in werkelijkheid slachtoffer van EEN ontbrekende naam
       in GRENZEN.json. Een meter die niet zegt waar hij aansloeg, laat je de
       verkeerde oorzaak verzinnen (LAT.md regel 1). */
    const wie = require('path').basename(process.argv[1] || 'onbekend');
    process.stderr.write('\n[31mSTRENGE POORT (' + wie + '): ' + serverUitzonderingen.length +
      ' server-uitzondering(en) tijdens de tests (uncaught/unhandled). De run faalt.[0m\n');
    for (const r of serverUitzonderingen.slice(0, 10)) process.stderr.write('  - ' + r + '\n');
    if (serverUitzonderingen.length > 10)
      process.stderr.write('  ... en nog ' + (serverUitzonderingen.length - 10) + ' die hier niet passen\n');
    if (!process.exitCode) process.exitCode = 1;
  });
}
function luisterOpFouten(child) {
  wapenStrengePoort();
  let rest = '';
  child.stderr.on('data', (buf) => {
    process.stderr.write(buf); // gewoon tonen, net als 'inherit'
    rest += buf.toString();
    const regels = rest.split('\n'); rest = regels.pop();
    for (const regel of regels) {
      if (!FATAAL.test(regel)) continue;
      const verwacht = verwachtingVoor(regel);
      if (verwacht) { verwacht.geraakt++; continue; }   // uitgelokt en aangekondigd: geen reden om te zakken
      serverUitzonderingen.push(regel.trim().slice(0, 300));
    }
  });
}

/* HOEVEEL GEDULD BIJ EEN OPSTART -- op EEN plek, want hij stond er twee keer.

   De schaling hieronder woonde binnen startEens(). test/domeinalleen.test.js
   start zijn servers zelf (hij zet RTG_DOMAINS en kan de helper dus niet
   gebruiken) en had een eigen wacht met een VASTE 25000 ms -- precies het getal
   dat hier al als te krap staat opgeschreven. Op 19 augustus 2026 zakte hij
   daarop in een volle suite, met een levend kindproces en een belasting van 8,5
   op vier kernen; los gedraaid op een rustige machine drie keer groen. Dat is
   dezelfde fout die deze schaling ooit heeft opgelost, in een tweede kopie
   (LAT.md regel 4: een regel op twee plekken loopt uit elkaar).

   De eerste versie deed Math.round(druk), en dat was te grof: bij een
   genormaliseerde belasting van 0,7 tot 0,9 -- een machine die bijna vol staat
   -- rondde dat af op 1 en bleef het geduld op 25 seconden. Zeventig toetsen
   zakten daarop, allemaal met een LEVEND kindproces. Een server die opstart doet
   echt werk (SQLite, seed, sleutels), dus "bijna vol" is al genoeg om hem over
   de grens te duwen. Vandaar 1 + druk: elke bezette kern telt meteen mee in
   plaats van pas bij een hele. */
function opstartGeduld(basisMs) {
  const kernen = Math.max(1, os.cpus().length);
  const druk = os.loadavg()[0] / kernen;                       // 1 = precies vol
  const extra = Math.min(5, Math.max(1, Math.ceil(1 + druk)));
  return { druk, kernen, extra, ms: (basisMs || 25000) * extra };
}

async function startEens(opts) {
  const script = opts.script || path.join(__dirname, '..', 'server', 'server.js');
  // Standaard wachten op /api/ready, niet alleen /api/health: sinds de
  // opslag-poortwachter geeft de server 503 op alle API's tot de opslag echt
  // geladen is (belangrijk in Postgres-modus), en een test die meteen na
  // "gezond" een API aanroept zou daarop stranden.
  const wachtPad = opts.wachtPad || '/api/ready';
  /* Een PostgreSQL-server luistert al terwijl de gedeelde projecties nog
     worden geladen. In die stand is /health bewust groen en /ready bewust
     rood. De oude vaste vijf seconden hieronder waren op een volle CI-run te
     kort en gaven vervolgens de eerste productcall een willekeurige 503.
     Alleen PG vraagt daarom de volledige, reeds begrensde opstartlus af; voor
     lokale fixtures blijft het historische helpergedrag intact. */
  const wachtOpPg = Boolean(
    (opts.env && (opts.env.DATABASE_URL || opts.env.PG_URL)) ||
    process.env.DATABASE_URL || process.env.PG_URL
  );
  /* HOE LANG WACHTEN WE, EN WAT ZEGGEN WE ALS HET NIET LUKT.

     Deze grens is al twee keer opgehoogd (15s -> 25s) en werd allebei de keren
     opgehoogd om dezelfde reden: onder volle belasting boot een server trager
     dan de teller toestond. Dat is geen defect maar drukte, en toch stond er dan
     "server werd niet gezond" -- een zin die leest als "de server is stuk". Die
     ene zin heeft in deze codebase inmiddels meer dan een uur zoekwerk gekost
     naar een fout die er niet was.

     Twee dingen zijn daarom veranderd. Het geduld schaalt nu mee met de
     belasting van de machine (zie opstartGeduld hierboven): de basis is 25
     seconden en de factor loopt met de druk mee, tot vijf keer op een machine
     die vol staat. Die factor is minimaal twee zodra er uberhaupt iets draait --
     `Math.ceil(1 + druk)` -- en dat is met opzet: een boot doet echt werk. Hier
     stond nog "op een rustige machine blijft het 25 seconden", en dat klopte
     sinds die wijziging niet meer. En als het dan alsnog niet
     lukt, ZEGT de fout wat er aan de hand was -- leefde het kindproces nog, hoe
     lang is er gewacht, en hoe zwaar stond de machine. Een levend kind plus een
     hoge belasting is drukte; een gestopt kind is een echt defect. Dat verschil
     hoort in de melding te staan en niet in het hoofd van wie hem leest. */
  const { druk, kernen, extra } = opstartGeduld();
  const pogingen = opts.pogingen || 250 * extra;
  const gestart = Date.now();
  const port = await vrijePoort();
  const base = 'http://127.0.0.1:' + port;
  // Zonder eigen stderr-optie vangen we de stderr op (pipe) om de strenge poort te
  // voeden; met een expliciete optie (een test die stderr zelf inspecteert) blijft
  // het gedrag ongewijzigd.
  const eigenStderr = opts.stderr && opts.stderr !== 'inherit';
  /* ISOLATIE IS DE STANDAARD, GEEN AFSPRAAK.

     Elke toets hoorde zelf een verse RTG_DATA_DIR mee te geven, en dat deden er
     acht niet. Die acht draaiden dus op server/data/ -- de ECHTE datamap van de
     ontwikkelinstallatie. Twee gevolgen, allebei stil: de toets vervuilt de
     installatie (aannames, sollicitaties, leden), en de installatie vervuilt de
     toets. Zo zakte test/menselijkebanen.test.js op "KIKUNOI: 3 mensen terwijl
     de seed er 2 belooft" -- de derde was een aanname die een EERDERE testronde
     in de echte datamap had achtergelaten. Vijf commits terug gezocht naar een
     oorzaak die in geen enkele commit zat.

     Een regel die alleen werkt als iedereen hem onthoudt, is een voornemen
     (LAT.md). Dus krijgt elke kindserver nu STANDAARD een eigen verse map, en
     wordt die bij het einde van het kind opgeruimd. Wie juist WIL delen -- een
     herstart-toets, een multi-instance-toets -- geeft RTG_DATA_DIR expliciet
     mee, precies zoals die toetsen altijd al deden; en staat hij in de
     omgeving van de aanroeper (een losse run met RTG_DATA_DIR=...), dan wint
     die ook. */
  const eigenMap = (opts.env && ('RTG_DATA_DIR' in opts.env)) || process.env.RTG_DATA_DIR
    ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-toets-'));
  /* In dekkingsmodus krijgt het kind de dekkingsvang mee, zodat stop() zijn
     dekking kan laten wegschrijven voor de SIGKILL (test/lib/dekkingsvang.js).
     Daarbuiten is vang null en verandert hier niets. */
  const vang = dekkingsvang.plan({ ...process.env, ...(opts.env || {}) });
  const child = spawn(process.execPath, vang ? [...vang.args, script] : [script], {
    /* RTG_TOETS: welke toets deze server start. De server schrijft dat mee in
       het schermjournaal, zodat scripts/schermen.js een VEEGTOETS (een die
       honderd schermen even aantikt) kan onderscheiden van een toets die de
       weg van een app werkelijk aflegt. Zonder die naam zag dat journaal
       alleen "geopend", en dan staat de meter na de eerste veegronde op nul en
       zegt hij voorgoed "in orde" -- precies de vorm waar LAT-regel 10 voor
       waarschuwt. */
    env: {
      /* toetsen doorlopen de hele herstelstroom; op een echte server staat
         deze vlag uit en komt er nooit een link of code in een antwoord. In
         een PRODUCTIEtoets dus ook niet: de productiekeuring weigert hem
         (config/productie-lokaal.js), net als RTG_DEMO hieronder. */
      ...(((opts.env || {}).NODE_ENV) === 'production' ? {} : { RTG_DEV_LINKS: '1' }),
      /* Een toetsserver hoort bij deze machine: de loopback. In de toetsstand
         dwingt de server dat zelf af (server/config/omgeving.js); voor een toets
         die NODE_ENV=development meegeeft is dit het bewijs van een lokale
         installatie dat RTG_DEV_LINKS hierboven vraagt (CONFIG P1-2). Een toets
         die een ander adres wil, geeft RTG_BIND zelf mee. */
      RTG_BIND: '127.0.0.1',
      /* De meeste toetsen leunen op de demo-stand (vaste inlog, bekend
         eigenaarsaccount). Op een echte server staat die UIT tenzij iemand hem
         aanzet -- hij stond aan zolang NODE_ENV niet gezet was, en dat zette het
         wachtwoord van de eigenaar bij elke start terug op een waarde uit de repo.

         MAAR NIET IN EEN PRODUCTIETOETS. Wie NODE_ENV=production meegeeft wil
         juist bewijzen dat de grendels dichtzitten, en de config weigert dan
         terecht te starten met RTG_DEMO=1. Deze standaard zette zulke toetsen
         stil om. */
      ...(((opts.env || {}).NODE_ENV) === 'production' ||
        Object.prototype.hasOwnProperty.call(opts.env || {}, 'RTG_DEMO') ||
        Object.prototype.hasOwnProperty.call(opts.env || {}, 'RTG_MAGNAAT_TEST')
        ? {} : { RTG_MAGNAAT_TEST: '1' }),
      ...process.env, NODE_ENV: 'test',
      // Toetsleden loggen met een wachtwoord in zonder toestel; de productiestandaard (verplicht, A-P1-04) hoort alleen in de toetsen die dat zelf bewijzen.
      RTG_BEZITSBEWIJS: process.env.RTG_BEZITSBEWIJS || 'aanbevolen',
      RTG_TOETS: path.basename(String(process.argv[1] || 'onbekend')),
      ...(eigenMap ? { RTG_DATA_DIR: eigenMap } : {}),
      ...(opts.env || {}), ...(vang ? vang.env : {}), PORT: String(port)
    },
    stdio: ['ignore', 'ignore', eigenStderr ? opts.stderr : 'pipe']
  });
  dekkingsvang.onthoud(child, vang);
  if (!eigenStderr) luisterOpFouten(child);
  /* De eigen map gaat weg zodra het kind weg is -- ook bij SIGKILL, want 'exit'
     vuurt altijd. Alleen wat de helper zelf aanmaakte; een meegegeven map is
     van de toets en blijft van de toets. */
  if (eigenMap) child.on('exit', () => {
    try { fs.rmSync(eigenMap, { recursive: true, force: true }); } catch (e) { /* al weg */ }
  });
  for (let i = 0; i < pogingen; i++) {
    if (child.exitCode != null) throw new Error('server stopte tijdens opstarten (exit ' + child.exitCode + ')');
    try {
      const r = await fetch(base + '/api/health', { headers: { 'X-Forwarded-Proto': 'https' } });
      if (r.ok) {
        const d = await r.json().catch(() => ({}));
        if (d.pid === child.pid) {
          // echt onze server; eventueel nog even wachten op het gevraagde pad
          if (wachtPad !== '/api/health') {
            /* PostgreSQL blijft binnen de ENE opstartgrens hierboven pollen.
               Hier geen tweede lus van vijf seconden nesten: bij een echte
               blokkade zou 500 buitenpogingen anders ruim veertig minuten
               kunnen duren in plaats van de bedoelde, belastingsgeschaalde
               grens. */
            if (wachtOpPg) {
              const w = await fetch(base + wachtPad, { headers: { 'X-Forwarded-Proto': 'https' } }).catch(() => null);
              if (!w || !w.ok) { await new Promise(r2 => setTimeout(r2, 100)); continue; }
              return { child, base, port };
            }
            for (let j = 0; j < 50; j++) {
              const w = await fetch(base + wachtPad, { headers: { 'X-Forwarded-Proto': 'https' } }).catch(() => null);
              if (w && w.ok) break;
              await new Promise(r2 => setTimeout(r2, 100));
            }
          }
          return { child, base, port };
        }
        // een vreemde server op onze poort: ons kind gaat zo op EADDRINUSE af,
        // de exitCode-check hierboven vangt dat en we beginnen op een verse poort
      }
    } catch (e) { /* nog niet op; opnieuw proberen */ }
    await new Promise(r => setTimeout(r, 100));
  }
  const leefde = child.exitCode == null;
  const seconden = Math.round((Date.now() - gestart) / 1000);
  const nu1 = (os.loadavg()[0] / kernen).toFixed(1);
  try { child.kill('SIGKILL'); } catch (e) {}
  throw new Error('server werd niet gezond op ' + base
    + ' na ' + seconden + 's; het kindproces ' + (leefde ? 'LEEFDE nog' : 'was al gestopt')
    + ', belasting ' + nu1 + 'x de kernen'
    /* De grens voor "dit is drukte" ligt bewust LAAG (0,6 van de kernen) en niet
       op 1. Een machine hoeft niet vol te staan om een opstartende server over
       de 25 seconden te duwen; bij 0,7 gebeurde het al zeventig keer. Liever een
       keer ten onrechte "drukte" suggereren dan iemand een uur laten zoeken naar
       een defect dat er niet is -- dat is hier al twee keer gebeurd. */
    + (leefde && Number(nu1) > 0.6
      ? ' -- dit ziet eruit als DRUKTE, niet als een defect: draai deze toets los om het te bevestigen.'
      : ''));
}

/* EEN STOP DIE STIL NIETS DOET, IS GEEN STOP.

   Hier stond `if (child) try { child.kill('SIGKILL'); } catch (e) {}`. Wie het
   hele resultaat van startServer meegaf -- `stop(srv)` in plaats van
   `stop(srv.child)` -- raakte een object zonder .kill: de TypeError verdween in
   de catch en de server bleef gewoon draaien. De testrunner wacht dan op een
   kindproces dat niemand doodt, en de toets "hangt" zonder dat er iets stuk is.
   Dat is me met test/wings.e2e.js precies overkomen (dat bestand is er niet meer,
   de wings zijn verwijderd; de les eronder blijft) en het kostte twee runs van
   een kwartier voordat ik doorhad dat het aan de aanroep lag.

   Nu accepteert hij beide vormen (het kind of het hele resultaat), en een
   argument waar niets mee te stoppen valt is een FOUT in plaats van stilte. De
   catch blijft alleen om een proces dat al weg is, en dat is geen probleem. */
function stop(watDanOok) {
  if (!watDanOok) return;
  const kind = typeof watDanOok.kill === 'function' ? watDanOok
    : (watDanOok.child && typeof watDanOok.child.kill === 'function' ? watDanOok.child : null);
  if (!kind) throw new TypeError('stop() kreeg iets zonder .kill: geef het kindproces mee (of het resultaat van startServer).');
  dekkingsvang.vang(kind); // alleen in dekkingsmodus; anders meteen terug
  try { kind.kill('SIGKILL'); } catch (e) { /* al weg: prima */ }
}

/* Een NETTE stop: SIGTERM, en wachten tot het proces echt weg is.

   Het verschil met stop() is geen detail. SIGKILL is een stroomstoring: de
   server krijgt geen kans zijn write-behind te spoelen. SIGTERM is een DEPLOY:
   hij hoort zijn laatste staat weg te schrijven voordat hij afsluit. Wie het
   verschil niet maakt, toetst met een stroomstoring een garantie die alleen
   over herstarts gaat -- of andersom, en dan slaagt de toets om de verkeerde
   reden.

   Wacht ten hoogste `ms` en pakt daarna alsnog door met SIGKILL, zodat een
   hangende afsluiting de suite niet laat staan. */
function stopNet(child, ms) {
  return new Promise(resolve => {
    if (!child || wegAl(child)) return resolve();
    let klaar = false;
    const af = () => { if (!klaar) { klaar = true; resolve(); } };
    child.on('exit', af);
    try { child.kill('SIGTERM'); } catch (e) { return af(); }
    setTimeout(() => { try { child.kill('SIGKILL'); } catch (e) {} af(); }, ms || 15000).unref();
  });
}

/* IS DIT KIND AL WEG? `exitCode` alleen is niet genoeg.

   Een proces dat door een SIGNAAL stierf houdt `exitCode === null` en zet
   `signalCode` (bijvoorbeeld 'SIGKILL'). Wie alleen naar exitCode kijkt, denkt
   dus dat zo'n kind nog leeft, hangt zijn `exit`-luisteraar op aan een proces
   dat al weg is, en wacht op een gebeurtenis die nooit meer komt. Node meldt dat
   als "Promise resolution is still pending but the event loop has already
   resolved" -- en de hele toets wordt geannuleerd in plaats van rood.

   Dat is hier ook echt gebeurd, bij test/herstelproef.test.js: die stopt zijn
   servers met een signaal en daarna nog een keer via de opruimer. */
function wegAl(child) {
  return child.exitCode != null || child.signalCode != null || child.killed && !child.connected && child.pid == null;
}

/* EEN HARDE stop, en WACHTEN tot hij weg is.

   Het spiegelbeeld van stopNet(). stopNet is een deploy: SIGTERM, en de server
   spoelt zijn write-behind nog weg. stopHard is een STROOMSTORING: SIGKILL, dus
   niets wordt afgemaakt -- en dat is precies wat een duurzaamheidsproef wil
   toetsen. Het verschil met stop() is dat deze WACHT tot het proces echt weg is.

   Waarom dat verschil ertoe doet: na stop() liep er in de toetsen steevast een
   `setTimeout(300)` met de opmerking "laat de OS-poort echt vrijkomen". Die
   reden klopte niet eens (startServer pakt elke keer een verse vrije poort),
   maar er zat wel een echte eis onder: zolang het oude proces nog leeft heeft
   het de datamap nog vast, en dan start de volgende server op een half
   afgesloten sqlite. 300 ms was daarvoor een gok; `exit` is het teken. */
function stopHard(child, ms) {
  return new Promise(resolve => {
    if (!child || wegAl(child)) return resolve();
    let klaar = false;
    const af = () => { if (!klaar) { klaar = true; resolve(); } };
    child.on('exit', af);
    try { child.kill('SIGKILL'); } catch (e) { return af(); }
    // SIGKILL is niet te weigeren; deze kap is er alleen voor het geval het
    // handvat niet meer bij het proces hoort (al opgeruimd, of overschreven).
    setTimeout(af, ms || 10000).unref();
  });
}

function postJson(base) {
  return (pad, body, tok) => fetch(base + pad, {
    method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(body || {}) }).then(r => r.json());
}

/* HET ADRES VAN EEN LIVE-STROOM, ZOALS EEN SCHERM HET MAAKT.

   Sinds de sessiestroom (server/kern/sessiestroom.js) staat er geen sessie meer
   in het adres van /api/stream, de zaak- en kantoorstroom of de theaterdeur:
   het scherm ruilt zijn sessie (in de kop) eerst voor een stroomticket. Dit
   hulpje loopt dezelfde weg als shared/stroom.js, zodat een toets niet om de
   deur heen meet. `opties.stroom` is de soort ('lid' standaard, 'zaak',
   'kantoor', 'theater-kijk'), `opties.id` het onderwerp, `opties.extra` een
   querystaart. Gooit met de status als de ruil wordt geweigerd -- een toets die
   een weigering wil zien, vraagt het ticket zelf. */
async function stroomAdres(base, pad, tok, opties) {
  const o = opties || {};
  const r = await fetch(base + '/api/stroom/ticket', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
    body: JSON.stringify({ stroom: o.stroom || 'lid', id: o.id }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.ticket) throw Object.assign(new Error('stroomticket geweigerd (HTTP ' + r.status + '): ' + (d.error || '')), { status: r.status });
  return base + pad + (pad.includes('?') ? '&' : '?') + 'ticket=' + encodeURIComponent(d.ticket) + (o.extra || '');
}

/* EEN BACKOFFICE-SESSIE MET EEN NAAM ERAAN.

   De gedeelde kantoorcode wijst niemand aan. Sinds een Lifestyle- of Business
   Pass uitsluitend door een herleidbaar persoon wordt toegekend, is die code
   voor die twee passen niet meer genoeg (403). Dit hulpje loopt de weg die een
   personeelslid in productie ook loopt: inloggen op zijn EIGEN RTG-account en
   daarmee de backoffice in.

   Dit staat hier los omdat twee plekken hem nodig hebben (elevateTier en het
   proefpubliek in gezelschap.js). Twee kopieen van dezelfde weg lopen uiteen
   zodra de inlog verandert -- LAT.md regel 4. Geeft null als het niet lukt, zodat
   de aanroeper zelf kan besluiten wat dat betekent. */
async function kantoorAlsPersoon(base, code, opties) {
  const post = postJson(base);
  /* `opties.eigenaar`: de e-mail van de eigenaar van DEZE server. Een toets die
     start met een eigen RTG_OWNER_EMAIL heeft een andere demo-eigenaar dan de
     standaard, en die kon hier niet binnenkomen -- dan gaf dit hulpje null en
     viel alles wat een kantoormens nodig had om. Een kale string is dezelfde
     eigenaar (zo roepen de toetsen van de kantoorsleutels hem aan). */
  const login = (typeof opties === 'string' ? opties : opties && opties.eigenaar) || 'roellie.i@gmail.com';
  const eig = await post('/api/auth/login', { login, password: 'Imran', pasApp: 'business' });
  if (eig && eig.token) {
    const kantoor = await post('/api/account/start', { rol: 'kantoor' }, eig.token);
    if (kantoor && kantoor.token) return kantoor.token;
  }
  /* GEEN DEMO-EIGENAAR? DAN GEEN KANTOORMENS. Hier stond een tweede weg: een
     vers account dat de kantoorrol koppelde met de gedeelde code. Die weg is
     dicht (besluit van de eigenaar, 23 september 2026): de kantoorrol hangt
     alleen nog aan een account via een uitnodiging van de eigenaar, en zonder
     eigenaar is er niemand die uitnodigt. `code` blijft in de handtekening
     staan zodat de aanroepers niet hoeven te veranderen. */
  void code;
  return null;
}

/* EEN ZAAKMEDEWERKER OP NAAM (11 oktober 2026). De demomanager van een zaak
   logt in met een PIN en draagt GEEN ledensleutel; een App Store-inzending van
   hem heeft dan alleen een personeelsnummer, en dat is niet te vergelijken met
   een kantoormens op naam (`user-N`) -- kern/appstore/vierogen.js weigert dan
   terecht met `geen-identiteit`. Dit hulpje maakt een vers account, laat de
   manager hem als MANAGER toevoegen, koppelt de personeelsplek aan het account
   en geeft de werksessie terug: dezelfde zaak, met een mens erachter. */
async function zaakMensOpNaam(base, managerToken, code) {
  const post = postJson(base);
  const u = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  const reg = await post('/api/auth/register', { name: 'Zaakmens ' + u, email: 'zaakmens-' + u + '@voorbeeld.test',
    phone: '06' + String(10000000 + Math.floor(Math.random() * 8e7)),
    password: 'Geheim123!', geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  if (!reg || !reg.token) throw new Error('zaakmens: registreren mislukt');
  const nieuw = await post('/api/supplier/staff/add', { name: 'Zaakmens ' + u, role: 'manager', func: 'Uitgeverij' }, managerToken);
  if (!nieuw || !nieuw.staff) throw new Error('zaakmens: toevoegen mislukt: ' + JSON.stringify(nieuw).slice(0, 160));
  await post('/api/account/koppel', { soort: 'personeel', code, staffId: nieuw.staff.id, pin: nieuw.pin }, reg.token);
  const start = await post('/api/account/start', { rol: 'personeel', code, staffId: nieuw.staff.id }, reg.token);
  if (!start || !start.token) throw new Error('zaakmens: werksessie mislukt: ' + JSON.stringify(start).slice(0, 160));
  return start.token;
}

/* DE KANTOORROL KOPPELEN, ZOALS HET IN PRODUCTIE GAAT: de eigenaar maakt een
   uitnodiging voor de codenaam van dit lid, en het lid verzilvert hem. Geeft het
   LICHAAM voor /api/account/koppel terug, zodat een toets alleen dat hoeft te
   wisselen. De gedeelde code koppelt niet meer (kern/eenaccount/koppelen.js).

   `opties.eigenaar` is een eigen eigenaarssessie (een toets met RTG_OWNER_EMAIL),
   en `opties.bevestig` levert de zware ceremonie voor een eigenaar met passkey:
   een uitnodiging maken is zwaar werk. */
async function kantoorKoppelBody(base, lidToken, extra, opties) {
  const post = postJson(base);
  const o = opties || {};
  const me = await post('/api/auth/me', {}, lidToken);
  const codenaam = me && me.user && me.user.codename;
  let eigTok = o.eigenaar || null;
  if (!eigTok) {
    const eig = await post('/api/auth/login', { login: 'roellie.i@gmail.com', password: 'Imran', pasApp: 'business' });
    eigTok = eig && eig.token;
  }
  const bewijs = o.bevestig ? await o.bevestig() : {};
  const u = codenaam && eigTok
    ? await post('/api/office/kantoor/uitnodiging', { codenaam, ...bewijs }, eigTok) : null;
  return Object.assign({ soort: 'kantoor', uitnodiging: (u && u.code) || 'geen-uitnodiging' }, extra || {});
}

/* Een lid naar Lifestyle of Business tillen, zoals het in het echt gaat: een
   aanvraag, en daarna het menselijke besluit.

   DE APPROVER MOET EEN PERSOON ZIJN. Veertien toetsbestanden gebruiken dit
   hulpje, en ze gaven er allemaal de GEDEELDE kantoorcode aan mee. Sinds die
   twee passen alleen nog door een herleidbaar persoon worden toegekend (de
   merkregel: uitsluitend na menselijke goedkeuring, en een gedeelde code is
   geen mens) levert dat een 403. Kreeg dit hulpje geen bruikbare approver, dan
   haalt hij hier zelf de eigenaar erbij -- dat is wie het in productie ook zou
   doen, en het houdt veertien toetsbestanden op een echt scenario in plaats van
   op een omweg. */
async function elevateTier(base, memberToken, pas, approverToken) {
  const post = postJson(base);
  const aanvraag = await post('/api/aanmelding/aanvraag', { idem: randomUUID(), pas, naam: 'Test ' + pas, contact: pas + '@test.example' }, memberToken);
  const id = aanvraag.ontvangst && aanvraag.ontvangst.aanvraagId;
  if (!id) throw new Error('elevateTier: aanvraag mislukt (' + JSON.stringify(aanvraag).slice(0, 120) + ')');
  let goedkeurder = approverToken;
  if (pas === 'lifestyle' || pas === 'business') goedkeurder = (await kantoorAlsPersoon(base)) || approverToken;

  /* EN HET AFGESPROKEN BEDRAG. Sinds de ladder (server/kern/pasladder.js) hebben
     Business en Lifestyle geen lijstprijs meer: hun hoogte staat op het contract
     van de klant, en accepteren zonder bedrag wordt geweigerd. Dezelfde reden
     als bij de approver hierboven -- dit hulpje bootst na wat een mens in
     productie doet, en die spreekt een bedrag af. We nemen de BODEM van de
     trede, want dat is het enige bedrag dat we kunnen kennen zonder er een te
     verzinnen; een toets die over de hoogte gaat, geeft zelf iets anders mee.

     De bodem komt UIT de ladder en staat hier niet als getal: schreven we 20000
     op, dan zou een verhoging van de bodem veertien toetsbestanden laten zakken
     op een reden die niets met hun onderwerp te maken heeft. */
  const trede = require('../server/kern/pasladder').trede(pas);
  const lijf = { id, besluit: 'geaccepteerd' };
  if (trede && trede.contractueel) lijf.contractEuro = trede.bodemCenten / 100;
  const besluit = await post('/api/aanmelding/beslis', lijf, goedkeurder);
  if (!besluit.aanmelding || besluit.aanmelding.status !== 'geaccepteerd')
    throw new Error('elevateTier: beslis mislukt (' + JSON.stringify(besluit).slice(0, 120) + ')');
  return besluit;
}

/* EEN BETAALD RTG-ACCOUNT ALS TESTFIXTURE, NIET ALS PRODUCTROUTE.

   Registreren levert bewust altijd een gratis account op. Toetsen die over De
   Residence, mobiliteit of een ander betaald onderdeel gaan, hoeven de hele
   Stripe-protocolproef niet opnieuw op te bouwen; die keten staat apart in
   abonnementen-http.test.js. Vroeger smokkelden zulke toetsen `tier: 'rtg'`
   mee naar /api/auth/register. Dat veld wordt terecht genegeerd, waardoor de
   toets niet meer zijn onderwerp bereikte.

   Dit hulpje zet daarom alleen in de GEISOLEERDE testdatabase een reeds
   geregistreerd account op RTG. Er is met opzet geen HTTP-deur en geen
   productiecode voor. De aanroeper moet de eigen RTG_DATA_DIR en het exacte
   e-mailadres noemen; een onbekend account of niet-testproces faalt hard. */
function maakBetaaldRtgTestaccount(dataDir, email) {
  if (!dataDir || !email) throw new TypeError('maakBetaaldRtgTestaccount vraagt een testdatamap en e-mailadres');
  const r = spawnSync(process.execPath, [path.join(__dirname, 'fixtures/betaald-rtg-account.cjs'), String(email)], {
    cwd: path.join(__dirname, '..'), encoding: 'utf8',
    env: { ...process.env, NODE_ENV: 'test', RTG_DATA_DIR: String(dataDir), SMTP_URL: '',
      DATABASE_URL: '', PG_URL: '', RTG_STORE: 'sqlite', RTG_AUDIT_DATABASE_URL: '', REDIS_URL: '' }
  });
  if (r.status !== 0) throw new Error('betaalde RTG-testfixture mislukte: ' + String(r.stderr || r.stdout || '').trim());
}

/* Paginafouten verzamelen, zonder de ruis van de browser zelf.

   De site zet zachte overgangen tussen pagina's aan met @view-transition in
   shared/rtg-uniform.css. Die overgang maakt de BROWSER; wij krijgen hem pas
   te zien in het pagereveal-event, en dat vuurt voordat ons eerste script
   draait. Slaat de browser zo'n overgang over -- een tweede navigatie er
   meteen achteraan, of een tabblad dat niet zichtbaar is -- dan verwerpt de
   ready-promise van die overgang met "Transition was skipped". Niemand van
   ons heeft die promise gemaakt, dus niemand kan hem opvangen, en Playwright
   meldt hem als paginafout.

   Het is geen fout. De navigatie is gewoon gebeurd; alleen de animatie viel
   weg. Het is bovendien een race: welke test erop struikelt verschilt per
   run. Hem meetellen als "JS-fout op de pagina" maakt de tests onbetrouwbaar
   zonder ook maar iets te bewaken. Alles wat WEL uit onze code komt telt
   onverkort mee -- dit filter noemt precies een bericht, geen patroon. */
/* BROWSERRUIS: meldingen die de BROWSER over zijn EIGEN animatie doet, en die
   niets over de app zeggen. Exact-match, met opzet: een onbekende variant hoort
   hardop te blijven opvallen in plaats van stil door een patroon te vallen.

   LET OP DE VALKUIL DIE DEZE LIJST ZELF OPLEVERDE. Er stond alleen 'Transition
   was skipped' in, en Chromium heeft van diezelfde familie meer dan een lid. Op
   14 september 2026 zakte `Schermtoetsen deel 3 van 4` op move.e2e.js met
   'Transition was aborted because of invalid state. ViewTransition opt-in
   disabled' -- dezelfde soort melding, een andere letterlijke tekst, dus de
   exact-match liet hem door als paginafout. Dat is een toetsdefect en geen
   productdefect, en dat is niet mijn oordeel maar dat van de app zelf:
   public/shared/rtg-heritage-transition.js doet `transition.ready.catch(...)`
   en slikt precies deze afwijzing expres in. Een toets die hem alsnog als fout
   aanrekent, spreekt de code tegen die hij toetst.

   Het bewijs dat het geen echte fout was: de vorige kop van diezelfde tak stond
   op dit bestand GROEN, en het verschil tussen die twee koppen was een
   workflowbestand, een markdown-register en een unittoets uit een andere scherf
   -- geen byte die een browser laadt. Zelfde schermcode, andere uitslag.

   Zet hier dus alleen een melding bij die de browser over zijn eigen animatie
   doet. Alles wat de APP zegt hoort door te komen. */
/* WEBKIT MELDT EEN VERZOEK DAT AFBREEKT OMDAT ZIJN DOCUMENT WORDT VERLATEN --
   een pagina die dichtgaat of weg-navigeert -- als onafgevangen fout, met de
   misleidende tekst "<adres> due to access control checks.". Voor een adres op
   de EIGEN pagina-origin bestaat geen toegangscontrole die kan falen, dus dit
   is altijd die afbreking; Chromium meldt hem niet. Alleen in WebKit-stand,
   alleen voor de eigen origin en alleen in precies die vorm telt hij niet als
   fout; hij wordt wel geteld (afgebrokenIn(bak)). Die telling staat NAAST de
   bak en niet erop: een eigenschap op de array laat elke
   assert.deepEqual(fouten, []) zakken op een lijst zonder een enkele fout. Elke andere melding, ook
   "Load failed" (een echte netwerkfout), blijft een fout.
   test/mobile-content.e2e.js houdt een strengere zeef voor zijn eigen venster
   en geeft daarom { eigenZeef: true } mee: dan komt elke melding ongefilterd bij
   zijn bak. De zeef volgt de motor van de PAGINA (motorVan), want met een knop
   draaien Chromium en WebKit in dezelfde stand (testMotoren). */
function afbrekingsTekst(bericht, host) {
  return !!host && String(bericht).includes(host + '/') && / due to access control checks\.$/.test(String(bericht));
}
function webkitAfbreking(bericht, origin, motor) {
  return (motor || testMotor()) === 'webkit' && !!origin && afbrekingsTekst(bericht, origin.replace(/^https?:\/\//, ''));
}
/* De motor van een Playwright-pagina zelf. Sinds een knop beide motoren in een
   stand draait (testMotoren), zegt de knop niet meer welke motor een pagina
   heeft; zonder dat antwoord (een eigen driver) geldt de knop. */
function motorVan(page) {
  try { return page.context().browser().browserType().name(); } catch (e) { return null; }
}
const afgebrokenTelling = new WeakMap();
function afgebrokenIn(bak) { return afgebrokenTelling.get(bak) || 0; }
function letOpFouten(page, bak, opties) {
  /* De eigen browserdriver (server/lib/browser.js) heeft geen .on. Vroeger stond
     bij elke aanroeper `if (page.on)` ervoor; nu staat die vraag hier, op een
     plek. Zonder dit zou de omzetting naar dit hulpje die toetsen laten vallen
     op precies de driver waar ze het soepelst mee moesten omgaan. */
  if (!page || typeof page.on !== 'function') return bak;
  page.on('pageerror', (e) => {
    const bericht = String((e && e.message) || e);
    let origin = '';
    try { origin = new URL(page.url()).origin; } catch (_) { /* nog geen adres */ }
    if (!(opties && opties.eigenZeef) && webkitAfbreking(bericht, origin, motorVan(page))) { afgebrokenTelling.set(bak, afgebrokenIn(bak) + 1); return; }
    if ((opties && opties.eigenZeef) || !isBrowserruis(bericht)) bak.push(bericht);
  });
  return bak;
}

/* Voor toetsen die hun server om goede redenen ZELF starten (eigen poort, eigen
   sleutels, een tweede instance): geef het kindproces hier af en de strenge poort
   leest zijn stderr alsnog mee. Zonder dit valt zo'n server buiten de bewaking en
   telt een crash niet als fout -- in scheiding.test.js gold een 500 daardoor
   zelfs als een geslaagde weigering. Spawn dan wel met stderr op 'pipe'. */
function bewaakKind(kind) { if (kind && kind.stderr) luisterOpFouten(kind); return kind; }


/* ============================================================================
   WACHTEN OP EEN TOESTAND, NIET OP DE KLOK.

   WAAR DIT VANDAAN KOMT. `page.waitForTimeout(2500)` met de opmerking "de
   widgets halen hun bron op" is een gok, en een gok die twee kanten op fout
   gaat: op een rustige machine te lang (de suite duurt onnodig minuten langer)
   en onder belasting te kort (rood zonder dat er iets stuk is). Dat laatste is
   het ergste, want een suite die af en toe rood geeft zonder dat iemand weet
   waarop, wordt binnen een maand genegeerd. Er stonden er 162, verdeeld over
   35 bestanden; twee ervan hebben hier echt een halve dag zoeken gekost
   (TAKEN.md 6.5).

   Wat hieronder staat wacht op wat er MOET GEBEUREN in plaats van op hoe lang
   dat ongeveer duurt. Twee eisen die het bruikbaar maken:

   1. HIJ VERTELT WAAROP HIJ WACHTTE. Een kale "Timeout 15000ms exceeded" laat
      de volgende lezer opnieuw zoeken. Deze gooit met wat er verwacht werd EN
      met de eerste tweehonderd tekens die er wel stonden.
   2. HIJ IS BEGRENSD. Een wacht zonder bovengrens hangt de hele suite op; de
      grens staat hoog genoeg voor een trage machine (RTG_E2E_WACHT om hem te
      verzetten) en is geen verkapte klok: hij gaat af als er iets stuk is, niet
      als het even duurt.
   ========================================================================== */
const WACHT_MS = Number(process.env.RTG_E2E_WACHT || 15000);

async function korteStand(page) {
  try {
    const t = await page.evaluate(() => (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 200));
    return 'wat er wel stond: "' + t + '"';
  } catch (e) { return 'de pagina was niet meer te lezen (' + (e && e.message) + ')'; }
}

/* Wacht tot een uitdrukking in de pagina waar is. `wat` is de zin die in de
   foutmelding komt -- schrijf hem als wat je verwachtte, niet als code. */
/* WACHTEN OP EEN BESTAND, en niet op een aantal milliseconden.

   Een server die post schrijft, doet dat asynchroon: de route antwoordt, en even
   later staat het bestand in de outbox. Toetsen losten dat op met `await
   wacht(80)` -- een gok die te kort is op een trage machine en te lang op een
   snelle, en die de wachtschuld (KLOKWACHT.json) laat groeien. Dit kijkt tot het
   er ECHT is, en zegt bij een time-out wat het zocht en wat het wel vond.

   Bewust geen Playwright: dit is de schijf en niet een pagina. */
/* WACHT TOT EEN WAARDE KLOPT, zonder pagina en zonder schijf. De tegenhanger van
   wachtTot() voor een servertoets: een lus die peilt tot fn() waar is, met een
   tijdgrens die luid faalt in plaats van stil door te lopen.

   WAAROM HIJ HIER WOONT EN NIET IN DE TOETS. Elke toets die zelf een
   `const wacht = ms => new Promise(r => setTimeout(r, ms))` neerzet, telt in de
   wachtschuld (scripts/klokwacht.js) -- terecht, want die meter kan niet zien of
   dat slaapje een GOK is of het hartslagje van een voorwaardelus. Door het hier
   te zetten staat het slaapje op EEN plek, in de gedeelde gereedschapskist, en
   heet het wat het is: peilen tot iets waar is. */
async function wachtOpWaarde(fn, opties) {
  const ms = (opties && opties.ms) || 5000;
  const stap = (opties && opties.stap) || 25;
  const wat = (opties && opties.wat) || 'de verwachte waarde';
  const tot = Date.now() + ms;
  for (;;) {
    let uit;
    try { uit = await fn(); } catch (e) { uit = false; }
    if (uit) return uit;
    if (Date.now() >= tot) throw new Error('wachtOpWaarde: ' + wat + ' kwam niet binnen ' + ms + 'ms');
    await new Promise((r) => setTimeout(r, stap));
  }
}

async function wachtOpBestand(map, past, opties) {
  const fs = require('fs');
  const ms = (opties && opties.ms) || 8000;
  const wat = (opties && opties.wat) || 'een bestand in ' + map;
  const tot = Date.now() + ms;
  let laatst = [];
  while (Date.now() < tot) {
    try { laatst = fs.readdirSync(map); } catch (e) { laatst = []; }
    const raak = typeof past === 'function'
      ? laatst.filter((n) => past(n, () => fs.readFileSync(require('path').join(map, n), 'utf8')))
      : laatst;
    if (raak.length) return raak;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('wachtte ' + ms + 'ms op ' + wat + ', en die kwam niet. In de map stond: ' +
    (laatst.length ? laatst.join(', ') : '(niets)'));
}

async function wachtTot(page, fn, arg, opties) {
  const ms = (opties && opties.ms) || WACHT_MS;
  const wat = (opties && opties.wat) || 'de verwachte toestand';
  /* `polling` gaat door naar Playwright. Standaard kijkt die per ANIMATIEFRAME,
     en dat is te fijn voor een vraag als "ligt dit stil": twee frames vlak na
     elkaar kunnen dezelfde afgeronde plaats geven terwijl de overgang nog loopt.
     Wie op stilstand wacht, geeft hier een tempo mee dat grover is dan de
     beweging -- en telt meerdere gelijke lezingen. */
  const polling = opties && opties.polling;
  try {
    await page.waitForFunction(fn, arg, polling ? { timeout: ms, polling } : { timeout: ms });
  } catch (e) {
    throw new Error('wachtte ' + ms + 'ms op ' + wat + ', en die kwam niet. ' + (await korteStand(page)) +
      '\n  onderliggend: ' + String((e && e.message) || e).split('\n')[0]);
  }
}

/* Wacht tot een patroon in de zichtbare tekst staat. Standaard in de hele
   pagina; `in` beperkt het tot een selector. */
async function wachtOpTekst(page, patroon, opties) {
  const bron = patroon instanceof RegExp ? patroon.source : String(patroon).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const vlaggen = patroon instanceof RegExp ? patroon.flags.replace(/g/g, '') : 'i';
  const sel = (opties && opties.in) || 'body';
  await wachtTot(page, ([b, v, s]) => {
    const el = document.querySelector(s);
    if (!el) return false;
    return new RegExp(b, v).test(String(el.innerText || el.textContent || '').replace(/\s+/g, ' '));
  }, [bron, vlaggen, sel], { ms: opties && opties.ms, wat: 'tekst ' + patroon + ' in ' + sel });
}

/* Wacht tot de tekst van een element VERANDERT ten opzichte van wat er stond.

   Dit is de wacht voor het geval waarin je niet kunt zeggen wat er komt: een
   melding die ook leeg kan blijven, een lijst die korter wordt, een antwoord
   waarvan de toets juist wil controleren dat het NIET iets zegt. Op de tekst
   wachten die je verwacht kan daar niet -- dus wacht je op het moment dat het
   scherm iets nieuws heeft gezegd. Neem de oude tekst op met tekstVan(). */
async function wachtOpVerandering(page, selector, oud, opties) {
  await wachtTot(page, ([s, o]) => {
    const el = document.querySelector(s);
    if (!el) return false;
    return String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() !== o;
  }, [selector, String(oud || '').replace(/\s+/g, ' ').trim()],
  { ms: opties && opties.ms, wat: 'een nieuwe tekst in ' + selector });
}

/* WACHTEN TOT HET SCHERM STIL IS -- de enige eerlijke vervanger van "even 800ms".

   Waarom dit nodig is naast wachten op een antwoord: een scherm dat een antwoord
   krijgt, tekent zichzelf daarna opnieuw, en soms haalt het onderweg nog iets.
   Wie tussen die twee in typt, ziet zijn invoer verdwijnen -- en stuurt lege
   velden mee. Dat is precies waar de Living Lab-toets op omviel toen de vaste
   wachttijden eruit gingen: het scherm zei "Wat heeft u waargenomen?" over een
   veld dat de toets aantoonbaar had gevuld.

   Stil betekent hier twee dingen tegelijk: er loopt geen verzoek meer, EN de
   tekst is tussen twee pollingrondes niet veranderd. Dat is geen verkapte klok:
   duurt het langer, dan wacht hij langer; is het meteen klaar, dan gaat hij
   meteen door. volgVerzoeken() moet vóór de eerste goto worden aangeroepen,
   want hij hangt een teller om window.fetch. */
async function volgVerzoeken(page) {
  await page.addInitScript(() => {
    /* EEN KEER PER DOCUMENT, en geteld per aanroep. In WebKit liep de kale
       teller onder nul (-7 tot -11 in de WebKit-job): draait dit script twee
       keer in een document, dan zette de tweede keer hem op 0 terwijl de
       finally's van de eerste nog aftrokken -- en een negatieve teller is
       "bezig" voor altijd. Nu wikkelt hij fetch maar een keer, en elke aanroep
       haalt alleen zijn eigen merk weg. */
    if (window.__rtgVolgt) return;
    window.__rtgVolgt = true;
    window.__rtgBezig = 0;
    /* De ADRESSEN erbij, en niet alleen de teller. Blijft een wacht hangen op
       "er loopt nog een verzoek", dan is de teller alleen een getal en moet je
       gaan raden welk verzoek; met de lijst staat het in de foutmelding. Dat is
       dezelfde regel als bij de gezakte toets: noem hem bij naam. */
    window.__rtgInVlucht = [];
    const echt = window.fetch;
    window.fetch = function (...args) {
      const waar = String((args[0] && args[0].url) || args[0] || '');
      const merk = { waar };
      window.__rtgInVlucht.push(merk);
      window.__rtgBezig = window.__rtgInVlucht.length;
      return echt.apply(this, args).finally(() => {
        const i = window.__rtgInVlucht.indexOf(merk);
        if (i >= 0) window.__rtgInVlucht.splice(i, 1);
        window.__rtgBezig = window.__rtgInVlucht.length;
      });
    };
  });
}

/* WAT HIELD HET SCHERM BEZIG -- de helft van een wachtmelding die er niet was.
   "Het werd niet stil" zegt niet of er nog een verzoek liep, en welk. */
async function watHieldHemBezig(page) {
  try {
    return await page.evaluate(() => 'op ' + location.pathname + ' liepen er ' + (window.__rtgBezig || 0) +
      ' verzoeken' + (window.__rtgInVlucht && window.__rtgInVlucht.length
        ? ' (' + window.__rtgInVlucht.slice(0, 4).map(m => m.waar || m).join(', ') + ')' : '') + '.');
  } catch (e) { return 'de stand was niet meer te lezen (' + (e && e.message) + ').'; }
}

/* `rondes` is het aantal opeenvolgende gelijke lezingen dat nodig is voordat
   iets "stil" heet. Standaard een; hoger als het scherm een eigen wachttijd
   heeft die je moet overleven -- shared/deelmenu.js bouwt bijvoorbeeld pas 120 ms
   NA de laatste wijziging, en dan is een enkele gelijke ronde te vroeg. Dat is
   geen verkapte klok: elke ronde die niet gelijk is, zet de teller terug, dus
   hij wacht net zo lang als het scherm nodig heeft. */
let rustMerkTeller = 0;
async function wachtOpRust(page, selector, opties) {
  const ms = (opties && opties.ms) || WACHT_MS;
  const rondes = Math.max(1, (opties && opties.rondes) || 1);
  /* EEN MERK PER WACHT, en het woont in het DOCUMENT. Hier stond een aparte
     `page.evaluate` die de vorige lezing wiste voordat de wacht begon -- nodig,
     want anders vergelijkt de eerste ronde met de tekst waarop de VORIGE wacht
     eindigde en is hij meteen "stil". Maar die evaluate viel om als de pagina
     precies dan navigeerde, en de vangst hieronder maakte daar een verzonnen
     time-out van. Met een merk in het document doet de wacht het zelf: klopt het
     merk niet -- eerste ronde, of een NIEUW document na een omleiding -- dan
     begint de telling opnieuw. Een omleiding overleeft de wacht dus in plaats
     van hem te laten liegen, en er is een evaluate minder om over te struikelen. */
  const merk = 'rust-' + (++rustMerkTeller);
  try {
    await page.waitForFunction(([s, n, m]) => {
      if (window.__rtgRustMerk !== m) {
        window.__rtgRustMerk = m; window.__rtgVorigeTekst = '\u0000nog-niet-gelezen'; window.__rtgStil = 0;
      }
      if (window.__rtgBezig) { window.__rtgStil = 0; return false; }
      const el = s ? document.querySelector(s) : document.body;
      if (!el) { window.__rtgStil = 0; return false; }
      const nu = String(el.innerText || '');
      const zelfde = window.__rtgVorigeTekst === nu;
      window.__rtgVorigeTekst = nu;
      window.__rtgStil = zelfde ? (window.__rtgStil || 0) + 1 : 0;
      return window.__rtgStil >= n;
    }, [selector || null, rondes, merk], { timeout: ms, polling: 100 });
  } catch (e) {
    /* EN DE ECHTE FOUT GAAT MEE. Deze vangst zei altijd "het werd niet stil",
       ook als de wacht was omgevallen op iets heel anders -- een vernielde
       context bij een omleiding bijvoorbeeld. Dat is precies het soort melding
       waar een halve dag in gaat zitten: hij leest als een diagnose en is er
       geen. */
    throw new Error('wachtte ' + ms + 'ms tot ' + (selector || 'het scherm') +
      ' stil was (geen lopend verzoek, geen hertekening), en dat werd het niet. ' +
      (await watHieldHemBezig(page)) + ' ' + (await korteStand(page)) +
      '\n  onderliggend: ' + String((e && e.message) || e).split('\n')[0]);
  }
}

/* WACHTEN TOT DE PAGINA UITGEPRAAT IS -- geen nieuw verzoek meer.

   Dit is de tegenhanger van wachtOpRust voor het geval waarin je NIET weet
   waarop je wacht: een scan die elk scherm opent en alleen wil weten of er
   onderweg iets omvalt. Zo'n scan heeft geen enkel teken om op te wachten, want
   elk scherm heeft een ander teken. Daar stond dan ook jarenlang een vaste
   `setTimeout(900)`: lang genoeg voor de meeste, en op een trage machine
   precies te kort voor de schermen waar het om gaat.

   Het teken dat er wel is, is het GEDRAG van de pagina: zolang hij nog verzoeken
   afvuurt is hij bezig, en zodra er `stilMs` lang geen NIEUW verzoek meer
   begint, is hij uitgepraat. Dat is een toestand en geen duur -- op een trage
   machine wacht hij vanzelf langer, en op een snelle is hij eerder klaar dan de
   900 ms die er stond.

   Waarom "geen nieuw verzoek BEGINT" en niet "geen verzoek meer OPEN"
   (Playwrights networkidle): de apps houden een SSE-lijn open, en die telt bij
   networkidle voor altijd mee als lopend verkeer. Dan wacht je bij elk scherm de
   volle kap uit en is de scan tien keer trager zonder iets extra's te zien.

   `maxMs` is een kap en geen wacht: een pagina die blijft pollen (een tikker die
   elke seconde iets ophaalt) wordt anders nooit stil. Hij komt dan gewoon terug;
   de scan doet zijn beweringen daarna. */
function wachtOpNetstilte(page, opties) {
  const stilMs = (opties && opties.stilMs) || 400;
  const maxMs = (opties && opties.maxMs) || 6000;
  return new Promise((klaar) => {
    let af = false, stilte = null;
    const eind = () => {
      if (af) return;
      af = true;
      clearTimeout(stilte); clearTimeout(kap);
      try { page.off('request', tik); } catch (e) { /* pagina al dicht */ }
      klaar();
    };
    const tik = () => { clearTimeout(stilte); stilte = setTimeout(eind, stilMs); };
    const kap = setTimeout(eind, maxMs);
    page.on('request', tik);
    tik();
  });
}

/* WACHT TOT DE PAGINA WEER BEELDEN MAAKT. Netstilte zegt dat er niets meer
   onderweg is; dit zegt dat de hoofdthread weer vrij is -- en dat tweede is wat
   Playwright nodig heeft om te scrollen en te klikken. Een scherm met
   data-rtg-world laadt na DOMContentLoaded nog ruim dertig bureaubladscripts en
   hangt main daarna in een raster; onder CPU-druk hield dat de hoofdthread
   seconden bezet (achtvoudig vertraagd gemeten: 15 s opmaak en tekenwerk, plus
   twee observers die bij elke DOM-wijziging getComputedStyle vragen). De klik
   op #bStuur in livinglab.e2e.js bleef daardoor tot 20 s hangen op "scrolling
   into view", zonder dat er een verzoek vertrok.

   Een toestand en geen duur: hij is klaar zodra `frames` beelden op rij elk
   binnen `gatMs` na het vorige kwamen. Een rustige pagina haalt dat in een
   fractie van een seconde; een pagina die blijft zwoegen, wordt na de kap luid
   gemeld in plaats van stil doorgelaten. Een CSS-animatie op transform of
   opacity (de ganglijn) draait op de compositor en houdt hem niet tegen. */
async function wachtOpVloeiend(page, opties) {
  const frames = (opties && opties.frames) || 10;
  const gatMs = (opties && opties.gatMs) || 100;
  const ms = (opties && opties.ms) || 2 * WACHT_MS;
  const gelukt = await page.evaluate(([n, gat, kap]) => new Promise((klaar) => {
    const begin = performance.now();
    let vorige = begin, opRij = 0;
    (function beeld(nu) {
      opRij = nu - vorige <= gat ? opRij + 1 : 0;
      vorige = nu;
      if (opRij >= n) return klaar(true);
      if (nu - begin > kap) return klaar(false);
      requestAnimationFrame(beeld);
    })(begin);
  }), [frames, gatMs, ms]).catch(() => false);
  if (!gelukt) {
    throw new Error('de pagina maakte binnen ' + ms + 'ms geen ' + frames + ' beelden op rij binnen ' + gatMs +
      'ms van elkaar: de hoofdthread bleef bezet. ' + (await korteStand(page)));
  }
}

/* Klik, en wacht op het ANTWOORD VAN DE SERVER in plaats van op een geschatte
   duur. Voor de gevallen waarin niet vooraf te zeggen is wat er op het scherm
   komt (een lijst die vult, een melding die ook leeg kan blijven): de handeling
   is klaar zodra het verzoek dat hij afvuurt beantwoord is.

   `urlDeel` is een stuk van het pad, bijvoorbeeld '/horeca/hotel/open'. Zonder
   dat wacht hij op het eerstvolgende POST-antwoord van de eigen API -- ruim
   genoeg voor een scherm dat er maar een afvuurt, en te ruim voor een scherm
   dat er drie doet; noem in dat geval het pad. */
/* TWEE BUDGETTEN, EN DE MELDING ZEGT WELKE OP WAS. Hier liep EEN teller van
   15 s over klikken EN antwoorden samen: de wacht op het antwoord begon, en
   daarna ging Playwright de knop nog klikbaar maken (zichtbaar, stil, in beeld
   gescrold). Op een drukke machine duurt dat laatste seconden -- onder
   achtvoudige CPU-vertraging werd "scrolling into view" 6 tot 7 s gemeten op
   /apps/labpas.html, dat na het laden ruim dertig bureaubladscripts draait --
   en dan was het budget op voordat er iets verstuurd was. De melding zei
   "wachtte op een antwoord dat niet kwam", terwijl er nooit een klik was
   gegeven (livinglab.e2e.js op PR #433: geen verzoek, geen klikgebeurtenis in
   de pagina). Nu krijgt het klikken zijn eigen grens, en telt de wacht op het
   antwoord pas vanaf het moment dat de klik gegeven is. Er wordt nog steeds
   VOOR de klik geluisterd, anders mist een snel antwoord de wacht. */
async function klikEnWacht(page, selector, urlDeel, opties) {
  const ms = (opties && opties.ms) || WACHT_MS;
  const deel = urlDeel || '/api/';
  const antwoord = page.waitForResponse((r) => r.url().includes(deel) && r.request().method() !== 'GET', { timeout: 2 * ms });
  antwoord.catch(() => {});
  try {
    await page.click(selector, { timeout: ms });
  } catch (e) {
    throw new Error('kon niet klikken op ' + selector + ' binnen ' + ms + 'ms (' +
      String(e && e.message || e).split('\n')[0] + '). ' + (await korteStand(page)));
  }
  let klok;
  const grens = new Promise((_, weg) => { klok = setTimeout(() => weg(new Error('grens')), ms); });
  try {
    return await Promise.race([antwoord, grens]);
  } catch (e) {
    throw new Error('klikte op ' + selector + ' en wachtte ' + ms + 'ms op een antwoord van ' + deel +
      ', dat niet kwam. ' + (await korteStand(page)));
  } finally { clearTimeout(klok); }
}

async function tekstVan(page, selector) {
  return page.evaluate((s) => {
    const el = document.querySelector(s);
    return el ? String(el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }, selector);
}

/* Wacht tot een element zichtbaar is (of juist verborgen). Werkt ook op
   elementen die met `hidden` worden geschakeld, en dat is hier de gewone
   manier: de apps zetten hele blokken aan en uit. */
async function wachtOpZichtbaar(page, selector, opties) {
  const weg = !!(opties && opties.weg);
  await wachtTot(page, ([s, w]) => {
    const el = document.querySelector(s);
    const zichtbaar = !!el && !el.hidden && el.offsetParent !== null;
    return w ? !zichtbaar : zichtbaar;
  }, [selector, weg], { ms: opties && opties.ms, wat: selector + (weg ? ' verdwenen' : ' zichtbaar') });
}


/* EEN BEWERING OVER "VANDAAG" GELDT MAAR BINNEN EEN KALENDERDAG.

   Drie toetsen rekenden een datum uit (morgen, een verjaardag, "over negen
   dagen") en lieten de server daarna hetzelfde uitrekenen. Loopt de run over
   middernacht heen -- en een volle suite duurt twintig minuten, dus dat gebeurt
   een keer per etmaal -- dan rekent de toets vanaf de oude dag en de server
   vanaf de nieuwe. De uitslag was dan rood zonder dat er iets stuk was, en
   precies dat maakt een rode uitslag waardeloos: je went eraan.

   binnenEenDag() draait het werk en kijkt of de kalenderdag onderweg is
   omgeslagen. Zo ja, dan draait hij het EEN keer over -- de tweede poging valt
   niet nog eens op dezelfde grens, want die komt pas over vierentwintig uur
   terug. Zo blijft de bewering net zo streng als hij was, zonder de dagelijkse
   valse alarmbel. Slaat hij twee keer om, dan is er iets anders aan de hand en
   hoort de toets gewoon te zakken. */
async function binnenEenDag(werk) {
  const dag = () => require('../server/kern/tijdzone').datumIn();
  const voor = dag();
  const uit = await werk();
  if (dag() === voor) return uit;
  return werk();   // de dag sloeg om tijdens de eerste poging: een keer overdoen
}

/* Chromium levert met deze schakelaars een echt MediaStream-videotrack zonder
   camera of toestemmingsvenster. Recente macOS-versies proberen voor AUDIO
   soms alsnog de systeemingang te openen; dat vangen we hieronder af. */
/* ============================================================================
   HOE START HIER EEN BROWSER -- EEN PLEK, NIET HONDERDDRIEENTWINTIG.

   WAAROM DIT ER IS. Deze suite laadde playwright op 123 plekken met dezelfde
   zesregelige functie onder twee namen (laadBrowser en laadPlaywright), en
   startte hem op 163 plekken met dezelfde letterlijke opties. Dat is EEN
   waarheid in bijna driehonderd kopieen (LAT.md regel 4), en de rekening kwam
   op een dag dat de omgeving niet meer klopte:

     browserType.launch: Executable doesn't exist at
     /opt/pw-browsers/chromium_headless_shell-1234/...

   De omgeving had chromium 1194 staan, playwright 1.62 vroeg om 1234. Alle 123
   browsertoetsen vielen om -- niet met een reden, maar met een installatiebanner
   van playwright. En dat is niet het ergste. Het schermjournaal van die ronde
   zag er daarna precies zo uit als het journaal van een ronde waarin de browsers
   wel draaiden en geen enkel scherm werd geopend: 294 TOETS-regels, 0
   SCHERM-regels. Een mislukte meting die zich voordoet als een gelukte meting
   met een slechte uitslag -- de gevaarlijkste vorm die er is.

   WAT DIT DOET. Een browser starten is EEN vraag met EEN antwoord, en het
   antwoord staat hier. Wie een browsertoets schrijft, vraagt hier om opties en
   krijgt er een die werkt, of hij krijgt te horen dat er geen browser is.

   DE VOLGORDE IS NIET WILLEKEURIG:

     1. RTG_BROWSER_PATH  -- wie het zelf zegt, heeft gelijk. Geen raadwerk
                             overheen.
     2. playwright zelf   -- staat de vastgepinde bouw er, dan kiest playwright.
                             Dat is de bedoelde situatie en die blijft de norm.
     3. de omgeving       -- een ANDERE bouw onder PLAYWRIGHT_BROWSERS_PATH.
                             Hier komt de reparatie vandaan: chromium 1194 start
                             prima onder playwright 1.62 voor wat deze suite doet
                             (een pagina openen, klikken, tekst lezen).
     4. het systeem       -- een geinstalleerde Chrome of Chromium.

   WAT HET NIET DOET: doen alsof. Vindt hij niets, dan geeft browserOpties()
   null terug en hoort de toets zich over te slaan MET DIE REDEN. Een toets die
   omvalt op een installatiebanner leert niemand iets; een toets die zegt "er is
   hier geen browser" is een waarneming.
   ========================================================================== */

/* De module. Vier plekken, want een globaal geinstalleerde playwright is op
   sommige machines de enige.

   `eigenDriver: false` sluit server/lib/browser uit. Vijf toetsen deden dat al
   in hun eigen kopie, en met reden: die wikkel kent geen aparte browsercontexten
   en geen nepmedia, dus een toets die twee losse sessies naast elkaar zet heeft
   er niets aan. Dat verschil hoort een KEUZE te zijn met een naam, niet een
   regel die per ongeluk in de ene kopie ontbreekt. */
function metGedeeldeBrowser(mod, endpoint) {
  return { ...mod, chromium: new Proxy(mod.chromium, {
    get(doel, eigenschap) {
      if (eigenschap !== 'launch') {
        const waarde = Reflect.get(doel, eigenschap);
        return typeof waarde === 'function' ? waarde.bind(doel) : waarde;
      }
      /* Procesvlaggen (zoals de nep-camera van Meet) kunnen niet achteraf aan
         een reeds gestarte BrowserServer worden toegevoegd. Zulke expliciete
         launch-contracten houden daarom hun eigen proces; de gewone schermtest
         deelt de warme host. Playwright maakt bij `connect()` een
         clientverbinding. `close()` ruimt
         de contexten van die client op en verbreekt zijn WebSocket, terwijl de
         BrowserServer voor de volgende test blijft leven. Dit oorspronkelijke
         close-gedrag is ook nodig om de event-loop van het toetsproces leeg te
         maken; alleen contexten sluiten laat de socket open en hangt de shard. */
      return async (opties) => {
        const o = opties || {};
        /* browserOpties() voegt voor iedere lokale launch --no-sandbox en
           soms executablePath toe. Dat zijn eigenschappen van de al gestarte
           warme host, geen reden om voor ieder van de honderden bestanden een
           nieuw Chromiumproces te starten. Alleen aanvullende procesvlaggen
           of onbekende launchopties vereisen isolatie. */
        const bijzondereArgs = (Array.isArray(o.args) ? o.args : [])
          .filter((arg) => arg !== '--no-sandbox');
        const gedeeldToegestaan = new Set(['args', 'executablePath', 'headless']);
        const bijzondereOptie = Object.keys(o).some((naam) => !gedeeldToegestaan.has(naam));
        return bijzondereArgs.length || bijzondereOptie
          ? mod.chromium.launch(o)
          : mod.chromium.connect(endpoint);
      };
    }
  }) };
}

function laadPlaywright(opties) {
  for (const p of [undefined, '/opt/node22/lib/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules']) {
    try {
      const mod = require(p ? require.resolve('playwright', { paths: [p] }) : 'playwright');
      /* NIET ALLEEN OF HET PAKKET LAADT, MAAR OF DE BROWSER ER IS. require()
         lukt ook als de bijbehorende Chromium ontbreekt; dan zakt pas de launch
         met "Executable doesn't exist", en dat is rood dat niets over de code
         zegt. Deze controle komt uit scripts/lib/scherm.js en staat sinds de
         samenvoeging van 20 augustus 2026 hier, op de ene plek. */
      /* In WebKit-stand (testMotor, hieronder) telt de WebKit van playwright,
         niet een Chromium: de WebKit-job installeert alleen WebKit, en de
         eigen driver hieronder kent geen WebKit. */
      if (testMotor() === 'webkit') { if (mod && webkitPad(mod)) return mod; continue; }
      if (mod && mod.chromium && fs.existsSync(process.env.RTG_BROWSER_PATH || mod.chromium.executablePath())) {
        const endpoint = process.env.RTG_SHARED_BROWSER_ENDPOINT;
        if (!endpoint) return mod;
        /* Een verbonden client ruimt bij `browser.close()` zijn eigen
           contexten op en verbreekt zijn verbinding. Het hostproces bezit
           Chromium en sluit hem pas na de volledige shard. */
        return metGedeeldeBrowser(mod, endpoint);
      }
    } catch (e) { /* volgende */ }
  }
  if (opties && opties.eigenDriver === false) return null;
  if (testMotor() === 'webkit') return null;   // geen WebKit gevonden: geenBrowser() zegt waarom
  try { const eigen = require('../server/lib/browser'); if (eigen.beschikbaar()) return eigen; } catch (e) { /* geen browser */ }
  return null;
}

/* Alle uitvoerbare chromiums onder PLAYWRIGHT_BROWSERS_PATH, nieuwste bouw
   eerst. De headless shell komt voor de volle browser: deze suite draait
   headless en de shell is daarvoor gemaakt. */
function bouwenInDeOmgeving() {
  const wortel = process.env.PLAYWRIGHT_BROWSERS_PATH;
  if (!wortel || wortel === '0') return [];
  let namen = [];
  try { namen = fs.readdirSync(wortel); } catch (e) { return []; }
  const nummer = (n) => Number((n.match(/-(\d+)$/) || [0, 0])[1]);
  const uit = [];
  for (const groep of [/^chromium_headless_shell-\d+$/, /^chromium-\d+$/]) {
    for (const naam of namen.filter(n => groep.test(n)).sort((a, b) => nummer(b) - nummer(a))) {
      for (const staart of ['chrome-linux/headless_shell', 'chrome-linux/chrome',
        'chrome-linux64/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        uit.push(path.join(wortel, naam, staart));
      }
    }
  }
  return uit;
}

let gekozenPad;   // eenmaal zoeken per proces; de schijf verandert niet halverwege
function browserPad(pw) {
  if (gekozenPad !== undefined) return gekozenPad;
  /* WIE HET ZELF ZEGT, HEEFT GELIJK -- OOK ALS HIJ ONGELIJK HEEFT. Staat er een
     RTG_BROWSER_PATH die niet bestaat, dan is dat geen reden om zelf maar iets
     te zoeken: dan draait de suite op een andere browser dan waarop iemand hem
     wilde draaien, en dat is stil substitueren. Precies wat deze module moet
     uitbannen. Een verkeerde aanwijzing is een fout, geen aanleiding tot raden. */
  const eigen = process.env.RTG_BROWSER_PATH;
  if (eigen) return (gekozenPad = fs.existsSync(eigen) ? eigen : false);

  /* Staat de vastgepinde bouw er, dan laat playwright hem zelf kiezen: null
     betekent hier "geen executablePath meegeven", en dat is iets anders dan
     "niets gevonden" (dat is false). Die twee door elkaar halen zou een
     werkende omgeving stilletjes op een vreemde bouw zetten. */
  try {
    const p = pw && pw.chromium && typeof pw.chromium.executablePath === 'function'
      ? pw.chromium.executablePath() : null;
    if (p && fs.existsSync(p)) return (gekozenPad = null);
  } catch (e) { /* een wikkel zonder executablePath: door naar het zoeken */ }

  for (const p of bouwenInDeOmgeving()) if (fs.existsSync(p)) return (gekozenPad = p);
  for (const p of ['/opt/pw-browsers/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (fs.existsSync(p)) return (gekozenPad = p);
  }
  return (gekozenPad = false);
}

/* De opties waarmee een browsertoets hem start. `extra` is wat DEZE toets nodig
   heeft (nepmedia, autoplay); --no-sandbox staat er altijd bij want als root is
   er geen andere manier. De gedeelde-browserwikkel weet dat deze basisvlag al
   op de warme host geldt. Geeft null als er geen browser is. */
function browserOpties(pw, extra) {
  const pad = browserPad(pw);
  if (pad === false) return null;
  const e = extra || {};
  const args = ['--no-sandbox'].concat(e.args || []).filter((a, i, r) => r.indexOf(a) === i);
  const opties = Object.assign({}, e, { args });
  if (pad) opties.executablePath = pad;
  return opties;
}

/* De reden om over te slaan, in woorden. Drie gevallen en drie zinnen: geen
   module, wel een module maar geen browser, en niets aan de hand. */
/* Via test/infra.js: zonder RTG_EIS_INFRA een etiket ([infra:browser]) dat de
   draaier telt, MET de schakelaar een zakker -- een omgeving die schermtoetsen
   belooft, laat ze niet stil overslaan. */
/* DE MOTOR VAN EEN BROWSERTOETS. Standaard Chromium; met RTG_TEST_MOTOR=webkit
   draait een toets die zijn browser via startBrowser() start in WebKit, de motor
   van Safari en van elke browser op iOS. Waarom: de kantoordeur liep op de
   iPhone van de eigenaar vast, en geen enkele toets draaide in WebKit
   (CONSOLIDATIE.md, fase 2). De CI-job "Kernroutes in WebKit"
   (.github/workflows/desktop-standard.yml) zet hem aan voor de kernroutes.

   Wat WebKit hier NIET kan: Chromium-vlaggen (--no-sandbox, nepmedia) en de
   CDP-sessies van een virtuele passkey. Een toets die die nodig heeft, start
   zijn browser dus niet via startBrowser(); de echte passkey op een iPhone staat
   op de handmatige checklist. Een onbekende motor is een fout, geen terugval. */
const MOTOREN = new Set(['chromium', 'webkit']);
function testMotor() {
  /* De oude tweede knop (RTG_TEST_WEBKIT=1, fase 2.3 opgeheven) is een fout en
     geen stille no-op: wie hem nog zet, verwacht WebKit en kreeg anders zonder
     melding alleen Chromium. */
  if (process.env.RTG_TEST_WEBKIT !== undefined) {
    throw new Error('RTG_TEST_WEBKIT bestaat niet meer; zet RTG_TEST_MOTOR=webkit (een knop voor alle browsertoetsen).');
  }
  const m = String(process.env.RTG_TEST_MOTOR || 'chromium').trim().toLowerCase();
  if (!MOTOREN.has(m)) throw new Error('RTG_TEST_MOTOR kent alleen chromium en webkit, niet: ' + m);
  return m;
}
/* DE MOTOREN VOOR EEN TOETS DIE ZELF OVER DE MOTOREN LOOPT (mobile-content,
   pass-startup, world-palette): Chromium is de referentie en draait altijd;
   WebKit komt erbij als hij de motor onder toets is. Dezelfde knop als
   testMotor(), zodat RTG_TEST_MOTOR=webkit overal hetzelfde betekent. */
function testMotoren() {
  return testMotor() === 'webkit' ? ['chromium', 'webkit'] : ['chromium'];
}
function webkitPad(pw) {
  try {
    const p = pw && pw.webkit && typeof pw.webkit.executablePath === 'function' ? pw.webkit.executablePath() : null;
    return p && fs.existsSync(p) ? p : false;
  } catch (e) { return false; }
}
function startBrowser(pw, extra) {
  if (testMotor() === 'webkit') {
    const e = Object.assign({}, extra || {});
    delete e.args;   // Chromium-vlaggen; WebKit kent ze niet
    return pw.webkit.launch(e);
  }
  return pw.chromium.launch(browserOpties(pw, extra));
}

function geenBrowser(pw) {
  const { vereist } = require('./infra');
  if (testMotor() === 'webkit') {
    return webkitPad(pw) ? false
      : vereist('browser', false, 'RTG_TEST_MOTOR=webkit, maar WebKit is niet geinstalleerd -- npx playwright install --with-deps webkit');
  }
  if (!pw) return vereist('browser', false, 'playwright niet beschikbaar in deze omgeving');
  if (browserPad(pw) === false) {
    return vereist('browser', false, 'playwright is er, maar geen enkele chromium start hier -- zet ' +
      'RTG_BROWSER_PATH of installeer de bouw die playwright vraagt');
  }
  return false;
}

function nepMediaArgs() {
  return ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
}

/* Installeer vóór de eerste pagina een browser-eigen testmicrofoon. Dit is geen
   kaal testobject: Web Audio maakt een echte live MediaStreamTrack die ook door
   RTCPeerConnection kan. Alleen de audiohardware wordt vervangen; videovragen
   blijven door Chromiums echte getUserMedia-implementatie lopen. Op een
   onveilige http-origin bestaat mediaDevices niet en blijft de productdiagnose
   daardoor ongewijzigd meetbaar. */
async function installeerNepMicrofoon(context) {
  await context.addInitScript(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    const echt = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async function (wensen) {
      wensen = wensen || {};
      if (!wensen.audio) return echt(wensen);
      const sporen = [];
      if (wensen.video) {
        const beeld = await echt({ video: wensen.video, audio: false });
        sporen.push(...beeld.getVideoTracks());
      }
      const AudioMotor = window.AudioContext || window.webkitAudioContext;
      if (!AudioMotor) throw new DOMException('Web Audio ontbreekt', 'NotSupportedError');
      const motor = new AudioMotor();
      const bron = motor.createOscillator();
      const uitgang = motor.createMediaStreamDestination();
      bron.frequency.value = 440;
      bron.connect(uitgang);
      bron.start();
      sporen.push(...uitgang.stream.getAudioTracks());
      return new MediaStream(sporen);
    };
  });
}


const KEUR_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMCAoHf3ZQAAAAASUVORK5CYII=';

async function keurLidGoed(base, token, codenaam, geboortedatum) {
  const post = (pad, body, tok) => fetch(base + pad, { method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  /* Op naam, want dit is een KYC-besluit: zie kantoorOpNaam hierboven. */
  const office = await kantoorAlsPersoon(base, 'RTG-OFFICE');
  if (!office) throw new Error('kantoor-inlog mislukt; is RTG_DEMO aan?');
  await post('/api/verify/upload', { image: KEUR_PNG }, token);
  await post('/api/verify/selfie', { image: KEUR_PNG }, token);
  const pend = await post('/api/office/verifications', {}, office);
  const mij = (pend.body.pending || []).find(x => x.codename === codenaam);
  if (!mij) throw new Error('lid ' + codenaam + ' staat niet in de keuringsrij');
  const r = await post('/api/office/verify', Object.assign({ userId: mij.id, decision: 'approve',
    faceMatch: true }, geboortedatum ? { geboortedatum } : {}), office);
  if (r.status !== 200) throw new Error('keuring mislukt: ' + JSON.stringify(r.body).slice(0, 160));
  return mij.id;
}

/* DOORVEGEN OVER EEN REGEL, EN WAAROM DIT HIER STAAT EN NIET VIER KEER.

   Dit stond als vier identieke kopieen in de vier gebaar-schermtoetsen, en de
   fout die erin zat, zat er dus ook vier keer in (LAT.md regel 4).

   DE DOBBELSTEEN DIE ERIN ZAT, MET DE METING ERBIJ. test/gebaar-bestanden.e2e.js
   zakte tegen een KOUD gestarte server ongeveer een op de vijf keer, altijd op
   dezelfde plek: de regel droeg zijn klasse, beide globals stonden er, en er kwam
   geen lade en geen data-gb -- het gebaar begon niet eens. Dat is op 20 augustus
   2026 nagerekend en het is geen fout in de laag maar een RACE MET EEN TIMER DIE
   ER HOORT TE ZIJN: shared/gebaar/gebaar-03b.js opent na 520 ms de actielade
   (lang drukken), en zet daarbij het lopende gebaar op nul. Tussen mouse.down()
   en de eerste mouse.move() zat een aparte CDP-ronde; op een pagina die nog
   bezig is met opstarten kan die de 520 ms overschrijden. Dan heeft de toets in
   de ogen van de laag een halve seconde stilgestaan, en dat IS vasthouden. De
   twee opdrachten gaan daarom in dezelfde protocolvlucht naar Chromium: `down`
   eerst, de beweging meteen erachter, zonder een bevestigingsronde ertussen.

   Bewezen door het met opzet te forceren: 600 ms wachten na down() geeft precies
   dezelfde eindstand, plus een open dialog.gb-blad die de oude aantekening nooit
   had gecontroleerd.

   Wat hier nu staat maakt dat zichtbaar in plaats van dodelijk: na de eerste
   beweging wordt gecontroleerd of het gebaar echt begonnen is. Zo niet, dan is
   het deze race, gaat de lade dicht en volgt EEN rendererpoging waarin neer,
   bewegen en loslaten synchroon worden afgeleverd. Een timer kan niet midden
   in één JavaScript-taak vallen. Ook die poging loopt door precies dezelfde
   pointerlisteners; alleen de CI-planner zit er niet meer tussen. Geen langere
   wachttijden: die maken een dobbelsteen stiller, niet eerlijker.

   DE WEG DIE HIJ NAM, EN WAAROM DIE TERUGKOMT. De terugval hierboven maakt de
   race onschadelijk, maar daarmee ook onzichtbaar: een proef die groen staat
   zegt niet of dat via de browser kwam of via de rendererpoging, en hoe vaak
   die tweede afgaat telde nergens (EDGE.md par. 11, ronde 2). veegDoor geeft
   daarom terug welke weg het werd: 'vlucht' (de protocolvlucht naar Chromium)
   of 'terugval' (de poging in de renderer). Wie het niet wil weten, negeert het.

   LOSLATEN IS EEN KEUZE. Met { loslaten: false } blijft de knop ingedrukt,
   zodat een proef kan kijken naar wat er ONDER een halve veeg ligt en daarna
   zelf loslaat met een echte page.mouse.up(). Dat geldt voor BEIDE wegen: in
   de vlucht gaat er geen mouseReleased achteraan, en de terugval heeft een
   eigen staart -- synthetisch neer en bewegen, zonder pointerup. De enige
   pointerup die de terugval dan nog stuurt, is die van de mislukte vlucht
   ervoor; na de laatste pointerdown komt er geen. Lukt de rendererpoging niet,
   dan wordt er wel losgelaten: een gebaar dat niet begon, hoort niet te
   blijven hangen terwijl de fout wordt gemeld. */
async function veegDoor(page, doos, opties) {
  const o = opties || {};
  const loslaten = o.loslaten !== false;
  /* DE TABEL EERST (ronde 2, stap 10). Lang drukken en stilstaan lezen hun
     drempel uit de grammatica, en de gebaarlaag laadt die zacht bij de eerste
     zet() of lijst(). Een veeg die valt voordat hij er is, veegt over een laag
     zonder lang drukken: dan is er geen wedloop, en bewijst de proef minder dan
     hij lijkt. Waar de gebaarlaag staat, wacht de helper dus op de tabel. Komt
     hij niet, dan is dat een gebrek van de laag en geen reden om zonder te vegen. */
  const tabel = await page.waitForFunction(() => !window.RTGGebaar || !!window.RTGGrammatica, null,
    { timeout: geduld(5000) }).then(() => true, () => false);
  if (!tabel) {
    throw new Error('de gebaarlaag staat er, maar de grammatica kwam niet (shared/gebaar/gebaar-01.js laadt hem ' +
      'bij de eerste zet() of lijst()); zonder DREMPELS is lang drukken uit en meet deze veeg iets anders dan hij lijkt');
  }
  const y = doos.y + (o.vanBoven ? Math.min(o.vanBoven, doos.height / 2) : doos.height / 2);
  const x0 = doos.x + doos.width * (Number.isFinite(o.startFractie) ? o.startFractie : 0.8);
  /* Dezelfde racevrije aanzet is ook nodig voor een halve veeg die alleen een
     lade opent. `afstand` en `stappen` veranderen daarom uitsluitend de maat;
     zonder opties blijft dit de volledige doorveeg die de naam belooft. */
  const px = Number.isFinite(o.afstand) ? o.afstand : -(doos.width * 0.62 + 90);
  const stappen = Number.isFinite(o.stappen) ? Math.max(2, Math.round(o.stappen)) : 22;
  const eerste = Math.sign(px || 1) * Math.max(10, Math.abs(px / stappen));
  const cdp = await page.context().newCDPSession(page);
  const beweeg = (x, ingedrukt) => cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved', button: ingedrukt ? 'left' : 'none', buttons: ingedrukt ? 1 : 0,
    x, y, force: ingedrukt ? 0.5 : 0
  });
  const druk = () => cdp.send('Input.dispatchMouseEvent', {
    type: 'mousePressed', button: 'left', buttons: 1, x: x0, y, clickCount: 1, force: 0.5
  });
  const los = (x) => cdp.send('Input.dispatchMouseEvent', {
    type: 'mouseReleased', button: 'left', buttons: 0, x, y, clickCount: 1
  });
  try {
    await beweeg(x0, false);
    const omlaag = druk();
    const aanzet = beweeg(x0 + eerste, true);
    await Promise.all([omlaag, aanzet]);
    const begonnen = await page.evaluate(() => !!document.querySelector('[data-gb]'));
    if (begonnen) {
      for (let i = 2; i <= stappen; i++) await beweeg(x0 + (px * i) / stappen, true);
      if (loslaten) await los(x0 + px);
      return 'vlucht';
    }

    await los(x0 + eerste);
    await page.keyboard.press('Escape');
    /* Een door de timer geopende actielade moet ook echt WEG zijn. Een vaste
       250 ms liet onder runnerdruk soms de dialoog of veeglade op de oude
       coordinaten staan; elementFromPoint raakte dan de bovenlaag in plaats
       van de regel die we opnieuw wilden bewegen. */
    await page.waitForFunction(() => !document.querySelector('.gb-blad,.gb-lade,[data-gb]'), null,
      { timeout: 5000 }).catch(() => {});
    const rendererPoging = await page.evaluate(({
      x0, y, px, stappen, eerste, kiezer, startFractie, afstand, vanBoven, loslaten
    }) => {
      /* De regel uit zijn rechthoek, niet het toevallige bovenste element op
         dat punt. Na een langdruk kan daar nog één frame een verdwijnende
         dialoog liggen; de rij zelf is de ingang die deze proef bedoelt.

         Een proef die zijn rij kent geeft bovendien een kiezer mee. Onder
         runnerdruk kan de lijst tussen de eerste browserpoging en deze poging
         opnieuw zijn getekend. Dan zijn de oude coordinaten geen identiteit:
         zoek de nieuwe rij op en meet haar opnieuw.

         Zonder kiezer geldt hetzelfde in het klein: eerst de rij die het punt
         echt bevat, en anders de rij waarvan het midden er verticaal het
         dichtst bij ligt. Ligt er op dat punt geen rij meer omdat het meubel is
         verschoven, dan is er niets stuk -- en dan hoort deze poging dat te
         zeggen in plaats van "de gebaarbedrading zelf stuk". Zakken doet hij
         nog steeds als er GEEN enkele rij is of als de laag de beweging niet
         oppakt, en de melding zegt welke van de twee het was. */
      const gekozen = kiezer ? document.querySelector(kiezer) : null;
      const rijen = [...document.querySelectorAll('.gb-rij')];
      if (!gekozen && !rijen.length) return 'geen-rij';
      const raakt = rijen.find((rij) => {
        const r = rij.getBoundingClientRect();
        return x0 >= r.left && x0 <= r.right && y >= r.top && y <= r.bottom;
      });
      const dichtstbij = rijen.slice().sort((a, b) => {
        const ma = a.getBoundingClientRect(), mb = b.getBoundingClientRect();
        return Math.abs((ma.top + ma.bottom) / 2 - y) - Math.abs((mb.top + mb.bottom) / 2 - y);
      })[0];
      const doel = (gekozen && gekozen.closest('.gb-rij')) || raakt || dichtstbij;
      if (!doel) return 'geen-rij';
      let beginX = x0, middenY = y, verschuiving = px, eersteStap = eerste;
      if (gekozen) {
        const r = doel.getBoundingClientRect();
        const fractie = Number.isFinite(startFractie) ? startFractie : 0.8;
        beginX = r.left + r.width * fractie;
        middenY = r.top + (Number.isFinite(vanBoven) ? Math.min(vanBoven, r.height / 2) : r.height / 2);
        verschuiving = Number.isFinite(afstand) ? afstand : -(r.width * 0.62 + 90);
        eersteStap = Math.sign(verschuiving || 1) * Math.max(10, Math.abs(verschuiving / stappen));
      } else if (doel !== raakt) {
        /* Op de rij die we werkelijk pakken, en niet op de oude coordinaten:
           na een herteking kan die een stuk hoger of lager liggen. */
        const doelDoos = doel.getBoundingClientRect();
        middenY = doelDoos.top + doelDoos.height / 2;
        beginX = Math.min(Math.max(x0, doelDoos.left + 4), doelDoos.right - 4);
      }
      const pid = 917;
      const stuur = (type, x, buttons) => doel.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, view: window, pointerId: pid,
        pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0,
        buttons, clientX: x, clientY: middenY
      }));
      stuur('pointerdown', beginX, 1);
      stuur('pointermove', beginX + eersteStap, 1);
      const begon = doel.hasAttribute('data-gb');
      if (begon) {
        for (let i = 2; i <= stappen; i++)
          stuur('pointermove', beginX + (verschuiving * i) / stappen, 1);
      }
      if (!begon) { stuur('pointerup', beginX + eersteStap, 0); return 'niet-opgepakt'; }
      if (loslaten) stuur('pointerup', beginX + verschuiving, 0);
      return true;
    }, {
      x0, y, px, stappen, eerste, kiezer: o.kiezer || null,
      startFractie: o.startFractie, afstand: o.afstand, vanBoven: o.vanBoven, loslaten
    });
    if (rendererPoging !== true) {
      throw new Error('het gebaar begon niet via browserinput en ook niet in één rendererhandeling (' +
        (rendererPoging === 'geen-rij' ? 'er stond geen enkele .gb-rij op het scherm'
          : 'de gebaarlaag pakte de beweging niet op') + '); dan is de gebaarbedrading zelf stuk.');
    }
    return 'terugval';
  } finally {
    await cdp.detach();
  }
}


/* GEDULD DAT MEESCHAALT MET DE MACHINE.

   Een vaste tijdslimiet in een toets meet twee dingen tegelijk: of de code
   antwoordt, en of de machine vrij was. Op een lege laptop is dat hetzelfde;
   op een volle CI-runner niet, en dan is rood geen bevinding maar drukte.

   Dit huis wist dat al voor het opstarten van een server (zie de kop van
   startEens hieronder, waar dezelfde les twee keer is geleerd). Het gold alleen
   niet voor de losse deadlines in de toetsen zelf. Vandaar deze ene plek: geef
   een basis in milliseconden, krijg er de tijd voor terug die bij de huidige
   belasting hoort. Op een rustige machine verandert er niets.

   Nooit ONBEPERKT: een aanroep die nooit antwoordt hoort een toets te laten
   zakken en niet te laten hangen. Het plafond is vijf keer de basis. */
function geduld(basisMs) {
  const kernen = Math.max(1, os.cpus().length);
  const druk = os.loadavg()[0] / kernen;                       // 1 = precies vol
  return Math.round(basisMs * Math.min(5, Math.max(1, 1 + druk)));
}

/* HOE DRUK STAAT DEZE MACHINE, als vermenigvuldiger voor geduld.

   Dit stond als twee regels middenin startEens(), en daardoor had
   test/domeinalleen.test.js -- dat zijn eigen server start en dus zijn eigen
   wachtlus heeft -- een harde 25 seconden die nooit meeschaalde. Die toets zakte
   daarop in een volle testronde en slaagde er los naast, wat precies het beeld
   geeft waar de kop hierboven voor waarschuwt: "server werd niet gezond" terwijl
   er niets stuk was.

   Eén plek dus, en geen derde kopie (LAT.md regel 4). */
function drukte() {
  const kernen = Math.max(1, os.cpus().length);
  const druk = os.loadavg()[0] / kernen;                       // 1 = precies vol
  return { kernen, druk, extra: Math.min(5, Math.max(1, Math.ceil(1 + druk))) };
}


/* DE DEUR IN DE VOET VAN DE BANK.

   RTG Command is de landing op elke breedte, en sinds het springboard als scherm
   verdween (WERELD.md) is er niets meer om naar op te vouwen. Deze helper opent
   de deur in de VOET van de bank -- dezelfde weg die een lid heeft. `naam` is de
   tekst op die deur.

   HIJ STOND IN apps-ui.e2e.js, en werkscherm, pinherstel en zegel-ui riepen hem
   aan alsof hij van hen was. Node deelt geen scope tussen toetsbestanden, dus
   dat is een ReferenceError -- en die valt pas op de tak van de toets die hem
   raakt, en dus pas in CI. Vandaar hier, waar gedeeld gereedschap hoort. */
async function edgeCatalogus(page) {
  if (await page.locator('.rtg-edge-faces').count()) {
    await page.click('[role="tab"][data-edge-face="all"]');
    await page.click('.rtg-edge-smart-doors a');
  }
}

/* EEN SCHILCONTRACT VOOR OUDE EN GEMIGREERDE SCHERMEN.

   Een DS-scherm bouwt bewust geen world-desktop-runtime meer. Wachten op het
   oude data-rtg-desktop-state zou daar dus dertig seconden wachten op iets dat
   juist niet mag ontstaan. Beide presentaties zijn gereed zodra hun eigen ene
   Edge er staat; dit hulpje bewaakt die producttoestand zonder een legacy-schil
   op een gemigreerd scherm terug te eisen. */
async function wachtOpSchil(page, opties) {
  await page.waitForSelector(
    'body[data-rtg-desktop-state="ready"][data-rtg-adaptive-ready="true"], html[data-ds] .ds-edge__balk',
    { state: 'attached', ...(opties || {}) }
  );
}

async function edgeActies(page) {
  await wachtOpSchil(page);
  /* Volledige DS-schermen hebben hun eigen centrale Edge en laden de oude
     Adaptive Edge bewust niet. De proef gebruikt in beide presentaties
     dezelfde gebruikershandeling: Acties openen en de zichtbare bediening
     lezen. Zo blijft de helper één contract, zonder een legacy-Edge terug op
     een gemigreerd scherm te eisen. */
  if (await page.locator('html[data-ds] .ds-edge__balk [data-ds-edge="acties"]').count() &&
      !await page.locator('body[data-rtg-adaptive-ready="true"]').count()) {
    const blad = page.locator('#dsEdgeBlad:not([hidden])');
    // Browserherstel kan na reload nog een scrollgebeurtenis afleveren.
    // Klapt Edge precies tijdens de klik in, open dan de echte lippenknop;
    // nooit verborgen bediening forceren of de toestand via script wijzigen.
    for (let poging = 0; poging < 3 && !await blad.isVisible(); poging++) {
      if (await page.locator('.ds-edge__ontvouw').isVisible()) await page.locator('.ds-edge__ontvouw').click();
      try {
        if (await page.locator('.ds-edgewerk').isVisible()) {
          await require('./edge-weergave-helper').openEdgeMenu(page);
          await page.getByRole('button', { name: 'Meer mogelijkheden', exact: true }).click();
          await blad.getByRole('button', { name: 'Acties op dit scherm', exact: true }).click();
        } else await page.locator('.ds-edge__balk [data-ds-edge="acties"]').click({ timeout: 2000 });
      } catch (fout) {
        if (poging === 2 || !await page.locator('.ds-edge__ontvouw').isVisible()) throw fout;
      }
    }
    await blad.waitFor({ state: 'visible' });
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    return blad.innerText();
  }
  // Het ene oppervlak verandert van vorm: een open sheet vervangt de balk.
  // Chat/mail lenen hun echte invoer aan de surface; haar mond opent dezelfde
  // acties. Nooit op de bewust verborgen oude balk blijven wachten.
  if (!await page.locator('.rtg-adaptive-sheet').isVisible()) {
    const command = await persoonlijkCommandocentrum(page);
    if (command) await command.getByRole('button', { name: 'Acties op dit scherm', exact: true }).click();
    else {
    const mounted = page.locator('.rtg-adaptive-surface [data-rtg-adaptive-action="ai"]');
    if (await mounted.isVisible()) await mounted.click();
    else {
      const bar = page.locator('.rtg-adaptive-bar');
      const context = bar.locator('[data-rtg-adaptive-action="context"]');
      // Quiet Presence houdt alleen de centrale 44px-bediening zichtbaar. De
      // altijd bereikbare Rahul-knop krijgt eerst toetsenbordfocus; focusin
      // activeert het bestaande oppervlak en houdt de rusttimer tegen totdat
      // de contextknop zelf focus heeft. Alleen hover gebruiken is hier een
      // wedloop: de muis kan tijdens het verbreden kort buiten de balk vallen.
      if (!await context.isVisible()) {
        await bar.locator('[data-rtg-adaptive-action="ai"]').focus();
        await context.waitFor({ state: 'visible' });
      }
      await context.focus();
      await context.click();
    }
    }
  }
  await page.waitForSelector('.rtg-adaptive-sheet:not([hidden])', { state: 'visible' });
  await page.waitForSelector('.rtg-adaptive-controls', { state: 'visible' });
  // De bronbediening kan na het openen nog eenmaal via de bestaande
  // MutationObserver worden ververst. Wacht twee browserframes: het eerste
  // voert die render uit, het tweede bewijst dat de zichtbare kopie stabiel is.
  // Zo raakt een onmiddellijke Playwright-klik niet een zojuist vervangen knop.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.locator('.rtg-adaptive-controls').innerText();
}

async function edgeBediening(page, naam, actieId) {
  await edgeActies(page);
  const dsBlad = page.locator('#dsEdgeBlad:not([hidden])');
  if (await dsBlad.isVisible()) {
    const knop = actieId ? dsBlad.locator('[data-ds-action-id="' + actieId + '"]')
      : dsBlad.getByRole('button', { name: naam, exact: true });
    await knop.click();
    return;
  }
  const knop = page.locator('.rtg-adaptive-controls').getByRole('button', { name: naam, exact: true });
  if (!await knop.count()) {
    const stand = await page.evaluate(() => ({
      body: { ...document.body.dataset },
      bediening: Array.from(document.querySelectorAll('.rtg-adaptive-controls button')).map(b => b.textContent.trim()),
      bronnen: Array.from(document.querySelectorAll('[data-rtg-edge-controls] button')).map(b => b.textContent.trim()),
      contextVerborgen: !!document.querySelector('.rtg-edge-2-context')?.hidden
    }));
    throw new Error('Edge-bediening "' + naam + '" ontbreekt na een stabiele render: ' + JSON.stringify(stand));
  }
  await knop.click();
}

/* De lippen openen eerst het fotografische Edge-scherm. Rahul is daar één
   van de vijf vloeiende standen en draagt daarna over aan het beveiligde
   gesprek. Tests nemen dezelfde zichtbare route als een gebruiker. */
async function edgeRahul(page) {
  if (await page.locator('html[data-ds] .ds-edge__ontvouw').count()) {
    const ingang=page.locator('.ds-edge__ontvouw');
    if(await ingang.isVisible())await ingang.click();
    await page.locator('.ds-edgewerk__invoer textarea').waitFor({state:'visible'});
    return;
  }
  const command = await persoonlijkCommandocentrum(page);
  if (command) {
    await command.getByRole('button', { name: 'Vraag Rahul', exact: true }).click();
    return;
  }
  const mouth = page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]');
  if (await mouth.isVisible()) await mouth.click();
  else await page.locator('.rtg-adaptive-sheet [data-rtg-sheet-action="ai"]').click();
  /* Op routes zonder eigen vraagvlak opent de mond eerst het fotografische
     Edge-scherm. Rahul is daar een stand in de vaste modenavigatie, geen knop
     in de foto zelf. De oude helper zocht een niet-bestaand data-cinema-attribuut
     en wachtte daarna dertig seconden op een knop uit de volgende stand. */
  const cinema = page.locator('.rtg-edge-cinema');
  if (await cinema.isVisible()) {
    const rahul = page.locator('.rtg-adaptive-modes [data-rtg-adaptive-mode="rahul"]');
    await rahul.waitFor({ state: 'visible' });
    await rahul.click();
  }
  const open = page.getByRole('button', { name: 'Open beveiligd gesprek' });
  await open.waitFor({ state: 'visible' });
  await open.click();
}

/* Eén zichtbare invoerroute voor de meter en de voltooi-scenario's. De
   toegankelijke naam blijft gelijk wanneer Edge input door textarea vervangt. */
async function vraagRahul(page, opdracht) {
  await edgeRahul(page);
  const werkveld = page.locator('.ds-edgewerk__invoer');
  const scope = await werkveld.isVisible() ? werkveld : page;
  const veld = scope.getByRole('textbox', { name: 'Vraag Rahul', exact: true });
  await veld.fill(opdracht);
  await veld.press('Enter');
}

async function persoonlijkCommandocentrum(page) {
  const bestaand = page.getByRole('dialog', { name: 'Uw commandocentrum', exact: true });
  if (await bestaand.isVisible()) return bestaand;
  const knop = page.getByRole('button', { name: /^(Open persoonlijk commandocentrum|Persoonlijk commandocentrum)$/ });
  if (!await knop.isVisible()) return null;
  await knop.click();
  const dialog = page.getByRole('dialog', { name: 'Uw commandocentrum', exact: true });
  await dialog.waitFor({ state: 'visible' });
  return dialog;
}

async function edgeZoek(page, query) {
  await page.getByRole('button', { name: 'Open persoonlijk commandocentrum', exact: true }).waitFor({ state: 'visible' });
  const dialog = await persoonlijkCommandocentrum(page);
  await page.waitForFunction(() => document.querySelector('.ds-edge-command__dialog')?.getAttribute('aria-busy') !== 'true');
  await dialog.getByRole('searchbox', { name: 'Zoek alle RTG-functies' }).fill(query);
  return dialog;
}

async function edgeWerkbladen(page) {
  if (await page.locator('.rtg-edge-faces').count())
    await page.locator('[data-edge-command-bank]:visible').click();
}

/* HET ADRES VAN DE EIGEN PAS-APP van een ingelogd lid.

   Een account weet bij welke pas het hoort. Opent de browser /apps/app.html
   ZONDER ?pas= (of in een andere pas-app), dan doet de app zelf
   location.replace naar ?pas=<tier> (app-main-04.js; zonder ?pas= is de lijst
   `magHier` leeg, dus dat gebeurt ALTIJD). Een toets die het kale adres opent
   en daarna meteen navigeert of wacht, racet met die omleiding: zo stond main
   twee merges rood op werkscherm.e2e (lokaal 3 van 6 op net::ERR_ABORTED onder
   belasting, in CI een kale timeout).

   Deze helper vraagt de SERVER welke pas bij het token hoort -- dezelfde vraag
   die de app stelt (/api/state) -- en rekent het doel uit met dezelfde regel
   (guest -> rtg). Hij raadt dus niets: registreert een toets als 'business'
   maar geeft de server 'rtg', dan opent de toets de rtg-app, net als een lid.
   Een tier zonder pas-app is een fout met de reden erbij, geen stille terugval.

   Wie de omleiding ZELF toetst (premium.e2e), opent het kale adres bewust. */
async function pasAppAdres(base, token, extra) {
  const r = await fetch(base + '/api/state', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: '{}' });
  const d = await r.json().catch(() => ({}));
  const tier = d && d.state && d.state.user && d.state.user.tier;
  const doel = tier === 'guest' ? 'rtg' : tier;
  if (!['rtg', 'lifestyle', 'business'].includes(doel)) {
    throw new Error('pasAppAdres: de server gaf geen pas voor dit token (HTTP ' + r.status + ', tier ' +
      JSON.stringify(tier) + '). De app toont dan de poort en leidt niet om; open het kale adres bewust.');
  }
  const q = new URLSearchParams(extra || {});
  q.set('pas', doel);
  return base + '/apps/app.html?' + q.toString();
}

async function bankDeur(page, naam, opties) {
  const ms = (opties && opties.timeout) || 15000;
  /* Tijdens login wordt de gesloten Command-root door de echte werktafel
     vervangen. Een kort zichtbare gesloten root is nog geen bedienbare deur. */
  await page.waitForSelector('#rtgCommand[data-stand="open"]', { state: 'visible', timeout: 10000 });
  if (await page.locator('html[data-ds] .ds-edge__ontvouw').count()) {
    if (naam==='Rahul') await edgeRahul(page);
    else if (naam==='Instellingen') { const toegang=page.locator('.rnd-toets.ds-randen-toets'); await toegang.focus(); await toegang.press('Enter'); }
    else throw new Error('Onbekende bankdeur: '+naam);
    return;
  }
  const command = page.locator('.ds-edge-command__nav');
  if (await command.isVisible()) {
    if (naam === 'Rahul') await edgeRahul(page);
    else if (naam === 'Instellingen') await command.getByRole('button', { name: 'Instellingen', exact: true }).click();
    else throw new Error('Onbekende bankdeur: ' + naam);
    return;
  }
  if (naam === 'Rahul') {
    await page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="ai"]').click({ timeout: ms });
    return;
  }
  const mobielDicht = await page.evaluate(() => matchMedia('(max-width:999px)').matches &&
    !document.getElementById('rtgCommand').classList.contains('bank-open'));
  if (mobielDicht) {
    /* Met Edge is zijn zichtbare menuknop de enige eigenaar van dezelfde lade.
       Zonder Edge (of vóór de opt-in) blijft de oorspronkelijke greep de weg. */
    await page.waitForFunction(() => !document.querySelector('.rtg-edge-menu') ||
      document.querySelector('.rtg-edge-menu[data-rtg-command-brug="true"]'), null,
    { timeout: 5000 }).catch(() => {});
    const edge = page.locator('.rtg-adaptive-bar [data-rtg-adaptive-action="menu"]');
    await edge.waitFor({ state: 'visible', timeout: 10000 });
    await edge.click(); await edgeWerkbladen(page);
    await page.waitForSelector('#rtgCommand.bank-open', { timeout: 5000 });
  }
  // Een deur heeft dezelfde betekenis wanneer de browser een andere taal kiest.
  const sleutel = { Instellingen: 'instellingen', Rahul: 'rahul' }[naam];
  if (!sleutel) throw new Error('Onbekende bankdeur: ' + naam);
  const deur = page.locator('#rtgCommand .cmd-bankvoet [data-deur="' + sleutel + '"]');
  await deur.waitFor({ state: 'visible', timeout: ms });
  await deur.click();
}

module.exports = { startBrowser, testMotor, testMotoren, webkitAfbreking, afbrekingsTekst, afgebrokenIn, edgeActies, edgeBediening, edgeRahul, vraagRahul, edgeZoek, edgeCatalogus, edgeWerkbladen, bankDeur, pasAppAdres, bewaakKind, binnenEenDag, browserOpties, drukte, elevateTier, geduld, geenBrowser, wachtOpWaarde, wachtOpSchil,
  installeerNepMicrofoon, kantoorAlsPersoon, kantoorKoppelBody, maakBetaaldRtgTestaccount, zaakMensOpNaam, keurLidGoed, laadPlaywright, laadScherm, metGedeeldeBrowser, letOpFouten,
  nepMediaArgs, opstartGeduld, startServer, stroomAdres, stop, stopHard, stopNet, veegDoor, volgVerzoeken, vrijePoort, vrijePoortReeks, efemeerBereik,
  wachtOpRust, wachtTot, wachtOpTekst, wachtOpZichtbaar, wachtOpVerandering,
  wachtOpNetstilte, wachtOpVloeiend, wachtOpBestand, klikEnWacht, tekstVan, postJson,
  // testhaken om de strenge poort zelf te kunnen verifieren
  verwachtServerfout,
  _poort: { luisterOpFouten, serverUitzonderingen, verwachteFouten, isFataal: (r) => FATAAL.test(r) } };
