/* Massapost (server/kern/rtmail-massa.js) en het kleine getal
   (server/kern/kleinaantal.js): de verzender van een draaiboekmail of nieuwsbrief
   ziet een aantal en nooit wie het kreeg of las (MARKETING.md par. 3.2 en 3.3).

   Hier de regel zelf en elke lezer apart, in het geheugen. Dat de routes hem ook
   echt gebruiken bewijst test/marketing-ontvangers-routes.test.js.
   Draai: node --test test/rtmail-massa.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const MASSA = require('../server/kern/rtmail-massa');
const klein = require('../server/kern/kleinaantal');

const ZAAK = 'kikunoi@rtmail';
const T0 = Date.parse('2026-12-20T09:00:00.000Z');
const lid = (i) => 'lid-' + i + '@rtmail';
let teller = 0;
const bericht = (v) => Object.assign({ id: 'm' + (++teller), van: ZAAK, naar: lid(1), onderwerp: 'Winterkaart',
  tekst: 'De kaart staat klaar.', soort: 'bericht', bron: 'zaak', at: new Date(T0).toISOString(), gelezen: null, vertrouwd: true }, v);
/* Een mailing zoals de motor hem bewaart: nieuwste eerst, elk een eigen bericht. */
const mailing = (n, v, stapMs = 200) => Array.from({ length: n }, (_, i) =>
  bericht(Object.assign({ naar: lid(i + 1), soort: 'zaakpost', at: new Date(T0 + i * stapMs).toISOString() }, v))).reverse();
const pub = (m) => ({ id: m.id, van: m.van, naar: m.naar, onderwerp: m.onderwerp, tekst: m.tekst, soort: m.soort, at: m.at,
  gelezen: m.gelezen, draad: m.draad || m.id });

test('1. een klein getal wordt woorden, nul en groot blijven een getal', () => {
  assert.deepEqual([0, 1, 4, 5, 120].map(klein.getal), [0, null, null, 5, 120]);
  assert.equal(klein.woorden(0, 'aangemelde klanten'), '0 aangemelde klanten');
  assert.equal(klein.woorden(1, 'aangemelde klanten'), 'minder dan 5 aangemelde klanten');
  assert.equal(klein.woorden(4, 'aangemelde klanten'), 'minder dan 5 aangemelde klanten');
  assert.equal(klein.woorden(5, 'aangemelde klanten'), '5 aangemelde klanten');
  // wat al weggelaten is wordt nooit alsnog een nul
  assert.equal(klein.getal(klein.getal(3)), null);
  assert.equal(klein.woorden(klein.getal(3), 'x'), 'minder dan 5 x');
  assert.deepEqual([undefined, 'x', -4, 6.9].map(klein.getal), [0, 0, 0, 6]);
  // waar ook nul een mens aanwijst: van 0 tot en met 4 altijd hetzelfde
  assert.deepEqual([0, 1, 4, 5, 120, null, undefined, 'x'].map(klein.vanaf), [null, null, null, 5, 120, null, null, null]);
  assert.deepEqual([0, 1, 4, null, 5].map((n) => klein.nogGeen(n, 'x')), ['nog geen 5 x', 'nog geen 5 x', 'nog geen 5 x', 'nog geen 5 x', '5 x']);
});

/* Mailings van voor 22 december 2026 dragen het echte getal nog in hun zin. */
test('1b. een oude zin met een klein getal wordt bij het lezen herschreven, al het andere blijft staan', () => {
  assert.equal(klein.zin('verstuurd via RTMAIL aan 3 aangemelde klanten'), 'verstuurd via RTMAIL aan minder dan 5 aangemelde klanten');
  assert.equal(klein.zin('verstuurd via RTMAIL aan 1 aangemelde klant'), 'verstuurd via RTMAIL aan minder dan 5 aangemelde klanten');
  assert.equal(klein.zin('verstuurde een nieuwsbrief aan 4 aangemelde(n)'), 'verstuurde een nieuwsbrief aan minder dan 5 aangemelden');
  assert.equal(klein.zin('verstuurde een nieuwsbrief aan 2 aangemelde leden'), 'verstuurde een nieuwsbrief aan minder dan 5 aangemelde leden');
  for (const t of ['verstuurd via RTMAIL aan 5 aangemelde klanten', 'verstuurd via RTMAIL aan 12 aangemelde klanten', 'verstuurde een nieuwsbrief aan 0 aangemelde(n)',
    klein.zin('aan 3 aangemelde klanten'), 'verstuurd via RTMAIL aan ' + klein.mailing(3, true).tekst, 'zette RTG-3 op tafel 4', '', null, undefined, 7]) {
    assert.equal(klein.zin(t), t);
  }
});

