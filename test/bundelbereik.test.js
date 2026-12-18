/* WAT EEN DUURZAME BUNDEL NAKIJKT ALS EEN save() ZIJN COLLECTIES NIET NOEMDE
   (server/db/bundelbereik.js).

   WAT HIER OP HET SPEL STAAT. Eén kale save() binnen bijeen() maakte van de
   duurzame commit een ronde over de hele wereld: elke collectie opnieuw
   geserialiseerd, synchroon op de lus. Het bereik maakt daar "wat de tracker
   aanwees plus al het geld" van. Dat is alleen een reparatie zolang drie dingen
   blijven staan, en elk heeft hier een eigen toets:

     1. niets wat bewoog valt buiten de commit -- ook niet wat het verzoek
        vóór de bundel muteerde, en nooit een geldcollectie;
     2. bij twijfel blijft het de volledige ronde (andere opslag, geen
        tracker, een collectie die verdween);
     3. de volledige naronde komt daarna alsnog, want de duurzame commit
        plande die zelf niet.

   WAT DEZE TOETS NIET BEWIJST. Dat het sneller is: dat meet De Beproeving, en
   een getal dat hier stond zou alleen iets over deze machine zeggen. En dat de
   geldketens er goed op reageren: dat doen test/idembundel.test.js en de
   ketenronde, die deze wijziging ongewijzigd moet laten slagen.

   Draai los: node --test test/bundelbereik.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const WORTEL = path.join(__dirname, '..');
const mutaties = require('../server/db/mutatietracker');
const { exactNodig } = require('../server/db/voorcheck');
const maakBereik = require('../server/db/bundelbereik');

/* ---------- het bereik zelf, met de echte tracker ---------- */

function opstelling(inhoud, store = 'sqlite') {
  const db = { data: mutaties.bewaak(inhoud) };
  let naronde = 0;
  const bereik = maakBereik({ db, store, planNaronde: () => { naronde++; } });
  return { db, bereik, narondes: () => naronde };
}

test('genoemd, aangeraakt en al het geld: dat is het bereik, en de rustige rest niet', () => {
  assert.equal(exactNodig('paySaldi'), true, 'de toets leunt op een geldnaam; die hoort exact te zijn');
  assert.equal(exactNodig('rustig'), false);
  const { db, bereik } = opstelling({ notities: {}, agenda: [], paySaldi: {}, rustig: { a: 1 }, genoemd: {} });
  db.data.notities.n1 = { tekst: 'x' };          // gemuteerd, nergens genoemd
  db.data.agenda.push({ id: 1 });                // idem, een lijst
  const uit = bereik(['genoemd']);
  assert.deepEqual([...uit.sleutels].sort(), ['agenda', 'genoemd', 'notities', 'paySaldi']);
});

test('geld staat in het bereik zonder dat de tracker het aanwees', () => {
  const { db, bereik } = opstelling({ notities: {}, paySaldi: {}, facturen: [], rustig: {} });
  db.data.notities.n1 = 1;
  const uit = bereik([]);
  assert.ok(uit.sleutels.includes('paySaldi') && uit.sleutels.includes('facturen'),
    'geld hangt nooit aan de aanwijzer: ' + uit.sleutels.join(','));
  assert.ok(!uit.sleutels.includes('rustig'));
});

test('wat vóór de bundel bewoog en nog niet bevestigd is, hoort erbij', () => {
  const { db, bereik } = opstelling({ vroeg: {}, laat: {}, rustig: {} });
  db.data.vroeg.a = 1;                            // "vóór de bundel"
  const eerder = mutaties.snapshot();
  db.data.laat.b = 2;                             // "in de bundel"
  assert.deepEqual([...bereik([]).sleutels].sort(), ['laat', 'vroeg']);
  mutaties.bevestig(eerder);                      // een commit bevestigde alleen het eerste
  assert.deepEqual(bereik([]).sleutels, ['laat']);
});

test('twijfel is de volledige ronde: andere opslag, geen tracker, niets te schrijven', () => {
  for (const store of ['json', 'postgres', 'geheugen']) {
    const { db, bereik } = opstelling({ notities: {} }, store);
    db.data.notities.a = 1;
    assert.equal(bereik([]), null, store + ' kent geen gerichte duurzame commit');
  }
  const kaal = maakBereik({ db: { data: { notities: { a: 1 } } }, store: 'sqlite', planNaronde() {} });
  assert.equal(kaal(['notities']), null, 'zonder tracker weet niemand wat er bewoog');
  const { bereik } = opstelling({ rustig: {} });
  assert.equal(bereik([]), null, 'een lege lijst zou een gerichte save laten weigeren');
});

test('een verdwenen collectie is de volledige ronde, want alleen die schrijft een grafsteen', () => {
  const { db, bereik } = opstelling({ weg: { a: 1 }, blijft: {} });
  delete db.data.weg;
  db.data.blijft.b = 1;
  assert.equal(bereik([]), null);
  const { bereik: tweede } = opstelling({ blijft: {} });
  assert.equal(tweede(['bestaatNiet']), null, 'een genoemde collectie die er niet is, ook');
});

