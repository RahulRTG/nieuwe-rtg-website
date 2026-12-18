/* DE PAGINACACHE VAN store.db (server/db/sqlite.js, sqliteInit).

   WAT HIER OP HET SPEL STAAT. Een betaling op een gevulde wereld schrijft in de
   duurzame transactie, gemeten bij N150, een trustEvidence-rij van 6,5 tot
   7,3 MB en 1,9 tot 2,0 MB aan overige bundelrijen. Met de standaardcache van
   SQLite (cache_size -2000: 2.000 KiB, ongeveer 2 MiB) loopt de pager midden
   in die transactie over en schrijft hij vuile pagina's al voor de COMMIT naar
   de WAL. De ene lees-schrijfverbinding op store.db krijgt daarom 16 MiB
   (PRAGMA cache_size=-16384).

   Twee dingen legt deze toets vast:
     1. de verbinding waarop de opslag schrijft, draagt die cache echt; een
        weggevallen of verschoven pragma valt hier op en niet pas in een meting;
     2. een cache verandert geen inhoud. Na gewone saves en een duurzame bundel
        die groter is dan de oude cache, staat elke kv-rij byte voor byte gelijk
        aan serialiseerVoorOpslag van de levende collectie.

   WAT DEZE TOETS NIET BEWIJST. Dat het sneller is: dat meet het meettuig van
   het betaalpad, en een getal hier zou alleen iets over deze machine zeggen. De
   FULL-barriere en het herstel na een crash bewijzen test/duurzaamheid-kill
   en de gebruikers van test/lib/lidbetaling-crashkind.js; die blijven
   ongewijzigd groen.

   Draai los: node --test test/sqlite-paginacache.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const WORTEL = path.join(__dirname, '..');

/* Een eigen proces per scenario: db/sqlite houdt zijn verbinding in modulescope,
   en de opslagkeuze leest de omgeving bij het laden. De datamap van het kind
   (rtg-pc-*) gaat weg zodra het kind klaar is, ook als het faalt. */
function inProces(code) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-pc-'));
  try {
    return JSON.parse(execFileSync(process.execPath, ['-e', code], {
      encoding: 'utf8', cwd: WORTEL, maxBuffer: 64 << 20,
      env: { ...process.env, RTG_STORE: 'sqlite', RTG_DATA_DIR: map,
        RTG_ENC_KEY: '', DATABASE_URL: '', PG_URL: '', REDIS_URL: '' }
    }).trim().split('\n').pop());
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
}

/* Luistert mee op welke verbindingen naar store.db een schrijftransactie
   begint. Dat zijn de lees-schrijfverbindingen die de opslag echt gebruikt. */
const AFLUISTER =
  "const sq=require('node:sqlite'),path=require('path');const schrijvers=new Set();" +
  "const exec=sq.DatabaseSync.prototype.exec;" +
  "sq.DatabaseSync.prototype.exec=function(s){" +
  "if(/BEGIN IMMEDIATE/.test(s)&&path.basename(this.location()||'')==='store.db')schrijvers.add(this);" +
  "return exec.call(this,s)};" +
  "const cache=()=>[...schrijvers].map(d=>d.prepare('PRAGMA cache_size').get().cache_size);";

test('de schrijvende verbinding op store.db heeft na loadSqlite 16 MiB paginacache', () => {
  const uit = inProces(AFLUISTER +
    "const o=require('./server/db');(async()=>{await o.load();" +
    "console.log(JSON.stringify({store:o.STORE,cache:cache()}));process.exit(0)})()");
  assert.equal(uit.store, 'sqlite');
  assert.deepEqual(uit.cache, [-16384],
    'precies een schrijvende verbinding, met cache_size -16384 (16 MiB): ' + JSON.stringify(uit.cache));
});

test('gewone saves en een duurzame bundel boven de oude cache: elke kv-rij is de levende collectie', () => {
  const uit = inProces(AFLUISTER +
    "const o=require('./server/db'),m=require('./server/db/mutatietracker'),kluis=require('./server/kluis');" +
    "(async()=>{await o.load();const d=o.db.data;" +
    // gewone saves, klein en vaak
    "d.proefTeller={n:0};d.proefLijst=[];o.save();" +
    "for(let i=0;i<25;i++){d.proefTeller.n=i;d.proefLijst.push({i,tekst:'r'.repeat(900)});o.save();}" +
    // een grote collectie (ruim 3 MB), eerst gewoon bewaard
    "d.proefGroot={rijen:Array.from({length:3200},(_,i)=>({i,t:'g'.repeat(1000)}))};o.save();" +
    "const voor=o.persistentieStand();" +
    // de duurzame bundel: de grote collectie helemaal herschreven, plus een kleine
    "await o.bijeen(()=>{for(const r of d.proefGroot.rijen)r.t='h'.repeat(1000);" +
    "d.proefTeller.n=99;d.proefLijst.unshift({i:-1});o.save();},{duurzaam:true});" +
    "const ro=new sq.DatabaseSync(path.join(o.DATA_DIR,'store.db'),{readOnly:true});" +
    "const rijen=ro.prepare('SELECT key,val,deleted FROM kv').all();ro.close();" +
    "const fout=[];let levend=0;" +
    "for(const r of rijen){if(r.deleted){if(Object.hasOwn(d,r.key))fout.push('grafsteen:'+r.key);continue;}" +
    "levend++;if(!Object.hasOwn(d,r.key)){fout.push('weg:'+r.key);continue;}" +
    "if(kluis.ontsleutel(r.val)!==m.serialiseerVoorOpslag(d[r.key],r.key))fout.push(r.key);}" +
    "const groot=rijen.find(r=>r.key==='proefGroot');" +
    "console.log(JSON.stringify({fout,levend,cache:cache(),opgelopen:o.persistentieStand()>voor," +
    "grootBytes:groot?Buffer.byteLength(groot.val):0,eigen:['proefTeller','proefLijst','proefGroot']" +
    ".filter(k=>rijen.some(r=>r.key===k&&!r.deleted))}));process.exit(0)})()");
  assert.deepEqual(uit.cache, [-16384], 'dezelfde ene schrijver, met de grote cache');
  assert.equal(uit.opgelopen, true, 'de duurzame bundel is bevestigd');
  assert.ok(uit.grootBytes > 2 * 1024 * 1024,
    'de bundel moet groter zijn dan de oude cache van 2 MiB, anders bewijst hij niets: ' + uit.grootBytes);
  assert.deepEqual(uit.eigen, ['proefTeller', 'proefLijst', 'proefGroot'], 'de geschreven collecties staan op schijf');
  assert.ok(uit.levend > 10, 'de geseede wereld staat er ook: ' + uit.levend);
  assert.deepEqual(uit.fout, [], 'kv-rijen die afwijken van de levende collectie: ' + uit.fout.join(','));
});
