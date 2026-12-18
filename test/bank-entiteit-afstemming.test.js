'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
function fixture() {
  let duurzaam = true, writes = 0;
  const rekening = { iban: 'E', codenaam: 'entiteit:bedrijf' }, boek = { id: 'B', van: 'K', naar: 'E', centen: 600, soort: 'overboeking', at: 1 };
  const db = { data: { bankRekeningen: { E: rekening }, bankBoekingen: [boek] } }, opdrachten = [];
  const api = require('../server/kern/bank/entiteit-afstemming')({ lezen: require('../server/kern/bank/lezen')(() => db.data), save: () => writes++, inBundel: () => duurzaam,
    crypto, nu: () => 1, opdrachten: { lijst: ({ ledgerRef }) => ({ aantal: opdrachten.filter(o => o.ledgerRef === ledgerRef).length, opdrachten: opdrachten.filter(o => o.ledgerRef === ledgerRef) }) } });
  const body = { entiteitId: 'bedrijf', actor: 'persoon', soort: 'bank-koppel', boekingId: 'B', reden: 'Afschrift gecontroleerd',
    bron: { factuurId: 'F', opgaveId: 'O', richting: 'ontvangst', bedragMinor: 400, actueel: true, bronVersie: 'v1' } };
  const preview = b => api.entiteitAfstemmingVoorbeeld(b || body);
  const boeking = b => { b ||= body; const p = preview(b); return api.entiteitAfstemmingInBundel({ ...b, akkoord: true, bronVersie: p.bronVersie }); };
  return { api, db, rekening, boek, body, opdrachten, preview, boeking, writes: () => writes, duurzaam: v => { duurzaam = v; } };
}
test('rekeningbron blijft zuiver; verdeel één bankmutatie over opgaven zonder overschrijding of dubbele claim', () => {
  const f = fixture(), voor = JSON.stringify(f.db.data), p = f.preview();
  assert.equal(p.ok, true); assert.equal(JSON.stringify(f.db.data), voor); assert.equal(f.writes(), 0);
  const a = f.boeking(); assert.equal(a.ok, true); assert.equal(a.afstemming.bedragMinor, 400);
  assert.equal(f.boeking().status, 409);
  const ander = { ...f.body, bron: { ...f.body.bron, factuurId: 'F2', opgaveId: 'O2', bedragMinor: 201 } };
  assert.equal(f.boeking(ander).status, 409);
  ander.bron.bedragMinor = 200; assert.equal(f.boeking(ander).ok, true);
  const d = f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', factuurId: 'F' });
  assert.equal(d.regels[0].toegewezenMinor, 600); assert.equal(d.regels[0].beschikbaarMinor, 0); assert.equal(d.historie.length, 1);
  assert.equal(f.db.data.bankBoekingen[0].centen, 600); assert.equal(f.writes(), 2);
});
test('preview bindt actor, bron, rekening en nieuwe reserveringen; weigering schrijft niets', () => {
  const f = fixture(), p = f.preview();
  for (const extra of [{ actor: 'ander' }, { akkoord: false }, { bron: { ...f.body.bron, bronVersie: 'v2' } }, { bron: { ...f.body.bron, actueel: false } }, { entiteitId: 'vreemd' }])
    assert.ok(f.api.entiteitAfstemmingInBundel({ ...f.body, akkoord: true, bronVersie: p.bronVersie, ...extra }).error);
  f.boek.centen++;
  assert.equal(f.api.entiteitAfstemmingInBundel({ ...f.body, akkoord: true, bronVersie: p.bronVersie }).status, 409);
  f.duurzaam(false); assert.equal(f.boeking().status, 503);
  assert.equal(f.writes(), 0); assert.equal(f.rekening.afstemmingen, undefined);
});
test('ontkoppelen herstelt reservering met historie, ook als de bankbron is verdwenen', () => {
  const f = fixture(), a = f.boeking(); f.db.data.bankBoekingen = [];
  const beeld = f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', factuurId: 'F' });
  assert.equal(beeld.historie[0].bank.geldig, false); assert.equal(beeld.historie[0].actief, true);
  const b = { ...f.body, soort: 'bank-ontkoppel', koppelingId: a.afstemming.id, bron: { factuurId: 'F', actueel: false } };
  const r = f.boeking(b); assert.equal(r.ok, true); assert.equal(r.afstemming.correctieVan, a.afstemming.id);
  assert.equal(f.rekening.afstemmingen.length, 2); assert.equal(f.boeking(b).status, 409);
  f.db.data.bankBoekingen = [f.boek]; assert.equal(f.boeking().ok, true);
  assert.equal(f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', factuurId: 'F' }).regels[0].toegewezenMinor, 400);
});
test('SEPA wacht op passende afgehandelde rail; terugboeking en dubbele opdracht blijven geblokkeerd', () => {
  const f = fixture(); Object.assign(f.boek, { van: 'E', naar: 'extern:sepa', soort: 'sepa-uit', ref: 'IBAN-K' });
  f.body.bron.richting = 'terugbetaling';
  const o = { id: 'P', ledgerRef: 'B', status: 'INGEDIEND', centen: 600, bron: 'E', bestemming: 'IBAN-K' }; f.opdrachten.push(o);
  for (const s of ['GEBOEKT', 'INGEDIEND', 'ONBEKEND', 'MISLUKT', 'TERUGGEBOEKT']) { o.status = s; assert.equal(f.preview().status, 409); }
  o.status = 'AFGEWIKKELD'; o.afwikkelingNodig = true; assert.equal(f.preview().status, 409);
  o.afwikkelingVerwerktAt = 1; assert.equal(f.preview().ok, true);
  o.centen = 599; assert.equal(f.preview().status, 409); o.centen = 600;
  f.opdrachten.push({ ...o, id: 'P2' }); assert.equal(f.preview().status, 409); f.opdrachten.pop();
  f.db.data.bankBoekingen.push({ id: 'R', soort: 'sepa-terug', ref: 'B' }); assert.equal(f.preview().status, 409); f.db.data.bankBoekingen.pop();
  assert.equal(f.boeking().ok, true);
  o.status = 'TERUGGEBOEKT'; assert.equal(f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', factuurId: 'F' }).historie[0].bank.geldig, false);
});
test('paginering toont alle mutaties, nooit een vreemde rekening; ontbrekende rekening maakt geen opslag', () => {
  const f = fixture(); for (let i = 0; i < 80; i++) f.db.data.bankBoekingen.push({ ...f.boek, id: 'N' + i });
  f.db.data.bankBoekingen.push({ ...f.boek, id: 'PRIVE', van: 'X', naar: 'Y' });
  const d = f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', factuurId: 'F' });
  assert.equal(d.aantal, 81); assert.equal(d.regels.length, 50); assert.equal(d.volgende, 50);
  assert.equal(f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', offset: 50 }).regels.length, 31);
  assert.equal(f.api.entiteitAfstemmingBeeld({ entiteitId: 'bedrijf', boekingId: 'PRIVE' }).regels.length, 0);
  const voor = JSON.stringify(f.db.data); assert.equal(f.api.entiteitAfstemmingBeeld({ entiteitId: 'ander' }).beschikbaar, false);
  assert.equal(JSON.stringify(f.db.data), voor); assert.equal(f.writes(), 0);
});
/* akkoord telt alleen als eigen veld van de invoer (kern/bank/
   entiteit-afstemming.js), en bedrijf/ondernemen-bank.js geeft het alleen als
   eigen veld van zijn invoer door. Een akkoord die ERBIJ hangt aan
   Object.prototype, als gewoon veld of als getter, boekt geen afstemming: 409,
   geen save en geen regel op de rekening, rechtstreeks en via ondernemen-bank.
   Een eigen 'ja' geeft hetzelfde; een eigen true boekt wel. */
test('een akkoord die ERBIJ hangt aan Object.prototype boekt geen afstemming, ook niet via ondernemen-bank', () => {
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const f = fixture(), factuur = { id: 'F', verkoper: { code: 'S' }, afwikkelingen: [{ id: 'O', soort: 'ontvangst', bedragMinor: 400 }] };
    const bank = require('../server/bedrijf/ondernemen-bank')({ kern: f.api, crypto, log() {} }, { vind: () => ({ ok: true, factuur }) });
    const g = { w: { entiteitId: 'bedrijf' }, l: { id: 'persoon' } };
    const b = { soort: 'bank-koppel', boekingId: 'B', opgaveId: 'O', reden: 'Afschrift gecontroleerd' };
    const recht = { ...f.body, bronVersie: f.preview().bronVersie }, via = { ...b, bronVersie: bank.voorbeeld(g, b).bronVersie };
    Object.defineProperty(Object.prototype, 'akkoord', { configurable: true, ...vorm });
    let r;
    try { r = [f.api.entiteitAfstemmingInBundel(recht), bank.wijzig(g, via)]; } finally { delete Object.prototype.akkoord; }
    r.push(f.api.entiteitAfstemmingInBundel({ ...recht, akkoord: 'ja' }), bank.wijzig(g, { ...via, akkoord: 'ja' }));
    assert.deepEqual([r.map(x => x.status), f.writes(), f.rekening.afstemmingen], [[409, 409, 409, 409], 0, undefined]);
    assert.equal(bank.wijzig(g, { ...via, akkoord: true }).ok, true, 'een eigen akkoord boekt via ondernemen-bank');
    assert.equal(f.rekening.afstemmingen.length, 1);
  }
});
