/* ============================================================================
   WAT EEN GOKKER MET DE SLEUTELWOORDEN KAN -- regressie voor N24 uit de V1-audit.

   DE FOUT, twee helften van hetzelfde gat. Na de eerste twee woorden zei Rahul
   het tweede terug, maar alleen als ze allebei klopten: een bevestiging voordat
   iemand het derde woord kende. En het slot telde alleen een misser op dat derde
   woord. Wie na de opening ophing, gokte dus onbeperkt en gratis op twee van de
   vier woorden, en kreeg te horen wanneer hij goed zat.

   DE FIX (server/kern/sleutelwoorden-uitdaging.js): na de opening komt altijd
   hetzelfde antwoord, en de opening zelf telt op het gedeelde slot, een keer per
   uitdaging en voordat er gerekend wordt. Een onbekende naam krijgt hetzelfde
   antwoord, hetzelfde rekenwerk en hetzelfde slot.

   Alles hier draait op de echte modules, het echte slot en echte scrypt.
   Draai los: node --test test/sleutelwoorden-aanval.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { WOORDEN, maakProef, telScrypt } = require('./lib/sleutelwoorden-proef');
const { MAX_TOKENS } = require('../server/kern/sleutelwoorden');
const { maakAanmeldgesprek } = require('../server/kern/aanmeldgesprek');

const LISA = 'lisa@x.nl', SPOOK = 'spook@x.nl', KAAL = 'kaal@x.nl';
const USERS = { [LISA]: { id: 1 }, lisa: { id: 1 }, [KAAL]: { id: 2 } };   // 2 heeft geen sleutelwoorden
const POGINGEN = 5;                                         // server/pinslot.js

async function metLisa(opties) {
  const p = maakProef({ users: USERS, ...opties });
  assert.equal((await p.sw.swZet(1, WOORDEN)).ok, true);
  return p;
}
const goedeOpening = (s) => WOORDEN[s.posA] + ' en ' + WOORDEN[s.posB];
const FOUT = 'tulpen en narcis';

test('alleen openingsbeurten: na vijf is het dicht, en afhaken helpt niet', async () => {
  const { sw } = await metLisa();
  let gewogen = 0;
  for (let i = 0; i < 20; i++) {
    const s = sw.swStart(LISA);
    if (s.error) { assert.equal(s.status, 429); break; }
    assert.equal((await sw.swZeg(s.id, FOUT)).stap, 'sluit');   // en dan ophangen
    gewogen++;
  }
  assert.equal(gewogen, POGINGEN, 'een gokker krijgt vijf openingen en geen meer');
  assert.equal(sw.swStart('lisa').status, 429, 'ook niet onder de gebruikersnaam van hetzelfde account');
});

test('klaargezette uitdagingen en een golf tegelijk komen niet langs het slot', async () => {
  const { sw } = await metLisa();
  const klaar = Array.from({ length: 12 }, () => sw.swStart(LISA));
  assert.ok(klaar.every(s => s.id), 'een uitdaging starten kost nog niets');
  const { uit, aantal } = await telScrypt(() => Promise.all(klaar.map(s => sw.swZeg(s.id, FOUT))));
  assert.equal(uit.filter(r => r.stap === 'sluit').length, POGINGEN, 'van twaalf tegelijk worden er vijf gewogen');
  assert.equal(uit.filter(r => r.status === 429).length, 12 - POGINGEN, 'de rest is dicht');
  assert.equal(aantal, POGINGEN * 2 * 2, 'en voor de geweigerde wordt niets gerekend');
});

test('na de straftijd zijn het er weer vijf per minuut, niet meer', async (t) => {
  const { sw } = await metLisa();
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 1, 12) });
  let gewogen = 0;
  for (let minuut = 0; minuut < 3; minuut++) {
    for (let i = 0; i < 8; i++) {
      const s = sw.swStart(LISA);
      if (s.error) break;
      await sw.swZeg(s.id, FOUT); gewogen++;
    }
    t.mock.timers.tick(60001);
  }
  assert.equal(gewogen, 3 * POGINGEN, 'vijf pogingen per minuut op een account is de grens');
});

test('het slot verklapt niet of een van de openingen goed was', async () => {
  const beeld = async (goede) => {
    const { sw, meldingen } = await metLisa();
    for (let i = 0; i < POGINGEN; i++) {
      const s = sw.swStart(LISA);
      assert.ok(s.id, 'opening ' + (i + 1) + ' mag nog');
      await sw.swZeg(s.id, i === goede ? goedeOpening(s) : FOUT);
    }
    const na = sw.swStart(LISA);
    return { status: na.status, error: na.error, meldingen: meldingen.length };
  };
  const alleFout = await beeld(-1);
  assert.equal(alleFout.status, 429);
  assert.deepEqual(await beeld(2), alleFout, 'met een goede opening ertussen gaat het slot op hetzelfde moment dicht');
});

test('een lid dat zich vergist wordt niet buitengesloten', async () => {
  const { sw, slot } = await metLisa();
  const inlog = async () => {
    const s = sw.swStart(LISA);
    assert.ok(s.id, 'het lid mag beginnen');
    const o = await sw.swZeg(s.id, goedeOpening(s));
    return sw.swZeg(s.id, WOORDEN[o.posSluit]);
  };
  const s = sw.swStart(LISA);
  await sw.swZeg(s.id, FOUT);
  assert.equal((await sw.swZeg(s.id, 'violen')).status, 401);
  assert.equal((await inlog()).ok, true, 'een vergissing en daarna gewoon binnen');
  assert.equal(slot.map.size, 0, 'en de teller staat weer op nul');
  for (let i = 0; i < POGINGEN - 1; i++) await sw.swZeg(sw.swStart(LISA).id, FOUT);
  assert.equal((await inlog()).ok, true, 'ook wie pas de vijfde keer raak typt komt binnen, en hoeft niet te wachten');
  assert.ok(sw.swStart(LISA).id);
});

/* DE VIER GEVALLEN DIE VAN BUITEN NIET UIT ELKAAR TE HOUDEN MOGEN ZIJN. */
const GEVALLEN = [
  ['twee goede woorden', LISA, true], ['twee foute woorden', LISA, false],
  ['een account zonder sleutelwoorden', KAAL, false], ['een onbekende naam (lokvink)', SPOOK, false]
];
const VUL = 'even rustig verder denken hoor vandaag'.split(' ').slice(0, MAX_TOKENS - 2);   // tot de langste zin die mag

