/* DE LEVENDE AUDITJOURNALEN IN DE VEEG (./bewaartermijnen.js).

   Op SQLite zijn securityLog en handelingLog levende auditprojecties: alleen
   leesbaar, de rijen bij hun eigenaar (db/audit-sqlite.js), en retentie is
   daar een expliciete transactie. De echte veeg zette er een kale lijst voor
   in de plaats, en de save erna verving het hele journaal tegen de versie van
   de laatste lezing. Had een tweede verbinding er sindsdien een rij bij gezet,
   dan gooide die save "Auditprojectie is verouderd", en daarna elke save en
   notitie ook, ook na een poll.

   Nu gaat een echte veeg door de journaalpoort (save.audit, meegegeven als
   `audit`): per journaal een rewrite, samen in een batch van de poort, dus
   in een transactie. De rewrite snoeit op de rijen zoals die in die
   transactie staan, ook als een tweede verbinding er net een bij zette of
   de staart al weghaalde.

   Alleen de verlopen OUDSTE STAART gaat weg. Dan meldt de keten het als
   afgekapt en niet als gebroken (lib/keten.js), en blijft de nieuwste regel,
   waar een anker naar wijst, staan zolang hij binnen zijn termijn is. Een
   verlopen regel boven een verse (een klok die terugliep) blijft dus staan;
   het rapport blijft hem tellen. Een journaal zonder verlopen staart krijgt
   geen rewrite. Zonder poort raakt de echte veeg het journaal niet aan en
   noemt hij het onder `overgeslagen`, met de reden 'journaalpoort'; zo ook
   als de rewrite geen geheel aantal teruggeeft, zoals in een proces dat niet
   mag schrijven.

   TWEE TRANSACTIES, en dus soms een halve veeg. De journalen legt veeg()
   zelf vast, in die van de poort; de andere takken legt de save van de
   route daarna vast (routes/techniek/bewaren.js). Gooit die save, dan
   staan in SQL de journalen gesnoeid en de andere takken niet. In het
   geheugen van dit proces zijn die wel al weg: een volgende ronde hier
   vindt ze niet meer, en de eerstvolgende volle save die slaagt legt ze
   alsnog vast. Stopt het proces eerder, dan vindt een volgende ronde ze in
   SQL nog verlopen en veegt ze alsnog. De route meldt de veeg ook als zijn
   save gooit, en geeft de fout dan door.

   Gooit veeg() zelf NA de batch (een item in een andere tak waarvan de
   datum bij het lezen gooit), dan meldt de route wat de poort al vastlegde,
   en geeft hij de fout daarna door: journalen() telt dat direct na de
   geslaagde batch op in `vastgelegd`, dat de route meegeeft. Opgeteld wordt
   over alle journalen, en per journaal wat zijn rewrite in de transactie
   weghaalde, niet de telling uit het geheugen. Legde de poort niets vast,
   dan komt er geen melding. Wat veeg() voor de fout uit andere takken
   haalde, telt `vastgelegd` niet mee; het is uit het geheugen weg, en de
   eerstvolgende volle save legt het vast. Is er een melding (de poort legde
   iets vast), dan zegt ze ook dat er mogelijk meer uit andere takken ging,
   en is die eerstvolgende volle save met de echte beveiliging
   (server/beveiliging.js) de save die beveilig.meld zelf doet, in de
   finally van de route: dezelfde save die de melding vastlegt.

   ERBIJ AAN OBJECT.PROTOTYPE, wat getoetst is. Een datum telt alleen als
   eigen veld van het item (datumVan): een getter `at` die daar ERBIJ hangt
   en een oude datum geeft, maakt een item zonder datum niet verlopen, in
   het rapport, in een levend journaal en in een andere tak. Is de eigen
   datum zelf een object, dan zet Date.parse hem om, en dat leest wel een
   getter voor Symbol.toPrimitive die daar ERBIJ hangt: geeft die een datum
   over de termijn, dan geldt het item als verlopen en wist een echte veeg
   het; gooit die bij een item in een andere tak, dan gooit de veeg na de
   batch zoals hierboven. Dat is niet dicht. En de regels van journalen()
   hebben geen prototype: met een accessor `reden` die daar ERBIJ hangt (een
   getter, en een setter die niets doet) telt een geslaagde snoei niet als
   overgeslagen; de route meldt en bewaart hem. Meer dan deze vormen
   belooft deze kop niet.

   DE GRENS, waar de veegroute, de bodylezer en de gezinslaag naar
   verwijzen. Buiten vallen drie dingen. Wie een bestaande ingebouwde
   functie of eigenschap vervangt, zoals Object.hasOwn of Date.parse. Code
   die voor het laden van de servermodules de CommonJS-modulelader stuurt
   (een accessor op Object.prototype voor een veld van Module zoals id,
   path, filename, loaded, children, exports of paths; require.cache;
   Module._load, Module._resolveFilename, relResolveCache): die kan elke
   module van de server vervangen, ook deze. En een setter of getter op een
   lezing of toewijzing in een servermodule buiten de keten- en auditlaag
   (deze veeg, de veegroute, de bodylezer server/web/body.js en de
   gezinslaag horen daar niet bij), in twee gevallen. Hij hangt er al voor
   het laden en onderschept een object via een toewijzing (zoals save.audit
   in server/db/index.js, of module.exports.X = ergens): dan kan hij het
   gedrag van die module vervangen. Of hij krijgt, wanneer ook gehangen, zo
   een object van die module in handen (als this of als toegewezen waarde)
   en zet daar zelf eigen velden op of vervalst het: dan kan hij van een
   proef een echte veegronde maken, of een gezin rijp dat vandaag is
   aangekondigd.
   Voorbeelden van dat tweede: een setter op een veld dat server/lib/
   rtgjson.js in het lichaam zet, op _rtgProxyBody (de Zaakdoos-proxy) of op
   bewaren (een gezin), of een getter op eigenaar (een gezin). Binnen de
   grens blijven een gewoon veld dat ERBIJ hangt, en een accessor die ERBIJ
   hangt en alleen een waarde teruggeeft of een toewijzing slikt; wat
   daarvoor beloofd is, staat per plek in de vorm die getoetst is. Zo'n
   accessor kan wel een toewijzing laten gooien (een getter zonder setter,
   in strikte modus); dan breekt de ronde af, en dat is blokkeren.

   OPEN, en niet van deze veeg: zolang een halve veeg alleen in het geheugen
   staat, kan de samenvoeging (een poll of de volgende save) een toevoeging
   van een ander proces aan dezelfde lijst zonder id verliezen; zie de regel
   voor zulke lijsten in db/merge.js. Dat venster bestond al, tussen poll en
   save en na elke mislukte save. */
