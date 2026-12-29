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
                         wordt de machine niet weggegooid, en op het label van
                         de ronde (ruimOp), ook na een onderbreking tijdens de
                         start. Blijft er een container van deze ronde staan,
                         dan zegt stop() dat.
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
const OB = require('./onderbreekbaar');
const slots = require('./voorbereidingsslot');

const kort = t => String(t || '').trim().split('\n').filter(Boolean).slice(-3).join(' | ').slice(0, 300);

/* Luistert er op deze machine al iets op deze poort, op IPv4 of IPv6? Een
   TCP-klop op beide adressen. `o.verbind` is er voor de toets: niet elke
   machine heeft IPv6. */
function bezet(poort, o) {
  const verbind = (o && o.verbind) || ((p, host) => require('net').connect(p, host));
  const klop = host => new Promise(klaar => {
    const s = verbind(Number(poort), host);
    const uit = ja => { s.destroy(); klaar(ja); };
    s.setTimeout(600);
    s.on('connect', () => uit(true));
    s.on('timeout', () => uit(false));
    s.on('error', () => uit(false));
  });
  return Promise.all(['127.0.0.1', '::1'].map(klop)).then(ja => ja.some(Boolean));
}

/* docker, asynchroon en in een eigen procesgroep (scripts/lib/onderbreekbaar.js):
   een onderbreking breekt een pull of een gezondheidswacht meteen af.
   `opruim` mag ook na een onderbreking nog draaien. */
const dockerVan = docker => async (args, timeout, opruim) => {
  const r = await OB.draai(docker, args, { timeout: timeout || 120000, maxBuffer: 16 * 1024 * 1024, opruim, env: require('./kindomgeving').kindOmgeving({ omgeving: {} }) });
  if (r.fout || r.signal) slots.behoud('Docker-client onderbroken; afloop van daemonwerk vereist inspectie.');
  return { ok: r.status === 0 && !r.fout && !r.signal, uit: r.stdout, fout: r.fout ? r.fout.message : r.signal || r.stderr };
};
const labelVan = ronde => 'rtg.slotsuite.ronde=' + ronde;

/* OPRUIMEN OP HET LABEL, en niet alleen op de ids die start() kende. Een
   onderbreking kan vallen terwijl docker create nog loopt: dan maakt de daemon
   de container misschien nog, en kent niemand zijn id. Dus: weg wat bekend
   is, dan zoeken op het label en weg wat er nog staat, tot er niets meer is
   (drie rondes). `wachtMs` geeft de daemon eerst die tijd. */
async function ruimOp(dk, label, ids, wachtMs) {
  let weg = ids.length ? await dk(['rm', '-f', '-v', ...ids], 60000, true) : { ok: true };
  let rest = { ok: false, uit: '', fout: '' };
  for (let ronde = 0; ronde < 3; ronde++) {
    if (wachtMs) await new Promise(r => setTimeout(r, wachtMs));
    rest = await dk(['ps', '-aq', '--no-trunc', '--filter', 'label=' + label], 30000, true);
    const daar = rest.ok ? rest.uit.split('\n').map(x => x.trim()).filter(Boolean) : [];
    if (weg.ok && rest.ok && !daar.length) return { ok: true };
    if (!daar.length) break;
    weg = await dk(['rm', '-f', '-v', ...daar], 60000, true);
  }
  const fout = 'de containers van deze ronde zijn niet weg (' + label + '): ' + kort(weg.fout || rest.fout || rest.uit);
  slots.behoud(fout);
  return { ok: false, fout };
}
/* Voor wie onderbroken wordt en het resultaat van start() niet heeft. */
function opruimen(opties) {
  const o = opties || {};
  return ruimOp(dockerVan(o.docker || 'docker'), labelVan(o.ronde), [], 500);
}

/* `diensten` zoals dienstenVan ze geeft. `ronde` is de naam van de ronde: de
   containers heten ernaar en dragen hem als label, zodat stop() kan nagaan dat
   er niets van deze ronde blijft staan. `docker` en `bezet` zijn er voor de
   toetsen; `grens` is hoe lang een pull mag duren. Een naam die docker niet
   kan dragen, gooit meteen; de rest is een belofte. */
