/* WAT PAST ER LANGS EEN UITGANG (server/kern/marketing/uitgangregels.js).

   De balie zegt voor het goedkeuren of een tekst past. Dat kan alleen eerlijk als haar
   getallen die van de ontvangende kant zijn. Deze toets stuurt daarom per uitgang een
   tekst van precies de maat en een van een teken meer door de ECHTE ontvanger, en legt
   de uitkomst naast het oordeel van de balie: past het volgens de balie, dan komt elk
   teken aan; past het niet, dan zou de ontvanger er iets afhalen of het weigeren.
   Schuift een ontvanger zijn maat, dan zakt deze toets.
   Draai: node --test test/marketing-uitgangregels.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const R = require('../server/kern/marketing/uitgangregels');
const huislink = require('../public/shared/huislink');

const v = (uitgang, concept, soort) => ({ uitgang, soort: soort || 'post', concept });
const past = (uitgang, concept, soort) => R.past(v(uitgang, concept, soort)).length === 0;
const scho = (x, n) => String(x == null ? '' : x).trim().slice(0, n);

/* Precies de maat komt heel aan en past; een teken meer niet, en dat zegt de balie. */
async function naast(uitgang, bezorg) {
  const max = R.LENGTE[uitgang];
  const net = 'a'.repeat(max), over = 'a'.repeat(max + 1);
  assert.equal(await bezorg(net), net, uitgang + ': precies ' + max + ' tekens moet heel aankomen');
  assert.equal(past(uitgang, net), true);
  assert.notEqual(await bezorg(over), over, uitgang + ': de ontvanger neemt meer aan dan de balie denkt; zet de maat gelijk');
  assert.equal(past(uitgang, over), false);
  assert.match(R.past(v(uitgang, over))[0].regel, new RegExp(max + ' tekens; dit zijn er ' + (max + 1)));
}

test('1. gastchat: de maat van de communicatiekern', async () => {
  const { maakComm } = require('../server/kern/comm');
  const wie = require('../server/kern/comm/wie');
  const db = { data: { guestChats: {} } };
  const comm = maakComm({ db, save: () => {}, crypto, naamVan: wie.maakNaam({ codenaamVan: () => 'Amberen Vos', zaakNaam: () => 'Zaak' }) });
  const gast = require('../server/kern/comm/gast').maakCommGast({ db, save: () => {}, comm });
  await naast('gastchat', (tekst) => { gast.stuurZaak('ZAAK', 'user-1', 'Receptie', tekst, 'Marta'); return gast.berichten('ZAAK', 'user-1', 'Receptie').at(-1).text; });
});

test('2. een antwoord op De Salon: de maat van een reactie', async () => {
  const post = { id: 1, authorKey: 'user-1', comments: [] };
  const r = require('../server/kern/salon/reacties')({ db: { data: {} }, save: () => {}, liveCodename: () => 'Codenaam', salon: { postMet: () => post, magLezen: () => true } });
  await naast('salonreacties', async (tekst) => (await r.reageer({ key: 'user-1' }, 1, tekst)).reactie.text);
});

test('3. een reactie in de Mall: de maat van een aanvraag', async () => {
  const zaak = { code: 'ZAAK', name: 'Proefzaak', type: 'beauty', city: 'Ibiza' };
  await naast('aanvragen', async (tekst) => {
    const data = { mallAanvragen: [], vakOffertes: [], suppliers: [zaak] }, mag = { actueel: () => true };
    const api = require('../server/kern/mall/aanvragen')({ db: { data }, crypto, bewerkCollectie: (vorm, werk) => werk(data), save: () => {},
      plek: { plekVan: (x) => ({ stad: x.stad }), bereikVan: () => ({}), bedient: () => true } }).mallAanvragen;
    const gezet = await api.plaats('lid', 'Codenaam', { sleutel: 'een', wat: 'Een behandeling', plek: 'Ibiza', verdieping: 'beauty' }, mag);
    assert.ok(gezet.aanvraag, JSON.stringify(gezet));
    const a = gezet.aanvraag;
    return (await api.reageer(zaak, a.id, { versie: a.versie, tekst }, undefined, mag)).aanvraag.reacties[0].tekst;
  });
});

