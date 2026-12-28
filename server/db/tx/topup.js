/* ============================================================================
   HET VENSTER BIJVULLEN UIT HET GROOTBOEK, BIJ HET OPSTARTEN OP SQLITE.

   Het grootboek heeft alles; de kv-blob is maar een VENSTER van de recentste
   items. Loopt die blob achter (een crash middenin een schrijfronde), dan hoort
   de start dat gat te dichten.

   ALLEEN WAT DE BLOB GEMIST KAN HEBBEN, en dat is de kern van dit bestand. De
   kv-blob wordt in ZIJN GEHEEL weggeschreven, atomisch vervangen: je hebt de
   nieuwe of de oude. Een oude blob is een momentopname van eerder, dus hij mist
   de NIEUWSTE regels en nooit een stuk uit het midden of van achteren. Is een
   rij ouder dan de nieuwste die er staat en ontbreekt zij toch, dan is zij met
   opzet weg: voorbij het venster gerold, of gearchiveerd (server/archief.js).
   Die rijen kwamen hier bij elke start terug. Een gearchiveerde bestelling ging
   daarna nog een keer het archief in, en de omzet telde daar dubbel.
   Staat er helemaal niets meer, dan komt alles terug, behalve een bestelling van
   voor de archiefgrens.

   NIET OP POSTGRESQL. Daar legt elk verzoek zijn lijst vast voor het antwoord en
   volgt de rij in het grootboek daarna: de lijst kan niet achterlopen. Hier werd
   dan een rij in het GEHEUGEN gezet die de database niet had, en elke volgende
   schrijver op die lijst botste daarop (../resync.js).

   HIJ PAGINEERT tot aan de nieuwste rij die er al staat. Op een venster dat
   klopt is dat EEN bladzijde: rijen komen nieuwste-eerst terug, dus na de eerste
   oudere rij komt er niets meer bij.

   WAAROM ER NIET EERST GETELD WORDT. De verleiding is `count(*)` per collectie
   en dan precies zoveel rijen halen: exact, en op een kloppend venster nul
   leeswerk. Maar op de maten waar dit huis op mikt is die telling zelf het dure
   deel -- een count over miljoenen rijen kost seconden, en dat zou bij ELKE
   start gebeuren, ook (juist) als er niets aan de hand is.

   EEN EIGEN BESTAND en geen blok in ./ledger.js: die staat vol met de VEEGronde
   (het venster leegdruppelen naar het grootboek), en dit is de omgekeerde
   beweging op een heel ander moment. Met deze uitleg erbij ging ledger.js
   bovendien over de 10 kB-grens uit keuringsregel 13.
   ========================================================================== */
'use strict';

const { grensVan } = require('../../archiefregels');

const TOPUP_BROK = Math.max(1, Number(process.env.TX_TOPUP_BROK || 500));
const adem = () => new Promise(r => setImmediate(r));

/* `at` is een ISO-tekst bij vier collecties en een getal in milliseconden bij
   payBoekingen. Binnen EEN collectie is die vorm consistent, en in allebei
   sorteert de tekstvergelijking gelijk aan de tijd -- een epoch in milliseconden
   is tot het jaar 2286 dertien cijfers lang. */
const tijd = t => String((t && t.at) || '');
// Nieuwste eerst, zoals unshift.
const nieuwsteEerst = (a, b) => tijd(b).localeCompare(tijd(a));

/* `achter` komt als FUNCTIE binnen en niet als waarde: de achterkant wordt pas
   gezet als het grootboek start, en een waarde die bij het bouwen wordt
   uitgelezen zou hier voor altijd null blijven. */
/* WAT DE RONDE TERUGGEEFT, en waarom dat er is. Per collectie: hoeveel rijen er
   uit het grootboek zijn GELEZEN en hoeveel er zijn TERUGGEZET. Het tweede is
   het resultaat, het eerste de prijs: op een venster dat al klopt hoort hij een
   bladzijde te lezen en niet door te pagineren. Zonder dit getal is dat een
   bewering zonder meter, en test/txledger-sqlite-rit.js rekent hem na. */
module.exports = ({ db, achter, COLLECTIES, NAMEN, TX_SOORT, sleutelVan, lees }) =>
  async function vensterTopUp(log) {
    const warn = m => { if (log && log.warn) log.warn(m); };
    const verslag = {};
    const kant = achter();
    if (!kant || !db.data) return verslag;
    const archiefgrens = grensVan(db.data);
    const sleutels = (naam, lijst) => new Set(lijst.map(t => t && sleutelVan(naam, t)).filter(x => x != null));
    /* EERST KIJKEN, bij alle vijf en voor de eerste adempauze. De start draait naast het
       luisteren: een rij die er intussen bij komt, zou het gat ervoor verbergen. */
    const stand = NAMEN.map(naam => {
      const arr = Array.isArray(db.data[naam]) ? db.data[naam] : (db.data[naam] = []);
      return { naam, bekend: sleutels(naam, arr), nieuwste: arr.reduce((m, t) => (tijd(t) > m ? tijd(t) : m), '') };
    });
    for (const { naam, bekend, nieuwste } of stand) {
      try {
        const ramMax = COLLECTIES[naam].ramMax;
        const weg = t => tijd(t) < nieuwste || (naam === 'orders' && Date.parse(t.at) < archiefgrens);
        const missend = [];
        let gelezen = 0;
        lezen: while (missend.length < ramMax) {
          const rijen = await kant.recent(TX_SOORT[naam], Math.min(TOPUP_BROK, ramMax - missend.length), gelezen);
          if (!rijen.length) break;             // het grootboek is op
          gelezen += rijen.length;
          for (const t of lees(rijen)) {
            if (weg(t)) break lezen;            // hierna komt alleen ouder
            const k = sleutelVan(naam, t);
            if (k != null && !bekend.has(k)) { bekend.add(k); missend.push(t); }
          }
          await adem();                         // de event-loop even teruggeven
        }
        // De lijst zoals zij NU is: er kan een rij bij gekomen zijn, of een andere lijst gezet.
        const nu = Array.isArray(db.data[naam]) ? db.data[naam] : [], staat = sleutels(naam, nu);
        const terug = missend.filter(t => !staat.has(sleutelVan(naam, t)));
        verslag[naam] = { gelezen, teruggezet: terug.length };
        if (!terug.length) continue;
        // Is het venster nu te vol, dan kapt de veegronde het: die schrijft eerst weg en haalt dan pas af.
        db.data[naam] = terug.concat(nu).sort(nieuwsteEerst);
        console.log('[tx] ' + terug.length + ' ' + naam + ' uit het grootboek teruggezet in het venster (kv liep achter); ' +
          gelezen + ' rijen gelezen, venster nu ' + db.data[naam].length + '.');
      } catch (e) { warn('[db] venster-top-up ' + naam + ' mislukt: ' + e.message); }
    }
    return verslag;
  };
