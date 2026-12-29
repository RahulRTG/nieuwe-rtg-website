'use strict';

// Lokale werkcoördinatie, geen bewijsautoriteit. Een achtergebleven slot kan
// nog bij levende kindprocessen horen; leeftijd of een dode ouder is geen vrijgave.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');

function hostpad() {
  const host = crypto.createHash('sha256').update(os.hostname()).digest('hex').slice(0, 16);
  return path.join(os.homedir(), '.rtg', 'voorbereiding', host + '.lock');
}

function neem(slot, root) {
  fs.mkdirSync(path.dirname(slot), { recursive: true, mode: 0o700 });
  try { fs.mkdirSync(slot, { mode: 0o700 }); }
  catch (e) {
    if (e.code === 'EEXIST') throw new Error('Er is al een voorbereiding actief of onderbroken; ' +
      'inspecteer het bestaande slot en eigenaar.json: ' + slot);
    throw e;
  }
  const pad = path.join(slot, 'eigenaar.json');
  const eigenaar = { id: crypto.randomUUID(), pid: process.pid, root,
    gestart: new Date().toISOString() };
  try { fs.writeFileSync(pad, JSON.stringify(eigenaar), { mode: 0o600, flag: 'wx' }); }
  catch (e) { fs.rmSync(slot, { recursive: true, force: true }); throw e; }
  const vrij = () => {
    if (!fs.existsSync(slot)) return;
    const nu = JSON.parse(fs.readFileSync(pad, 'utf8'));
    if (nu.id !== eigenaar.id) throw new Error('Eigenaar van voorbereidingsslot veranderde; laat het slot staan: ' + slot);
    fs.rmSync(slot, { recursive: true, force: true });
  };
  vrij.eigenaar = eigenaar;
  return vrij;
}

// Alleen dit transportveld hoort niet bij de inhoudelijke bewijsomgeving.
const OMGEVING = 'RTG_VOORBEREIDING_LEASE';
const keten = new (require('node:async_hooks').AsyncLocalStorage)();
let actief = null;

function erfenis() {
  if (!process.env[OMGEVING]) return null;
  const proc = require('./procinfo'); // CI importeert deze module ook zonder runtime-afhankelijkheden.
  let context, eigenaar;
  try {
    context = JSON.parse(process.env[OMGEVING]);
    eigenaar = JSON.parse(fs.readFileSync(path.join(context.slot, 'eigenaar.json'), 'utf8'));
  } catch (e) { throw new Error('Ongeldige geërfde voorbereidingslease.'); }
  if (eigenaar.id !== context.id || !eigenaar.start || proc.procesStart(eigenaar.pid) !== eigenaar.start)
    throw new Error('De eigenaar van de voorbereidingslease is niet aantoonbaar actief.');
  let pid = process.pid;
  const gezien = new Set();
  while (pid && pid !== eigenaar.pid && !gezien.has(pid)) { gezien.add(pid); pid = proc.ouderVan(pid); }
  if (pid !== eigenaar.pid || (pid === process.pid && actief?.id !== eigenaar.id))
    throw new Error('Voorbereidingslease hoort niet bij deze procesafstamming.');
  return context;
}

