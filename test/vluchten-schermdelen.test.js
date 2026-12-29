'use strict';
/* De rekenende delen van het scherm van RTG Vluchten, los van een browser: wat
   er bij een andere vlucht op het scherm komt, en welke nacht iemand een kamer
   nodig heeft. Wat hier bewezen wordt:
   - een rit na middernacht staat op de dag waarop hij rijdt;
   - twee lijsten tegelijk op het scherm delen geen vinkje;
   - na het akkoord staat er wat er echt gebeurd is;
   - wie 's nachts landt, zoekt een kamer voor de nacht ervoor;
   - wie al op de bestemming is zoekt vanaf vandaag, en nooit tot na zijn terugreis;
   - een geannuleerde boeking heeft geen incheckknop, ook niet als er een koffer op staat;
   - wat u meeneemt is de lijst die u ziet, ook als een ouder antwoord later binnenkomt;
   - viel het antwoord op een aanvraag weg, dan vraagt nog eens tikken geen tweede aan;
   - wat op uw akkoord wacht of al is ingevuld, blijft staan als er elders iets klaar is;
   - "laagste voor u" staat er alleen als we van elke vlucht alle kosten kennen.
   test/vluchten-ds.e2e.js bewijst de schermen zelf in een echte browser. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euro = c => '€ ' + (c / 100).toFixed(2).replace('.', ',');
const knop = (tekst, eigen) => '<button ' + eigen + '>' + tekst + '</button>';
function deel(bestand, naam, meer, venster) {
  const doos = Object.assign({ document: { documentElement: { lang: 'nl' }, body: { dataset: {} }, querySelectorAll: () => [] }, Intl, Date }, venster); doos.window = doos;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/apps', bestand), 'utf8'), doos);
  return doos[naam](Object.assign({ $: () => null, esc, euro, knop, datum: d => 'dag:' + d, api() {}, meld() {}, kaart: x => x, kies: x => x }, meer));
}
const lijst = regels => ({ regels, stil: [], bijkomend: 0 });

test('een rit na middernacht staat op de dag waarop hij rijdt, ook als hij verschuift', () => {
  const g = deel('vluchten-gevolgen.js', 'RTGVluchtGevolgen');
  const rit = { soort: 'rit', titel: 'Taxi', uitkomst: 'gaat-mee', uitleg: '', van: '2027-01-10T22:30:00.000Z', naarAt: '2027-01-10T23:15:00.000Z' };
  assert.match(g.html(lijst([rit])), /dag:2027-01-10 23:30 \(NL-tijd\) wordt dag:2027-01-11 00:15 \(NL-tijd\)/);
  assert.match(g.html(lijst([Object.assign({}, rit, { naarAt: undefined, van: '2026-07-10T22:30:00.000Z' })])), /dag:2026-07-11 00:30/, 'en in de zomer schuift het twee uur');
  assert.match(g.html(lijst([{ soort: 'reservering', titel: 'Tafel', uitkomst: 'klopt', uitleg: '', van: '2027-01-10', tijd: '20:00' }])), /dag:2027-01-10 20:00/);
});

test('twee voorstellen tegelijk op het scherm: elk vinkje hoort bij zijn eigen lijst', () => {
  const g = deel('vluchten-gevolgen.js', 'RTGVluchtGevolgen');
  const kamer = (meer) => ({ soort: 'verblijf', titel: 'Kamer', uitkomst: meer ? 'keuze' : 'gaat-mee', uitleg: '', van: '2027-01-10', tot: '2027-01-12', vervang: { titel: 'Kamer', van: '2027-01-11', tot: '2027-01-13', totaal: 10000 + meer, was: 10000 } });
  const html = g.html(lijst([kamer(0), kamer(500)])) + g.html(lijst([kamer(500), kamer(0)]));
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]), voor = [...html.matchAll(/label for="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, 4); assert.equal(new Set(ids).size, 4, 'geen id twee keer: ' + ids); assert.deepEqual(voor.sort(), ids.slice().sort());
  /* wat niets extra kost staat aan, wat meer kost zet het lid zelf aan */
  assert.deepEqual([...html.matchAll(/<input[^>]*>/g)].map(m => / checked/.test(m[0])), [false, true, false, true], 'eerst wat het lid kiest, dan wat vanzelf meegaat');
  assert.match(html, /\(\+€ 5,00\)/);
});

