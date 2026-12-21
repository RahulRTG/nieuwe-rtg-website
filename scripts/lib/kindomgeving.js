'use strict';
/* ============================================================================
   DE OMGEVING VAN EEN KIND DAT EEN STAP VAN DE KETEN HIER SPEELT.

   Een plek voor de toelaatlijst, en twee gebruikers: scripts/ci-lokaal.js
   (elke poort van de lokale keten, en via hem de Slotsuite) en
   scripts/kwalificatie.js (de stappen van zijn lokale route). Die tweede laadt
   de lezer van de lokale keten niet: wat zijn route bepaalt, staat in het
   padfilter van .github/workflows/kwalificatie-lokaal.yml, en daar hoort niet
   de hele keten bij om een omgeving te kunnen geven.
   ========================================================================== */
const W = require('./werkstroom');

/* WAT DE POORT VAN DEZE MACHINE MEEKRIJGT. In de keten heeft de runner geen
   enkele naam van de ontwikkelaar: alleen wat de machine zelf heeft, en wat
   werkstroom, job en stap in de YAML zetten. Hier erfde elke poort de shell, en
   een DATABASE_URL daarin liet een poort die de keten op SQLite draait hier op
   PostgreSQL draaien: een geldige uitslag van een ander experiment
   (BEWIJSMACHINE.md par. 6a).

   EERST EEN LIJST, DAARNA EEN METING, NU EEN TOELAATLIJST. Zes namen eruit was
   te weinig (RTG_VERVAL_VANDAAG liet normverval zakken, NODE_OPTIONS gaf een
   andere heap). Daarna ging eruit wat de code van dit huis uit process.env
   leest, en ook dat liet een gat: een naam die de code leest via een
   omgevingsobject dat als argument binnenkomt (`maakSmsSandbox(process.env)` en
   dan `e.SMS_SANDBOX`, `ontvangst({ env })` en dan `env.MOLLIE_PROFILE_ID`),
   zag die meting niet. SMS_SANDBOX, RTF_LOKAAL, SENTRY_DSN, STRIPE_PUBLIC_KEY,
   MOLLIE_PROFILE_ID en zestien andere gingen zo uit de shell mee naar rijen die
   een echte server starten. Elke vorm die we erbij leren lezen, laat de
   volgende open.

   Nu andersom: wat mee mag, staat hier, en de rest gaat niet mee.
     MACHINE      het pad, de thuismap, de gebruiker, de shell, de tijdelijke
                  map, de terminal en de docker-daemon. De taal en de
                  tijdzone niet meer: die zet VAST (herstelronde 8).
     NETWERK      de proxy- en CA-namen van deze machine: zonder die namen bereikt
                  een kind hier het netwerk niet dat de runner rechtstreeks
                  heeft. Een npm-registry hoort er niet bij, ook niet uit een
                  bestand: een andere registry is een andere bron (`npm audit`),
                  en de runner gebruikt de standaard (zie VAST hieronder).
     GEREEDSCHAP  waar deze machine Chromium en de Rust-toolchain heeft
                  (PLAYWRIGHT_BROWSERS_PATH, CARGO_HOME, RUSTUP_HOME). De runner
                  heeft ze op zijn eigen plek; zonder deze namen vindt een kind
                  hier niet wat de voorziening `browser` in dit proces wel vond.
     PROCESLIJN   het afbouwslot van de ouder: zonder die drie namen ziet een
                  kind het slot van zijn eigen ouder als een vreemde afbouw
                  (scripts/afbouw-slot.js).
   Nooit: CI, GITHUB_* en RUNNER_*, ook niet uit de YAML. Zet een stap er zelf
   een, dan draait hij hier niet (scripts/lib/werkstroom.js, `runnernaam`). En
   nooit een naam van dit huis (RTG_) buiten de proceslijn, ook als hij op een
   netwerknaam lijkt. Wat de stap zelf zet, gaat mee, ook leeg, want leeg is in
   de keten iets anders dan afwezig.

   VAST (herstelronde 6). HOME gaat mee, en daarmee lazen git en npm hier de
   bestanden van de ontwikkelaar: ~/.gitconfig en /etc/gitconfig (met
   core.quotepath=false keurde de herleide deltapoort een bestand dat hij op
   de runner overslaat), ~/.npmrc en de globale npmrc (een andere registry, of
   ignore-scripts=true, en dan sloeg npm test zijn voorhaak over). De vorm in
   de omgeving (GIT_CONFIG_*, npm_config_*) ging al niet mee; de vorm als
   bestand nu ook niet. Elk kind krijgt een vaste lege configuratie: git leest
   geen globale en geen systeemconfig (scripts/lib/stempel.js, GIT_VAST), en
   npm leest als gebruikersconfig het lege /dev/null en als globale een pad
   dat niet kan bestaan (npm weigert twee keer hetzelfde bestand). Zo heeft
   de runner het ook: geen ~/.npmrc, geen globale npmrc en geen
   gebruikersconfig voor git. Zet de stap er zelf een, dan wint die.

   EN WAT ZONDER CONFIGURATIE UIT HOME KOMT (herstelronde 7). git leest de
   standaard van core.excludesFile en core.attributesFile uit
   ~/.config/git/, ook met een lege globale configuratie; GIT_VAST zet beide
   op /dev/null. cargo leest $CARGO_HOME/config.toml en een .cargo boven de
   werkmap; dat peilt de voorziening cargo (scripts/ci-lokaal.js,
   cargoConfig), want de toolchain moet hier gevonden worden. De
   configuratie van npm zelf blijft. Die van de repo (.git/config,
   .git/info/exclude) is van deze kloon en niet van de checkout van de keten:
   schone-checkout telt een ongevolgd bestand zonder .git/info/exclude
   (scripts/lib/stempel.js, boomStatus), en wat .git/config verder zet, is
   een bekend gat.

   EN DE KLOK EN DE TAAL VAN DE RUNNER (herstelronde 8). TZ, LANG en LC_*
   gingen als machine mee. De runner (ubuntu-latest) draait in UTC
   (/etc/localtime is Etc/UTC), met LANG=C.UTF-8 en zonder LC_*; hier
   draaide een stap in de tijdzone en de taal van de ontwikkelaar, en een
   tijdgevoelige toets gaf een andere uitslag (test/sparren.test.js zakt
   onder Pacific/Kiritimati). Nu zet VAST TZ en LANG zoals de runner ze
   heeft, en gaat geen LC_* mee. Zet de stap er zelf een, dan wint die. */
