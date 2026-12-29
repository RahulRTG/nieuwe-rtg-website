/* ============================================================================
   HET AI-BUDGET PER PERSOON -- EEN LAAG MET HET AI-TEGOED.

   Er stonden al twee grenzen op de modelkraan en allebei misten ze iets: het
   huisplafond gaat pas dicht als iemand anders het al heeft leeggetrokken, en
   de rem per minuut laat een script dat netjes 59 per minuut doet een dag lang
   doorlopen. Dit is de grens die bij de PERSOON hoort.

   Zeven dingen moeten kloppen. Vier ervan zijn techniek; drie zijn een BESLUIT
   uit CLAUDE.md, LEVEN.md en LIFE.md, en die staan hier omdat een besluit dat
   alleen in een document staat bij de eerste verbouwing sneuvelt:

     1. EEN IP IS GEEN PERSOON. Twee leden achter hetzelfde kantoor-IP hebben
        elk hun eigen budget; een lid dat van netwerk wisselt houdt het zijne.
     2. EEN LAAG MET HET AI-TEGOED (sinds 22 december 2026, PRIJZEN.md par.
        10.5). De grens komt uit het tegoed in credits, en een gekochte bundel
        telt mee. Gratis heeft geen externe AI.
     3. WIE BUITEN EEN VERZOEK WERKT HEEFT GEEN BUDGET. Een achtergrondtaak of
        een script hoort niemands tegoed op te maken.
     4. NA EEN HERSTART STAAT DE STAND ER NOG. Anders is het geen budget maar
        een suggestie.

     5. DE FOUNDATION SLUIT NOOIT, MAAR TELT WEL. Wat een kind te horen krijgt
        is geen kostenpost (LEVEN.md, en de KINDGERICHT-lijst in
        ./modelkeuze.test.js). Een bijlesdocent die halverwege een som stopt is
        precies dat wel.
     6. HET BERICHT IS GEEN VERKOOPTRECHTER. Zodra een grens per pas verschilt,
        is "upgrade voor meer AI" de vanzelfsprekende volgende zin. LIFE.md: een
        relatie is geen trechter.
     7. ER KOMT GEEN AFTELTELLER. "Nog twaalf vragen vandaag" is kunstmatige
        schaarste, en dat is precies wat CLAUDE.md verbiedt.

   Draai los: node --test test/ai-budget.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');

const budget = require('../server/ai-budget');
const beleid = require('../server/ai-budget-beleid');
const ctx = require('../server/ai-context');
const { maakTegoed } = require('../server/kern/commercie/tegoed');

/* Een tegoed met een eigen database en klok, zodat dit zonder echte opslag
   draait -- en zodat toets 4 een herstart kan naspelen door dezelfde data
   opnieuw aan te bieden. */
let klok = Date.parse('2026-08-19T10:00:00Z');
function vers(begin) {
  const db = { data: begin || {} };
  let bewaard = 0;
  const t = maakTegoed({ db, save: () => { bewaard += 1; }, nu: () => klok,
    verifieerBetaalbewijs: (ref, verwacht) => ({ ok: true, status: 'SETTLED', evidenceId: ref,
      ledgerRef: 'ledger:' + ref, ...verwacht }) });
  budget.zetTegoed(() => t);
  return { t, db, tel: () => bewaard };
}

const LID = (key, tier) => ({ key, tier });
// een dollar is een euro: exact rekenen in credits (1 credit = 1 eurocent)
process.env.RTG_AI_KOERS = '1';
test.after(() => { delete process.env.RTG_AI_KOERS; budget.zetTegoed(null); });

test('1. een IP is geen persoon: twee leden achter een kantoor delen geen tegoed', () => {
  vers();
  const kantoor = '84.22.9.1';
  const a = { sessie: LID('user-1', 'rtg'), ip: kantoor };
  const b = { sessie: LID('user-2', 'rtg'), ip: kantoor };

  budget.boek(5, a);                                 // 500 credits: het RTG-tegoed
  assert.equal(budget.magNog(a).mag, false, 'A zit aan zijn maand');
  assert.equal(budget.magNog(b).mag, true, 'en B, achter hetzelfde IP, heeft nog alles');

  const aElders = { sessie: LID('user-1', 'rtg'), ip: '10.0.0.9' };
  assert.equal(budget.magNog(aElders).mag, false, 'een ander netwerk is geen ander mens');
});

