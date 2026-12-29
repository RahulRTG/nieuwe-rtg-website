/* DE VERSHEID VAN REGISTERS, GEVRAAGD IN EEN EIGEN PROCES.

   versheid() in ./stempel.js start per register enkele git-opdrachten en wacht
   daar synchroon op. In een meetscript is dat goed; in de server staat dan
   alles stil. Gemeten in De Beproeving van 28 december 2026: de eerste keer dat
   het kantoor het platformregister opende, wachtte elk ander verzoek ruim twee
   seconden mee. Het oordeel blijft bij stempel.js; alleen de plek verandert.

   Mislukt het aparte proces, dan is er geen oordeel, en dat is niet vers. */
'use strict';
const { execFile } = require('node:child_process');
const { versheid, nuCommit, stempelVan } = require('./stempel');

const ONBEKEND = Object.freeze({ vers: false, reden: 'de versheid is nu niet vast te stellen' });

function bereken(namen) {
  const nu = nuCommit(), uit = {};
  for (const naam of namen) {
    const s = stempelVan(naam);
    uit[naam] = s === undefined ? null : versheid(s, nu);   // null = het bestand is er niet
  }
  return uit;
}

/* Belooft altijd een antwoord per naam; verwerpt nooit. */
function versheidApart(namen, bestand = __filename) {
  const uniek = [...new Set(namen)];
  const onbekend = () => ({ gelukt: false, perNaam: Object.fromEntries(uniek.map(n => [n, ONBEKEND])) });
  return new Promise(klaar => {
    execFile(process.execPath, [bestand, ...uniek], { timeout: 30000, maxBuffer: 1 << 20, env: { PATH: process.env.PATH } }, (fout, stdout) => {
      if (fout) return klaar(onbekend());
      try {
        const perNaam = JSON.parse(stdout);
        klaar(uniek.every(n => Object.hasOwn(perNaam, n)) ? { gelukt: true, perNaam } : onbekend());
      } catch (e) { klaar(onbekend()); }
    });
  });
}

if (require.main === module) process.stdout.write(JSON.stringify(bereken(process.argv.slice(2))));

module.exports = { versheidApart, bereken, ONBEKEND };
