'use strict';
/* ============================================================================
   EEN RONDE DIE TE ONDERBREKEN IS (herstelronde 4).

   De Slotsuite en de lokale kwalificatie hingen een haak aan SIGINT en
   SIGTERM om hun diensten en hun werkboom op te ruimen. Die haak liep nooit:
   alles was synchroon (spawnSync voor elke stap, een Atomics.wait in de
   gezondheidswacht van scripts/lib/diensten.js), en een haak op een signaal
   draait pas als de lus van node vrij is. Een SIGTERM naar het proces werd zo
   ingeslikt: de stap liep door, de volgende lagen ook, en de ronde eindigde
   met exit 0. Een Ctrl-C op de groep doodde wel de stap, maar de ronde ging
   verder met de volgende laag. En tijdens de start van de diensten was er geen
   haak, dus een container bleef staan.

   Hier draait een stap asynchroon, in een eigen procesgroep (draai), zodat de
   lus vrij blijft. bewaak() hangt de haak voor de hele ronde op: bij SIGINT,
   SIGTERM of SIGHUP krijgt elke lopende stap hetzelfde signaal op zijn hele
   groep (na GRACE ms SIGKILL), start er geen nieuwe stap meer, draait de
   opruiming, en stopt het proces met 128 plus het signaal (130, 143, 129).
   Wie na een await verder wil, vraagt eerst door(): na een onderbreking
   komt die nooit terug, zodat er geen volgende laag of oordeel meer komt.
   ========================================================================== */
const { spawn } = require('child_process');

const CODE = Object.freeze({ SIGINT: 130, SIGTERM: 143, SIGHUP: 129 });
const GRACE = 5000;
const lopend = new Set();
let afgebroken = null;
const nooit = () => new Promise(() => {});
const dood = (kind, sig) => { try { process.kill(-kind.pid, sig); } catch (e) { /* de groep is al weg */ } };

/* Draai cmd met args in een eigen procesgroep. `o.timeout` doodt de hele
   groep (ETIMEDOUT); `o.groepNa` doodt na afloop ook wat de stap in zijn groep
   achterliet (een server op de achtergrond), zoals de runner aan het eind van
   een job doet. Zonder `o.stdio` wordt de uitvoer verzameld (tot maxBuffer):
   `uit` door elkaar zoals hij kwam, en stdout en stderr apart. `o.opruim` is
   voor het opruimen zelf: dat draait ook na een onderbreking, en het signaal
   raakt het niet. */
function draai(cmd, args, opties) {
  const o = opties || {};
  if (afgebroken && !o.opruim) return nooit();
  const t0 = Date.now();
  return new Promise(klaar => {
    let kind;
    try {
      kind = spawn(cmd, args || [], { cwd: o.cwd, env: o.env, detached: true, stdio: o.stdio || ['ignore', 'pipe', 'pipe'] });
    } catch (e) { klaar({ status: null, signal: null, uit: '', fout: e, ms: 0 }); return; }
    if (!o.opruim) lopend.add(kind);
    const delen = [], apart = { stdout: [], stderr: [] };
    let lengte = 0, verlopen = false, fout = null, einde = null;
    const max = o.maxBuffer || 256 * 1024 * 1024;
    const neem = naam => b => { if (lengte < max) { delen.push(b); apart[naam].push(b); lengte += b.length; } };
    if (kind.stdout) kind.stdout.on('data', neem('stdout'));
    if (kind.stderr) kind.stderr.on('data', neem('stderr'));
    const klok = o.timeout ? setTimeout(() => { verlopen = true; dood(kind, 'SIGKILL'); }, o.timeout) : null;
    kind.on('error', e => { fout = e; });
    kind.on('exit', (status, signal) => {
      einde = { status, signal };
      if (o.groepNa) dood(kind, 'SIGKILL');
    });
    kind.on('close', (status, signal) => {
      clearTimeout(klok);
      lopend.delete(kind);
      const e = einde || { status, signal };
      if (afgebroken && !o.opruim) return;
      const tekst = b => Buffer.concat(b).toString('utf8');
      klaar({ status: e.status, signal: e.signal, uit: tekst(delen), stdout: tekst(apart.stdout), stderr: tekst(apart.stderr), ms: Date.now() - t0,
        fout: verlopen ? Object.assign(new Error('de grens van de stap is voorbij'), { code: 'ETIMEDOUT' }) : fout });
    });
  });
}

/* Hangt de haak op; `opruimen` mag async zijn. Geeft een functie die de haak
   weer afhaalt. Er is er een tegelijk. */
function bewaak(opruimen) {
  const op = sig => {
    if (afgebroken) return;
    afgebroken = sig;
    for (const k of lopend) dood(k, sig);
    const hard = setTimeout(() => { for (const k of lopend) dood(k, 'SIGKILL'); }, GRACE);
    Promise.resolve().then(opruimen).catch(e => console.error('[onderbroken] opruimen zakte: ' + (e && e.message)))
      .finally(() => {
        clearTimeout(hard);
        for (const k of lopend) dood(k, 'SIGKILL');
        console.error('\n[onderbroken] ' + sig + ': de ronde is gestopt en opgeruimd.');
        process.exit(CODE[sig]);
      });
  };
  for (const s of Object.keys(CODE)) process.on(s, op);
  return () => { for (const s of Object.keys(CODE)) process.removeListener(s, op); };
}

/* Na een onderbreking komt dit nooit terug. */
function door() { return afgebroken ? nooit() : Promise.resolve(); }

/* Wacht ms, of nooit na een onderbreking. */
function wacht(ms) { return afgebroken ? nooit() : new Promise(r => setTimeout(r, Math.max(1, ms))); }

module.exports = { draai, bewaak, door, wacht, CODE };
