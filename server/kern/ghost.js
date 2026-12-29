/* Kern-module "ghost": de Ghost Driver, de vooruitkijkende verkeersleider.
   Voor elk knooppunt in de stad rijdt een onzichtbare chauffeur de komende
   twaalf uur alvast: hij weegt het vaste dagritme van het verkeer, de uitloop
   van echte evenementen (verkochte tickets per tijdslot van de
   activiteitenzaken), de eigen rittenhistorie van de zaak en het weerbeeld,
   en meldt uren van tevoren waar het vast dreigt te lopen: met een concreet
   advies welke voertuigen uit de eigen vloot eerder of anders moeten rijden,
   en een simulatie (zonder/met advies) die laat zien wat het scheelt.

   Eerlijkheid voorop: weer, kansen en vertragingen zijn een bedacht model en
   bestaan alleen in Magnaat Test. Een echte zaak krijgt ./ghost-feiten.js.
   maakGhost(state) volgt het vaste kern-patroon.

   ELKE BRON EEN KEER PER BEELD. De simulatie vroeg de rittenhistorie en de
   uitloop per knooppunt per uur opnieuw op, en dat twee keer (een gang voor
   het uurbeeld, een voor de waarschuwingen). Elke vraag liep over alle ritten
   van het huis: 24 x 50 knooppunten is 1.200 gangen per vervoerszaak en 7.224
   voor het kantoorbeeld over zeven zaken. In De Beproeving stond dat 45 tot
   92 ms op de lus, en het groeide met elke rit die werd aangevraagd; op de
   demowereld met 200 ritten kostte het kantoorbeeld ruim een seconde. Nu
   lezen we de ritten, de tickets en de knooppunten een keer per beeld en
   rekenen daarna op gewone getallen. De uitkomst is dezelfde voor elke
   wereld die tijdens een aanroep niet verandert, en elke klok die tijdens
   een aanroep geen uurgrens (of middernacht) passeert: dezelfde
   vergelijkingen en optellingen in dezelfde volgorde, alleen niet herhaald.
   Passeert de klok die wel, dan verschillen ze: de oude code las hem per
   zaak (en per weging van een onleesbare rit), deze een keer per beeld;
   test 3 in test/ghost-druk.test.js pint dat vast.
   Van de DATA van het huis blijft niets tussen verzoeken staan: het beeld
   hangt aan zaken, tickets, ritten en de klok, en een voorspelling van
   gisteren is geen voorspelling. Een ding blijft per motor WEL staan: het uur
   van een vast tijdstip (`uurVan`, ./ghost-ritme.js). Dat veroudert niet,
   want de sleutel is het tijdstip zelf: een verzette rit is een andere
   sleutel. test/ghost-druk.test.js legt de uitkomst naast de trage telling,
   telt de gangen en vraagt een motor opnieuw na elke soort wijziging.
   WAT BLIJFT: een gang is recht evenredig met ALLE ritten, die nooit worden
   opgeruimd (15 ms ergens tussen 5.000 en 10.000 ritten), en met de
   boekingen van een activiteitenzaak, de tickets van vandaag per tijdslot
   opnieuw. Een index van ritten per zaak hoort bij de opslag. */
const tijdzone = require('./tijdzone');
const { weerVoor, dagritme, ritDruk, maakUurVan } = require('./ghost-ritme');
const { maakUitloop } = require('./ghost-uitloop');
const { ghostFeiten } = require('./ghost-feiten');
const { demoAan } = require('./demostand');

const UREN_VOORUIT = 12;
const DREMPEL = 60;          // vanaf deze kans (%) komt er een advies
const REROUTE_WINST = 0.6;   // een omleiding scheelt ~60% van de verwachte vertraging
const klokuur = uur => String(uur).padStart(2, '0') + ':00';