test('na de opening is het antwoord hetzelfde: goed, fout, zonder woorden en lokvink', async () => {
  const { sw, slot } = await metLisa();
  for (const [naam, login, goed] of GEVALLEN) {
    slot.map.clear();
    const s = sw.swStart(login);
    assert.deepEqual(Object.keys(s).sort(), ['id', 'posA', 'posB'], naam + ': dezelfde vraag');
    assert.match(s.id, /^sw[0-9a-f]{18}$/);
    const { posSluit, ...rest } = await sw.swZeg(s.id, goed ? goedeOpening(s) : FOUT);
    assert.deepEqual(rest, { stap: 'sluit' }, naam + ': en verder zegt het antwoord niets');
    assert.ok([0, 1, 2, 3].includes(posSluit) && posSluit !== s.posA && posSluit !== s.posB);
    // en ook na een fout slotwoord is er geen verschil tussen "twee goed" en "niets goed"
    assert.deepEqual(await sw.swZeg(s.id, 'violen'), { status: 401, error: 'Dat klopte net niet helemaal.' }, naam);
  }
});

test('ook in het gesprek: Rahul zegt in alle vier de gevallen dezelfde zin', async () => {
  const { sw, slot } = await metLisa();
  const { intakeStart, intakeZeg } = maakAanmeldgesprek({ db: { data: {} }, schoon: (t, n) => String(t).trim().slice(0, n),
    leeftijdVan: () => 30, swStart: sw.swStart, swZeg: sw.swZeg });
  const ORD = ['eerste', 'tweede', 'derde', 'vierde'];
  const zinnen = new Set();
  for (const [naam, login, goed] of GEVALLEN) {
    slot.map.clear();
    const { id } = intakeStart();
    await intakeZeg(id, 'inloggen'); await intakeZeg(id, login);
    const vraag = (await intakeZeg(id, 'met mijn sleutelwoorden')).tekst;
    const pos = [...vraag.matchAll(/eerste|tweede|derde|vierde/g)].map(m => ORD.indexOf(m[0]));
    assert.equal(pos.length, 2, vraag);
    const r = await intakeZeg(id, goed ? WOORDEN[pos[0]] + ' en ' + WOORDEN[pos[1]] : FOUT);
    for (const w of WOORDEN) assert.ok(!r.tekst.includes(w), naam + ': er komt geen woord terug');
    zinnen.add(JSON.stringify({ ...r, tekst: r.tekst.replace(/eerste|tweede|derde|vierde/, '#') }));
  }
  assert.equal(zinnen.size, 1, 'een zin voor alle gevallen: ' + [...zinnen].join(' | '));
});