const MACHINE = /^(?:PATH|HOME|USER|LOGNAME|SHELL|TMPDIR|TERM|DOCKER_HOST)$/;
const NETWERK = /(?:^|[-_])(?:(?:(?:HTTPS?|ALL|FTP)[-_]|NO[-_]?)?PROXY|(?:EXTRA[-_])?CA[-_]?CERTS?(?:[-_](?:FILE|PATH))?|CA[-_]?BUNDLE|CAINFO|CAFILE|CERT[-_](?:FILE|DIR)|SSL[-_]ROOTS[-_]FILE[-_]PATH|CA[-_]STORE|STRICT[-_]SSL)$|^npm_config_ca$/i;
const GEREEDSCHAP = /^(?:PLAYWRIGHT_BROWSERS_PATH|CARGO_HOME|RUSTUP_HOME)$/;
const PROCESLIJN = new Set(['RTG_AFBOUW_SLOT', 'RTG_AFBOUW_SLOT_ACTIEF', 'RTG_AFBOUW_RUN_ID']);
const NOOIT = n => W.RUNNERNAAM.test(n) || (/^RTG_/i.test(n) && !PROCESLIJN.has(n));

const os = require('os');
const VAST = Object.freeze(Object.assign({}, require('./stempel').GIT_VAST,
  { npm_config_userconfig: os.devNull, npm_config_globalconfig: require('path').join(os.devNull, 'npmrc') },
  { TZ: 'Etc/UTC', LANG: 'C.UTF-8' }));

function kindOmgeving(rij, basis) {
  const env = {};
  for (const [naam, waarde] of Object.entries(basis || process.env))
    if (PROCESLIJN.has(naam) || (!NOOIT(naam) && (MACHINE.test(naam) || NETWERK.test(naam) || GEREEDSCHAP.test(naam)))) env[naam] = waarde;
  Object.assign(env, VAST);
  for (const [naam, waarde] of Object.entries(rij.omgeving || {})) if (!W.RUNNERNAAM.test(naam)) env[naam] = waarde;
  return env;
}

module.exports = { kindOmgeving, PROCESLIJN, VAST };