function maakGhost({ db, findSupplier, boekingenVanZaak, haversine }) {
  const uurVan = maakUurVan();
  // de uitloop van evenementen per knooppunt: ./ghost-uitloop.js
  const uitloopPerUur = maakUitloop({ boekingenVanZaak });

  /* ---- de knooppunten: de echte plekken van de partnerstad ---- */
  function knooppunten(stad) {
    const uit = new Map();
    for (const s of db.data.suppliers || []) {
      if (stad && s.city !== stad) continue;
      if (!s.loc || !Number.isFinite(s.loc.lat)) continue;
      const label = (s.loc.label && (s.loc.label.nl || s.loc.label)) || s.name;
      const naam = typeof label === 'string' ? label : s.name;
      if (!uit.has(naam)) uit.set(naam, { naam, lat: s.loc.lat, lng: s.loc.lng, zaken: [] });
      uit.get(naam).zaken.push(s);
    }
    return [...uit.values()];
  }

  /* de eigen rittenhistorie: per gevraagde zaak hoe vaak zij op elk uur van de
     dag reed. Een gang over de ritten, hoeveel zaken er ook gevraagd worden. */
  function ritUren(codes) {
    const per = new Map(codes.map(c => [c, new Array(24).fill(0)]));
    for (const r of db.data.rides || []) {
      const rij = per.get(r.supplierCode);
      if (!rij) continue;
      const t = r.plannedFor || r.at; if (!t) continue;
      rij[uurVan(t)]++;
    }
    return per;
  }

  /* ---- het moment: wat voor elke zaak in hetzelfde beeld gelijk is ----
     De twaalf uren met hun weer, en per stad de knooppunten met hun uitloop.
     Een stad wordt pas uitgerekend als een zaak erom vraagt, en dan een keer. */
  function momentVan() {
    const nu = new Date();
    const datum = tijdzone.datumIn(nu);
    const stappen = [];
    for (let stap = 1; stap <= UREN_VOORUIT; stap++) {
      const uur = tijdzone.uurIn(new Date(nu.getTime() + stap * 3600 * 1000));
      const weer = weerVoor(datum, uur);
      stappen.push({ uur, weer, weerDruk: weer.regenkans >= 60 ? 14 : 0 });   // regen = iedereen de weg op
    }
    const uren = new Set(stappen.map(x => x.uur));
    const steden = new Map();
    const stad = naam => {
      if (!steden.has(naam)) steden.set(naam, knooppunten(naam).map(p => ({ naam: p.naam, uitloop: uitloopPerUur(p, datum, uren) })));
      return steden.get(naam);
    };
    return { stappen, stad };
  }

  /* ---- de simulatie zelf ---- */
  function simuleer(s, moment, ritten) {
    const m = moment || momentVan();
    const stad = s.city || null;
    const punten = m.stad(stad);
    if (!demoAan()) return ghostFeiten({ s, uren: m.stappen.map(x => x.uur), punten, ritten: db.data.rides || [], horizon: UREN_VOORUIT });
    const vloot = (s.fleet || []).filter(v => v.active !== false);
    // zonder knooppunten valt er niets te wegen: dan worden de ritten ook niet gelezen
    const eigen = punten.length ? (ritten ? ritten() : ritUren([s.code])).get(s.code) : null;
    const inzet = vloot.slice(0, 2).map(v => v.name).join(' en ') || 'de beschikbare wagens';
    const boven = [];      // [kans, stap, punt]: alles op of boven de drempel
    const uurbeeld = [];   // altijd een beeld, ook als geen enkel uur de drempel haalt
    for (const stap of m.stappen) {
      const rit = ritDruk(eigen, stap.uur);
      let piek = 0, piekPunt = null;
      for (const punt of punten) {
        const ev = punt.uitloop.get(stap.uur);
        const kans = Math.min(97, dagritme(stap.uur) + (ev ? ev.druk : 0) + rit + stap.weerDruk);
        if (kans > piek) { piek = kans; piekPunt = punt.naam; }
        if (!(kans < DREMPEL)) boven.push([kans, stap, punt]);
      }
      uurbeeld.push({ tijd: klokuur(stap.uur), kans: piek, drukPunt: piekPunt, regen: stap.weer.regenkans >= 60 });
    }
    boven.sort((a, b) => b[0] - a[0]);
    /* Alleen de twaalf die het antwoord haalt worden uitgeschreven: op een
       natte spitsdag staan er zeshonderd boven de drempel, per zaak. */
    const waarschuwingen = boven.slice(0, 12).map(([kans, { uur, weer, weerDruk }, punt]) => {
      const ev = punt.uitloop.get(uur);
      const vertraging = Math.round(8 + kans / 4);           // verwachte minuten zonder ingrijpen
      const met = Math.round(vertraging * (1 - REROUTE_WINST));
      return {
        tijd: klokuur(uur), uur, knooppunt: punt.naam, kans,
        oorzaken: [
          ...(ev ? ev.bronnen : []),
          dagritme(uur) >= 30 ? 'het vaste dagritme (spits/stranduitloop)' : null,
          weerDruk ? 'regen in het weerbeeld (demo): meer wegverkeer' : null
        ].filter(Boolean),
        weer,
        advies: 'Stuur ' + inzet + ' ruim voor ' + klokuur(uur) + ' en rijd om ' + punt.naam + ' heen via de binnenroute (route B).',
        simulatie: { zonderAdvies: vertraging + ' min vertraging per rit', metAdvies: met + ' min', winst: (vertraging - met) + ' min per rit' }
      };
    });
    return {
      stad: stad || 'alle steden', horizonUren: UREN_VOORUIT, drempel: DREMPEL,
      vloot: vloot.map(v => ({ id: v.id, naam: v.name })),
      knooppunten: punten.map(p => p.naam),
      uurbeeld,
      waarschuwingen,
      rustig: boven.length === 0,
      toelichting: 'Voorspelling uit het vaste dagritme, de uitloop van echte evenementen (verkochte tickets), de eigen rittenhistorie en het weerbeeld (demo). De simulatie vergelijkt de verwachte vertraging zonder en met het advies.'
    };
  }

  /* de verkeersleider (kantoor): dezelfde blik, over alle vervoerszaken heen.
     Een moment voor het hele beeld, zodat twee zaken in dezelfde stad naar
     dezelfde twaalf uur kijken en de stad een keer wordt uitgerekend. */
  function kantoorBeeld() {
    const zaken = (db.data.suppliers || []).filter(s => db.capsVan(s).includes('rides'));
    const moment = momentVan();
    let ritten = null;   // een gang voor alle zaken samen, zodra de eerste erom vraagt
    const rittenVan = () => ritten || (ritten = ritUren(zaken.map(s => s.code)));
    const uit = [];
    for (const s of zaken) {
      const r = simuleer(s, moment, rittenVan);
      if (r.waarschuwingen.length) uit.push({ code: s.code, zaak: s.name, stad: s.city, waarschuwingen: r.waarschuwingen.slice(0, 3) });
    }
    return { zaken: uit };
  }

  // de buitenkant neemt alleen de zaak aan: het gedeelde moment blijft binnen
  return { ghostSimuleer: s => simuleer(s), ghostKantoor: kantoorBeeld };
}

module.exports = { maakGhost };
