/* ============================================================================
   DE KETEN -- een journaal waarvan het verleden niet stil te herschrijven is.

   WAAROM DIT ER IS. Een auditlog is zoveel waard als de zekerheid dat niemand
   het achteraf heeft bijgesteld. Wie bij de database kan, kan een regel
   wijzigen of weghalen. Juist bij het inzagejournaal is dat ernstig: het is het
   spoor van wie de identiteitskluis opende.

   HOE. Elke regel draagt de hash van de vorige. Verander regel 1 achteraf, dan
   klopt de hash die regel 2 van hem bewaart niet meer, en breekt de keten op een
   aanwijsbaar punt. Wissen valt op dezelfde manier op: de opvolger verwijst naar
   iets wat er niet meer is.

   WAT DIT WEL EN NIET TEGENHOUDT, en dat verschil is de hele eerlijkheid van
   deze module:

   - Het houdt STILLE wijziging tegen. Zichtbare niet: wie bij de database kan,
     kan de hele keten opnieuw uitrekenen en er weer een kloppend geheel van
     maken. Daarvoor moet de TOP van de keten periodiek naar buiten -- naar een
     fysiek gescheiden systeem, of publiek. Zolang dat niet gebeurt, bewijst deze
     keten dat er niet PER ONGELUK iets is verschoven en dat een half werk
     opvalt; niet dat een vastberaden beheerder is tegengehouden.
   - Het maakt de regels niet geheim. Een hash beschermt de VOLGORDE en de
     INHOUD tegen verandering, niet tegen meelezen.

   TWEE DINGEN DIE UIT ELKAAR MOETEN, en dit is het belangrijkste onderscheid in
   dit bestand:

     LOKALE KETENINTEGRITEIT   klopt de overgebleven geschiedenis met zichzelf?
     EXTERNE VERANKERING       is de geschiedenis nog even LANG als hij was?

   Alleen het eerste kan een journaal over zichzelf vaststellen, en dat is niet
   genoeg. Wie de nieuwste K regels weggooit, houdt een keten over die perfect
   klopt. Lokaal gaat daar NIETS tegenin (geen teller, geen volgnummer): alles
   wat je ernaast zet, is door dezelfde hand te wijzigen. Dat is een grens van
   het middel.

   Sporen wissen van wat je zojuist deed is dus precies de aanval waar een
   losse hashketen niet tegen beschermt. Daarvoor moet er één getal NAAR BUITEN:
   verankerPunt() maakt dat getal, verifieerTegenAnker() rekent ermee af. Zolang
   niemand dat getal wegzet, geldt de grens van hierboven.

   HET VOLGNUMMER bestaat alleen voor dat afrekenen. Lokaal voegt het niets toe
   (wie de kop afknipt, knipt de hoge nummers gewoon mee weg); tegen een anker
   is het het verschil tussen "er is iets weg" en "ik weet hoeveel".

   OVER DE AFKAP. Een begrensd journaal (het inzagejournaal houdt er 5000)
   verliest zijn oudste regels. De keten breekt dan bij de oudste die er nog is,
   en dat is geen fout maar een grens: verifieer() meldt hem apart als
   `afgekapt` en niet als `gebroken`. Zou hij dat door elkaar halen, dan stond de
   controle na 5000 regels voor altijd rood en zette iemand hem uit.
   ========================================================================== */
'use strict';
// In een keer (geen hashobject), bij het laden gebonden: ./keten-stukken.js onthoudt erop.
const { hash } = process.getBuiltinModule('node:crypto'), { isProxy } = process.getBuiltinModule('node:util').types;
const AP = Array.prototype, OP = Object.prototype, { getPrototypeOf: pv, defineProperty, hasOwn } = Object, { apply, ownKeys } = Reflect;

/* WAT ER GEHASHT WORDT. Sleutels op alfabetische volgorde, zodat dezelfde regel
   altijd dezelfde hash geeft ongeacht in welke volgorde de velden zijn gezet --
   anders breekt de keten op een herschikking die niets betekent. Het veld `hash`
   telt niet mee (dat is de uitkomst zelf); `vorige` WEL, want de link is nu juist
   het stuk dat niet mag schuiven. Staat een sleutel op Object.prototype (ook
   een haak ERBIJ): defineProperty, geen setter. regel[k] eerst: bij die
   lezing kan code lopen (mutatietracker). __proto__ valt weg, zoals de
   setter hem liet vallen. */
function kanoniek(regel) {
  const uit = {};
  for (const k of Object.keys(regel || {}).sort()) {
    if (k === 'hash' || k === '__proto__') continue;
    const w = regel[k];
    if (k in uit) defineProperty(uit, k, { __proto__: null, value: w, writable: true, enumerable: true, configurable: true });
    else uit[k] = w;
  }
  return JSON.stringify(uit);
}

/* De hash van één schakel, 32 tekens: genoeg tegen botsing, nog leesbaar. */
function hashVan(regel) {
  return hash('sha256', kanoniek(regel), 'hex').slice(0, 32);
}

/* Een regel aan de keten hangen. Geeft de regel MET vorige en hash terug; de
   invoer blijft ongemoeid, zodat een aanroeper die zijn object nog gebruikt
   geen halve regel in handen houdt. */
function schakel(regel, vorigeHash, nr) {
  const met = { ...regel, vorige: vorigeHash || null, nr: Number(nr) || 0 };
  return { ...met, hash: hashVan(met) };
}