'use strict';
const { DAG } = require('./bewaarbeleid');
const LEVEND = Symbol.for('rtg.db.nietVolgen');
const levend = bron => !!bron && typeof bron === 'object' && bron[LEVEND] === true;

const msVan = (v) => {
  if (v == null) return NaN;
  if (typeof v === 'number') return v;
  const t = Date.parse(v);
  return Number.isNaN(t) ? NaN : t;
};
// de datum van een item, alleen uit een eigen veld (zie de kop)
const datumVan = (item, veld) => msVan(item && Object.hasOwn(item, veld) ? item[veld] : undefined);

/* Hoeveel regels onderaan (nieuwste eerst, dus de oudste) over hun termijn
   zijn; de eerste regel zonder datum of binnen de termijn stopt de telling. */
function staart(lijst, regel, grens) {
  let n = 0;
  for (let i = lijst.length - 1; i >= 0; i--) {
    const t = datumVan(lijst[i], regel.datum);
    if (Number.isNaN(t) || t >= grens) break;
    n++;
  }
  return n;
}

/* Geeft per levend journaal { tak, label, aantal, grond } terug, zonder
   prototype, met `reden` als het niet geveegd is. Andere takken staan er
   niet in. `vastgelegd` ({ aantal }) telt wat de poort vastlegde (zie de
   kop). */
function journalen({ data, beleid, nu, echt, audit, vastgelegd }) {
  const uit = new Map(), werk = [];
  for (const r of beleid) {
    if (r.vorm !== 'lijst' || !levend(data[r.tak])) continue;
    const grens = nu - r.dagen * DAG, n = staart(data[r.tak], r, grens);
    const regel = { __proto__: null, tak: r.tak, label: r.label, aantal: n, grond: r.grond };
    uit.set(r.tak, regel);
    if (!echt || !n) continue;
    const poort = audit && audit.open(r.tak);
    if (!poort) { regel.reden = 'journaalpoort'; continue; }
    werk.push([regel, poort, lijst => {
      if (!Array.isArray(lijst)) return { aantal: 0 };
      const weg = staart(lijst, r, grens);
      lijst.length -= weg;
      return { aantal: weg };
    }]);
  }
  if (werk.length) {
    const klaar = [];
    audit.batch(() => { for (const [regel, poort, snoei] of werk) klaar.push([regel, poort.rewrite(snoei)]); });
    for (const [regel, gedaan] of klaar) {
      if (!gedaan || !Number.isInteger(gedaan.aantal)) { regel.reden = 'journaalpoort'; continue; }
      regel.aantal = gedaan.aantal;
      if (vastgelegd) vastgelegd.aantal += gedaan.aantal;
    }
  }
  return uit;
}

module.exports = { journalen, datumVan };
