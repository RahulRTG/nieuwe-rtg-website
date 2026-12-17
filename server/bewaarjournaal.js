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
   datum bij het lezen gooit), dan meldt de route wat de poort al vastlegde:
   journalen() telt dat direct na de geslaagde batch op in `vastgelegd`, dat
   de route meegeeft, en de route geeft de fout daarna door. Opgeteld wordt
   over alle journalen, en per journaal wat zijn rewrite in de transactie
   weghaalde, niet de telling uit het geheugen. Wat veeg() voor die fout uit
   andere takken haalde, telt de melding niet mee; ze zegt dan wel dat er
   mogelijk meer uit andere takken ging. Het is uit het geheugen weg, en de
   eerstvolgende volle save legt het vast. Met de echte beveiliging
   (server/beveiliging.js) is dat de save die beveilig.meld zelf doet, in
   de finally van de route: dezelfde save die de melding vastlegt.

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

/* Hoeveel regels onderaan (nieuwste eerst, dus de oudste) over hun termijn
   zijn; de eerste regel zonder datum of binnen de termijn stopt de telling. */
function staart(lijst, regel, grens) {
  let n = 0;
  for (let i = lijst.length - 1; i >= 0; i--) {
    const t = msVan(lijst[i] && lijst[i][regel.datum]);
    if (Number.isNaN(t) || t >= grens) break;
    n++;
  }
  return n;
}

/* Geeft per levend journaal { tak, label, aantal, grond } terug, met `reden`
   als het niet geveegd is. Andere takken staan er niet in. `vastgelegd`
   ({ aantal }) telt wat de poort vastlegde (zie de kop). */
function journalen({ data, beleid, nu, echt, audit, vastgelegd }) {
  const uit = new Map(), werk = [];
  for (const r of beleid) {
    if (r.vorm !== 'lijst' || !levend(data[r.tak])) continue;
    const grens = nu - r.dagen * DAG, n = staart(data[r.tak], r, grens);
    const regel = { tak: r.tak, label: r.label, aantal: n, grond: r.grond };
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

module.exports = { journalen, msVan };
