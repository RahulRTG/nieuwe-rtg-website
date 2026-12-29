/* DE RANDEN VAN "PAST DIT NOG?" (kern/luchthaven/gevolgen-weeg.js, gevolgen-terug.js).
   Of een tafel of een kamer nog past hangt vaak aan een minuut of aan een nacht.
   Deze tabellen leggen precies die randen vast: twee uur voor het vertrek, het
   moment van landen, de laatste dag van een verblijf, zes uur 's morgens.
   test/reis-gevolgen.test.js bewijst wat RTG er daarna mee doet.
   Draai los: node --test test/reis-gevolgen-grenzen.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../server/kern/luchthaven/verbinding');
const { weeg, haalbaar, reistijden } = require('../server/kern/luchthaven/gevolgen-weeg');
const { weegTerug } = require('../server/kern/luchthaven/gevolgen-terug');

const D = n => '2099-03-' + String(n).padStart(2, '0');
/* Vertrekt om negen uur en landt om elf uur, op de klok van UTC. */
const reis = (d, meer) => Object.assign({ datum: D(d), tijd: '10:00', landt: D(d), slaapt: D(d), vertrekAt: D(d) + 'T09:00:00.000Z', aankomstAt: D(d) + 'T11:00:00.000Z', uitStad: 'Ibiza', inStad: 'Porto', overnacht: [] }, meer);
const terug = (d, meer) => reis(d, Object.assign({ uitStad: 'Porto', inStad: 'Ibiza' }, meer));
const nacht = d => reis(d - 1, { tijd: '23:00', landt: D(d), slaapt: D(d - 1) });
const onbekend = { landt: null, slaapt: null, aankomstAt: null };
const om = (d, tijd) => ({ soort: 'reservering', van: D(d), tijd, zone: 'UTC' });
const kamer = (van, tot, bestemming = 'Porto') => ({ soort: 'verblijf', van: D(van), tot: tot && D(tot), bestemming });
const wens = (van, tot) => ({ van: D(van), tot: D(tot) });
function tabel(weger, oud, rijen) {
  for (const [x, nieuw, uitkomst, zin] of rijen) {
    const r = weger(x, oud, nieuw, false), wat = [x.van, x.tijd || x.tot || 'zonder tijd', 'nieuw', nieuw.datum].join(' ');
    assert.equal(r.uitkomst, uitkomst, wat + ': ' + r.uitleg); if (zin) assert.match(r.uitleg, zin, wat);
  }
}

test('een afspraak op de heenreis: op de minuut af', () => {
  const VLUCHT = /tijdens uw nieuwe vlucht of vlak ervoor/, NOG = /nog niet vertrokken/, AL = /al op reis/;
  tabel(weeg, reis(10), [
    [om(12, '06:59'), reis(12), 'zelf', NOG], [om(12, '07:00'), reis(12), 'zelf', VLUCHT], [om(12, '10:59'), reis(12), 'zelf', VLUCHT], [om(12, '11:00'), reis(12), 'klopt'], [om(12, '11:30'), reis(12), 'klopt'],
    [om(10, '08:59'), reis(12), 'klopt'], [om(10, '09:00'), reis(12), 'zelf', NOG],
    [om(8, '06:59'), reis(8), 'klopt'], [om(8, '07:00'), reis(8), 'zelf', VLUCHT], [om(8, '11:00'), reis(8), 'zelf', AL], [om(10, '08:59'), reis(8), 'zelf', AL], [om(10, '09:00'), reis(8), 'klopt'],
    [om(10, '11:00'), reis(10), 'klopt'], [om(10, '10:59'), reis(10), 'zelf', VLUCHT],
    /* zonder landingstijd weten we het niet, en alleen op die dag */
    [om(12, '08:59'), reis(12, onbekend), 'zelf', VLUCHT], [om(12, '09:00'), reis(12, onbekend), 'nakijken', /niet hoe laat u landt/], [om(13, '08:00'), reis(12, onbekend), 'klopt'], [om(8, '09:00'), reis(8, onbekend), 'zelf', AL],
    /* zonder tijd op de afspraak telt de dag */
    [om(9), reis(12), 'klopt'], [om(10), reis(12), 'nakijken'], [om(12), reis(12), 'nakijken'], [om(13), reis(12), 'klopt'], [om(7), reis(8), 'klopt'], [om(8), reis(8), 'nakijken'], [om(10), reis(8), 'nakijken'], [om(11), reis(8), 'klopt']
  ]);
  assert.deepEqual(weeg(om(12, '10:00'), reis(10), reis(12)).wens, { van: D(14), tot: null }, 'dezelfde dag van de reis, gerekend vanaf de landing');
  assert.equal(weeg({ soort: 'reservering', van: D(12), tijd: '07:59', zone: null }, reis(10), reis(12)).uitleg, 'Op dit moment bent u nog niet vertrokken.', 'zonder zone geldt de Nederlandse klok, een uur later');
});

