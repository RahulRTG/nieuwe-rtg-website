/* DE EFFECTMETER: heeft dit verzoek werkelijk iets aangeraakt?

   De staatmeter (server/staatlog.js) kijkt naar de collecties in de database en
   ziet daarom een mail niet, een sms niet en een schrijfactie buiten die
   collecties evenmin. Op die blinde vlek zijn 1.194 routes blijven staan als
   LEGACY: "verandert niets" was er een gevolgtrekking uit AFWEZIG bewijs.

   Deze meter telt drie choke points (opslag, mail, sms) en NOEMT wat hij niet
   telt. Dat laatste is hier het zwaarst getoetst: een meter die zwijgt over zijn
   eigen gaten, is precies de geruststelling die het contractregister verbiedt.

   Draai los: node --test test/effectmeter.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const meter = require('../server/effectmeter');

test('uit betekent: geen KOPPEN. De tellers tellen altijd', () => {
  /* OOK DEZE TOETS IS OP 13 SEPTEMBER 2026 VAN BETEKENIS VERANDERD. Hij zei "zonder vlag
     is er geen context en dus geen stand", en die boodschap is niet meer waar: sinds
     server/effectbon.js de observatie altijd nodig heeft, telt deze meter altijd. Alleen
     de KOPPEN en de zware opslagmeter hangen nog aan RTG_STAATLOG.

     De oude assertie slaagde daarna nog steeds, maar om de verkeerde reden -- hij keek
     BUITEN de callback, waar er inderdaad geen context is, en bewees dus niets over de
     vlag. Een toets die slaagt om een andere reden dan zijn boodschap zegt, is erger dan
     een die zakt. */
  meter.begin('');
  assert.equal(meter.aan, false);
  meter.perVerzoek(() => {
    meter.tel('opslag');
    assert.equal(meter.stand(), 'opslag=1', 'zonder vlag hoort hij WEL te tellen');
  });
  assert.equal(meter.stand(), '', 'buiten een verzoek is er geen context en dus geen stand');
  /* En de vlag bepaalt nog steeds of hij in de keten hangt: geen koppen zonder vlag. */
  let gebruikt = 0;
  assert.equal(meter.haak({ use: () => { gebruikt++; } }), false);
  assert.equal(gebruikt, 0);
});

test('aan met de vlag van de staatmeter, en met geen andere', () => {
  assert.equal(meter.begin('1'), true);
  assert.equal(meter.begin('2'), true, 'stand 2 van de staatmeter zet hem ook aan');
  assert.equal(meter.begin('ja'), false, 'een willekeurige waarde is geen 1');
  assert.equal(meter.begin(undefined), false);
});

test('tellen binnen een verzoek, en de stand als korte tekst', () => {
  meter.begin('1');
  meter.perVerzoek(() => {
    meter.tel('opslag');
    meter.tel('opslag');
    meter.tel('mail');
    assert.equal(meter.stand(), 'opslag=2,mail=1');
  });
  meter.begin('');
});

test('geen spoor heet `geen` en niet leeg -- dat verschil is het hele punt', () => {
  meter.begin('1');
  meter.perVerzoek(() => {
    assert.equal(meter.stand(), 'geen', 'binnen een verzoek waar niets gebeurde: gemeten nul');
  });
  assert.equal(meter.stand(), '', 'buiten een verzoek: niet gemeten, en dat is iets anders');
  meter.begin('');
});

