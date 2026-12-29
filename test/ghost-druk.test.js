/* De Ghost Driver leest elke bron EEN keer per beeld, en zegt daarbij precies
   wat hij altijd zei.

   WAAROM DEZE TOETS BESTAAT. De simulatie telde de rittenhistorie en de
   uitloop van evenementen per knooppunt per uur opnieuw, twee keer: 1.200
   gangen over alle ritten per vervoerszaak, 7.224 voor het kantoorbeeld. In De
   Beproeving stond dat 45 tot 92 ms op de lus. De motor telt nu een keer per
   beeld. Drie dingen moeten daarbij overeind blijven, en ze zijn alle drie
   te meten:

     1. DE UITKOMST. Hieronder staat de trage telling zoals zij was (de
        naslag): per knooppunt per uur opnieuw door alle ritten en tickets. De
        motor moet op elke wereld en elk moment letterlijk hetzelfde antwoord
        geven, tot en met de volgorde van de velden. Twee getallen langs twee
        wegen, tegen elkaar gelegd.
     2. DE GANGEN. Een toets die alleen de uitkomst vergelijkt, blijft groen
        als iemand de herhaling terugzet. Daarom worden de lezingen geteld.
     3. DE VERSHEID. Een keer per beeld is niet een keer per motor. Wie de
        telling van het vorige verzoek laat staan, is nog sneller en zegt
        hetzelfde zolang er niets verandert. Toets 8 vraagt daarom EEN motor
        opnieuw na elke soort wijziging.

   Draai los: node --test test/ghost-druk.test.js */
'use strict';
process.env.RTG_MAGNAAT_TEST = '1';   // het rekenmodel bestaat alleen in Magnaat Test
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakGhost } = require('../server/kern/ghost');
const { UUR_MAX } = require('../server/kern/ghost-ritme');
const tijdzone = require('../server/kern/tijdzone');

