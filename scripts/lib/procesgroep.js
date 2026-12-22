/* ============================================================================
   EEN STAP VAN DE REPLAY IN EEN EIGEN PROCESGROEP (scripts/lib/jobreplay.js).

   De runner van de keten ruimt aan het eind van een job op wat zijn stappen
   startten, ook wat op de achtergrond doorliep, en een stap die zijn
   tijdslimiet haalt, gaat met alles wat hij startte. spawnSync kan dat niet:
   bij de limiet doodt hij alleen de shell, en een server die de stap startte,
   bleef als wees op zijn poort staan. Een volgende proef op die poort beproefde
   dan die wees in plaats van HEAD.

   Dit kleine programma draait de stap daarom in een eigen procesgroep, en:
     - schrijft de groep in een lijst, zodat de replay hem aan het eind van de
       job doodt (of, na een onderbreking, de volgende replay);
     - doodt bij de tijdslimiet de hele groep;
     - geeft SIGINT, SIGTERM en SIGHUP door aan de groep;
     - doodt de groep als zijn ouder verdwijnt: de replay wacht in spawnSync en
       kan zelf op een signaal niets meer doen;
     - en als dit programma zelf met SIGKILL weggaat: dat gebeurt als iemand
       de hele procesgroep van de ronde doodt (de grens van een Slotsuite-stap,
       scripts/lib/onderbreekbaar.js), en dan draait hier niets meer. Een
       wachter in een eigen groep houdt een pijp naar dit programma open;
       sluit die zonder dat dit programma hem eerst stopte (bij een uitslag),
       dan doodt hij de groep van de stap (naherstel 1, tegenkeuring P5).
   Wat de stap op de achtergrond start, blijft na een geslaagde stap gewoon
   leven, zoals in de keten tot het eind van de job.

   Gebruik: node procesgroep.js <ms> <groepen> <uitslag> <werkmap> <opdracht> [args]
   De omgeving van de stap komt als JSON op stdin: dit programma draait zelf
   zonder omgeving, zodat bijvoorbeeld een NODE_OPTIONS van de stap niet ook
   voor deze node geldt. De uitslag (status, signaal, verlopen) gaat als JSON
   naar <uitslag>; de uitvoer van de stap gaat naar de stdout en stderr die dit
   programma meekreeg.
   ========================================================================== */
'use strict';
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const [ms, groepen, uitslag, werkmap, opdracht, ...args] = process.argv.slice(2);
const env = JSON.parse(fs.readFileSync(0, 'utf8'));
const ouder = process.ppid;
const GRACE = 5000;
let verlopen = false, signaal = null, klaar = false;

const kind = spawn(opdracht, args, { cwd: werkmap, env, detached: true, stdio: ['ignore', 'inherit', 'inherit'] });
const groep = s => { try { process.kill(-kind.pid, s); } catch (e) { /* al weg */ } };
const WACHTER = "process.stdin.resume(); process.stdin.on('end', () => { try { process.kill(-Number(process.argv[1]), 'SIGKILL'); } catch (e) { /* al weg */ } });";
const wachter = kind.pid ? spawn(process.execPath, ['-e', WACHTER, String(kind.pid)], { detached: true, stdio: ['pipe', 'ignore', 'ignore'] }) : null;
const einde = (u, code) => {
  if (klaar) return;
  klaar = true;
  fs.writeFileSync(uitslag, JSON.stringify(u));
  if (wachter) try { process.kill(wachter.pid, 'SIGKILL'); } catch (e) { /* al weg */ }
  process.exit(code);
};

kind.on('error', e => einde({ fout: e.message }, 127));
if (kind.pid) fs.appendFileSync(groepen, kind.pid + '\n');

const klok = setTimeout(() => { verlopen = true; groep('SIGKILL'); }, Number(ms));
const wacht = setInterval(() => { if (process.ppid !== ouder) { signaal = signaal || 'SIGHUP'; groep('SIGKILL'); } }, 200);
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(s, () => {
    signaal = signaal || s;
    groep(s);
    setTimeout(() => groep('SIGKILL'), GRACE).unref();
  });
}

kind.on('exit', (status, sig) => {
  clearTimeout(klok);
  clearInterval(wacht);
  const code = signaal ? 128 + os.constants.signals[signaal]
    : status !== null ? status : 128 + (os.constants.signals[sig] || 0);
  einde({ status, signal: sig, verlopen, onderbroken: signaal }, verlopen ? 124 : code);
});
