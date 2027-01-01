/* Doelbinding: registers verwijzen naar bestaande gegevens; de matrix legt
   per doel de noodzakelijke categorieen vast. Een bronrecht vervangt nooit
   doeltoestemming en een toegestaan doel vervangt nooit bronautorisatie. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { DOELEN, GRONDEN, doelenVoor } = require('../server/kern/identiteit/doelen');
const { SOORTEN } = require('../server/kern/identiteit/gegevenssoorten');
const { maakDoelpoort } = require('../server/kern/identiteit/doelpoort');

const SOORT_IDS = new Set(SOORTEN.map(s => s.id));

const poort = (aan = []) => maakDoelpoort({
  naamdeling: { toegestaan: () => false },
  metier: { toegestaan: () => false },
  rtgid: { toegestaan: () => false },
  commercieel: { standVan: () => ({ soorten: ['aanbiedingen', 'onderzoek', 'partners']
    .map(id => ({ id, aan: aan.includes(id), kanalen: aan.includes(id) ? ['email'] : [] })) }) }
});

/* ---------------------------------------------------------------------------
   1. DE HANDHAVER: de twee registers wijzen naar elkaar en dat blijft kloppen.
   ------------------------------------------------------------------------- */
test('1. elk doel noemt gegevens die echt bestaan', () => {
  assert.ok(DOELEN.length >= 8, 'het register is niet leeg');
  for (const d of DOELEN) {
    assert.ok(GRONDEN[d.grond], d.id + ' heeft een onbekende grond: ' + d.grond);
    assert.ok(d.gegevens.length, d.id + ' raakt geen enkel gegeven; dan is het geen doel');
    for (const g of d.gegevens) {
      assert.ok(SOORT_IDS.has(g),
        d.id + ' noemt gegeven "' + g + '", en dat staat niet in gegevenssoorten.js');
    }
  }
});

test('1b. en elk gegeven heeft minstens een doel -- of het valt op', () => {
  /* Een gegeven zonder doel is niet per se fout, maar het is wel een gegeven
     waarvan niemand kan zeggen waarvoor RTG het heeft. Dat hoort op te vallen
     in plaats van stil te blijven staan. */
  const zonder = SOORTEN.filter(s => doelenVoor(s.id).length === 0).map(s => s.id);
  assert.deepEqual(zonder, [],
    'deze gegevens hebben geen enkel doel: ' + zonder.join(', ') + ' -- geef ze er een, of haal ze weg');
});

test('1c. een doel met toestemming wijst naar de bestaande post- of naamtoestemmingslaag', () => {
  const { SOORTEN: POST } = require('../server/kern/identiteit/commercieel');
  const ids = new Set(POST.map(p => p.id));
  for (const d of DOELEN.filter(x => GRONDEN[x.grond].weigerbaar)) {
    if (d.viaRtgid) { assert.equal(d.id, 'rtgid-naam'); assert.deepEqual(d.gegevens, ['naam']); continue; }
    if (d.viaMetier) { assert.equal(d.id, 'werkgever-naam'); assert.deepEqual(d.gegevens, ['naam']); continue; }
    if (d.viaNaam) { assert.equal(d.id, 'sociale-naam'); assert.deepEqual(d.gegevens, ['socialeNaam']); continue; }
    assert.ok(d.viaPost, d.id + ' is weigerbaar maar zegt niet waar die toestemming woont');
    assert.ok(ids.has(d.viaPost),
      d.id + ' wijst naar postsoort "' + d.viaPost + '", en die bestaat niet');
  }
});

/* ---------------------------------------------------------------------------
   2. DE GROND IS HET SCHARNIER.
   ------------------------------------------------------------------------- */
test('2. alleen toestemming is te weigeren, en die staat standaard uit', () => {
  const p = poort();
  for (const d of DOELEN) {
    const uit = p.beoordeel('lid-1', d.id, d.gegevens[0]);
    if (GRONDEN[d.grond].weigerbaar) {
      assert.equal(uit.uitkomst, 'geweigerd',
        d.id + ' staat aan zonder dat iemand ja zei; dat is een opt-out waar een opt-in hoort');
    } else {
      assert.equal(uit.uitkomst, 'toegestaan',
        d.id + ' wordt geweigerd terwijl het de uitvoering is van wat het lid zelf vroeg');
    }
  }
});

test('2b. en na toestemming gaat precies dat ene doel open', () => {
  const p = poort(['aanbiedingen']);
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'email').uitkomst, 'toegestaan');
  assert.equal(p.beoordeel('lid-1', 'meedenken', 'email').uitkomst, 'geweigerd',
    'ja tegen aanbiedingen is geen ja tegen enquetes');
  assert.equal(p.beoordeel('lid-1', 'partnerpost', 'email').uitkomst, 'geweigerd');
});

