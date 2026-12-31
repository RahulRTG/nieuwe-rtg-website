#!/usr/bin/env node
/* ============================================================================
   DE HERSTELPROEF -- doet de tegenhanger werkelijk ongedaan wat de heenweg deed?

   WAAROM DIT ER IS. HERSTEL.json leidt tegenhangers af uit NAMEN: naast
   /api/agenda/toevoegen staat /api/agenda/verwijder, dus dat zal wel de
   omkering zijn. De hoogste graad die zo'n afleiding kan halen is `vermoed`, en
   dat stond er eerlijk bij: 74 vermoed, 0 bevestigd. Zolang `bevestigd` leeg is
   mag geen scherm en geen bon een terugweg beloven -- en compenserend handelen
   in een AI-keten is daarmee onbewezen.

   Dit is het instrument dat in BEWIJSSCHULD.json onder `herstel-onbevestigd`
   als ontbrekend stond. Het VOERT het paar uit: heen, kijken, terug, kijken.

   DE MEETLAT: TWEE BEELDEN, NIET EEN. De droogloop telt het versienummer van
   elke collectie, want die beantwoordt "is er iets gebeurd". Voor "staat het er
   weer zoals het stond" is dat de verkeerde vraag: `ver` loopt alleen maar op.
   Daarom leest deze proef de INHOUD (een hash per collectie), en gebruikt hij
   het versiebeeld alleen om te zien of een stap uberhaupt werk deed. Beide
   komen uit scripts/droogloop.js -- er komt geen tweede lezer van de opslag bij.

   VIER UITSLAGEN, EN DRIE ERVAN ZIJN GEEN BEWIJS:

     exact         na de terugweg is de inhoud van elke geraakte collectie
                   letterlijk terug op wat zij voor de heenweg was.
     compensatie   de terugweg deed werk in dezelfde collecties, maar de inhoud
                   is niet dezelfde. Dat is een geldige vorm van herstel (een
                   creditnota wist geen factuur) en het is GEEN exact herstel;
                   wie die twee gelijkstelt, belooft een terugweg die er niet is.
     geen-herstel  de terugweg draaide en veranderde niets. Dan is de naam een
                   belofte en de handeling niet.
     nietBeproefd  de heenweg deed geen werk (geen geldig lijf, geen rechten,
                   404). Dan valt er niets om te draaien -- en dit is met opzet
                   een eigen uitslag en geen `geen-herstel`: niet gemeten mag
                   nooit als een oordeel langskomen.

   WAT DEZE PROEF NIET KAN. Zij weet niet WELK ding de terugweg moet aanwijzen.
   Zij probeert de identificerende velden uit het antwoord van de heenweg door
   te geven; lukt dat niet, dan is de uitslag `nietBeproefd` en niet
   `geen-herstel`. Zij toetst een paar dus in het gunstigste geval -- een
   bevestiging hier is geen bewijs dat het paar ONDER ALLE OMSTANDIGHEDEN
   omkeert.

   Draaien: npm run herstelproef        (alle vermoede paren)
            npm run herstelproef -- --pad /api/agenda/toevoegen
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { stempel, eisSchoneBoom, magSchrijven } = require('./lib/stempel');
const { start } = require('./lib/wegwerpserver');
const { plausibelLijf } = require('./lib/rolproef');
const wereld = require('./lib/herstelwereld');
const { opslagBeeld, inhoudsBeeld, verschil, isSpoor } = require('./droogloop');

const WORTEL = path.join(__dirname, '..');

/* De velden waarmee een terugweg zijn doelwit aanwijst. Uit het antwoord van de
   heenweg gehaald, en niet verzonnen: een terugweg die een id wil en er geen
   krijgt, geeft 404 en dat zou hier ten onrechte "herstelt niet" heten. */
/* `iban` staat erbij omdat de bankroutes daarmee hun rekening aanwijzen, en
   `adres` omdat een website dat doet. Zonder die twee gaf /api/bank/akkoord een
   antwoord waar geen enkele sleutel uit te halen viel, en heette het paar
   "niet beproefd" terwijl de rekening er gewoon stond. */
const SLEUTELVELDEN = ['id', 'code', 'nummer', 'ref', 'sleutel', 'uuid', 'iban', 'adres'];

/* Geeft de sleutels EN of ze te vertrouwen zijn. Dat tweede is geen luxe: komt
   een id uit het LAATSTE element van een lijst, dan is dat een gok -- bij een
   agenda met een item werkt hij, bij een agenda met vijf wees hij een ander
   item aan. De proef mag daarop geen BESCHULDIGING bouwen ("deze terugweg doet
   niets"); zie het gebruik van `uitLijst` verderop. */
function sleutelsMet(antwoord) {
  const uit = {};
  let uitLijst = false;
  const kijk = (o, diepte, inLijst) => {
    if (!o || typeof o !== 'object' || diepte > 3) return;
    for (const [k, v] of Object.entries(o)) {
      if (SLEUTELVELDEN.includes(k) && (typeof v === 'string' || typeof v === 'number')) {
        if (uit[k] === undefined) { uit[k] = v; if (inLijst) uitLijst = true; }
      } else if (Array.isArray(v)) { if (v.length) kijk(v[v.length - 1], diepte + 1, true); }
      else if (v && typeof v === 'object') kijk(v, diepte + 1, inLijst);
    }
  };
  kijk(antwoord, 0, false);
  return { waarden: uit, uitLijst };
}
const sleutelsUit = (antwoord) => sleutelsMet(antwoord).waarden;

/* DE ROL KOMT UIT DE METING, NIET UIT HET PAD. Wie /api/supplier/ ziet en
   daaruit "leverancier" afleidt, zit er bij elke uitzondering naast -- en een
   verkeerde rol geeft 401, wat hier `nietBeproefd` heet. IDEMPROEF.json noteert
   per route met welke rol hij bereikbaar bleek; die nemen we over.

   De eerste ronde draaide alleen als LID en zette 67 paren op nietBeproefd,
   waarvan 28 met een 401. Dat was geen eigenschap van die paren maar van de
   proef. */
function rollenUit(idemproef) {
  const uit = {};
  for (const r of (idemproef || {}).perRoute || []) if (r && r.pad && r.rol) uit[r.pad] = r.rol;
  return uit;
}