test('tellers zijn per verzoek en lekken niet naar elkaar', () => {
  /* DEZE TOETS IS OP 13 SEPTEMBER 2026 VAN BETEKENIS VERANDERD, en dat hoort hier te
     staan in plaats van stil te gebeuren.

     Hij eiste eerst dat een GENEST perVerzoek op nul begint. Die eis was een proxy voor
     wat er werkelijk moet gelden -- twee VERZOEKEN mogen niet in elkaar lekken -- en die
     proxy bleek verkeerd zodra er een tweede lezer kwam: nesten betekent in de echte
     keten niet twee verzoeken maar twee MIDDLEWARES op hetzelfde verzoek
     (server/effectbon.js hangt zijn schil om die van de effectmeter). Met een verse
     teller in de binnenste schil schreef tel() daarin en zag de buitenste nul -- de bon
     zou dan melden dat er geen mail uitging. Twee lezers van dezelfde waarheid met
     verschillende getallen.

     Wat er dus WEL wordt afgedwongen: twee losse verzoeken zijn onafhankelijk, en een
     geneste schil HERGEBRUIKT de teller van het verzoek waarin hij staat. */
  meter.begin('1');

  /* 1. twee LOSSE verzoeken lekken niet in elkaar -- de echte eis. */
  meter.perVerzoek(() => { meter.tel('opslag'); assert.equal(meter.stand(), 'opslag=1'); });
  meter.perVerzoek(() => { assert.equal(meter.stand(), 'geen', 'een vers verzoek begint op nul'); });

  /* 2. een GENESTE schil is dezelfde teller, en telt dus door. */
  meter.perVerzoek(() => {
    meter.tel('opslag');
    meter.perVerzoek((binnen) => {
      assert.equal(meter.stand(), 'opslag=1', 'een geneste schil hoort de teller te hergebruiken');
      assert.equal(binnen.opslag, 1, 'en hem ook mee te geven');
      meter.tel('mail');
    });
    assert.equal(meter.stand(), 'opslag=1,mail=1', 'wat de binnenste telde, ziet de buitenste');
  });
  meter.begin('');
});

test('buiten een verzoek telt niets -- achtergrondwerk hoort bij niemand', () => {
  meter.begin('1');
  meter.tel('opslag');           // mag niet gooien, mag niets doen
  meter.perVerzoek(() => { assert.equal(meter.stand(), 'geen'); });
  meter.begin('');
});

test('een onbekende soort wordt genegeerd en maakt geen veld bij', () => {
  meter.begin('1');
  meter.perVerzoek(() => {
    meter.tel('bestand');        // staat met naam in NIET_GEMETEN
    meter.tel('verzonnen');
    assert.equal(meter.stand(), 'geen', 'wat niet gemeten wordt, komt niet als nul in de stand');
  });
  meter.begin('');
});

test('wat hij niet meet, staat met naam in de module', () => {
  assert.deepEqual(meter.SOORTEN, ['opslag', 'mail', 'sms']);
  assert.deepEqual(meter.NIET_GEMETEN, ['bestand', 'externe-aanroep']);
  for (const s of meter.NIET_GEMETEN)
    assert.ok(!meter.SOORTEN.includes(s), s + ' kan niet tegelijk gemeten en ongemeten zijn');
});

test('de haak doet niets zonder de vlag', () => {
  meter.begin('');
  let gebruikt = 0;
  assert.equal(meter.haak({ use: () => { gebruikt++; } }), false);
  assert.equal(gebruikt, 0, 'uit betekent: geen middleware in de keten');
});

test('de haak zet beide koppen op het antwoord, en hangt aan res.end', () => {
  /* MUTATIEPROEF: hang hem terug aan res.json en deze toets zakt. res.end is de
     ENE uitgang: res.json en res.send lopen er allebei doorheen (zie
     server/web/verrijk.js). Aan res.json droegen 282 routes die met 200
     antwoordden geen kop -- gemeten, en dat is precies het soort stilte waar
     deze meter voor bestaat. */
  meter.begin('1');
  let mw = null;
  meter.haak({ use: (f) => { mw = f; } });
  const koppen = {};
  const res = { headersSent: false, setHeader: (k, v) => { koppen[k] = v; }, end: () => 'antwoord' };
  mw({}, res, () => { meter.tel('sms'); });
  assert.equal(res.end(), 'antwoord', 'de wikkel geeft het echte antwoord door');
  assert.equal(koppen['X-RTG-Effect'], 'sms=1');
  assert.equal(koppen['X-RTG-Effect-Niet-Gemeten'], 'bestand,externe-aanroep');
  meter.begin('');
});

