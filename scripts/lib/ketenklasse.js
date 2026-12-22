'use strict';
/* ============================================================================
   WAT VAN NATURE ALLEEN IN DE KETEN KAN (eigenaarsbesluit D3, 21 december 2026)

   HET GAT. scripts/bewijsladder.js telde in `alleenKeten` alles wat hier niet
   draait, in een getal: een poort die hier niet draait omdat hij een artefact
   van een andere job leest (dat kan hier, als je die job ook draait), en een
   poort die een geheim van de keten nodig heeft of de live productie meet (dat
   kan hier nooit, en hier namaken is een ANDER experiment, BEWIJSMACHINE.md
   par. 6a). De ratel op dat getal vroeg zo het onmogelijke en verborg wat wel
   kan.

   HET BESLUIT. Splitsen. `alleenKeten` telt alleen nog wat hier KAN draaien maar
   het nog niet doet; `ketenEigen` telt wat van nature alleen in de keten kan.
   Hun som is het oude getal en staat er altijd naast, zodat de splitsing nooit
   als daling leest. Elk keten-eigen doel draagt een klasse uit de GESLOTEN
   verzameling hieronder, en die klasse moet uit zijn rijen te BEWIJZEN zijn.

   STRENG, EN ZO STAAT HET HIER:
     - een doel met een rij die hier draait (draait, gedekt, dubbel) kan hier
       draaien: geen klasse;
     - een doel zonder rij in de keten bewijst niets: geen klasse;
     - elke rij van het doel, ook een weggevallen tweeling, moet DEZELFDE klasse
       bewijzen. Een rij zonder klasse is lokaliseerbaar (een artefact uit
       dezelfde run, een voorziening, een tweede checkout, een andere vorm, de
       inrichting van een job, een runnerwaarde die D4 mag herleiden, een
       stapvoorwaarde, enzovoort), en dan blijft het doel in alleenKeten;
     - een geheim dat de rij leest, telt pas als het script zonder dat geheim
       niet kan wat de rij vraagt (ZONDER_GEHEIM hieronder); kan het dat in een
       kleinere vorm wel, dan is de rij lokaliseerbaar;
     - een rij die alleen leest wat keten-eigen doelen in zijn job maken, ERFT
       hun klasse (de erfregel, producentVan hieronder): de triage leest wat de
       sonde van de live productie schrijft, en is dus `productie`. Dat is geen
       eigen klasse naast de vijf van D3, en het register noemt de producent.
       Het is een lezing van D3 door deze tak en geen besluit van de eigenaar
       (KEURING.md par. 7). Van producentVan profiteert alleen de triage, maar
       de redenering staat hier twee keer: de grond INVOER van ZONDER_MACOS
       (native-release attest en verify: hun invoer bestaat alleen na een build
       op macOS) is een tweede lezing van dezelfde soort, ook geen besluit van
       de eigenaar, en sinds tegenkeuring D3 ronde 3 met de grendel van de
       erfregel (invoerVan). Wat ze kosten, gemeten met mutanten in een kloon
       (de vorm van INVOER weg, producentVan geeft null, en beide): voor die
       grendel (b450bb43) was alleenKeten 20, zonder INVOER 21, zonder de
       erfregel 21 en zonder beide 22, boven het doel van 21. De echte
       release-native.yml haalt de grendel niet (npm ci voor de build,
       bron-release-bewijs ertussen, in de rollback een test met $( ) voor de
       verify), dus telt native-release nu in alleenKeten: 21, zonder INVOER
       21, zonder de erfregel 22 en zonder beide 22. Daarna ging de meetronde
       terug naar de keten (hij leest het routejournaal van de suite in zijn
       eigen job, soort producent): 22, zonder INVOER 22, zonder de erfregel
       23 en zonder beide 23, alle vier boven het doel. Op de maat die de
       eigenaar op 21 december 2026 koos (de volledige lokale ronde, --alle)
       was het bij dat besluit ook 22, 22, 23 en 23, strenger 41, 41, 42 en
       42; daarna draaide de Slotsuite meer in de vorm van de keten (KEURING.md
       par. 7). De stand van nu staat in de grens van scripts/bewijsladder.js,
       en test/bewijsladder.test.js houdt die bij de meter;
     - een besluit dat nog open staat, telt als lokaliseerbaar: codeql-verdict
       (D5) en de GITHUB_ACTIONS-grendel van mutationproof (D7) hebben hier geen
       klasse. Alleen macOS (D8) valt in `platform`, en dat zolang het profiel
       geen `platform:macos` kent en de code laat zien dat het script zonder
       macOS niet kan wat de rij vraagt (ZONDER_MACOS hieronder);
   Wat een rij bewijst, staat er bij: een klasse zonder bewijs bestaat niet.

   DE RESTLIJST. Twee klassen staan niet in een enkele rij: dat een doel de
   live productie bevraagt, of de duur van de GitHub-runners meet. Die staan in
   RESTLIJST, per doel met een reden, en met twee soorten anker die allebei de
   KLASSE moeten dragen en niet iets anders (tegenkeuring D3 ronde 1):
     - de vorm van de rij in zijn werkstroom. Voor de productie: de rij krijgt
       vars.RTG_LIVE_URL mee en geeft die door, in een job die alleen draait
       als die variabele er is. Voor de runner: de invoer is wat `find` in
       duurmetingen vindt, na de download van de artefacten toetsduur-*, en
       elk artefact met die naam in de werkstroom is een .toetsduur die een
       andere job (een runner van deze run) uploadt;
     - letterlijke code (zonder commentaar, scripts/lib/bron.js) die wat de
       rij meegeeft tot de invoer van de meting maakt: het adres dat de sonde
       meet, de paden die toetsduur en gewichtdrift lezen. Zonder die koppeling
       bewijst de vorm van de rij niets over wat er gemeten wordt.
   Verdwijnt die code, of krijgt het doel een rij in een andere vorm, dan
   bewijst de rij niets meer en valt het doel terug in alleenKeten;
   test/bewijsladder.test.js zakt dan op de dode regel. De lijst is klein en
   blijft dat: een nieuwe regel is een besluit, geen gemak.

   EEN ANDERE VORM IN DE SLOTSUITE VERANDERT DE AARD NIET (tegenkeuring D3
   ronde 2). Draait de Slotsuite een doel hier in een andere vorm dan de keten
   (de sonde tegen 127.0.0.1), dan is dat een ANDER experiment (BEWIJSMACHINE.md
   par. 6a), en wordt de live productie hier niet meetbaar. Hier haalde zo'n
   vorm het doel toch uit keten-eigen, maar alleen als een STAP van de
   Slotsuite hem draaide: test/sonde-bewaking.test.js draait de sonde in de
   testlaag van de Slotsuite tegen een lokale RTG-server, en dat zag de regel
   niet. Hem doortrekken vroeg elke vorm te herkennen waarin een toets een
   script start (een pad in een variabele, een omhulsel), en zette dan de live
   productie in alleenKeten, het getal dat volgens D3 alleen telt wat hier KAN
   draaien; daar ging hij alleen nog uit als iemand de lokale toets weghaalde.
   D3 noemt een trigger: een rij van de keten die hier draait. Dus laat een
   andere vorm in de Slotsuite een bewezen klasse staan, en zegt het doel het
   (`andereVorm`); zonder bewezen klasse is die vorm de reden dat het doel
   lokaliseerbaar is. De Slotsuite maakt zo nooit iets keten-eigen. Het
   besluit ligt bij de eigenaar (KEURING.md par. 7).
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const W = require('./werkstroom');
const W_RS = require('./runnersluiting');
const { zonderCommentaar } = require('./bron');

const WORTEL = path.join(__dirname, '..', '..');

/* DE GESLOTEN VERZAMELING, in deze volgorde: bewijzen de rijen er meer dan een,
   dan draagt het doel de eerste. Precies wat de eigenaar bij D3 noemde, en
   niets meer: een rij die leest wat een keten-eigen doel maakt, krijgt geen
   eigen klasse maar erft die van zijn producent (tegenkeuring D3 ronde 1). */
const KLASSEN = Object.freeze({
  geheim: 'elke rij krijgt van de keten een geheim of het token en gebruikt het, en het script kan zonder dat geheim niet wat de rij vraagt (ZONDER_GEHEIM: de vorm van de rij en de code die het laat zien)',
  'vorige-run': 'elke rij gebruikt als hele waarde een invoer die de werkstroom als run-id declareert (overal type string, een naam op _run zonder vlagwoord, ' +
    'en in de werkstroom de hele waarde van een run-id of van een omgevingsnaam op RUN_ID, zoals ci_run, previous_run en candidate_run; geen commit, hash of vlag), ' +
    'in de opdracht of in de code die hij laadt',
  platform: 'elke rij draait in een job op macos-*, een platform dat niet in het profiel staat (D8 is niet besloten), en het script kan zonder macOS niet wat de rij vraagt, ' +
    'of leest een kandidaat die alleen een build op macOS maakt, in dezelfde job of in een andere run, met de grendel van de erfregel ' +
    '(ZONDER_MACOS: de vorm van de rij en de code die het laat zien)',
  productie: 'het doel bevraagt de live productie van RTG (restlijst: de rij en de code dragen het bewijs)',
  runner: 'het doel meet de duur van de GitHub-runners van deze run (restlijst: de rij en de code dragen het bewijs)'
});

