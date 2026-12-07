/* DE GEDEELDE REKENKERN VAN DE VIER ONTWERPBANKEN.

   hash, kies en palet stonden byte voor byte gelijk in kern/architect/bank.js,
   kern/atelier/bank.js, kern/hardwarelab/bank.js en kern/studio/bank.js. Ze
   wonen nu in kern/ontwerpbank.js. Twee dingen moeten daarbij waar blijven, en
   ze trekken tegengesteld:

     SAMENVOEGEN WAT ECHT HETZELFDE IS. De vier bleven niet toevallig gelijk --
     ze waren gekopieerd, en een kopie loopt uiteen zodra iemand er een van
     aanraakt. Toets 4 pint de uitkomst vast, zodat "even iets aanpassen" in de
     rekenkern zichtbaar wordt in plaats van stil vier domeinen te verschuiven.

     NIET SAMENVOEGEN WAT ALLEEN ZO HEET. De vier PALETTEN zijn verschillend --
     zestien tinten per domein, waarvan er twee door alle vier gedeeld worden.
     Toets 3 zakt zodra iemand ze alsnog samentrekt. Dat is de fout die
     PLATFORM.md met Cercle en Entourage al een keer heeft voorkomen, en die
     DEVELOPERCLOUD.md par. 2 bij `Asset` opnieuw vond.

   Draai los: node --test test/ontwerpbank.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../server/kern/ontwerpbank');

const BANKEN = {
  architect: require('../server/kern/architect/bank'),
  atelier: require('../server/kern/atelier/bank'),
  hardwarelab: require('../server/kern/hardwarelab/bank'),
  studio: require('../server/kern/studio/bank')
};

test('collecties delen de bewerking maar nooit opslag, IDs of fouttaal', () => {
  const crypto = require('node:crypto');
  const db = { data: {} }; let saves = 0;
  const deps = { db, crypto, save: () => { saves++; } };
  const domeinen = [
    [require('../server/kern/architect').maakArchitect(deps).architect, 'project', 'arc'],
    [require('../server/kern/atelier').maakAtelier(deps).atelier, 'collectie', 'atl'],
    [require('../server/kern/hardwarelab').maakHardwarelab(deps).hardware, 'serie', 'hw'],
    [require('../server/kern/studio').maakStudio(deps).studio, 'programma', 'stu']
  ];
  for (const [d] of domeinen) d.overzicht();
  saves = 0;
  for (const [d, woord, prefix] of domeinen) {
    for (const invoer of [undefined, null, {}, { naam: '   ' }]) {
      const r = d.collectieMaak(invoer);
      assert.equal(r.status, 400);
      assert.ok(r.error.includes(woord));
    }
    const r = d.collectieMaak({ naam: '  ' + woord + '  ', seizoen: 's'.repeat(60), huis: 'h'.repeat(100) });
    assert.equal(r.ok, true);
    assert.equal(r.collectie.naam, woord);
    assert.ok(r.collectie.id.startsWith(prefix), r.collectie.id);
    assert.equal(r.collectie.seizoen.length, 40);
    assert.equal(r.collectie.huis.length, 80);
    assert.ok(Number.isFinite(Date.parse(r.collectie.at)));
  }
  assert.equal(saves, 4, 'geen opslag bij geweigerde invoer');
  for (const [d, woord] of domeinen) {
    const cols = d.overzicht().collecties;
    assert.equal(cols.length, 1);
    assert.equal(cols[0].naam, woord, 'geen collectie uit een ander bureau');
    const r = d.collectieMaak({ naam: 'n'.repeat(100) });
    assert.equal(r.collectie.naam.length, 80);
    assert.equal(r.collectie.seizoen, null);
    assert.equal(r.collectie.huis, null);
  }
});

test('1. hash is deterministisch en hangt aan de tekst', () => {
  /* Vastgepind, niet herberekend: als iemand FNV-1a vervangt door iets anders,
     verandert elk bestaand concept van elk lid. Dat mag, maar niet stil. */
  assert.equal(O.hash('proef|x|y'), 3847283328);
  assert.equal(O.hash(''), 2166136261);
  assert.equal(O.hash('a'), O.hash('a'), 'dezelfde tekst geeft hetzelfde getal');
  assert.notEqual(O.hash('a'), O.hash('b'), 'een andere tekst een ander getal');
  assert.equal(O.hash(42), O.hash('42'), 'niet-tekst wordt tekst');
  assert.ok(O.hash('willekeurig lang stuk tekst') >= 0, 'nooit negatief');
});

test('2. kies levert n verschillende leden, en nooit meer dan er zijn', () => {
  const arr = ['a', 'b', 'c', 'd', 'e'];
  const drie = O.kies(arr, 12345, 3);
  assert.equal(drie.length, 3);
  assert.equal(new Set(drie).size, 3, 'geen dubbelen');
  for (const x of drie) assert.ok(arr.includes(x), 'alleen leden uit de lijst');
  assert.equal(O.kies(arr, 12345, 99).length, arr.length, 'meer vragen dan er zijn, geeft alles');
  assert.deepEqual(O.kies(arr, 12345, 0), [], 'nul vragen geeft niets');
  assert.deepEqual(O.kies([], 1, 3), [], 'een lege lijst loopt niet vast');
  assert.deepEqual(O.kies(arr, 12345, 3), drie, 'dezelfde seed geeft dezelfde keuze');

  /* De tegenproef. Zonder deze regel blijft deze toets ook groen bij een kies()
     die altijd de eerste n teruggeeft, en dan meet hij opmaak in plaats van
     gedrag. */
  const andere = O.kies(arr, 777, 3);
  assert.notDeepEqual(andere, drie, 'een andere seed geeft een andere keuze');
});

