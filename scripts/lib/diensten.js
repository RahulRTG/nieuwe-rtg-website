'use strict';
/* ============================================================================
   DE DIENSTEN VAN EEN JOB, HIER GESTART ZOALS DE RUNNER ZE START.

   Een job met `services:` krijgt op de runner voor zijn eerste stap een
   container per dienst: het image wordt opgehaald, de container gemaakt met de
   omgeving, de poorten en de gezondheidscontrole uit de YAML, en de runner
   wacht tot docker elke dienst gezond noemt. Pas dan draaien de stappen, en na
   de laatste gaan de containers weg. De Slotsuite doet dat hier voor de
   PostgreSQL-toetsen (scripts/slotsuite.js); de diensten zelf leest
   scripts/lib/werkstroom.js (dienstenVan) uit ci.yml.

   WAT HIER STRENGER IS, EN WAAROM.
     een bezette poort   staat er op deze machine al iets op 5432 of 6379 (een
                         eigen PostgreSQL van de ontwikkelaar), dan zakt de laag
                         en start er niets. Op de runner is de poort leeg, en de
                         toetsen zouden hier anders een database raken die de
                         keten nooit ziet, met data van iemand anders.
     de eigen container  na de start moet docker zeggen dat de hostpoort bij
                         de container hoort die hier net gemaakt is (`docker
                         port` op zijn id). Anders weet niemand wat de toetsen
                         straks raken.
     de pull             mislukt die, dan zakt de laag: een image dat hier al
                         stond, kan onder dezelfde tag een ouder image zijn dan
                         wat de runner ophaalt.
     opruimen            met de anonieme volumes erbij (`rm -f -v`), want hier
                         wordt de machine niet weggegooid. Blijft er een
                         container van deze ronde staan, dan zegt stop() dat.
   WAT HIER ANDERS IS, EN WAAROM DAT GEEN ANDERE HANDELING IS. De runner hangt
   de diensten aan een eigen netwerk met hun naam als alias en geeft ze CI en
   GITHUB_ACTIONS mee. Een stap op de runner zelf bereikt ze via localhost en
   de gepubliceerde poort, en hier net zo; de images lezen die twee namen niet.
   Hoe vaak de runner de gezondheid peilt, maakt niet uit: docker beslist of
   een dienst gezond is. Hier wordt gewacht tot docker dat zegt, of tot docker
   hem ongezond had moeten noemen (de start plus een ronde meer dan de pogingen,
   elk een interval en een time-out, alles uit de YAML of de standaard van
   docker).
   ========================================================================== */
const { spawnSync } = require('child_process');

const wacht = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.max(1, ms));
const kort = t => String(t || '').trim().split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 300);

/* Luistert er op deze machine al iets op deze poort, op IPv4 of IPv6? Een
   TCP-klop in een kindproces, zoals scripts/ci-lokaal.js zijn voorzieningen
   peilt: de rest van deze module is synchroon. */
function bezet(poort) {
  const r = spawnSync(process.execPath, ['-e', `
    const net = require('net');
    let open = 2, raak = false;
    for (const host of ['127.0.0.1', '::1']) {
      const s = net.connect(${Number(poort)}, host);
      const klaar = ja => { s.destroy(); raak = raak || ja; if (--open === 0) process.exit(raak ? 0 : 1); };
      s.setTimeout(600);
      s.on('connect', () => klaar(true));
      s.on('timeout', () => klaar(false));
      s.on('error', () => klaar(false));
    }
  `], { timeout: 5000 });
  return r.status === 0;
}

/* `diensten` zoals dienstenVan ze geeft. `ronde` is de naam van de ronde: de
   containers heten ernaar en dragen hem als label, zodat stop() kan nagaan dat
   er niets van deze ronde blijft staan. `docker` en `bezet` zijn er voor de
   toetsen; `grens` is hoe lang een pull mag duren. */