function parenUit(register, rollen) {
  const uit = [];
  const r = rollen || {};
  for (const [pad, v] of Object.entries((register || {}).per || {}))
    /* OOK DE AL BEVESTIGDE PAREN, en dat is geen dubbel werk maar de enige
       manier waarop dit register klopt. HERSTEL.json leest deze uitslag om zijn
       graad te bepalen; nam de proef alleen `vermoed`, dan verdween een
       bevestiging bij de volgende ronde uit de uitslag en daarmee uit het
       register -- een bevestiging die zichzelf opheft. En inhoudelijk: een
       terugweg die vorige maand werkte en vandaag niet meer, hoort te zakken. */
    if (v && (v.graad === 'vermoed' || v.graad === 'bevestigd') && v.tegenhanger)
      /* De rol van de HEENWEG bepaalt de sessie. Vraagt de terugweg een andere
         rol, dan geeft hij 401 en heet het paar nietBeproefd -- eerlijk, want
         een terugweg die een andere mens nodig heeft is een ander verhaal dan
         een terugweg die niet werkt. */
      uit.push({ heen: pad, terug: v.tegenhanger, rol: r[pad] || 'member' });
  return uit;
}

/* Wat de route ZEI, en niet alleen welk nummer hij gaf. Een 404 met "Die
   kamercode bestaat niet (meer)" is op te lossen; een kale 404 laat je zoeken.
   De eerste ronde had alleen het nummer, en dat kostte een probeerscript. */
function zeg(antwoord) {
  const d = antwoord && antwoord.data;
  const t = d && (d.error || d.fout || d.melding);
  return t ? String(t).slice(0, 120) : 'geen bericht';
}

/* HET BEZITSBEWIJS (18 oktober 2026). Sinds A-P1-04 vragen de bank, RTG Pay en
   de wallet een eigen account met een toestel dat elk zwaar verzoek
   ondertekent; de demo-pas uit /api/login kan dat per definitie niet. Zonder
   dit kreeg elk bankpaar een 403 en heette het `nietBeproefd` -- en een
   bevestigd paar dat zo terugvalt, laat GELDDEKKING.json zakken zonder dat er
   een terugweg is stukgegaan. Dezelfde weg als scripts/idemproef-route.js: een
   proeflid met een gebonden toestel (./lib/proeftoestel.js), alleen op een
   ZWAAR pad, en alleen in plaats van de demo-pas. De poort blijft zoals in
   productie. `TOESTEL` wijst een token naar het toestel dat ervoor tekent,
   `ALS` een demo-token naar het proeflid dat hem op een zwaar pad vervangt. */
const { zwaarPad } = require('../server/kern/identiteit/bezitsbewijs');
const proeftoestel = require('./lib/proeftoestel');
const TOESTEL = new Map();
const ALS = new Map();
const { EIGEN_ACCOUNT } = require('./lib/herstelstad');
let OPROEP = 0;
/* Wanneer de proef voor het laatst iets vroeg; zie `uitlijnen`. */
let LAATSTE_OPROEP = 0;
async function roep(basis, pad, token, lijf) {
  try {
    /* ELKE OPROEP VAN DEZE PROEF IS EEN BEWUSTE, APARTE OPDRACHT, en zegt dat
       met een eigen Idempotency-Key. Zonder die kop viel de tweede voorbereiding
       binnen het dubbeltikvenster van de idem-poort: /api/office/atelierweb/bewaar
       kreeg dan het EERSTE antwoord terug, met het id van een sjabloon dat de
       opwarmronde al had verwijderd, en de heenweg /verwijder raakte niets.
       De proef mat zo de poort en niet het paar (MENSGROND, 18 oktober 2026). */
    const koppen = { 'Content-Type': 'application/json', 'Idempotency-Key': 'herstelproef-' + (++OPROEP) };
    /* Ook hier een eigen account en geen demo-pas: een kwestie weigert
       een gedeelde sessie met zoveel woorden. */
    if (EIGEN_ACCOUNT.test(pad) && ALS.has(token)) token = ALS.get(token);
    if (zwaarPad(pad)) {
      if (ALS.has(token)) token = ALS.get(token);
      const t = TOESTEL.get(token);
      if (t) koppen[proeftoestel.KOP] = await t.teken('POST', pad);
    }
    koppen.Authorization = 'Bearer ' + token;
    LAATSTE_OPROEP = Date.now();
    const r = await fetch(basis + pad, {
      method: 'POST',
      headers: koppen,
      body: JSON.stringify(lijf)
    });
    return { status: r.status, data: await r.json().catch(() => null) };
  } catch (e) { return { status: 0, data: null }; }
}

/* Alleen de collecties die er werkelijk toe doen: de huishouding (apiSpoor,
   handelingLog) verandert bij ELKE oproep en zou elk paar op "niet hersteld"
   zetten. Dat is dezelfde scheiding als in de droogloop, uit hetzelfde bestand. */
/* EN HET BEZITSBEWIJS HOORT DAARBIJ -- besluit van de eigenaar, 18 oktober
   2026. `bezitsbewijzen` (kern/identiteit/bezitsbewijs.js) is de
   herhaalkast van de ondertekende verzoeken: elk zwaar verzoek zet er zijn
   eigen jti in, en die verloopt pas na drie minuten. Daarmee zegt hij DAT er
   een ondertekend verzoek binnenkwam, net als apiSpoor en audit_rij zeggen dat
   er een verzoek was -- en niets over het domein. Zonder deze regel kon geen
   enkel paar op een zwaar pad ooit `exact` halen, ook niet als de bank zijn
   pas letterlijk terugzette: /api/bank/pas/uitgeven en /api/wallet/voeg
   zakten op precies deze ene collectie, en de proef had haar in de ronde
   ervoor gemeten (bankPassen en wallet stonden exact terug).

   Dit staat HIER en niet in SPOREN van scripts/droogloop.js: de droogloop
   vraagt "is er iets gebeurd", en een ondertekend verzoek is daar wel degelijk
   iets. Het besluit gaat alleen over de vraag van deze proef: staat het domein
   er weer zoals het stond? */
const HUISHOUDING_HERSTEL = ['bezitsbewijzen'];
const domein = (lijst) => (lijst || []).filter(n => !isSpoor(n) &&
  !HUISHOUDING_HERSTEL.includes(String(n).split(':').pop()));