async function metHost(root, werk, opties = {}) {
  if (actief) {
    if (keten.getStore() !== actief) throw new Error('Er is al een voorbereiding actief in een andere lokale opdracht.');
    return werk();
  }
  if (process.platform === 'win32') throw new Error('Veilige procesgroepannulering is op dit platform niet beschikbaar.');
  // Een expliciet fixturepad is een geïsoleerde proef, geen geërfde hostlease.
  const geerfd = opties.hostslot ? null : erfenis();
  const slot = geerfd?.slot || opties.hostslot || hostpad();
  const vrij = geerfd ? null : neem(slot, root);
  const oud = process.env[OMGEVING];
  const controller = new AbortController();
  let onderbroken = false;
  const stop = signaal => { onderbroken = typeof signaal === 'string' ? signaal : 'SIGTERM'; controller.abort(); };
  try {
    if (vrij) {
      vrij.eigenaar.start = require('./procinfo').procesStart(process.pid);
      if (!vrij.eigenaar.start) throw new Error('Starttijd van sloteigenaar ontbreekt.');
      fs.writeFileSync(path.join(slot, 'eigenaar.json'), JSON.stringify(vrij.eigenaar), { mode: 0o600 });
    }
    actief = { slot, id: geerfd?.id || vrij.eigenaar.id, controller, behoud, opruimers: new Set() };
    process.env[OMGEVING] = JSON.stringify({ slot, id: actief.id });
    actief.omgeving = { [OMGEVING]: process.env[OMGEVING] };
    fs.mkdirSync(path.join(slot, 'groepen'), { recursive: true, mode: 0o700 });
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    process.on('SIGHUP', stop);
    opties.signaal?.addEventListener('abort', stop, { once: true });
    if (opties.signaal?.aborted) stop();
    const uit = await keten.run(actief, werk);
    if (onderbroken) throw Object.assign(new Error('Lokale uitvoering onderbroken.'), { exitcode: { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }[onderbroken] });
    return uit;
  } catch (e) {
    if (onderbroken) e.exitcode = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }[onderbroken];
    throw e;
  } finally {
    try {
      await keten.run(actief, async () => {
        for (const opruimen of [...(actief?.opruimers || [])].reverse()) {
          try { await opruimen(); } catch (e) { behoud(e.message); }
        }
      });
      // Alleen de buitenste eigenaar ruimt ALLE geregistreerde groepen op.
      // Een geneste ingang mag zijn eigen procesgroep nooit opruimen.
      if (vrij) {
        const map = path.join(slot, 'groepen');
        for (const naam of fs.existsSync(map) ? fs.readdirSync(map) : []) {
          const pad = path.join(map, naam);
          try { await require('./voorbereidingsproces').ruimGroep({ ...JSON.parse(fs.readFileSync(pad, 'utf8')), pad }); }
          catch (e) { if (e.code !== 'ENOENT') throw e; }
        }
        if (fs.existsSync(map) && fs.readdirSync(map).length) throw new Error('Nog geregistreerde kindgroepen; hostslot blijft staan.');
        const onzeker = path.join(slot, 'onzeker.log');
        if (actief?.onzeker || fs.existsSync(onzeker)) throw new Error('Afloop is niet aantoonbaar; hostslot blijft staan: ' +
          (actief?.onzeker || fs.readFileSync(onzeker, 'utf8')));
        vrij();
      }
    } catch (e) {
      if (onderbroken) e.exitcode = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 }[onderbroken];
      throw e;
    } finally {
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
      process.removeListener('SIGHUP', stop);
      opties.signaal?.removeEventListener('abort', stop);
      actief = null;
      if (oud === undefined) delete process.env[OMGEVING]; else process.env[OMGEVING] = oud;
    }
  }
}

// Alle lange lokale opdrachten gebruiken dit pad. Hun groepen blijven in het
// bestaande hostslot geregistreerd totdat geen uitvoerbare leden meer bestaan.
function behoud(reden) {
  if (!actief) throw new Error('Geen actief hostslot.');
  actief.onzeker = String(reden);
  fs.appendFileSync(path.join(actief.slot, 'onzeker.log'), process.pid + ': ' + reden + '\n', { mode: 0o600 });
}

async function proces(cmd, args, opties = {}) {
  if (!actief || keten.getStore() !== actief) throw new Error('Een uitvoerende opdracht vereist het hostslot.');
  if (!opties.opruimen) controleer();
  return require('./voorbereidingsproces').proces(actief, cmd, args, opties);
}

function controleer() {
  if (!actief || keten.getStore() !== actief) throw new Error('Een uitvoerende opdracht vereist het hostslot.');
  if (actief.controller.signal.aborted) throw new Error('Lokale uitvoering onderbroken.');
  if (actief.onzeker || fs.existsSync(path.join(actief.slot, 'onzeker.log')))
    throw new Error('Afloop is niet aantoonbaar; geen vervolgwerk binnen deze lease.');
}
function opruiming(werk) {
  controleer();
  const context = actief;
  context.opruimers.add(werk);
  return () => context.opruimers.delete(werk);
}
async function ruimGroep(groep) {
  if (!actief || keten.getStore() !== actief || path.dirname(groep.pad) !== path.join(actief.slot, 'groepen'))
    throw new Error('Procesgroep hoort niet bij het actieve hostslot.');
  try { await require('./voorbereidingsproces').ruimGroep(groep); }
  catch (e) { behoud(e.message); throw e; }
}
module.exports = { hostpad, neem, metHost, proces, behoud, controleer, opruiming, ruimGroep, OMGEVING };