const LIVE = Object.freeze({ RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' });
const LIVE_JOB = "${{ vars.RTG_LIVE_URL != '' }}";
const DUUR = Object.freeze({ pattern: 'toetsduur-*', path: 'duurmetingen' });
const RUNNERS = Object.freeze({ naam: 'toetsduur-', path: '.toetsduur' });
const RESTLIJST = Object.freeze({
  'scripts/publieke-tls-proef.js': Object.freeze({ klasse: 'productie',
    waarom: 'meet TLS, DNS en de release van de live productie van buitenaf; het adres is vars.RTG_LIVE_URL, en een lokale server is geen publieke domeinnaam',
    rij: { werkstroom: 'live-monitor.yml', opdracht: /^node scripts\/publieke-tls-proef\.js "\$RTG_LIVE_URL"(?:\s|$)/, env: LIVE, jobAls: LIVE_JOB },
    bron: [{ bestand: 'scripts/publieke-tls-proef.js', tekst: 'if (/^https?:\\/\\//.test(arg) && !uit.appUrl) uit.appUrl = arg;' },
      { bestand: 'scripts/lib/publieke-tls-proef.js', tekst: "if (net.isIP(url.hostname) || url.hostname === 'localhost' || !url.hostname.includes('.'))" }] }),
  'scripts/sonde.js': Object.freeze({ klasse: 'productie',
    waarom: 'meet de kritieke reizen van de live productie van buitenaf; het adres is vars.RTG_LIVE_URL, en zonder adres meet hij een andere server (127.0.0.1)',
    rij: { werkstroom: 'live-monitor.yml', opdracht: /^node scripts\/sonde\.js "\$RTG_LIVE_URL"(?:\s|$)/, env: LIVE, jobAls: LIVE_JOB },
    bron: [{ bestand: 'scripts/sonde.js', tekst: 'const BASIS = (args.find(a => /^https?:\\/\\//.test(a))' }] }),
  'scripts/toetsduur.js': Object.freeze({ klasse: 'runner',
    waarom: 'schrijft de duur die de toetsscherven op de runners van deze run maten (hun .toetsduur, als artefact toetsduur-*); een meting hier is een andere populatie',
    rij: { werkstroom: 'ci.yml', opdracht: /^node scripts\/toetsduur\.js \$gevonden --schrijf$/,
      stap: "gevonden=$(find duurmetingen -name .toetsduur -type f | sed 's/^/--lees /' | tr '\\n' ' ')", download: DUUR, upload: RUNNERS },
    bron: [{ bestand: 'scripts/toetsduur.js', tekst: "if (process.argv[i] === '--lees') paden.push(path.resolve(WORTEL, process.argv[++i]));" }] }),
  'scripts/gewichtdrift.js': Object.freeze({ klasse: 'runner',
    waarom: 'legt het duurregister naast de duur die de toetsscherven op de runners van deze run maten (hun .toetsduur, als artefact toetsduur-*); een meting hier meet de afstand tussen deze machine en de runners',
    rij: { werkstroom: 'ci.yml', opdracht: /^node scripts\/gewichtdrift\.js \$gevonden(?: --json > gewichtdrift\.json)?$/,
      stap: "gevonden=$(find duurmetingen -name .toetsduur -type f | sed 's/^/--meting /' | tr '\\n' ' ')", download: DUUR, upload: RUNNERS },
    bron: [{ bestand: 'scripts/gewichtdrift.js', tekst: "if (process.argv[i] === '--meting') paden.push(path.resolve(WORTEL, process.argv[++i]));" }] })
});

/* ZONDER GEHEIM KAN HET NIET: DE RESTLIJST VAN HET GEHEIM (tegenkeuring D3
   ronde 1). Dat een rij een geheim krijgt en leest, maakt hem nog niet
   keten-eigen. De droogloop van scripts/takken.js leest het token ook, maar
   alleen voor de lijst met open PR's; zonder token geeft hij hetzelfde oordeel
   per tak, zonder die bescherming (de kop van het script zegt het zelf). Dat is
   een kleinere vorm die hier KAN, en dus lokaliseerbaar.

   De klasse geheim vraagt daarom ook dat het script ZONDER dat geheim niet kan
   wat de rij vraagt. Dat is niet in het algemeen uit code af te leiden, dus
   staat het per doel hier, zoals de restlijst hieronder: de naam waaronder de
   rij het geheim meekrijgt, de vorm van de rij waarvoor het geldt, en de code
   die het laat zien (zonder commentaar). Verdwijnt die code, of heeft de rij
   een andere vorm of het geheim onder een andere naam, dan bewijst de rij
   niets en valt het doel in alleenKeten (dicht falen). Per doel, 21 december
   2026, nagegaan in de code:
     - evidence-base: zonder token schrijft hij found=false en haalt hij niets
       op; de vraag gaat over eerdere groene runs van ci.yml op GitHub;
     - release-workflow-bewijs: zonder token gooit hij een fout; hij leest de
       workflowruns en artefacten van dezelfde commit op GitHub;
     - gewichtvoorstel: zonder token doet hij geen voorstel (de tak en de PR
       gaan met het token); het driftoordeel zelf staat in een eerdere stap;
     - takken alleen met --verwijder: zonder token is de lijst met open PR's
       null, en dan stopt hij met 1. De droogloop staat er met opzet niet. */
const ZONDER_GEHEIM = Object.freeze({
  'scripts/evidence-base.js': Object.freeze({ naam: 'GITHUB_TOKEN', opdracht: /^node scripts\/evidence-base\.js(?:\s|$)/,
    waarom: 'zoekt de groene main-runs van ci.yml en hun bewijsboek op via de API van GitHub; zonder token schrijft hij found=false en haalt hij niets op',
    bron: [{ bestand: 'scripts/evidence-base.js', tekst: '  const token = process.env.GITHUB_TOKEN;\n  const repo = process.env.GITHUB_REPOSITORY;\n  if (!token || !repo) {' },
      { bestand: 'scripts/evidence-base.js', tekst: "      reason: 'geen-github-context' });\n    console.log('geen GitHub-context; bewijsbasis niet opgehaald');\n    return;\n  }" }] }),
  'scripts/release-workflow-bewijs.js': Object.freeze({ naam: 'GITHUB_TOKEN', opdracht: /^node scripts\/release-workflow-bewijs\.js(?:\s|$)/,
    waarom: 'leest de workflowruns en artefacten van dezelfde commit via de API van GitHub; zonder token gooit hij een fout en bindt hij niets',
    bron: [{ bestand: 'scripts/release-workflow-bewijs.js', tekst: "if (!token) throw new Error('GITHUB_TOKEN ontbreekt voor commitgebonden workflowbewijs');" },
      { bestand: 'scripts/release-workflow-bewijs.js', tekst: 'token:process.env.GITHUB_TOKEN,' }] }),
  'scripts/gewichtvoorstel.js': Object.freeze({ naam: 'GITHUB_TOKEN', opdracht: /^node scripts\/gewichtvoorstel\.js(?:\s|$)/,
    waarom: 'zet een nieuw gewichtregister op een tak en opent er een pull request voor, beide met het token; zonder token doet hij geen voorstel',
    bron: [{ bestand: 'scripts/gewichtvoorstel.js', tekst: "  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_REPOSITORY) {\n    zeg('geen token of repository in de omgeving; het oordeel staat hierboven,',\n      'het voorstel wordt niet gedaan.');\n    return 0;\n  }" }] }),
  /* Het woord --verwijder zoals het script het leest (argv.includes): met een
     waarde of als langer woord is het een droogloop (tegenkeuring D3 ronde 2).
     En als WOORD zoals de schil het aan argv geeft (`woord`, argvVan
     hieronder): in een waarde tussen aanhalingstekens of na een # niet. */
  'scripts/takken.js': Object.freeze({ naam: 'GITHUB_TOKEN', woord: '--verwijder', opdracht: /^node scripts\/takken\.js\s(?:.*\s)?--verwijder(?:\s|$)/,
    waarom: 'verwijdert takken langs de API; zonder token is niet vast te stellen welke open PR\'s er zijn, en dan stopt hij met 1 zonder iets te verwijderen',
    bron: [{ bestand: 'scripts/takken.js', tekst: "const verwijderen = process.argv.includes('--verwijder');" },
      { bestand: 'scripts/takken.js', tekst: '  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;\n  if (!token || !repo) return null;' },
      { bestand: 'scripts/takken.js', tekst: "  if (verwijderen && openPr === null) {\n    console.error('Kon niet vaststellen welke pull requests openstaan, dus er wordt niets verwijderd.');" }] })
});

/* ZONDER macOS KAN HET NIET: DE RESTLIJST VAN HET PLATFORM (tegenkeuring D3
   ronde 2). Dat een rij op een macos-runner draait, maakt hem nog niet
   keten-eigen. test/native-artifact.test.js draait in release-native.yml op
   macos-15, maar is een eenheidstoets die van het platform niets vraagt: de
   Slotsuite draait hem hier in elke ronde (laag tests, scripts/test-runner.js),
   en ci.yml draait hem op Linux in de toetsscherven. De splitsing zag dat niet,
   want de Slotsuite noemt in die laag alleen de draaier en niet de toetsen die
   hij laadt.

   De klasse platform vraagt daarom, net als geheim, een regel per doel en per
   VORM van de rij, met de code die het laat zien (zonder commentaar), en met
   de grond die die code werkelijk draagt. Verdwijnt die code, of heeft de rij
   een andere vorm, dan bewijst de rij niets en valt het doel in alleenKeten
   (dicht falen). Per doel, 21 december 2026, nagegaan in de code:
     - native-release build: hij gooit buiten darwin/arm64 met Node 26
       (zonder macOS kan hij het niet);
     - native-release attest en verify: zelf vragen ze geen macOS (hash,
       handtekening en archief; test/native-artifact.test.js draait ze op
       Linux), maar het manifest neemt alleen darwin/arm64 aan, en build zet
       het platform van zijn eigen proces erin en gooit buiten macOS: hun
       invoer bestaat alleen na een build op macOS (tegenkeuring D3 ronde 2:
       hier stond voor alle drie "zonder macOS kan hij het niet"). Die grond
       geldt alleen als de rij laat zien waar zijn kandidaat vandaan komt
       (invoerVan, tegenkeuring D3 ronde 3);
     - native-rehearsal: hij eist dat dit proces op het platform van de
       kandidaat draait, en dat manifest is darwin/arm64. */
const MANIFEST = { bestand: 'scripts/lib/native-artifact.js', tekst: "m.platform !== 'darwin' || m.arch !== 'arm64'" };
const BOUW = { bestand: 'scripts/native-release.js', tekst: "  if (process.platform !== 'darwin' || process.arch !== 'arm64' || Number(process.versions.node.split('.')[0]) !== 26)\n    throw Error('De native kandidaat vereist macOS arm64 en Node 26.');" };
const ZONDER = 'zonder kan hij het niet', INVOER = 'zelf vraagt hij geen macOS, maar zijn invoer bestaat alleen na een build op macOS';
const ZONDER_MACOS = Object.freeze({
  'scripts/native-release.js': Object.freeze([
    Object.freeze({ opdracht: /^node scripts\/native-release\.js build\s/, grond: ZONDER,
      waarom: 'bouwt de native kandidaat; build weigert buiten macOS arm64 met Node 26', bron: [BOUW] }),
    Object.freeze({ opdracht: /^node scripts\/native-release\.js (?:attest|verify)\s/, grond: INVOER,
      waarom: 'tekent of verifieert de native kandidaat, en het manifest neemt alleen darwin/arm64 aan; dat platform zet alleen build erin, ' +
        'uit zijn eigen proces, en build weigert buiten macOS arm64 (in deze job of in de run die de rij noemt)',
      bron: [MANIFEST, { bestand: 'scripts/native-release.js', tekst: 'platform:process.platform, arch:process.arch,' }, BOUW,
        { bestand: 'scripts/native-release.js', tekst: "const target = path.join(output, 'candidate.rtgp');" }] })
  ]),
  'scripts/native-rehearsal.js': Object.freeze([
    Object.freeze({ opdracht: /^node scripts\/native-rehearsal\.js\s/, grond: ZONDER,
      waarom: 'start de meegeleverde runtime en app van de native kandidaat; hij eist het platform van de kandidaat, en het manifest neemt alleen macOS arm64 aan',
      bron: [{ bestand: 'scripts/native-rehearsal.js', tekst: '  const p = native.inspect(file);' },
        { bestand: 'scripts/native-rehearsal.js', tekst: 'assert.equal(process.platform, p.manifest.platform); assert.equal(process.arch, p.manifest.arch);' },
        MANIFEST] })
  ])
});

const HIER = ['draait', 'gedekt', 'dubbel'];
const plek = gat => gat.werkstroom + ':' + gat.regel;
/* EEN ANDERE RUN IS EEN INVOER DIE DE WERKSTROOM ALS RUN-ID DECLAREERT, EN DE
   WAARDE IS DIE INVOER (tegenkeuring aanval 3, code en eerlijkheid). Hier stond
   een regex die keek of een expressie inputs.*_run NOEMDE (tegenkeuring D3
   ronde 3: het voorvoegsel previous_ nam ook previous_commit en
   previous_sha256 aan). Zo telde CI_RUN_ID: ${{ inputs.ci_run || github.run_id }}
   als vorige-run, terwijl de waarde bij een push de eigen run is (en
   CI_RUN_ID=$GITHUB_RUN_ID in de schil gaf voor die waarde wel null), net als
   ${{ github.run_id || inputs.ci_run }}; en inputs.dry_run, skip_run en
   rerun_failed_run ook, zelfs met type: boolean. Nu telt alleen een
   expressie die na trim precies inputs.<naam> is en de hele waarde (van de
   omgevingsnaam, de run-id of een woord van de opdracht), en alleen een
   invoer die de werkstroom als run-id declareert: onder workflow_dispatch of
   workflow_call, overal met type string, een naam op _run zonder vlagwoord
   ervoor, en in dezelfde werkstroom als hele waarde van een run-id of van een
   omgevingsnaam op RUN_ID. */
const VLAGWOORD = /(?:^|_)(?:dry|skip|rerun|re|no|force|retry)(?:_|$)/;
const heleInvoer = (v, naam) => typeof v === 'string' && new RegExp('^\\$\\{\\{\\s*inputs\\s*\\.\\s*' + naam + '\\s*\\}\\}$').test(v.trim());
function alsRunId(ws, naam) {
  const on = ws && ws.doc && ws.doc.on && typeof ws.doc.on === 'object' ? ws.doc.on : {};
  const decl = ['workflow_dispatch', 'workflow_call'].map(k => on[k] && on[k].inputs ? on[k].inputs[naam] : undefined).filter(d => d !== undefined);
  if (!/^[A-Za-z0-9]+(?:_[A-Za-z0-9]+)*_run$/.test(naam) || VLAGWOORD.test(naam.slice(0, -4)) || !decl.length ||
    !decl.every(d => d && typeof d === 'object' && d.type === 'string')) return false;
  const omg = env => env && typeof env === 'object' && Object.entries(env).some(([k, v]) => /RUN_ID$/.test(k) && heleInvoer(v, naam));
  const jobs = Object.values((ws.doc && ws.doc.jobs) || {}).filter(j => j && typeof j === 'object');
  return omg(ws.doc.env) || jobs.some(j => omg(j.env) || stappenVan(j).some(s => omg(s.env) || heleInvoer((s.with || {})['run-id'], naam)));
}
/* Is de expressie (wat tussen ${{ en }} staat) precies een invoer die een andere run is? */
const andereRun = ws => e => { const m = /^\s*inputs\s*\.\s*([A-Za-z0-9_]+)\s*$/.exec(e); return !!m && alsRunId(ws, m[1]); };
const expressies = tekst => [...String(tekst || '').matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map(m => m[1]);
/* Alleen een expressie die de hele waarde is, of in de opdracht een heel woord (met of zonder aanhalingstekens). */
const heel = tekst => { const m = /^\s*\$\{\{([\s\S]*?)\}\}\s*$/.exec(String(tekst || '')); return m && !m[1].includes('}}') ? [m[1]] : []; };
const heleWoorden = tekst => [...String(tekst || '').matchAll(/(?:^|\s)(["']?)\$\{\{([^}]*)\}\}\1(?=\s|$)/g)].map(m => m[2]);
/* `$NAAM` of `${NAAM}` in de opdracht: de shell geeft de waarde door. */
const noemtNaam = (opdracht, naam) => new RegExp('\\$(?:\\{' + naam + '\\}|' + naam + '(?![A-Za-z0-9_]))').test(String(opdracht || ''));

/* Welke omgevingsnamen de code leest die de rij laadt: zijn require-sluiting en
   wat een loper of starter daarin start (scripts/lib/runnersluiting.js), in code
   en niet in commentaar of tekst. */
const gelezen = new Map();
function leestNamen(gat, wortel) {
  const begin = W_RS.beginVan(gat, wortel);
  const sleutel = wortel + '\0' + begin.join('\n');
  if (gelezen.has(sleutel)) return gelezen.get(sleutel);
  const uit = new Set();
  for (const p of W_RS.metKinderen(wortel, begin)) {
    let bron = '';
    try { bron = fs.readFileSync(path.join(wortel, p), 'utf8'); } catch (e) { continue; }
    const c = W_RS.code(bron);
    for (const n of W.omgevingsNamen(c === null ? bron : c)) uit.add(n);
  }
  gelezen.set(sleutel, uit);
  return uit;
}
/* Gebruikt de rij een omgevingswaarde waarvan de expressie aan `past` voldoet?
   Dan zegt het terug welke naam en waar. Een naam die de stap voor de rij zet
   (stapZet hieronder), draagt die waarde niet meer; voor de reden van een doel
   zonder klasse telt hij wel (`ruw`). */
function gebruiktWaarde(gat, ctx, past, ruw, hele) {
  const wortel = ctx.wortel || WORTEL;
  if ((hele ? heleWoorden : expressies)(gat.opdracht).some(past)) return 'de opdracht zelf noemt hem';
  const namen = Object.entries(gat.env || {}).filter(([, v]) => typeof v === 'string' && (hele ? heel : expressies)(v).some(past)).map(([k]) => k)
    .filter(k => ruw || !stapZet(gat, ctx, [k])).sort();
  const inOpdracht = namen.find(n => noemtNaam(gat.opdracht, n));
  if (inOpdracht) return 'de opdracht geeft $' + inOpdracht + ' door';
  const leest = namen.length ? leestNamen(gat, wortel) : new Set();
  const inCode = namen.find(n => leest.has(n));
  return inCode ? 'de code die de rij laadt, leest ' + inCode : null;
}

const jobVan = (gat, werkstromen) => {
  const ws = (werkstromen || []).find(w => w.bestand === gat.werkstroom);
  return ws && ws.doc && ws.doc.jobs && gat.job ? ws.doc.jobs[gat.job] || null : null;
};
const stappenVan = job => (job && Array.isArray(job.steps) ? job.steps : []).filter(Boolean);
/* WAT DE SCHIL VAN EEN STAP UITVOERT (tegenkeuring aanval 3, code). Hier
   viel elke regel weg die na trim met # begon, ook binnen een "..." die over
   regels loopt. Die regel voert bash wel uit: in echo " / # $(tar -xf oud.tar)
   / " pakt de $( ) een oud archief uit, en stapZet, de erfregel, INVOER en de
   runner lazen alleen wat overbleef. Ook zonder die regel leest
   W.opdrachtenUit niet altijd wat bash uitvoert: zijn lezer kent geen
   commentaar (een ' of " erin zet hem uit de pas), geen backslash voor een
   aanhalingsteken als hij splitst (echo \' ; ... ; echo \' wordt een opdracht
   die met echo begint), geen & als scheiding, en hij leest elke << als
   heredoc, ook <<< of tussen aanhalingstekens, tot een regel die de begrenzer
   noemt. Daarom loopt hier een tweede lezer de stap af zoals bash:
   aanhalingstekens, $( ), ( ), ${ }, een expressie van de keten als geheel,
   een backslash, een regel die doorloopt en commentaar vanaf een # aan het
   begin van een woord, en hij splitst waar bash een nieuwe opdracht begint.
   Alleen als dat dezelfde opdrachten geeft als W.opdrachtenUit, tellen die;
   anders null, en wie de stap leest, bewijst niets (dicht falen). Wat deze
   lezer niet kent, geeft ook null: <<< en een << die geen heredoc van een
   gewone regel is, $'...', een backtick, een aanhalingsteken in ${ }, case,
   een #-regel die bash niet overslaat, en een tekst die openblijft. Een
   heredoc loopt tot de begrenzer zoals bash hem zoekt. `tekst` is de stap
   zonder de regels die bash als commentaar overslaat. */
const normOpdracht = x => x.trim().replace(/^(?:then|else|do)\s+/, '').trim().replace(/\s+/g, ' ');
const HEREDOC = /^<<(-?)[ \t]*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)"|([A-Za-z_]\w*))(?![\w'"])/;
function schilLezing(run) {
  const s = String(run), regels = s.split('\n');
  const stukken = [], tekst = [], stapel = ['c'];
  let stuk = '', woord = true, door = false;
  const scheid = () => { stukken.push(stuk); stuk = ''; woord = true; };
  for (let r = 0; r < regels.length; r++) {
    const regel = regels[r], top0 = stapel[stapel.length - 1];
    const code = !door && (top0 === 'c' || top0 === 'q') && !stapel.includes('p');
    /* Een #-regel die bash niet als commentaar overslaat (in een tekst, een $( ) of na een backslash): dicht. */
    if (regel.trim().startsWith('#')) { if (code) continue; return null; }
    tekst.push(regel);
    if (!door && !code) stuk += '\n';
    if (!door && top0 !== 's' && top0 !== 'd' && top0 !== 'b') woord = true;
    door = false;
    let hd = null;
    for (let i = 0; i < regel.length; i++) {
      const c = regel[i], top = stapel[stapel.length - 1];
      if (regel.startsWith('${{', i)) {
        const eind = regel.indexOf('}}', i + 3);
        if (eind < 0) return null;
        stuk += regel.slice(i, eind + 2); i = eind + 1; woord = false; continue;
      }
      if (top === 's') { stuk += c; if (c === "'") stapel.pop(); continue; }
      if (c === '\\') {
        if (i === regel.length - 1) { door = true; break; }
        stuk += c + regel[++i]; woord = false; continue;
      }
      if (c === '`') return null;
      if (c === '$' && regel[i + 1] === '(') { stapel.push('p'); stuk += '$('; i++; woord = true; continue; }
      if (c === '$' && regel[i + 1] === '{') { stapel.push('b'); stuk += '${'; i++; woord = false; continue; }
      if (top === 'd') { stuk += c; if (c === '"') stapel.pop(); continue; }
      if (top === 'b') { if (c === '"' || c === "'") return null; stuk += c; if (c === '}') stapel.pop(); continue; }
      /* Code: bovenaan (c), in een $( ) (p) of in een ( ) (q). */
      if (c === '#' && woord) { stuk += regel.slice(i); break; }
      if (woord && /^case(?![\w-])/.test(regel.slice(i))) return null;
      if (c === '<' && regel[i + 1] === '<') {
        const m = HEREDOC.exec(regel.slice(i));
        if (!m || hd || stapel.length !== 1) return null;
        hd = { naam: m[2] || m[3] || m[4], streep: m[1] === '-' };
        stuk += m[0]; i += m[0].length - 1; woord = false; continue;
      }
      if (c === "'") { if (regel[i - 1] === '$') return null; stapel.push('s'); stuk += c; woord = false; continue; }
      if (c === '"') { stapel.push('d'); stuk += c; woord = false; continue; }
      if (c === '(') { stapel.push('q'); stuk += c; woord = true; continue; }
      if (c === ')') { if (stapel.length > 1) stapel.pop(); stuk += c; woord = top !== 'p'; continue; }
      const splits = !stapel.includes('p');
      if (splits && (c === ';' || (c === '&' && !/[<>]/.test(regel[i - 1] || '') && regel[i + 1] !== '>') || (c === '|' && regel[i - 1] !== '>'))) {
        if ((c === '&' && regel[i + 1] === '&') || (c === '|' && (regel[i + 1] === '|' || regel[i + 1] === '&'))) i++;
        scheid(); continue;
      }
      stuk += c;
      woord = /[\s;&|<>]/.test(c);
    }
    /* W.opdrachtenUit kent een heredoc alleen als enige << op een gewone regel. */
    if ((regel.match(/<</g) || []).length !== (hd ? 1 : 0)) return null;
    const top = stapel[stapel.length - 1];
    if (!door && (top === 'c' || top === 'q') && !stapel.includes('p')) scheid();
    if (!hd) continue;
    if (door || stapel.length !== 1) return null;
    /* De tekst van de heredoc tot de begrenzer, zoals bash die zoekt; noemt een regel ervoor hem na trim, dan stopt W.opdrachtenUit eerder. */
    for (r++; ; r++) {
      if (r >= regels.length) return null;
      tekst.push(regels[r]);
      if ((hd.streep ? regels[r].replace(/^\t+/, '') : regels[r]) === hd.naam) break;
      if (regels[r].trim() === hd.naam) return null;
    }
  }
  if (door || stapel.length !== 1) return null;
  scheid();
  const os = stukken.map(normOpdracht).filter(Boolean), ow = W.opdrachtenUit(s).map(o => o.opdracht);
  return os.length === ow.length && os.every((o, i) => o === ow[i]) ? { os: ow, tekst: tekst.join('\n') } : null;
}

/* WAT DE STAP VOOR DE RIJ DOET (tegenkeuring D3 ronde 3). De klasseregels
   keken naar de vorm van de rij, de omgeving van de job en runs-on, en niet
   naar wat dezelfde stap voor de rij doet. RTG_LIVE_URL=http://127.0.0.1:3000
   voor de sonde, CI_RUN_ID=$GITHUB_RUN_ID voor outputcollect of unset
   GITHUB_TOKEN voor evidence-base gaf de rij een andere waarde dan de keten,
   en hij bleef keten-eigen. Nu zet de stap iets (stapZet) als een opdracht
   voor de rij, tot de LAATSTE keer dat hij in zijn stap staat:
     - een van de namen noemt anders dan als $NAAM of ${NAAM} (een toekenning,
       export, unset, read, ${NAAM:=x}, printf -v NAAM);
     - een builtin is die een variabele zet of een tekst als schil uitvoert
       (ZETTER), of printf -v; of een functie maakt; of een omhulsel dat een
       builtin in deze schil draait, of iets dat het programma, de map of de
       schil van de rij verandert (ook in ZETTER); of met een omleiding begint;
     - een variabele toekent die bepaalt wat er laadt of hoe de schil woorden
       splitst (LAAD: PATH, NODE_OPTIONS, LD_PRELOAD, IFS en zo);
   of als een eerdere stap van de job naar $GITHUB_ENV of $GITHUB_PATH schrijft
   (invoer van elke latere stap; of de omgeving van de stap daar voorgaat, is
   hier niet vast te stellen). Is de stap van de rij niet te vinden, dan ook.
   Dan bewijst de rij niets (dicht falen). */
const ZETTER = new Set(['export', 'declare', 'typeset', 'readonly', 'local', 'unset', 'read', 'readarray', 'mapfile', 'let', 'getopts',
  'eval', 'source', '.', 'alias', 'function', 'trap',
  /* Tegenkeuring aanval 3, code: een omhulsel dat een builtin in deze schil
     draait (command export, builtin export, time declare), wat bepaalt welk
     programma of welke map de rij krijgt (hash -p, enable -f, cd, pushd,
     popd), wait -p, en wat de schil vervangt of een eigen draad geeft (exec,
     coproc), shopt en fc. */
  'command', 'builtin', 'time', 'hash', 'enable', 'cd', 'pushd', 'popd', 'wait', 'exec', 'coproc', 'shopt', 'fc']);
/* Een opdracht die met een omleiding begint: kopVan ziet dan de omleiding als programma, en bash draait wat erna komt in deze schil. */
const OMLEIDING_VOORAAN = /^(?:\d*|&|\{[^}]*\})[<>]/;
const LAAD = /^(?:PATH|IFS|ENV|BASH_ENV|CDPATH|GLOBIGNORE|SHELLOPTS|BASHOPTS|HOME|NODE_[A-Z0-9_]+|LD_[A-Z0-9_]+|DYLD_[A-Z0-9_]+|npm_config_\w+|NPM_CONFIG_\w+)$/;
const TOEKENNING = /^([A-Za-z_]\w*)(?:\[[^\]]*\])?\+?=/;
function voorDeRij(gat, ctx) {
  const stappen = stappenVan(jobVan(gat, ctx.werkstromen));
  const i = stappen.findIndex(s => s.__regel === gat.regel && typeof s.run === 'string');
  if (i < 0) return null;
  const l = schilLezing(stappen[i].run);
  if (!l) return null;
  const os = l.os;
  const eind = os.lastIndexOf(String(gat.opdracht));
  return eind < 0 ? null : { stappen, i, voor: os.slice(0, eind) };
}
/* Het eerste programmawoord na sleutelwoorden en toekenningen, en de namen die ervoor worden toegekend. */
function kopVan(opdracht) {
  const w = W_RS.woorden(opdracht);
  let k = 0;
  while (k < w.length && SLEUTELWOORD.test(w[k])) k++;
  const gezet = [];
  for (let m; k < w.length && (m = TOEKENNING.exec(w[k])); k++) gezet.push(m[1]);
  return { gezet, woord: w[k], rest: w.slice(k + 1) };
}
/* Een som zet ook een naam die er niet staat (naherstel 2, tegenkeuring): op een
   opgebouwde naam (: $(( $y = 1 ))) of via een waarde die een uitdrukking is
   (y=RTG_LIVE_URL=1; (( y ))). Elke som, index of offset breekt dus het bewijs
   (rekent en leestNaam hieronder, bij de erfregel), net als $( ) met een som. */
function zetIets(o, namen) {
  const k = kopVan(o), t = schilTekst(o);
  if (t === null || rekent(t) || /\$\(\(/.test(t) || HEREDOC_UIT.test(t) || leestNaam(o)) return true;
  if (k.gezet.some(n => LAAD.test(n) || namen.includes(n))) return true;
  if (ZETTER.has(k.woord) || OMLEIDING_VOORAAN.test(k.woord || '') || (k.woord === 'printf' && k.rest.some(x => /^-\w*v/.test(x))) || /^\s*[A-Za-z_][\w.-]*\s*\(\s*\)/.test(o)) return true;
  return namen.some(n => new RegExp('(?<![A-Za-z0-9_])' + n + '(?![A-Za-z0-9_])').test(o.replace(new RegExp('\\$(?:\\{' + n + '\\}|' + n + '(?![A-Za-z0-9_]))', 'g'), '')));
}
/* WAT DE YAML ZET, EN IN WELKE SCHIL (naherstel 1, tegenkeuring). Hierboven
   telde alleen wat in de schiltekst staat: NODE_OPTIONS=--require=./nep.js voor
   de rij liet het bewijs vallen, maar dezelfde naam als `env:` op de stap van de
   rij, op een eerdere stap, op de job of op de werkstroom niet. Nu breekt een
   sleutel die LAAD raakt in de omgeving van de werkstroom, de job of een stap
   tot en met die van de rij het bewijs ook (BASH_ENV en ENV voeren zelfs bij
   `echo klaar` code uit), en een omgeving die geen lijst is (een expressie)
   ook. En een eigen schil bewijst niets, behalve de vormen die GitHub zelf
   neerzet (SCHILLEN): `sh ./nep.sh {0}`, `bash -c "python3 {0}"` of `bash
   --init-file ./nep.sh -i {0}` draaien iets anders dan de opdracht zegt. */
const SCHILLEN = new Set(['bash', 'sh', 'bash -e {0}', 'bash --noprofile --norc -eo pipefail {0}', 'sh -e {0}']);
const schilBekend = schil => schil === undefined || schil === null || SCHILLEN.has(String(schil).trim().replace(/\s+/g, ' '));
const laadtIn = env => env !== undefined && env !== null && (typeof env !== 'object' || Array.isArray(env) || Object.keys(env).some(k => LAAD.test(k)));
const omgevingLaadt = (stappen, tot, job, ws) => laadtIn(ws && ws.doc && ws.doc.env) || laadtIn(job && job.env) ||
  stappen.slice(0, tot + 1).some(s => laadtIn(s.env));
/* WAT VOOR DE RIJ STAAT, STAAT OP EEN TOEGESTANE LIJST (naherstel 1 van de
   maat, tegenkeuring, code). zetIets is een weigerlijst, en daar glipte door
   wat bash wel uitvoert: een functie na een sleutelwoord of { ({ node() { echo
   nep; }; }), een lus over een naam die bepaalt wat er laadt (for PATH in
   ./nep:$PATH, en na set -a for NODE_OPTIONS in ...), sed -i op het script van
   de rij, en exit 0, waarna de rij nooit draait. Nu moet elke opdracht voor de
   rij in zijn stap ook onschuldig zijn, zoals voor de producent en de runner:
   een gewone toekenning, of echo, printf, test, [, true, false, :, cat of tee
   met alleen een gewoon bestand als uitvoer (onschuldig hieronder); set alleen
   met -e, -u, -x, -v of -o met pipefail, errexit, nounset, xtrace of verbose;
   geen exit; de find van de runner precies zoals ci.yml hem schrijft
   (LEESFIND); of een script van deze boom onder scripts/ dat node draait, met
   argumenten die onschuldig zijn, in een stap zonder eigen werkmap: een andere
   rij van de keten, zoals de TLS-proef voor de sonde in live-monitor.yml en de
   eerste rij van gewichtdrift in ci.yml. Al het andere bewijst niets (dicht
   falen), ook een script dat er niet is. In de werkstromen van deze boom staat
   voor een keten-eigen rij verder alleen set -o pipefail, set +e, die find,
   test -n "$gevonden" en TLS_STATUS=$?. */
const SET_OPTIE = new Set(['pipefail', 'errexit', 'nounset', 'xtrace', 'verbose']);
function veiligVoor(o, werkmap, wortel) {
  if (LEESFIND.test(o)) return true;
  const rij = /^node\s+((?:\.\/)?scripts\/[\w./-]+\.(?:js|mjs|cjs))(?=\s|$)/.exec(o);
  if (rij) return !werkmap && !rij[1].split('/').includes('..') && fs.existsSync(path.join(wortel, rij[1])) && onschuldig('echo' + o.slice(rij[0].length), werkmap);
  if (!onschuldig(o, werkmap)) return false;
  const k = kopVan(o);
  if (k.woord === 'exit') return false;
  if (k.woord !== 'set') return true;
  for (let i = 0; i < k.rest.length; i++) {
    const m = /^[-+]([euvx]*)(o?)$/.exec(k.rest[i]);
    if (!m || (m[2] && !SET_OPTIE.has(k.rest[++i]))) return false;
  }
  return true;
}
function stapZet(gat, ctx, namen) {
  const st = voorDeRij(gat, ctx);
  if (!st) return true;
  const job = jobVan(gat, ctx.werkstromen), ws = (ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom);
  if (omgevingLaadt(st.stappen, st.i, job, ws) || !schilBekend(schilVan(st.stappen[st.i], job, ws))) return true;
  if (st.stappen.slice(0, st.i).some(s => /GITHUB_(?:ENV|PATH)/.test(String(s.run || '')))) return true;
  const werkmap = werkmapVan(st.stappen[st.i], job, ws);
  return st.voor.some(o => zetIets(o, namen) || !veiligVoor(o, werkmap, ctx.wortel || WORTEL));
}

/* Alleen macOS: D8 ging daarover, en de eigenaar noemde geen ander platform.
   Een windows-runner bewijst dus niets en is tot een besluit lokaliseerbaar.
   Geeft de runner terug als de job op een macos-runner buiten het profiel draait. */
function macVan(gat, ctx) {
  const job = jobVan(gat, ctx.werkstromen);
  const runsOn = job && job['runs-on'];
  const m = typeof runsOn === 'string' && /^(macos)-[A-Za-z0-9.-]+$/i.exec(runsOn.trim());
  if (!m || (ctx.profiel || []).includes('platform:' + m[1].toLowerCase())) return null;
  return runsOn.trim();
}
/* En dan alleen met een vorm in ZONDER_MACOS die op de opdracht past, met de code die het laat zien, en met zijn grond. */
function platformVan(r, ctx) {
  const runsOn = macVan(r.gat, ctx);
  const vorm = runsOn && (ZONDER_MACOS[r.doel] || []).find(v => v.opdracht.test(String(r.gat.opdracht || '')));
  if (!vorm || bronOntbreekt(vorm, ctx.wortel || WORTEL)) return null;
  const invoer = vorm.grond === INVOER ? invoerVan(r.gat, ctx) : '';
  if (invoer === null) return null;
  return 'de job ' + r.gat.job + ' draait op runs-on ' + runsOn + ', en het profiel kent geen platform:macos; ' + vorm.grond + ': ' + vorm.waarom + invoer;
}

/* DE GROND INVOER IS EEN LEZING ZOALS DE ERFREGEL, EN KRIJGT ZIJN GRENDEL
   (tegenkeuring D3 ronde 3). INVOER zegt bij attest en verify: zelf vragen ze
   geen macOS, maar hun invoer bestaat alleen na een build op macOS. De code
   keek niet na of die invoer echt van een build kwam: een verify zonder build
   in de job, van test/fixtures/candidate.rtgp, of na een cp daarvan, bleef
   platform (open falen). Nu geldt INVOER alleen als het pad van de kandidaat
   (het eerste argument na attest of verify, letterlijk en relatief) komt van
     - een rij van build eerder in DEZELFDE job, naar die map (build schrijft
       <map>/candidate.rtgp: een anker in ZONDER_MACOS), alleen in een eigen
       stap die niet stil kan zakken (bouwStap, naherstel 1); of
     - een download-artifact eerder in die job, met de run-id van een andere
       run (inputs.*_run) in deze repository, naar die map, zonder `if` of
       continue-on-error, van een artefact dat in de werkstromen alleen een
       job op macos-* na zo'n build uploadt (vanMacBouw);
   en met de grendel van de erfregel (producentVan): geen omgeving, `with` of
   `uses` tot de rij noemt de naam van de kandidaat, en een opdracht die hem
   noemt is een rij van de keten zelf (een vorm uit ZONDER_MACOS); in de
   stappen tot de rij staat verder alleen wat het bestand aantoonbaar niet
   maakt: een onschuldige opdracht, een rij van de keten, zo'n download, en
   voor de eerste producent een checkout of setup-node. De rij zelf heeft geen
   `if`, geen stap heeft een eigen werkmap of een schil die GitHub niet kent,
   en de omgeving laadt niets (naherstel 1). Op de echte werkstroom
   houdt die grendel niet (npm ci voor de build, bron-release-bewijs ertussen,
   en in de rollback een test met $( ) voor de verify): zie KEURING.md par. 7.
   Geeft de herkomst als tekst, of null. */
const BOUWDOEL = 'scripts/native-release.js', KANDIDAAT = 'candidate.rtgp';
const isKeten = o => !breidtUit(o) && Object.values(ZONDER_MACOS).some(vs => vs.some(v => v.opdracht.test(o)));
const prefix = n => String(n === undefined ? 'artifact' : n).split('${{')[0];
/* Twee namen kunnen hetzelfde artefact zijn als het letterlijke begin van de een het begin van de ander is. */
const kanZijn = (a, b) => a.startsWith(b) || b.startsWith(a);
function bouwMap(o) {
  const w = argvVan(o);
  return ZONDER_MACOS[BOUWDOEL][0].opdracht.test(o) && w.length === 4 && /^[\w./-]+$/.test(w[3]) ? path.posix.normalize(w[3]).replace(/\/$/, '') : null;
}
/* EEN BUILD DIE NIET STIL KAN ZAKKEN (naherstel 1, tegenkeuring). Een build
   met `if:`, met continue-on-error, als `build || true` of `build; true`, of na
   `set +e` kan zakken terwijl de job doorgaat, en dan leest de verify of de
   upload wat er al lag. En een eigen werkmap verlegt de map van de build. Nu
   telt alleen een stap die niets anders is dan de build (een opdracht, de
   hele tekst van de stap, en dus is zijn exitcode die van de stap), zonder
   `if`, continue-on-error of werkmap, in een schil die GitHub kent. Geeft de
   map, of null. */
function bouwStap(s, job, ws) {
  if (typeof s.run !== 'string' || s.if !== undefined || s['continue-on-error'] !== undefined || werkmapVan(s, job, ws) || !schilBekend(schilVan(s, job, ws))) return null;
  const l = schilLezing(s.run);
  if (!l) return null;
  const run = l.tekst.trim().replace(/\s+/g, ' ');
  return l.os.length === 1 && l.os[0] === run && isKeten(run) ? bouwMap(run) : null;
}
/* Elk artefact in de werkstromen dat die naam kan dragen, komt van een job op
   macos-* waar de laatste stap voor de upload die zijn map bouwt, zo'n build
   is, en waar daarna tot de upload alleen staat wat het bestand aantoonbaar
   niet maakt: een rij van de keten, of een onschuldige opdracht die de naam en
   de map niet noemt, zonder `uses`, werkmap of eigen schil. De upload zelf
   heeft geen `if` (na een gezakte build uploadt `if: always()` wat er lag).
   Het kijkt naar de werkstromen van DEZE boom; een andere run kan een andere
   versie hebben gedraaid (een lezing, zie de grens). */
function vanMacBouw(werkstromen, naam) {
  const p = prefix(naam);
  const ups = (werkstromen || []).flatMap(ws => Object.values((ws && ws.doc && ws.doc.jobs) || {}).map(job => [ws, job]))
    .flatMap(([ws, job]) => stappenVan(job).map((s, i) => [ws, job, i, s]))
    .filter(([, , , s]) => /upload-artifact/.test(String(s.uses || '')) && kanZijn(prefix((s.with || {}).name), p));
  return p.length > 0 && ups.length > 0 && ups.every(([ws, job, i, s]) => s.with && s.if === undefined && typeof job['runs-on'] === 'string' &&
    /^macos-[A-Za-z0-9.-]+$/i.test(job['runs-on'].trim()) && naBouw(ws, job, i, path.posix.normalize(String(s.with.path || '')).replace(/\/$/, '')));
}
function naBouw(ws, job, i, map) {
  const stappen = stappenVan(job);
  let b = -1;
  for (let k = 0; k < i; k++) if (typeof stappen[k].run === 'string' && ((schilLezing(stappen[k].run) || {}).os || []).some(o => bouwMap(o) === map)) b = k;
  if (b < 0 || bouwStap(stappen[b], job, ws) !== map || omgevingLaadt(stappen, i, job, ws)) return false;
  return stappen.slice(b + 1, i).every(t => {
    if (t.uses !== undefined || typeof t.run !== 'string' || werkmapVan(t, job, ws) || !schilBekend(schilVan(t, job, ws)) ||
      noemtIn(t.env, KANDIDAAT) || noemtIn(t.env, map)) return false;
    const l = schilLezing(t.run);
    if (!l) return false;
    const run = l.tekst, os = l.os;
    if (telIn(run, KANDIDAAT) > os.reduce((n, o) => n + telIn(o, KANDIDAAT), 0)) return false;
    return os.every(o => (o.includes(KANDIDAAT) || o.includes(map)) ? isKeten(o) : (isKeten(o) || onschuldig(o, '')));
  });
}
/* Alleen een download met naam, map en run-id (geen pattern, geen andere repository). */
const vanAndereRun = (s, ctx, ws) => /download-artifact/.test(String(s.uses || '')) && s.with && typeof s.with['run-id'] === 'string' && typeof s.with.name === 'string' &&
  Object.keys(s.with).every(k => ['name', 'path', 'run-id', 'github-token'].includes(k)) &&
  heel(s.with['run-id']).some(andereRun(ws)) && vanMacBouw(ctx.werkstromen, s.with.name);
const mapVan = s => path.posix.normalize(String(s.with.path || '.')).replace(/\/$/, '');
/* Een download in een map boven die van de kandidaat kan hem ook leggen. */
const boven = (a, b) => a === '.' || a === b || b.startsWith(a + '/');
function invoerVan(gat, ctx) {
  const kand = argvVan(gat.opdracht)[3];
  if (!kand || !/^[\w./-]+$/.test(kand) || kand.startsWith('/') || kand.split('/').includes('..')) return null;
  const pad = path.posix.normalize(kand), map = path.posix.dirname(pad), naam = path.posix.basename(pad);
  const ws = (ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom);
  const job = jobVan(gat, ctx.werkstromen), stappen = stappenVan(job);
  const tot = stappen.findIndex(s => s.__regel === gat.regel && typeof s.run === 'string');
  if (tot < 0 || naam !== KANDIDAAT || noemtIn(ws && ws.doc && ws.doc.env, naam) || noemtIn(job.env, naam)) return null;
  /* De rij zelf zonder `if` (na een gezakte build draait `if: always()` toch), en niets dat laadt (naherstel 1). */
  if (stappen[tot].if !== undefined || omgevingLaadt(stappen, tot, job, ws)) return null;
  let eerste = -1, herkomst = null;
  for (let i = 0; i <= tot; i++) {
    const s = stappen[i];
    const download = vanAndereRun(s, ctx, ws);
    if (!download && (noemtIn(s.env, naam) || noemtIn(s.with, naam) || noemtIn(s.uses, naam))) return null;
    if (s.uses !== undefined) {
      if (download && mapVan(s) === map) {
        /* Een download die mag zakken, laat liggen wat er lag. */
        if (s.if !== undefined || s['continue-on-error'] !== undefined) return null;
        if (eerste < 0) eerste = i;
        herkomst = gat.werkstroom + ':' + s.__regel + ' (een download van een andere run)';
        continue;
      }
      if (download && boven(mapVan(s), map)) return null;
      const v = !download && eerste < 0 && VOOR_PRODUCENT.find(([re]) => re.test(String(s.uses)));
      if (!download && (!v || (v[1] && Object.keys(s.with || {}).some(k => !v[1].includes(k))))) return null;
      continue;
    }
    if (typeof s.run !== 'string') continue;
    /* Een eigen werkmap verlegt de map van de build en het pad van de verify. */
    if (!schilBekend(schilVan(s, job, ws)) || werkmapVan(s, job, ws)) return null;
    const l = schilLezing(s.run);
    if (!l) return null;
    const run = l.tekst, os = l.os;
    if (telIn(run, naam) > os.reduce((n, o) => n + telIn(o, naam), 0)) return null;
    const eind = i === tot ? os.lastIndexOf(String(gat.opdracht)) : os.length;
    if (eind < 0) return null;
    for (const o of os.slice(0, eind)) {
      if (bouwMap(o) === map && isKeten(o)) {
        if (bouwStap(s, job, ws) !== map) return null;
        if (eerste < 0) eerste = i;
        herkomst = gat.werkstroom + ':' + s.__regel + ' (build in deze job)';
        continue;
      }
      if (o.includes(naam) ? !isKeten(o) : !(isKeten(o) || onschuldig(o, werkmapVan(s, job, ws)))) return null;
    }
  }
  return herkomst ? '; de kandidaat komt van ' + herkomst : null;
}

/* De code die het bewijs van een regel op de restlijst IS, zonder commentaar. */
function bronOntbreekt(regel, wortel) {
  for (const b of regel.bron || []) {
    let bron = null;
    try { bron = fs.readFileSync(path.join(wortel, b.bestand), 'utf8'); } catch (e) { /* weg: dan ontbreekt het bewijs */ }
    if (bron === null || !zonderCommentaar(bron).includes(b.tekst)) return b.bestand + ' bevat niet meer: ' + b.tekst;
  }
  return null;
}
/* Elk artefact met die naam in de werkstroom is dat bestand, en een andere job
   dan die van de rij uploadt er minstens een: de metingen van de runners. */
function vanRunners(gat, ctx, upload) {
  const ws = (ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom);
  const ups = Object.entries((ws && ws.doc && ws.doc.jobs) || {}).flatMap(([id, job]) => stappenVan(job).map(s => [id, s]))
    .filter(([, s]) => /upload-artifact/.test(String(s.uses || '')) && s.with && String(s.with.name || '').startsWith(upload.naam));
  return ups.length > 0 && ups.every(([, s]) => s.with.path === upload.path) && ups.some(([id]) => id !== gat.job);
}
/* DE FIND VAN DE RUNNER (tegenkeuring D3 ronde 3). Hier stond een
   run.includes(v.stap): de find mocht in commentaar staan, in een echo, na de
   rij, gevonden mocht daarna een andere waarde krijgen, en een eigen
   .toetsduur mocht in duurmetingen. Nu is de find, precies zoals ci.yml hem
   schrijft, de enige opdracht voor de rij in zijn stap die gevonden anders
   noemt dan als $gevonden; wat er verder voor de rij staat, is onschuldig of
   een eerdere rij van hetzelfde doel. In de stappen van de job voor die van de
   rij noemt alleen de download van toetsduur-* duurmetingen buiten een `run`,
   en in een `run` alleen een find die duurmetingen leest. Wat een bestand in
   duurmetingen maakt zonder de map te noemen (een script met een vast pad),
   ziet deze regel niet; zie KEURING.md par. 7. */
const LEESFIND = /^[A-Za-z_]\w*=\$\(find duurmetingen -name \.toetsduur -type f \| sed 's\/\^\/--[a-z]+ \/' \| tr '\\n' ' '\)$/;
const isDownload = (s, d) => /download-artifact/.test(String(s.uses || '')) && s.with && s.with.pattern === d.pattern && s.with.path === d.path;
function runnerStap(gat, ctx, v) {
  const st = voorDeRij(gat, ctx);
  if (!st) return false;
  const gevonden = st.voor.filter(o => zetIets(o, ['gevonden']) || /(?<![\w$])gevonden(?!\w)/.test(o.replace(/\$(?:\{gevonden\}|gevonden(?!\w))/g, '')));
  if (gevonden.length !== 1 || gevonden[0] !== v.stap) return false;
  const job = jobVan(gat, ctx.werkstromen), ws = (ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom);
  if (werkmapVan(st.stappen[st.i], job, ws)) return false;
  if (st.voor.some(o => o !== v.stap && !onschuldig(o) && !v.opdracht.test(o))) return false;
  return st.stappen.slice(0, st.i).every(s => isDownload(s, v.download) ||
    (!noemtIn(Object.assign({}, s, { run: undefined, name: undefined, __regel: undefined }), v.download.path) &&
      ((schilLezing(String(s.run || '')) || { os: null }).os || [v.download.path]).every(o => !o.includes(v.download.path) || LEESFIND.test(o))));
}
function restRij(gat, regel, ctx) {
  const v = regel.rij;
  if (gat.werkstroom !== v.werkstroom || !v.opdracht.test(String(gat.opdracht || ''))) return null;
  for (const [naam, waarde] of Object.entries(v.env || {})) if ((gat.env || {})[naam] !== waarde) return null;
  if (stapZet(gat, ctx, Object.keys(v.env || {}))) return null;
  if (v.jobAls && (jobVan(gat, ctx.werkstromen) || {}).if !== v.jobAls) return null;
  if (v.upload && !vanRunners(gat, ctx, v.upload)) return null;
  const stappen = stappenVan(jobVan(gat, ctx.werkstromen));
  const i = stappen.findIndex(s => s.__regel === gat.regel && typeof s.run === 'string');
  if ((v.stap || v.download) && i < 0) return null;
  if (v.stap && !runnerStap(gat, ctx, v)) return null;
  if (v.download && !stappen.slice(0, i).some(s => isDownload(s, v.download))) return null;
  if (bronOntbreekt(regel, ctx.wortel || WORTEL)) return null;
  return regel.waarom;
}

/* Kan het script zonder het geheim niet wat de rij vraagt? Alleen met een regel
   in ZONDER_GEHEIM, in de vorm van die regel, met het geheim onder zijn naam
   (dat de rij doorgeeft of de code die hij laadt leest), en met de code die
   het laat zien. */
const geheimPast = e => W.geheimIn('${{' + e + '}}');
/* De woorden die het script in argv krijgt: na de aanhalingstekens van de
   schil, en tot het eerste woord dat met # begint (commentaar). Een # tussen
   aanhalingstekens telt hier ook als einde: dat haalt hooguit een woord weg,
   en dan bewijst de rij niets (dicht falen). */
function argvVan(opdracht) {
  const w = W_RS.woorden(opdracht);
  const eind = w.findIndex(x => x.startsWith('#'));
  return eind < 0 ? w : w.slice(0, eind);
}
function zonderGeheim(r, ctx) {
  const regel = ZONDER_GEHEIM[r.doel];
  const gat = r.gat, wortel = ctx.wortel || WORTEL;
  if (!regel || !regel.opdracht.test(String(gat.opdracht || ''))) return null;
  if (regel.woord && !argvVan(gat.opdracht).includes(regel.woord)) return null;
  const waarde = (gat.env || {})[regel.naam];
  if (typeof waarde !== 'string' || !W.geheimIn(waarde) || stapZet(gat, ctx, [regel.naam])) return null;
  if (!noemtNaam(gat.opdracht, regel.naam) && !leestNamen(gat, wortel).has(regel.naam)) return null;
  return bronOntbreekt(regel, wortel) ? null : regel.waarom;
}

/* Wat een rij op zichzelf bewijst: klasse naar bewijs. Wat hij van een
   producent erft, hangt aan andere doelen en komt in deel(). */
function rijBewijs(r, ctx) {
  const gat = r.gat;
  const uit = new Map();
  /* Zet de stap voor de rij iets dat bepaalt wat er laadt, dan bewijst hij niets. */
  if (stapZet(gat, ctx, [])) return uit;
  if (gat.geheim) {
    const g = gebruiktWaarde(gat, ctx, geheimPast);
    const z = g && zonderGeheim(r, ctx);
    if (z) uit.set('geheim', 'de keten geeft een geheim mee, en ' + g + '; zonder kan hij het niet: ' + z);
  }
  const a = gebruiktWaarde(gat, ctx, andereRun((ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom)), false, true);
  if (a) uit.set('vorige-run', 'een invoer noemt een andere run, en ' + a);
  const p = platformVan(r, ctx);
  if (p) uit.set('platform', p);
  const regel = RESTLIJST[r.doel];
  const rest = regel ? restRij(gat, regel, ctx) : null;
  if (rest) uit.set(regel.klasse, rest);
  return uit;
}

/* DE ERFREGEL. Leest de rij alleen bestanden die alleen keten-eigen doelen in
   zijn job maken, en hebben die allemaal DEZELFDE klasse, dan erft de rij die
   klasse, met de producenten erbij. Verschillen hun klassen, dan erft hij niets
   (dicht falen: een gemengde herkomst is een besluit en geen afleiding).

   WIE HET PAD NOEMT, KAN HET MAKEN, EN DAT FAALT DICHT (tegenkeuring D3 ronde
   1). Hier stond een regex op de vorm van het pad, na een spatie, een `=` of
   een aanhalingsteken. Die zag `>pad`, `>>pad`, `1>pad`, `&>pad`,
   `"$PWD/pad"` en `${{ github.workspace }}/pad` niet: zo'n opdracht kan het
   bestand hier maken of overschrijven, en de lezer werd toch keten-eigen. En
   hij keek alleen naar de EERSTE stap die het pad maakte: een latere stap die
   het overschreef, telde niet.

   Nu telt de NAAM van het bestand, waar hij ook staat. Voor elk bestand dat de
   rij van een eerdere stap leest, moet elke stap van de job tot en met die van
   de lezer die de naam noemt (in een opdracht, in een heredoc, in zijn
   omgeving, in een `with` of een `uses`), hem alleen noemen in opdrachten die
   een rij zijn van een keten-eigen doel, of van de lezer zelf in zijn eigen
   stap. Ook de omgeving van de werkstroom en van de job mag hem niet noemen.
   Een `test -f pad` of een `rm pad` maakt het bewijs dus ook ongeldig: liever
   een doel te veel in alleenKeten dan een te weinig. Een stap zonder rij die
   het pad noemt, bewijst niets, en een pad dat geen stap noemt evenmin. Leest
   de rij meer bestanden, dan geldt dat voor elk ervan.

   EN WIE HET BESTAND MAAKT ZONDER HET TE NOEMEN, KAN HET OOK (tegenkeuring D3
   ronde 2). Een download of cache naar `.`, `tar -xf`, `cp -r map/. .`,
   `cp map/*.json .` of een script met een vast uitvoerpad maakt het bestand
   zonder zijn naam, en dan erfde de lezer toch. Zulke opdrachten zijn niet op
   te sommen, dus telt het omgekeerde: in de stappen van de job tot en met de
   opdracht van de lezer staat alleen wat het bestand aantoonbaar NIET maakt.
   Dat is een rij van een keten-eigen doel, de lezer zelf in zijn stap, een
   opdracht uit ONSCHULDIG (die schrijft niets dan zijn uitvoer en een
   letterlijke omleiding naar een gewoon bestand, zonder toekenning aan wat
   laadt), en voor de eerste producent een checkout van deze boom of een
   setup-node. Ook voor de producent telt het: zakt hij voor hij
   schrijft, dan staat er nog wat een eerdere stap maakte, en de triage draait
   juist dan. Een andere `uses`, een andere schil dan bash of sh, een opdracht
   met $( ), backticks, procesvervanging (`<( )`, `>( )`) of een expressie van
   de keten, of een omleiding naar een variabele of naar $GITHUB_ENV of
   $GITHUB_PATH (invoer van elke latere stap) bewijst niets (dicht falen). Dat
   geldt ook voor de rij van een keten-eigen producent en voor de opdracht van
   de lezer zelf: de schil voert die uitbreiding uit voor het programma start.
   Staat de opdracht van de lezer meer dan eens in zijn stap, dan telt alles
   tot de LAATSTE. Wat daarna in zijn stap staat, raakt niet wat hij las
   (tegenkeuring D3 ronde 2). */
const telIn = (tekst, naam) => String(tekst || '').split(naam).length - 1;
const ONSCHULDIG = new Set(['set', 'echo', 'printf', 'exit', 'test', '[', 'true', 'false', ':', 'cat', 'tee']);
const SLEUTELWOORD = /^(?:[{}!]|if|then|else|elif|fi|do|done|while|until)$/;
const OMLEIDING = /(?:\d|&)?>>?\|?\s*("[^"]*"|[^\s;&|<>]+)/g;
/* Alleen uitvoer van de stap: $GITHUB_ENV en $GITHUB_PATH zijn invoer van elke latere stap (BASH_ENV, NODE_OPTIONS, PATH). */
const KETENBESTAND = /^"?\$\{?GITHUB_(?:OUTPUT|STEP_SUMMARY)\}?"?$/;
/* Wat de schil uitvoert voor of naast het programma: $( ), backticks, procesvervanging, en een expressie die de keten erin zet. */
const UITBREIDING = /\$\(|`|\$\{\{|[<>]\(/;
/* WAT DE SCHIL LETTERLIJK LAAT, ZEGT DE SCHIL (tegenkeuring D3 ronde 3). Hier
   stond een kale regex op '...', die "..." en \' niet kent: een apostrof
   tussen dubbele aanhalingstekens of na een backslash paarde met een apostrof
   verderop, en een $( ) daartussen viel uit het zicht. Nu loopt een lezer de
   opdracht af zoals de schil: wat tussen enkele aanhalingstekens staat, wordt
   '', en een backslash (daarbuiten) voor $, `, ", ' of \ wordt met dat teken _.
   Voor elk ander teken blijft hij staan (naherstel 2, tegenkeuring): de schil
   haalt hem weg, en l\ijst.json noemt dan lijst.json zonder die naam; met de
   backslash erin is het woord geen gewoon bestand en geen onschuldig programma
   (dicht). Staat er aan het eind nog een aanhalingsteken open, dan null. Wat
   de lezer niet kent, faalt dicht in breidtUit: $'...' (daarin is \' een
   apostrof), een heredoc waarvan de schil de tekst uitbreidt (een begrenzer
   zonder aanhalingstekens; de tekst staat niet in de opdracht), en een
   expressie van de keten, die GitHub ook tussen enkele aanhalingstekens invult
   voor de schil hem leest. */
function schilTekst(opdracht) {
  const s = String(opdracht);
  let uit = '', q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q === "'") { if (c === "'") { q = null; uit += c; } continue; }
    if (c === '\\') { const n = s[i + 1]; uit += n === undefined || '$`"\'\\'.includes(n) ? '_' : c + n; i++; continue; }
    if (c === '"') q = q ? null : '"';
    else if (c === "'" && !q) q = "'";
    uit += c;
  }
  return q ? null : uit;
}
const HEREDOC_UIT = /(?<!<)<<(?!<)(?!-?\s*(?:''|"[A-Za-z_]\w*"))/;
/* EEN WAARDE ALS NAAM OF ALS SOM (naherstel 2, tegenkeuring, code). Bash voert
   ook een $( ) uit dat in de WAARDE van een variabele staat, als hij die
   waarde als naam of als som leest: ${!x}, ${x@P}, $[y], een index (${a[z]},
   a[z]=1) en een offset (${x:y}). En een som zet elke variabele die erin
   staat: y=RTG_LIVE_URL=1; (( y )). rekent() faalt daarom dicht op elke ${ die
   niet ${NAAM} is of ${NAAM} met -, +, ? (ook :-, :+, :?) en een woord zonder
   uitbreiding (dus ook niet := of =: na set -a zet dat wat laadt), op $[, ((,
   [[ en op een toekenning met een index. leestNaam() doet het voor printf -v
   en test -v of [ -v, en voor test of [ met een variabele die -v kan zijn: een
   variabele telt alleen direct na een letterlijk eenplaatsig teken (-n, -f,
   maar niet -v, -R, -a of -o) of naast een letterlijke vergelijking (=, -eq),
   want daar leest test hem als operand (test -n "$gevonden" in ci.yml).
   Ook een benoemde fd voor een omleiding (tegenkeuring aanval 3, code): in
   : {a[n]}>/dev/null rekent bash de index n uit en zet zo een naam die er niet
   staat, en {x}>/dev/null zet x op het nummer van de fd. */
const VEILIGE_ACCOLADE = /\$\{[A-Za-z_]\w*(?::?[-+?][^${}`\[\]\\]*)?\}/g;
const rekent = t => /\$\[|\(\(|\[\[|(?:^|[\s;&|(!])[A-Za-z_]\w*\[[^\]]*\]\+?=|\{[A-Za-z_]\w*(?:\[[^\]]*\])?\}[<>]/.test(t) ||
  t.replace(VEILIGE_ACCOLADE, '').includes('${');
const EENPLAATSIG = /^-[A-Za-z]$/, VERGELIJK = /^(?:=|==|!=|<|>|-(?:eq|ne|lt|le|gt|ge|nt|ot|ef))$/, ALS_NAAM = ['-v', '-R', '-a', '-o'];
const operand = (a, i) => (EENPLAATSIG.test(a[i - 1] || '') && !ALS_NAAM.includes(a[i - 1])) || VERGELIJK.test(a[i - 1] || '') || VERGELIJK.test(a[i + 1] || '');
function leestNaam(o) {
  const k = kopVan(o);
  if (k.woord === 'printf') return k.rest.some(x => /^-\w*v/.test(x));
  return (k.woord === 'test' || k.woord === '[') && k.rest.some((x, i, a) => x === '-v' || (x.includes('$') && !operand(a, i)));
}
function breidtUit(opdracht) {
  const t = schilTekst(opdracht);
  return t === null || /\$\{\{/.test(String(opdracht)) || /\$'/.test(t) || HEREDOC_UIT.test(t) || UITBREIDING.test(t) || rekent(t);
}
const VOOR_PRODUCENT = [[/^actions\/checkout@/, ['persist-credentials', 'fetch-depth', 'fetch-tags', 'show-progress', 'clean']], [/^actions\/setup-node@/, null]];
/* Een letterlijke omleiding die de naam noemt, ving de regel hierboven al.
   WAT LAADT, EN DE CODE ZELF (tegenkeuring D3 ronde 3). Hier telde elke
   toekenning als onschuldig, ook PATH=./nep:$PATH (de volgende `node` kan dan
   een nepprogramma zijn), en elke letterlijke omleiding, ook naar het script
   van de producent of de lezer zelf. Nu breekt een toekenning aan een
   variabele die bepaalt wat er laadt (LAAD) het bewijs, en maakt een
   omleiding of een tee alleen een gewoon bestand (gewoonBestand): de uitvoer
   van de stap, /dev/null, of een letterlijk relatief pad zonder .., buiten de
   code (CODE: scripts/, server/, test/, tooling/, node_modules/ en
   package.json), in een stap zonder eigen werkmap (daar valt elk pad onder). */
const CODE = /^(?:\.\/)*(?:(?:scripts|server|test|tooling|node_modules)(?:\/|$)|package(?:-lock)?\.json$)/;
const gewoonBestand = (w, werkmap) => KETENBESTAND.test(w) || /^\/dev\/(?:null|stdout|stderr)$/.test(w) ||
  (!werkmap && /^[\w./-]+$/.test(w) && !w.startsWith('/') && !w.split('/').includes('..') && !CODE.test(w));
function onschuldig(opdracht, werkmap) {
  if (breidtUit(opdracht) || leestNaam(opdracht)) return false;
  const t = schilTekst(opdracht);
  const rest = t.replace(/(?:\d|&)?>&\d+/g, ' ');
  if ([...rest.matchAll(OMLEIDING)].some(m => !gewoonBestand(m[1], werkmap))) return false;
  const woorden = rest.replace(OMLEIDING, ' ').trim().split(/\s+/).filter(Boolean);
  while (woorden.length && SLEUTELWOORD.test(woorden[0])) woorden.shift();
  for (let m; woorden.length && (m = TOEKENNING.exec(woorden[0])); woorden.shift()) if (LAAD.test(m[1])) return false;
  if (!woorden.length) return true;
  return ONSCHULDIG.has(woorden[0]) && (woorden[0] !== 'tee' || woorden.slice(1).every(w => w.startsWith('-') || gewoonBestand(w, werkmap)));
}
const schilVan = (s, job, ws) => s.shell || (((job.defaults || {}).run || {}).shell) || ((((ws && ws.doc && ws.doc.defaults) || {}).run || {}).shell);
const werkmapVan = (s, job, ws) => { const w = s['working-directory'] || (((job.defaults || {}).run || {})['working-directory']) ||
  ((((ws && ws.doc && ws.doc.defaults) || {}).run || {})['working-directory']); return w && !/^\.\/?$/.test(String(w)) ? String(w) : ''; };
const noemtIn = (waarde, naam) => waarde !== undefined && waarde !== null && JSON.stringify(waarde).includes(naam);
function producentVan(r, ctx, eigen, alle) {
  const gat = r.gat;
  const ws = (ctx.werkstromen || []).find(w => w.bestand === gat.werkstroom);
  const job = jobVan(gat, ctx.werkstromen);
  const stappen = stappenVan(job);
  const tot = stappen.findIndex(s => s.__regel === gat.regel);
  const paden = [...new Set((gat.producenten || []).map(p => p.pad))];
  if (tot < 0 || !paden.length || omgevingLaadt(stappen, tot, job, ws)) return null;
  const makers = new Set(), regels = new Set();
  for (const pad of paden) {
    const naam = path.posix.basename(pad);
    if (!naam || noemtIn(ws && ws.doc && ws.doc.env, naam) || noemtIn(job.env, naam)) return null;
    let gemaakt = false;
    for (const s of stappen.slice(0, tot + 1)) {
      if (noemtIn(s.env, naam) || noemtIn(s.with, naam) || noemtIn(s.uses, naam)) return null;
      const l = typeof s.run === 'string' ? schilLezing(s.run) : { os: [], tekst: '' };
      if (!l) return null;
      const run = l.tekst;
      if (!telIn(run, naam)) continue;
      const noemers = l.os.filter(o => o.includes(naam));
      /* Staat de naam ergens die geen opdracht is (een heredoc), dan noemt iets anders hem ook. */
      if (telIn(run, naam) > noemers.reduce((n, o) => n + telIn(o, naam), 0)) return null;
      for (const o of noemers) {
        const x = alle.find(y => y.gat.werkstroom === gat.werkstroom && y.gat.job === gat.job && y.gat.regel === s.__regel && y.gat.opdracht === o);
        if (x && s.__regel === gat.regel && x.doel === r.doel) continue;
        if (!x || !eigen.has(x.doel)) return null;
        makers.add(x.doel); regels.add(s.__regel); gemaakt = true;
      }
    }
    if (!gemaakt) return null;
  }
  const eerste = stappen.findIndex(s => regels.has(s.__regel));
  for (let i = 0; i <= tot; i++) {
    const s = stappen[i];
    if (s.uses !== undefined) {
      const v = i < eerste && VOOR_PRODUCENT.find(([re]) => re.test(String(s.uses)));
      if (!v || (v[1] && Object.keys(s.with || {}).some(k => !v[1].includes(k)))) return null;
      continue;
    }
    if (typeof s.run !== 'string') continue;
    if (!schilBekend(schilVan(s, job, ws))) return null;
    const l = schilLezing(s.run);
    if (!l) return null;
    const os = l.os;
    const eind = i === tot ? os.lastIndexOf(gat.opdracht) : os.length - 1;
    if (eind < 0 && i === tot) return null;
    for (const o of os.slice(0, eind + 1)) {
      const x = alle.find(y => y.gat.werkstroom === gat.werkstroom && y.gat.job === gat.job && y.gat.regel === s.__regel && y.gat.opdracht === o);
      if (x && !breidtUit(o) && (eigen.has(x.doel) || (i === tot && x.doel === r.doel && o === gat.opdracht))) continue;
      if (!onschuldig(o, werkmapVan(s, job, ws))) return null;
    }
  }
  const klassen = new Set([...makers].map(d => eigen.get(d)));
  if (klassen.size !== 1) return null;
  const klasse = [...klassen][0], producent = [...makers].sort();
  return { klasse, producent, bewijs: 'erft ' + klasse + ' van ' + producent.join(' en ') + ': leest ' + paden.join(' en ') + ', dat ' +
    gat.werkstroom + ':' + [...regels].join(', ') + ' maakt' };
}

/* DE SPLITSING. `doelen` zijn de mechanismen die hier niet draaien, elk met zijn
   rijen uit het plan (ook de weggevallen), en of de Slotsuite hem hier in een
   andere vorm draait. Geeft per doel de klasse met het bewijs per rij, of null
   met de reden waarom het lokaliseerbaar is. Een andere vorm in de Slotsuite
   staat bij een keten-eigen doel als `andereVorm`, en is zonder klasse de reden. */
const SLOTSUITE = 'de Slotsuite draait het doel hier, in een andere vorm dan de keten';
const ANDERE_VORM = 'de Slotsuite draait het doel hier in een andere vorm: een ander experiment (BEWIJSMACHINE.md par. 6a), ' +
  'dat de klasse uit de rijen van de keten niet weerspreekt; wat de keten meet, kan hier nog steeds niet';
function deel(doelen, ctx) {
  const c = Object.assign({ wortel: WORTEL, werkstromen: [], profiel: [] }, ctx || {});
  const uit = new Map();
  const kandidaat = [];
  for (const d of doelen) {
    const rijen = d.rijen || [];
    const hier = rijen.find(r => HIER.includes(r.stand));
    if (d.lokaal || hier) uit.set(d.doel, { klasse: null, waarom: hier ? plek(hier.gat) + ' draait hier' : 'het doel draait hier' });
    else if (!rijen.length) uit.set(d.doel, { klasse: null, waarom: d.slotsuite ? SLOTSUITE : 'geen rij in de keten om een klasse uit te bewijzen' });
    else {
      uit.set(d.doel, null); // de volgorde van de doelen blijft die van de invoer
      kandidaat.push({ doel: d.doel, slotsuite: !!d.slotsuite, rijen: rijen.map(r => ({ r, bewijs: rijBewijs(r, c) })) });
    }
  }
  const alle = kandidaat.flatMap(k => k.rijen.map(x => x.r));
  const eigen = new Map();
  const heeft = (x, kl) => x.bewijs.has(kl) || (x.erf && x.erf.klasse === kl);
  const gemeen = k => Object.keys(KLASSEN).find(kl => k.rijen.every(x => heeft(x, kl)));
  /* Tot een vast punt: een doel komt erbij als zijn rijen het bewijzen, ook via
     een producent die net keten-eigen werd. Er gaat nooit iets af, en een
     klasse die een rij erft, verandert niet meer (al zijn producenten waren
     toen al keten-eigen), dus de lus stopt; een kring zonder ander bewijs komt
     er nooit in. */
  for (let veranderd = true; veranderd;) {
    veranderd = false;
    for (const k of kandidaat) {
      if (eigen.has(k.doel)) continue;
      for (const x of k.rijen) if (!x.erf) x.erf = producentVan(x.r, c, eigen, alle);
      const kl = gemeen(k);
      if (kl) { eigen.set(k.doel, kl); veranderd = true; }
    }
  }
  for (const k of kandidaat) {
    const kl = eigen.get(k.doel);
    if (kl) {
      const regel = RESTLIJST[k.doel];
      /* Een rij die zijn klasse zelf bewijst, draagt dat bewijs; een rij die hem
         erft, noemt zijn producenten, en het doel noemt ze allemaal. */
      const rijen = [...new Map(k.rijen.map(x => [plek(x.r.gat) + ' ' + x.r.gat.opdracht, x.bewijs.has(kl)
        ? { rij: plek(x.r.gat), opdracht: x.r.gat.opdracht, bewijs: x.bewijs.get(kl) }
        : { rij: plek(x.r.gat), opdracht: x.r.gat.opdracht, bewijs: x.erf.bewijs, producent: x.erf.producent }])).values()];
      const producent = [...new Set(rijen.flatMap(x => x.producent || []))].sort();
      uit.set(k.doel, Object.assign({ klasse: kl }, regel && regel.klasse === kl ? { waarom: regel.waarom } : {},
        producent.length ? { producent } : {}, k.slotsuite ? { andereVorm: ANDERE_VORM } : {}, { rijen }));
      continue;
    }
    if (k.slotsuite) { uit.set(k.doel, { klasse: null, waarom: SLOTSUITE }); continue; }
    /* De reden noemt bij voorkeur een rij die hier niet draait om iets wat
       lokaal te maken is; een rij met een geheim dat hij niet zichtbaar leest,
       pas als er geen andere is. */
    /* Een weggevallen tweeling draagt geen oordeel van het plan: dan zijn eigen. */
    const soortVan = x => x.r.stand === 'voorziening' ? 'voorziening' : x.r.soortReden || (x.r.oordeel || W.oordeel(x.r.gat)).soortReden || x.r.stand;
    const los = k.rijen.filter(x => !x.bewijs.size && !x.erf).sort((a, b) => (a.r.gat.geheim ? 1 : 0) - (b.r.gat.geheim ? 1 : 0))[0];
    const gebruikt = los && los.r.gat.geheim ? gebruiktWaarde(los.r.gat, c, geheimPast, true) : null;
    const mac = los ? macVan(los.r.gat, c) : null;
    uit.set(k.doel, { klasse: null, waarom: !los ? 'de rijen bewijzen elk een klasse, maar niet dezelfde'
      : gebruikt ? plek(los.r.gat) + ' krijgt een geheim en ' + gebruikt + ', maar dat hij zonder dat geheim niet kan wat de rij vraagt, ' +
          'bewijst geen anker in de code (ZONDER_GEHEIM): lokaliseerbaar'
        : mac ? plek(los.r.gat) + ' draait op runs-on ' + mac + ', maar dat het script zonder macOS niet kan wat de rij vraagt, ' +
          'bewijst geen anker in de code (ZONDER_MACOS): lokaliseerbaar'
        : los.r.gat.geheim ? plek(los.r.gat) + ' krijgt een geheim, maar de opdracht en de code die hij laadt lezen het niet zichtbaar: geen bewijs'
          : plek(los.r.gat) + ' bewijst geen klasse (' + soortVan(los) + '): lokaliseerbaar' });
  }
  return uit;
}

module.exports = { schilLezing, KLASSEN, RESTLIJST, ZONDER_GEHEIM, ZONDER_MACOS, deel, rijBewijs, bronOntbreekt };
