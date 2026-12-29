/* ============================================================================
   EEN BEDOELDE SLUITING HOEFT NIET DE HELE KAST OPNIEUW TE LEZEN.

   De schrijfpoort sluit fail-closed, en dat blijft. Maar elke sluiting deed
   daarna `laadAlles()`: alle rijen uit kv, elke collectie ontsleuteld en
   geparsed. Gemeten op 9 september 2026 met 100M leden: 70 van de 77 sluitingen
   hadden als oorzaak "achtergrond: mutatie buiten requestcontext" -- geen
   storing, maar de BEDOELDE sluiting waarmee een mutatie buiten een
   requestcontext atomair landt. Zolang die herlaadronde loopt staat de poort
   dicht, dus de prijs van een correcte sluiting was een platformbrede
   503-periode. HERSTEL zakte daar als eerste op: de gewone aanroep kreeg tijdens
   het herstelvenster 19x een 503.

   Na onze eigen achtergrondmutatie klopt ons beeld nog: herstelNu committeert
   die mutatie eerst zelf, en daarna hoeven we alleen op te halen wat een ANDER
   proces intussen schreef. Dat is `haalNieuwer()` -- dezelfde weg die
   LISTEN/NOTIFY en de poll van twee seconden al continu gebruiken.

   DEZE TOETS BEWAAKT ZES DINGEN, en de middelste twee zijn er zodat de
   optimalisatie de veiligheid niet stiekem uitholt:

     1. een achtergrondsluiting leest LICHT (haalNieuwer), niet zwaar;
     2. elke andere oorzaak leest ZWAAR (laadAlles) -- twijfel valt naar zwaar;
     3. de poort blijft dicht tot de resync klaar is, licht of zwaar;
     4. een achtergrondmutatie die botst met wat een andere server vastlegde, wordt
        losgelaten en houdt de poort niet dicht -- een storing wel;
     5. er komt niets bij uit het transactiegrootboek: wat daar staat en in de database
        niet, is gearchiveerd of niet doorgegaan, en geen achterstand;
     6. wat buiten een verzoek veranderde staat vast, of het is weg MET wat erop wachtte.
        Dat blijft zo als LISTEN tussendoor binnenkomt, als er tijdens het herstel nog iets
        bijkomt, en als maar een van de klussen van dat moment botst.

   Draai los: node --test test/resync-licht.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const state = require('../server/db/state');
const maakGrens = require('../server/db/postgres-verzoeken');
const context = require('../server/db/verzoekcontext');
const { metPoort } = require('./lib/verzoekopslag');

/* Een motor die bijhoudt WELKE weg er gelopen is. laadAlles = zwaar,
   haalNieuwer = licht. */
function maakMotor() {
  const geteld = { laadAlles: 0, haalNieuwer: 0 };
  return {
    geteld,
    motor: {
      pool: { query: async () => ({ rows: [{ ok: 1 }] }) },
      laadAlles: async () => { geteld.laadAlles++; return { bewijs: [] }; },
      haalNieuwer: async () => { geteld.haalNieuwer++; return 0; },
      commitVerzoek: async () => ({ geschreven: 0 }),
      openstaandeWijzigingen: () => []
    }
  };
}

function grensMaken(m) {
  state.setRuweData({ bewijs: [] });
  return maakGrens({ store: 'postgres', db: state.db, state, motor: () => m.motor,
    slot: fn => fn(), basisKlaar: () => true });
}

test('de eerste resync na het opstarten is ZWAAR -- we hebben nog niets', async () => {
  const m = maakMotor();
  const grens = grensMaken(m);
  await grens.herstelNu();
  assert.equal(m.geteld.laadAlles, 1, 'de koude start hoort alles te lezen');
  assert.equal(m.geteld.haalNieuwer, 0);
});

