/* EEN BANK DIE OP BEVEL WACHT, en die zelf onthoudt wat zij kreeg.

   Voor de vraag wat er gebeurt als het misgaat TUSSEN "de bank heeft de opdracht" en
   "RTG heeft dat vastgelegd". De demobank (server/betaal/uitbetaling.js) antwoordt
   meteen en weet niets dat RTG niet weet. Deze voorzet wordt met NODE_OPTIONS voor de
   server geladen, schrijft elke opdracht eerst in een eigen bestand -- dat is wat de bank
   weet, ook als de server daarna wegvalt of alles terugdraait -- en laat haar pas
   antwoorden als de toets dat zegt. De servercode zelf blijft zoals zij is.

   Een echte bank herkent een opdracht aan haar sleutel. `opdrachten()` geeft daarom de
   sleutels: twee keer dezelfde is een betaling, twee verschillende zijn er twee.

   `houdVast()` wacht een stap eerder: RTG heeft geboekt, maar die boeking staat nog niet
   vast en de bank weet van niets. Sinds 1 januari 2027 is dat het enige moment waarop een
   botsing een betaling nog kan terugdraaien (kern/betaalopdracht/aanbieden.js).
   `weiger(true)` laat de bank elke opdracht uitdrukkelijk afwijzen. */
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const MAP = process.env.RTG_WACHTBANK;

if (MAP) {
  const pad = require.resolve('../../server/betaal/uitbetaling'), echt = require(pad);
  require.cache[pad].exports = (deps) => {
    const start = echt(deps);
    return async (opdracht) => {
      fs.appendFileSync(path.join(MAP, 'opdrachten'), opdracht.idempotentieSleutel + '\n');
      while (fs.existsSync(path.join(MAP, 'wacht'))) await new Promise((r) => setTimeout(r, 15));
      if (fs.existsSync(path.join(MAP, 'weiger'))) return { id: 'nee_' + Date.now(), status: 'geweigerd' };
      return start(opdracht);
    };
  };
  const aanbieden = require('../../server/kern/betaalopdracht/aanbieden'), naVastleggen = aanbieden.naVastleggen;
  aanbieden.naVastleggen = async (...wat) => {
    if (fs.existsSync(path.join(MAP, 'wacht-vast'))) fs.appendFileSync(path.join(MAP, 'geboekt'), '.');
    while (fs.existsSync(path.join(MAP, 'wacht-vast'))) await new Promise((r) => setTimeout(r, 15));
    return naVastleggen(...wat);
  };
}

module.exports = () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wachtbank-')), slot = path.join(map, 'wacht'), vast = path.join(map, 'wacht-vast'), geboekt = path.join(map, 'geboekt');
  fs.writeFileSync(path.join(map, 'opdrachten'), '');
  const opdrachten = () => fs.readFileSync(path.join(map, 'opdrachten'), 'utf8').split('\n').filter(Boolean);
  return { omgeving: { NODE_OPTIONS: '-r ' + __filename, RTG_WACHTBANK: map },
    opdrachten, betalingen: () => new Set(opdrachten()).size,
    houd: () => fs.writeFileSync(slot, ''), laatGaan: () => { fs.rmSync(slot, { force: true }); fs.rmSync(vast, { force: true }); },
    houdVast: () => { fs.rmSync(geboekt, { force: true }); fs.writeFileSync(vast, ''); }, geboekt: () => fs.existsSync(geboekt),
    weiger: (aan) => (aan ? fs.writeFileSync(path.join(map, 'weiger'), '') : fs.rmSync(path.join(map, 'weiger'), { force: true })),
    weg: () => fs.rmSync(map, { recursive: true, force: true }) };
};