/* ---- de naslag: de telling zoals zij was, per knooppunt per uur opnieuw ---- */
function naslag({ db, boekingenVanZaak }) {
  function weerVoor(datum, uur) {
    let h = 0; const s = datum + ':' + uur;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return { regenkans: h % 100, wind: 2 + (h >> 7) % 6, bron: 'weerbeeld (demo)' };
  }
  function dagritme(uur) {
    if (uur >= 8 && uur <= 10) return 30;
    if (uur >= 16 && uur <= 19) return 38;
    if (uur >= 11 && uur <= 15) return 18;
    if (uur >= 20 && uur <= 23) return 22;
    return 6;
  }
  function knooppunten(stad) {
    const uit = new Map();
    for (const s of db.data.suppliers || []) {
      if (stad && s.city !== stad) continue;
      if (!s.loc || !Number.isFinite(s.loc.lat)) continue;
      const label = (s.loc.label && (s.loc.label.nl || s.loc.label)) || s.name;
      const naam = typeof label === 'string' ? label : s.name;
      if (!uit.has(naam)) uit.set(naam, { naam, zaken: [] });
      uit.get(naam).zaken.push(s);
    }
    return [...uit.values()];
  }
  function evenementUitloop(punt, datum, uur) {
    let druk = 0; const bronnen = [];
    for (const s of punt.zaken) {
      if (!Array.isArray(s.activiteiten) || !s.activiteiten.length) continue;
      const kaartjes = (boekingenVanZaak(s.code) || []).filter(b => b.kind === 'ticket' && b.paid && (!b.datum || b.datum === datum));
      for (const a of s.activiteiten) for (const tijd of (a.tijden || [])) {
        const slotUur = Number(String(tijd).slice(0, 2));
        if (!Number.isFinite(slotUur) || slotUur + 1 !== uur) continue;
        const verkocht = kaartjes.filter(t => t.activiteitId === a.id && (!t.tijd || t.tijd === tijd))
          .reduce((n, t) => n + (t.personen || 1), 0);
        if (verkocht > 0) { druk += Math.min(40, verkocht * 2); bronnen.push(a.name + ' (' + verkocht + ' gasten, uitloop ' + tijd + ')'); }
      }
    }
    return { druk, bronnen };
  }
  function ritDruk(code, uur) {
    let n = 0;
    for (const r of db.data.rides || []) {
      if (r.supplierCode !== code) continue;
      const t = r.plannedFor || r.at; if (!t) continue;
      if (tijdzone.uurIn(t) === uur) n++;
    }
    return Math.min(15, n * 3);
  }
  function simuleer(s) {
    const nu = new Date();
    const datum = tijdzone.datumIn(nu);
    const stad = s.city || null;
    const punten = knooppunten(stad);
    const vloot = (s.fleet || []).filter(v => v.active !== false);
    const uitkomst = [];
    const uurbeeld = [];
    for (let stap = 1; stap <= 12; stap++) {
      const uur = tijdzone.uurIn(new Date(nu.getTime() + stap * 3600 * 1000));
      const w = weerVoor(datum, uur);
      const weerDruk = w.regenkans >= 60 ? 14 : 0;
      const klok = String(uur).padStart(2, '0') + ':00';
      let piek = 0, piekPunt = null;
      for (const punt of punten) {
        const k0 = Math.min(97, dagritme(uur) + evenementUitloop(punt, datum, uur).druk + ritDruk(s.code, uur) + weerDruk);
        if (k0 > piek) { piek = k0; piekPunt = punt.naam; }
      }
      uurbeeld.push({ tijd: klok, kans: piek, drukPunt: piekPunt, regen: w.regenkans >= 60 });
      for (const punt of punten) {
        const ev = evenementUitloop(punt, datum, uur);
        const kans = Math.min(97, dagritme(uur) + ev.druk + ritDruk(s.code, uur) + weerDruk);
        if (kans < 60) continue;
        const vertraging = Math.round(8 + kans / 4);
        const met = Math.round(vertraging * (1 - 0.6));
        const inzet = vloot.slice(0, 2).map(v => v.name).join(' en ') || 'de beschikbare wagens';
        uitkomst.push({
          tijd: klok, uur, knooppunt: punt.naam, kans,
          oorzaken: [...ev.bronnen,
            dagritme(uur) >= 30 ? 'het vaste dagritme (spits/stranduitloop)' : null,
            weerDruk ? 'regen in het weerbeeld (demo): meer wegverkeer' : null].filter(Boolean),
          weer: w,
          advies: 'Stuur ' + inzet + ' ruim voor ' + klok + ' en rijd om ' + punt.naam + ' heen via de binnenroute (route B).',
          simulatie: { zonderAdvies: vertraging + ' min vertraging per rit', metAdvies: met + ' min', winst: (vertraging - met) + ' min per rit' }
        });
      }
    }
    uitkomst.sort((a, b) => b.kans - a.kans);
    return {
      stad: stad || 'alle steden', horizonUren: 12, drempel: 60,
      vloot: vloot.map(v => ({ id: v.id, naam: v.name })),
      knooppunten: punten.map(p => p.naam),
      uurbeeld,
      waarschuwingen: uitkomst.slice(0, 12),
      rustig: uitkomst.length === 0,
      toelichting: 'Voorspelling uit het vaste dagritme, de uitloop van echte evenementen (verkochte tickets), de eigen rittenhistorie en het weerbeeld (demo). De simulatie vergelijkt de verwachte vertraging zonder en met het advies.'
    };
  }
  function kantoorBeeld() {
    const uit = [];
    for (const s of db.data.suppliers || []) {
      if (!db.capsVan(s).includes('rides')) continue;
      const r = simuleer(s);
      if (r.waarschuwingen.length) uit.push({ code: s.code, zaak: s.name, stad: s.city, waarschuwingen: r.waarschuwingen.slice(0, 3) });
    }
    return { zaken: uit };
  }
  return { simuleer, kantoorBeeld };
}

/* ---- een wereld met alles erin waar de telling op kan struikelen ----
   Vast zaad, dus elke ronde dezelfde wereld: een rode toets is na te spelen. */