test('een afspraak op de terugreis: op de minuut af', () => {
  const VLUCHT = /tijdens uw nieuwe terugreis of vlak ervoor/, WEG = /al op de terugweg/;
  tabel(weegTerug, terug(14), [
    [om(16, '06:59'), terug(16), 'nakijken', /later terug/], [om(16, '07:00'), terug(16), 'zelf', VLUCHT], [om(16, '10:59'), terug(16), 'zelf', VLUCHT], [om(16, '11:00'), terug(16), 'klopt'],
    [om(14, '08:59'), terug(16), 'klopt'], [om(14, '09:00'), terug(16), 'nakijken', /later terug/],
    [om(12, '06:59'), terug(12), 'klopt'], [om(12, '07:00'), terug(12), 'zelf', VLUCHT], [om(12, '11:00'), terug(12), 'zelf', WEG], [om(14, '08:59'), terug(12), 'zelf', WEG], [om(14, '09:00'), terug(12), 'klopt'],
    [om(16, '08:59'), terug(16, onbekend), 'zelf', VLUCHT], [om(16, '09:00'), terug(16, onbekend), 'klopt'], [om(14, '11:00'), terug(14), 'klopt'],
    [om(13), terug(16), 'klopt'], [om(14), terug(16), 'nakijken'], [om(16), terug(16), 'nakijken'], [om(17), terug(16), 'klopt'], [om(12), terug(12), 'nakijken']
  ]);
});

test('een eerdere terugreis: een tafel thuis na uw nieuwe landing past gewoon', () => {
  const bij = (d, tijd, bestemming) => Object.assign(om(d, tijd), { bestemming }), WEG = /al op de terugweg/, VLUCHT = /tijdens uw nieuwe terugreis of vlak ervoor/;
  tabel(weegTerug, terug(14), [
    [bij(12, '10:59', 'Ibiza'), terug(12), 'zelf', VLUCHT], [bij(12, '11:00', 'Ibiza'), terug(12), 'klopt'], [bij(13, '20:00', 'ibiza'), terug(12), 'klopt'], [bij(14, '08:59', 'Ibiza'), terug(12), 'klopt'],
    [bij(13, '20:00', 'Porto'), terug(12), 'zelf', WEG], [bij(13, '20:00', 'Lyon'), terug(12), 'zelf', WEG], [om(13, '20:00'), terug(12), 'zelf', WEG],
    /* zonder landingstijd, of als thuis en uw bestemming dezelfde stad zijn, weten we het niet zeker */
    [bij(13, '20:00', 'Ibiza'), terug(12, onbekend), 'zelf', WEG], [bij(13, '20:00', 'Ibiza'), terug(12, { uitStad: 'Ibiza' }), 'zelf', WEG]
  ]);
});