/* WACHTEN TOT DE OPSLAG STIL LIGT, in plaats van een vast aantal milliseconden.
   Dat is geen nettigheid maar een reparatie: /api/agenda/toevoegen kwam als
   `exact` door wanneer hij alleen draaide en als "raakte niets aan" in de volle
   ronde -- dezelfde code, dezelfde invoer, een andere uitslag. De schrijver is
   asynchroon, en onder belasting was 200 ms te kort. Een proef die van de
   drukte afhangt, meet de drukte.

   EN STILTE IS NIET GENOEG, want dat was de tweede versie van deze fout: twee
   gelijke metingen vlak na de oproep zijn allebei van VOOR de schrijfronde, en
   dan heet "er is nog niets gebeurd" ten onrechte "het is klaar". Daarom eerst
   wachten tot het beeld VERANDERT ten opzichte van vlak voor de oproep, en pas
   daarna tot het stil ligt. Verandert er niets, dan loopt de tijd af en gaat de
   proef door met wat hij ziet -- eeuwig wachten zou een hangende ronde
   opleveren, en een route die werkelijk niets doet bestaat. */
async function stilBeeld(datamap, voorBeeld, maxMs) {
  const eind = Date.now() + (maxMs || 3000);
  const voor = JSON.stringify(voorBeeld || opslagBeeld(datamap));
  let gezien = false;
  let vorig = voor;
  while (Date.now() < eind) {
    await new Promise(r => setTimeout(r, 60));
    const nu = JSON.stringify(opslagBeeld(datamap));
    if (nu !== voor) gezien = true;
    if (gezien && nu === vorig) return;
    vorig = nu;
  }
}

/* Het lijf voor een route: het plausibele lijf, met de velden die DEZE route
   eist eroverheen (scripts/lib/herstelwereld.js). Alleen vorm, nooit uitkomst. */
/* De volgorde is: plausibel, dan wat de voorbereiding opleverde, dan wat DEZE
   route eist. Het wereldlijf wint, en dat is een reparatie: `adres` is een
   sleutel, dus het adres van de vorige publicatie reisde mee en overschreef het
   verse adres -- waarna publiceren 409 "al bezet" gaf op zijn eigen vorige
   ronde. Wat een route eist, hoort boven wat er toevallig meereist. */
/* Wat de wereld eenmalig heeft uitgedeeld (de rekening van het lid) reist onder
   alles mee: het is van de wereld en niet van een paar. Een paar dat er zelf
   iets over zegt, wint. */
let WERELDSLEUTELS = {};
/* Per paar een server: zijn opstartregels herhalen zich honderd keer en zeggen dan niets meer. */
const STIL = true;
const lijfVoor = (pad, extra) => {
  const e = Object.assign({}, WERELDSLEUTELS, extra || {});
  return Object.assign(plausibelLijf(pad), e, wereld.lijfVoor(pad, e));
};

/* ============================================================================
   HET MEETVENSTER BUITEN DE KLOKKEN VAN DE SERVER (besluit van de eigenaar,
   18 oktober 2026: elk paar een eigen server, en de overspraak eruit).

   Twee dingen schreven in de meting van een paar zonder dat het paar ze deed,
   en ze kostten per ronde een tot vijf `exact`-paren -- steeds andere:

     de uitgestelde tellingen  de kostenmeter (kern/kosten/meter.js) en de
                   beleidsmotor (kern/beleidsmotor/slapend.js) zetten hun
                   telling vijf seconden NA het verzoek weg. Zo landde de
                   telling van de voorbereiding midden in de meting:
                   /api/agenda/toevoegen zakte op `kosten...verzoek: 66 => 83`.
     de wacht      kern/wacht/index.js zet elke tien seconden een punt in zijn
                   grafiek, in het GEHEUGEN; het komt pas in de opslag bij de
                   eerstvolgende schrijfronde van wie dan ook. Viel een tik voor
                   de heenweg, dan schreef de heenweg hem mee en heette `wacht`
                   "geraakt en niet terug".

   Een eigen server per paar haalt de overspraak TUSSEN paren weg, maar niet
   deze twee: de voorbereiding van hetzelfde paar en de klok van zijn eigen
   server blijven. Daarom lijnt de proef de nulstand uit:

     1. wachten tot een spoelperiode na de laatste oproep verstreken is -- dan
        is elke uitgestelde telling weggeschreven;
     2. de fase van de wacht uit de opslag lezen (de tijd van zijn laatste
        tik). Valt de volgende tik binnen het meetvenster, dan eerst voorbij
        die tik;
     3. een VOLLE schrijfronde uitlokken -- de wereldschakelaar van de
        leden-bank nog eens op "aan" zetten, die schrijft altijd alles weg wat
        er in het geheugen klaarstaat. Een leesoproep doet dat NIET (gemeten:
        het overzicht van Care schrijft alleen de eerste keer), en precies
        daarom stond `wacht` er bij de eerste versie van deze stap nog in,
        met drie tikken tegelijk. Daarna is de nulstand alles wat de server
        op dat moment weet, en de volgende tik ligt ver genoeg weg.

   Wat dit NIET doet: een collectie buiten het oordeel zetten. Wat de heenweg
   aanraakt moet nog steeds letterlijk terug; alleen staat er nu niets meer in
   het venster dat van de klok is en niet van het paar. Duurt een paar langer
   dan het venster (VENSTER_MS), dan kan een tik er alsnog in vallen -- dan
   staat `wacht` als reden in de uitslag, en is dat de klok.
   ========================================================================== */
const SPOEL_MS = 5000;     // kern/kosten/meter.js en kern/beleidsmotor/slapend.js
const TIK_MS = 10000;      // kern/wacht/index.js via opzet/diensten2.js
const VENSTER_MS = 4000;   // zoveel tijd moet er tussen de nulstand en de volgende tik liggen
const slaap = (ms) => new Promise(r => setTimeout(r, Math.max(0, ms)));