test('een achtergrondsluiting leest LICHT en niet de hele kast', async () => {
  const m = maakMotor();
  const grens = grensMaken(m);
  await grens.herstelNu();                 // koude start: zwaar
  const zwaarVoor = m.geteld.laadAlles;

  grens.achtergrondSave();                 // de bedoelde sluiting
  assert.equal(grens.stand().writeHealthy, false, 'de poort hoort dicht te gaan -- fail-closed');

  await grens.herstelNu();
  assert.equal(m.geteld.laadAlles, zwaarVoor, 'een achtergrondsluiting las tóch de hele kast opnieuw');
  assert.equal(m.geteld.haalNieuwer, 1, 'de lichte weg is niet gebruikt');
  assert.equal(grens.stand().writeHealthy, true, 'de poort hoort daarna weer open te staan');
  assert.equal(grens.stand().lichteResyncs, 1);
});

test('elke ANDERE oorzaak leest zwaar -- twijfel valt naar zwaar', async () => {
  const m = maakMotor();
  const grens = grensMaken(m);
  await grens.herstelNu();
  const zwaarVoor = m.geteld.laadAlles;

  grens.ongezond(new Error('connection terminated unexpectedly'), 'flush');
  await grens.herstelNu();

  assert.equal(m.geteld.laadAlles, zwaarVoor + 1, 'een echte storing hoort alles opnieuw te lezen');
  assert.equal(m.geteld.haalNieuwer, 0, 'en zeker niet de lichte weg te nemen');
});

test('na een MISLUKTE resync is de volgende ronde weer zwaar', async () => {
  const m = maakMotor();
  const grens = grensMaken(m);
  await grens.herstelNu();

  grens.achtergrondSave();
  m.motor.haalNieuwer = async () => { throw new Error('verbinding weg halverwege'); };
  await assert.rejects(() => grens.herstelNu());

  const zwaarVoor = m.geteld.laadAlles;
  m.motor.haalNieuwer = async () => { m.geteld.haalNieuwer++; return 0; };
  await grens.herstelNu();
  assert.equal(m.geteld.laadAlles, zwaarVoor + 1,
    'een half toegepaste lichte resync mag niet gevolgd worden door nog een lichte');
});

test('de poort blijft dicht tot de resync klaar is', { timeout: 5000 }, async () => {
  const m = maakMotor();
  const grens = grensMaken(m);
  await grens.herstelNu();

  /* WACHTEN OP EEN TOESTAND EN NIET OP DE KLOK. Hier stond `setTimeout(20)`,
     en dat is precies wat scripts/klokwacht.js telt: op een rustige machine te
     lang, onder belasting te kort, en dan zakt de toets zonder dat er iets stuk
     is. De toestand waar het hier om gaat is "de resync is BEGONNEN maar nog
     niet klaar" -- en dat weet de nep-haalNieuwer zelf, want hij ís dat moment.
     Hij meldt het, de toets wacht daarop, en er komt geen tijd aan te pas. */
  let laatLos, meldBinnen;
  const binnen = new Promise(r => { meldBinnen = r; });
  m.motor.haalNieuwer = () => new Promise(r => {
    laatLos = () => { m.geteld.haalNieuwer++; r(0); };
    meldBinnen();
  });
  grens.achtergrondSave();
  const bezig = grens.herstelNu();
  await binnen;
  assert.equal(grens.stand().writeHealthy, false, 'de poort ging open terwijl de resync nog liep');
  laatLos();
  await bezig;
  assert.equal(grens.stand().writeHealthy, true);
});

/* Een mutatie buiten een verzoek legt herstelNu zelf vast. Botst dat, dan botst het bij elke volgende
   poging weer: de poort bleef dan dicht tot iemand de server herstartte. */
function metAchtergrond(m, uitkomst) {
  const beurt = { keer: 0 };
  m.motor.openstaandeWijzigingen = () => (beurt.keer && !uitkomst[beurt.keer] ? [] : [{ sleutel: 'klok' }]);
  m.motor.commitVerzoek = async () => { const e = uitkomst[beurt.keer++]; if (e) throw e; return { geschreven: 1 }; };
  return beurt;
}
const stil = async (fn) => {
  const echt = console.error, regels = []; console.error = (...a) => regels.push(a.join(' '));
  try { await fn(); } finally { console.error = echt; }
  return regels;
};