/* ---------------------------------------------------------------------------
   3. DE KERN VAN DOELBINDING: het gegeven bestaat, het doel bestaat, en toch
   mag het niet -- want dit doel is niet waarvoor dit gegeven er is.
   ------------------------------------------------------------------------- */
test('3. een gegeven dat niet bij het doel hoort, wordt geweigerd', () => {
  const p = poort();
  const uit = p.beoordeel('lid-1', 'inloggen', 'adres');
  assert.equal(uit.uitkomst, 'geweigerd', 'uw adres heeft niets met inloggen te maken');
  assert.match(uit.reden, /hoort niet bij dit doel/);
  assert.equal(p.beoordeel('lid-1', 'leveren', 'adres').uitkomst, 'toegestaan',
    'terwijl hetzelfde gegeven voor bezorgen juist wel mag');
});

test('3b. onbekend is geen synoniem van geweigerd', () => {
  /* CONTROLPLANE.md is hier expliciet: een storing hoort niet te klinken als
     een overtreding, en een fout van de aanroeper hoort niet te klinken als een
     beslissing over het lid. */
  const p = poort();
  assert.equal(p.beoordeel('lid-1', 'bestaat-niet', 'email').uitkomst, 'onbekend');
  const stuk = maakDoelpoort({ commercieel: { standVan: () => { throw new Error('stuk'); } } });
  assert.equal(stuk.beoordeel('lid-1', 'aanbiedingen', 'email').uitkomst, 'storing');
  const geen = maakDoelpoort({});
  assert.equal(geen.beoordeel('lid-1', 'aanbiedingen', 'email').uitkomst, 'storing');
});

/* ---------------------------------------------------------------------------
   4. DE SCHADUW VERLEENT GEEN BEVOEGDHEID -- en telt wel.
   ------------------------------------------------------------------------- */
test('4. schaduw telt het oordeel maar opent geen geweigerde verwerking', () => {
  const oud = process.env.RTG_DOELBINDING;
  process.env.RTG_DOELBINDING = 'schaduw';
  try {
    const p = poort();
    const r = p.mag('lid-1', 'inloggen', 'adres');
    assert.equal(r.uitkomst, 'geweigerd', 'het oordeel is wel geveld');
    assert.equal(r.mag, false, 'meten is geen toestemming');
    assert.equal(p.mag('lid-1', 'onbekend', 'email').mag, false);
    assert.equal(maakDoelpoort({}).mag('lid-1', 'aanbiedingen', 'email').mag, false);
    assert.equal(r.stand, 'schaduw');
    assert.equal(p.meter().tellers.geweigerd, 1, 'en het is geteld, anders valt er niets te beslissen');
  } finally { if (oud === undefined) delete process.env.RTG_DOELBINDING; else process.env.RTG_DOELBINDING = oud; }
});

test('4b. in de stand afdwingen houdt hij echt tegen', () => {
  const oud = process.env.RTG_DOELBINDING;
  process.env.RTG_DOELBINDING = 'afdwingen';
  try {
    const p = poort();
    assert.equal(p.mag('lid-1', 'inloggen', 'adres').mag, false, 'nu wordt het wel tegengehouden');
    assert.equal(p.mag('lid-1', 'leveren', 'adres').mag, true, 'en wat wel mag gaat gewoon door');
    const stuk = maakDoelpoort({ commercieel: { standVan: () => { throw new Error('stuk'); } } });
    assert.equal(stuk.mag('lid-1', 'aanbiedingen', 'email').mag, false);
    assert.equal(p.mag('lid-1', 'onbekend-doel', 'email').mag, false);
  } finally { if (oud === undefined) delete process.env.RTG_DOELBINDING; else process.env.RTG_DOELBINDING = oud; }
});

test('4c. een typefout in de stand opent de poort niet', () => {
  const oud = process.env.RTG_DOELBINDING;
  process.env.RTG_DOELBINDING = 'afdwingn';
  try {
    const p = poort();
    const s = p.standVan();
    assert.equal(s.stand, 'afdwingen');
    assert.match(s.reden, /onbekende waarde/);
    assert.equal(p.mag('lid-1', 'inloggen', 'adres').mag, false);
  } finally { if (oud === undefined) delete process.env.RTG_DOELBINDING; else process.env.RTG_DOELBINDING = oud; }
});