async function uitgespoeld(datamap) {
  await slaap(LAATSTE_OPROEP + SPOEL_MS + 250 - Date.now());
  /* De spoeling schrijft zelf asynchroon: tot het beeld 200 ms stil ligt. */
  const eind = Date.now() + 2000;
  let vorig = JSON.stringify(opslagBeeld(datamap)), sinds = Date.now();
  while (Date.now() < eind) {
    await slaap(50);
    const nu = JSON.stringify(opslagBeeld(datamap));
    if (nu !== vorig) { vorig = nu; sinds = Date.now(); continue; }
    if (Date.now() - sinds >= 200) return;
  }
}

/* De tijd van de laatste tik die IN DE OPSLAG staat, of null. */
function laatsteTik(datamap) {
  const { DatabaseSync } = require('node:sqlite');
  let db;
  try {
    db = new DatabaseSync(path.join(datamap, 'store.db'), { readOnly: true });
    const r = db.prepare("SELECT val FROM kv WHERE key = 'wacht'").get();
    const g = r && JSON.parse(r.val).grafiek;
    return Array.isArray(g) && g.length ? Number(g[g.length - 1].t) || null : null;
  } catch (e) { return null; } finally { try { db && db.close(); } catch (e) {} }
}

function maakUitlijner({ datamap, gestart, schrijf }) {
  const tikVoorbij = (p, nu) => nu - p >= TIK_MS - 50;
  return async function uitlijnen() {
    for (let poging = 0; poging < 6; poging++) {
      await uitgespoeld(datamap);
      const p = laatsteTik(datamap);
      if (p === null) {
        /* Nog geen tik in de opslag: de eerste valt binnen tien seconden na de
           start. Wachten tot hij er geweest is, en hem dan laten meeschrijven. */
        await slaap(gestart + TIK_MS + 200 - Date.now());
        await schrijf();
        continue;
      }
      /* Valt de volgende tik te dicht bij, dan eerst voorbij die tik. */
      const nu = Date.now();
      const volgende = p + TIK_MS * (Math.floor((nu - p) / TIK_MS) + 1);
      if (volgende - nu < VENSTER_MS + 500) await slaap(volgende + 150 - Date.now());
      /* De volle schrijfronde: neemt de hangende tik mee, en alles wat er
         verder nog in het geheugen klaarstond. Zijn eigen uitgestelde telling
         valt vijf seconden later, en dus na de meting. */
      await schrijf();
      await slaap(250);
      const p2 = laatsteTik(datamap), nu2 = Date.now();
      if (p2 !== null && !tikVoorbij(p2, nu2) && p2 + TIK_MS - nu2 >= VENSTER_MS) return true;
    }
    return false;
  };
}