test('wat u zelf moet nakijken of regelen, is vanuit de lijst te openen; wat klopt niet', () => {
  const g = deel('vluchten-gevolgen.js', 'RTGVluchtGevolgen'), rij = uitkomst => g.html(lijst([{ soort: 'verblijf', titel: 'Kamer "Zee"', uitkomst, uitleg: '', van: '2027-01-10', link: '/apps/hotels.html' }]));
  for (const u of ['zelf', 'nakijken']) assert.match(rij(u), /href="\/apps\/hotels\.html" aria-label="Open Kamer &quot;Zee&quot;"/, u);
  for (const u of ['klopt', 'gaat-mee', 'keuze']) assert.doesNotMatch(rij(u), /href=/, u);
});

test('na het akkoord staat er wat er gebeurde, en ook wat niet lukte', () => {
  const { verslag } = deel('vluchten-gevolgen.js', 'RTGVluchtGevolgen'), leeg = {};
  const zegt = (wens, wat) => assert.equal(verslag(leeg, wens), wat);
  zegt({ soort: 'verplaats' }, 'Uw vlucht is gewijzigd.'); zegt({ soort: 'verplaats', richting: 'terug' }, 'Uw terugreis is gewijzigd.');
  zegt({ soort: 'terug-erbij' }, 'Uw terugreis staat erbij.'); zegt({ soort: 'terug-weg' }, 'Uw terugreis is geannuleerd.');
  zegt({ soort: 'reiziger-weg', nr: 2 }, 'De reiziger is afgemeld.'); zegt({ soort: 'annuleer' }, 'Uw order is geannuleerd.');
  assert.equal(verslag({ vervoer: { verzet: 1, mislukt: ['De taxi rijdt al.'] }, vervangen: { gevraagd: ['Kamer A'], hersteld: ['Tafel B'], mislukt: ['Kamer C is vol.'] } }, { soort: 'verplaats' }),
    'Uw vlucht is gewijzigd. Aangevraagd: Kamer A. Dit blijft zoals het was: Tafel B. Niet gelukt: De taxi rijdt al. Kamer C is vol.');
});

test('de verzekeraar antwoordde: "laagste voor u" alleen als we van elke vlucht alle kosten kennen', () => {
  const optie = (nummer, zelf, meer) => Object.assign({ id: nummer, richting: 'heen', nummer, datum: '2027-02-11', tijd: '13:00', kosten: { vlucht: 5000, rit: 0, verblijf: 0 }, goedkoper: { vlucht: 0, verblijf: 0 }, totaal: 5000, bron: 'de verkoop', zelfRegelen: 0, vergoed: 1000, zelf }, meer);
  const toon = (...opties) => { const uit = { innerHTML: '', querySelector: () => null }, vak = { querySelector: () => uit, querySelectorAll: () => [] };
    deel('vluchten-polis.js', 'RTGReisPolis').hang(vak, [{ orderId: 'o', datum: '2027-02-10' }], { polissen: [], vragen: [{ id: 'v', orderId: 'o', stand: 'antwoord', opties, antwoord: { toelichting: 'Tot 20 euro.', max: 2000, rechtstreeks: false } }] }); return uit.innerHTML; };
  const laagste = (...opties) => [...toon(...opties).matchAll(/(X\d) dag(?:(?!<li).)*laagste voor u/gs)].map(m => m[1]), duur = optie('X1', 4000);
  assert.deepEqual(laagste(duur, optie('X2', 100)), ['X2']); assert.deepEqual(laagste(duur, optie('X2', 100, { zelfRegelen: 1 })), [], 'wat u zelf regelt kost ook iets, en dat kennen we niet');
  assert.deepEqual(laagste(Object.assign({}, duur, { zelfRegelen: 1 }), optie('X2', 100)), []); assert.deepEqual(laagste(duur, optie('X2', 100, { kosten: { vlucht: 100, rit: null, verblijf: 0 } })), [], 'het vervoer is onbekend');
  assert.deepEqual(laagste(duur, optie('X2', 4000)), [], 'even duur'); assert.deepEqual(laagste(duur, optie('X2', 100, { richting: 'terug' })), [], 'heen en terug vervangen elkaar niet');
  assert.match(toon(optie('X2', 100, { nlTijd: true })), /X2 dag:2027-02-11 13:00 \(NL-tijd\)/); assert.doesNotMatch(toon(duur), /NL-tijd/);
});

