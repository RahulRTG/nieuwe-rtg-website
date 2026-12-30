#!/usr/bin/env node
'use strict';

/* DEZELFDE A11Y-METING, OP DRIE LOKALE PROCESSEN.

   EXPERIENCEWERKT draaide alle 317 routes achter elkaar in een unit-scherf en
   raakte daardoor na 42 minuten zijn procesdeadline. De bestaande a11y-meter
   kan al veilig delen meten en scripts/a11y-oordeel.js kan die delen al
   fail-closed samenvoegen. Deze adapter verbindt alleen die twee bestaande
   verantwoordelijkheden: drie metingen tegelijk, daarna precies een oordeel.

   Drie is bewust. Twee scherven bereikten op de volledige 316-routevoorraad de
   harde uurgrens voordat zij een oordeel konden teruggeven. Vier lokale
   Chromium-processen maakten de runner niet sneller maar veroorzaakten
   30-secondennavigatietime-outs. Drie houdt dezelfde routevoorraad en hetzelfde
   eindoordeel, met voldoende ruimte voor een expliciete fail-closed uitslag.

   In CI meet elk deel op een eigen machine (experience-a11y-deel.js) en leest de proef de
   drie enveloppen uit RTG_EXPERIENCE_A11Y_DELEN; zie lib/experience/a11y-delen.js.
   Zonder die map meet deze adapter zelf, zoals voorheen.

   Dit is geen tweede meter. Een ontbrekend deel, dubbele route, afwijkende
   browser, schermgat of globale budgetoverschrijding laat het oordeel zakken en
   er wordt dan geen samengevoegde Experience-meting geschreven. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { kringVan, zelfdeProces } = require('./lib/afbouw-afloop');
const processen = require('./lib/experience/a11y-processes');
const aanlevering = require('./lib/experience/a11y-delen');

const ROOT = path.join(__dirname, '..');
const DELEN = 3;
// De executor heeft 60 minuten. De producent moet vóór die buitengrens zijn
// eigen fout, deelstaarten en opruiming kunnen afronden.
const BUDGET_MS = 58 * 60 * 1000;

function staart(bestand, regels = 80) {
  try { return fs.readFileSync(bestand, 'utf8').split('\n').slice(-regels).join('\n'); }
  catch (_) { return ''; }
}

async function scan({ metingUit, root = ROOT, timeoutMs = BUDGET_MS, alleen = null, aangeleverd = null, kandidaat = {} }) {
  if (!metingUit) throw new Error('--meting=<bestand> is verplicht.');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > BUDGET_MS) {
    throw new Error('Ongeldig Experience-a11y-procesbudget.');
  }
  if (alleen !== null && (!Number.isInteger(alleen) || alleen < 1 || alleen > DELEN)) throw new Error('Onbekend a11y-deel.');
  if (process.platform === 'win32') throw new Error('Experience-a11y vereist geïsoleerde POSIX-procesgroepen.');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-experience-a11y-delen-'));
  const kinderen = new Set(), afsluitingen = new Map(), journals = new Map(), logs = [];
  let onderbroken = null, opruimfout = false;
  const deadline = Date.now() + timeoutMs;
  const meld = bericht => logs.push(bericht);
  const signaalNaar = (pid, signaal) => {
    try { process.kill(pid, signaal); }
    catch (fout) {
      if (fout.code !== 'ESRCH') {
        opruimfout = true;
        meld('Opruimen procesgroep mislukt: ' + fout.message);
      }
    }
  };
  const stop = kind => {
    if (!Number.isInteger(kind.pid)) return Promise.resolve();
    if (afsluitingen.has(kind)) return afsluitingen.get(kind);
    // De launchjournal bewaart ook detached kinderen van een reeds verdwenen
    // shard. Lees hun actuele descendants zolang die eigen leiders nog leven.
    const kring = new Map();
    const legVast = () => {
      let launches = [];
      try { launches = processen.lees(journals.get(kind)); }
      catch (fout) { opruimfout = true; meld('Eigen launchjournal onleesbaar: ' + fout.message); }
      const huidig = kringVan(kind.pid);
      for (const p of launches) if (zelfdeProces(p)) huidig.push(p, ...kringVan(p.pid));
      for (const p of huidig) kring.set(p.pid + ':' + p.start, p);
    };
    legVast();
    signaalNaar(-kind.pid, 'SIGTERM');
    const klaar = (async () => {
      // Playwrights bestaande SIGTERM-handler sluit zijn browser en profiel.
      await new Promise(resolve => setTimeout(resolve, 1000));
      legVast();
      const eigen = [...kring.values()];
      for (const proces of eigen.reverse()) if (zelfdeProces(proces)) {
        signaalNaar(-proces.pid, 'SIGKILL');
        signaalNaar(proces.pid, 'SIGKILL');
      }
      signaalNaar(-kind.pid, 'SIGKILL');
      for (let poging = 0; poging < 20 && eigen.some(zelfdeProces); poging++) {
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      if (eigen.some(zelfdeProces)) {
        opruimfout = true;
        meld('Eigen browser- of serverprocessen bleven na afsluiten bestaan.');
      }
    })();
    afsluitingen.set(kind, klaar);
    return klaar;
  };
  const breekAf = reden => {
    onderbroken ||= reden;
    for (const kind of kinderen) stop(kind);
  };
  const bijSignaal = () => breekAf('signaal');
  for (const signaal of ['SIGTERM', 'SIGINT']) process.on(signaal, bijSignaal);
  const timer = setTimeout(() => breekAf('procesbudget overschreden'), timeoutMs);
  function meet(nummer) {
    const meting = path.join(map, `deel-${nummer}.json`);
    const log = path.join(map, `deel-${nummer}.log`);
    const journal = path.join(map, `deel-${nummer}.processen`);
    fs.writeFileSync(journal, '', { mode: 0o600 });
    const fd = fs.openSync(log, 'w');
    return new Promise(resolve => {
      let klaar = false;
      const rondAf = resultaat => {
        if (klaar) return;
        klaar = true;
        kinderen.delete(kind);
        fs.closeSync(fd);
        resolve(resultaat);
      };
      const kind = cp.spawn(process.execPath,
        ['--require', require.resolve('./lib/experience/a11y-processes'),
          'scripts/a11y.js', `--deel=${nummer}/${DELEN}`, `--meting=${meting}`], {
          cwd: root,
          env: { ...process.env, A11Y_STRICT: '1', RTG_EXPERIENCE_A11Y_PROCESSEN: journal },
          detached: true,
          stdio: ['ignore', fd, fd]
        });
      journals.set(kind, journal);
      kinderen.add(kind);
      kind.on('error', async fout => {
        breekAf('deel kon niet starten');
        await stop(kind);
        rondAf({ nummer, status: 1, fout, log, meting });
      });
      kind.once('exit', () => { void stop(kind); });
      kind.on('close', async status => {
        if (status !== 0 || !fs.existsSync(meting)) breekAf('deel mislukt of meting ontbreekt');
        await stop(kind);
        rondAf({ nummer, status: status ?? 1, log, meting });
      });
    });
  }

  try {
    // Alleen deze nieuwe ronde kan een meting opleveren, nooit een oud bestand.
    fs.rmSync(metingUit, { force: true });
    let resultaten;
    if (aangeleverd !== null) {
      try {
        resultaten = aanlevering.lees(aangeleverd, { delen: DELEN, ...kandidaat }).map(({ nummer, meting: inhoud }) => {
          const meting = path.join(map, `deel-${nummer}.json`);
          fs.writeFileSync(meting, JSON.stringify(inhoud));
          return { nummer, status: 0, meting };
        });
      } catch (fout) { return { status: 1, log: '[experience-a11y] aangeleverde delen geweigerd: ' + fout.message }; }
    } else {
      resultaten = await Promise.all((alleen ? [alleen] : Array.from({ length: DELEN }, (_, i) => i + 1)).map(meet));
    }
    const mislukt = resultaten.filter(resultaat => resultaat.status !== 0 || !fs.existsSync(resultaat.meting));
    if (onderbroken || opruimfout || mislukt.length) {
      meld('[experience-a11y] onvolledig: ' + (onderbroken || (opruimfout ? 'opruimen mislukt' : 'deel mislukt')));
      for (const resultaat of resultaten) {
        meld(`[experience-a11y] deel ${resultaat.nummer}/${DELEN}: status ${resultaat.status}.`);
        if (resultaat.fout) meld(resultaat.fout.message);
        const log = staart(resultaat.log);
        if (log) meld(log);
      }
      return { status: 1, log: logs.join('\n') };
    }

    // Een los deel velt geen oordeel; het levert alleen zijn ruwe meting af.
    if (alleen) {
      fs.copyFileSync(resultaten[0].meting, metingUit);
      return { status: 0, log: staart(resultaten[0].log) };
    }
    const oordeel = cp.spawnSync(process.execPath,
      ['scripts/a11y-oordeel.js', map, `--delen=${DELEN}`, `--meting=${metingUit}`], {
        cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
        timeout: Math.max(1, deadline - Date.now())
      });
    if (oordeel.stdout) meld(oordeel.stdout);
    if (oordeel.stderr) meld(oordeel.stderr);
    if (oordeel.error) meld(oordeel.error.message);
    const status = oordeel.status === 0 && fs.existsSync(metingUit) ? 0 : 1;
    if (status) fs.rmSync(metingUit, { force: true });
    return { status, log: logs.join('\n') };
  } finally {
    clearTimeout(timer);
    for (const signaal of ['SIGTERM', 'SIGINT']) process.removeListener(signaal, bijSignaal);
    await Promise.all([...kinderen].map(stop));
    fs.rmSync(map, { recursive: true, force: true });
  }
}

if (require.main === module) {
  const metingUit = (process.argv.find(arg => arg.startsWith('--meting=')) || '').slice(9);
  scan({ metingUit }).then(resultaat => {
    if (resultaat.log) console.log(resultaat.log);
    process.exitCode = resultaat.status;
  }).catch(fout => {
    console.error('[experience-a11y] fout:', fout.message);
    process.exitCode = 1;
  });
}

module.exports = { scan, BUDGET_MS, DELEN };