function start(diensten, opties) {
  slots.controleer();
  const o = opties || {};
  const ronde = String(o.ronde || '');
  if (!/^[A-Za-z0-9][\w.-]*$/.test(ronde)) throw new Error('een ronde voor de diensten heeft een naam nodig die docker kan dragen');
  return gaan(diensten, o, ronde);
}
async function gaan(diensten, o, ronde) {
  const dk = dockerVan(o.docker || 'docker');
  const label = labelVan(ronde);
  const ids = [];
  const regels = [];
  const stop = () => ruimOp(dk, label, ids, 0);
  const mis = fout => ({ ok: false, fout, ids, regels, stop });

  for (const d of diensten)
    for (const p of d.poorten)
      if (await (o.bezet || bezet)(p.host))
        return mis('poort ' + p.host + ' (' + d.naam + ') is hier al bezet; de laag gebruikt geen dienst die zij niet zelf startte');
  for (const d of diensten) {
    const r = await dk(['pull', d.image], o.grens);
    if (!r.ok) return mis('docker pull ' + d.image + ' mislukte: ' + kort(r.fout));
  }
  const begin = new Map();
  for (const d of diensten) {
    const c = await dk(['create', '--name', ronde + '-' + d.naam, '--label', label,
      ...d.poorten.flatMap(p => ['-p', p.host + ':' + p.container]),
      ...Object.entries(d.env).flatMap(([k, v]) => ['-e', k + '=' + v]),
      ...d.opties, d.image]);
    const id = c.uit.trim();
    if (!c.ok || !/^[0-9a-f]{12,64}$/.test(id)) return mis('de container van ' + d.naam + ' is niet gemaakt: ' + kort(c.fout || c.uit));
    ids.push(id);
    begin.set(d.naam, Date.now());
    const s = await dk(['start', id]);
    if (!s.ok) return mis('de container van ' + d.naam + ' start niet: ' + kort(s.fout));
    for (const p of d.poorten) {
      const q = await dk(['port', id, p.container + '/tcp']);
      const host = q.uit.split('\n').map(r => r.trim()).filter(Boolean).map(r => Number((/:(\d+)$/.exec(r) || [])[1]));
      if (!q.ok || !host.length || host.some(h => h !== p.host))
        return mis('poort ' + p.host + ' hoort niet bij de container van ' + d.naam + ' (' + id.slice(0, 12) + '): ' + kort(q.fout || q.uit));
    }
  }
  /* Gezond, of de reden waarom niet. */
  const gezond = async (d, id) => {
    const g = d.gezondheid;
    const van = begin.get(d.naam);
    const tot = van + g.start + (g.retries + 1) * (g.interval + g.timeout);
    for (;;) {
      const r = await dk(['inspect', '--format', '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}', id]);
      const [staat, oordeel] = r.uit.trim().split(/\s+/);
      if (r.ok && staat === 'running' && oordeel === 'healthy') {
        regels.push(d.naam + ' (' + d.image + ') gezond na ' + ((Date.now() - van) / 1000).toFixed(1) + ' s');
        return null;
      }
      if (!r.ok || staat !== 'running' || oordeel === 'unhealthy') {
        const log = await dk(['inspect', '--format', '{{if .State.Health}}{{range .State.Health.Log}}{{.Output}}{{end}}{{end}}', id]);
        return d.naam + ' is ' + (!r.ok ? 'niet te lezen' : staat !== 'running' ? staat : 'ongezond') + ': ' + kort(log.uit || r.fout);
      }
      if (Date.now() > tot) return d.naam + ' is na ' + Math.round((tot - van) / 1000) + ' s nog niet gezond, en dan had docker hem al ongezond moeten noemen';
      await OB.wacht(Math.min(1000, g.interval));
    }
  };
  for (let i = 0; i < diensten.length; i++) {
    const fout = await gezond(diensten[i], ids[i]);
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

module.exports = { start, stop: opruimen, bezet, bereikt };