test('botst een achtergrondmutatie met wat vaststaat, dan gaat de poort open op wat vaststaat', async () => {
  const m = maakMotor(), grens = grensMaken(m);
  await grens.herstelNu();
  const bots = Object.assign(new Error('botst bij klok.laatst'), { code: 'PG_REQUEST_CONFLICT' });
  const beurt = metAchtergrond(m, [bots, bots, bots]);
  let gevolg = 0;
  grens.achtergrondSave();
  assert.equal(context.haakNaCommit(() => { gevolg++; }), true, 'een gevolg wacht op die commit');
  const regels = await stil(() => grens.herstelNu());
  assert.deepEqual([grens.stand().writeHealthy, beurt.keer], [true, 1]);
  assert.equal(m.geteld.laadAlles, 2, 'het eigen beeld klopt niet meer, dus alles opnieuw');
  assert.equal(gevolg, 0, 'wat niet vaststaat, heeft ook geen gevolg');
  assert.match(regels.join('\n'), /NIET vastgelegd \(klok\)/, 'en het staat in het log');
});

test('mislukt dat vastleggen door een storing, dan blijft de poort dicht en wordt niets losgelaten', async () => {
  const m = maakMotor(), grens = grensMaken(m);
  await grens.herstelNu();
  const beurt = metAchtergrond(m, [new Error('verbinding weg')]);
  grens.achtergrondSave();
  await assert.rejects(() => grens.herstelNu(), /verbinding weg/);
  assert.equal(grens.stand().writeHealthy, false);
  await grens.herstelNu();
  assert.deepEqual([grens.stand().writeHealthy, beurt.keer], [true, 1], 'de volgende ronde begint opnieuw');
  grens.stop();
});

test('een zware herlading neemt over wat de database heeft, en niets uit het transactiegrootboek', async () => {
  const tx = require('../server/db/tx');
  const oud = { ref: 'RTG-O-OUD', status: 'opgehaald', at: '2026-01-01T00:00:00.000Z' };
  await tx.initLedger({ query: async sql => ({ rows: /ORDER BY at DESC/.test(sql) ? [{ data: JSON.stringify(oud) }] : [] }) });
  assert.equal(tx.txLedgerActief(), true);
  const m = maakMotor();
  m.motor.laadAlles = async () => ({ orders: [{ ref: 'RTG-O-NU', status: 'nieuw', at: '2026-12-01T00:00:00.000Z' }] });
  state.setRuweData({ orders: [] });
  // topUp: zo gaf de opstart hem door toen de lijsten nog werden aangevuld
  const grens = maakGrens({ store: 'postgres', db: state.db, state, motor: () => m.motor, slot: fn => fn(),
    basisKlaar: () => true, topUp: () => tx.vensterTopUp() });
  await grens.herstelNu();
  assert.deepEqual(state.db.data.orders.map(o => o.ref), ['RTG-O-NU']);
});

/* ---------- 6. wat buiten een verzoek veranderde, met de echte inlees en vastlegging (./lib/verzoekopslag.js) ---------- */

const TAAK = { taak: { t1: { stand: 'open' } }, teller: { n: 0 } };
const betaald = d => { d.taak.t1.stand = 'betaald'; };

test('schrijft een andere server intussen iets anders, dan is zijn stand de stand en blijft het gevolg uit', async t => {
  const o = metPoort(t, TAAK);
  o.klus('mail', betaald);
  o.ander('taak', v => { v.t1.stand = 'geannuleerd'; });
  await o.luister();   // LISTEN en de poll staan altijd aan, ook in de honderd milliseconden voor het herstel
  const regels = await stil(() => o.grens.herstelNu());
  assert.deepEqual([o.bewaard('taak').t1.stand, state.db.data.taak.t1.stand], ['geannuleerd', 'geannuleerd']);
  assert.deepEqual(o.gevolgen, [], 'er gaat geen mail uit over een stand die nergens staat');
  assert.match(regels.join('\n'), /NIET vastgelegd \(taak\)/);
  assert.equal(o.grens.stand().writeHealthy, true);
});

