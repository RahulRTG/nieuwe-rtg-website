/* EEN GEGRONDE MELDING OVER EEN KINDPROFIEL (30 december 2026): de ouder hoort vanzelf dat er iets
   is weggehaald, met bezwaar bij een ander mens; raakt het een volwassene uit het gezin, dan gaat er
   niets vanzelf uit en beslist een medewerker op naam. Langs de echte routes, elke stap twee keer. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const lusFixture = require('./lib/lus-fixture');
const { gezinAanAccount } = require('./gezinaccount');

const FOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const REDEN = 'Een vernederende tekst over een klasgenoot.', TITEL = 'Een melding over uw kind';
let f, melder;
test.before(async () => { f = await lusFixture('kindmelding', { RTF_GEZIN_ACCOUNTPLICHT: '1' }); melder = await f.lid('De Melder'); });
test.after(() => f && f.klaar());

const rij = async t => (await f.ok('/api/office/moderatie', {}, t)).wachtrij;
const beslis = (soort, id, besluit, t, extra) => f.post('/api/office/moderatie/beslis', { soort, id, besluit, reden: REDEN, ...extra }, t);
const post = async (wie, titel = TITEL) => (await f.ok('/api/notifications', {}, wie.token)).notifications.filter(n => n.title === titel);
async function gezin() {
  const g = await gezinAanAccount(f.base, { kind: { naam: 'Noor', geboortedatum: '2013-04-04' } });
  g.sleutel = 'rtf:' + g.code + ':' + g.kind.profiel.id; g.als = { code: g.code, token: g.kind.token };
  return g;
}
const verhaal = g => f.ok('/api/rtf/social/story/post', { ...g.als, foto: FOTO, tekst: 'Kijk wat een sukkel' });
const verhalen = async g => (await f.ok('/api/rtf/social/stories', g.als)).stories;
const bord = async g => (await (await fetch(f.base + '/api/foundation/gezin/' + g.code + '/berichten', { headers: { Authorization: 'Bearer ' + g.kind.token } })).json()).berichten.map(b => b.tekst).join('\n');
let nr = 0;
async function gemeld(g, meld) { // de rij van precies deze melding
  const reden = 'Pest mijn kind ' + (++nr);
  await (meld ? meld(reden) : f.ok('/api/member/report', { key: g.sleutel, reden }, melder.token));
  return (await rij(f.een)).find(x => x.soort === 'persoon' && x.tekst === reden);
}

test('1. gegrond: het verhaal weg, een bericht aan de ouder, en bezwaar bij een ander mens', async () => {
  const g = await gezin(), vreemd = await gezin(); await verhaal(g);
  const r = await gemeld(g);
  assert.deepEqual([r.gezin, r.heeftVerhaal, r.verhaal], [true, true, 'Kijk wat een sukkel']);
  assert.equal((await beslis('persoon', r.id, 'weghalen', f.een, { maatregel: { soort: 'schorsing', dagen: 7 } })).status, 409, 'een kind schorsen kan niet');
  assert.equal((await beslis('persoon', r.id, 'weghalen', f.een, { reden: 'kort' })).status, 400);
  assert.ok([401, 403].includes((await beslis('persoon', r.id, 'weghalen', g.ouder.token)).status));
  assert.equal((await verhalen(g)).length, 1, 'na al die weigeringen staat alles er nog');
  const twee = await Promise.all([1, 2].map(() => beslis('persoon', r.id, 'weghalen', f.een)));
  assert.equal(twee.filter(x => x.status === 200).length, 1, 'een dubbele klik is een besluit');
  assert.equal((await verhalen(g)).length, 0);

  // ZAKT OP: moderatie-besluit.js zonder thuis.gegrond
  const b = await post(g.ouder); assert.equal(b.length, 1);
  assert.match(b[0].body, /inhoud weggehaald.*bezwaar.*hulp/);
  assert.ok(!/\bNoor\b/.test(JSON.stringify(b)) && !JSON.stringify(b).includes(melder.codenaam), 'geen naam van het kind, en niet wie meldde');
  assert.match(await bord(g), /RTG heeft je verhaal weggehaald/);
  const id = b[0].link.split('#bezwaar=gezin.')[1], stand = t => f.post('/api/bezwaar/stand', { soort: 'gezin', id }, t);
  const s = (await stand(g.ouder.token)).body.besluit;
  assert.deepEqual([s.reden, s.gezin.weggehaald, s.magBezwaar], [REDEN, true, true]);
  assert.ok(!/Pest mijn kind|Noor/.test(JSON.stringify(s)) && !JSON.stringify(s).includes(melder.codenaam), 'de ouder leest de melding zelf niet');
  for (const t of [melder.token, vreemd.ouder.token]) assert.equal((await stand(t)).status, 404, 'alleen de eigen ouder');
  const maak = () => f.post('/api/bezwaar', { soort: 'gezin', id, tekst: 'Het ging over een pop, niet over een kind.' }, g.ouder.token);
  assert.deepEqual([(await maak()).status, (await maak()).status], [200, 409]);
  assert.equal((await beslis('gezin', id, 'terugzetten', f.een)).status, 403, 'niet dezelfde medewerker');
  assert.equal((await beslis('gezin', id, 'terugzetten', f.twee)).status, 200);
  assert.equal((await verhalen(g)).length, 1, 'het verhaal staat er weer');
  assert.equal((await post(g.ouder)).length, 2, 'de ouder hoort de uitslag');
});

test('2. zonder verhaal kan gegrond ook; niet gegrond zegt niets; een los lid valt hier niet onder', async () => {
  const g = await gezin(), a = await gemeld(g);
  assert.equal(a.heeftVerhaal, undefined);
  assert.equal((await beslis('persoon', a.id, 'weghalen', f.een)).status, 409, 'er is niets om weg te halen');
  assert.equal((await beslis('persoon', a.id, 'afgehandeld', f.een)).status, 200);
  assert.equal((await post(g.ouder)).length, 0);
  const b = await gemeld(g);
  assert.equal((await beslis('persoon', b.id, 'gegrond', f.een)).body.ouder, 'verteld');
  assert.match((await post(g.ouder))[0].body, /Er is niets weggehaald/);
  const lid = await f.lid('Gewoon Lid'), key = (await f.ok('/api/office/balie/zoek', { codenaam: lid.codenaam }, f.een)).treffers[0].id;
  const c = await gemeld(null, reden => f.ok('/api/member/report', { key: 'user-' + key, reden }, melder.token));
  assert.equal((await beslis('persoon', c.id, 'gegrond', f.een)).status, 400);
});

test('3. raakt het een volwassene uit het gezin, dan geen bericht maar een taak voor een mens', async () => {
  const vinkje = await gezin(), binnen = await gezin(), loopt = await gezin(), zelf = await gezin();
  // ZAKT OP: moderatie-gezin.js waarom() die een van deze vier vergeet
  const gevallen = [];
  gevallen.push([vinkje, await gemeld(vinkje), { betrokken: true }, /beschermzaak/]);
  gevallen.push([binnen, await gemeld(binnen, reden => f.ok('/api/rtf/social/report', { ...binnen.als, key: binnen.sleutel, reden })), {}, /uit het gezin zelf/]);
  const id = (await f.ok('/api/office/balie/zoek', { codenaam: loopt.ouder.codenaam }, f.een)).treffers[0].id;
  await f.ok('/api/member/report', { key: 'user-' + id, reden: 'Schreeuwt tegen het kind' }, melder.token);
  gevallen.push([loopt, await gemeld(loopt), {}, /loopt al een melding/]);
  gevallen.push([zelf, await gemeld(zelf, reden => f.ok('/api/member/report', { key: 'rtf:' + zelf.code + ':' + zelf.profiel.id, reden }, melder.token)), {}, /over een volwassene/]);
  for (const [g, r, extra, zin] of gevallen) {
    const uit = await beslis('persoon', r.id, 'gegrond', f.een, extra);
    assert.equal(uit.body.ouder, 'taak', JSON.stringify(uit.body));
    assert.equal((await post(g.ouder)).length, 0, 'geen automatisch bericht'); assert.ok(!/RTG heeft/.test(await bord(g)));
    const t = (await rij(f.een)).find(x => x.soort === 'gezin' && x.id === r.id);
    assert.ok(t.taak); assert.match(t.waarom.join(' '), zin);
    assert.equal((await f.post('/api/bezwaar/stand', { soort: 'gezin', id: r.id }, g.ouder.token)).status, 404, 'ook niet langs een omweg');
  }
  const [een, twee, , vier] = gevallen;
  assert.equal((await beslis('gezin', een[1].id, 'geenbericht', f.een, { reden: 'x' })).status, 400, 'met een reden');
  assert.equal((await beslis('gezin', een[1].id, 'geenbericht', f.een)).status, 200);
  assert.equal((await beslis('gezin', een[1].id, 'bericht', f.een)).status, 409, 'de taak is klaar');
  assert.equal((await post(vinkje.ouder)).length, 0);
  const r = await Promise.all([1, 2].map(() => beslis('gezin', twee[1].id, 'bericht', f.twee, { reden: 'Uw kind plaatste iets kwetsends.' })));
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409]);
  assert.equal((await post(binnen.ouder)).length, 1);
  const lees = (await f.ok('/api/bezwaar/stand', { soort: 'gezin', id: twee[1].id }, binnen.ouder.token)).besluit;
  assert.equal(lees.reden, 'Uw kind plaatste iets kwetsends.', 'nooit de eerste reden: daarin kan staan waarom dit een taak werd');
  assert.equal((await beslis('gezin', vier[1].id, 'bericht', f.een)).status, 409, 'over een volwassene gaat geen bericht als over een kind');
});