test('een lokvink kost precies hetzelfde aantal hashes, met dezelfde kosten', async () => {
  const { sw, slot } = await metLisa();
  const metingen = [];
  for (const [naam, login, goed] of GEVALLEN) {
    slot.map.clear();
    const s = sw.swStart(login);
    const zin = (goed ? [WOORDEN[s.posA], WOORDEN[s.posB]] : ['tulpen', 'narcis']).concat(VUL);
    assert.equal(zin.length, MAX_TOKENS, 'de duurste zin die mag');
    const open = await telScrypt(() => sw.swZeg(s.id, zin.join(' ')));
    const slotwoord = goed ? WOORDEN[open.uit.posSluit] : 'violen';
    const sluit = await telScrypt(() => sw.swZeg(s.id, [slotwoord].concat(VUL).join(' ')));
    metingen.push([naam, open.reeks, sluit.reeks]);
  }
  for (const m of metingen) assert.deepEqual(m.slice(1), metingen[0].slice(1), m[0] + ' rekent evenveel als ' + metingen[0][0]);
  assert.equal(metingen[0][1].length, 2 * MAX_TOKENS, 'elk woord in de zin wordt op beide posities gewogen, ook na een treffer');
  assert.equal(metingen[0][2].length, 1 + VUL.length);
});

test('een onbekende naam loopt tegen hetzelfde slot, en het bord leest zijn adres niet', async () => {
  const { sw, meldingen, slot } = await metLisa();
  let gewogen = 0, dicht = null;
  for (const spelling of [SPOOK, ' SPOOK@x.nl', SPOOK, 'Spook@X.nl ', SPOOK, SPOOK]) {
    const s = sw.swStart(spelling);
    if (s.error) { dicht = s; break; }
    await sw.swZeg(s.id, FOUT); gewogen++;
  }
  assert.equal(gewogen, POGINGEN, 'ook hier vijf, in elke spelling van dezelfde naam');
  for (let i = 0; i < POGINGEN; i++) await sw.swZeg(sw.swStart(LISA).id, FOUT);
  assert.deepEqual(sw.swStart(LISA), dicht, 'en het geweigerde lid krijgt precies hetzelfde antwoord');
  assert.equal(meldingen.length, 2, 'het bord hoort van allebei');
  assert.doesNotMatch(JSON.stringify([meldingen, [...slot.map.keys()]]), /spook/i, 'maar niet welk adres er is ingetikt');
});

test('op een geopende uitdaging past een slotwoord, ook als er vijf tegelijk komen', async () => {
  const { sw } = await metLisa();
  const s = sw.swStart(LISA);
  const o = await sw.swZeg(s.id, goedeOpening(s));
  const gok = ['violen', 'rozen', WOORDEN[o.posSluit], 'lelies', 'papaver'];
  const uit = await Promise.all(gok.map(w => sw.swZeg(s.id, w)));
  assert.deepEqual(uit.map(r => r.status), [401, 410, 410, 410, 410], 'de eerste telt; het goede woord in de golf erachter niet');
});

test('een dubbele tik weegt en telt een keer; een te lange zin geen enkele', async () => {
  const { sw, slot } = await metLisa();
  const s = sw.swStart(LISA);
  const lang = 'dit wordt een heel verhaal met ' + goedeOpening(s) + ' erin';
  const l = await telScrypt(() => sw.swZeg(s.id, lang));
  assert.equal(l.uit.nogmaals, true); assert.match(l.uit.error, /korte zin/);
  assert.equal(l.aantal, 0); assert.equal(slot.map.size, 0, 'er is niets gewogen en niets geteld');
  const { uit, aantal } = await telScrypt(() => Promise.all([sw.swZeg(s.id, goedeOpening(s)), sw.swZeg(s.id, goedeOpening(s))]));
  assert.equal(uit[0].stap, 'sluit'); assert.equal(uit[1].nogmaals, true);
  assert.equal(aantal, 4); assert.equal([...slot.map.values()][0].n, 1);
  assert.equal((await sw.swZeg(s.id, WOORDEN[uit[0].posSluit])).ok, true, 'en het gesprek gaat gewoon door');
});

test('de loting hangt niet aan Math.random', (t) => {
  t.mock.method(Math, 'random', () => 0);
  const { sw } = maakProef({ users: USERS });
  const paren = new Set();
  for (let i = 0; i < 200; i++) { const s = sw.swStart('n' + i); paren.add(s.posA + ':' + s.posB); }
  assert.equal(paren.size, 12, 'alle twaalf opstellingen van de opening komen voor');
});
