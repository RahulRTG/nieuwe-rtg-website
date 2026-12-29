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

   BEHALVE BIJ BOEKINGEN (behoudInVenster, ./collecties.js). Die verlaten het
   venster nooit, dus wat daar ontbreekt is altijd achterstand, hoe oud ook. Wat
   er al staat wordt niet vervangen, en veranderde het tijdens het lezen, dan
   gaat de hele ronde niet door.

   NIET OP POSTGRESQL. Daar legt elk verzoek zijn lijst vast voor het antwoord en
   volgt de rij in het grootboek daarna: de lijst kan niet achterlopen. Hier werd
   dan een rij in het GEHEUGEN gezet die de database niet had, en elke volgende
   schrijver op die lijst botste daarop (../resync.js). Het verslag zegt daar
   voor elke collectie dat er niets te doen was.

   WAAROM ER NIET EERST GETELD WORDT. De verleiding is `count(*)` per collectie
   en dan precies zoveel rijen halen: exact, en op een kloppend venster nul
   leeswerk. Maar op de maten waar dit huis op mikt is die telling zelf het dure
   deel -- een count over miljoenen rijen kost seconden, en dat zou bij ELKE
   start gebeuren, ook (juist) als er niets aan de hand is. Rijen komen
   nieuwste-eerst terug: op een venster dat klopt is het EEN bladzijde.

   EEN EIGEN BESTAND en geen blok in ./ledger.js: die staat vol met de VEEGronde
   (het venster leegdruppelen naar het grootboek), en dit is de omgekeerde
   beweging op een heel ander moment.
   ========================================================================== */
'use strict';
const { grensVan } = require('../../archiefregels');
const { behoudInVenster } = require('./collecties');

const TOPUP_BROK = Math.max(1, Number(process.env.TX_TOPUP_BROK || 500));
const adem = () => new Promise(r => setImmediate(r));

/* `at` is een ISO-tekst bij vier collecties en een getal in milliseconden bij
   payBoekingen. Binnen EEN collectie is die vorm consistent, en in allebei
   sorteert de tekstvergelijking gelijk aan de tijd -- een epoch in milliseconden
   is tot het jaar 2286 dertien cijfers lang. */
const tijd = t => String((t && t.at) || '');
// Nieuwste eerst, zoals unshift.
const nieuwsteEerst = (a, b) => tijd(b).localeCompare(tijd(a));

/* Alleen de bestaande KV-bron beslist of een collectie gewist is. Versies
   vergelijken voorkomt publicatie na een waargenomen wijziging; dit vormt
   geen gezamenlijke transactie met ledgerlezing en herstelt geen oude generaties. */
async function leesMeta(kant, naam) {
  const fout = (code, tekst) => Object.assign(new Error(tekst), { code });
  if (typeof kant.collectieMeta !== 'function') throw fout('metadata-ontbreekt', 'KV-metadatalezer ontbreekt');
  let meta;
  try { meta = await kant.collectieMeta(naam); }
  catch (e) { throw fout('metadata-onleesbaar', 'KV-metadata niet leesbaar: ' + e.message); }
  if (!meta || typeof meta.aanwezig !== 'boolean' || typeof meta.gewist !== 'boolean' ||
      (meta.aanwezig ? typeof meta.versie !== 'string' || !/^(0|[1-9]\d*)$/.test(meta.versie)
        : meta.gewist || meta.versie !== null)) throw fout('metadata-ongeldig', 'KV-metadata heeft een ongeldige vorm');
  // Een bewezen ontbrekende KV-rij behoudt het bestaande beperkte herstelpad.
  // Wissen heeft juist een grafsteen; ontbrekende metadata is hierboven fout.
  return { aanwezig: meta.aanwezig, gewist: meta.gewist, versie: meta.versie };
}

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
    const warn = m => { if (log && typeof log.warn === 'function') log.warn(m); else console.warn(m); };
    const verslag = {};
    const breekAf = (naam, gelezen, reden, detail = reden) => {
      verslag[naam] = { gelezen, teruggezet: 0, afgebroken: reden };
      warn('[db] venster-top-up ' + naam + ' afgebroken: ' + detail + '; niets gepubliceerd.');
    };
    const kant = achter();
    if (!kant || !db.data) return verslag;
    if (kant.naam === 'postgres') return Object.fromEntries(NAMEN.map(naam => [naam, { gelezen: 0, teruggezet: 0 }]));
    const archiefgrens = grensVan(db.data);
    const sleutels = (naam, lijst) => new Set(lijst.map(t => t && sleutelVan(naam, t)).filter(x => x != null));
    /* EERST KIJKEN, bij alle vijf en voor de eerste adempauze: een rij die er intussen
       bij komt, zou het gat ervoor verbergen. Een ontbrekende lijst wordt pas aangemaakt
       als er iets in terugkomt. */
    const stand = NAMEN.map(naam => {
      const geladen = db.data[naam], arr = Array.isArray(geladen) ? geladen : [];
      return { naam, geladen, arr, bekend: sleutels(naam, arr), nieuwste: arr.reduce((m, t) => (tijd(t) > m ? tijd(t) : m), '') };
    });
    for (const { naam, geladen, arr, bekend, nieuwste } of stand) {
      let gelezen = 0;
      try {
        const voor = await leesMeta(kant, naam);
        if (voor.gewist) { breekAf(naam, gelezen, 'collectie-gewist'); continue; }
        const beschermd = behoudInVenster(naam), basis = beschermd ? arr.map(t => JSON.stringify(t)) : null;
        const ramMax = COLLECTIES[naam].ramMax, ruimte = ramMax - (beschermd ? arr.length : 0);
        const weg = t => !beschermd && (tijd(t) < nieuwste || (naam === 'orders' && Date.parse(t.at) < archiefgrens));
        const missend = [];
        lezen: for (let off = 0; missend.length < ruimte && off < ramMax; off += TOPUP_BROK) {
          const had = missend.length;
          const rijen = await kant.recent(TX_SOORT[naam], Math.min(TOPUP_BROK, ramMax - off), off);
          if (!rijen.length) break;             // het grootboek is op
          gelezen += rijen.length;
          for (const t of lees(rijen)) {
            if (weg(t)) break lezen;            // hierna komt alleen ouder
            const k = sleutelVan(naam, t);
            if (k == null || bekend.has(k)) continue;
            bekend.add(k); missend.push(t);
            if (missend.length >= ruimte) break;
          }
          if (missend.length === had) break;    // deze bladzijde gaf niets nieuws: de rest staat er al
          await adem();                         // de event-loop even teruggeven
        }
        const na = await leesMeta(kant, naam);
        if (na.gewist) { breekAf(naam, gelezen, 'collectie-gewist'); continue; }
        if (na.aanwezig !== voor.aanwezig || na.versie !== voor.versie) {
          breekAf(naam, gelezen, 'collectieversie-gewijzigd'); continue;
        }
        if (beschermd && (db.data[naam] !== geladen || arr.length !== basis.length ||
            arr.some((t, i) => JSON.stringify(t) !== basis[i]))) {
          breekAf(naam, gelezen, 'venster-gewijzigd'); continue;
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
      } catch (e) { breekAf(naam, gelezen, e.code || 'lezen-mislukt', e.message); }
    }
    return verslag;
  };
