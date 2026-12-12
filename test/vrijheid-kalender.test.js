'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../server/kern/vrijheid/tijd');
const { maakVrijheid } = require('../server/kern/vrijheid');
const { maakBeleid } = require('../server/kern/vrijheid/beleid');

test('Vrijheid accepteert alleen bestaande kalenderdagen, inclusief de eeuwregels voor schrikkeljaren', () => {
  for (const date of ['2026-02-29', '2026-02-30', '2026-02-31', '2026-04-31', '1900-02-29', '2100-02-29', '2026-13-01']) {
    assert.equal(T.isDatum(date), false, date);
    assert.equal(T.interval({ datum:date, van:'23:00', tot:'07:00' }), null, 'geen verschoven dienst voor ' + date);
  }
  for (const date of ['2000-02-29', '2028-02-29', '2400-02-29', '2026-04-30']) assert.equal(T.isDatum(date), true, date);
  const night = T.interval({ datum:'2028-02-29', van:'23:00', tot:'07:00' });
  assert.equal(T.uren(night), 8);
  assert.equal(T.datumVan(Math.floor(night.tot / T.DAG)), '2028-03-01');
});

test('ongeldige feestdagen en verjaardagen veranderen geen eerder vastgelegde instelling', () => {
  const bak = {}; let saves = 0;
  const i = require('../server/kern/vrijheid/instellingen')({
    eigen:{ kijk:n => bak[n] || {}, bak:n => bak[n] || (bak[n] = {}) }, save:() => saves++ });
  assert.equal(i.zetVerjaardag('TEAM', 'p', '02-29', 'p').ok, true, 'een schrikkelverjaardag is geldige dag/maand-invoer');
  assert.equal(i.zetFeestdagen('TEAM', ['2028-02-29'], { leidinggevende:true }).ok, true);
  const before = JSON.stringify(bak), writes = saves;
  for (const mmdd of ['02-30', '02-31', '04-31']) assert.equal(i.zetVerjaardag('TEAM', 'p', mmdd, 'p').status, 400);
  for (const date of ['2026-02-29', '2026-04-31']) assert.equal(i.zetFeestdagen('TEAM', [date], { leidinggevende:true }).status, 400);
  assert.equal(JSON.stringify(bak), before); assert.equal(saves, writes);
});

test('een verlofverzoek op een onbestaande dag maakt geen dossier, sleutel of roosterwijziging', () => {
  const bak = {}; let writes = 0;
  const m = maakVrijheid({ opslag:{ bak:n => bak[n] || (bak[n] = {}), kijk:n => bak[n] || {} },
    save:() => writes++, rooster:{ pas:() => { throw Error('Onbestaande dag mag het rooster niet raken.'); } } });
  const before = JSON.stringify(bak);
  for (const date of ['2026-02-31', '2026-13-01', null]) {
    const r = m.vraag('TEAM', { organisatie:'TEAM', mensen:[] },
      { persoon:'p', datum:date, soort:'VRIJE_DAG', categorie:'RTG_DAY' },
      { door:'p', beleid:maakBeleid({}), sleutel:'invalid-' + date });
    assert.equal(r.status, 400, JSON.stringify(r));
  }
  assert.equal(JSON.stringify(bak), before); assert.equal(writes, 0);
});

test('een oude ongeldige verjaardag wordt niet stil naar maart doorgeschoven', () => {
  const { verjaardagsDatum } = require('../server/kern/vrijheid/verjaardag');
  const beleid = maakBeleid({});
  for (const mmdd of ['02-30', '02-31', '04-31']) {
    const r = verjaardagsDatum({ verjaardag:mmdd }, 2026, beleid);
    assert.equal(r.open, true); assert.equal(r.datum, undefined);
  }
  assert.equal(verjaardagsDatum({ verjaardag:'02-29' }, 2026, beleid).open, true, 'open schrikkelbeleid blijft open');
});
