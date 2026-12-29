#!/usr/bin/env node
/* ============================================================================
   DE MEETRONDE -- EEN COMMANDO DAT ALLE REGISTERS BIJWERKT.

   WAAROM DIT ER IS. De bewijslaag van dit huis bestaat uit twaalf registers die
   door acht instrumenten worden gevuld, en tot nu toe draaide je die met de
   hand, in de goede volgorde, met de goede vlaggen. Dat ging vier keer goed en
   een keer mis: een laadcontrole startte de rolproef met de STANDAARDbegrenzing
   en schreef ROLPROEF.json van 3377 beproefde routes terug naar 292. Het
   register zag er daarna volkomen normaal uit.

   Een keten die alleen klopt als een mens hem in de goede volgorde aanroept, is
   geen keten maar een gewoonte. Deze staat hier.

   DE VOLGORDE IS EEN AFHANKELIJKHEID EN GEEN SMAAK:

     1  de poortwacht      tegen een VERSE wegwerpserver (eigen datamap)
     2  de vier proeven    elk tegen hun eigen wegwerpserver
     3  de ketenronde      sabotage op echte ketens
     4  de bewijsmatrix    stelt 1-3 samen; draait hij eerder, dan stelt hij oude
                           registers samen en ziet niemand dat
     5  kaart en bewijs    de afdrukken van 4 in ARCHITECTUUR.md en BEWIJS.md

   WAT HIER NIET IN ZIT, met opzet:

     de suite + dekking    die duurt een uur en heeft een routejournaal nodig;
                           hij staat in .github/workflows/ronde.yml en in
                           `npm test` + `npm run dekking:vast`. Twee keer een uur
                           in een commando stoppen dat mensen "even" draaien, is
                           een commando dat niemand draait.
     de mutatiemotor       duurt uren (zie scripts/mutatie.js) en meet de TOETSEN
                           en niet de code.
     --vastleggen          NIETS wordt hier geratelt. De ratels (norm.js,
                           bewijsmatrix.js) weigeren een verslechtering met een
                           reden, en die reden hoort een mens te lezen. Een
                           meetronde die zichzelf vastlegt, legt ook een
                           verslechtering vast.

   Draai:  node scripts/meetronde.js
           node scripts/meetronde.js --snel   (alleen 1 en 4)
           node scripts/meetronde.js --alleen=poortwacht
           node scripts/meetronde.js --journaal=routejournaal.log
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const wegwerp = require('./lib/wegwerpserver');
const { nuCommit, eisSchoneBoom, magSchrijven } = require('./lib/stempel');

const WORTEL = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const SNEL = argv.includes('--snel');
const ALLEEN = (argv.find(a => a.startsWith('--alleen=')) || '').slice(9);
/* HET ROUTEJOURNAAL VAN DE SUITE IN DEZE JOB (proefdraai van de Slotsuite).
   ronde.yml draait de suite met RTG_ROUTELOG=routejournaal.log en daarna deze
   ronde. De outputproef en de matrix lazen .routejournaal, en dat schrijft de
   suite alleen zonder RTG_ROUTELOG: in de keten bestond het niet en zakte de
   outputproef met "geen journaal", en hier las hij het journaal van een
   eerdere suite. --journaal=PAD geeft ze allebei het journaal van de job
   (metJournaal); STAPPEN zelf blijft de vaste vorm. */
const JOURNAAL = (argv.find(a => a.startsWith('--journaal=')) || '').slice(11);
const JOURNAALVLAG = Object.freeze({ outputproef: '--lees=', bewijsmatrix: '--journaal=' });
function metJournaal(stappen, journaal) {
  if (!journaal) return stappen;
  return stappen.map(s => (JOURNAALVLAG[s.id] ? Object.assign({}, s, { cmd: s.cmd.concat(JOURNAALVLAG[s.id] + path.resolve(journaal)) }) : s));
}

/* Elke stap: wat hij vult, hoe hij draait, en hoe lang hij ongeveer duurt.
   `snel` markeert de stappen die ook in de korte ronde meedoen. */