test('3. het palet blijft van het domein', () => {
  /* De vier paletten zijn NIET samengevoegd, en dat is een besluit. Zakt deze
     toets, dan is er een gedeelde kleurenlijst gekomen en zijn architect,
     atelier, hardwarelab en studio hun eigen gezicht kwijt. */
  const seed = O.hash('zelfde opdracht');
  const eerste = {};
  for (const [naam, bank] of Object.entries(BANKEN)) {
    const p = bank.palet(seed, 3);
    assert.equal(p.length, 3, naam + ' levert drie kleuren');
    for (const k of p) {
      assert.ok(/^#[0-9A-Fa-f]{6}$/.test(k.hex), naam + ': ' + k.naam + ' heeft een hex');
      assert.equal(bank.PALET[k.naam], k.hex, naam + ': de hex komt uit het eigen palet');
    }
    eerste[naam] = p.map(k => k.naam).join(',');
  }
  const uniek = new Set(Object.values(eerste));
  assert.equal(uniek.size, 4, 'vier domeinen, vier verschillende uitkomsten: ' + JSON.stringify(eerste));

  /* En de paletten zelf delen bijna niets -- gemeten, niet aangenomen. */
  const namen = Object.values(BANKEN).map(b => new Set(Object.keys(b.PALET)));
  const gedeeld = [...namen[0]].filter(n => namen.every(s => s.has(n)));
  assert.ok(gedeeld.length <= 4,
    'de vier paletten delen hoogstens een handvol tinten, nu: ' + gedeeld.join(', '));
});

test('4. de vier banken rekenen door dezelfde kern', () => {
  /* Ze deden dat al -- byte voor byte dezelfde code, vier keer overgetypt. Nu
     is dat een afhankelijkheid in plaats van toeval. Deze toets pint dat vast
     op de functie zelf, niet op de kopie. */
  const seed = O.hash('gelijke rekensom');
  const arr = ['een', 'twee', 'drie', 'vier', 'vijf'];
  for (const [naam, bank] of Object.entries(BANKEN)) {
    assert.equal(bank.hash('proef|x|y'), O.hash('proef|x|y'), naam + ' deelt hash');
    assert.deepEqual(bank.kies(arr, seed, 3), O.kies(arr, seed, 3), naam + ' deelt kies');
    assert.deepEqual(bank.palet(seed, 2), O.paletUit(bank.PALET, seed, 2), naam + ' deelt palet');
  }
});

test('5. paletUit valt niet om op een leeg of ontbrekend palet', () => {
  assert.deepEqual(O.paletUit({}, 1, 3), []);
  assert.deepEqual(O.paletUit(null, 1, 3), []);
  assert.deepEqual(O.paletUit({ ivoor: '#F2EBDD' }, 1, 5), [{ naam: 'ivoor', hex: '#F2EBDD' }]);
});

test('gedeelde bewerking behoudt opslag, statussen en projectie van elk ontwerpdomein', () => {
  const crypto = require('node:crypto');
  const db = { data: {} }; let opgeslagen = 0;
  const deps = { db, crypto, save: () => { opgeslagen++; } };
  const domeinen = [
    require('../server/kern/architect').maakArchitect(deps).architect,
    require('../server/kern/hardwarelab').maakHardwarelab(deps).hardware,
    require('../server/kern/studio').maakStudio(deps).studio
  ];
  for (const d of domeinen) d.overzicht();
  opgeslagen = 0;
  const ids = domeinen.map((d, i) => {
    assert.equal(d.ontwerpMaak({ naam: ' ' }).status, 400);
    const r = d.ontwerpMaak({ naam: 'Ontwerp ' + i, brief: 'Eigen domein' });
    assert.equal(r.ok, true);
    assert.equal(d.ontwerpZet('ontbreekt', { naam: 'Nee' }).status, 404);
    const eigenStatus = d.STATUS.find(s => s !== r.ontwerp.status);
    const zet = d.ontwerpZet(r.ontwerp.id, { naam: 'Gewijzigd ' + i, status: eigenStatus, brief: 'x'.repeat(700) });
    assert.equal(zet.ontwerp.status, eigenStatus);
    assert.equal(zet.ontwerp.brief.length, 600);
    assert.equal(d.ontwerpZet(r.ontwerp.id, { status: 'niet-toegestaan' }).ontwerp.status, eigenStatus);
    return r.ontwerp.id;
  });
  for (let i = 0; i < domeinen.length; i++)
    assert.equal(domeinen[i].ontwerpZet(ids[(i + 1) % ids.length], { naam: 'Ander domein' }).status, 404);
  assert.equal(opgeslagen, 9, 'alleen drie echte schrijfacties per domein');
});