/* Een regel aan een BESTAAND journaal hangen (nieuwste vooraan). Doet in één
   handeling wat elke aanroeper anders zelf moet uitrekenen -- de vorige hash en
   het volgnummer -- want die twee uit elkaar laten lopen is stil en fataal. */
const eigen = (r, k) => (isProxy(r) ? apply(AP.includes, ownKeys(r), [k]) : hasOwn(r, k));
function hangAan(regels, regel) {
  const l = Array.isArray(regels) ? regels : [];
  /* hash en nr alleen als eigen veld: een getter ERBIJ op Object.prototype
     is geen voorganger. Door een Proxy via ownKeys: door db/verzoekwikkel.js
     gooit hasOwn bij een getter get ERBIJ (descriptor met prototype). */
  const nieuwste = apply(AP.find, l, [r => r && eigen(r, 'hash') && r.hash]) || null;
  return schakel(regel, nieuwste ? nieuwste.hash : null, nieuwste && eigen(nieuwste, 'nr') ? (Number(nieuwste.nr) || 0) + 1 : 1);
}

/* Een keten nalopen: ./keten-verifieer.js. Een journaal uit de rijopslag loopt
   per onveranderlijk stuk (./keten-stukken.js): hetzelfde oordeel, zonder bij
   elke vraag de hele geschiedenis opnieuw te hashen. */
const verifieer = require('./keten-stukken')(hashVan, require('./keten-verifieer')(hashVan));

/* EEN REGEL BIJSCHRIJVEN IN EEN BEGRENSD JOURNAAL, in één handeling.

   Snoeien moet aan de STAART (de oudste regels). Wie aan de kop snoeit, gooit
   de nieuwste hash weg en houdt een keten die nog klopt: de onzichtbare fout
   waar de kop van dit bestand voor waarschuwt.

   `regels` staat nieuwste-eerst, net als bij verifieer(). Geeft de weggeschreven
   regel terug (mét vorige, nr en hash).

   VOORAAN ZONDER [[Set]] OP EEN NIEUWE PLEK. unshift zet de oudste regel op
   plek n (de lengte); een setter ERBIJ voor n in de prototypeketen kreeg hem.
   unshift blijft (om de snelheid) alleen bij een gewone lijst (geen Proxy)
   met de keten Array.prototype, Object.prototype zonder n: in een lijst
   zonder gaten loopt daartussen geen code. Anders eerst plek n als eigen
   data, dan schuiven met copyWithin, ook door de val van een Proxy
   (db/mutatietracker.js, db/verzoekwikkel.js). De methoden komen van
   Array.prototype, niet van de lijst. */
function noteerIn(regels, regel, max) {
  if (!Array.isArray(regels)) throw new TypeError('noteerIn: journaal is geen lijst');
  const geschreven = hangAan(regels, regel), n = regels.length;
  if (!isProxy(regels) && pv(regels) === AP && pv(AP) === OP && !(n in regels)) apply(AP.unshift, regels, [geschreven]);
  else {
    defineProperty(regels, n, { __proto__: null, value: geschreven, writable: true, enumerable: true, configurable: true });
    if (n) { apply(AP.copyWithin, regels, [1, 0, n]); regels[0] = geschreven; }
  }
  const grens = Number(max) || 0;
  if (grens > 0 && regels.length > grens) regels.length = grens; // staart eraf, nooit de kop
  return geschreven;
}

/* De TOP: de hash van de nieuwste regel, het getal dat naar buiten moet (de kop). */
function top(regels) {
  const l = Array.isArray(regels) ? regels : [];
  for (const r of l) if (r && r.hash) return r.hash;
  return null;
}

/* Wat deze control is, voor TOEZICHT.md. Het veld `grens` is verplicht en staat
   hier niet voor de vorm: wie hem weglaat, laat een control bij het mappen naar
   een wettelijke eis onvermijdelijk te ruim lezen. */
const CONTROL = {
  control: 'AUDIT-KETEN-LOKAAL',
  wat: 'wijziging en verwijdering MIDDEN in het auditspoor breken de keten aantoonbaar',
  eigenaar: 'Security',
  bewijs: ['test/keten.test.js', 'test/securitylog-keten.test.js', 'test/boardlog-keten.test.js', 'test/democratie.test.js',
    'test/marketing-kern.test.js'],
  bewijsstuk: 'de ketenhash van het journaal (inzagelog.ketenTop(), securityLogKeten().top)',
  /* ALLE ZEVEN: inzagejournaal, securityLog, livingLab.audit, het
     boardroom-journaal van het lid, het handelingsspoor, het kwestiejournaal
     van kern/democratie en het marketingjournaal van een zaak
     (kern/marketing/journaal.js). Komt er een journaal bij, dan hoort dit getal te
     zakken. Handmatig geteld: er is geen register van auditjournalen.

     DIT ZEGT NIET dat het auditspoor dicht is. De meeste schrijfroutes laten
     GEEN spoor na (de AUDIT-kolom in BEWIJSMATRIX.json staat op nul). */
  dekking: { beproefd: 7, totaal: 7, eenheid: 'auditjournalen aan de keten' },
  grens: 'ziet uitsluitend wat er BINNEN het overgebleven journaal niet klopt. Wie de ' +
    'NIEUWSTE regels weggooit, houdt een perfect kloppende keten over -- sporen wissen ' +
    'van wat je zojuist deed valt hier dus niet op. Daarvoor is AUDIT-KETEN-VERANKERD ' +
    'nodig, en die is nog niet in bedrijf.'
};

module.exports = { schakel, hangAan, noteerIn, verifieer, top, hashVan, kanoniek, CONTROL };