async function beproefPaar(srv, token, paar) {
  /* EEN PAAR DAT EEN ANDERE WERELD VRAAGT, en dat is een besluit en geen
     mislukking. Een krant vraagt een zaak met de werkvorm journalistiek, een
     stad vraagt een ingericht landpakket. Die nabouwen zou meer verzinnen dan
     meten, dus staat er wat er zou moeten bestaan -- en een eigen uitslag,
     zodat "wij hebben geen krant" niet leest als "de proef kwam er niet bij". */
  const mist = wereld.onbereikbaar(paar.heen);
  if (mist) return { ...paar, uitslag: 'wereldOntbreekt',
    reden: 'deze route vraagt ' + mist + '. De proef zet die wereld niet op: een proef die zijn ' +
      'eigen meetobject verzint, meet zichzelf' };
  /* EERST DE VOORBEREIDING, EN DIE IS DE TEGENHANGER ZELF.

     De helft van de onbeproefde paren is de OMGEKEERDE RICHTING van een paar dat
     wel werkte: /api/clips/weg -> /api/clips/maak. De heenweg is daar een
     verwijdering, en in een verse database is er niets te verwijderen -- 404, en
     de proef noemde dat "niet beproefd". Dat klopte, en het was op te lossen.

     Wat zo'n paar nodig heeft is een onderwerp, en dat maakt de tegenhanger.
     Dus draait die eerst, en zijn identificerende velden reizen mee naar de
     heenweg. Voor een maak -> weg-paar is deze ronde onschadelijk: een
     verwijdering van iets dat er niet is, doet niets en telt nergens in mee.

     Let op wat dit NIET is: de voorbereiding staat VOOR de opwarmronde en voor
     de meting. Wat zij aanricht zit dus in de nulstand en niet in de uitslag. */
  let uitVoorbereiding = {};

  /* EERST DE OPZOEKING, want zonder haar heeft de voorbereiding geen onderwerp.
     Een opzoeking MAAKT niets (zie scripts/lib/herstelwereld.js par. 2c): zij
     haalt op welke salon, welke behandeling en welk vrij uur er in DEZE
     database staan. Dat moet voor de tegenhanger draaien, want die is hier de
     voorbereiding -- /api/verzorging/annuleer laat eerst /api/verzorging/boek
     lopen, en die kan zonder salon niets boeken.

     Beide richtingen worden opgezocht en niet alleen de heenweg: bij het paar
     boek <-> annuleer is de boekroute de ene keer heen en de andere keer terug,
     en zij heeft haar velden in allebei de rollen nodig.

     Levert een opzoeking niets op, dan wordt er niets toegevoegd en faalt de
     heenweg gewoon -- `nietBeproefd`, en geen verzonnen tweede kandidaat. */
  for (const pad of [paar.terug, paar.heen]) {
    const zoek = wereld.opzoekingVoor(pad);
    if (!zoek) continue;
    const uit = await zoek({ roep: (p, lijf) => roep(srv.basis, p, token, lijf) }).catch(() => null);
    if (uit) uitVoorbereiding = Object.assign({}, uitVoorbereiding, uit);
  }

  const voorbereid = async () => {
    const voorRonde = opslagBeeld(srv.datamap);
    /* EERST DE TEGENHANGER, DAN DE VOORZIENING, en die volgorde is een
       reparatie. Andersom maakte de voorziening een afspraak aan en haalde de
       tegenhanger (/verwijder) hem meteen weer weg -- waarna de heenweg
       (/bewaar) niets te bewaren had. Wat de heenweg nodig heeft, moet als
       LAATSTE zijn ontstaan. */
    /* De opzoeking reist mee naar de tegenhanger. Zonder dit kreeg
       /api/verzorging/boek als VOORBEREIDING geen salon en boekte hij niets,
       waarna de heenweg (/annuleer) niets te annuleren had. */
    const rTerug = await roep(srv.basis, paar.terug, token, lijfVoor(paar.terug, uitVoorbereiding));
    let uit = sleutelsUit(rTerug.data);
    /* Dan het DING dat de heenweg nodig heeft en dat de tegenhanger niet maakt:
       publiceren vraagt een website, een pas sluiten vraagt een pas. Een keten
       mag: live-zetten vraagt een gepubliceerde site, publiceren een bewaarde. */
    for (const via of (wereld.voorzieningVoor(paar.heen) || [])) {
      const v = await roep(srv.basis, via, token, lijfVoor(via, uit));
      uit = Object.assign({}, uit, sleutelsUit(v.data));
    }
    /* OPTELLEN EN NIET VERVANGEN. Een voorziening die al is gebeurd, antwoordt
       de tweede keer korter: /api/bank/akkoord geeft bij de eerste oproep de
       rekening mee en daarna alleen nog "akkoord: true". De tweede
       voorbereiding wiste daarmee de iban die de eerste had opgeleverd, en de
       heenweg kreeg 404 "De rekening bestaat niet" terwijl die rekening er
       stond. Wat een keer is aangewezen, blijft aangewezen. */
    uitVoorbereiding = Object.assign({}, uitVoorbereiding, uit);
    await stilBeeld(srv.datamap, voorRonde);
  };
  await voorbereid();

  /* EEN OPWARMRONDE, EN DIE IS GEEN FORMALITEIT. In een verse database BESTAAT
     de collectie `agendas` nog niet. Voegt de heenweg het eerste item toe en
     haalt de terugweg het weer weg, dan is de collectie daarna leeg maar
     AANWEZIG -- en dat is per definitie een andere inhoud dan "er was niets".
     Zonder deze ronde heette elk paar `compensatie` en was `exact` structureel
     onbereikbaar: een hoogste graad die niemand ooit kan halen, is geen graad.
     De opwarmronde laat de collectie ontstaan; pas daarna begint de meting. */
  const heenLijf = () => lijfVoor(paar.heen, uitVoorbereiding);
  const voorOpwarming = opslagBeeld(srv.datamap);
  await roep(srv.basis, paar.heen, token, heenLijf());
  await stilBeeld(srv.datamap, voorOpwarming);
  /* WAT DE OPWARMRONDE MAAKT, BLIJFT STAAN -- EN DAT IS EEN BEVINDING DIE HIER
     BEWUST BLIJFT STAAN IN PLAATS VAN EEN REPARATIE.

     Het antwoord van de opwarmoproep wordt nergens bewaard, dus de
     voorbereiding hieronder draait de tegenhanger met een lijf dat het
     onderwerp niet aanwijst: een annulering zonder ref, een verwijdering zonder
     id. 404, en wat de opwarming maakte blijft liggen. Bij de meeste paren valt
     dat niet op omdat de heenweg een tweede keer gewoon iets nieuws maakt. Het
     valt wel op zodra het onderwerp SCHAARS is: /api/care/boek bezet een
     behandelaar op een tijdslot en krijgt in de meetronde 409 "Dat tijdslot is
     al bezet" -- van zijn eigen opwarmronde. Dat paar staat daarom op
     `nietBeproefd`, en die uitslag is eerlijk: de proef kwam er niet bij.

     WAAROM ER GEEN GENERIEKE OPRUIMING KOMT, en dit is gemeten en niet
     gevreesd. Een opruimstap is gebouwd en beproefd (de tegenhanger aanroepen
     met de sleutels van de opwarming, antwoord weggegooid). Tegen een verse
     nulronde op de basisbranch gaf hij +7/-3 waar deze versie +6/-4 geeft --
     en dat is geen winst maar een VERSCHUIVING: met opruiming wordt
     /api/care/annuleer onmeetbaar (409 "Al geannuleerd", want bij dat paar is
     de heenweg zelf de ongedaanmaking en eet de opruiming op wat de meting
     nodig had), zonder opruiming is dat /api/care/boek. Drie van de vier
     care/verzorging-paren halen zo of zo een echte herstelgraad.

     De proef weet namelijk niet of een heenweg iets MAAKT of iets ONGEDAAN
     maakt. Bij `maak -> weg` helpt opruimen; bij `annuleer -> boek` sloopt het
     de meting. Een extra mutatie toevoegen voor een saldo van nul is dat niet
     waard -- zeker niet in een instrument waarin elke mutatie uitstraalt (zie
     hieronder).

     Wat het WEL zou vragen is een verse server PER PAAR in plaats van een
     opruimoproep: dan is er geen restant om op te ruimen en verdwijnt de vraag
     of je mag opruimen. Dat kost een veelvoud aan looptijd en is een besluit
     van de eigenaar.

     LET OP BIJ ELKE WIJZIGING HIER -- TWEE DINGEN.

     EEN: vergelijk nooit met het ingecheckte HERSTELPROEF.json. Dat is elders
     gemeten. Twee rondes op ongewijzigde main (5cf21401) zijn onderling
     IDENTIEK (nul verschillen over negentig paren, dus de proef is
     deterministisch), maar wijken allebei met dezelfde vijf paren van het
     ingecheckte bestand af: /api/meet/kom, /api/meet/verlaat, /api/meet/weg,
     /api/samen/maak en /api/samen/weg. De juiste nulstand is een VERSE ronde op
     de basisbranch, op dezelfde machine.

     TWEE: alle negentig paren draaien tegen EEN gedeelde wegwerpserver. Een
     wijziging die ergens schrijft, verschuift dus de voorgeschiedenis van de
     opslag en daarmee wat `exact` betekent voor latere paren. Zowel de
     opzoeking hierboven als de beproefde opruimstap lieten daardoor drie tot
     vier ONGERELATEERDE paren van `exact` naar `compensatie` gaan
     (/api/clips/maak, /api/muziek/maak, /api/supplier/kantoorpakket/maak,
     /api/office/atelierweb/bewaar), met per variant een andere set. Dat is
     geen regressie in die routes maar een eigenschap van deze proef. `exact`
     is hier dus een BROZE graad; `wereldOntbreekt` daarentegen wordt beslist
     voordat er een server draait en kan nooit schuiven.

     (Bijgewerkt 18 oktober 2026: dit TWEE is opgelost zoals hierboven al als
     uitweg stond -- een verse server per paar, zie main() -- en de klokken
     binnen een server haalt `uitlijnen` uit het venster.) */
  /* NOG EEN KEER, want de opwarmronde heeft het onderwerp opgebruikt: bij een
     verwijder -> maak-paar staat er na de opwarming weer niets. De nulstand
     hoort de wereld te zijn waarin de heenweg IETS kan doen. */
  await voorbereid();

  /* Eerst de klokken van de server uit het meetvenster; zie `uitlijnen`. */
  if (srv.uitlijnen) await srv.uitlijnen();
  const s0i = inhoudsBeeld(srv.datamap), s0v = opslagBeeld(srv.datamap);
  const heen = await roep(srv.basis, paar.heen, token, heenLijf());
  await stilBeeld(srv.datamap, s0v);
  const s1i = inhoudsBeeld(srv.datamap), s1v = opslagBeeld(srv.datamap);

  const heenRaakte = domein(verschil(s0v, s1v));
  if (heen.status < 200 || heen.status >= 300 || !heenRaakte.length)
    return { ...paar, uitslag: 'nietBeproefd', heenStatus: heen.status, geraakt: heenRaakte,
      reden: heen.status < 200 || heen.status >= 300
        ? 'de heenweg gaf status ' + heen.status + ' (' + zeg(heen) + '): er is niets gebeurd om terug te draaien'
        : 'de heenweg draaide maar raakte geen enkele domeincollectie aan; er valt niets om te keren' };

  /* De terugweg krijgt OOK mee wat de voorbereiding opleverde. Publiceren
     antwoordt met een adres en niet met het id van de website, dus zonder dit
     wees /api/site/offline nergens heen -- en dat las als "de terugweg werkt
     niet" terwijl het lijf niets aanwees. */
  const heenSleutel = sleutelsMet(heen.data);
  const lijf = lijfVoor(paar.terug, Object.assign({}, uitVoorbereiding, heenSleutel.waarden));
  const terug = await roep(srv.basis, paar.terug, token, lijf);
  await stilBeeld(srv.datamap, s1v);
  const s2i = inhoudsBeeld(srv.datamap), s2v = opslagBeeld(srv.datamap);

  /* Alleen wat de HEENWEG aanraakte telt mee voor de vraag of de terugweg werk
     deed. Raakt de terugweg iets heel anders aan (een teller, een logboek van
     een ander domein), dan is dat geen herstel van dit paar -- en het zou een
     paar dat niets terugdraait ten onrechte `compensatie` noemen. */
  const terugRaakte = domein(verschil(s1v, s2v)).filter(n => heenRaakte.includes(n));
  if (terug.status < 200 || terug.status >= 300)
    return { ...paar, uitslag: 'nietBeproefd', heenStatus: heen.status, terugStatus: terug.status,
      geraakt: heenRaakte,
      reden: 'de terugweg gaf status ' + terug.status + ' (' + zeg(terug) + '); waarschijnlijk wees het lijf niet het ' +
        'ding aan dat de heenweg maakte. Dat is een tekort van deze proef en geen oordeel over het paar' };

  /* Terug op de oude inhoud? Alleen kijken naar wat de heenweg aanraakte: dat
     een andere collectie ondertussen bewoog, zegt niets over dit paar. */
  const nietTerug = heenRaakte.filter(n => s2i[n] !== s0i[n]);
  if (!nietTerug.length)
    return { ...paar, uitslag: 'exact', heenStatus: heen.status, terugStatus: terug.status,
      geraakt: heenRaakte,
      reden: 'na de terugweg is de inhoud van elke geraakte collectie letterlijk terug op de oude waarde' };
  if (terugRaakte.length)
    return { ...paar, uitslag: 'compensatie', heenStatus: heen.status, terugStatus: terug.status,
      geraakt: heenRaakte, nietTerug,
      reden: 'de terugweg deed werk, maar ' + nietTerug.length + ' collectie(s) staan niet terug op ' +
        'de oude inhoud. Een geldige vorm van herstel, en geen exacte omkering' };
  /* EEN BESCHULDIGING VRAAGT ZEKERHEID. "Deze terugweg doet niets" zeggen op
     grond van een id dat uit het laatste element van een lijst is gevist, is een
     gok met een oordeel eraan vast -- en precies dat gebeurde: het agendapaar
     kwam alleen als `exact` door en in de volle ronde als `geen-herstel`, omdat
     het geraden id een ander item aanwees. Was de sleutel een gok, dan is de
     eerlijke uitslag dat de proef het niet weet. */
  if (heenSleutel.uitLijst)
    return { ...paar, uitslag: 'nietBeproefd', heenStatus: heen.status, terugStatus: terug.status,
      geraakt: heenRaakte,
      reden: 'de terugweg veranderde niets, maar het ding dat hij moest aanwijzen is GERADEN uit het ' +
        'laatste element van een lijst. Daarop een oordeel bouwen zou een beschuldiging op een gok zijn' };
  return { ...paar, uitslag: 'geen-herstel', heenStatus: heen.status, terugStatus: terug.status,
    geraakt: heenRaakte, nietTerug,
    reden: 'de terugweg gaf ' + terug.status + ' en veranderde niets; de naam belooft een omkering ' +
      'die de handeling niet uitvoert' };
}

