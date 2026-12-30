'use strict';

// Levenscyclus van de eigen procesgroepen; geladen binnen een bestaande hostlease.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const bewaakteWachters = new Set();

function leesGroepsleden(pid) {
  const tekst = execFileSync('ps', ['-ax', '-o', 'pid=', '-o', 'pgid=', '-o', 'stat='],
    { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'pipe'] });
  return tekst.trim().split('\n').filter(Boolean).map(regel => {
    const m = regel.trim().match(/^(\d+)\s+(\d+)\s+(\S+)/);
    if (!m) throw new Error('Procesgroepen zijn niet betrouwbaar leesbaar; hostslot blijft staan.');
    return { pid: Number(m[1]), groep: Number(m[2]), zombie: m[3].startsWith('Z') };
  }).filter(p => p.groep === pid && !p.zombie);
}

function groepsleden(groep) {
  const leden = leesGroepsleden(groep.pid);
  let onbekend = !groep.start;
  if (!onbekend && leden.some(p => p.pid === groep.pid)) {
    const start = require('./procinfo').procesStart(groep.pid);
    if (start === null) {
      // De leider kan tussen ps en de starttijdlezing stoppen. Alleen een
      // verse lijst zonder levende leider mag de bestaande leiderloze-groep-
      // opruiming gebruiken. Een aanwezige/onleesbare of hergebruikte PID niet.
      const vers = leesGroepsleden(groep.pid);
      if (!vers.some(p => p.pid === groep.pid)) return vers;
    }
    onbekend = start !== groep.start;
  }
  if (leden.length && onbekend)
    throw new Error('Procesidentiteit veranderde; geen signaal verstuurd en hostslot blijft staan.');
  return leden;
}

function sein(groep, signaal) {
  if (!groepsleden(groep).length) return;
  try { process.kill(-groep.pid, signaal); }
  catch (e) { if (e.code !== 'ESRCH') throw e; }
}
const wacht = ms => new Promise(resolve => setTimeout(resolve, ms));

async function ruimGroep(groep) {
  // Een bewuste cleanup mag de watcher stoppen; iedere andere exit is onzeker.
  bewaakteWachters.delete(groep.pid);
  if (groepsleden(groep).length) {
    sein(groep, 'SIGTERM');
    for (let i = 0; i < 10 && groepsleden(groep).length; i++) await wacht(50);
    if (groepsleden(groep).length) sein(groep, 'SIGKILL');
    for (let i = 0; i < 20 && groepsleden(groep).length; i++) await wacht(50);
  }
  if (groepsleden(groep).length) throw new Error('Kindprocessen zijn niet aantoonbaar gestopt; hostslot blijft staan.');
  if (groep.wachter) await ruimGroep(groep.wachter);
  try { fs.unlinkSync(groep.pad); } catch (e) { if (e.code !== 'ENOENT') throw e; }
}