test('2. de grens komt uit het tegoed, en een gekochte bundel telt mee', () => {
  /* DE REDEN VOOR EEN LAAG. Voorheen kocht een lid een bundel in het tegoed,
     en bleef deze kraan dicht op zijn eigen tabel. */
  const { t } = vers();
  const lid = { sessie: LID('user-3', 'rtg'), ip: '1.1.1.1' };
  budget.boek(5, lid);
  assert.equal(budget.magNog(lid).mag, false, 'het inbegrepen tegoed is op');

  const prijs = require('../server/kern/commercie/bundelprijs').prijsVan('ai-s', { inkoopCentenPer1000: 1000 });
  assert.equal(t.koopBundel('user-3', 'rtg', 'ai-s', prijs, 'bewijs-3').status, 200);
  assert.equal(budget.magNog(lid).mag, true, 'na een bundel van 1.000 credits gaat de kraan weer open');
  assert.equal(budget.magNog(lid).totaalCredits, 1500);

  /* En lid en kraan zien dezelfde stand: dezelfde houder als de tegoedroute. */
  assert.equal(t.stand('user-3', 'rtg').verbruikt, 500);

  /* Gratis heeft geen externe AI, ook zonder dat er iets besteed is. */
  assert.equal(budget.magNog({ sessie: null, ip: '1.1.1.2' }).mag, false);
});

test('3. wie buiten een verzoek werkt heeft geen tegoed nodig', () => {
  vers();
  const uit = budget.magNog({ sessie: null, ip: null });
  assert.equal(uit.mag, true);
  assert.equal(uit.buitenVerzoek, true);
  assert.equal(budget.boek(99, { sessie: null, ip: null }), null, 'en er wordt niets geboekt');
});

test('4. na een herstart staat de stand er nog', () => {
  const eerste = vers();
  const lid = { sessie: LID('user-9', 'rtg'), ip: '2.2.2.2' };
  budget.boek(5, lid);
  assert.ok(eerste.tel() > 0, 'er is echt bewaard, niet alleen onthouden');
  vers(JSON.parse(JSON.stringify(eerste.db.data)));   // herstart: zelfde opslag
  assert.equal(budget.magNog(lid).mag, false, 'het tegoed is niet teruggezet door de herstart');
});

test('5. de Foundation sluit nooit, telt wel, en gaat niet van iemands credits af', () => {
  const { t } = vers();
  const kind = { sessie: LID('user-kind', 'rtg'), ip: '3.3.3.3' };
  const bijles = Object.assign({ vrijgesteld: true }, kind);
  budget.boek(5, Object.assign({ vrijgesteld: false }, kind));
  assert.equal(budget.magNog(Object.assign({ vrijgesteld: false }, kind)).mag, false, 'het gewone tegoed is op');
  assert.equal(budget.magNog(bijles).mag, true, 'een kind valt niet stil omdat het tegoed op is');

  budget.boek(1, bijles);
  const rij = t.rijVan('user-kind', 'rtg');
  assert.equal(rij.verbruikt, 500, 'de bijles ging niet van de credits van het gezin af');
  assert.equal(rij.vrijCredits, 100, 'maar is apart terug te vinden als vrijgesteld');
});

test('6. de vrijstelling hangt aan het PAD en niet aan een vlag per aanroeper', () => {
  for (const pad of ['/api/foundation/schrift', '/api/rtf/leerling/bijles/gesprek',
    '/api/bijles/vraag', '/api/onderwijs/toets', '/api/member/leren/schrijven']) {
    assert.equal(beleid.vrijgesteldPad(pad), true, pad + ' hoort nooit te sluiten');
  }
  for (const pad of ['/api/member/assistent', '/api/salon/post', '/api/geld/advies', '/api/foundationX/y', '']) {
    assert.equal(beleid.vrijgesteldPad(pad), false, pad + ' is geen kindoppervlak');
  }
  for (const [pad, reden] of Object.entries(beleid.VRIJGESTELD)) {
    assert.ok(String(reden).length > 30, pad + ' hoort een reden te dragen, geen label');
  }
});

test('7. het bericht is geen verkooptrechter en geen aftelteller', () => {
  const t = String(budget.BERICHT).toLowerCase();
  for (const woord of ['lifestyle', 'business', 'upgrade', 'pas ', 'abonnement', 'meer ai', 'koop']) {
    assert.equal(t.includes(woord), false, 'het bericht hoort geen "' + woord + '" te bevatten');
  }
  assert.ok(t.includes('handmatig') || t.includes('werkt gewoon door'),
    'het hoort wel te wijzen op wat er nog wel kan');
  vers();
  const s = budget.stand({ sessie: LID('user-4', 'rtg'), ip: '4.4.4.4' });
  assert.ok('verbruiktCredits' in s, 'wat er is gegaan mag je weten');
  for (const veld of ['rest', 'resterendEuro', 'nog'])
    assert.equal(veld in s, false, 'wat er nog over is, is een aftelteller: ' + veld);
});