/* DE BEGRENZING. Bij de rol- en invoerproef telt --max POGINGEN (twee per
   route), niet routes. Op 8000 sneed hij op 29 september 2026 stil af: 4416
   routes met een rol vragen 8832 pogingen, en de laatste 108 leveranciersroutes
   in het alfabet vielen buiten de ronde -- ROLPROEF.json zag er normaal uit en
   de bewijsmatrix meldde 108 ACL-cellen minder. Een ruimere grens kost niets:
   elke proef stopt als alle routes gedaan zijn. Staat hij weer krap, dan zegt
   `begrenzing` gelijk aan `pogingen` in het register dat de ronde is afgekapt. */
const BEGRENZING = 20000;

const STAPPEN = [
  { id: 'poortwacht', register: 'POORTWACHT.json', snel: true, duur: '~3 min',
    wat: 'welke routes zonder token opengaan' },
  { id: 'rolproef', register: 'ROLPROEF.json', duur: '~6 min',
    wat: 'of een verkeerde rol binnenkomt',
    cmd: ['scripts/rolproef-route.js', '--max=' + BEGRENZING] },
  { id: 'invoerproef', register: 'INVOERPROEF.json', duur: '~6 min',
    wat: 'of rommel netjes wordt geweigerd',
    cmd: ['scripts/invoerproef-route.js', '--max=' + BEGRENZING] },
  { id: 'idemproef', register: 'IDEMPROEF.json', duur: '~50 min op CI', minuten: 75,
    wat: 'of een herhaalde oproep niets dubbel doet',
    cmd: ['scripts/idemproef-route.js', '--max=' + BEGRENZING] },
  { id: 'staatproef', register: 'STAATPROEF.json', duur: '~8 min',
    wat: 'of de toestand na afloop klopt',
    cmd: ['scripts/staatproef-route.js', '--max=' + BEGRENZING] },
  /* DE TWEE BEWIJSPROEVEN STONDEN HIER NIET IN, en dat had twee gevolgen die
     allebei zijn opgetreden.

     Het eerste: de bewijsmatrix stelt de AUDIT-kolom samen uit deze twee. Draai
     je een meetronde zonder ze, dan zakt die kolom naar nul en vraagt de ratel
     "is de meetronde meegeleverd?" -- terecht, want dat was hij niet.

     Het tweede is duurder. Wie ze met de hand draait, vergeet de begrenzing:
     de handelingproef valt zonder --max terug op 400 routes, en schreef zo een
     register van 3081 routes terug naar 400. Dat is precies het ongeluk dat de
     kop van dit bestand beschrijft voor de rolproef -- en het gebeurde opnieuw,
     bij het bijwerken van de registers na de reparatie van de proefsleutels.

     Ze staan nu in de rij, met de vlag erbij, op de plek waar hun uitslag nog
     vóór de bewijsmatrix komt. */
  { id: 'auditproef', register: 'AUDITPROEF.json', duur: '~5 min',
    wat: 'of een geslaagde schrijfactie een regel in het API-spoor nalaat',
    cmd: ['scripts/auditproef-route.js', '--max=' + BEGRENZING] },
  { id: 'handelingproef', register: 'HANDELINGPROEF.json', duur: '~5 min',
    wat: 'of een geslaagde schrijfactie een geketende regel nalaat',
    cmd: ['scripts/handelingproef-route.js', '--max=' + BEGRENZING] },
  { id: 'ketenronde', register: 'KETENS.json', duur: '~4 min',
    wat: 'of een keten netjes faalt onder sabotage',
    cmd: ['scripts/ketenronde.js'] },
  /* DE VIER DIE HIER NIET STONDEN. De bewijsmatrix hieronder leest TIEN
     registers; deze ronde ververste er zes. De andere vier hadden elk hun eigen
     npm-opdracht en stonden in geen enkele ronde -- dus verouderden ze stil, en
     twee van hen droegen niet eens een stempel waarmee scripts/versheid.js dat
     had kunnen zien. Een ronde die de matrix vult, hoort alles te vullen waar
     die matrix uit leest; anders is "de meetronde is gedraaid" een halve
     mededeling. */
  { id: 'outputproef', register: 'OUTPUTPROEF.json', duur: '~1 min',
    wat: 'of een antwoord meer prijsgeeft dan het hoort',
    cmd: ['scripts/outputproef.js'] },
  { id: 'auditproef', register: 'AUDITPROEF.json', duur: '~4 min',
    wat: 'of een geslaagde handeling een spoor nalaat',
    cmd: ['scripts/auditproef-route.js'] },
  { id: 'handelingproef', register: 'HANDELINGPROEF.json', duur: '~4 min',
    wat: 'of dat spoor geketend is',
    cmd: ['scripts/handelingproef-route.js', '--max=' + BEGRENZING] },
  { id: 'uitvoerproef', register: 'UITVOERPROEF.json', duur: '~5 min',
    wat: 'of een antwoord gegevens van een ander bevat',
    cmd: ['scripts/uitvoerproef-route.js'] },
  /* DE GOUDEN KETENS. Ze meten iets anders dan alle proeven hierboven: die
     kijken naar routes, deze naar een VERHAAL over actoren heen -- handelt
     actor A, en ziet actor B dat vervolgens (MAATSTAF.md par. 7).

     Ze staan hier op verzoek van de eigenaar (3 september 2026), en om de reden
     die in de kop van dit bestand staat: een instrument dat alleen draait als
     iemand eraan denkt, verslapt. Een gebroken schakel hoort binnen een ronde op
     te vallen en niet bij de volgende verbouwing.

     ZE ZIJN EEN POORT EN GEEN METING, anders dan de proeven erboven: een open
     schakel geeft foutcode 1 en laat deze ronde zakken. Dat kan omdat ze niet
     over een percentage gaan maar over een keten die hoort te sluiten -- en
     omdat een schakel die aantoonbaar niet sluit een uitgeschreven reden mag
     dragen (`openBekend` in scripts/ritproef.js) en dan geen defect is.

     De ketenvorm draait erachteraan: hij leest de drie registers en telt wat ze
     delen. Die meet en oordeelt, want een gedeelde vorm is een bevinding en
     geen eis. */
  { id: 'tafelproef', register: 'TAFELPROEF.json', duur: '~2 min',
    wat: 'of de horecaketen sluit: van tafel tot correctie, met vijf storingen',
    cmd: ['scripts/tafelproef.js', '--vastleggen'] },
  { id: 'ritproef', register: 'RITPROEF.json', duur: '~2 min',
    wat: 'of de ritketen sluit: van aanvraag tot afronding, over de appbrug',
    cmd: ['scripts/ritproef.js', '--vastleggen'] },
  { id: 'toelatingsproef', register: 'TOELATINGSPROEF.json', duur: '~2 min',
    wat: 'of de toelatingsketen sluit: van aanvraag tot zaak, met bewijs en herkeuring',
    cmd: ['scripts/toelatingsproef.js', '--vastleggen'] },
  { id: 'ketenvorm', register: 'KETENVORM.json', snel: true, duur: '~1 sec',
    wat: 'wat de drie gouden ketens werkelijk delen (actoren, beloften)',
    cmd: ['scripts/ketenvorm.js', '--vastleggen'] },
  { id: 'bewijsmatrix', register: 'BEWIJSMATRIX.json', snel: true, duur: '~1 min',
    wat: 'de elf schakels per route, uit de registers hierboven',
    cmd: ['scripts/bewijsmatrix.js'] }
];