test('een tafel waar u dan al bent, of nog bent, past: op uw bestemming na de landing, thuis tot vlak voor vertrek', () => {
  const bij = (d, tijd, bestemming) => Object.assign(om(d, tijd), { bestemming }), AL = /al op reis/, NOG = /nog niet vertrokken/, VLUCHT = /tijdens uw nieuwe vlucht of vlak ervoor/;
  tabel(weeg, reis(10), [
    /* twee dagen eerder: u landt op de achtste om elf uur */
    [bij(8, '10:59', 'Porto'), reis(8), 'zelf', VLUCHT], [bij(8, '11:00', 'Porto'), reis(8), 'klopt'], [bij(9, '20:00', 'porto'), reis(8), 'klopt'],
    [bij(9, '20:00', 'Ibiza'), reis(8), 'zelf', AL], [bij(9, '20:00', 'Lyon'), reis(8), 'zelf', AL], [bij(9, '20:00', null), reis(8), 'zelf', AL], [bij(9, '20:00', 'Porto'), reis(8, onbekend), 'zelf', AL],
    /* twee dagen later: u vertrekt op de twaalfde om negen uur */
    [bij(11, '20:00', 'Ibiza'), reis(12), 'klopt'], [bij(12, '06:59', 'Ibiza'), reis(12), 'klopt'], [bij(12, '07:00', 'Ibiza'), reis(12), 'zelf', VLUCHT],
    [bij(11, '20:00', 'Porto'), reis(12), 'zelf', NOG], [bij(11, '20:00', null), reis(12), 'zelf', NOG],
    /* vertrekt en landt u in dezelfde stad, dan hoort de tafel bij uw bestemming */
    [bij(11, '20:00', 'Porto'), reis(12, { uitStad: 'Porto' }), 'zelf', NOG], [bij(9, '20:00', 'Porto'), reis(8, { uitStad: 'Porto' }), 'klopt']
  ]);
  /* dezelfde vraag voor een vervanger: kunt u daar dan zijn? */
  const kan = (bestemming, d, tijd, heen = reis(12), t = null) => haalbaar({ bestemming }, Date.parse(D(d) + 'T' + tijd + ':00Z'), heen, t);
  assert.deepEqual([kan('Porto', 11, '20:00'), kan('Porto', 12, '10:59'), kan('Porto', 12, '11:00')], [false, false, true], 'op uw bestemming pas na de landing');
  assert.deepEqual([kan('Ibiza', 12, '06:59'), kan('Ibiza', 12, '07:00'), kan('Ibiza', 13, '20:00')], [true, false, false], 'thuis tot twee uur voor het vertrek');
  assert.deepEqual([kan('Porto', 14, '06:59', reis(12), terug(14)), kan('Porto', 14, '07:00', reis(12), terug(14)), kan(null, 14, '07:00', reis(12), terug(14))], [true, false, false], 'en overal tot twee uur voor de terugreis');
  assert.deepEqual([kan(null, 11, '20:00'), kan('Lyon', 11, '20:00'), kan('Porto', 12, '01:00', reis(12, onbekend))], [true, true, true], 'weten we het niet, dan sluit RTG hem niet uit');
});
test('een losse rit rond uw oude vlucht: van zes uur ervoor tot zes uur na de landing kijkt u zelf', () => {
  const rit = (d, tijd) => Object.assign(om(d, tijd), { soort: 'rit' }), KIJK = /^Deze rit staat rond uw oude vlucht\. Kijk of hij nog past\.$/;
  tabel(weeg, reis(10), [
    [rit(10, '02:59'), reis(12), 'klopt'], [rit(10, '03:00'), reis(12), 'nakijken', KIJK], [rit(10, '08:59'), reis(12), 'nakijken', KIJK], [rit(10, '09:00'), reis(12), 'zelf', /nog niet vertrokken/],
    [rit(10, '11:00'), reis(8), 'nakijken', KIJK], [rit(10, '17:00'), reis(8), 'nakijken', KIJK], [rit(10, '17:01'), reis(8), 'klopt'], [rit(10, '08:59'), reis(8), 'zelf', /al op reis/],
    /* alleen de landing schuift: de taxi die klaarstond hoort bij de oude */
    [rit(10, '13:30'), reis(10, { aankomstAt: D(10) + 'T13:00:00.000Z' }), 'nakijken', KIJK], [rit(10, '06:30'), reis(10, { aankomstAt: D(10) + 'T13:00:00.000Z' }), 'klopt'],
    /* er verandert niets aan de tijden, of het is geen rit */
    [rit(10, '06:30'), reis(10), 'klopt'], [rit(10, '12:00'), reis(10), 'klopt'], [om(10, '08:00'), reis(12), 'klopt'], [om(10, '12:00'), reis(8), 'klopt'],
    /* zonder landingstijd telt het vertrek */
    [rit(10, '15:00'), reis(8), 'nakijken', KIJK]
  ]);
  tabel(weeg, reis(10, onbekend), [[rit(10, '15:00'), reis(8), 'nakijken', KIJK], [rit(10, '15:01'), reis(8), 'klopt']]);
  tabel(weegTerug, terug(14), [
    [rit(14, '02:59'), terug(16), 'klopt'], [rit(14, '08:00'), terug(16), 'nakijken', KIJK], [rit(14, '12:00'), terug(16), 'nakijken', KIJK], [rit(14, '17:01'), terug(16), 'nakijken', /later terug/],
    [rit(14, '12:00'), terug(12), 'nakijken', KIJK], [rit(14, '17:01'), terug(12), 'klopt'], [rit(14, '08:00'), terug(12), 'zelf', /al op de terugweg/], [rit(14, '12:00'), terug(14), 'klopt']
  ]);
});

