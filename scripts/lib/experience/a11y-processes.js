'use strict';

// Alleen de drie geïsoleerde a11y-shards laden deze module vooraf. Leg eigen
// launches vast voordat spawn terugkeert. Node-kinderen erven dezelfde preload
// en journal, zodat ook een kleinkind bekend blijft nadat zijn leider stopt.
const fs = require('node:fs');
const cp = require('node:child_process');
const { procesStart, procesLeeft } = require('../afbouw-afloop');
const veld = 'RTG_EXPERIENCE_A11Y_PROCESSEN';

function lees(bestand) {
  return fs.readFileSync(bestand, 'utf8').split('\n').filter(Boolean).map(regel => {
    const p = JSON.parse(regel);
    if (!Number.isSafeInteger(p.pid) || p.pid < 2 || !Number.isSafeInteger(p.start) || p.start < 1) {
      throw new Error('Ongeldige eigen a11y-launchidentiteit.');
    }
    return { pid: p.pid, start: p.start };
  });
}

if (process.env[veld]) {
  const bestand = process.env[veld];
  const preload = '--require=' + JSON.stringify(__filename);
  const opties = process.env.NODE_OPTIONS || '';
  if (!opties.includes(preload)) process.env.NODE_OPTIONS = (opties + ' ' + preload).trim();
  const start = cp.spawn;
  cp.spawn = function (...args) {
    // Ook een expliciet klein env-object behoudt uitsluitend onze twee
    // procesregistratievelden. De overige kindomgeving blijft ongewijzigd.
    const index = Array.isArray(args[1]) ? 2 : 1;
    const o = args[index];
    if (o?.env) args[index] = { ...o, env: { ...o.env, [veld]: bestand,
      NODE_OPTIONS: ((o.env.NODE_OPTIONS || '') + ' ' + preload).trim() } };
    const kind = start.apply(this, args);
    if (!Number.isSafeInteger(kind.pid)) return kind;
    try {
      const identiteit = { pid: kind.pid, start: procesStart(kind.pid) };
      if (identiteit.start === null) {
        if (procesLeeft(kind.pid)) throw new Error('Eigen a11y-launch heeft geen leesbare starttijd.');
      } else {
        fs.appendFileSync(bestand, JSON.stringify(identiteit) + '\n');
      }
    } catch (fout) {
      // Deze ChildProcess is zojuist door ons gestart; een onbekende identiteit
      // mag niet als bruikbare launch doorgaan.
      kind.kill('SIGKILL');
      throw fout;
    }
    return kind;
  };
}

module.exports = { lees };