/* HET EIGEN SPOOR VAN HET HUIS STAAT IN EEN EIGEN VAK (17 december 2026).

   Sinds oktober legt opzet/kritiekspoor.js voor elke kritieke handeling een
   auditregel en een save() vast. Die twee telden als `opslag`, en dan meet de
   proef een route die alleen een afschrift opvraagt als schrijver: 61 leesroutes
   verloren zo hun gemeten lezerschap, en de leesset van de isolatielaag leest dat
   register op de draaiende server: een lid in de beschermstand had zijn eigen
   afschrift niet meer kunnen opvragen (het verhaal `geld-lezen`). Ook de nameting
   (kern/stuur/gevolgcontract/nameting.js) verloor op elk geldpad haar scherpste
   signaal, want `schreefOpslag` stond daar altijd aan.

   DE TWEEDE VAN DEZELFDE SOORT is het bezitsbewijs: op dezelfde paden legt de deur
   de jti van elk bewijs vast tegen herhaling (bedraad in opzet/identiteitsdiensten.js).
   De herhaalproef noemt dat al sinds 11 oktober "de boekhouding van de deur over
   het verzoek zelf" en ijkt de collectie eruit; de meter deed dat niet.

   WAT ER NU GEBEURT. Het spoor van het resultaat (lib/handelingsspoor.js op
   'finish') draait al los van het verzoek en telde dus nooit mee; het spoor vooraf
   krijgt dezelfde behandeling, met een verschil: het verdwijnt niet maar staat in
   een EIGEN vak, `huisspoor`. `opslag` zegt weer wat de route zelf liet schrijven.

   MUTATIES die zijn gedraaid:
   - in tel() de omleiding naar `huisspoor` weghalen      -> de eerste twee
     toetsen ZAKKEN.
   - alsHuisspoor() de teller van het verzoek laten kwijtraken (winkel.run met
     een leeg object)                                      -> de eerste twee
     toetsen ZAKKEN; de mail telt dan nergens meer.
   - een derde aanroeper van alsHuisspoor() toevoegen      -> de derde toets ZAKT. */
test('het spoor van het huis telt in een eigen vak en niet als opslag van de route', () => {
  meter.begin('1');
  meter.perVerzoek((teller) => {
    meter.alsHuisspoor(() => {
      meter.tel('opslag');
      meter.tel('opslag');
      meter.tel('mail');           // een bericht is nooit spoor: dat telt gewoon door
      assert.equal(meter.huidig(), teller, 'binnen het spoor is de teller nog steeds die van het verzoek');
      meter.perVerzoek((binnen) => assert.equal(binnen, teller, 'en een geneste schil krijgt geen tweede teller'));
      assert.equal(meter.wijziging({ collectie: 'proefcollectie' }), true, 'een bewogen collectie blijft bij het verzoek staan');
    });
    assert.equal(teller.huisspoor, 2, 'de twee schrijfacties van het spoor staan in hun eigen vak');
    assert.equal(teller.opslag, 0, 'en niet bij wat de route zelf schreef');
    assert.equal(meter.stand(), 'mail=1', 'de stand noemt het spoor niet: die gaat over de route');
    assert.ok(teller.collecties.has('proefcollectie'));
    meter.tel('opslag');           // wat de route daarna zelf doet, telt als altijd
    assert.equal(meter.stand(), 'opslag=1,mail=1');
    assert.equal(teller.huisspoor, 2);
  });
  meter.begin('');
});

test('het vak van het huisspoor is niet van buiten te vullen, en buiten een verzoek doet de deur niets', () => {
  meter.begin('1');
  meter.perVerzoek((teller) => {
    meter.tel('huisspoor');        // geen soort die een aanroeper kan noemen
    assert.equal(teller.huisspoor, 0);
    assert.equal(meter.stand(), 'geen');
    /* Genest blijft het een en hetzelfde vak: geen spoor in een spoor. */
    meter.alsHuisspoor(() => meter.alsHuisspoor(() => meter.tel('opslag')));
    assert.equal(teller.huisspoor, 1);
    assert.equal(teller.opslag, 0);
  });
  let liep = false;
  assert.equal(meter.alsHuisspoor(() => { liep = true; meter.tel('opslag'); return 'uitkomst'; }), 'uitkomst');
  assert.ok(liep, 'zonder verzoek loopt de functie gewoon, en er wordt niets geteld');
  meter.begin('');
});