test('een nacht bij de overstap: wie voor zes uur landt, zoekt een kamer voor de nacht ervoor', () => {
  const v = deel('vluchten-verbinding.js', 'RTGVerbinding'), t = (datum, tijd) => ({ datum, tijd });
  assert.equal(v.eersteNacht(t('2027-03-01', '00:30')), '2027-02-28'); assert.equal(v.eersteNacht(t('2027-03-01', '05:59')), '2027-02-28');
  assert.equal(v.eersteNacht(t('2027-03-01', '06:00')), '2027-03-01'); assert.equal(v.eersteNacht(t('2027-03-01', '23:00')), '2027-03-01');
  const reis = (aan, op) => v.lijst({ datum: '2027-02-28', delen: [{ van: 'RTG Airport', naar: 'Parijs', wijze: 'vlucht', nummer: 'A1', vertrek: t('2027-02-28', '21:00'), aankomst: aan },
    { van: 'Parijs', naar: 'Oslo', wijze: 'vlucht', nummer: 'A2', vertrek: op, aankomst: t('2027-03-01', '12:00'), overstap: { plaats: 'Parijs', minuten: 510, nacht: true } }] }, 2);
  const nacht = html => Object.fromEntries([...html.matchAll(/data-(van|tot|geland|weg|n)="([^"]*)"/g)].map(m => [m[1], m[2]]));
  assert.deepEqual(nacht(reis(t('2027-03-01', '00:30'), t('2027-03-01', '09:00'))), { van: '2027-02-28', tot: '2027-03-01', geland: '2027-03-01 00:30', weg: '2027-03-01 09:00', n: '2' });
  assert.deepEqual(nacht(reis(t('2027-02-28', '23:00'), t('2027-03-01', '09:00'))), { van: '2027-02-28', tot: '2027-03-01', geland: '2027-02-28 23:00', weg: '2027-03-01 09:00', n: '2' });
});

test('op uw bestemming: vanaf de landing of vandaag, en niet langer dan tot de terugreis', () => {
  const vandaag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam' }).format(new Date()), dag = n => new Date(Date.parse(vandaag) + n * 86400000).toISOString().slice(0, 10), v = deel('vluchten-verbinding.js', 'RTGVerbinding');
  const order = (aan, weg, meer) => Object.assign({ vlucht: { bestemming: 'Porto', datum: dag(9), landt: null }, heen: { aankomst: aan }, terug: weg ? { delen: [{ vertrek: weg }] } : null, reizigers: [{ nr: 1 }, { nr: 2, weg: true }, { nr: 3 }] }, meer), t = (n, tijd = '14:00') => ({ datum: dag(n), tijd });
  const reis = (o, n) => { const r = v.verblijf(o).reis(n); return [r.van, r.tot]; }, gewoon = v.verblijf(order(t(5), null));
  assert.equal(gewoon.nachten, 3); assert.deepEqual(Object.assign({}, gewoon.reis(3)), { stad: 'Porto', van: dag(5), tot: dag(8), geland: dag(5) + ' 14:00', weg: undefined, personen: 2 });
  assert.deepEqual(reis(order(t(-2), null), 3), [dag(0), dag(3)], 'u bent er al'); assert.deepEqual(reis(order(t(5, '02:00'), null), 1), [dag(4), dag(5)], 'de nacht van de landing');
  assert.deepEqual([reis(order(t(5), t(9)), 3), reis(order(t(5), t(9)), 4), reis(order(t(5), t(9)), 14)], [[dag(5), dag(8)], [dag(5), dag(9)], [dag(5), dag(9)]]); assert.equal(v.verblijf(order(t(5), t(9))).nachten, 4); assert.equal(v.verblijf(order(t(5), t(9))).reis(1).weg, dag(9) + ' 14:00');
  assert.deepEqual(reis(order(t(-5), t(0)), 3), [dag(0), dag(0)], 'vandaag naar huis'); assert.equal(v.verblijf(order(t(-5), t(-1))), null, 'weer thuis: dan zoekt RTG daar niets meer');
  assert.deepEqual([reis(order(null, null), 1), reis(order(null, null, { vlucht: { bestemming: 'Porto', datum: dag(9), landt: dag(10) } }), 1)], [[dag(9), dag(10)], [dag(10), dag(11)]], 'zonder landingstijd de dag die we wel weten');
});

test('op uw bestemming: naar de luchthaven van RTG staat er de stad waar u verblijft, en naar huis niets', async () => {
  const vakken = [], document = { documentElement: { lang: 'nl' }, body: { dataset: {} }, createElement: () => vakken[vakken.push({ innerHTML: '', querySelectorAll: () => [] }) - 1] };
  const h = deel('vluchten-heelreis.js', 'RTGHeelReis', { $: () => ({ append() {} }), kies: label => '[' + label + ']', verbinding: { verblijf: () => ({ nachten: 3 }) } }, { document, RTGReisOverzicht: () => ({ toon: async () => {} }) });
  const order = (bestemming, stad, terug) => ({ id: bestemming, status: 'actief', terug, vlucht: { bestemming, stad } }); await h.onderMijn([order('RTG Airport', 'Ibiza', {}), order('Porto', 'Porto', null), order('Rome', undefined, null), order('RTG Airport', 'Ibiza', null)]);
  assert.deepEqual([...vakken[0].innerHTML.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]), ['Dagen in Ibiza', 'Dagen in Porto', 'Dagen in Rome']);
});