const vingerafdruk = (naam) => {
  try { return require('crypto').createHash('sha1')
    .update(fs.readFileSync(path.join(WORTEL, naam))).digest('hex').slice(0, 12); }
  catch (e) { return null; }
};

const { valOm } = require('./lib/valom');

/* DE TIJDSGRENS PER STAP. 45 minuten vangt een hangend instrument. De idemproef
   doet drie oproepen op ruim 5500 routes en werd op 28 december 2026 op CI na
   precies 45 minuten afgekapt; zijn stap draagt daarom een eigen `minuten`. De
   job liep toen 260 van zijn 340 minuten, dus een halfuur extra past. */
const MINUTEN = 45;
function draai(cmd, extraEnv, minuten = MINUTEN) {
  const r = spawnSync(process.execPath, cmd, {
    cwd: WORTEL, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 256 * 1024 * 1024, timeout: minuten * 60 * 1000,
    env: Object.assign({}, process.env, extraEnv || {})
  });
  /* STDOUT EN STDERR APART, en dat is geen netheid maar noodzaak. De server
     schrijft bij elke start twee waarschuwingen naar stderr (geen encryptiesleutel,
     geen eigenaarsaccount). Plak je die aan stdout, dan vindt de JSON-lezer
     hieronder een accolade IN een waarschuwing en leest hij de uitslag als kapot;
     en de laatste regel van een geslaagde stap is dan een node-melding in plaats
     van het antwoord. Allebei is hier gebeurd. */
  const afgekapt = r.error && r.error.code === 'ETIMEDOUT' ? minuten : 0;
  return { code: r.status, afgekapt, uit: r.stdout || '', fout: r.stderr || '' };
}