test('een kamer op de bestemming: de eerste nacht, de laatste dag en een onbekende landing', () => {
  tabel(weeg, reis(10), [
    [kamer(10, 12), reis(12), 'zelf', /voorbij voordat u aankomt/], [kamer(10, 13), reis(12), 'zelf', /^U komt 2 nachten later aan/], [kamer(9, 13), reis(10), 'klopt'], [kamer(12, 15), reis(12), 'klopt'],
    [kamer(10, 13), reis(12, onbekend), 'zelf', /^U komt 2 nachten later aan/], [kamer(9, 13, null), reis(12), 'zelf', /^U komt 3 nachten later aan/], [kamer(10, 13, 'Gaia'), reis(12), 'zelf', /^U komt 2 nachten later aan/], [kamer(10, null), reis(12), 'zelf', /^U komt 2 nachten later aan/]
  ]);
  assert.equal(weeg(kamer(10, 12), reis(10), reis(12), true).wens, undefined, 'tot en met de dag van landen is geen nacht');
  /* u bent er eerder: elke nacht zonder kamer telt, ook als hij al voor de oude landing begon */
  tabel(weeg, reis(12), [[kamer(12, 15), reis(10), 'zelf', /^U bent er 2 nachten eerder/], [kamer(11, 15), reis(10), 'zelf', /^U bent er 1 nacht eerder/], [kamer(10, 15), reis(10), 'klopt'], [kamer(13, 15), reis(10), 'klopt']]);
  assert.deepEqual([weeg(kamer(12, 15), reis(12), reis(10), true, false).uitkomst, weeg(kamer(12, 15), reis(12), reis(10), true, true).uitkomst], ['zelf', 'klopt'], 'voor de nachten ervoor heeft u daar al een kamer');
  assert.equal(weeg(kamer(10, 13), reis(10), reis(12), true, true).uitkomst, 'zelf', 'maar later landen blijft later landen');
  /* al voorbij bij een eerdere wijziging: hij hoort nog steeds bij de bestemming, en niet bij de nachten thuis */
  tabel(weeg, reis(12), [[kamer(10, 12), reis(14), 'zelf', /voorbij voordat u aankomt/], [kamer(9, 11), reis(12), 'zelf', /voorbij voordat u aankomt/], [kamer(10, 12, null), reis(14), 'zelf', /^U blijft 2 nachten langer/], [kamer(10, 12, 'Ibiza'), reis(14), 'zelf', /^U blijft 2 nachten langer/]]);
  assert.deepEqual(weeg(kamer(10, 12), reis(12), reis(14)).wens, wens(14, 16)); assert.equal(weeg(kamer(10, 12), reis(12, { inStad: null }), reis(14)).wens.van, D(10), 'weten we de bestemming niet, dan telt hij als slapen voor vertrek');
  assert.deepEqual(weeg(kamer(10, 13), reis(10), reis(12, onbekend)).wens, wens(12, 15)); assert.equal(weeg(kamer(10, null), reis(10), reis(12)).wens, undefined, 'zonder einddatum valt er niets te zoeken');
  /* geland na middernacht: de nacht ervoor telt, tenzij pas vanaf de landingsdag is geboekt */
  assert.match(weeg(kamer(10, 13), nacht(11), reis(9)).uitleg, /^U bent er 1 nacht eerder/); assert.match(weeg(kamer(11, 13), nacht(11), reis(10)).uitleg, /^U bent er 1 nacht eerder/);
});