test('2. massapost hoort bij de ontvanger; gewone post bij allebei', () => {
  const massa = bericht({ soort: 'zaakpost' }), brief = bericht({ soort: 'nieuwsbrief' }), gewoon = bericht({});
  for (const m of [massa, brief]) {
    assert.equal(MASSA.inPostvak(m, lid(1)), true, 'de ontvanger houdt zijn post');
    assert.equal(MASSA.inPostvak(m, ZAAK), false, 'de verzender niet');
    assert.equal(MASSA.inPostvak(m, lid(2)), false);
  }
  assert.equal(MASSA.inPostvak(gewoon, ZAAK), true);
  assert.equal(MASSA.inPostvak(gewoon, lid(1)), true);
  assert.equal(MASSA.inPostvak(null, ZAAK), false);
  // wie zichzelf een testmail stuurt is ontvanger, en ziet hem dus
  assert.equal(MASSA.inPostvak(bericht({ soort: 'zaakpost', naar: ZAAK }), ZAAK), true);
});

test('3. de verzonden post toont een mailing als een regel met een aantal, zonder ontvanger of leesstand', () => {
  const post = [bericht({ naar: 'groot@rtmail', onderwerp: 'Bestelling' })].concat(mailing(12, { gelezen: '2026-12-20T10:00:00.000Z' }));
  const rij = MASSA.verzonden(post, ZAAK, pub);
  assert.equal(rij.length, 2);
  assert.equal(rij[0].naar, 'groot@rtmail', 'gewone post houdt zijn ontvanger');
  assert.equal(rij[0].massa, undefined);
  const m = rij[1];
  assert.equal(m.onderwerp, 'Winterkaart');
  assert.deepEqual(m.massa, { aantal: 12, tekst: '12 aangemelde klanten' });
  assert.equal(m.naar, null);
  assert.equal(m.gelezen, null);
  const lijf = JSON.stringify(m);
  assert.equal(/lid-\d/.test(lijf), false, 'geen adres');
  assert.equal(post.some((x) => lijf.includes('"' + x.id + '"')), false, 'geen nummer waarmee een bericht te openen is');
  assert.ok(m.id.startsWith('massa-') && m.draad === m.id);
});

test('3b. wat een ontvanger met de mail DEED staat ook niet in die regel: geen agendapunt, geen alias', () => {
  /* Maakt een lid van een mail een agendapunt, dan draagt haar bericht dat spoor. Een
     mailing toont het nieuwste bericht als regel, dus zonder deze regel las de zaak daar
     dat iemand iets met haar mail deed -- en bij een kleine mailing dus wie. */
  const ruim = (m) => Object.assign(pub(m), { workflow: m.workflow || [], viaAlias: m.viaAlias || null, antwoordOp: m.antwoordOp || null });
  const spoor = { workflow: [{ soort: 'agenda', id: 'a1', door: 'lid-3' }], viaAlias: 'post+winter@rtmail' };
  const [m] = MASSA.verzonden(mailing(6, spoor), ZAAK, ruim);
  assert.deepEqual([m.workflow, m.viaAlias, m.antwoordOp], [[], null, null]);
  const [gewoon] = MASSA.verzonden([bericht(Object.assign({ naar: 'groot@rtmail' }, spoor))], ZAAK, ruim);
  assert.deepEqual(gewoon.workflow, spoor.workflow, 'tegenproef: gewone post houdt zijn spoor');
});

test('4. onder de vijf staat er geen getal', () => {
  const [m] = MASSA.verzonden(mailing(4), ZAAK, pub);
  assert.deepEqual(m.massa, { aantal: null, tekst: 'minder dan 5 aangemelde klanten' });
  assert.equal(MASSA.verzonden(mailing(5), ZAAK, pub)[0].massa.aantal, 5);
});

/* Raakt de regel van een draaiboek te weinig klanten, dan reist dat als `aantalDicht` op
   elk bericht mee (MARKETING.md par. 3.3): wie later leest, kent de regel niet meer. */