function wereld(zaad, moment) {
  let x = zaad >>> 0;
  const rnd = n => { x = (x * 1664525 + 1013904223) >>> 0; return x % n; };
  const uu = u => String(u).padStart(2, '0');
  const vandaag = tijdzone.datumIn(new Date(moment));
  const steden = ['Ibiza', 'Haarlem', undefined];
  const suppliers = [], boekingen = new Map(), rides = [];
  for (let i = 0; i < 14; i++) {
    const s = { code: 'Z' + i, name: 'Zaak ' + i, city: steden[rnd(3)], rit: rnd(3) === 0 };
    const vorm = rnd(5);   // tekstlabel, vertaald label, label zonder nl, geen label, geen plek
    if (vorm < 4) s.loc = { lat: 38 + i / 100, lng: 1 + i / 100 };
    if (vorm === 0) s.loc.label = 'Plein ' + rnd(4);     // twee zaken kunnen een knooppunt delen
    if (vorm === 1) s.loc.label = { nl: 'Haven ' + rnd(3) };
    if (vorm === 2) s.loc.label = { en: 'Harbour' };
    if (s.rit) s.fleet = [{ id: 'v1', name: 'Wagen ' + i }, { id: 'v2', name: 'Bus ' + i, active: rnd(2) === 0 }, { id: 'v3', name: 'Reserve' }];
    if (rnd(2) === 0) {
      s.activiteiten = Array.from({ length: 1 + rnd(3) }, (_, a) => ({ id: 'a' + a, name: 'Programma ' + i + '.' + a,
        tijden: [uu(rnd(24)) + ':00', uu(rnd(24)) + ':30', '23:00', 'xx:00', rnd(24)].slice(0, 2 + rnd(4)) }));
      boekingen.set(s.code, Array.from({ length: rnd(40) }, () => {
        const a = s.activiteiten[rnd(s.activiteiten.length)];
        const b = { kind: rnd(8) ? 'ticket' : 'kamer', paid: rnd(6) !== 0, activiteitId: a.id };
        if (rnd(4)) b.datum = rnd(5) ? vandaag : '2001-01-01';
        if (rnd(3)) b.tijd = a.tijden[rnd(a.tijden.length)];
        if (rnd(2)) b.personen = 1 + rnd(6);
        return b;
      }));
    }
    suppliers.push(s);
  }
  /* De meeste ritten bij een handvol zaken en een deel in de avondspits: pas
     dan haalt een uur de drempel ZONDER evenement (38 + regen 14 + ritten). */
  for (let i = 0; i < 320; i++) {
    const r = { ref: 'R' + i, supplierCode: rnd(9) ? 'Z' + (rnd(3) ? rnd(5) : rnd(15)) : null };
    const soort = rnd(10);
    if (soort < 5) r.at = new Date(moment - rnd(40 * 86400000)).toISOString();
    else if (soort < 8) { r.at = new Date(moment).toISOString(); r.plannedFor = vandaag + 'T' + uu(rnd(2) ? 16 + rnd(4) : rnd(24)) + ':15:00'; }
    else if (soort === 8) r.at = 'rommel';   // onleesbaar: telt in het uur van nu
    rides.push(r);                           // soort 9: een rit zonder tijdstip telt niet
  }
  const db = { data: { suppliers, rides }, capsVan: s => (s.rit ? ['rides', 'fleet'] : ['menu']) };
  return { db, boekingenVanZaak: code => boekingen.get(code) };
}

/* Momenten die elk iets anders raken: een gewone ochtend, een avond over
   middernacht heen, en de twee nachten waarin de klok verspringt (een uur dat
   twee keer voorkomt, en een uur dat niet bestaat). */
const MOMENTEN = [
  Date.UTC(2026, 9, 30, 6, 10), Date.UTC(2026, 6, 4, 20, 40), Date.UTC(2026, 11, 31, 22, 5),
  Date.UTC(2026, 9, 25, 0, 30), Date.UTC(2026, 2, 28, 23, 30)
];