test('een kamer voor het vertrek of voor de terugreis: tot en met welke dag', () => {
  const thuis = (van, tot) => kamer(van, tot, 'Ibiza'), over = reis(10, { landt: D(11), slaapt: D(11) });
  tabel(weeg, reis(10), [[thuis(8, 10), reis(9), 'zelf', /^U vertrekt 1 nacht eerder/], [thuis(8, 9), reis(9), 'klopt'], [thuis(9, 10), reis(9), 'zelf', /al vertrokken/], [thuis(8, 9), reis(12), 'klopt'], [thuis(8, 10), reis(12), 'zelf', /^U blijft 2 nachten langer/]]);
  tabel(weeg, over, [[thuis(8, 11), reis(10, { landt: D(11), slaapt: D(11), tijd: '18:00' }), 'klopt'], [kamer(10, 11), reis(12, { landt: D(13), slaapt: D(13) }), 'zelf', /voorbij voordat u aankomt/]]);
  /* voor zes uur weg is de avond ervoor uitgeslapen; om zes uur niet meer */
  assert.match(weeg(thuis(8, 9), reis(10, { tijd: '05:59' }), reis(10, { tijd: '06:00' })).uitleg, /^U blijft 1 nacht langer/);
  const t = (x, a, b) => weegTerug(x, a, b);
  assert.equal(t(kamer(10, 14), terug(14), terug(14)).uitkomst, 'klopt'); assert.equal(t(kamer(10, 13), terug(14), terug(13)).uitkomst, 'klopt'); assert.match(t(kamer(13, 14), terug(14), terug(13)).uitleg, /al vertrokken/);
  /* wat na de terugreis begint: alleen in de weg als u dan nog niet terug bent */
  assert.match(t(kamer(14, 15, 'Ibiza'), terug(14), terug(15)).uitleg, /nog niet terug: u landt 1 nacht later/); assert.equal(t(kamer(15, 17, 'Ibiza'), terug(14), terug(15)).uitkomst, 'klopt'); assert.equal(t(kamer(10, null), terug(14), terug(13)).uitkomst, 'klopt');
});

test('een latere terugreis met de volgende kamer al geboekt: op de nacht af', () => {
  /* `vast`: er begint daar al een kamer op de dag dat deze ophoudt */
  const vast = (x, naar) => { const r = weegTerug(x, terug(14), naar, true); return [r.uitkomst, r.wens || null]; }, los = (x, naar) => { const r = weegTerug(x, terug(14), naar, false); return [r.uitkomst, r.wens || null]; };
  assert.deepEqual([vast(kamer(10, 14), terug(16)), los(kamer(10, 14), terug(16))], [['klopt', null], ['zelf', wens(10, 16)]], 'de kamer die ophoudt'); assert.deepEqual(vast(kamer(10, 16), terug(16)), ['klopt', null]); assert.deepEqual(vast(kamer(10, 17), terug(16)), ['klopt', null], 'die liep al te lang door');
  /* de volgende kamer zelf: tot de nieuwe terugreis, een nacht te kort, en pas vanaf die dag */
  assert.deepEqual([los(kamer(14, 16), terug(16)), los(kamer(14, 15), terug(16)), los(kamer(15, 16), terug(16)), los(kamer(16, 18), terug(16))], [['klopt', null], ['zelf', wens(14, 16)], ['klopt', null], ['klopt', null]]);
  /* ergens anders gaat het niet om nachten op de bestemming, en ook `vast` verandert dat niet */
  for (const w of [vast, los]) assert.equal(w(kamer(14, 15, 'Ibiza'), terug(16))[0], 'zelf'); assert.match(weegTerug(kamer(14, 15, 'Ibiza'), terug(14), terug(16), true).uitleg, /nog niet terug: u landt 2 nachten later/);
  assert.deepEqual(vast(kamer(10, 14), terug(13)), ['zelf', wens(10, 13)], 'eerder terug: de kamer wordt korter, wat er ook volgt');
});