test('4b. is het aantal dicht, dan blijft het dicht: klein of groot, en ook met een bericht zonder merk ertussen', () => {
  const DICHT = { aantal: null, tekst: 'aangemelde klanten; wij noemen geen aantal, want er vallen te weinig klanten binnen de regel van dit draaiboek, of juist erbuiten' };
  for (const n of [1, 4, 5, 40]) assert.deepEqual(MASSA.verzonden(mailing(n, { aantalDicht: true }), ZAAK, pub).map((r) => r.massa), [DICHT], n + ' ontvangers');
  for (const i of [0, 3, 5]) {
    const post = mailing(6, { aantalDicht: true });
    delete post[i].aantalDicht;
    assert.deepEqual(MASSA.verzonden(post, ZAAK, pub).map((r) => r.massa), [DICHT], 'bericht ' + i + ' zonder merk');
  }
  assert.deepEqual(MASSA.mailings(mailing(6, { aantalDicht: true }), ZAAK, pub).map((r) => r.massa), [DICHT], 'ook in de export');

  // de echte post: het merk wordt bewaard, breekt het zegel niet en gaat niet naar de ontvanger
  const db = { data: {} };
  const rtmail = require('../server/kern/rtmail')({ db, save: () => {}, crypto: require('node:crypto'), integriteitSleutel: Buffer.alloc(32, 7) });
  for (let i = 1; i <= 6; i++) rtmail.stuur({ van: ZAAK, naar: lid(i), onderwerp: 'Winterkaart', tekst: 'De kaart.', soort: 'zaakpost', bron: 'zaak', aantalDicht: true });
  assert.deepEqual(rtmail.verzonden(ZAAK).map((r) => r.massa), [DICHT]);
  const [mijn] = rtmail.postvak(lid(2));
  assert.equal('aantalDicht' in mijn, false);
  assert.equal(mijn.veiligheid.integriteit, 'ongeschonden');
  const gewoon = rtmail.stuur({ van: ZAAK, naar: lid(1), onderwerp: 'x', tekst: 'y', bron: 'zaak' });
  assert.equal('aantalDicht' in gewoon, false, 'andere post draagt het merk niet');
});

test('5. een andere tekst, soort of een later moment is een andere mailing', () => {
  const later = mailing(6).map((m) => Object.assign({}, m, { id: 'l' + m.id, at: new Date(Date.parse(m.at) + 10 * 60000).toISOString() }));
  const rij = MASSA.verzonden(later.concat(mailing(7)), ZAAK, pub);
  assert.deepEqual(rij.map((r) => r.massa.aantal), [6, 7], 'dezelfde tekst tien minuten later telt apart');
  const ander = MASSA.verzonden(mailing(5, { tekst: 'Iets anders.' }).concat(mailing(6)), ZAAK, pub);
  assert.deepEqual(ander.map((r) => r.massa.aantal), [5, 6]);
  const soort = MASSA.verzonden(mailing(5, { soort: 'nieuwsbrief' }).concat(mailing(6)), ZAAK, pub);
  assert.deepEqual(soort.map((r) => r.massa.aantal), [5, 6]);
  // een verzendlus van minuten blijft een mailing: elk bericht telt tegen het vorige
  assert.deepEqual(MASSA.verzonden(mailing(40, {}, 30000), ZAAK, pub).map((r) => r.massa.aantal), [40]);
});

test('6. een volle lijst knipt een mailing niet halverwege, en andermans post telt niet mee', () => {
  const vreemd = mailing(3, { van: 'andere@rtmail' });
  const post = [];
  mailing(9).forEach((m, i) => { post.push(m); if (vreemd[i]) post.push(vreemd[i]); });
  const rij = MASSA.verzonden(post.concat(bericht({ onderwerp: 'Ouder' })), ZAAK, pub, 1);
  assert.equal(rij.length, 1);
  assert.equal(rij[0].massa.aantal, 9);
  assert.deepEqual(MASSA.mailings(post.concat(bericht({ onderwerp: 'Ouder' })), ZAAK, pub).map((r) => r.massa.aantal), [9], 'alleen de mailings');
});

