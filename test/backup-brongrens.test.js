'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
function wereld(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'rtg-backup-grens-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const DATA_DIR=path.join(root,'data');fs.mkdirSync(DATA_DIR);
 fs.writeFileSync(path.join(DATA_DIR,'db.json'),'SYNTHETISCH GOED');
 const backup=require('../server/opzet/backup')({fs,path,DATA_DIR,db:{leider:true},accounts:{checkpoint(){}},checkpointSqlite(){},checkpointGrootboek(){}});
 return {root,DATA_DIR,...backup};
}
for(const soort of ['bestand','map','genest','gebroken'])test('back-up weigert '+soort+' symlink en bewaart de vorige goede dag',async t=>{
 const {root,DATA_DIR,backupData,BACKUP_DIR}=wereld(t);
 assert.equal(await backupData(),true);
 const dag=fs.readdirSync(BACKUP_DIR).find(n=>/^\d{4}-\d{2}-\d{2}$/.test(n));
 const marker=fs.readFileSync(path.join(BACKUP_DIR,dag,'.complete'),'utf8');
 const buiten=path.join(root,'buiten');fs.mkdirSync(buiten);fs.writeFileSync(path.join(buiten,'inhoud'),'BUITEN GRENS');
 fs.writeFileSync(path.join(DATA_DIR,'db.json'),'NIEUWE INHOUD');
 if(soort==='bestand'){
  fs.unlinkSync(path.join(DATA_DIR,'db.json'));fs.symlinkSync(path.join(buiten,'inhoud'),path.join(DATA_DIR,'db.json'));
 }else if(soort==='map')fs.symlinkSync(buiten,path.join(DATA_DIR,'uploads'));
 else{
  fs.mkdirSync(path.join(DATA_DIR,'uploads'));
  fs.symlinkSync(path.join(buiten,soort==='gebroken'?'ontbreekt':'inhoud'),path.join(DATA_DIR,'uploads','verwijzing'));
 }
 assert.equal(await backupData(),false);
 assert.equal(fs.readFileSync(path.join(BACKUP_DIR,dag,'db.json'),'utf8'),'SYNTHETISCH GOED');
 assert.equal(fs.readFileSync(path.join(BACKUP_DIR,dag,'.complete'),'utf8'),marker);
 assert.deepEqual(fs.readdirSync(BACKUP_DIR),[dag]);
});
test('reguliere geneste bestanden blijven onderdeel van een volledige back-up',async t=>{
 const {DATA_DIR,backupData,BACKUP_DIR}=wereld(t);
 fs.mkdirSync(path.join(DATA_DIR,'uploads','sub'),{recursive:true});
 fs.writeFileSync(path.join(DATA_DIR,'uploads','sub','synthetisch'),'SYNTHETISCH');
 assert.equal(await backupData(),true);
 const dag=fs.readdirSync(BACKUP_DIR)[0];
 assert.equal(fs.readFileSync(path.join(BACKUP_DIR,dag,'uploads','sub','synthetisch'),'utf8'),'SYNTHETISCH');
 assert.equal(JSON.parse(fs.readFileSync(path.join(BACKUP_DIR,dag,'.complete'))).bestanden,2);
});