test('4d. de meter toont geen percentage zolang er niets langskwam', () => {
  const p = poort();
  assert.equal(p.meter().aandeelGeweigerd, null,
    'nul zou lezen als "alles gaat goed" terwijl er niets is gemeten');
  p.mag('lid-1', 'inloggen', 'email');
  assert.equal(p.meter().aandeelGeweigerd, 0, 'en daarna is nul wel een uitslag');
});

/* ---------------------------------------------------------------------------
   5. DE MATRIX STAAT VAST, en dat is geen dubbeling maar een besluit.

   Een mutatie die `identiteitsbewijs` toevoegde aan het doel
   `toestemmingsbewijs` OVERLEEFDE alle toetsen hierboven: het gegeven bestaat,
   het doel bestaat, en dus was er niets dat piepte. Precies zo verwatert
   dataminimalisatie -- niet met een besluit, maar met een regel erbij omdat het
   handig uitkwam.

   Machinaal is niet te bepalen welk doel welk gegeven NODIG heeft; dat is een
   afweging. Wat wel kan is hem VASTLEGGEN, zoals GRENZEN.json en WETTEN.json
   dat doen: verbreedt iemand een doel, dan zakt deze toets en moet hij hier
   opschrijven dat hij het wilde. Een regel erbij is dan een handeling en geen
   detail.

   Wie deze lijst aanpast: zeg in de commit WAAROM dat doel dat gegeven nodig
   heeft. Kan dat niet in een zin, dan heeft het het niet nodig.
   ------------------------------------------------------------------------- */
const MATRIX = {
  'rtgid-naam': ['naam'], // De bevestigde dienst vraagt uitsluitend deze naamdeling.
  // Werkgever krijgt uitsluitend de vrijgegeven naam, geen contactadres.
  'werkgever-naam': ['naam'],
  'sociale-naam': ['socialeNaam'], // Geen officiële kluisnaam of adres in sociale naamdeling.

  'inloggen': ['codenaam', 'email', 'naam', 'sessies', 'toestelbinding', 'tweefactor'],
  'herstel': ['email', 'telefoon', 'tweefactor'],
  'leveren': ['adres', 'codenaam', 'naam', 'telefoon'],
  'leeftijdspoort': ['geboortedatum', 'identiteitsbewijs'],
  'fraude': ['codenaam', 'sessies', 'toestelbinding'],
  'administratie': ['adres', 'facturen', 'naam'],
  'verantwoording': ['codenaam', 'inzagejournaal'],
  'toestemmingsbewijs': ['codenaam', 'post'],
  'aanbiedingen': ['email', 'naam', 'telefoon'],
  'meedenken': ['email', 'naam'],
  'partnerpost': ['email', 'telefoon'],
  // Een aangevraagde vlucht vraagt reisdocument en leeftijd, geen woonadres.
  'reislevering': ['telefoon', 'identiteitsbewijs', 'geboortedatum'],
  // Alleen de verificatiestatus, geen volledige naam of contactadres.
  'identiteitscontrole': ['identiteitsbewijs']
};

test('5. geen enkel doel raakt meer gegevens dan hier is vastgelegd', () => {
  const nu = Object.fromEntries(DOELEN.map(d => [d.id, d.gegevens.slice().sort()]));
  for (const [doel, verwacht] of Object.entries(MATRIX)) {
    assert.ok(nu[doel], 'het doel ' + doel + ' is verdwenen; haal hem ook hier weg');
    const erbij = nu[doel].filter(g => !verwacht.includes(g));
    assert.deepEqual(erbij, [],
      'het doel ' + doel + ' raakt er gegevens bij: ' + erbij.join(', ') +
      ' -- dat is een besluit over dataminimalisatie, dus zet het hier neer met de reden in de commit');
    const eraf = verwacht.filter(g => !nu[doel].includes(g));
    assert.deepEqual(eraf, [],
      'het doel ' + doel + ' raakt deze gegevens niet meer: ' + eraf.join(', ') + ' -- werk deze lijst bij');
  }
  const nieuwe = Object.keys(nu).filter(d => !MATRIX[d]);
  assert.deepEqual(nieuwe, [],
    'nieuw doel zonder vastgelegde matrix: ' + nieuwe.join(', ') + ' -- zet erbij welke gegevens het raakt en waarom');
});

 test('zonder configuratie weigert de doelpoort onbekende doelen en ontbrekende toestemming', () => {
  const oud = process.env.RTG_DOELBINDING;
  delete process.env.RTG_DOELBINDING;
  try {
    assert.equal(poort().mag('lid-1', 'aanbiedingen', 'email').mag, false);
    assert.equal(poort().mag('lid-1', 'onbekend', 'email').mag, false);
    assert.equal(maakDoelpoort({}).mag('lid-1', 'aanbiedingen', 'email').mag, false);
  } finally { if (oud === undefined) delete process.env.RTG_DOELBINDING; else process.env.RTG_DOELBINDING = oud; }
});