test('1. op elke wereld en elk moment zegt de motor letterlijk wat de trage telling zei', t => {
  t.mock.timers.enable({ apis: ['Date'], now: MOMENTEN[0] });
  const gezien = { metUitloop: 0, zonderUitloop: 0, regen: 0, droog: 0, kantoorzaken: 0, ritdruk: 0, vergelijkingen: 0 };
  for (const moment of MOMENTEN) for (let zaad = 1; zaad <= 6; zaad++) {
    t.mock.timers.setTime(moment);
    const w = wereld(zaad * 7919, moment);
    const motor = maakGhost(w), oud = naslag(w);
    const vragen = [...w.db.data.suppliers, { city: 'Ibiza', code: null, fleet: [] }, { code: 'Z1' }];
    for (const s of vragen) {
      const nieuw = motor.ghostSimuleer(s), was = oud.simuleer(s);
      assert.deepStrictEqual(nieuw, was, 'zaak ' + s.code + ', zaad ' + zaad + ', moment ' + new Date(moment).toISOString());
      // deepStrictEqual kijkt niet naar de volgorde van velden; het antwoord op de lijn wel
      assert.equal(JSON.stringify(nieuw), JSON.stringify(was));
      gezien.vergelijkingen++;
      for (const x of was.waarschuwingen) gezien[x.oorzaken.some(o => /gasten, uitloop/.test(o)) ? 'metUitloop' : 'zonderUitloop']++;
      for (const u of was.uurbeeld) gezien[u.regen ? 'regen' : 'droog']++;
    }
    const kantoor = motor.ghostKantoor(), kantoorWas = oud.kantoorBeeld();
    assert.deepStrictEqual(kantoor, kantoorWas, 'kantoorbeeld, zaad ' + zaad);
    assert.equal(JSON.stringify(kantoor), JSON.stringify(kantoorWas));
    gezien.kantoorzaken += kantoorWas.zaken.length;
    // telt de rittenhistorie in deze wereld werkelijk mee? dezelfde vraag zonder ritten
    const zonder = naslag({ db: { data: { suppliers: w.db.data.suppliers, rides: [] }, capsVan: w.db.capsVan }, boekingenVanZaak: w.boekingenVanZaak });
    for (const s of w.db.data.suppliers) if (JSON.stringify(zonder.simuleer(s).uurbeeld) !== JSON.stringify(oud.simuleer(s).uurbeeld)) gezien.ritdruk++;
  }
  /* MAG DIT LEEG ZIJN? Nee. Een vergelijking van twee lege antwoorden bewijst
     niets (LAT.md regel 9), dus elke tak van de telling moet in deze werelden
     ook werkelijk geraakt zijn. */
  assert.equal(gezien.vergelijkingen, MOMENTEN.length * 6 * 16);
  for (const [wat, n] of Object.entries(gezien)) assert.ok(n > 0, 'de werelden raken "' + wat + '" nooit: ' + JSON.stringify(gezien));
});

/* ---- een kleine vaste wereld voor het tellen van de gangen ---- */
const ELK_UUR = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0') + ':00');
function stadje(tijden) {
  const tel = { ritten: 0, rit: 0, tickets: 0 };
  const ritten = Array.from({ length: 40 }, (_, i) => new Proxy(
    { ref: 'R' + i, supplierCode: 'TAXI' + (i % 3), at: new Date(Date.UTC(2026, 9, 20 + (i % 5), i % 24, i)).toISOString() },
    { get(doel, sleutel) { if (sleutel === 'supplierCode') tel.rit++; return doel[sleutel]; } }));
  const suppliers = [
    ...[0, 1, 2].map(i => ({ code: 'TAXI' + i, name: 'Taxi ' + i, city: 'Stad', rit: true, loc: { lat: 1, lng: 1, label: 'Standplaats ' + i }, fleet: [{ id: 'w', name: 'Wagen ' + i }] })),
    { code: 'ZAAL', name: 'Zaal', city: 'Stad', loc: { lat: 2, lng: 2, label: 'Zaalplein' }, activiteiten: [{ id: 'e', name: 'Concert', tijden: tijden || ELK_UUR }] },
    ...[0, 1, 2, 3].map(i => ({ code: 'P' + i, name: 'Plek ' + i, city: 'Stad', loc: { lat: 3 + i, lng: 3 } }))
  ];
  const db = { data: { suppliers, get rides() { tel.ritten++; return ritten; } }, capsVan: s => (s.rit ? ['rides'] : []) };
  const boekingenVanZaak = () => { tel.tickets++; return [{ kind: 'ticket', paid: true, activiteitId: 'e', personen: 30 }]; };
  return { db, boekingenVanZaak, tel, ritten, suppliers };
}

