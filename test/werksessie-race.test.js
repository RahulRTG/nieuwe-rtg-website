'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const bron = fs.readFileSync(require('node:path').join(__dirname, '../public/apps/werk/kern.js'), 'utf8');
function omgeving() {
  const opslag = new Map(), wacht = [];
  const localStorage = { getItem: k => opslag.get(k) || null,
    setItem: (k, v) => opslag.set(k, String(v)), removeItem: k => opslag.delete(k) };
  const events = {};
  const window = { addEventListener: (naam, fn) => { events[naam] = fn; } };
  vm.runInNewContext(bron, { window, localStorage, location: { search: '' }, URLSearchParams,
    document: { getElementById: () => null }, setTimeout, clearTimeout,
    fetch: () => new Promise(resolve => wacht.push((status, body) => resolve({ status, json: async () => body }))) });
  return { K: window.RTGWerk, localStorage, events, wacht, antwoord: (s, b) => wacht.shift()(s, b) };
}
test('een laat 403 uit sessie A logt sessie B niet uit', async () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  const p = r.K.api('/regels', {});
  r.K.bewaar({ werkruimte: 'W222', lidToken: 'b' });
  r.antwoord(403, { error: 'Sleutel ongeldig' }); await p;
  assert.equal(r.K.sessie().werkruimte, 'W222');
});
test('uitloggen en opnieuw dezelfde sessie openen maakt het oude antwoord ongeldig', async () => {
  const r = omgeving(), s = { werkruimte: 'W111', lidToken: 'a' };
  r.K.bewaar(s); const p = r.K.api('/regels', {});
  r.K.wis(); r.K.bewaar(s); r.antwoord(403, { error: 'Sleutel ongeldig' }); await p;
  assert.equal(r.K.sessie().lidToken, 'a');
});
test('actuele sleutelweigering logt uit, een rechtenweigering niet', async () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  let p = r.K.api('/regels', {}); r.antwoord(403, { recht: 'werkruimte' }); await p;
  assert.equal(r.K.sessie().lidToken, 'a');
  p = r.K.api('/regels', {}); r.antwoord(403, { error: 'Sleutel ongeldig' }); await p;
  assert.equal(r.K.sessie(), null);
});
test('late accountbootstrap overschrijft geen nieuw gekozen werksessie', async () => {
  const r = omgeving(); r.localStorage.setItem('rtg_member_token', 'account-a');
  const p = r.K.viaLid(); r.K.bewaar({ werkruimte: 'W222', lidToken: 'b' });
  r.antwoord(200, { werkruimtes: [{ werkruimte: 'W111', lidToken: 'a' }] });
  assert.equal(await p, false); assert.equal(r.K.sessie().werkruimte, 'W222');
});
test('zakelijke brokerrechten weigeren een handeling zonder de sessie te sluiten', async () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  for (const code of ['AUTHORITY_DENIED', 'WORK_EXECUTION_DENIED', 'WORK_EVIDENCE_DENIED']) {
    const p = r.K.api('/api/experience/intent/execute', {});
    r.antwoord(403, { code, error: 'Geen recht' });
    assert.equal((await p).isActueel(), true);
    assert.equal(r.K.sessie().werkruimte, 'W111');
  }
});
test('late accountbootstrap hoort niet bij een inmiddels ander RTG-account', async () => {
  const r = omgeving(); r.localStorage.setItem('rtg_member_token', 'account-a');
  const p = r.K.viaLid(); r.localStorage.setItem('rtg_member_token', 'account-b');
  r.antwoord(200, { werkruimtes: [{ werkruimte: 'W111', lidToken: 'a' }] });
  assert.equal(await p, false); assert.equal(r.K.sessie(), null);
});
test('sessieconsumenten worden ook bij identieke credentials gewist en kunnen zich afmelden', () => {
  const r = omgeving(); let aantal = 0;
  const stop = r.K.bijSessiewissel(() => { ++aantal; });
  const s = { werkruimte: 'W111', lidToken: 'a' }, begin = r.K.sessieVersie();
  r.K.bewaar(s); r.K.wis(); r.K.bewaar(s);
  assert.equal(aantal, 3); assert.equal(r.K.sessieVersie(), begin + 3);
  stop(); r.K.wis(); assert.equal(aantal, 3);
});

test('andere tab sluit alleen de lokale sessie en behoudt de nieuw opgeslagen werkruimte', async () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  const p = r.K.api('/regels', {}); let gewist = 0;
  r.K.bijSessiewissel(() => { ++gewist; });
  const nieuw = JSON.stringify({ werkruimte: 'W222', lidToken: 'b' });
  r.localStorage.setItem('rtg_werk_sessie', nieuw);
  r.events.storage({ key: 'rtg_werk_sessie', storageArea: r.localStorage });
  assert.equal(r.K.sessie(), null); assert.equal(gewist, 1);
  assert.equal(r.localStorage.getItem('rtg_werk_sessie'), nieuw);
  r.antwoord(200, { ok: true }); assert.equal((await p).isActueel(), false);
});

test('gemist storage-event wordt vóór een API-verzoek onderschept zonder netwerkactie', async () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  r.localStorage.removeItem('rtg_werk_sessie');
  const resultaat = await r.K.api('/taak/maak', { titel: 'Niet uitvoeren' });
  assert.equal(resultaat.status, 401); assert.equal(resultaat.isActueel(), false);
  assert.equal(r.wacht.length, 0); assert.equal(r.K.sessie(), null);
  const herhaald = await r.K.api('/taak/maak', { werkruimte: 'W111', lidToken: 'a', titel: 'Ook niet uitvoeren' });
  assert.equal(herhaald.status, 401); assert.equal(r.wacht.length, 0, 'oude credentials in een lijf openen de gesloten tab niet');
});

test('focus controleert accountwissel; andere opslag heeft geen invloed', () => {
  const r = omgeving(); r.K.bewaar({ werkruimte: 'W111', lidToken: 'a' });
  r.events.storage({ key: 'thema', storageArea: r.localStorage });
  assert.ok(r.K.sessie());
  r.localStorage.setItem('rtg_member_token', 'ander-account'); r.events.focus();
  assert.equal(r.K.sessie(), null);
  assert.equal(r.localStorage.getItem('rtg_member_token'), 'ander-account');
});