test('schrijft niemand anders, dan staat het vast en komt het gevolg een keer', async t => {
  const o = metPoort(t, TAAK);
  o.klus('mail', betaald);
  await o.luister();
  await o.grens.herstelNu();
  o.klus('teller', d => { d.teller.n = 1; });
  await o.grens.herstelNu();
  assert.deepEqual([o.bewaard('taak').t1.stand, o.bewaard('teller').n, o.gevolgen], ['betaald', 1, ['mail', 'teller']]);
});

test('daarna leest LISTEN gewoon weer bij', async t => {
  const o = metPoort(t, TAAK);
  o.klus('mail', betaald);
  o.ander('teller', v => { v.n = 7; });
  await o.luister();
  assert.equal(state.db.data.teller.n, 0, 'niet zolang er nog iets openstaat');
  await o.grens.herstelNu();
  assert.equal(state.db.data.teller.n, 7, 'het herstel heeft het bijgelezen');
  o.ander('teller', v => { v.n = 8; });
  await o.luister();
  assert.equal(state.db.data.teller.n, 8);
});

test('komt er tijdens het herstel nog iets bij, dan staat dat ook vast voor de poort opengaat', async t => {
  const o = metPoort(t, TAAK);
  o.klus('eerste', d => { d.teller.n = 1; });
  o.stand.voorCommit = () => o.klus('tweede', betaald);
  await o.grens.herstelNu();
  assert.deepEqual([o.bewaard('teller').n, o.bewaard('taak').t1.stand, o.grens.stand().writeHealthy], [1, 'betaald', true]);
  assert.deepEqual(o.gevolgen, ['eerste', 'tweede']);
});

test('ook als het valt tussen "het herstel is klaar" en "de poort is open"', async t => {
  for (let diep = 0; diep < 12; diep++) {   // zoveel stappen na de laatste vraag aan de database
    const o = metPoort(t, TAAK), vraag = o.motor.pool.query; let keer = 0, laat;
    o.motor.pool.query = async (...a) => {
      const r = await vraag(...a);
      if (a[0] === 'SELECT 1' && ++keer === 2) { laat = Promise.resolve(); for (let i = 0; i < diep; i++) laat = laat.then(() => {}); laat = laat.then(() => o.klus('laat', betaald)); }
      return r;
    };
    o.klus('eerste', d => { d.teller.n = 1; });
    await o.grens.herstelNu(); await laat;
    if (!o.grens.stand().writeHealthy) await o.grens.herstelNu();   // hij viel net erna: dan sluit hij de poort gewoon weer
    o.ander('teller', v => { v.n = 7; }); await o.luister();
    assert.deepEqual([o.bewaard('taak').t1.stand, o.gevolgen, state.db.data.teller.n], ['betaald', ['eerste', 'laat'], 7], 'na ' + diep + ' stappen');
  }
});

test('ook als dat in dezelfde collectie is, want daar staat de vastlegging van daarnet ook', async t => {
  const o = metPoort(t, TAAK);
  o.klus('eerste', d => { d.teller.n = 1; });
  o.stand.voorCommit = () => o.klus('tweede', d => { d.teller.n = 2; d.teller.wie = 'tweede'; });
  await o.grens.herstelNu();
  assert.deepEqual([o.bewaard('teller'), state.db.data.teller], [{ n: 2, wie: 'tweede' }, { n: 2, wie: 'tweede' }]);
  assert.deepEqual([o.gevolgen, o.grens.stand().writeHealthy], [['eerste', 'tweede'], true]);
});

test('verandert er buiten een verzoek iets terwijl een verzoek vastlegt, dan blijven ze allebei', async t => {
  const o = metPoort(t, TAAK);
  o.stand.voorCommit = () => o.klus('mail', d => { d.teller.n = 1; });
  await o.verzoek(() => { state.db.data.teller.kleur = 'rood'; state.db.data.taak.t2 = { stand: 'nieuw' }; context.noteerSave(); });
  assert.deepEqual([state.db.data.teller, state.db.data.taak.t2], [{ n: 1, kleur: 'rood' }, { stand: 'nieuw' }], 'wie daarna leest, ziet ze meteen');
  assert.deepEqual([o.bewaard('teller'), o.gevolgen], [{ n: 0, kleur: 'rood' }, []], 'en het gevolg wacht nog');
  await o.grens.herstelNu();
  assert.deepEqual([o.bewaard('teller'), o.gevolgen], [{ n: 1, kleur: 'rood' }, ['mail']]);
});