test('2. een beeld leest de ritten en de tickets een keer, hoeveel knooppunten en zaken er ook zijn', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 9, 30, 8) });
  const w = stadje();
  const motor = maakGhost(w);
  const eigen = motor.ghostSimuleer(w.suppliers[0]);
  assert.equal(eigen.knooppunten.length, 8, 'acht knooppunten: de oude telling liep hier 192 keer over de ritten');
  assert.ok(eigen.waarschuwingen.length > 0, 'de wereld is druk genoeg om de waarschuwingstak te raken');
  assert.deepEqual(w.tel, { ritten: 1, rit: w.ritten.length, tickets: 1 },
    'een zaak: de ritten een keer opgevraagd, elke rit een keer bekeken, de tickets van de zaal een keer');

  Object.assign(w.tel, { ritten: 0, rit: 0, tickets: 0 });
  const kantoor = motor.ghostKantoor();
  assert.equal(kantoor.zaken.length, 3, 'alle drie de vervoerszaken staan in het kantoorbeeld');
  assert.deepEqual(w.tel, { ritten: 1, rit: w.ritten.length, tickets: 1 },
    'het kantoorbeeld over drie zaken in een stad: nog steeds een gang over de ritten en een over de tickets');
});

test('3. het kantoorbeeld kijkt voor elke zaak naar hetzelfde moment', t => {
  const begin = Date.UTC(2026, 9, 30, 8);
  t.mock.timers.enable({ apis: ['Date'], now: begin });
  const w = stadje(['09:00']);   // een concert dat om tien uur uitloopt: het eerste uur van het venster
  const verwacht = naslag(w).kantoorBeeld();
  assert.equal(verwacht.zaken.length, 3);
  for (const z of verwacht.zaken) assert.equal(z.waarschuwingen[0].tijd, '10:00', 'de uitloop van tien uur staat bij elke zaak bovenaan');
  /* De klok springt een uur terwijl het beeld wordt opgebouwd: de eerste zaak
     zet hem vooruit zodra haar vloot wordt gelezen. Rekende elke zaak op een
     eigen moment, dan keek de tweede naar een ander venster van twaalf uur. */
  const vloot = w.suppliers[0].fleet;
  Object.defineProperty(w.suppliers[0], 'fleet', { get() { t.mock.timers.setTime(begin + 3600 * 1000); return vloot; } });
  assert.deepStrictEqual(maakGhost(w).ghostKantoor(), verwacht);
});

test('4. het uur van een rit wordt onthouden, en de kaart blijft begrensd', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 9, 30, 8) });
  const basis = Date.UTC(2026, 5, 1);
  const rit = i => ({ supplierCode: 'T', at: new Date(basis + i * 1000).toISOString() });
  const zaak = { code: 'T', name: 'Taxi', city: 'Stad', loc: { lat: 1, lng: 1 } };
  const db = { data: { suppliers: [zaak], rides: [rit(1), rit(2), rit(3), rit(3)] } };
  const motor = maakGhost({ db, boekingenVanZaak: () => [] });
  const uurIn = t.mock.method(tijdzone, 'uurIn');
  const vraag = () => { const voor = uurIn.mock.callCount(); motor.ghostSimuleer(zaak); return uurIn.mock.callCount() - voor; };
  assert.equal(vraag(), 12 + 3, 'eerste beeld: twaalf uren vooruit, en elk VERSCHILLEND ritmoment een keer');
  assert.equal(vraag(), 12, 'tweede beeld: de uren van dezelfde ritten worden niet opnieuw uitgerekend');

  /* Meer verschillende momenten dan de kaart draagt. Wat er al stond blijft
     staan; alleen het meerdere wordt elke keer opnieuw uitgerekend. */
  db.data.rides = Array.from({ length: UUR_MAX + 1 }, (_, i) => rit(100 + i));
  vraag();
  db.data.rides = [rit(100)];
  assert.equal(vraag(), 12, 'wat binnen de grens viel, staat er nog');
  db.data.rides = [rit(100 + UUR_MAX)];
  assert.equal(vraag(), 12 + 1, 'het moment voorbij de grens is niet bewaard');
  assert.equal(vraag(), 12 + 1, 'en wordt het ook daarna niet: de kaart groeit niet voorbij ' + UUR_MAX + ' momenten');
});

