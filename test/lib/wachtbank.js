/* EEN BANK DIE OP BEVEL WACHT, en die zelf onthoudt wat zij kreeg.

   Voor de vraag wat er gebeurt als het misgaat TUSSEN "de bank heeft de opdracht" en
   "RTG heeft dat vastgelegd". De demobank (server/betaal/uitbetaling.js) antwoordt
   meteen en weet niets dat RTG niet weet. Deze voorzet wordt met NODE_OPTIONS voor de
   server geladen, schrijft elke opdracht eerst in een eigen bestand -- dat is wat de bank
   weet, ook als de server daarna wegvalt of alles terugdraait -- en laat haar pas
   antwoorden als de toets dat zegt. De servercode zelf blijft zoals zij is.

   Een echte bank herkent een opdracht aan haar sleutel. `opdrachten()` geeft daarom de
   sleutels: twee keer dezelfde is een betaling, twee verschillende zijn er twee. */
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
      return start(opdracht);
    };
  };
}

module.exports = () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wachtbank-')), slot = path.join(map, 'wacht');
  fs.writeFileSync(path.join(map, 'opdrachten'), '');
  const opdrachten = () => fs.readFileSync(path.join(map, 'opdrachten'), 'utf8').split('\n').filter(Boolean);
  return { omgeving: { NODE_OPTIONS: '-r ' + __filename, RTG_WACHTBANK: map },
    opdrachten, betalingen: () => new Set(opdrachten()).size,
    houd: () => fs.writeFileSync(slot, ''), laatGaan: () => fs.rmSync(slot, { force: true }),
    weg: () => fs.rmSync(map, { recursive: true, force: true }) };
};
