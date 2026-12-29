/* Een zichtbaar lijstnummer is geen duurzame identiteit; herhalen mag geen volgend weetje wissen. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
function omgeving() {
  const db = { writable: true, data: { suppliers: [], fluister: {}, notifications: {} } };
  let saves = 0;
  const save = () => { saves++; };
  const { notify } = require('../server/opzet/meldingen')({ db, save, DEMO: false });
  const k = require('../server/kern/fluister')({ db, save, notify, acties: {}, schoon: (v,n) => String(v).slice(0,n) });
  for (const key of ['user-17', 'user-18']) {
    k.fluisterOnthoud(key, 'SYNTHETISCH-EERSTE'); k.fluisterOnthoud(key, 'SYNTHETISCH-TWEEDE');
    db.data.notifications[key] = [{ scope: 'fluister', body: 'SYNTHETISCH' }];
  }
  return { k, db, saves: () => saves };
}
test('profiel levert een stabiele, persoonsgebonden lijstversie zonder leesmutatie', () => {
  const x = omgeving(), voor = JSON.stringify(x.db.data), saves = x.saves();
  const versie = x.k.fluisterProfiel('user-17').wisVersie;
  assert.match(versie, /^[a-f0-9]{64}$/);
  assert.equal(versie, x.k.fluisterProfiel('user-17').wisVersie);
  assert.notEqual(versie, x.k.fluisterProfiel('user-18').wisVersie);
  assert.equal(JSON.stringify(x.db.data), voor); assert.equal(x.saves(), saves);
});
for (const versie of [undefined, '', {}, [], 'vreemd']) test('los wissen zonder geldige lijstversie weigert: ' + JSON.stringify(versie), () => {
  const x = omgeving(), voor = JSON.stringify(x.db.data), saves = x.saves();
  assert.equal(x.k.fluisterVergeet('user-17', 0, versie).status, 409);
  assert.equal(JSON.stringify(x.db.data), voor); assert.equal(x.saves(), saves);
});
test('herhaald lijstnummer met oude versie laat volgend weetje en nieuwe melding intact', () => {
  const x = omgeving(), versie = x.k.fluisterProfiel('user-17').wisVersie;
  assert.equal(x.k.fluisterVergeet('user-17', 0, versie).ok, true);
  x.db.data.notifications['user-17'].push({ scope: 'fluister', body: 'NA DE EERSTE WISACTIE' });
  const voor = JSON.stringify(x.db.data), saves = x.saves();
  assert.equal(x.k.fluisterVergeet('user-17', 0, versie).status, 409);
  assert.equal(JSON.stringify(x.db.data), voor); assert.equal(x.saves(), saves);
  assert.equal(x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-17').wisVersie).ok, true);
});
test('toevoeging, herordening en tekstwijziging maken de oude selectie ongeldig', () => {
  for (const wijzig of [p => p.weetjes.push({ tekst: 'NIEUW' }), p => p.weetjes.reverse(), p => { p.weetjes[0].tekst = 'VERANDERD'; }]) {
    const x = omgeving(), versie = x.k.fluisterProfiel('user-17').wisVersie;
    wijzig(x.db.data.fluister['user-17']); const voor = JSON.stringify(x.db.data);
    assert.equal(x.k.fluisterVergeet('user-17', 0, versie).status, 409);
    assert.equal(JSON.stringify(x.db.data), voor);
  }
});
test('andere gebruiker en focuswijziging maken eigen selectie niet ongeldig', () => {
  const x = omgeving(), versie = x.k.fluisterProfiel('user-17').wisVersie;
  x.k.fluisterOnthoud('user-18', 'ANDER NIEUW'); x.k.fluisterFocus('user-17', { boeken: 1 });
  assert.equal(x.k.fluisterVergeet('user-17', 0, versie).ok, true);
  assert.equal(x.db.data.fluister['user-17'].weetjes[0].tekst, 'SYNTHETISCH-TWEEDE');
});
test('versie van een andere persoon geeft geen geldige selectie', () => {
  const x = omgeving(), voor = JSON.stringify(x.db.data);
  assert.equal(x.k.fluisterVergeet('user-17', 0, x.k.fluisterProfiel('user-18').wisVersie).status, 409);
  assert.equal(JSON.stringify(x.db.data), voor);
});