/* DE POORTWACHT HEEFT GEEN EIGEN SERVER, en dat is jarenlang met de hand
   opgelost (een shellscript in iemands scratchpad). Hij klopt aan bij een ADRES,
   dus hier krijgt hij er een: vers, met een eigen datamap, en met een
   metrics-token gezet -- anders meldt hij de twee meetpoort-routes als open,
   wat op een lokale opstelling klopt maar geen bevinding is. Zie het blok bij
   PUBLIEK in scripts/poortwacht.js. */
async function poortwachtRonde() {
  const token = 'meetronde-' + require('crypto').randomBytes(6).toString('hex');
  const srv = await wegwerp.start({ naam: 'poortwacht', env: {
    RTG_METRICS_TOKEN: token, OFFICE_CODE: 'RTG-MEETRONDE' } });
  try {
    const r = draai(['scripts/poortwacht.js', '--json', '--per-route', srv.basis],
      { RTG_METRICS_TOKEN: token });
    /* Exit 1 betekent OPEN ROUTES en dat is een bevinding, geen storing: de
       uitslag is bruikbaar en wordt weggeschreven. Alleen een uitslag die geen
       geldige JSON is, is een mislukte stap. */
    let uitslag;
    try { uitslag = JSON.parse(r.uit.slice(r.uit.indexOf('{'))); }
    catch (e) { return { ok: false, melding: 'de poortwacht gaf geen leesbare uitslag: ' + e.message.slice(0, 80) }; }
    if (magSchrijven(eisSchoneBoom('meetronde'), 'POORTWACHT.json')) fs.writeFileSync(path.join(WORTEL, 'POORTWACHT.json'), JSON.stringify(uitslag, null, 1) + '\n');
    return { ok: true,
      melding: uitslag.totaal + ' routes, ' + uitslag.open.length + ' open, ' +
        uitslag.dicht + ' dicht, ' + uitslag.stil + ' stil, ' + uitslag.publiek + ' publiek' };
  } finally { srv.klaar(); }
}

/* DE STAPPENLIJST GAAT NAAR BUITEN, EN DE RONDE START NIET MEER BIJ HET LADEN.

   Dit stond er niet, en het is een keer echt misgegaan: een controle die alleen
   wilde weten WELKE registers deze ronde verst maakt, deed `require()` op dit
   bestand -- en startte daarmee de volledige ronde van drie kwartier, die
   ondertussen drie registers overschreef vanuit een boom met ongecommit werk.
   Precies de faalvorm waar scripts/handelingproef-route.js al een wacht voor
   heeft ("een laadcontrole schreef ROLPROEF.json terug van 3377 beproefde
   routes naar 292, en het zag er daarna volkomen normaal uit").

   Die wacht ontbrak hier omdat dit bestand zelf geen register schrijft en dus
   buiten het bereik van scripts/meetkeuring.js viel. Hij schrijft ze alleen
   allemaal via zijn kinderen -- wat erger is en niet minder erg. */
module.exports = { STAPPEN, valOm, metJournaal, draai };
if (require.main !== module) return;