test('viel het antwoord op een aanvraag weg, dan gaat dezelfde sleutel nog eens mee; na een ja of een nee een nieuwe', async () => {
  let k = 0, uit, al = false, zegt; const gezien = [], weg = Object.assign(new Error('Er kwam geen antwoord.'), { onbekend: true }), nee = new Error('Vol.');
  const g = deel('vluchten-gevolgen.js', 'RTGVluchtGevolgen', { api: async (...wat) => { gezien.push(wat); if (uit) throw uit; return al ? { ok: true, herhaald: true } : { ok: true }; } }, { RTGIdem: naam => naam + '-' + (++k) });
  const vraag = async (hoe, van = '2027-01-10') => { uit = hoe; await g.vraagAnders({ soort: 'verblijf', personen: 2 }, { keuze: 'A:r', van, tot: '2027-01-12' }).then(t => { zegt = t; assert.ok(!hoe); }, e => { zegt = e.message; assert.equal(e, hoe); }); return gezien.at(-1)[1].idem; };
  const een = await vraag(weg); assert.deepEqual(JSON.parse(JSON.stringify(gezien[0])), ['/api/verblijf', { idem: een, supplierCode: 'A', roomId: 'r', aankomst: '2027-01-10', vertrek: '2027-01-12', personen: 2 }]);
  assert.deepEqual([await vraag(weg), await vraag(weg, '2027-01-11') === een, await vraag(null)], [een, false, een], 'dezelfde vraag houdt zijn sleutel, een andere heeft een eigen');
  assert.equal(zegt, 'Aangevraagd; de zaak bevestigt.');
  const twee = await vraag(nee), hoorde = zegt, drie = await vraag(null); assert.equal(new Set([een, twee, drie, await vraag(null)]).size, 4, 'er is geantwoord: de volgende vraag is een nieuwe'); assert.equal(hoorde, 'Vol.');
  /* het antwoord op de tweede tik is dat van de eerste: de zaak kan intussen nee gezegd hebben, dus staat er niet dat het nu is aangevraagd */
  const vier = await vraag(weg); assert.equal(zegt, 'Er kwam geen antwoord. Misschien is het toch gelukt: kijk eerst bij Mijn reizen voordat u iets anders aanvraagt.');
  al = true; assert.equal(await vraag(null), vier); assert.equal(zegt, 'Deze aanvraag deed u al. Kijk bij Mijn reizen hoe het ervoor staat.'); al = false; assert.notEqual(await vraag(null), vier, 'daarna is het weer een nieuwe aanvraag'); assert.equal(zegt, 'Aangevraagd; de zaak bevestigt.');
});