function start(diensten, opties) {
  const o = opties || {};
  const docker = o.docker || 'docker';
  const ronde = String(o.ronde || '');
  if (!/^[A-Za-z0-9][\w.-]*$/.test(ronde)) throw new Error('een ronde voor de diensten heeft een naam nodig die docker kan dragen');
  const label = 'rtg.slotsuite.ronde=' + ronde;
  const dk = (args, timeout) => {
    const r = spawnSync(docker, args, { encoding: 'utf8', timeout: timeout || 120000, maxBuffer: 16 * 1024 * 1024 });
    return { ok: r.status === 0, uit: String(r.stdout || ''), fout: r.error ? r.error.message : String(r.stderr || '') };
  };
  const ids = [];
  const regels = [];
  const stop = () => {
    if (!ids.length) return { ok: true };
    const weg = dk(['rm', '-f', '-v', ...ids]);
    const rest = dk(['ps', '-aq', '--filter', 'label=' + label]);
    if (weg.ok && rest.ok && !rest.uit.trim()) return { ok: true };
    return { ok: false, fout: 'de containers van deze ronde zijn niet weg (' + label + '): ' + kort(weg.fout || rest.fout || rest.uit) };
  };
  const mis = fout => ({ ok: false, fout, ids, regels, stop });

  for (const d of diensten)
    for (const p of d.poorten)
      if ((o.bezet || bezet)(p.host))
        return mis('poort ' + p.host + ' (' + d.naam + ') is hier al bezet; de laag gebruikt geen dienst die zij niet zelf startte');
  for (const d of diensten) {
    const r = dk(['pull', d.image], o.grens);
    if (!r.ok) return mis('docker pull ' + d.image + ' mislukte: ' + kort(r.fout));
  }
  const begin = new Map();
  for (const d of diensten) {
    const c = dk(['create', '--name', ronde + '-' + d.naam, '--label', label,
      ...d.poorten.flatMap(p => ['-p', p.host + ':' + p.container]),
      ...Object.entries(d.env).flatMap(([k, v]) => ['-e', k + '=' + v]),
      ...d.opties, d.image]);
    const id = c.uit.trim();
    if (!c.ok || !/^[0-9a-f]{12,64}$/.test(id)) return mis('de container van ' + d.naam + ' is niet gemaakt: ' + kort(c.fout || c.uit));
    ids.push(id);
    begin.set(d.naam, Date.now());
    const s = dk(['start', id]);
    if (!s.ok) return mis('de container van ' + d.naam + ' start niet: ' + kort(s.fout));
    for (const p of d.poorten) {
      const q = dk(['port', id, p.container + '/tcp']);
      const host = q.uit.split('\n').map(r => r.trim()).filter(Boolean).map(r => Number((/:(\d+)$/.exec(r) || [])[1]));
      if (!q.ok || !host.length || host.some(h => h !== p.host))
        return mis('poort ' + p.host + ' hoort niet bij de container van ' + d.naam + ' (' + id.slice(0, 12) + '): ' + kort(q.fout || q.uit));
    }
  }
  /* Gezond, of de reden waarom niet. */
  const gezond = (d, id) => {
    const g = d.gezondheid;
    const van = begin.get(d.naam);
    const tot = van + g.start + (g.retries + 1) * (g.interval + g.timeout);
    for (;;) {
      const r = dk(['inspect', '--format', '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}', id]);
      const [staat, oordeel] = r.uit.trim().split(/\s+/);
      if (r.ok && staat === 'running' && oordeel === 'healthy') {
        regels.push(d.naam + ' (' + d.image + ') gezond na ' + ((Date.now() - van) / 1000).toFixed(1) + ' s');
        return null;
      }
      if (!r.ok || staat !== 'running' || oordeel === 'unhealthy') {
        const log = dk(['inspect', '--format', '{{if .State.Health}}{{range .State.Health.Log}}{{.Output}}{{end}}{{end}}', id]);
        return d.naam + ' is ' + (!r.ok ? 'niet te lezen' : staat !== 'running' ? staat : 'ongezond') + ': ' + kort(log.uit || r.fout);
      }
      if (Date.now() > tot) return d.naam + ' is na ' + Math.round((tot - van) / 1000) + ' s nog niet gezond, en dan had docker hem al ongezond moeten noemen';
      wacht(Math.min(1000, g.interval));
    }
  };
  for (let i = 0; i < diensten.length; i++) {
    const fout = gezond(diensten[i], ids[i]);
    if (fout) return mis(fout);
  }
  return { ok: true, ids, regels, stop };
}

/* BEREIKT EEN STAP ALLEEN DIENSTEN DIE DE JOB START? Een stap die PostgreSQL of
   Redis vraagt (`voorzieningen`, uit scripts/lib/werkstroom.js), hoort hier
   precies de diensten te raken die deze module voor hem start: een DATABASE_URL
   of REDIS_URL op localhost en een hostpoort van een dienst van de job. Een
   ander adres is een database die de keten wel en deze machine niet heeft, of
   omgekeerd. Geeft de reden waarom niet, of null. */
const ADRES = [['postgres', 'DATABASE_URL', 5432], ['redis', 'REDIS_URL', 6379]];
function bereikt(env, voorzieningen, diensten) {
  const poorten = new Set((diensten || []).flatMap(d => d.poorten.map(p => p.host)));
  for (const [naam, sleutel, standaard] of ADRES) {
    if (!(voorzieningen || []).includes(naam)) continue;
    let u = null;
    try { u = new URL((env || {})[sleutel]); } catch (e) { /* geen adres: hieronder */ }
    if (!u || !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) || !poorten.has(Number(u.port) || standaard))
      return sleutel + ' bereikt een ' + naam + ' die de job niet start: ' + (env || {})[sleutel];
  }
  return null;
}

module.exports = { start, bezet, bereikt };