(async () => {
  const start = Date.now();
  const commit = nuCommit();
  const kiezen = metJournaal(STAPPEN, JOURNAAL).filter(s => (ALLEEN ? s.id === ALLEEN : (SNEL ? s.snel : true)));

  console.log('\n=== DE MEETRONDE ===\n');
  console.log('  commit ' + (commit || 'onbekend') +
    (SNEL ? '   (korte ronde: alleen de poortwacht en de matrix)' : '') + '\n');
  if (!kiezen.length) { console.error('  geen stap die "' + ALLEEN + '" heet.'); process.exit(2); }

  const uitslagen = [];
  for (const s of kiezen) {
    const voor = vingerafdruk(s.register);
    process.stdout.write('  ' + s.id.padEnd(14) + s.duur.padEnd(9) + '... ');
    let r;
    try {
      r = s.id === 'poortwacht' ? await poortwachtRonde()
        : (() => {
          const d = draai(s.cmd, null, s.minuten);
          /* UITGANG 1 IS EEN BEVINDING -- MAAR OOK EEN CRASH. Node eindigt een
             ongevangen fout met dezelfde 1, en dan las een instrument dat niet
             eens laadde als "klaar (register onveranderd)". Dat is gebeurd: de
             auditproef gaf een SyntaxError (dubbele declaratie) en AUDITPROEF.json
             stond drie weken stil terwijl elke ronde "klaar" meldde. Een fout met
             een stapelspoor op stderr is geen bevinding. */
          const crash = valOm(d.fout);
          return { ok: !crash && (d.code === 0 || d.code === 1),
            melding: d.afgekapt ? 'afgekapt na ' + d.afgekapt + ' minuten' : crash ? 'het instrument viel om: ' + String(d.fout).split('\n').find((l) => /Error: /.test(l)) : laatsteRegel(d.uit) };
        })();
    } catch (e) { r = { ok: false, melding: String(e.message) }; }
    const na = vingerafdruk(s.register);
    const veranderd = voor !== na;
    console.log((r.ok ? 'klaar' : 'GESTRUIKELD') + (veranderd ? '  (register bijgewerkt)' : '  (register onveranderd)'));
    if (r.melding) console.log('                 ' + r.melding);
    uitslagen.push({ id: s.id, ok: r.ok, veranderd, register: s.register });
  }

  /* De afdrukken pas NA de metingen: ARCHITECTUUR.md en BEWIJS.md zijn afdrukken
     van de registers, en een afdruk van een half bijgewerkte stapel is erger dan
     geen afdruk. */
  if (!ALLEEN) {
    process.stdout.write('  ' + 'kaart+bewijs'.padEnd(14) + '~1 min   ... ');
    const a = draai(['scripts/kaart.js']);
    const b = draai(['scripts/bewijs.js']);
    console.log(a.code === 0 && b.code === 0 ? 'klaar' : 'GESTRUIKELD');
  }

  const minuten = Math.round((Date.now() - start) / 60000);
  const stuk = uitslagen.filter(u => !u.ok);
  console.log('\n  ' + uitslagen.filter(u => u.veranderd).length + ' van de ' + uitslagen.length +
    ' registers bijgewerkt in ' + minuten + ' minuten.');
  if (stuk.length) {
    console.log('  GESTRUIKELD: ' + stuk.map(u => u.id).join(', ') +
      ' -- die registers zijn NIET bijgewerkt en dragen dus nog de oude meting.');
  }
  console.log('\n  Niets is vastgelegd. Kijk wat er veranderde en leg het dan vast:');
  console.log('    node scripts/versheid.js');
  console.log('    npm run bewijsmatrix:vast   (de ratel weigert een verslechtering; lees die reden)');
  console.log('    npm run norm\n');
  process.exit(stuk.length ? 1 : 0);
})().catch(e => { console.error('de meetronde brak af: ' + e.message); process.exit(2); });

function laatsteRegel(tekst) {
  const regels = String(tekst || '').split('\n').map(r => r.replace(/\x1b\[[0-9;]*m/g, '').trim()).filter(Boolean);
  return regels.length ? regels[regels.length - 1].slice(0, 120) : '';
}