test('en veranderden zij hetzelfde, dan geldt het verzoek, blijft het gevolg uit, en staat het in het log', async t => {
  const o = metPoort(t, TAAK);
  o.stand.voorCommit = () => o.klus('mail', betaald);
  await o.verzoek(() => { state.db.data.taak.t1.stand = 'geannuleerd'; context.noteerSave(); });
  const regels = await stil(() => o.grens.herstelNu());
  assert.deepEqual([o.bewaard('taak').t1.stand, state.db.data.taak.t1.stand, o.gevolgen], ['geannuleerd', 'geannuleerd', []]);
  assert.match(regels.join('\n'), /NIET vastgelegd \(taak\)/);
});

test('wiste een andere server intussen de hele collectie, dan is zij weg en gaat deze server gewoon weer open', async t => {
  const o = metPoort(t, TAAK);
  o.klus('mail', betaald);
  o.klus('teller', d => { d.teller.n = 1; });
  o.wis('taak');
  const regels = await stil(() => o.grens.herstelNu());
  assert.deepEqual([o.bewaard('taak'), o.bewaard('teller').n, o.grens.stand().writeHealthy], [undefined, 1, true]);
  assert.match(regels.join('\n'), /NIET vastgelegd \(taak\)/);
});

test('botst een van de klussen van dat moment, dan blijven de andere staan', async t => {
  const o = metPoort(t, TAAK);
  o.klus('teller', d => { d.teller.n = 5; });
  o.klus('mail', betaald);
  o.ander('taak', v => { v.t1.stand = 'geannuleerd'; });
  const regels = await stil(() => o.grens.herstelNu());
  assert.deepEqual([o.bewaard('teller').n, state.db.data.teller.n], [5, 5], 'wat niet botst, is bewaard');
  assert.deepEqual([o.bewaard('taak').t1.stand, state.db.data.taak.t1.stand], ['geannuleerd', 'geannuleerd']);
  assert.match(regels.join('\n'), /NIET vastgelegd \(taak\)/, 'en het log noemt alleen wat er weg is');
});

test('verandert er iets terwijl alles opnieuw wordt gelezen, dan is dat weg, met zijn gevolg, en staat het in het log', async t => {
  const o = metPoort(t, TAAK), echt = o.motor.laadAlles;
  o.grens.ongezond(new Error('verbinding weg'), 'poll');
  o.motor.laadAlles = async () => { const alles = await echt(); o.klus('mail', betaald); return alles; };
  const regels = await stil(() => o.grens.herstelNu());
  assert.deepEqual([state.db.data.taak.t1.stand, o.bewaard('taak').t1.stand, o.gevolgen], ['open', 'open', []]);
  assert.match(regels.join('\n'), /NIET vastgelegd \(tijdens het herladen\)/);
  assert.equal(o.grens.stand().writeHealthy, true);
});

test('een verse lezing voor een besluit zegt nee als de poort intussen dichtging', async t => {
  const o = metPoort(t, TAAK);
  o.ander('taak', v => { v.t1.stand = 'betaald'; });
  await o.ververs();
  assert.equal(state.db.data.taak.t1.stand, 'betaald', 'gewoon: de stand van de ander is er');
  o.ander('taak', v => { v.t1.stand = 'geannuleerd'; });
  const echt = o.motor.haalNieuwer;
  o.motor.haalNieuwer = async (...a) => { o.klus('teller', d => { d.teller.n = 1; }); return echt(...a); };
  await assert.rejects(() => o.ververs(), { code: 'PG_ONGEZOND' }, 'zij las niet uit, dus er is geen verse stand');
});