test('toestemming blijft gebonden aan het afleveringskanaal', () => {
  const p = maakDoelpoort({ commercieel: { standVan: () => ({ soorten: [
    { id: 'aanbiedingen', aan: true, kanalen: ['sms'] }
  ] }) } });
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'email').uitkomst, 'geweigerd');
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'telefoon').uitkomst, 'toegestaan');
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'naam').uitkomst, 'geweigerd');
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'naam', 'email').uitkomst, 'geweigerd');
  assert.equal(p.beoordeel('lid-1', 'aanbiedingen', 'naam', 'sms').uitkomst, 'toegestaan');
});


test('sociale naam: onbekende, onbereikbare of negatieve toestemming blijft dicht', () => {
  for (const naamdeling of [undefined, {}, { toegestaan: () => false }, { toegestaan: () => Promise.resolve(true) },
    { toegestaan: () => { throw Error('uitval'); } }]) {
    const p = maakDoelpoort({ naamdeling });
    assert.equal(p.mag('a', 'sociale-naam', 'socialeNaam', {}).mag, false);
  }
  const context = {}, p = maakDoelpoort({ naamdeling: { toegestaan: (key, c) => key === 'a' && c === context } });
  assert.equal(p.mag('a', 'sociale-naam', 'socialeNaam', context).mag, true);
  assert.equal(p.mag('a', 'sociale-naam', 'naam', context).mag, false);
  assert.equal(p.mag('b', 'sociale-naam', 'socialeNaam', context).mag, false);
});


test('werkgeversdoel: ontbrekende, storende of niet-expliciete toestemming opent nooit', () => {
  for (const metier of [undefined, {}, { toegestaan: () => { throw Error('storing'); } },
    { toegestaan: () => false }, { toegestaan: () => ({ ok: true }) }]) {
    const p = maakDoelpoort({ metier });
    assert.equal(p.mag('user-1', 'werkgever-naam', 'naam', { code: 'ZAAK' }).mag, false);
  }
  const p = maakDoelpoort({ metier: { toegestaan: (key, c) => key === 'user-1' && c.code === 'ZAAK' } });
  assert.equal(p.mag('user-1', 'werkgever-naam', 'naam', { code: 'ZAAK' }).mag, true);
  assert.equal(p.mag('user-1', 'werkgever-naam', 'naam', { code: 'ANDERE' }).mag, false);
  assert.equal(p.mag('user-1', 'werkgever-naam', 'email', { code: 'ZAAK' }).mag, false);
});

test('doelpoortdiagnostiek bewaart geen vrije doel- of gegeveninhoud', () => {
  const p = poort();
  for (const [doel, gegeven] of [['PRIVE-NAAM@example.invalid', 'email'], ['inloggen', 'PRIVE-ADRES']]) {
    const antwoord = p.mag('PRIVE-LID', doel, gegeven);
    assert.equal(antwoord.mag, false);
    assert.doesNotMatch(JSON.stringify({ antwoord, meter: p.meter() }), /PRIVE/);
  }
});
test('onbekende doelwaarden groeien niet uit tot een identificeerbare meterlijst', () => {
  const p = poort();
  for (let n = 0; n < 1000; n++) assert.equal(p.mag('lid', 'vrij-' + n, 'email').mag, false);
  assert.deepEqual(p.meter().vaakstGeweigerd, [{ sleutel: 'onbekend-doel/email', aantal: 1000 }]);
});

for (const [naam, doel, gegevens] of [
  ['zonder beoordeeld gegeven', 'inloggen', new Array(1)],
  ['onbekend doel met lege positie', 'onbekend', new Array(1)],
  ['geldige categorie naast lege positie', 'inloggen', ['email', , 'naam']]
]) test('operationele doelpoort weigert ' + naam, () => {
  assert.throws(() => poort().vereis('lid-1', doel, gegevens),
    { code: 'DOEL_GEWEIGERD', status: 403 });
});
test('operationele doelpoort beoordeelt volledige lijsten en weigert ongeldige invoer', () => {
  const p = poort();
  assert.equal(p.vereis('lid-1', 'inloggen', ['email', 'naam']), true);
  for (const gegevens of [[], null, 'email', [undefined], ['email', null], ['email', 'adres']])
    assert.throws(() => p.vereis('lid-1', 'inloggen', gegevens),
      { code: 'DOEL_GEWEIGERD', status: 403 });
  assert.throws(() => p.vereis('', 'inloggen', ['email']),
    { code: 'DOEL_GEWEIGERD', status: 403 });
});
