/* Legacy-intakes worden aantoonbaar geconverteerd zonder de bron of deling
   te wijzigen. Alleen synthetische gegevens, geen aansluiting op een database. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { inventariseer, voorbereiden } = require('../server/kern/care/intakemigratie');
const maakKluis = () => require('../server/kern/care/intakesleutel')({ haalSleutel: () => Buffer.alloc(32, 41) });
const rij = (extra = {}) => ({ id: 'synthetisch-i', key: 'synthetisch-lid', aanbiederId: 'synthetisch-a',
  status: 'actief', versie: 3, vervaltOp: '2099-01-01', medisch: 'SYNTHETISCH-GEHEIM', ...extra });

test('inventarisatie telt zonder medische tekst of identificatoren te rapporteren', () => {
  const rows = [rij(), rij({ id:'b', medisch:'cint1:onbevestigd' }), rij({ id:'c', medisch:null }),
    { id:'d', key:'lid', aanbiederId:'a', vaultRef:'ref' }];
  const voor = JSON.stringify(rows), r = inventariseer(rows);
  assert.deepEqual(r.telling, { totaal:4, legacy:1, gemarkeerd:1, kluis:1, leeg:1, ongeldig:0, dubbel:0 });
  assert.equal(JSON.stringify(rows), voor);
  for (const geheim of ['SYNTHETISCH-GEHEIM','synthetisch-lid','synthetisch-a','onbevestigd']) assert.ok(!JSON.stringify(r).includes(geheim));
});
test('ongeldige en dubbele records blokkeren de gehele voorbereiding', () => {
  for (const rows of [[rij(), rij()], [rij({ key:'' })], [rij({medisch:42})], [rij({vaultRef:'ref'})], {}]) {
    const r = voorbereiden(rows, maakKluis());
    assert.equal(r.ok, false); assert.equal(r.kandidaat, undefined);
  }
});
test('conversie bewaart inhoud en consentmetadata maar houdt de kandidaat geblokkeerd', () => {
  const rows = [rij({ extra:{synthetisch:true} }), rij({id:'stop',status:'gestopt',stopOnbevestigd:true}),
    rij({id:'oud',status:'verlopen',vervaltOp:'2000-01-01'})], voor = structuredClone(rows), kluis = maakKluis();
  const r = voorbereiden(rows, kluis);
  assert.equal(r.ok, true); assert.equal(r.rapport.omgezet, 3); assert.deepEqual(rows, voor);
  r.kandidaat.forEach((v,i) => {
    assert.equal(kluis.open(v.medisch, 'intake|'+v.id+'|'+v.key), rows[i].medisch);
    assert.equal(v.migratieGeblokkeerd,true);
    assert.deepEqual({...v, medisch:rows[i].medisch, migratieGeblokkeerd:undefined}, {...rows[i],migratieGeblokkeerd:undefined});
  });
  r.kandidaat[0].extra.synthetisch=false; assert.equal(rows[0].extra.synthetisch,true);
});
test('herhalen verandert bestaande ciphertext, blokkades en kluisverwijzingen niet', () => {
  const kluis=maakKluis(), eerste=voorbereiden([rij()],kluis);
  const rows=[...eerste.kandidaat,{id:'v',key:'lid',aanbiederId:'a',vaultRef:'ref'}];
  const tweede=voorbereiden(rows,kluis);
  assert.equal(tweede.ok,true); assert.equal(tweede.rapport.omgezet,0); assert.equal(tweede.rapport.geverifieerd,1);
  assert.deepEqual(tweede.kandidaat,rows);
});
test('sleuteluitval of onjuiste omzetting geeft geen gedeeltelijke kandidaat of foutinhoud', () => {
  const echt=maakKluis(); let n=0;
  for(const kluis of [null, {...echt,sluit(){if(++n===2)throw Error('SYNTHETISCH-GEHEIM');return echt.sluit(...arguments);}},
    {...echt,open(){return 'onjuiste omzetting';}}, {...echt,sluit(){return 'SYNTHETISCH-GEHEIM';}}]) {
    const rows=[rij(),rij({id:'twee'})], voor=JSON.stringify(rows), r=voorbereiden(rows,kluis);
    assert.equal(r.ok,false); assert.equal(r.kandidaat,undefined); assert.equal(JSON.stringify(rows),voor);
    assert.ok(!JSON.stringify(r).includes('SYNTHETISCH-GEHEIM'));
  }
});
test('gemarkeerde inhoud wordt geverifieerd en niet als platte tekst opnieuw ingepakt', () => {
  const kluis=maakKluis(), r=voorbereiden([rij({medisch:kluis.sluit('SYNTHETISCH','andere-rij')})],kluis);
  assert.equal(r.ok,false); assert.equal(r.code,'BESTAANDE_INHOUD_ONBEVESTIGD'); assert.equal(r.kandidaat,undefined);
});
function wereld(rows) {
  const db={data:{careIntake:rows,careAanbieders:[{id:'synthetisch-a',naam:'Synthetische aanbieder',behandelaars:[],behandelingen:[]}]}};
  const care=require('../server/kern/care')({db,save(){},crypto,schoon:String,notify(){},zorgMee:()=>null,zorgVoor:()=>null,healthVault:{bewaar:()=> 'synthetische-nieuwe-ref'}});
  return {db,care};
}
test('geconverteerde intake is geen actieve deling en wordt niet opnieuw gepubliceerd', () => {
  const kluis=maakKluis(), r=voorbereiden([rij()],kluis), w=wereld(r.kandidaat);
  const bron=require('../server/kern/care/intakebron')({intakesleutel:kluis,intakeActief:()=>r.kandidaat[0]});
  assert.equal(bron.lees(r.kandidaat[0],'synthetisch-lid'),null);
  const overzicht=w.care.careOverzicht('synthetisch-lid');
  assert.equal(overzicht.aanbieders[0].intakeActief,false); assert.equal(overzicht.intakes.length,0);
});
test('opnieuw expliciet delen maakt een nieuwe deling; historische kandidaat blijft geblokkeerd', () => {
  const r=voorbereiden([rij()],maakKluis()), w=wereld(r.kandidaat), oud=structuredClone(r.kandidaat[0]);
  const nieuw=w.care.careIntakeDeel('synthetisch-lid','synthetisch-a','NIEUW-SYNTHETISCH');
  assert.equal(nieuw.ok,true); assert.notEqual(nieuw.intake.id,oud.id);
  assert.equal(w.db.data.careIntake.length,2); assert.deepEqual(w.db.data.careIntake[0],oud);
  assert.equal(w.care.careOverzicht('synthetisch-lid').intakes.length,1);
});

test('migratievlag met foutieve waarde heropent geen deling en verbergt geen pending intrekking', () => {
  const kluis=maakKluis(), r=voorbereiden([rij()],kluis);
  for(const waarde of [false,null,'']) {
    const record={...r.kandidaat[0],migratieGeblokkeerd:waarde}, w=wereld([record]);
    const bron=require('../server/kern/care/intakebron')({intakesleutel:kluis,intakeActief:()=>record});
    assert.equal(bron.lees(record,record.key),null);
    assert.equal(w.care.careOverzicht(record.key).aanbieders[0].intakeActief,false);
    record.status='gestopt'; record.stopOnbevestigd=true;
    assert.equal(w.care.careOverzicht(record.key).intakes[0].stopOnbevestigd,true);
  }
});
test('synthetische kandidaat overleeft bestandsoverdracht en nieuw proces zonder bronverlies of heropening', t => {
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
  const map=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-synthetic-migration-'));
  t.after(()=>fs.rmSync(map,{recursive:true,force:true}));
  const bron=path.join(map,'bron.json'),doel=path.join(map,'kandidaat.json');
  const origineel=JSON.stringify([rij()]); fs.writeFileSync(bron,origineel,{mode:0o600});
  const r=voorbereiden(JSON.parse(fs.readFileSync(bron,'utf8')),maakKluis());
  assert.equal(r.ok,true);fs.writeFileSync(doel,JSON.stringify(r.kandidaat),{mode:0o600});
  const code=`const fs=require('node:fs');const rows=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));
    const k=require(process.argv[2])({haalSleutel:()=>Buffer.alloc(32,41)});
    const b=require(process.argv[3])({intakesleutel:k,intakeActief:()=>rows[0]});
    process.stdout.write(JSON.stringify({gelijk:k.open(rows[0].medisch,'intake|'+rows[0].id+'|'+rows[0].key)==='SYNTHETISCH-GEHEIM',
      geblokkeerd:b.lees(rows[0],rows[0].key)===null}));`;
  const herstart=JSON.parse(execFileSync(process.execPath,['-e',code,doel,
    path.resolve('server/kern/care/intakesleutel.js'),path.resolve('server/kern/care/intakebron.js')],{encoding:'utf8'}));
  assert.deepEqual(herstart,{gelijk:true,geblokkeerd:true});
  assert.equal(fs.readFileSync(bron,'utf8'),origineel);
  assert.ok(!fs.readFileSync(doel,'utf8').includes('SYNTHETISCH-GEHEIM'));
});