test('er lopen precies twee aanroepers door de deur van het huisspoor', () => {
  /* Deze deur haalt schrijfacties uit de telling van de route. Dat mag voor wat
     het huis VOOR de handler over het verzoek zelf bijhoudt -- de auditregel
     `toegestaan` en de jti van het bezitsbewijs -- en voor niets anders: een
     handler die hem gebruikt, meet zichzelf schoon. Wie hier een plek bijzet,
     legt dus eerst uit waarom dat boekhouding van de deur is en geen werk. */
  const fs = require('fs'), path = require('path');
  const wortel = path.join(__dirname, '..', 'server');
  const gevonden = [];
  (function loop(map) {
    for (const naam of fs.readdirSync(map, { withFileTypes: true })) {
      const vol = path.join(map, naam.name);
      if (naam.isDirectory()) { if (naam.name !== 'node_modules' && naam.name !== 'data') loop(vol); continue; }
      if (!naam.name.endsWith('.js')) continue;
      /* De meter zelf telt niet mee: daar staat de deur, en de uitleg erbij. */
      if (vol === path.join(wortel, 'effectmeter.js')) continue;
      if (/\balsHuisspoor\(/.test(fs.readFileSync(vol, 'utf8')))
        gevonden.push(path.relative(path.join(__dirname, '..'), vol));
    }
  })(wortel);
  assert.deepEqual(gevonden.sort(), ['server/opzet/identiteitsdiensten.js', 'server/opzet/kritiekspoor.js']);
});

test('de drie choke points roepen hem werkelijk aan', () => {
  /* MUTATIEPROEF: haal effectmeter.tel uit een van deze drie bestanden en deze
     toets zakt. Zonder deze toets is de meter een module die niemand aanroept. */
  const fs = require('fs');
  const plekken = {
    'server/db/index.js': "effectmeter.tel('opslag')",
    'server/mail.js': "require('./effectmeter').tel('mail')",
    'server/mail-lokaal.js': "require('./effectmeter').tel('sms')",
  };
  for (const [pad, regel] of Object.entries(plekken))
    assert.ok(fs.readFileSync(require('path').join(__dirname, '..', pad), 'utf8').includes(regel),
      pad + ' telt niet meer mee in de effectmeter');
});

test('de body-lezer houdt de async-context vast (over een echte socket)', async () => {
  /* DE OORZAAK ONDER DEZE METER, en de reden dat hij eerst `geen` meldde op een
     verzoek dat een heel account aanmaakte.

     Een luisteraar op een EventEmitter draait in de context van wie EMIT. De
     'end' van het verzoeklichaam komt uit de HTTP-parser, dus alles NA
     express.json() liep buiten elke async-context die de keten ervoor opende --
     niet alleen deze meter, ook de kostendrager van kern/kosten/haak.js.

     DIT MOET OVER EEN ECHTE SOCKET. Een nagebootste EventEmitter die zijn 'end'
     zelf uitzendt binnen de context, verliest niets: die toets slaagde ook
     zonder de reparatie en bewees dus niets. De parser is precies het stuk dat
     je niet kunt naspelen.

     MUTATIEPROEF: vervang AsyncResource.bind in server/web/body.js door de kale
     terugroep en deze toets zakt -- met precies het symptoom uit de praktijk. */
  const { AsyncLocalStorage } = require('async_hooks');
  const http = require('http');
  const web = require('../server/web');
  const als = new AsyncLocalStorage();

  const app = web();
  app.use((req, res, next) => als.run('de context', next));
  app.use(web.json());
  app.post('/proef', (req, res) => res.json({ binnen: als.getStore() || null, body: req.body }));

  const server = http.createServer(app);
  await new Promise(k => server.listen(0, k));
  const poort = server.address().port;
  try {
    const antwoord = await new Promise((klaar, stuk) => {
      const r = http.request({ port: poort, path: '/proef', method: 'POST',
        headers: { 'content-type': 'application/json' } }, (res) => {
        let t = ''; res.on('data', c => { t += c; }); res.on('end', () => klaar(JSON.parse(t)));
      });
      r.on('error', stuk);
      r.end('{"a":1}');
    });
    assert.deepEqual(antwoord.body, { a: 1 }, 'de body wordt gewoon gelezen');
    assert.equal(antwoord.binnen, 'de context',
      'na de body-lezer draait de route nog in de context die de keten ervoor opende');
  } finally { server.close(); }
});