async function proces(actief, cmd, args, opties = {}) {
  if ((!opties.opruimen && actief.controller.signal.aborted) || opties.signaal?.aborted) throw new Error('Lokale uitvoering onderbroken.');
  const kind = spawn(cmd, args, { cwd: opties.cwd, detached: true,
    // Een expliciete omgeving is volledig: filtering mag nooit terugvallen op de shell.
    env: { ...(opties.env === undefined ? process.env : opties.env), ...actief.omgeving },
    stdio: opties.stdio || ['ignore', 'pipe', 'pipe'] });
  let fout, stdout = '', stderr = '', verlopen = false, stopfout;
  const einde = new Promise(resolve => {
    kind.once('error', e => { fout = e; resolve({ status: null, signal: null }); });
    kind.once('exit', (status, signal) => resolve({ status, signal }));
  });
  const gesloten = new Promise(resolve => kind.once('close', resolve));
  if (!kind.pid) { const uit = await einde; return { ...uit, error: fout, stdout, stderr }; }
  const groep = { pid: kind.pid, start: require('./procinfo').procesStart(kind.pid) };
  groep.pad = path.join(actief.slot, 'groepen', String(kind.pid) + '.json');
  try { fs.writeFileSync(groep.pad, JSON.stringify(groep), { mode: 0o600, flag: 'wx' }); }
  catch (e) {
    // Ook als de melding op dezelfde schrijffout stuit, blijft cleanup verplicht.
    try { actief.behoud('Procesgroep kon niet worden geregistreerd.'); }
    finally {
      try { await ruimGroep(groep); }
      catch (opruimfout) { actief.behoud(opruimfout.message); }
    }
    throw e;
  }
  // Een SIGKILL van de uitvoerder kan geen finally uitvoeren. De wachter
  // bewaakt precies deze ouderidentiteit en groep; het hostslot blijft bewaard.
  const wachter = spawn(process.execPath, [path.join(__dirname, 'procesgroep.js'), '--waak',
    JSON.stringify({ ouder: { pid: process.pid, start: require('./procinfo').procesStart(process.pid) }, groep })],
  { env: {}, detached: true, stdio: 'ignore' });
  wachter.on('error', () => actief.behoud('Procesgroepwachter kon niet starten.'));
  if (!wachter.pid) {
    actief.behoud('Procesgroepwachter ontbreekt.');
    await ruimGroep(groep);
    throw new Error('Procesgroepwachter ontbreekt.');
  }
  bewaakteWachters.add(wachter.pid);
  wachter.on('exit', (code, signal) => {
    if (!bewaakteWachters.delete(wachter.pid)) return;
    actief.behoud('Procesgroepwachter stopte onverwacht: ' + (signal || code));
    actief.controller.abort();
  });
  groep.wachter = { pid: wachter.pid, start: require('./procinfo').procesStart(wachter.pid),
    pad: path.join(actief.slot, 'groepen', String(wachter.pid) + '.json') };
  try {
    fs.writeFileSync(groep.wachter.pad, JSON.stringify(groep.wachter), { mode: 0o600, flag: 'wx' });
    fs.writeFileSync(groep.pad, JSON.stringify(groep), { mode: 0o600 });
  } catch (e) {
    try { actief.behoud('Procesgroepwachterregistratie is onzeker.'); }
    finally { await ruimGroep(groep); }
    throw e;
  }
  let escalatie, weiger;
  const onbekend = new Promise((resolve, reject) => { weiger = reject; });
  const stop = () => {
    if (verlopen) return;
    verlopen = true;
    try { sein(groep, 'SIGTERM'); } catch (e) { stopfout = e; weiger(e); }
    escalatie ||= setTimeout(() => { try { sein(groep, 'SIGKILL'); } catch (e) { stopfout = e; weiger(e); } }, 500);
  };
  // Eerst registratie en stop/escalatie; tijdens mislukte registratie ruimt
  // ruimGroep zelf op. Zo kan gebufferde uitvoer nooit een ongeinitialiseerde
  // stop-handler aanroepen terwijl die cleanup asynchroon wacht.
  let bytes = 0;
  for (const [stroom, voegToe] of [[kind.stdout, s => { stdout += s; }], [kind.stderr, s => { stderr += s; }]])
    stroom?.on('data', b => {
      bytes += b.length;
      if (bytes <= (opties.maxBuffer || 256 * 1024 * 1024)) voegToe(b.toString());
      else { fout = new Error('Uitvoer overschreed de buffergrens.'); stop(); }
    });
  const timer = setTimeout(stop, opties.timeout || 90 * 60 * 1000);
  const signaal = opties.opruimen ? new AbortController().signal : actief.controller.signal;
  signaal.addEventListener('abort', stop, { once: true });
  opties.signaal?.addEventListener('abort', stop, { once: true });
  try {
    const uit = await Promise.race([einde, onbekend]);
    if (stopfout) throw stopfout;
    if (!opties.bewaarGroep || uit.status !== 0 || uit.signal || fout || verlopen) await ruimGroep(groep);
    let grens;
    try {
      await Promise.race([gesloten, new Promise((resolve, reject) => {
        grens = setTimeout(() => { actief.behoud('Uitvoerstromen bleven open.'); reject(new Error('Uitvoerstromen bleven open na procesafloop; hostslot blijft staan.')); }, 2000);
      })]);
    } finally { clearTimeout(grens); }
    return { ...uit, groep, error: fout || (verlopen ? Object.assign(new Error('Opdracht onderbroken of tijdsgrens overschreden.'), { code: 'ETIMEDOUT' }) : undefined), stdout, stderr };
  } catch (e) {
    actief.behoud(e.message);
    throw e;
  } finally {
    clearTimeout(timer); clearTimeout(escalatie);
    if (stopfout) { kind.unref(); kind.stdout?.destroy(); kind.stderr?.destroy(); }
    signaal.removeEventListener('abort', stop);
    opties.signaal?.removeEventListener('abort', stop);
  }
}

module.exports = { proces, ruimGroep };