test('8. de koers en de bedragen zijn te zetten zonder codewijziging', () => {
  const oud = process.env.RTG_AI_KOERS;
  delete process.env.RTG_AI_KOERS;
  assert.equal(beleid.koers(), 1.08, 'de ingebouwde peildatumkoers');
  process.env.RTG_AI_KOERS = '2';
  assert.equal(beleid.usdNaarEuro(10), 5, 'twee dollar voor een euro');
  process.env.RTG_AI_KOERS = 'onzin';
  assert.equal(beleid.koers(), 1.08, 'onzin valt terug op de ingebouwde koers');
  process.env.RTG_AI_KOERS = oud;

  const { tabel } = require('../server/kern/commercie/tegoed/inhoud');
  process.env.RTG_AI_TEGOED = JSON.stringify({ gratis: 50 });
  try {
    assert.equal(tabel().gratis, 50);
    assert.equal(tabel().rtg, 500, 'wat je niet zet, blijft staan');
    vers();
    assert.equal(budget.magNog({ sessie: null, ip: '9.9.9.1' }).mag, true, 'en de kraan volgt de tabel');
    process.env.RTG_AI_TEGOED = 'geen json';
    assert.equal(tabel().gratis, 0, 'onzin valt terug op de ingebouwde tabel');
    process.env.RTG_AI_TEGOED = JSON.stringify({ rtg: -5, business: 'veel' });
    assert.equal(tabel().rtg, 500, 'een negatief getal wordt niet overgenomen');
    assert.equal(tabel().business, 25000);
  } finally { delete process.env.RTG_AI_TEGOED; }
});

test('9. precies op de grens is op, en niet net niet', () => {
  /* De grens is `rest > 0`. Zonder deze regel is > ongemerkt in >= te
     veranderen: alle andere toetsen schieten er ruim overheen. */
  vers();
  const lid = { sessie: LID('user-grens', 'rtg'), ip: '7.7.7.7' };
  budget.boek(4.99, lid);
  assert.equal(budget.magNog(lid).mag, true, 'een credit onder de grens mag nog');
  budget.boek(0.01, lid);
  assert.equal(budget.magNog(lid).verbruiktCredits, 500, 'nu precies het tegoed');
  assert.equal(budget.magNog(lid).mag, false, 'precies op de grens is op');
});

test('10. een fractie van een credit telt, en de maand rolt om', () => {
  /* Een korte aanroep kost minder dan een eurocent; afronden naar nul zou
     die aanroepen gratis maken. */
  const { t } = vers();
  const lid = { sessie: LID('user-klein', 'rtg'), ip: '8.8.8.8' };
  for (let i = 0; i < 10; i++) budget.boek(0.0005, lid);
  assert.equal(t.rijVan('user-klein', 'rtg').verbruikt, 0.5, 'tien keer een twintigste cent');

  budget.boek(5, lid);
  assert.equal(budget.magNog(lid).mag, false);
  klok = Date.parse('2026-09-01T10:00:00Z');
  try {
    assert.equal(budget.magNog(lid).mag, true, 'september is een nieuwe maand');
  } finally { klok = Date.parse('2026-08-19T10:00:00Z'); }
});

test('11. zonder sessie krijg je het gratis-tegoed, niet geen grens', () => {
  /* Anders is uitloggen de manier om er onderuit te komen. */
  vers();
  const anoniem = { sessie: null, ip: '5.5.5.5' };
  assert.equal(budget.magNog(anoniem).pas, 'gratis');
  assert.equal(budget.magNog(anoniem).mag, false, 'gratis heeft geen externe AI');
});

test('12. de sessie wordt pas op het moment van de aanroep gelezen', () => {
  vers();
  const req = { ip: '6.6.6.6', path: '/api/member/assistent' };
  ctx.inContext({ ip: req.ip, req }, () => {
    assert.equal(ctx.sessie(), null, 'op dit moment heeft auth nog niets gezet');
    req.session = LID('user-laat', 'lifestyle');       // auth() draait
    assert.equal(budget.magNog().pas, 'lifestyle', 'en nu wordt hij wel gezien');
  });
});

test('13. kantoorwerk is werk van het huis, geen gratis bezoeker', () => {
  /* Een medewerker heeft geen ledensessie. Zonder deze regel telde de
     curatieronde van het kantoor op het IP als GRATIS, en gratis heeft geen
     externe AI: het kantoor viel stil (test/salon-curatie.test.js 8). */
  vers();
  const req = { ip: '127.0.0.1', path: '/api/office/salon/belang/beoordeel', officeKey: 'user-7' };
  ctx.inContext({ ip: req.ip, req }, () => {
    const uit = budget.magNog();
    assert.equal(uit.mag, true);
    assert.equal(uit.kantoor, true);
    assert.equal(budget.boek(5), null, 'de meter telt het, niet een persoonlijk tegoed');
  });
  req.officeKey = null;
  ctx.inContext({ ip: req.ip, req }, () => {
    assert.equal(budget.magNog().mag, false, 'zonder kantoorhandvat is het gewoon gratis');
  });
});
