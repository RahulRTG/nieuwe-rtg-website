'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const maak = require('../server/kern/vergeten/account');
function wereld(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wisgrens-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const weg = [];
  const api = maak({kern:{}, UPLOAD_DIR:dir, accounts:{deleteUser:id=>weg.push(id)}});
  return {dir,weg,api};
}
test('een onleesbare identiteitsmap verhindert een vals voltooid accountwisbesluit', t => {
  const w = wereld(t), bestand = path.join(w.dir,'geen-map');
  fs.writeFileSync(bestand,'synthetisch');
  const api = maak({kern:{}, UPLOAD_DIR:bestand, accounts:{deleteUser:id=>w.weg.push(id)}});
  assert.throws(() => api.wisAccount({account:{id:7}}));
  assert.deepEqual(w.weg,[]);
});
test('niet-wisbare identiteitsbytes blokkeren accountwissing; na herstel kan dezelfde aanvraag door', t => {
  const w = wereld(t), p = path.join(w.dir,'7-selfie-1.jpg');
  fs.mkdirSync(p);
  fs.writeFileSync(path.join(w.dir,'70-1.jpg'),'ander synthetisch account');
  assert.throws(() => w.api.wisAccount({account:{id:7}}));
  assert.deepEqual(w.weg,[]);
  fs.rmdirSync(p); fs.writeFileSync(p,'synthetische selfie');
  w.api.wisAccount({account:{id:7}});
  assert.deepEqual(w.weg,[7]);
  assert.equal(fs.existsSync(p),false);
  assert.equal(fs.existsSync(path.join(w.dir,'70-1.jpg')),true);
});
test('een ontbrekende identiteitsmap blokkeert een geldige accountwissing niet', t => {
  const w=wereld(t);
  const api=maak({kern:{},UPLOAD_DIR:path.join(w.dir,'ontbreekt'),accounts:{deleteUser:id=>w.weg.push(id)}});
  api.wisAccount({account:{id:7}});
  assert.deepEqual(w.weg,[7]);
});