test('5. een rit met een onleesbaar tijdstip telt in het uur van NU, en dat wordt niet onthouden', t => {
  const ochtend = Date.UTC(2026, 9, 24, 8, 30);       // 10:30 in Amsterdam
  const wisselnacht = Date.UTC(2026, 9, 25, 0, 30);   // 02:30 zomertijd; een uur later is het weer 02:30
  t.mock.timers.enable({ apis: ['Date'], now: ochtend });
  const zaak = { code: 'T', name: 'Taxi', city: 'Stad', loc: { lat: 1, lng: 1 } };
  const rommel = Array.from({ length: 5 }, () => ({ supplierCode: 'T', at: 'rommel' }));
  const met = maakGhost({ db: { data: { suppliers: [zaak], rides: rommel } }, boekingenVanZaak: () => [] });
  const zonder = maakGhost({ db: { data: { suppliers: [zaak], rides: [] } }, boekingenVanZaak: () => [] });
  const verschil = () => { const a = met.ghostSimuleer(zaak).uurbeeld, b = zonder.ghostSimuleer(zaak).uurbeeld; return a.map((u, i) => u.kans - b[i].kans); };
  assert.deepEqual(verschil(), new Array(12).fill(0), 'om 10:30 telt de rommel in uur 10, en dat uur ligt niet in de komende twaalf');
  t.mock.timers.setTime(wisselnacht);
  assert.equal(met.ghostSimuleer(zaak).uurbeeld[0].tijd, '02:00', 'in de wisselnacht is het eerste komende uur hetzelfde uur als nu');
  assert.deepEqual(verschil(), [15, ...new Array(11).fill(0)],
    'nu telt dezelfde rommel in uur 2: vijf ritten wegen vijftien punten, en nergens anders');
});

test('6. zonder knooppunten wordt er niets gewogen en worden de ritten niet gelezen', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 9, 30, 8) });
  const w = stadje();
  for (const s of w.suppliers) delete s.loc;   // geen enkele zaak staat nog op de kaart
  const motor = maakGhost(w);
  const eigen = motor.ghostSimuleer(w.suppliers[0]);
  assert.deepStrictEqual(eigen, naslag(w).simuleer(w.suppliers[0]));
  assert.equal(eigen.uurbeeld.length, 12, 'er is nog steeds een beeld voor elk uur');
  assert.ok(eigen.rustig && eigen.uurbeeld.every(u => u.kans === 0 && u.drukPunt === null));
  assert.deepStrictEqual(motor.ghostKantoor(), { zaken: [] });
  assert.deepEqual(w.tel, { ritten: 0, rit: 0, tickets: 0 }, 'zoals voorheen: zonder knooppunt geen gang over ritten of tickets');
});

test('7. de buitenkant neemt alleen de zaak aan', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 9, 30, 8) });
  const w = stadje();
  const motor = maakGhost(w);
  // .map geeft (zaak, index, lijst) door; een tweede en derde argument mogen het beeld niet sturen
  assert.deepStrictEqual(w.suppliers.slice(0, 3).map(motor.ghostSimuleer), w.suppliers.slice(0, 3).map(s => motor.ghostSimuleer(s)));
});

/* WAAROM DEZE TOETS BESTAAT. De toetsen hierboven bouwen voor elke vraag een
   verse motor, of vragen een motor een keer. Een motor die zijn eerste
   kantoorbeeld bewaart en het daarna blijft teruggeven, haalde ze dus
   allemaal: vier zulke mutanten (de ritten, het moment, de lijst van
   vervoerszaken of het hele beeld op motorniveau onthouden) bleven groen. De
   server maakt EEN motor en vraagt die tot de herstart. Hier dus ook: een
   motor, en tussen twee vragen verandert de wereld op elke manier waarop zij
   in het huis verandert. Elk beeld moet zeggen wat de trage telling op dat
   moment zegt, EN anders zijn dan het vorige: een stap die het beeld niet
   raakt, zou een bevroren motor niet zien. */