/* De echte postmodules, op een eigen opslag. */
function kantoor(berichten) {
  const db = { data: { rtmail: { berichten } } };
  const save = () => {};
  const verstuurd = [];
  const rtmail = { SYSTEEM: 'rtg@rtmail', stuur: (v) => { verstuurd.push(v); return { id: 'nieuw' }; }, publiek: pub, publiekBericht: pub };
  const vak = require('../server/kern/rtmail-vak')({ db, save, rtmail });
  const vakken = {};
  const inst = require('../server/kern/rtmail-inst')({ save, rtmail, nu: () => new Date(T0).toISOString(), busVan: (a) => String(a).split('@')[0],
    vakInst: (adres, maak) => vakken[adres] || (maak ? (vakken[adres] = {}) : {}), kap: (t, n) => String(t || '').slice(0, n) });
  return { db, vak, verstuurd, inst, draad: require('../server/kern/rtmail-draad')({ db, save, rtmail, vak }) };
}
const vind = (v) => (Array.isArray(v) ? v : (v && v.berichten) || []);

test('7. mappen, zoeken en gesprekken: de verzender vindt zijn mailing niet per ontvanger, de ontvanger wel', () => {
  const k = kantoor(mailing(6).concat(bericht({ naar: 'groot@rtmail', onderwerp: 'Bestelling', tekst: 'Winterkaart papier graag.' })));
  assert.deepEqual(vind(k.vak.lijst(ZAAK, { limit: 50 })).map((m) => m.onderwerp).filter((o) => o === 'Winterkaart'), []);
  const zoek = vind(k.vak.zoek(ZAAK, 'winterkaart'));
  assert.deepEqual(zoek.map((m) => m.onderwerp), ['Bestelling'], 'zoeken vindt gewone post, geen ontvangers');
  assert.equal(vind(k.vak.zoek(lid(3), 'winterkaart')).length, 1, 'de ontvanger vindt zijn eigen exemplaar');
  const g = k.draad.lijst(ZAAK, {});
  assert.equal(JSON.stringify(g).includes('lid-'), false, 'geen gesprek per ontvanger');
  const los = k.db.data.rtmail.berichten.find((m) => m.naar === lid(2));
  assert.match(k.draad.draad(ZAAK, los.id).error, /niet in dit postvak/);
  assert.equal(k.draad.draad(lid(2), los.id).aantal, 1);
});

test('8. wie zelf terugschrijft: dat gesprek toont waarop hij antwoordt, en alleen dat', () => {
  const post = mailing(6);
  const van3 = post.find((m) => m.naar === lid(3));
  const antwoord = bericht({ van: lid(3), naar: ZAAK, onderwerp: 'Re: Winterkaart', tekst: 'Graag een tafel.', draad: van3.id,
    at: new Date(T0 + 3600000).toISOString() });
  const k = kantoor([antwoord].concat(post));
  const d = k.draad.draad(ZAAK, antwoord.id);
  assert.deepEqual(d.berichten.map((m) => m.id), [van3.id, antwoord.id]);
  assert.equal(d.buitenBeeld, 0, 'en er staat niet dat u hier geen afzender van bent');
  // een ander lid dat in dezelfde draad wordt gemengd geeft niets vrij
  const vreemd = bericht({ van: lid(4), naar: ZAAK, onderwerp: 'Re: Winterkaart', draad: post.find((m) => m.naar === lid(5)).id,
    at: new Date(T0 + 7200000).toISOString() });
  const k2 = kantoor([vreemd].concat(post));
  const d2 = k2.draad.draad(ZAAK, vreemd.id);
  assert.deepEqual(d2.berichten.map((m) => m.id), [vreemd.id]);
  assert.equal(d2.buitenBeeld, 1);
});

test('9. een afwezigheidsantwoord gaat niet naar de verzender van massapost', () => {
  const k = kantoor([]);
  const gezet = k.inst.zetAfwezig(lid(1), { aan: true, tekst: 'Ik ben er even niet.' });
  assert.equal(gezet && gezet.error, undefined, JSON.stringify(gezet));
  assert.equal(k.inst.afwezigAntwoord(lid(1), bericht({ soort: 'zaakpost' })), null);
  assert.equal(k.inst.afwezigAntwoord(lid(1), bericht({ soort: 'nieuwsbrief' })), null);
  assert.equal(k.verstuurd.length, 0, 'anders weet de zaak wie haar mailing kreeg');
  k.inst.afwezigAntwoord(lid(1), bericht({}));
  assert.equal(k.verstuurd.length, 1, 'gewone post krijgt nog steeds antwoord');
});