test('een nacht bij de overstap: dezelfde nacht, een langere, en een kamer die er niets mee te maken heeft', () => {
  const lyon = (a, b) => ({ plaats: 'Lyon', van: D(a), tot: D(b) }), met = (d, a, b) => reis(d, { landt: D(d + 2), slaapt: D(d + 2), overnacht: [lyon(a, b)] }), oud = met(10, 10, 11);
  const ander = /valt nu op een andere dag/, niet = /overstap niet meer/;
  assert.match(weeg(kamer(10, 11, 'Lyon'), oud, met(10, 10, 12)).uitleg, ander); assert.deepEqual(weeg(kamer(10, 11, 'Lyon'), oud, met(10, 10, 12)).wens, wens(10, 12), 'u wacht nu twee nachten');
  assert.equal(weeg(kamer(11, 12, 'Lyon'), met(10, 10, 12), met(10, 10, 12)).uitkomst, 'klopt', 'een halve nacht die al zo was, verandert niet');
  assert.equal(weeg(kamer(10, 12, 'Lyon'), met(10, 11, 12), met(10, 10, 11)).uitkomst, 'klopt', 'de kamer dekt ook de nacht ervoor'); assert.equal(weeg(kamer(10, 12, 'Lyon'), oud, met(10, 11, 12)).uitkomst, 'klopt', 'en de nacht erna');
  assert.equal(weeg(kamer(1, 3, 'Lyon'), oud, reis(10)).uitkomst, 'klopt', 'een eerdere reis naar Lyon'); assert.equal(weeg(kamer(11, 13, 'Lyon'), oud, reis(10)).uitkomst, 'klopt', 'begint pas als de overstap voorbij is'); assert.match(weeg(kamer(9, 10, 'Lyon'), oud, reis(12)).uitleg, /^U blijft 2 nachten langer/, 'eindigt op de dag dat de overstap begint');
  /* twee overstappen, en een kamer die maar een halve nacht dekt: verandert er niets, dan zeggen we ook niets */
  const twee = reis(10, { landt: D(14), slaapt: D(14), overnacht: [lyon(10, 12), { plaats: 'Parijs', van: D(12), tot: D(13) }] }); assert.equal(weeg(kamer(11, 12, null), twee, twee).uitkomst, 'klopt');
  /* kennen we de plaats van het huis niet, dan telt wat voor de landing voorbij is */
  assert.match(weeg(kamer(10, 12, null), oud, reis(10)).uitleg, niet); assert.doesNotMatch(weeg(kamer(10, 13, null), oud, reis(10)).uitleg, niet);
});

test('de tijden van een reis: waar hij landt, de eerste nacht en elke nacht onderweg', () => {
  const v = (id, soort, d, tijd, naar, minuten, van) => ({ id, soort, nummer: id, status: 'gepland', bestemming: naar, datum: D(d), tijd, verkoop: { prijs: 1, stoelen: 9, aankomst: minuten ? { label: naar, lat: 40, lng: 1, minuten } : null, vertrek: van ? { plaats: van, label: van, lat: 40, lng: 1 } : null } });
  const van = (...rij) => reistijden(V.verbinding({ vluchten: rij }, rij.map(x => x.id).join('+')), p => (p === V.VELD ? 'Ibiza' : p));
  const kern = r => [r.uitStad, r.inStad, r.landt, r.slaapt, r.overnacht];
  assert.deepEqual(kern(van(v('A', 'vertrek', 10, '10:00', 'Porto', 120))), ['Ibiza', 'Porto', D(10), D(10), []]);
  assert.deepEqual(kern(van(v('A', 'vertrek', 10, '22:00', 'Porto', 180))), ['Ibiza', 'Porto', D(11), D(10), []], 'geland om een uur: de nacht ervoor');
  assert.deepEqual(kern(van(v('A', 'vertrek', 10, '22:00', 'Porto', 480))), ['Ibiza', 'Porto', D(11), D(11), []], 'geland om zes uur: de volgende');
  assert.deepEqual(kern(van(v('A', 'vertrek', 10, '10:00', 'Porto'))), ['Ibiza', 'Porto', D(10), null, []], 'zonder landingstijd weten we de nacht niet');
  assert.deepEqual(kern(van(v('A', 'vertrek', 10, '20:00', 'Lyon', 120), v('B', 'elders', 11, '09:00', 'Porto', 120, 'Lyon'))), ['Ibiza', 'Porto', D(11), D(11), [{ plaats: 'Lyon', van: D(10), tot: D(11) }]]);
  assert.deepEqual(van(v('A', 'vertrek', 10, '22:00', 'Lyon', 180), v('B', 'elders', 11, '11:00', 'Porto', 120, 'Lyon')).overnacht, [{ plaats: 'Lyon', van: D(10), tot: D(11) }], 'om een uur geland in Lyon');
  assert.deepEqual(van(v('A', 'vertrek', 10, '08:00', 'Lyon', 120), v('B', 'elders', 10, '14:00', 'Porto', 120, 'Lyon')).overnacht, []);
});