test('4. een mail: onderwerp en tekst komen heel in het concept', () => {
  const schrijf = require('../server/kern/rtmail-schrijf')({ db: { data: {} }, save: () => {}, crypto, rtmail: {}, vrij: () => true, teamOpAdres: () => null });
  const bewaar = (concept) => { const d = R.mailDelen(concept); const r = schrijf.bewaar('zaak@rtg', d); return { d, c: r.concept }; };
  const net = 'Onderwerp: ' + 'o'.repeat(R.REGEL) + '\n\nDe tekst.';
  const { d, c } = bewaar(net);
  assert.equal(c.onderwerp, d.onderwerp);
  assert.equal(c.tekst, 'De tekst.');
  assert.equal(past('rtmail', net, 'mail'), true);
  const over = 'Onderwerp: ' + 'o'.repeat(R.REGEL + 1) + '\n\nDe tekst.';
  const lang = bewaar(over);
  assert.notEqual(lang.c.onderwerp, lang.d.onderwerp);
  assert.match(R.past(v('rtmail', over, 'mail'))[0].regel, /onderwerp is hooguit 160 tekens; dit zijn er 161/);
  assert.deepEqual(R.past(v('rtmail', 'Onderwerp: \n\ntekst', 'mail')).map((t) => t.id), ['onderwerp']);
  assert.deepEqual(R.past(v('rtmail', 'Onderwerp: alleen dit', 'mail')).map((t) => t.id), ['leeg']);
  /* Zonder onderwerpregel is de eerste regel het onderwerp en blijft hij in de tekst staan. */
  assert.deepEqual(R.mailDelen('Welkom terug\nTot zo.'), { onderwerp: 'Welkom terug', tekst: 'Welkom terug\nTot zo.' });
});

test('5. een pagina: kop, tekst en knop komen heel uit de schoonmaak van de site', () => {
  const { schoonBlok } = require('../server/kern/webmaker-schoon')({ scho, crypto });
  const heel = (concept) => R.paginaBlokken(concept).map((b) => { const s = schoonBlok(b); for (const k of Object.keys(b)) assert.equal(s[k], b[k], k); return b.type; });
  const link = '/apps/mijnmall.html?postvan=KIKUNOI';
  const net = '# ' + 'k'.repeat(R.REGEL) + '\n' + 't'.repeat(3000) + '\nAanmelden: ' + link;
  assert.deepEqual(heel(net), ['kop', 'tekst', 'knop']);
  assert.equal(past('website', net, 'pagina'), true);
  assert.throws(() => heel('# ' + 'k'.repeat(R.REGEL + 1)));
  assert.match(R.past(v('website', '# ' + 'k'.repeat(161) + '\nx', 'pagina'))[0].regel, /kop is hooguit 160/);
  /* Alleen een adres dat het huis zelf maakt wordt een knop; de rest blijft tekst. */
  assert.deepEqual(R.paginaBlokken('Lees: https://voorbeeld.nl').map((b) => b.type), ['tekst']);
  assert.deepEqual(R.paginaBlokken('Aanmelden: /apps/app.html?x=1').map((b) => b.type), ['tekst']);
  assert.equal(huislink.is(link), true);
});

test('6. beschrijving en trefwoorden: wat de site niet aanneemt, zegt de balie vooraf', () => {
  const web = require('../server/kern/webmaker-vindbaar');
  const max = web.BESCHRIJVING_MAX, woorden = (n) => Array.from({ length: n }, (_, i) => 'woord' + i).join(', ');
  assert.equal(past('website', 'Beschrijving: ' + 'b'.repeat(max) + '\nTrefwoorden: ' + woorden(web.TREFWOORDEN_MAX), 'vindbaar'), true);
  const treffer = (concept) => R.past(v('website', concept, 'vindbaar')).map((t) => t.id);
  assert.deepEqual(treffer('Beschrijving: ' + 'b'.repeat(max + 1)), ['beschrijving']);
  assert.deepEqual(treffer('Trefwoorden: ' + woorden(web.TREFWOORDEN_MAX + 1)), ['trefwoorden']);
  /* Een koppelteken mag volgens de site zelf, en dan ook volgens de balie. */
  for (const woord of ['sake-proeverij', 'nabij Kyoto', 'wijn & kaas', '<script>', 'x'])
    assert.equal(treffer('Trefwoorden: ' + woord).length === 0, !!web.schoonTerm(woord), woord);
  assert.deepEqual(treffer('Beschrijving: goed\nOpeningstijden: elke dag'), ['regels']);
  assert.deepEqual(treffer('\n'), ['leeg']);
});

