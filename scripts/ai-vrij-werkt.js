#!/usr/bin/env node
/*
  EEN BEPERKTE KWALIFICATIE, GEEN APPBREDE EINDCLAIM.

  `npm run ai:vrij:werkt` start standaard één gerichte integratieproef in de
  harde no-modelstand. De proef wist elke bekende provider- en lokale-model-
  instelling uit de kindomgeving, zet beide AI-kranen dicht en laadt een
  netwerk-slot dat alleen loopback voor de testserver toelaat.

  Hij bewijst representatieve toegestane paden en eerlijke uitwegen voor lid,
  leverancier en Foundation-gebruiker. Hij bewijst NIET dat iedere route,
  persona, taal- of toegankelijkheidsvariant van de app al zonder AI
  gelijkwaardig werkt. Die ruimere uitspraak vraagt een expliciete
  rol-maal-taak-matrix, niet een groen vinkje van deze ene proef.

  --taken voert de bestaande voltooiproef uit (optioneel --alleen=naam),
  --bediening de gerichte browserregressie. Beide erven dezelfde grendel en
  schrijven geen canoniek bewijsregister over.
*/
'use strict';

const path = require('node:path');
const { spawn } = require('node:child_process');

const WORTEL = path.join(__dirname, '..');
const TOETS = path.join(WORTEL, 'test', 'ai-vrij-werkt.test.js');
const NETWERK_SLOT = path.join(WORTEL, 'test', 'ai-vrij-netwerk-slot.js');

/* Alleen omgevingsnamen waarmee de centrale keten een modelprovider kan
   bereiken. `RTG_AI_UIT=1` is de primaire grendel; dit wissen voorkomt dat
   een test per ongeluk leunt op een sleutel of lokale server van de machine. */
const MODEL_OMGEVING = [
  'AI_MODEL_KORT', 'AI_VOLGORDE',
  'ANTHROPIC_API_KEY', 'ANTHROPIC_BASE_URL',
  'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'OPENAI_MODEL',
  'GEMINI_API_KEY', 'GEMINI_BASE_URL', 'GEMINI_MODEL', 'GOOGLE_API_KEY',
  'LOES_API_URL', 'LOES_API_KEY', 'LOES_MODEL', 'LOES_TIMEOUT_MS',
  'LOCAL_AI_URL', 'LOCAL_AI_BASE_URL', 'LOCAL_AI_KEY', 'LOCAL_AI_LAN_TOESTAAN',
  'LOCAL_AI_MODEL', 'LOCAL_AI_MODEL_KORT', 'LOCAL_AI_MODEL_TOOLS', 'LOCAL_AI_MODEL_VISION', 'LOCAL_AI_MODEL_SPRAAK',
  'LOCAL_AI_CONTEXT', 'LOCAL_AI_GELIJKTIJDIG', 'LOCAL_AI_REASONING',
  'LOCAL_AI_REASONING_TOOLS', 'LOCAL_AI_REASONING_VISION', 'LOCAL_AI_TIMEOUT_MS',
  'LOCAL_AI_TOOLS', 'LOCAL_AI_WACHT_MS', 'LOCAL_AI_HERSTEL_MS', 'LOCAL_AI_STORINGSGRENS'
];

function aiVrijeOmgeving(bron) {
  const env = Object.assign({}, bron || process.env);
  for (const naam of MODEL_OMGEVING) delete env[naam];
  env.RTG_AI_UIT = '1';
  env.RTG_EXTERNE_AI_UIT = '1';
  env.RTG_AI_VRIJ_NETWERK_SLOT = '1';
  const bestaand = String(env.NODE_OPTIONS || '').trim();
  const preload = '--require=' + JSON.stringify(NETWERK_SLOT);
  env.NODE_OPTIONS = [bestaand, preload].filter(Boolean).join(' ').trim();
  return env;
}

function opdracht(args = []) {
  if (!args.length) return ['--test', TOETS];
  if (args[0] === '--bediening' && args.length === 1) return ['--test', '--test-timeout=180000',
    path.join(WORTEL, 'test/bankscherm.e2e.js'),
    path.join(WORTEL, 'test/homekit-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/belastingkantoor-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/foundation-dossier.e2e.js'),
    path.join(WORTEL, 'test/foundation-dossier-schermen.e2e.js'),
    path.join(WORTEL, 'test/sportclub-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/bureau-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/hulpdienst-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/rampbeeld-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/rechtbank-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/werkvloer-modelvrij.e2e.js'),
    path.join(WORTEL, 'test/modelvrij-open-ingangen.e2e.js'), path.join(WORTEL, 'test/office-controls.e2e.js'),
    path.join(WORTEL, 'test/modelvrije-media.e2e.js'), path.join(WORTEL, 'test/comm.e2e.js'),
    path.join(WORTEL, 'test/modelvrije-leren.e2e.js'), path.join(WORTEL, 'test/office-formulebouw.e2e.js')];
  if (args[0] === '--taken' && args.length <= 2 &&
      (args.length === 1 || /^--alleen=[a-z0-9-]+$/.test(args[1]))) {
    return [path.join(WORTEL, 'scripts/voltooiproef.js'), ...args.slice(1)];
  }
  throw new Error('Gebruik zonder argumenten, --bediening, of --taken [--alleen=scenarionaam].');
}

function main() {
  const argv = opdracht(process.argv.slice(2));
  const env = aiVrijeOmgeving(process.env);
  process.stdout.write('AI-vrij-werkt: harde no-modelstand; provider- en lokale-modelconfiguratie is gewist.\n');
  const kind = spawn(process.execPath, argv, {
    cwd: WORTEL,
    env,
    stdio: 'inherit'
  });
  kind.on('error', (fout) => {
    console.error('AI-vrij-werkt kon de toets niet starten:', fout.message);
    process.exitCode = 1;
  });
  kind.on('exit', (code, signaal) => {
    if (signaal) {
      console.error('AI-vrij-werkt stopte door signaal ' + signaal + '.');
      process.exitCode = 1;
    } else process.exitCode = code == null ? 1 : code;
  });
}

if (require.main === module) main();

module.exports = { MODEL_OMGEVING, aiVrijeOmgeving, opdracht, main };