test('8. dezelfde motor volgt elke wijziging: ritten, tickets, zaken en de klok', t => {
  const begin = Date.UTC(2026, 9, 30, 13, 20);   // 14:20 in Amsterdam; de avondspits ligt in het venster
  t.mock.timers.enable({ apis: ['Date'], now: begin });
  const taxi = (code, plek) => ({ code, name: 'Taxi ' + code, city: 'Stad', rit: true, loc: { lat: 1, lng: 1, label: plek }, fleet: [{ id: 'w', name: 'Wagen ' + code }] });
  let kaartjes = [];   // zoals de index: de levende lijst van de zaak, bij herbouw een nieuwe
  const db = { data: { rides: [], suppliers: [taxi('T1', 'Standplaats'), taxi('T2', 'Haven'),
    { code: 'ZAAL', name: 'Zaal', city: 'Stad', loc: { lat: 2, lng: 2, label: 'Zaalplein' }, activiteiten: [{ id: 'e', name: 'Concert', tijden: ['20:00', '02:00'] }] }] },
  capsVan: s => (s.rit ? ['rides'] : []) };
  const w = { db, boekingenVanZaak: code => (code === 'ZAAL' ? kaartjes : []) };
  const motor = maakGhost(w), oud = naslag(w);   // EEN motor voor alle stappen
  const rit = (code, uur, minuut) => ({ supplierCode: code, at: new Date(Date.UTC(2026, 9, 20, uur - 2, minuut)).toISOString() });   // 20 oktober: zomertijd
  const vorig = {};
  let stappen = 0;
  const leg = wat => {
    const kantoor = motor.ghostKantoor();
    assert.deepStrictEqual(kantoor, oud.kantoorBeeld(), 'kantoorbeeld na: ' + wat);
    const beelden = { kantoor: JSON.stringify(kantoor) };
    for (const s of [...db.data.suppliers.filter(z => z.rit), { city: 'Stad', code: null, fleet: [] }]) {
      const nu = motor.ghostSimuleer(s);
      assert.deepStrictEqual(nu, oud.simuleer(s), 'zaak ' + s.code + ' na: ' + wat);
      if (s.code === 'T1') beelden.eigen = JSON.stringify(nu);
    }
    for (const soort of ['kantoor', 'eigen']) {
      assert.notEqual(beelden[soort], vorig[soort], 'na "' + wat + '" is het beeld (' + soort + ') niet veranderd: deze stap zou een bevroren motor niet zien');
      vorig[soort] = beelden[soort];
    }
    stappen++;
    return kantoor;
  };
  const koppen = beeld => beeld.zaken.map(z => z.code + ' ' + z.waarschuwingen.map(x => x.tijd + ' ' + x.kans).join(', '));

  assert.deepEqual(leg('het begin, zonder ritten en zonder tickets'), { zaken: [] });
  // 1. aanhangen, zoals een aangevraagde rit binnenkomt (unshift op dezelfde lijst)
  for (let i = 0; i < 5; i++) db.data.rides.unshift(rit('T1', 18, i));
  assert.deepEqual(koppen(leg('vijf ritten bij T1 om 18 uur')), ['T1 18:00 67, 18:00 67, 18:00 67']);
  // 2. herschrijven op de plek: een rit krijgt een ander tijdstip
  db.data.rides[0].at = rit('T1', 17, 30).at;
  assert.deepEqual(koppen(leg('een rit verzet naar 17 uur')), ['T1 18:00 64, 18:00 64, 18:00 64']);
  // 3. plannedFor komt erbij en wint van at (met zone erin: zonder zone hangt het uur aan de TZ van het proces)
  db.data.rides[1].plannedFor = rit('T1', 19, 15).at;
  assert.deepEqual(koppen(leg('een rit gepland voor 19 uur')), ['T1 18:00 61, 18:00 61, 18:00 61']);
  // 4. wissen
  db.data.rides.splice(2, 1);
  assert.deepEqual(leg('een rit gewist'), { zaken: [] });
  // 5. een NIEUWE lijst op dezelfde plek, zoals laden van schijf of de poll na een ander proces
  db.data.rides = db.data.rides.concat([rit('T1', 16, 1), rit('T1', 16, 2), rit('T1', 16, 3), rit('T2', 16, 4), rit('T2', 16, 5)]);
  assert.deepEqual(koppen(leg('de rittenlijst vervangen')), ['T1 16:00 61, 16:00 61, 16:00 61']);
  // 6. een rit verhuist naar een andere zaak
  db.data.rides.find(r => r.supplierCode === 'T1' && r.at === rit('T1', 16, 1).at).supplierCode = 'T2';
  assert.deepEqual(koppen(leg('een rit verhuisd van T1 naar T2')), ['T2 16:00 61, 16:00 61, 16:00 61']);
  /* 7. het eerste kaartje. De index gaf voor een zaak zonder boekingen een
     losse lege lijst terug; nu staat er een ECHTE lijst, een andere dus. Het
     concert van acht uur loopt om negen uur uit. */
  const onbetaald = { kind: 'ticket', paid: false, activiteitId: 'e', personen: 1 };
  kaartjes = [{ kind: 'ticket', paid: true, activiteitId: 'e', personen: 19 }, onbetaald];
  assert.deepEqual(koppen(leg('negentien kaartjes verkocht, een nog niet betaald')), ['T1 21:00 60', 'T2 16:00 61, 16:00 61, 16:00 61']);
  // 8. betalen herschrijft het kaartje op de plek: zo komt een ticket in het echt in de telling
  onbetaald.paid = true;
  assert.deepEqual(koppen(leg('het twintigste kaartje betaald')), ['T1 21:00 62', 'T2 21:00 62, 16:00 61, 16:00 61']);
  // 9. aanhangen op de levende lijst: de druk zit al aan zijn top van veertig, het aantal gasten niet
  kaartjes.push({ kind: 'ticket', paid: true, activiteitId: 'e', personen: 5 });
  assert.deepEqual(leg('nog vijf kaartjes erbij').zaken[0].waarschuwingen[0].oorzaken, ['Concert (25 gasten, uitloop 20:00)']);
  // 10. een vervoerszaak erbij, op een nieuw knooppunt
  db.data.suppliers.push(taxi('T3', 'Kade'));
  assert.deepEqual(koppen(leg('een derde vervoerszaak')), ['T1 21:00 62', 'T2 21:00 62, 16:00 61, 16:00 61', 'T3 21:00 62']);
  // 11. een NIEUWE zakenlijst met een andere vloot voor T1
  db.data.suppliers = db.data.suppliers.map(s => (s.code === 'T1' ? { ...s, fleet: [{ id: 'n', name: 'Nieuwe Bus' }] } : s));
  assert.match(leg('de zakenlijst vervangen, T1 met een andere vloot').zaken[0].waarschuwingen[0].advies, /^Stuur Nieuwe Bus ruim voor 21:00/);
  // 12. een zaak op de plek gewijzigd: het concert begint een uur eerder
  db.data.suppliers.find(s => s.code === 'ZAAL').activiteiten[0].tijden = ['19:00', '02:00'];
  assert.deepEqual(koppen(leg('het concert een uur vervroegd')), ['T1 20:00 62', 'T2 20:00 62, 16:00 61, 16:00 61', 'T3 20:00 62']);
  // 13. de klok: een uur later valt de uitloop van het nachtconcert (03:00) binnen de twaalf uur
  t.mock.timers.setTime(begin + 3600 * 1000);
  assert.deepEqual(koppen(leg('een uur later')), ['T1 20:00 62, 03:00 60', 'T2 20:00 62, 16:00 61, 16:00 61', 'T3 20:00 62, 03:00 60']);
  assert.equal(stappen, 14);
});