test('naCommit plant de volledige naronde, en pas als de bundel hem aanroept', () => {
  const { db, bereik, narondes } = opstelling({ notities: {} });
  db.data.notities.a = 1;
  const uit = bereik([]);
  assert.equal(narondes(), 0);
  uit.naCommit();
  assert.equal(narondes(), 1);
});

/* ---------- door de echte opslag heen ---------- */

const verseMap = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bb-'));
const inProces = (env, code) => JSON.parse(execFileSync(process.execPath, ['-e', code],
  { encoding: 'utf8', env: { ...process.env, RTG_STORE: 'sqlite', ...env }, cwd: WORTEL }).trim().split('\n').pop());

/* Eén proces: zet twee collecties klaar, luistert mee welke collecties de
   opslag serialiseert, en draait dan `werk` in een duurzame bundel. */
const proef = (werk, na = '') =>
  "const m=require('./server/db/mutatietracker'),o=require('./server/db');" +
  "const {exactNodig}=require('./server/db/voorcheck');(async()=>{await o.load();" +
  "const d=o.db.data;d.rustigeBak={a:1};d.proefNotities={n:0};o.save();" +
  "const gezien=[],echt=m.serialiseerVoorOpslag;" +
  "m.serialiseerVoorOpslag=(w,k)=>{if(k)gezien.push(k);return echt(w,k)};" +
  "const voor=o.persistentieStand();" +
  "await o.bijeen(()=>{" + werk + "},{duurzaam:true});" +
  "const inCommit=[...gezien];" + na +
  "console.log(JSON.stringify({inCommit,daarna:gezien.slice(inCommit.length)," +
  "opgelopen:o.persistentieStand()>voor,geld:Object.keys(d).filter(exactNodig)," +
  "alles:Object.keys(d).length}));process.exit(0)})()";
const lees = map => inProces({ RTG_DATA_DIR: map },
  "const o=require('./server/db');(async()=>{await o.load();const d=o.db.data;" +
  "console.log(JSON.stringify({notities:d.proefNotities||null,rustig:d.rustigeBak||null}));process.exit(0)})()");

test('een kale save in een duurzame bundel serialiseert de rustige rest niet, en staat toch op schijf', () => {
  const map = verseMap();
  const uit = inProces({ RTG_DATA_DIR: map, RTG_SQLITE_VOLLEDIG_MS: '0' },
    proef('d.proefNotities.n=1;o.save();'));
  assert.equal(uit.opgelopen, true, 'de commit is bevestigd');
  assert.ok(uit.inCommit.includes('proefNotities'));
  assert.ok(!uit.inCommit.includes('rustigeBak'),
    'een collectie die niet bewoog hoort niet opnieuw geserialiseerd: ' + uit.inCommit.join(','));
  for (const k of uit.geld) assert.ok(uit.inCommit.includes(k), 'geldcollectie ' + k + ' is niet exact nagekeken');
  assert.ok(uit.inCommit.length < uit.alles, 'het is geen ronde over de hele wereld meer');
  assert.deepEqual(lees(map), { notities: { n: 1 }, rustig: { a: 1 } });
});

test('wat het verzoek vóór de bundel muteerde, staat in dezelfde duurzame commit', () => {
  const map = verseMap();
  const uit = inProces({ RTG_DATA_DIR: map, RTG_SQLITE_VOLLEDIG_MS: '0' },
    proef('d.proefNotities.n=1;o.save();').replace('const voor=', 'd.rustigeBak.a=2;const voor='));
  assert.ok(uit.inCommit.includes('rustigeBak'), 'de tracker wees hem aan, dus hij hoort erin');
  assert.deepEqual(lees(map), { notities: { n: 1 }, rustig: { a: 2 } });
});

test('een collectie die in de bundel verdwijnt, gaat via de volledige ronde en is daarna ook echt weg', () => {
  const map = verseMap();
  const uit = inProces({ RTG_DATA_DIR: map, RTG_SQLITE_VOLLEDIG_MS: '0' },
    proef('delete d.rustigeBak;d.proefNotities.n=2;o.save();'));
  assert.equal(uit.opgelopen, true);
  assert.ok(uit.inCommit.length >= uit.alles, 'de volledige ronde kijkt elke collectie na');
  assert.deepEqual(lees(map), { notities: { n: 2 }, rustig: null });
});

test('na de gerichte commit komt de volledige naronde alsnog', () => {
  const uit = inProces({ RTG_DATA_DIR: verseMap(), RTG_SQLITE_VOLLEDIG_MS: '60' },
    /* Peilen tot de naronde de rustige collectie heeft bekeken, niet een vaste
       tijd slapen: een slaapje is op een trage machine te kort en op een snelle
       te lang (KLOKWACHT.json). Loopt de grens af, dan zegt de bewering
       hieronder wat er wel voorbijkwam. */
    proef('d.proefNotities.n=1;o.save();',
      "await require('./test/helper').wachtOpWaarde(()=>gezien.slice(inCommit.length).includes('rustigeBak')," +
      "{ms:10000,wat:'de volledige naronde'}).catch(()=>{});"));
  assert.ok(!uit.inCommit.includes('rustigeBak'));
  assert.ok(uit.daarna.includes('rustigeBak'),
    'de naronde hoort ook te bekijken wat de tracker niet aanwees: ' + uit.daarna.join(','));
});