test('7. bij geleend beeld telt de naamregel mee in de lengte', () => {
  const beeld = { src: '/media/x.jpg', naam: 'Zilveren Reiger' };
  const regel = R.metNaam('', beeld).length;
  assert.match(R.metNaam('Tekst', beeld), /^Tekst\n\nBeeld: Uit De Salon · Zilveren Reiger$/);
  const net = 'a'.repeat(R.LENGTE.salon - regel);
  assert.deepEqual(R.past(v('salon', net), beeld), []);
  assert.match(R.past(v('salon', net + 'a'), beeld)[0].regel, /met de naam onder het beeld meegeteld/);
  assert.deepEqual(R.past(v('salon', net + 'a'), null), [], 'zonder beeld past dezelfde tekst wel');
  assert.equal(R.metNaam('Tekst', { src: '/media/x.jpg' }), 'Tekst', 'eigen beeld draagt geen naam');
});

test('8. een factuurplan dat niet te boeken is, is niet goed te keuren; het totaal volgt de regels', () => {
  const PLAN = require('../server/kern/facturatie/plan');
  const goed = PLAN.tekst({ koper: 'Gouden Vos', omschrijving: 'Diner', aantal: 2, stuk: 12.5 });
  assert.equal(past('facturen', goed, 'factuur'), true);
  assert.match(R.netjes('factuur', goed.replace('Aantal: 2', 'Aantal: 3')), /Totaal inclusief btw: 37,50$/);
  assert.equal(past('facturen', goed.replace('Aantal: 2', 'Aantal: twee'), 'factuur'), false);
  assert.match(R.past(v('facturen', 'gewoon een zin', 'factuur'))[0].regel, /niet te boeken/);
  /* De manager kan de omschrijving wijzigen; een prijs zonder btw komt daar niet alsnog door. */
  for (const o of ['consult excl. 21% btw', 'consult, btw komt er nog bij', 'consult netto']) {
    assert.match(String((R.past(v('facturen', goed.replace(/Omschrijving: .*/, 'Omschrijving: ' + o), 'factuur'))[0] || {}).regel), /niet te boeken: in de omschrijving staat ".*inclusief btw/, o);
  }
  assert.equal(R.netjes('factuur', 'gewoon een zin'), 'gewoon een zin');
  assert.equal(R.netjes('post', 'x\n\n'), 'x\n\n');
});

/* Wie op de kaart alleen het totaal wijzigde (240 werd 200), zag zijn getal zonder een woord terugspringen, en 3 x 80
   werd geboekt. En "€ 75,-" was op de kaart geen prijs, terwijl de opdracht dat wel leest (tot 27 december 2026). */
test('8b. een ingetikt totaal dat niet past blijft staan met de reden, en de prijs op de kaart leest als in een opdracht', () => {
  const PLAN = require('../server/kern/facturatie/plan'), TOTAAL = 'Totaal inclusief btw: ', PRIJS = 'Prijs per stuk inclusief btw: ';
  const kaart = PLAN.tekst({ koper: 'Gouden Vos', omschrijving: 'consult', aantal: 3, stuk: 80 });
  const zet = (label, waarde, van = kaart) => van.split('\n').map((r) => (r.startsWith(label) ? label + waarde : r)).join('\n');
  const eind = (concept, vorig = kaart) => { const na = R.netjes('factuur', concept, vorig); return [na, (R.past(v('facturen', na, 'factuur'))[0] || {}).regel || null]; };

  const fout = zet(TOTAAL, '200,00'), [staat, reden] = eind(fout);
  assert.equal(staat, fout, 'zijn getal blijft staan');
  assert.match(reden, /niet te boeken: er staat "200,00" als totaal, en 3 x 80,00 is 240,00\. Pas het aantal of de prijs per stuk aan/);
  assert.match(PLAN.uitTekst(fout).error, /er is niets geboekt$/, 'ook de uitgang boekt het niet');
  assert.deepEqual(eind(fout, fout), [fout, reden], 'nog eens bewaren verandert daar niets aan');
  assert.deepEqual(eind(zet(TOTAAL, '240,00', fout), fout), [kaart, null], 'terugzetten kan');
  assert.deepEqual(eind(zet(PRIJS, '75,00', fout), fout), [zet(PRIJS, '75,00', zet(TOTAAL, '225,00')), null], 'en de raad werkt: prijs aangepast, totaal uitgerekend');
  for (const t of ['weet ik niet', '1,200', '240 200', '-240']) assert.equal(eind(zet(TOTAAL, t))[0], zet(TOTAAL, t), t);
  for (const t of ['240', '€ 240,-', '240,00 euro']) assert.deepEqual(eind(zet(TOTAAL, t)), [kaart, null], t);
  assert.deepEqual(eind(kaart.split('\n').slice(0, 4).join('\n')), [kaart, null], 'zonder de regel rekent de balie het uit');
  assert.deepEqual(eind(zet(TOTAAL, '')), [kaart, null], 'en met een lege regel ook');
  /* Wie de prijs of het aantal wijzigt en het totaal laat staan, hoeft niet te rekenen. */
  assert.deepEqual(eind(zet('Aantal: ', '2')), [zet('Aantal: ', '2', zet(TOTAAL, '160,00')), null]);
  assert.match(eind(zet(PRIJS, '75,00', zet(TOTAAL, '200,00')))[1], /"200,00" als totaal, en 3 x 75,00 is 225,00/);
  assert.deepEqual(eind(zet('Aantal: ', '2', zet('Aantal: ', '2,5')), zet('Aantal: ', '2,5')), [zet('Aantal: ', '2', zet(TOTAAL, '160,00')), null], 'ook na een aantal dat niet te lezen was');

  for (const p of ['75', '75,-', '€ 75,-', '€75', '75 euro', '75,00 euro', 'EUR 75', '75,- euro', '75 €']) {
    assert.deepEqual(eind(zet(PRIJS, p)), [zet(PRIJS, '75,00', zet(TOTAAL, '225,00')), null], p);
  }
  for (const p of ['1,200', '80 50', '-5', 'gratis', '0', '', '€', '75 dollar', '75%', '80 of 90 euro']) {
    assert.deepEqual([eind(zet(PRIJS, p))[0], /prijs per stuk is niet te lezen/.test(eind(zet(PRIJS, p))[1])], [zet(PRIJS, p), true], p || 'leeg');
  }
});

test('9. een moment telt alleen met een tijdzone, in welke schrijfwijze ook', () => {
  const t = Date.now() + 40 * 3600000, z = (uren) => new Date(t + uren * 3600000).toISOString().slice(0, 19), wil = new Date(z(0) + 'Z').toISOString();
  for (const m of [z(0) + 'Z', z(0) + 'z', z(0) + '.000Z', z(1) + '+01:00', z(-5) + '-05:00', z(5.5) + '+05:30', z(1) + '+0100'])
    assert.deepEqual(R.momentVoor('salon', m), { moment: wil }, m);
  for (const m of [z(0), z(0).slice(0, 16), z(0).slice(0, 10), z(0).replace('T', ' ')]) {
    const r = R.momentVoor('salon', m);
    assert.equal(r.status, 400, m); assert.match(r.error, /tijdzone[\s\S]*laad de pagina opnieuw/, m);
  }
  /* Wat al bewaard stond is altijd met tijdzone weggeschreven, en leeg blijft gewoon nu. */
  assert.deepEqual(R.momentVoor('salon', undefined, wil), { moment: wil });
  assert.deepEqual(R.momentVoor('salon', '', wil), { moment: null });
});