/* Support leest de draden die op antwoord wachten uit het hele postvak. Een
   mailing telde daar per ontvanger mee en duwde de eigen antwoorden van de zaak
   uit het venster van 200: een beantwoorde vraag kwam dan opnieuw als onbeantwoord
   op de balie. */
test('10. een grote mailing verdringt de eigen antwoorden niet uit de wachtende draden', async () => {
  // "wie schreef het laatst" gaat op de klok: wacht tot die een tel verder is, en geen tel langer
  const even = async () => { const t = Date.now(); while (Date.now() === t) await new Promise(setImmediate); };
  const db = { data: {} };
  const rtmail = require('../server/kern/rtmail')({ db, save: () => {}, crypto: require('node:crypto') });
  const vraag = rtmail.stuur({ van: 'gast@rtmail', naar: ZAAK, onderwerp: 'Tafel', tekst: 'Is er plek voor vier?', bron: 'lid' });
  await even();
  rtmail.stuur({ van: ZAAK, naar: 'gast@rtmail', onderwerp: 'Re: Tafel', tekst: 'Zeker.', antwoordOp: vraag.id, bron: 'zaak' });
  const post = require('../server/opzet/kanalentoegang-post')({ rtmail: () => rtmail });
  assert.deepEqual(post.postdraden('KIKUNOI'), [], 'beantwoord');
  for (let i = 0; i < 230; i++) rtmail.stuur({ van: ZAAK, naar: lid(i), onderwerp: 'Winterkaart', tekst: 'De kaart staat klaar.', soort: 'zaakpost', bron: 'zaak' });
  assert.deepEqual(post.postdraden('KIKUNOI'), [], 'nog steeds beantwoord na 230 mails');
  assert.deepEqual(rtmail.verzonden(ZAAK, { limit: 50 }).map((m) => (m.massa ? m.massa.aantal : m.onderwerp)), [230, 'Re: Tafel']);
  rtmail.stuur({ van: lid(7), naar: ZAAK, onderwerp: 'Re: Winterkaart', tekst: 'Graag twee plaatsen.', bron: 'lid' });
  assert.deepEqual(post.postdraden('KIKUNOI').map((d) => d.vraag), ['Graag twee plaatsen.'], 'een nieuwe vraag wacht wel');
});

/* Hier gaan bytes echt weg (kern/rtmail-bewaar.js). Zonder de regel voor
   massapost zou een zaak met een bewaartermijn van dagen de post van haar klanten
   vernietigen, en zou haar export een ontvangerslijst zijn. */
test('11. opruimen en de export van de verzender raken geen exemplaar van een ontvanger', () => {
  const oud = { at: new Date(Date.now() - 10 * 86400e3).toISOString() };
  const db = { data: { rtmail: { berichten: mailing(6, oud).concat(bericht(Object.assign({ naar: 'groot@rtmail', onderwerp: 'Bestelling' }, oud))) } } };
  const recht = { poort: () => ({ ok: true }), mag: () => ({ ok: true }), log: () => {} };
  const bewaar = require('../server/kern/rtmail-bewaar')({ db, save: () => {}, rtmail: {}, recht, zelfdeMens: () => false });
  const uit = bewaar.exporteer(ZAAK, ZAAK, { reden: 'Jaarstukken' }).berichten;
  assert.deepEqual(uit.map((x) => [x.onderwerp, x.naar]), [['Bestelling', 'groot@rtmail'], ['Winterkaart', null]]);
  assert.deepEqual(uit[1].massa, { aantal: 6, tekst: '6 aangemelde klanten' });
  bewaar.zetTermijn(ZAAK, ZAAK, 3, 'Drie dagen is genoeg');
  assert.equal(bewaar.ruimOp(ZAAK, ZAAK, 'Opruimen').verwijderd, 1, 'alleen de eigen gewone post');
  assert.deepEqual(db.data.rtmail.berichten.map((x) => x.naar).sort(), [1, 2, 3, 4, 5, 6].map(lid), 'elk lid houdt zijn exemplaar');
  bewaar.zetTermijn(lid(2), lid(2), 3, 'Mijn eigen postvak');
  assert.equal(bewaar.ruimOp(lid(2), lid(2), 'Opruimen').verwijderd, 1);
  assert.deepEqual(db.data.rtmail.berichten.map((x) => x.naar).sort(), [1, 3, 4, 5, 6].map(lid), 'en ruimt alleen het zijne op');
});