async function main() {
  const register = JSON.parse(fs.readFileSync(path.join(WORTEL, 'HERSTEL.json'), 'utf8'));
  const idemproef = (() => {
    try { return JSON.parse(fs.readFileSync(path.join(WORTEL, 'IDEMPROEF.json'), 'utf8')); }
    catch (e) { if (!e || e.code !== 'ENOENT') throw e; return null; }
  })();
  let paren = parenUit(register, rollenUit(idemproef));
  /* Zet een deelronde haar eigen naam, zodat het REGISTER weet dat hij niet
     over alles ging -- zie de schrijfstap onderaan. */
  let deelronde = null;
  const i = process.argv.indexOf('--pad');
  if (i >= 0 && process.argv[i + 1]) {
    /* Een voorvoegsel mag: --pad /api/agenda beproeft alle agendaparen, en dat
       is precies wat je wilt als een paar alleen WEL werkt en in de volle ronde
       niet -- dan zit het verschil in wat een ander paar achterliet. */
    const wens = process.argv[i + 1];
    paren = paren.filter(p => p.heen === wens || p.heen.startsWith(wens + '/'));
    deelronde = wens;
  }
  console.log('DE HERSTELPROEF\n');
  console.log('  ' + paren.length + ' vermoed(e) paren, uitgevoerd tegen een wegwerpserver\n');

  /* EEN RONDE = EEN VERSE SERVER. Als functie, want er zijn er twee: de volle
     ronde, en daarna een tweede voor wat toen niet lukte. */
  async function ronde(lijst) {
    const srv = await start({ naam: 'herstelproef', gereed: 'ready',
      env: { NODE_ENV: 'test', RTG_DEMO: '1', OFFICE_CODE: 'RTG-OFFICE-PROEF' } });
    const gestart = Date.now();
    const uitslagen = [];
    try {
      /* DRIE SESSIES, EN EEN ONTBREKENDE IS EEN FOUT. Een rol die niet inlogt en
         waarvan de paren dan "niet beproefd" heten, zou de proef laten lijken op
         een die keek. Zij stopt liever. */
      const aanmeld = async (pad, lijf) => {
        const r = await fetch(srv.basis + pad, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lijf)
        }).then(async x => ({ status: x.status, data: await x.json().catch(() => null) })).catch(() => ({ status: 0, data: null }));
        return { token: r.data && r.data.token, status: r.status };
      };
      const sessies = {
        member: await aanmeld('/api/login', { tier: 'rtg' }),
        office: await aanmeld('/api/office/login', { code: 'RTG-OFFICE-PROEF' }),
        supplier: await aanmeld('/api/supplier/login', { username: 'rahul', password: 'Imran' })
      };
      const nodig = [...new Set(lijst.map(p => p.rol))];
      const mist = nodig.filter(r => !(sessies[r] && sessies[r].token));
      if (mist.length) throw new Error('geen sessie voor: ' + mist.map(r =>
        r + ' (status ' + ((sessies[r] || {}).status) + ')').join(', ') +
        ' -- dan zouden hun paren "niet beproefd" heten terwijl de proef zelf de reden is');

      /* De twee proefleden. Lukt er een niet, dan meet de ronde zoals vroeger:
         de zware paden blijven dan eerlijk `nietBeproefd`, nooit stil. Een gewone
         registratie is gratis en de bank vraagt een betaalde pas; die staat klaar
         in de database van deze wegwerpserver. */
      const kaal = (pad, lijf, tok) => roep(srv.basis, pad, tok, lijf);
      const pl = await proeftoestel.maakProeflid({ post: kaal, naam: 'Proeflid Herstel', basis: srv.basis, betaaldeTestDatamap: srv.datamap });
      const pa = await proeftoestel.maakProeflid({ post: kaal, naam: 'Proeflid Tegenrekening', basis: srv.basis, betaaldeTestDatamap: srv.datamap });
      for (const p of [pl, pa]) if (p.klaar) TOESTEL.set(p.klaar.token, p.klaar);
      if (pl.klaar) ALS.set(sessies.member.token, pl.klaar.token);
      if (!STIL || !(pl.klaar && pa.klaar)) console.log('  proefleden met een gebonden toestel: ' + [pl, pa].map(p => p.klaar
        ? 'klaar' + (p.klaar.gekeurd ? '' : ' (NIET gekeurd: ' + p.klaar.keurReden + ')') : 'NIET -- ' + p.reden).join(', '));

      const voorWereld = opslagBeeld(srv.datamap);
      const klaar = await wereld.zetWereldKlaar({
        roep: (pad, tok, lijf) => roep(srv.basis, pad, tok, lijf),
        tokens: { member: sessies.member.token, office: sessies.office.token, supplier: sessies.supplier.token },
        aanmeld, tweede: pa.klaar ? { token: pa.klaar.token, codenaam: pa.klaar.codenaam } : null,
        paden: lijst.flatMap(p => [p.heen, p.terug])
      });
      /* Wachten tot de wereld op schijf staat. Zonder dit was de rekening van
         het tweede lid er wel volgens het antwoord, maar nog niet volgens de
         route die hem opzoekt -- "De tegenrekening bestaat niet" op een IBAN
         die op dat moment werd weggeschreven. */
      await stilBeeld(srv.datamap, voorWereld);
      WERELDSLEUTELS = klaar.sleutels || {};
      if (klaar.kantoor) ALS.set(sessies.office.token, klaar.kantoor); // een stad vraagt een kantoormens op naam
      if (klaar.gedaan.length && !STIL) console.log('  wereld klaargezet: ' + klaar.gedaan.join(', ') + '\n');
      /* De schrijfronde van de uitlijner is dezelfde schakelaar als in de
         wereld (scripts/lib/herstelwereld.js): de leden-bank op "aan". Hij
         staat al aan, dus er verandert niets aan de bank; wat hij wel doet is
         een regel in het kantoorspoor en een VOLLE save, en die is het doel. */
      srv.uitlijnen = maakUitlijner({ datamap: srv.datamap, gestart,
        schrijf: () => roep(srv.basis, '/api/office/bank/leden', sessies.office.token, { aan: true }) });

      for (const paar of lijst) {
        const u = await beproefPaar(srv, sessies[paar.rol].token, paar);
        uitslagen.push(u);
        console.log('  ' + u.uitslag.padEnd(14) + paar.rol.padEnd(9) + paar.heen + '  ->  ' + paar.terug +
          (u.uitslag === 'nietBeproefd' || u.uitslag === 'geen-herstel' ? '\n' + ' '.repeat(25) + '\x1b[2m' + u.reden + '\x1b[0m' : ''));
      }
    } finally { try { srv.klaar(); } catch (e) {} }
    return uitslagen;
  }

  /* ELK PAAR ZIJN EIGEN VERSE SERVER (besluit van de eigenaar, 18 oktober
     2026). Hier draaiden alle paren tegen EEN gedeelde server, met daarna een
     tweede ronde per paar voor wat niet lukte. De kop van beproefPaar zegt wat
     dat kostte: `exact` was een BROZE graad, want een paar dat ergens schreef
     verschoof de voorgeschiedenis van elk later paar, en per variant van de
     proef zakte een andere set van drie, vier paren. Een verse server per paar
     maakt de voorgeschiedenis voor elk paar dezelfde: de zaaiset plus de
     wereld. Wat overblijft aan klokken binnen een server, haalt `uitlijnen`
     uit het venster.

     Daarmee vervalt de tweede ronde: zij WAS al "op een eigen server", en een
     paar dat daar niet lukt, nog eens op een eigen server draaien is geen
     meetpunt meer maar een herkansing -- en wie herkanst tot het lukt, meet
     het geluk. `ordeAfhankelijk` en `buitenTweedeRonde` blijven in de uitslag
     staan, en staan nu per constructie op nul.

     Een paar dat een andere wereld vraagt krijgt geen server: die uitslag
     wordt beslist voordat er iets draait. */
  const uitslagen = [];
  const begin = Date.now();
  for (const paar of paren) {
    if (wereld.onbereikbaar(paar.heen)) {
      const u = await beproefPaar(null, null, paar);
      uitslagen.push(u);
      console.log('  ' + u.uitslag.padEnd(14) + paar.rol.padEnd(9) + paar.heen);
      continue;
    }
    const [u] = await ronde([paar]);
    uitslagen.push(u);
  }
  console.log('\n  looptijd ' + Math.round((Date.now() - begin) / 1000) + ' s');
  const buitenTweedeRonde = 0;


  const tel = (n) => uitslagen.filter(u => u.uitslag === n).length;

  const uit = {
    uitleg: 'Vermoede tegenhangers uit HERSTEL.json, werkelijk uitgevoerd: heen, kijken, terug, kijken. ' +
      'Alleen `exact` en `compensatie` zijn een uitspraak over het paar; de rest is een tekort van de proef.',
    gemeten: { paren: paren.length, exact: tel('exact'), compensatie: tel('compensatie'),
      geenHerstel: tel('geen-herstel'), nietBeproefd: tel('nietBeproefd'),
      wereldOntbreekt: tel('wereldOntbreekt'),
      ordeAfhankelijk: uitslagen.filter(u => u.ordeAfhankelijk).length,
      buitenTweedeRonde },
    per: uitslagen,
    grenzen: [
      'de proef weet niet WELK ding de terugweg moet aanwijzen; zij geeft de identificerende velden uit ' +
        'het antwoord van de heenweg door, en faalt dat, dan is de uitslag nietBeproefd en geen oordeel',
      'een paar wordt in het gunstigste geval beproefd: meteen erna, door dezelfde gebruiker, met een ' +
        'vers gemaakt ding. Een bevestiging hier zegt niets over een terugweg een week later',
      'exact en compensatie zijn niet hetzelfde, en worden nooit samengeteld: een creditnota wist geen factuur',
      'de huishouding (apiSpoor, handelingLog, audit_rij) blijft buiten het oordeel; die verandert bij elke ' +
        'oproep. Op besluit van de eigenaar (18 oktober 2026) hoort de herhaalkast van het bezitsbewijs ' +
        '(bezitsbewijzen) daar voor deze proef bij: hij zegt DAT er een ondertekend verzoek was, niets over het domein',
      'elk paar draait op zijn eigen verse server, en de nulstand wordt pas genomen als de uitgestelde ' +
        'tellingen van de voorbereiding zijn weggeschreven en de volgende tik van de wacht buiten het ' +
        'meetvenster valt. Een paar dat langer duurt dan dat venster, kan alsnog een tik meekrijgen',
      'de opwarmronde kan een EENMALIG gevolg opslokken: kost de eerste aanmaak iets (een kostenregel, ' +
        'een eerste inrichting), dan gebeurt dat in de opwarmronde en ziet de meting het niet. `exact` ' +
        'betekent hier dus: exact bij een tweede en volgende uitvoering. Zonder die ronde was `exact` ' +
        'onbereikbaar, dus dit is een gekozen ruil en geen vergissing -- /api/meet/maak stond in de ' +
        'eerste ronde op compensatie met `kosten` als reden, en staat er nu op exact'
    ]
  };
  Object.assign(uit, { stempel: stempel() });
  /* EEN DEELRONDE SCHRIJFT HET REGISTER NIET, en dat is een reparatie met een
     eigen litteken: `--pad /api/verzorging` overschreef HERSTELPROEF.json met
     TWEE paren, en het bestand zag er daarna volkomen normaal uit -- alleen
     ging het niet meer over negentig paren maar over twee. Dat is precies de
     stille versmalling waar dit huis elders regels tegen heeft: een register
     dat smaller wordt zonder het te zeggen, is gevaarlijker dan een dat
     ontbreekt, want niemand controleert een bestand dat er goed uitziet.

     Samenvoegen met de vorige uitslag is met opzet OOK niet de uitweg: dan
     staan er rijen naast elkaar die op verschillende commits zijn gemeten, en
     CODE.md par. 0.3 zegt dat een verschil tussen twee metingen van
     verschillende leeftijd een leeftijdsverschil is en geen bevinding. Een
     deelronde is een DIAGNOSE en geen meting van het geheel; zij hoort op het
     scherm en niet in het register. */
  if (deelronde) {
    console.log('\n  Deelronde (--pad ' + deelronde + '): HERSTELPROEF.json is NIET geschreven.');
    console.log('  Een deelronde meet niet het geheel; draai `npm run herstelproef` zonder --pad om het register bij te werken.');
  } else {
    if (magSchrijven(eisSchoneBoom('herstelproef'), 'HERSTELPROEF.json')) fs.writeFileSync(path.join(WORTEL, 'HERSTELPROEF.json'), JSON.stringify(uit, null, 1) + '\n');
  }
  console.log('\n  exact ' + tel('exact') + ' | compensatie ' + tel('compensatie') +
    ' | geen-herstel ' + tel('geen-herstel') + ' | niet beproefd ' + tel('nietBeproefd') +
    ' | andere wereld nodig ' + tel('wereldOntbreekt'));
  if (!deelronde) console.log('\nHERSTELPROEF.json geschreven.');
}

if (require.main === module) main().catch(e => { console.error('herstelproef: ' + e.message); process.exit(1); });
module.exports = { parenUit, rollenUit, sleutelsUit, sleutelsMet, beproefPaar };