test('er is elders iets klaar: het tabblad ververst, maar niet over een voorstel of een ingevulde aanvraag heen', () => {
  let schermen, geladen = 0; const knoppen = [], veld = {}, body = { dataset: { vluchtTab: 'mijn' } }, leeg = () => ({}), document = { documentElement: { lang: 'nl' }, body, querySelectorAll: wat => { assert.equal(wat, '[data-or-ja],[data-heel-ja],[data-pol-stuur]'); return knoppen; } };
  deel('vluchten-order.js', 'RTGVluchtOrder', { $: id => veld[id] || null, herlaad: () => { geladen++; } }, { document, RTGVerbinding: leeg, RTGVluchtGevolgen: leeg, RTGReisZoek: leeg, RTGHeelReis: leeg, RTGOrderKaart: c => { schermen = c; return {}; } });
  const ververst = (tab = 'mijn') => { const was = geladen; schermen.ververs(tab); return geladen > was; };
  assert.deepEqual([ververst(), ververst('bord')], [true, false], 'alleen het tabblad waar u staat');
  knoppen.push({ disabled: true }); assert.equal(ververst(), true, 'de knop waarop u net tikte telt niet mee'); knoppen.push({ disabled: false }); assert.equal(ververst(), false, 'een voorstel wacht op uw akkoord'); knoppen.length = 0;
  veld['#chVraag'] = { disabled: false }; veld['#chBest'] = { value: '' }; assert.equal(ververst(), true, 'een lege aanvraag'); veld['#chBest'].value = 'Formentera'; assert.equal(ververst(), false, 'een ingevulde aanvraag');
  veld['#chVraag'].disabled = true; assert.equal(ververst(), true, 'die is net verstuurd');
});

test('Mijn reizen: inchecken kan alleen op een boeking die nog staat', async () => {
  const vak = { innerHTML: '' }, b = (id, status, vlucht) => ({ id, status, koffers: [], vlucht: Object.assign({ id: 'v' + id, nummer: 'N' + id, bestemming: 'Porto', datum: '2027-01-10', tijd: '10:00', soort: 'vertrek', status: 'inchecken' }, vlucht) });
  const boekingen = [b('a', 'geboekt'), b('b', 'geannuleerd'), b('c', 'geboekt', { geannuleerd: true }), b('d', 'geboekt', { status: 'gepland' }), b('e', 'geannuleerd', { status: 'gepland' }), b('f', 'geboekt', { status: 'boarding' })];
  const s = deel('vluchten-momenten.js', 'RTGVluchtMomenten', { $: () => vak, api: async () => ({ boekingen }), ORDER: { wacht: () => () => true, onderMijn() {} }, icoon: () => '', leeg: x => x }); await s.laadMijn();
  const kaarten = vak.innerHTML.split('<article').slice(1), per = Object.fromEntries(kaarten.map(k => [/boeking (\w)/.exec(k)[1], [/data-in=/.test(k), /Inchecken kan zodra/.test(k), /ds-detail__status">([^<]*)/.exec(k)[1]]]));
  assert.deepEqual(per, { a: [true, false, 'inchecken'], b: [false, false, 'geannuleerd'], c: [false, false, 'geannuleerd'], d: [false, true, 'gepland'], e: [false, false, 'geannuleerd'], f: [false, false, 'boarding'] });
});

test('Mijn reizen: wat u meeneemt is de lijst die op het scherm staat, ook als een ouder antwoord later komt', async () => {
  const vak = { innerHTML: '' }, onderweg = []; let lading = 0;
  const s = deel('vluchten-momenten.js', 'RTGVluchtMomenten', { $: () => vak, api: () => new Promise(k => onderweg.push(k)), ORDER: { wacht: () => { const mijn = ++lading; return () => mijn === lading; }, onderMijn() {} }, icoon: () => '', leeg: x => x });
  const antwoord = (...ids) => ({ boekingen: ids.map(id => ({ id, status: 'geboekt', koffers: [], vlucht: { id: 'v' + id, nummer: 'N' + id, bestemming: 'Porto', datum: '2027-01-10', tijd: '10:00', soort: 'vertrek', status: 'gepland' } })) });
  const eerste = s.laadMijn(), tweede = s.laadMijn(); onderweg[1](antwoord('a', 'b')); await tweede; onderweg[0](antwoord('a')); await eerste;
  assert.match(vak.innerHTML, /2 vluchten/); assert.deepEqual(s.mijn().boekingen.map(b => b.id), ['a', 'b']);
});
