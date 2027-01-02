#!/usr/bin/env node
/* =====================================================================   DE MUTATIEMOTOR -- kan deze toets eigenlijk zakken?

   LAT.md regel 9: meet per toetsbestand of het op een aangebrachte fout zakt.

   TWEE SOORTEN TOETS, TWEE SOORTEN MUTATIE, en dat onderscheid is de hele opzet.

   A. DE PURE TOETSEN (145 van de 544). Die laden een module rechtstreeks
      (`require('../server/kern/pdf')`) en hebben geen server nodig. Voor elk
      zo'n bestand pakken we de module die hij laadt, brengen er EEN mechanische
      verandering in aan, en draaien alleen die toets. Zakt hij: bewezen
      gevoelig. Blijft hij groen na alle operatoren: dan toetst hij het gedrag
      van die module niet, of niet op een plek die deze operatoren raken.
      Snel: geen server, seconden per bestand. Van de 145 laden er 134 een module
      die te muteren is; de andere elf zeggen dat ook in de uitslag.

   B. DE SERVERTOETSEN (399). Die starten een echte server en praten over HTTP.
      Daar is de mutatie de LIEGPOORT die er al staat (server/opzet/liegpoort.js):
      met RTG_LIEG=/api/ geeft elk endpoint een geldig maar leeg antwoord. Een
      toets die dan groen blijft, kijkt nergens naar de inhoud van een antwoord.

      DIT DEEL DUURT UREN, en dat is geen ontwerpfout maar de prijs: elke
      servertoets moet twee keer draaien (een keer eerlijk om vast te stellen dat
      hij groen IS, een keer liegend) en elke ronde start een echte server. Daarom
      houdt de motor zijn voortgang buiten de repo bij (zie VOORTGANG) en slaat
      hij over wat al gemeten is. Afbreken kost niets; --opnieuw doet alles over.

   WAT DEZE MOTOR NIET BEWEERT, en dit hoort er eerlijk bij:

   - Een toets die zakt is BEWEZEN gevoelig, niet bewezen GOED. Hij kan op de
     verkeerde reden zakken en nog steeds een slechte assertie hebben.
   - Een toets die groen blijft is niet bewezen waardeloos. De operatoren hier
     zijn mechanisch; er zijn fouten die ze niet maken.
   - Bij de servertoetsen telt ook een toets die tijdens zijn VOORBEREIDING
     omvalt (inloggen lukt niet meer als /api/auth/ liegt). Dat is echte
     afhankelijkheid van echt gedrag, dus het telt -- maar het is een zwakker
     bewijs dan een assertie die precies op de inhoud viel.
   - Een module die niets teruggeeft (alleen in de database schrijft) kan onder
     al deze mutaties terecht groen blijven.

   - Een bestand dat zichzelf HELEMAAL overslaat (chaos.pg.test.js zonder
     Postgres) meldt ook met een mutatie in de bron netjes "0 gezakt". Dat heet
     hier "slaat zichzelf over" en niet "overleefd": de motor beschuldigt geen
     toets van iets wat hij niet gedaan heeft -- hij heeft niets gedaan.

   Uitslag in MUTATIES.json; BEWIJS.md leest die en zet er per toets de gemeten
   stand in plaats van een woord uit commentaar.

   Draai:  node scripts/mutatie.js               (alles -- lang)
           node scripts/mutatie.js --puur        (alleen A)
           node scripts/mutatie.js --server      (alleen B)
           node scripts/mutatie.js --opruimen    (zet een blijven staan mutatie terug)
           node scripts/mutatie.js test/pdf.test.js   (een bestand)
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const WORTEL = path.join(__dirname, '..');
const TEST = path.join(WORTEL, 'test');
/* Wanneer gemeten en waartegen; zonder stempel is een register niet na te
   lopen (scripts/lib/stempel.js). */
const { stempel } = require('./lib/stempel');
const UITSLAG = path.join(WORTEL, 'MUTATIES.json');
/* DE VOORTGANG STAAT BUITEN DE REPO, en dat is geen detail.

   Een ronde duurt uren. Schrijft de motor na elk bestand in MUTATIES.json, dan
   staat de werkboom die hele tijd open EN loopt BEWIJS.md continu achter -- dus
   staat keuringsregel 41 uren rood om iets wat gewoon nog bezig is. Dat leert
   iedereen om die regel weg te kijken, en dan is hij niets meer waard.

   Dus: na elk bestand naar server/data/ (staat in .gitignore, dus geen open
   werkboom), en pas aan het EINDE van een fase naar MUTATIES.json. Afbreken kost
   je nog steeds niets -- bij de volgende start wordt de voortgang uit de datamap
   erbij gelezen. */
const VOORTGANG = path.join(WORTEL, 'server', 'data', 'mutatie-voortgang.json');

/* TOETSEN DIE ZELF BESTANDEN VERANDEREN GAAN HIER NIET DOOR, en die uitzondering
   komt uit een botsing die ik heb zien gebeuren.

   test/meterijk.test.js muteert met opzet echte bestanden om te bewijzen dat een
   meter uitslaat -- daarvoor bestaat hij. Een van die ijkingen schrijft in
   MUTATIES.json, precies het bestand dat DEZE motor bijhoudt. De motor liet die
   toets negen keer draaien met een mutatie in de bron; elke ronde maakte een
   tijdelijk ijkbestand in test/ aan en weer weg, en bij een afbreking bleef dat
   staan. Twee schrijvers op een bestand, en een uitslag die van de timing afhangt.

   Erger nog: het is een meting zonder betekenis. Deze motor vraagt "zakt deze
   toets als de bron verandert", en meterijk.test.js DOET dat zelf al -- met een
   proef per meter en een reden waar dat niet kan (regel 35 van scripts/check.js
   bewaakt dat). Diezelfde vraag er nog een keer omheen bouwen levert geen bewijs
   op, alleen twee processen die in hetzelfde bestand schrijven.

   Ze staan hier MET reden en niet stilzwijgend overgeslagen: BEWIJS.md meldt ze
   als 'muteert zelf' en niet als gemeten. */
const NIET_MUTEREN = new Map([
  ['meterijk.test.js', 'muteert zelf echte bestanden (waaronder MUTATIES.json) om meters te ijken'],
  ['mutatiewacht.test.js', 'toetst de opruimwacht van deze motor; die twee om elkaar heen draaien zegt niets'],
  /* Zelfde klasse, erbij op 3 september 2026 (TAKEN.md 4.53): deze toets gaat
     over de telling van DEZE motor en laadt hem dus. De motor die zijn eigen
     bron muteert terwijl hij draait, meet niet de toets maar zichzelf halverwege
     een schrijfactie -- de eerste ronde kwam er dan ook uit als 'al rood'.
     Met de hand nagetrokken op de twee foutklassen die hij bewaakt: de grens een
     stap verschuiven (< naar <=) laat toets 1 zakken, en een ontbrekende
     `dekking` als beproefd lezen laat toets 3 zakken. Tweemaal raak. */
  ['mutatiedekking.test.js', 'gaat over de telling van deze motor zelf en laadt hem; de motor zijn eigen bron laten muteren terwijl hij draait meet zichzelf en niet de toets. Met de hand raak: de grens van < naar <= laat toets 1 zakken, en een ontbrekende dekking als beproefd lezen laat toets 3 zakken']
]);

/* DE OPERATOREN. Mechanisch, klein, en elk met een reden waarom hij ECHT gedrag
   verandert in plaats van alleen tekst. Ze worden een voor een geprobeerd tot de
   toets zakt; dat is genoeg, want de vraag is "kan hij zakken" en niet "hoe vaak".

   Elke operator werkt op de bron ZONDER commentaar en tekenreeksen mee te
   rekenen, want een verandering in een uitlegregel bewijst niets. */
const OPERATOREN = [
  ...require('./lib/mutatie-html').OPERATOREN_HTML,
  // Bestemmingen en publieke browser-API's zijn ook gedrag. Een ontbrekende
  // route of export is een echte regressie, ook als geen conditie verandert.
  { naam: 'browser-export-weg', zoek: /\b((?:window|w)\.RTG\w+\s*=\s*)(?!=)/, zet: '$1undefined && ' },
  { naam: 'voorwaarde-omkeren', zoek: /\bif\s*\(\s*!(?!=)/, zet: 'if (' },
  { naam: 'optie-uit', zoek: /:\s*true\b/, zet: ': false' },
  // Een relatieve API-aanroep is net zo goed een bestemming als /api/....
  // Alleen het eerste letterlijke argument verandert, niet de API zelf.
  {
    naam: 'api-actie-weg',
    vind: bron => {
      let tokens; try { tokens = require('./ast/lexer').lex(bron); } catch (e) { return []; }
      return tokens.filter((t, i) => t.type === 'string' && tokens[i - 1]?.value === '(' && tokens[i - 2]?.value === 'api')
        .map(t => ({ start: t.start, eind: t.end }));
    },
    maak: tekst => tekst[0] + '__rtg_mutatie__' + tekst.at(-1)
  },
  {
    naam: 'route-doel-weg',
    vind: bron => {
      let tokens; try { tokens = require('./ast/lexer').lex(bron); } catch (e) { return []; }
      return tokens.filter(t => t.type === 'string' && /^['"]\/(?:api|apps)\//.test(t.value))
        .map(t => ({ start: t.start, eind: t.end }));
    },
    maak: tekst => tekst[0] + '/__rtg_mutatie__' + tekst.at(-1)
  },
  { naam: 'true->false', zoek: /\breturn true\b/, zet: 'return false' },
  { naam: 'false->true', zoek: /\breturn false\b/, zet: 'return true' },
  { naam: '===->!==', zoek: /===/, zet: '!==' },
  { naam: '!==->===', zoek: /!==/, zet: '===' },
  { naam: '>=->>', zoek: />=/, zet: '>' },
  { naam: '<=-><', zoek: /<=/, zet: '<' },
  { naam: '&&->||', zoek: /&&/, zet: '||' },
  { naam: '+->-', zoek: /(\w) \+ (\w)/, zet: '$1 - $2' },
  /* De spiegel van +->-. Zonder hem was elke bewering over een AFTREK
     onraakbaar: de resolutie-correctie in server/meting-lus.js (n/1e6 - 10)
     kon niet omgedraaid worden, en test/eventloop.test.js heette 'overleefd'
     terwijl zijn kernassertie die aftrek juist vastspijkert. */
  { naam: '-->+', zoek: /(\w) - (\w)/, zet: '$1 + $2' },
  { naam: 'return-weg', zoek: /\breturn ([a-zA-Z_$][\w$.]*);/, zet: 'return undefined;' },
  /* EEN GETAL IS OOK GEDRAG. Plafonds, drempels, tijden en indexen staan hier
     overal, en geen van de operatoren hierboven raakt er een: ze kijken naar
     tekens, niet naar waarden. Daardoor kreeg een toets over een GRENS soms maar
     een of twee schoten -- test/txkap.test.js gaat over de vraag wat er gebeurt
     bij de 50.001e boeking, en dat is een getal.

     Eentje erbij is de kleinste stap die de betekenis echt verandert: een
     plafond van vijf wordt zes, een index van nul wordt een, een wachttijd van
     tien seconden wordt elf. Wie daarop leunt, merkt het; wie niet, niet -- en
     dat is precies wat een operator hoort te scheiden. Een getal in een
     tekenreeks of in commentaar blijft buiten schot via het masker hieronder. */
  { naam: 'getal+1', zoek: /\b(\d+)\b/, zet: (m, n) => String(Number(n) + 1) },
  /* EEN REGEX IS OOK GEDRAG, en geen van de negen operatoren hierboven raakt er
     een. Zie ./lib/regexmutatie.js voor wat hij doet en waarom -- en voor de
     toets die hem vasthoudt. Waar hij mag toeslaan wordt niet gegokt: een
     schuine streep is soms een deling en soms een regex, en een verkeerde gok
     levert onzin-code op die de toets om de verkeerde reden laat zakken. De
     lexer van de eigen AST-scanner wijst regex-tokens exact aan. */
  {
    naam: 'regex-alternatief-weg',
    vind: (bron) => {
      let tokens; try { tokens = require('./ast/lexer').lex(bron); } catch (e) { return []; }
      return tokens.filter(t => t.type === 'regex').map(t => ({ start: t.start, eind: t.end }));
    },
    maak: (tekst) => require('./lib/regexmutatie').laatsteAlternatiefWeg(tekst)
  }
];
/* Waar mag een operator toeslaan? Niet in commentaar en niet in een tekenreeks:
   daar verandert hij niets aan het gedrag, en dan meet de proef of de toets
   tekst leest. We bouwen een masker van de bron en muteren alleen op posities
   die daarin "code" zijn. */
function codemasker(bron) {
  const masker = new Array(bron.length).fill(true);
  let i = 0;
  const uit = (a, b) => { for (let k = a; k < b && k < masker.length; k++) masker[k] = false; };
  while (i < bron.length) {
    const twee = bron.slice(i, i + 2);
    if (twee === '/*') { const e = bron.indexOf('*/', i + 2); const z = e < 0 ? bron.length : e + 2; uit(i, z); i = z; continue; }
    if (twee === '//') { const e = bron.indexOf('\n', i); const z = e < 0 ? bron.length : e; uit(i, z); i = z; continue; }
    const c = bron[i];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < bron.length && bron[j] !== c) { if (bron[j] === '\\') j++; j++; }
      uit(i, j + 1); i = j + 1; continue;
    }
    /* EN EEN REGEXLITERAL, want die kan een aanhalingsteken bevatten.

       Zonder dit las de masker de apostrof in `/url\\(\\s*(['"]?)...\\)/i` als het
       begin van een tekenreeks, en gold alles tot het VOLGENDE aanhalingsteken
       als tekst. In server/middleware/stijlafsplitsing.js sloeg dat 1796 tekens
       echte code over -- de hele magVerhuizen(), met zijn return true en return
       false. De motor meldde dan "geen bruikbare mutatie", en dat leest als
       "hier valt niets te meten" terwijl het "ik kon de code niet zien" was.
       Over server/ gemeten: 5 modules, 13 mutatieplekken onzichtbaar, waaronder
       functies/toegang.js.

       WANNEER IS EEN / EEN REGEX EN WANNEER EEN DEELSTREEP. Daar bestaat geen
       waterdichte regel zonder een echte ontleder, maar wel een die het in
       gewone code altijd goed heeft: een regex kan alleen staan waar een
       WAARDE wordt verwacht. Dus kijken we naar het laatste betekenisvolle
       teken ervoor. Is dat een operator, een haakje-open, een komma of het eind
       van een sleutelwoord als return, dan begint hier een waarde en dus een
       regex. Is het een naam, een cijfer of een haakje-dicht, dan stond er iets
       waar je door KUNT delen. Bij twijfel doen we niets -- dan blijft het
       gedrag zoals het was. */
    if (c === '/') {
      let k = i - 1;
      while (k >= 0 && /\s/.test(bron[k])) k--;
      const vorige = k >= 0 ? bron[k] : '';
      const woord = /[A-Za-z_$]/.test(vorige) ? (bron.slice(0, k + 1).match(/[A-Za-z_$][A-Za-z0-9_$]*$/) || [''])[0] : '';
      const WAARDEWOORD = /^(return|typeof|instanceof|case|in|of|new|delete|void|do|else|yield|await)$/;
      const waardePlek = vorige === '' || '(,=:[!&|?{};+-*%~^<>'.includes(vorige) || WAARDEWOORD.test(woord);
      if (waardePlek) {
        let j = i + 1, inKlasse = false, gesloten = false;
        while (j < bron.length) {
          const t = bron[j];
          if (t === '\\') { j += 2; continue; }
          if (t === '\n') break;                 // een regex loopt nooit over een regeleinde
          if (inKlasse) { if (t === ']') inKlasse = false; j++; continue; }
          if (t === '[') { inKlasse = true; j++; continue; }
          if (t === '/') { gesloten = true; break; }
          j++;
        }
        if (gesloten) {
          let e = j + 1;
          while (e < bron.length && /[gimsuyd]/.test(bron[e])) e++;
          uit(i, e); i = e; continue;
        }
      }
    }
    i++;
  }
  /* EN DE PROGRAMMAWACHT, want die bepaalt of een bestand een PROGRAMMA of een
     BIBLIOTHEEK is -- en geen toets gaat daarover. Op 25 september 2026 draaide
     `===->!==` de wacht om in scripts/margeschaal.js (`if (require.main ===
     module) process.exit(main())`). De `require` in test/margeschaal.test.js
     startte daarna het omzetprogramma, en dat herschreef de marges van 144
     bestanden in public/. De motor zette zijn eigen mutatie netjes terug, maar niet
     wat het gemuteerde programma elders schreef -- en elke toets die daarna werd
     gemeten, las een veranderde boom. Een uitslag zei hier dus niets over de toets
     en veel over de schade. Beide vormen (196 keer `===`, 58 keer `!==`) vallen
     daarom buiten schot; wat er TOCH buiten het gemuteerde bestand verandert,
     vangt bijwerkingVan() hieronder. */
  const WACHT = /require\.main\s*[!=]==?\s*module|module\s*[!=]==?\s*require\.main/g;
  for (let m; (m = WACHT.exec(bron));) uit(m.index, m.index + m[0].length);
  return masker;
}

/* Een operator toepassen op de n-DE plek die in code staat (n vanaf 0). Geeft de
   nieuwe bron terug, of null als die plek niet bestaat.

   WAAROM ER EEN INDEX IN ZIT, en dat is een correctie op de eerste versie. Die
   muteerde alleen de EERSTE plek per operator. Uitkomst: `anthropic.test.js`
   heette "overleefd" terwijl `ai-cache.test.js` diezelfde module
   (server/anthropic.js) met `===->!==` prima liet omvallen -- mijn negen schoten
   hadden alleen geen code geraakt die die ene toets aanroept. "Overleefd" betekende
   toen deels "de motor mikte mis", en dat is een uitslag die de verkeerde partij
   de schuld geeft. Nu gaat de motor bij een overlever DIEPER: meer plekken per
   operator. Zie proefPuur. */
function muteer(bron, op, index) {
  /* Een operator met `vind` wijst zijn eigen plekken aan (zie
     regex-alternatief-weg): daar is een tekstpatroon niet genoeg om te weten of
     iets code is. De rest werkt op het masker hieronder. */
  if (op.vind) {
    const plekken = op.vind(bron);
    let n = 0;
    for (const p of plekken) {
      const nieuw = op.maak(bron.slice(p.start, p.eind));
      if (nieuw === null) continue;
      if (n++ < (index || 0)) continue;
      return bron.slice(0, p.start) + nieuw + bron.slice(p.eind);
    }
    return null;
  }
  const masker = codemasker(bron);
  const re = new RegExp(op.zoek.source, 'g');
  let m, n = 0;
  while ((m = re.exec(bron))) {
    if (!masker[m.index]) continue;
    if (n++ < (index || 0)) continue;
    /* `zet` mag ook een functie zijn (zie getal+1): dan rekent hij de nieuwe
       tekst uit in plaats van hem te plakken. String.replace kent beide vormen. */
    const vervanging = m[0].replace(new RegExp(op.zoek.source), op.zet);
    return bron.slice(0, m.index) + vervanging + bron.slice(m.index + m[0].length);
  }
  return null;
}

/* DE OPRUIMWACHT, en die komt uit een echte breuk. Een `finally` zet de bron
   netjes terug bij een normale afloop, maar NIET als het proces wordt afgebroken:
   ik heb de motor met een kill gestopt terwijl hij `server/lokaal-tls.js`
   gemuteerd had staan, en die mutatie (`return true` -> `false` in het
   CA-certificaat-loket) bleef in de werkboom achter. Een uur later had die
   ongemerkt in een commit kunnen zitten.

   Dus houdt de motor bij wat er OP DIT MOMENT gemuteerd is, en zet hij dat terug
   bij SIGINT, SIGTERM, SIGHUP en een onverwachte uitzondering. Regel 36 van
   scripts/check.js vangt zo'n restant in een COMMIT; deze wacht voorkomt dat hij
   er ooit komt.

   WAT DE WACHT NIET DEKT, en dat is geen slordigheid maar een grens van het
   besturingssysteem: SIGKILL (kill -9) is niet te vangen. Nagemeten en het klopt:
   een kill -9 midden in de ronde liet het tijdelijke ijkbestand in test/ staan dat
   meterijk.test.js aanmaakt -- de toets die de motor op dat moment draaide. (De
   naam staat hier opgeknipt in NIET_MUTEREN en niet voluit: regel 36 van
   scripts/check.js zoekt hem in de inhoud van een commit, en dan klaagt hij over
   deze uitleg.)
   Wie de motor met -9 afbreekt, hoort daarna `git status` te lezen. Regel 36 is
   het net eronder.

   EN EEN GEVOLG WAAR JE OP MOET REKENEN: zolang de motor draait, staat er ALTIJD
   een bronbestand gemuteerd in de werkboom. Dat is geen vervuiling maar het werk
   zelf. Een mutatieronde en "de werkboom moet schoon zijn" gaan dus niet samen;
   committen doe je tussen de fases, niet tijdens. */
const open = new Map();                  // pad -> originele inhoud
const SPOOR = path.join(WORTEL, 'server', 'data', 'mutatie-open.json');

/* WAAROM ER EEN SPOOR OP SCHIJF STAAT, en niet alleen een lijst in het geheugen.

   De eerste versie vertrouwde op signaalhandlers, en die zijn hier grotendeels
   NUTTELOOS: deze motor draait zijn toetsen met spawnSync, en dat blokkeert de
   event-loop. Node levert een signaal pas af tussen twee loop-slagen, dus een
   SIGTERM tijdens een proef -- precies wanneer er een mutatie openstaat -- doet
   niets. Nagemeten: de motor bleef staan met server/redis.js gemuteerd en
   reageerde op geen enkele SIGTERM; alleen kill -9 hielp, en dan is er niets
   opgeruimd. Dat de wacht eerder WEL werkte op server/lokaal-tls.js was geluk:
   die kill landde tussen twee spawnSync-aanroepen.

   Dus staat er nu vóór elke mutatie een spoor op schijf met het pad en de
   originele inhoud, buiten de repo. Elke volgende start ruimt dat eerst op. Dat
   werkt ook na kill -9, na een stroomstoring en na een crash in een kindproces --
   gevallen waarin geen enkele handler nog aan de bak komt. De handlers blijven
   staan voor het geval de motor wel idle is, maar ze zijn niet meer de dekking. */
function schrijfSpoor() {
  try {
    /* Niets open = GEEN bestand, en niet een bestand met een lege lijst erin. Dat
       is geen kosmetiek: "er ligt een spoor" moet hetzelfde betekenen als "er staat
       iets gemuteerd", anders moet elke lezer eerst de inhoud interpreteren en gaat
       dat op een dag mis. */
    if (!open.size) { try { fs.unlinkSync(SPOOR); } catch (e) { /* was er niet */ } return; }
    fs.mkdirSync(path.dirname(SPOOR), { recursive: true });
    fs.writeFileSync(SPOOR, JSON.stringify([...open.entries()].map(([p, b]) => ({ pad: p, bron: b }))));
  } catch (e) { /* dan valt de opruiming terug op git status, en dat zeggen we ook */ }
}
function zetTerug() {
  for (const [p, bron] of open) { try { fs.writeFileSync(p, bron); } catch (e) { /* niets meer aan te doen */ } }
  open.clear();
  try { fs.unlinkSync(SPOOR); } catch (e) { /* was er niet */ }
}
/* DE ENIGE PLEK DIE EEN MUTATIE OP SCHIJF ZET. Aanmelden, spoor schrijven,
   muteren, en in een finally alles terugdraaien -- alle vier bij elkaar, want
   losgeknipt vergeet een lus er een van.

   Waarom dit een eigen functie is en niet drie regels in de lus: mijn eerste
   toets op het spoor kon niet zakken. Hij riep schrijfSpoor() zelf aan, dus toen
   ik die aanroep UIT de lus van de motor haalde bleef de toets groen -- hij
   bewees dat de twee helften samenwerken en niet dat de motor ze gebruikt. Met
   een enkele functie is er iets om te toetsen dat WEL omvalt als de bedrading
   weg is (test/mutatiewacht.test.js). */
function metMutatie(pad, nieuweBron, doe) {
  const origineel = fs.readFileSync(pad, 'utf8');
  try {
    open.set(pad, origineel);
    schrijfSpoor();
    fs.writeFileSync(pad, nieuweBron);
    return doe();
  } finally {
    fs.writeFileSync(pad, origineel);
    open.delete(pad);
    schrijfSpoor();
  }
}

/* Opruimen wat een eerdere ronde heeft laten staan. Geeft terug wat er is
   teruggezet, zodat de motor dat HARDOP kan zeggen: een stille opruiming laat
   niemand weten dat er iets was blijven liggen. */
function ruimEerderOp() {
  let lijst;
  try { lijst = JSON.parse(fs.readFileSync(SPOOR, 'utf8')); } catch (e) { return []; }
  const terug = [];
  for (const { pad, bron } of lijst || []) {
    try {
      if (fs.readFileSync(pad, 'utf8') !== bron) { fs.writeFileSync(pad, bron); terug.push(pad); }
    } catch (e) { /* bestand is weg: dan valt er niets terug te zetten */ }
  }
  try { fs.unlinkSync(SPOOR); } catch (e) {}
  return terug;
}
for (const sein of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sein, () => { zetTerug(); process.exit(130); });
}
process.on('uncaughtException', (e) => { zetTerug(); console.error(e); process.exit(1); });
process.on('exit', zetTerug);

/* TWEE VERSCHILLENDE WACHTTIJDEN, en het verschil komt uit een vastloper.

   test/redis.test.js sluit onder een mutatie in server/redis.js niet meer af: de
   toets houdt een handle open die bij het gewijzigde gedrag nooit wordt
   opgeruimd, dus blijft node hangen. De motor zat daardoor twintig minuten stil
   in spawnSync -- ik dacht dat hij niets deed, maar hij stond te wachten.

   De NULMETING mag lang duren (vier minuten): een echte toets kan traag zijn en
   die uitslag is de voorwaarde voor al het andere. Een MUTATIERONDE begint bij
   anderhalve minuut; bronmutaties nemen een langere gemeten nulproef mee in
   hun begrensde budget. Zo krijgt een snelle toets geen vier minuten voor
   elke vastloper en wordt een langzame groene keten niet bij voorbaat afgebroken. */
const WACHT_NUL = 240000;
const WACHT_MUTATIE = 90000;

/* Een geldige nulproef kan langer dan 90 seconden duren. De mutant mag niet
   al daardoor stranden: gebruik de gemeten duur met marge, maximaal dezelfde
   vier minuten als de nulproef. Een time-out blijft onvolledig bewijs. */
function wachtVoorMutatie(nul) {
  const ms = Date.parse(nul.klaarOp) - Date.parse(nul.gestartOp);
  return Number.isFinite(ms) && ms > 0
    ? Math.min(WACHT_NUL, Math.max(WACHT_MUTATIE, Math.ceil(ms * 1.5) + 5000))
    : WACHT_MUTATIE;
}

/* `forceer` zet --test-force-exit erbij: de draaier stopt zodra de toetsen klaar
   zijn, ook als er nog een handle openstaat. Alleen gebruikt om NA een time-out te
   achterhalen wat de asserties zeiden -- zie tijdoutMaarMeetbaar(). */
/* WAT ER BUITEN HET GEMUTEERDE BESTAND IN DE BRON VERANDERT.

   De motor zet zijn eigen mutatie altijd terug (metMutatie), maar een gemuteerd
   programma kan ELDERS schrijven -- zie de programmawacht in codemasker(). Dat is
   niet alleen schade aan de werkboom: elke toets die daarna gemeten wordt, leest
   een andere bron dan die op de stempel staat, en zijn uitslag gaat dan over
   iets anders dan wat er in MUTATIES.json komt te staan.

   Dus neemt de motor voor elke gemuteerde toets een beeld van de werkboom
   (gevolgde EN nieuwe bestanden, zonder wat git negeert, zoals server/data/), en
   kijkt hij na de run wat er anders is. Is er iets anders, dan:
     - zet hij het terug: een bestand dat al gewijzigd was krijgt zijn inhoud van
       voor de run, een schoon bestand komt uit git, en een nieuw bestand gaat weg;
     - is de uitslag `bijwerking`, en die telt als NIET gemeten (norm.js en
       bewijs.js kennen hem niet als gezakt of overleefd). Een zakker met
       bijwerking bewijst niet dat de toets gevoelig is: hij kan zijn gezakt op de
       schade in plaats van op de mutatie. */
function bronStand(uitgezonderd, wortel = WORTEL) {
  const r = spawnSync('git', ['status', '--porcelain', '-z', '--untracked-files=all'],
    { cwd: wortel, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('git status faalde; zonder beeld van de werkboom meet de motor niet (' + String(r.stderr || '').trim() + ')');
  const stand = new Map();
  for (const regel of String(r.stdout).split('\0').filter(Boolean)) {
    const rel = regel.slice(3);
    if (!rel || path.join(wortel, rel) === uitgezonderd) continue;
    let inhoud = null;
    try { inhoud = fs.readFileSync(path.join(wortel, rel)); } catch (e) { /* verwijderd: inhoud blijft null */ }
    stand.set(rel, inhoud);
  }
  return stand;
}
function bijwerkingVan(voor, na) {
  const gelijk = (a, b) => (a === null || b === null ? a === b : a.equals(b));
  const paden = [];
  for (const [rel, inhoud] of na) if (!voor.has(rel) || !gelijk(voor.get(rel), inhoud)) paden.push(rel);
  for (const rel of voor.keys()) if (!na.has(rel)) paden.push(rel);   // was gewijzigd, is nu weer als in git
  return paden;
}
function herstelBron(voor, paden, wortel = WORTEL) {
  for (const rel of paden) {
    const abs = path.join(wortel, rel);
    if (voor.has(rel)) {
      const v = voor.get(rel);
      if (v === null) { try { fs.rmSync(abs, { force: true }); } catch (e) { /* stond er al niet */ } }
      else fs.writeFileSync(abs, v);
      continue;
    }
    const r = spawnSync('git', ['checkout', '--', rel], { cwd: wortel, encoding: 'utf8' });
    if (r.status !== 0) fs.rmSync(abs, { force: true });   // niet in git: een nieuw bestand, dus weg
  }
}

function draaiToets(bestand, env, wacht, forceer, logPrefix) {
  /* DE REPORTER STAAT VASTGEPIND OP TAP, want deze functie leest de uitslag
     met /^# tests/ en /^not ok/. Tot Node 22 was TAP de standaard zonder TTY;
     op Node 24 is dat de spec-reporter geworden en las de motor ineens NIETS
     meer -- elke toets heette "geen toetsen gedraaid", ook een suite die
     aantoonbaar draaide en zakte. Een meter die op een standaardinstelling
     leunt, meet de standaardinstelling (LAT regel 10). */
  const vlaggen = ['--test', '--test-reporter=tap'];
  if (forceer) vlaggen.push('--test-force-exit');
  const childEnv = Object.assign({}, process.env, env || {});
  for (const [naam, waarde] of Object.entries(env || {})) {
    if (waarde === null || waarde === undefined) delete childEnv[naam];
  }
  // This is an independent TAP runner, even when the instrument is tested by
  // node:test. Inheriting its internal child marker suppresses the TAP output.
  delete childEnv.NODE_TEST_CONTEXT;
  const gestartOp = new Date().toISOString();
  const r = spawnSync(process.execPath, vlaggen.concat([bestand]), {
    cwd: WORTEL, encoding: 'utf8', timeout: wacht || WACHT_NUL, maxBuffer: 64 * 1024 * 1024,
    /* SIGKILL EN NIET HET STANDAARD SIGTERM, en dat is geen ruwheid maar een
       lek dat ik heb zien ontstaan. Bij een time-out stuurt spawnSync SIGTERM,
       en juist de toetsen die hier vastlopen (test/redis.test.js) blijven hangen
       op een handle die niet meer opruimt -- die negeren dat sein. Ik zag twee
       kindprocessen van dezelfde toets naast elkaar draaien terwijl spawnSync er
       maar EEN kan hebben: de eerste was een wees van een afgelopen time-out.
       Over een ronde van uren stapelen die zich op, houden ze poorten en geheugen
       vast, en vervuilen ze de metingen die erna komen. */
    killSignal: 'SIGKILL',
    /* De testrunner krijgt een eigen procesgroep. Na een time-out is de runner
       zelf al dood, maar een door een toets gestarte server kan nog in die
       groep leven. Alleen de groepsleider doden laat dat kleinkind als wees
       achter; de negatieve pid hieronder ruimt de hele kring op. */
    detached: process.platform !== 'win32',
    env: childEnv
  });
  if (process.platform !== 'win32' && r.pid) {
    try { process.kill(-r.pid, 'SIGKILL'); }
    catch (e) {
      // Een force-exit kan de groepsleider al hebben opgeruimd en de losse
      // groepskill op macOS vervolgens als EPERM teruggeven. De kindrunner is
      // dan aantoonbaar afgelopen; ESRCH en EPERM betekenen hier beide dat er
      // niets meer door deze ouder kan worden opgeruimd.
      if (!['ESRCH', 'EPERM'].includes(e.code)) throw e;
    }
  }
  const uit = String(r.stdout || '');
  if (logPrefix) {
    fs.writeFileSync(logPrefix + '.tap', uit);
    fs.writeFileSync(logPrefix + '.stderr', String(r.stderr || ''));
  }
  const gezakt = (uit.match(/^not ok /gm) || []).length;
  const geteld = /^# tests (\d+)/m.exec(uit);
  /* OOK DE OVERGESLAGEN TOETSEN TELLEN, en dat is geen bijzaak. Een bestand dat
     zichzelf helemaal overslaat (chaos.pg.test.js zonder Postgres, een e2e zonder
     browser) meldt netjes "0 gezakt" -- ook met een mutatie in de bron. Zonder
     deze telling heet dat "overleefd", en dan beschuldigt de motor een toets van
     iets wat hij niet heeft gedaan: hij heeft niets gedaan. */
  const over = /^# skipped (\d+)/m.exec(uit);
  let toetsen = geteld ? Number(geteld[1]) : 0;
  /* Node telt een leeg bestand zelf als een geslaagde test. Dat is alleen de
     bestandslader en geen uitgevoerde controle. Herken die ene synthetische
     subtest aan de bestandsnaam, zodat een leeg bestand nooit een groene
     basislijn of mutatieclaim kan leveren. */
  const subtests = [...uit.matchAll(/^# Subtest: (.+)$/gm)].map(m => m[1].trim());
  const rel = path.relative(WORTEL, bestand).split(path.sep).join('/');
  if (toetsen === 1 && subtests.length === 1 &&
      (subtests[0] === rel || subtests[0] === bestand.split(path.sep).join('/'))) toetsen = 0;
  const overgeslagen = over ? Number(over[1]) : 0;
  return { gezakt, toetsen, overgeslagen, alGeslagen: toetsen > 0 && overgeslagen >= toetsen,
    tijdout: !!(r.error && r.error.code === 'ETIMEDOUT'), status: r.status, signal: r.signal,
    error: r.error ? r.error.code || 'PROCESS_ERROR' : null,
    tijdlimietMs: wacht || WACHT_NUL, gestartOp, klaarOp: new Date().toISOString(),
    stdoutSha256: require('crypto').createHash('sha256').update(uit).digest('hex'),
    stderrSha256: require('crypto').createHash('sha256').update(String(r.stderr || '')).digest('hex') };
}

/* TOETSEN DIE DE SERVER STARTEN IN PLAATS VAN HEM TE REQUIREN, en waarom die een
   handgeschreven koppeling nodig hebben.

   modulesVan() leest de requires van een toets, en dat werkt voor een pure toets
   die zijn module noemt. Een toets die de server als KINDPROCES opstart en er
   verzoeken naartoe stuurt, noemt die module nergens -- hij kent alleen een poort.
   De motor meldt dan "geen module gevonden", en dat is geen fout maar een grens
   van deze vindwijze.

   Het gevolg was wel dat zo'n toets ONMEETBAAR bleef: elf toetsen stonden zo,
   waaronder de zwaarste die er zijn (boot-smoke, golive, vloot). Dat is precies
   het soort toets waarvan je het meest wil weten of hij kan zakken.

   Hier staat daarom per toets de module die hij ECHT op de proef stelt. Elke
   regel is een bewering die met een mutatie is nagetrokken en niet een gok: staat
   hier een module die de toets niet raakt, dan komt hij als 'overleefd' terug en
   krijgt de toets de schuld van iets wat de lijst fout heeft.

   De tien andere staan nog open; dat is een geteld gat in TAKEN.md en geen
   vergeten hoekje. */
const EIGEN_MODULE = new Map([
  // Echte PostgreSQL-processen en browserpagina's laden deze eigenaren buiten
  // de testmodule; muteer het onderwerp, niet de generieke driver of serverstart.
  ['naamdeling.pg.test.js', ['server/kern/naamdeling.js']],
  ['toestelregister.pg.test.js', ['server/kern/identiteit/toestellen.js']],
  ['naamdeling-opslag.e2e.js', ['public/shared/naamdeling.js', 'public/shared/naamdeling-ui.js']],
  ['toestelsleutel-opslag.e2e.js', ['public/shared/toestelsleutel.js']],
  /* De lustoetsen hieronder starten hun server via een eigen opzet (aankoop-helper,
     eten-lus-helper, lib/rtflus-fixture, lib/ondernemen) en niet via ./helper. De
     heuristiek zag dan geen module, of alleen het hulpstuk waarmee ze een datum maken.
     Het onderwerp is de regel van de lus zelf. */
  ['aankoop-eten.test.js', ['server/kern/aankoop/factuur.js', 'server/kern/aankoop/index.js']],
  ['aankoop-hotel.test.js', ['server/kern/aankoop/factuur.js', 'server/kern/aankoop/index.js']],
  ['bezorg-mislukt.test.js', ['server/kern/horeca/nietthuis.js']],
  ['eten-klacht.test.js', ['server/routes/supplier/eten-lus.js']],
  ['eten-lus.test.js', ['server/kern/eten/stoppen.js', 'server/kern/eten/lus.js']],
  ['aankoop-oprekening.test.js', ['server/kern/aankoop/oprekening.js']],
  ['lus-kindmelding.test.js', ['server/kern/moderatie-gezin.js']],
  ['lus-schoolkosten.test.js', ['server/school/betaler.js']],
  ['zaakpay-dubbeltik.test.js', ['public/apps/zaakpay.html']],
  ['lus-giftplan.test.js', ['server/kern/rtfos/gift-periodiek-kantoor.js']],
  ['vrachtlus.test.js', ['server/kern/vracht-ontvanger.js', 'server/kern/vracht-handelingen.js']],
  ['werk-melding.test.js', ['server/bedrijf/taak.js', 'server/bedrijf/taak-uren.js']],
  /* De widgettoetsen van #830 laden browsermodules als tekst in een VM of een kale
     pagina en starten geen server, dus de liegpoort zegt niets over ze. */
  ['widget-coordination-sources.test.js', ['public/shared/interface/modules/coordination.js']],
  ['widget-edge-binding.e2e.js', ['public/shared/edge/blikveld.js', 'public/shared/interface/workspace-runtime.js']],
  ['widget-native-close.e2e.js', ['public/shared/interface/workspace-runtime.js']],
  ['widget-native-instances.e2e.js', ['public/shared/interface/workspace-runtime.js']],
  // Deze toetsen draaien hun onderwerp in een kindproces, met een eigen omgeving
  // en sleutelring. De heuristiek ziet dan geen module of alleen de liegpoort.
  ['haal.test.js', ['server/lib/haal.js']],
  // De tweede kans op PostgreSQL draait op een echte HTTP-server met een nagespeelde database (test/lib/verzoekdeur.js).
  // Daar is geen serverkind waar de liegpoort in kan; het onderwerp is de opslaglaag zelf.
  ['tweede-kans.test.js', ['server/lib/antwoord-einde.js', 'server/db/blijvend.js', 'server/db/herkans.js']],
  ['volgorde.test.js', ['server/db/overschrijft.js', 'server/db/volgorde.js']],
  ['terugdraaien.test.js', ['server/db/terugdraaien.js']],
  ['onbesliste-commit.test.js', ['server/db/terugdraaien.js', 'server/kern/bestanden-bytes.js']],
  ['codes-alles-of-niets.test.js', ['server/kern/eten/kortingscode.js', 'server/db/metverzoek.js']],
  ['metverzoek.test.js', ['server/db/metverzoek.js']],
  ['kassabon-betaalcode.test.js', ['server/kern/kassa/herhaling.js', 'server/kern/kassa/betaalbon.js']],
  ['kluis-ring.test.js', ['server/kluis.js']],
  ['kluisring-dicht.test.js', ['server/accounts/ringbestand.js']],
  ['imap-plat.test.js', ['server/imap-server.js']],
  ['nood.test.js', ['server/nood.js']],
  ['opslagsleutel-start.test.js', ['server/db/geheugen-kluis.js']],
  ['tls-deuren.test.js', ['server/lib/tls-beleid.js']],
  ['tls-eigen-lijn.test.js', ['server/lib/tls-beleid.js']],
  ['tls-uitgaand.test.js', ['server/lib/tls-beleid.js']],
  // Werk OS-gatenlijst, punt 1: een andere werkruimte probeert facturen te
  // bereiken. Het onderwerp is de werkruimtegrens in `vind`.
  ['werkos-factuur-idor.test.js', ['server/bedrijf/ondernemen-factuur.js']],
  // Leent alleen wachtOpWaarde uit ./helper; er is geen server en dus geen /api/ om over te liegen.
  ['klokbeurt.test.js', ['server/lib/klokbeurt.js']],
  // Praat met de opslaglaag via test/lib/verzoekopslag.js; het onderwerp is de regel die een oude waarde weigert.
  ['versiewissel.test.js', ['server/db/versiewissel.js']],
  // Draait gewone servertoetsen in een kindproces op PostgreSQL. Wat hen daar groen houdt is de verzoeklaag.
  ['servertoetsen-op-postgres.pg.test.js', ['server/db/verzoekwikkel.js']],
  ['demo-naar-productie.pg.test.js', ['server/kern/initdata/demo-accounts.js']],
  ['opslag-buiten-verzoek.pg.test.js', ['server/db/resync.js', 'server/db/postgres-verzoeken.js']],
  // Bouwen een nagemaakte bank, kassa, bon of startvolgorde om hun onderwerp heen; de eerste module die zij laden is
  // gereedschap (de klok, de verzoekopslag). Dit is waar zij over gaan.
  ['een-keer.test.js', ['server/kern/kantoor/tweedehandtekening-beurt.js']],
  ['postgres-requestcommit.test.js', ['server/db/postgres-verzoeken.js']],
  ['festival-kassa.test.js', ['server/kern/festival/verkoop.js']],
  ['herstelcode.test.js', ['server/routes/auth/herstelcode.js']],
  ['gastbetaling-hervat.test.js', ['server/routes/gast/betalen-buiten.js']],
  ['gastbetaling-scherm.test.js', ['server/routes/gast/herhaling-buiten.js']],
  ['demo-accounts.test.js', ['server/kern/initdata/demo-accounts.js']],
  ['vonk-terugbetaling.test.js', ['server/kern/vonk/payment.js', 'server/kern/vonk/terugbetaling.js']],
  ['werkos-werkruimtegrens.test.js', ['server/bedrijf/deuren.js']],
  ['werkos-sessiegrens.test.js', ['server/bedrijf/praktijk-delen.js']],
  ['werkos-rollengrens.test.js', ['server/bedrijf/rollen.js']],
  ['werkkeuzes.test.js', ['server/bedrijf/keuzes.js']],
  /* De weergavekeuze leeft in de browser: een liegende API raakt haar niet. */
  ['ds-weergave.e2e.js', ['public/ds/shell.js', 'public/ds/edge-voet.js']],
  ['werkhandelingen.e2e.js', ['public/apps/werk/kiezers.js', 'public/apps/werk/antwoorden.js']],
  // Bouwt de keten zaak <- onderneming <- entiteit <- werkruimte langs de echte
  // routes en vraagt daarna wat de afdelingen van de zaak uit Werk OS zien. Het
  // onderwerp is de keten zelf: welke werkruimte voor welke zaak spreekt.
  ['marketing-werkos-keten.test.js', ['server/bedrijf/zaakketen.js']],
  // Twee schermen van Concern die de toets als TEKST in een eigen venster laadt.
  ['concern-onderneming-scherm.test.js', ['public/apps/concern-onderneming.js']],
  ['concern-vestiging-scherm.test.js', ['public/apps/concern-vestigingen.js', 'public/apps/concern-inhaal.js']],
  // Deze twee bouwen hun wereld via test/lib. Het onderwerp is de band die elke
  // keer opnieuw wordt gevraagd: van een beheerder met zijn zaak, en van een
  // eigenaar met de werkruimte die van haar rekening betaalt.
  ['concern-oudbeheerder.test.js', ['server/kern/concern/vestigingzaak.js']],
  ['entiteitbetaling-vertrek.test.js', ['server/bedrijf/entiteitkoppeling.js']],
  // Kijken legt niets aan. De eerste laadt de webserver en de opslag alleen als
  // omgeving, de tweede bouwt zijn schermen met een nagemaakte database; hun
  // onderwerp is wat een lege bak is, en de lezers die er een los exemplaar van maken.
  ['legebak.test.js', ['server/db/legebak.js']],
  ['blik-zonder-spoor.test.js', ['server/pg/verzoekbasis.js', 'server/pg/inlezen.js', 'server/beveiliging.js']],
  ['directpay-herhaling.test.js', ['server/kern/directpay/index.js', 'server/kern/directpay/betalen.js']],
  ['webauthn-tweeservers.test.js', ['server/kern/webauthn.js', 'server/kern/webauthn-registratie.js']],
  ['leeszonderopruimen.test.js', ['server/kern/mediaos/samen.js', 'server/kern/commerce/mand.js', 'server/kern/commercie/capgezondheid.js', 'server/kern/leren.js']],
  ['leeszonderscheppen-verse-database.test.js', ['server/kern/groothandel.js', 'server/kern/werkvenster.js', 'server/kern/magnaat-partnerstudio-basis.js', 'server/school/verbonden.js']],
  ['voorouderslot.test.js', ['server/lib/voorouderslot.js', 'server/kern/afdelingshotel.js']],
  // Een echte crash halverwege een upload of een wisopdracht. Wat de volgende start goedmaakt is het wiswerk, niet /api/.
  ['kyc-upload-crash-herstart.test.js', ['server/verificatie-wiswerk.js']],
  ['kyc-wiswerk-herstart.test.js', ['server/verificatie-wiswerk.js']],
  // Haalt een pagina op en het scriptblok waar zij naar verwijst.
  ['scriptblok-http.test.js', ['server/middleware/scriptafsplitsing.js']],
  // Vragen in een kindproces of een datamap een verse installatie is.
  ['sqlite-brontoelating.test.js', ['server/db/sqlite-bron.js']],
  ['proefmap.test.js', ['server/db/sqlite-bron.js']],
  // De dag op een factuur, in de boeken en in de aangifte: een kalender.
  ['factuurdag-nacht.test.js', ['server/kern/tijdzone.js', 'server/kern/fiscaal/maandomzet.js', 'server/kern/fiscaal/btwaangifte.js']],
  // Laadt zijn onderwerp in een kindproces via een codestring, dus de
  // heuristiek vindt geen module. Het onderwerp is de handelingscommit.
  ['handeling-snapshot.test.js', ['server/bedrijf/handeling-commit.js']],
  // Deze HTTP-proef laadt haar scenario via test/lib. Haar onderwerp is het
  // daadwerkelijke sollicitatiebesluit, met echte PostgreSQL voor de nulproef.
  ['sollicitatie-aanname-http.pg.test.js', ['server/routes/supplier/werving/sollicitaties.js']],
  // De productieproef start haar domein in een apart proces. De vroege
  // collectiecommit moet daar de accountdeelnemer werkelijk meenemen.
  ['aanname-accountcommit.pg.test.js', ['server/db/collectie-postgres.js']],
  // Deze toetsen importeren via een doorgeefmodule of laden VM-bronnen uit
  // een namenlijst. Muteer het gedrag dat ze werkelijk uitvoeren.
  ['website-source-hash.test.js', ['scripts/lib/schermbron-hash.js']],
  ['public-world-identity.test.js', ['public/site/platform-data.js', 'public/site/platform-app-data.js']],
  // Publieke magazineproeven draaien een eigen read-only statische server.
  // De API-liegpoort verandert daar niets; muteer de echte presentatie-owner.
  // De motor blijft een groene nulproef en een werkelijk gezakte proef eisen.
  ['public-brand-lockup.e2e.js', ['public/site/edge-door.js']],
  ['public-colour-tabs.e2e.js', ['public/site/edge-door.js', 'public/site/edge-editorial.js']],
  ['public-desktop-magazine.e2e.js', ['public/site/magazine-layout.js']],
  ['public-discover-menu.e2e.js', ['public/site/platform-edge.js', 'public/site/edge-menu-pager.js']],
  ['public-edge-editorial.e2e.js', ['public/site/edge-editorial.js']],
  ['public-edge-quiet.e2e.js', ['public/site/edge-quiet.js']],
  ['public-edge-tabs.e2e.js', ['public/site/edge-editorial.js', 'public/site/platform-edge.js']],
  ['public-editorial-pages.e2e.js', ['public/site/platform-detail.js']],
  ['public-editorial-pages.test.js', ['public/site/passen/rtg-pass.html']],
  ['public-fixed-magazine.e2e.js', ['public/site/edge-menu-layout.js', 'public/site/edge-menu-pager.js']],
  ['public-full-bleed.e2e.js', ['public/site/platform-magazine.js', 'public/site/platform-detail.js']],
  ['public-magazine-navigation.e2e.js', ['public/site/magazine-history.js']],
  ['public-magazine-search.e2e.js', ['public/site/start/command-index.js', 'public/site/start/experience-command.js']],
  ['public-magazine.e2e.js', ['public/site/platform-magazine.js']],
  ['public-painted-edge.e2e.js', ['public/site/edge-door.js']],
  ['public-painted-site.e2e.js', ['public/site/platform-detail.js']],
  ['public-travel-volume.e2e.js', ['public/site/platform-detail.js']],
  ['public-website-edge.e2e.js', ['public/site/edge-door.js', 'public/site/platform-edge.js']],
  // De weerbaarheidstoetsen van WEERBAARHEID.md stap 2 laden de helper alleen
  // voor wachtOpWaarde; ze starten geen server en lezen niets van /api/.
  ['auditwacht-weerbaar.test.js', ['server/lib/auditwacht.js']],
  ['journaalbestand-weerbaar.test.js', ['server/kern/journaalbestand.js']],
  // De dekkingsvang toetst het vangmechanisme van de toetsservers (stop() in
  // dekkingsmodus), niet een API-antwoord: de liegpoort raakt hem dus niet.
  ['dekkingsvang.test.js', ['test/lib/dekkingsvang.js', 'test/lib/dekkingsvang-kind.js']],
  ['demo-inlog-wacht.test.js', ['test/lib/login-na-demoherstart.js']],
  ['wacht-weerbaar.test.js', ['server/kern/wacht/index.js', 'server/kern/wacht/raadkamer.js', 'server/kern/wacht/flood.js']],
  // De SCIM-weerbaarheidstoetsen laden accounts alleen als onderlaag (init op
  // een wegwerpmap); wat ze toetsen is de organisatiegrens, de uitdienst-outbox
  // en de groepen. Een zakker op accounts/index.js zou "alleen op de opzet" zijn.
  ['scim-orggrens-weerbaar.test.js', ['server/scim/index.js', 'server/scim/filter.js', 'server/scim/sleutels.js']],
  ['scim-uitdienst-weerbaar.test.js', ['server/scim/user-sync.js']],
  ['scim-groepen-weerbaar.test.js', ['server/scim/groepen.js', 'server/routes/scim-groepen.js']],
  // De handtekeningtoets laadt de XML-lezer eerst (om zelf te ondertekenen);
  // een mutatie in diens leeslus hangt de toets op ('te langzaam'). Wat hij
  // toetst is de controle zelf.
  ['saml-handtekening-weerbaar.test.js', ['server/sso/saml/handtekening.js']],
  // Deze proeven laden clientgedrag; een gewijzigde serverrespons raakt hun
  // beweringen niet (uit #446).
  // Deze browserproeven beoordelen de keuring, landing en CSP, niet API-inhoud.
  ['a11y-hermeet.e2e.js', ['scripts/a11y-hermeet.js']],
  ['appwerkt-gegevenspoort.e2e.js', ['public/shared/poortgesprek.js']],
  ['contrastfoto.e2e.js', ['scripts/a11ykeuring.js']],
  ['csp.e2e.js', ['server/middleware/voordeur.js']],
  // Wie de overname van een service worker miste, vraagt hem: daar komt geen API-antwoord aan te pas.
  ['worker-neemt-over.e2e.js', ['public/shared/basis.js', 'public/sw.js', 'public/apps/foundation/sw.js']],
  // Deze browserproeven laden clientgedrag of toetsen een keuringsmodule;
  // een gewijzigde serverrespons raakt hun beweringen niet.
  ['deelmenuwacht.e2e.js', ['public/shared/deelmenu.js']],
  ['deelmenuronde.e2e.js', ['public/shared/deelmenu/deelmenu-01.js', 'public/shared/deelmenu/deelmenu-02.js', 'public/shared/deelmenu/deelmenu-03.js']],
  ['praktijk-betalen.e2e.js', ['public/apps/werk/praktijk-betalen.js']],
  // De deurkassa-race laadt de route via require.resolve met een nagemaakte
  // kern; de verkoop zelf (eerst de plek, dan het geld) woont in tickets-verkoop.js.
  ['deurverkoop-race.test.js', ['server/routes/supplier/tickets-verkoop.js']],
  ['foundation-premium-ui.test.js', ['public/apps/foundation/sw.js', 'public/apps/foundation/premium.js']],
  ['team-room-voorzijde.test.js', ['public/apps/personeel.html']],
  ['winkel-voorzijde.test.js', ['public/apps/mall.html']],
  /* Deze twee bedieningstoetsen lezen hun onderwerp via samengestelde
     readFileSync-paden. De statische zoeker kan die paden niet volledig
     afleiden; bind daarom alle werkelijk beoordeelde bronnen expliciet. */
  ['sitemaker-context.test.js', ['public/apps/sitemaker.html']],
  ['app-main-bediening.test.js', ['public/apps/app-main/app-main-32a.js',
    'public/shared/focus.js', 'public/apps/app-main/app-main-09a.js',
    'public/apps/app-main/app-main-13.js', 'public/apps/app-main/app-main-34b.js']],
  /* De stand van Sport: de toets voert de stukken van het inline-script van
     sport.html uit (heeftTabel, tekenStand, laadStand); de module is de pagina. */
  ['sport-stand-onvolledig.test.js', ['public/apps/sport.html']],
  ['werkos-schil.e2e.js', ['public/shared/werkos.js']],
  ['rtg-edge-2.e2e.js', ['public/shared/rtg-edge-2.js']],
  /* De composerproef voert de twee echte browsermodules in een VM uit. De
     statische modulezoeker ziet readFileSync(path.join(..., name)) niet, dus
     zonder deze binding heet een uitgevoerde toets ten onrechte onmeetbaar. */
  ['workspace-composer.test.js', ['public/shared/interface/workspace-blueprints.js',
    'public/shared/interface/workspace-composer.js']],
  ['storyline-worlds.e2e.js', ['public/site/storyline-world.js']],
  ['toestel.e2e.js', ['public/shared/toestel/opslag.js', 'public/shared/toestel/rekenaar.js']],
  ['laatstedrie.e2e.js', ['public/shared/media.js']],
  ['rtfrust.e2e.js', ['public/apps/foundation/rust.html']],
  ['identiteitschermen.e2e.js', ['public/apps/rtgid.html', 'public/apps/passkeys.html']],
  ['juridischeschermen.e2e.js', ['public/apps/juridisch/privacy.html']],
  ['wereldbreedte.e2e.js', ['public/apps/living-os.html']],
  ['website-screen-edges.e2e.js', ['public/site/werelden/livingos.html']],
  /* Reizen & Veilig: het moment uit Move en het aanbod uit de catalogus wonen
     in reizen-veilig-reis.js (11 oktober 2026). */
  ['reizen-veilig.e2e.js', ['public/apps/reizen-veilig-reis.js']],
  /* RTG Verblijven op het Design System (TRAVELOS-MIGRATIE.md, batch 3): de
     toets beoordeelt de voorzijde (collectie, verblijfsblad, aanvraag). */
  ['hotels-ds.e2e.js', ['public/apps/hotels-voorzijde.js']],
  /* Stroom E (operatie, deel 2): dispatch, chauffeur, ghost en voertuig op
     de werklaag; elke toets beoordeelt de bron die zijn scherm tekent. */
  ['dispatch-ds.e2e.js', ['public/apps/dispatch-voorzijde.js']],
  ['chauffeur-ds.e2e.js', ['public/apps/chauffeur.js']],
  ['ghost-ds.e2e.js', ['public/apps/ghost-voorzijde.js']],
  ['voertuig-ds.e2e.js', ['public/apps/voertuig.js']],
  /* Stroom G (plaatsbepaling): De Résidence, Boeken en Mijn Stad op het
     Design System; elke toets beoordeelt de bron die zijn scherm tekent. */
  /* De residence laadt de bundel public/apps/residentie.js; de delen in
     residentie/ zijn los geen programma (zelfde vorm als werkruimte.e2e.js). */
  ['residentie-ds.e2e.js', ['public/apps/residentie.js']],
  ['boeken-ds.e2e.js', ['public/apps/boeken/app.js']],
  ['stad-ds.e2e.js', ['public/apps/stad.js']],
  /* Stroom D van de TravelOS-migratie: Hangar, Zakelijk vervoer, de
     reisuitnodiging en Living World op het Design System. */
  ['hangar-ds.e2e.js', ['public/apps/hangar-voorzijde.js', 'public/apps/hangar-toestel.js']],
  ['zakelijk-ds.e2e.js', ['public/apps/zakelijk-voorzijde.js']],
  ['reisuitnodiging-ds.e2e.js', ['public/apps/reisuitnodiging-client.js']],
  ['living-world-ds.e2e.js', ['public/apps/living-world/client.js', 'public/apps/living-world/render.js']],
  ['rit-ds.e2e.js', ['public/apps/rit-momenten.js']],
  ['ov-ds.e2e.js', ['public/apps/ov.html']],
  ['move-ds.e2e.js', ['public/apps/move.html']],
  ['reizen-veilig-ds.e2e.js', ['public/apps/reizen-veilig.js']],
  ['reisbureau-ds.e2e.js', ['public/apps/reisbureau-voorzijde.js', 'public/apps/reisbureau-advies.js']],
  ['vluchten-ds.e2e.js', ['public/apps/vluchten-voorzijde.js']],
  ['reisboek-ds.e2e.js', ['public/apps/reisboek.js']],
  /* Stroom F: de kantoorschermen routedossier en routedekking op de werklaag. */
  ['routedossier-ds.e2e.js', ['public/apps/routedossier-voorzijde.js']],
  ['routedekking-ds.e2e.js', ['public/apps/routedekking-voorzijde.js']],
  /* Stroom E1 van de TravelOS-migratie: de operatieschermen op de werklaag. */
  ['luchthaven-ds.e2e.js', ['public/apps/luchthaven-bord.js', 'public/apps/werkvloer.js']],
  ['marechaussee-ds.e2e.js', ['public/apps/marechaussee.js']],
  ['ovdienst-ds.e2e.js', ['public/apps/ovdienst.js']],
  ['ovroutes-ds.e2e.js', ['public/apps/ovroutes.js']],
  ['ovcontrol-ds.e2e.js', ['public/apps/ovcontrol.js']],
  ['reizen-ds.e2e.js', ['public/apps/reizen-register.js', 'public/apps/reizen-beeld.js', 'public/apps/reizen-beeld-editor.js', 'public/apps/reizen-regel.js', 'public/ds/register.js']],
  ['arrival-ds.e2e.js', ['public/apps/arrival-voorzijde.js']],
  ['flits-ds.e2e.js', ['public/apps/flits-voorzijde.js']],
  ['navigatie-ds.e2e.js', ['public/apps/navigatie-zoek.js', 'public/apps/navigatie-bediening.js']],
  ['ontwerpvoorbeeld.e2e.js', ['public/ds/voorbeeld.html']],
  /* Haal ik het?: de uitloopvraag op /api/move/gevolg (11 oktober 2026). */
  ['move-gevolg.e2e.js', ['public/apps/move.html']],
  ['living-world.test.js', ['server/kern/living-world/actions.js']],
  ['living-world-sources.test.js', ['server/kern/living-world/actions.js']],
  ['living-world-sqlite.test.js', ['server/kern/living-world/index.js']],
  ['living-world.pg.test.js', ['server/kern/living-world/index.js']],
  /* Deze twee duurzaamheidstoetsen bereiken de bron via respectievelijk een
     kindproces en een gedeelde fixture. De requires staan daardoor niet in het
     toetsbestand zelf. De toewijzingen hieronder noemen de echte source-owned
     mutatiepunten die de toetsen uitoefenen. */
  ['library-sqlite.test.js', ['server/kern/library/index.js']],
  ['library.pg.test.js', ['server/kern/library/index.js', 'server/kern/library/reader.js']],
  ['loop-fabric-lifecycle.test.js', ['server/bedrijf/loop-source.js', 'server/kern/loop-fabric/index.js']],
  ['loop-fabric.pg.test.js', ['server/bedrijf/loop-source.js', 'server/kern/loop-fabric/index.js']],
  /* Deze toets gebruikt bewust de gedeelde living-world-fixture. Daardoor staat
     de echte bronrequire een niveau dieper en kan modulesVan() hem niet uit het
     toetsbestand zelf afleiden. De Commons-grendels zitten in actions.js. */
  ['living-world-commons-release.test.js', ['server/kern/living-world/actions.js']],
  // This worker test executes the real source in a VM, not through require.
  ['pass-cache.test.js', ['public/shared/sw-pass-assets.js']],
  ['operationeel-meter.test.js', ['scripts/lib/operationeel/beoordeel.js']],
  /* DE SLEUTELWEDLOOP. De toets leest ook scripts/lib/bron.js (om commentaar
     te strippen), en de motor koos die als module -- een mutatie daar zegt niets
     over de sleutels. De module die hij beproeft is de helper; met de hand
     nagetrokken: linkSync terug naar een kale schrijf (toets 1 zakt), een
     verkeerde lengte stil vervangen (toets 2 zakt). */
  ['sleutel-wedloop.test.js', ['server/lib/sleutelbestand.js']],
  /* VEEGDOOR (Edge ronde 2, stap 8). De toets beproeft de helper zelf: welke weg
     veegDoor nam, en vasthouden zonder loslaten. De liegpoort raakt hem niet,
     want er gaat geen antwoord van een route in om; de module is test/helper.js. */
  ['helper-veegdoor.e2e.js', ['test/helper.js']],
  // Opstartsignalen komen van de kindproceshelper; deze proef roept geen HTTP-route aan.
  ['helper-opstart.test.js', ['test/helper.js']],
  /* DE POORTREEKS (24 september 2026). De toets legt efemeerBereik() een eigen
     kernellezing voor en vrijePoortReeks() een eigen bereik; er gaat geen
     antwoord van een route in om, dus de liegpoort zou hem laten "overleven"
     terwijl hij alleen test/helper.js op de proef stelt. */
  ['poortreeks.test.js', ['test/helper.js']],
  /* DE WEBKIT-STAND (13 oktober 2026). De toets legt testMotor(),
     afbrekingsTekst(), webkitAfbreking() en letOpFouten() een eigen omgeving
     en een nep-pagina voor; er gaat geen antwoord van een route in om, dus de
     liegpoort liet hem "overleven" terwijl hij alleen test/helper.js op de
     proef stelt. */
  ['webkitstand.test.js', ['test/helper.js']],
  /* DE VERZOEKRACE (24 september 2026, BEWIJSLUS.md par. 6a). De toets bouwt RTG
     Pay via de opstelling van de Magnaat-geldpomp, en de motor koos die
     opstelling als module -- een mutatie daar zegt niets over het betalen van een
     verzoek. De module die hij beproeft is verzoeken.js; met de hand nagetrokken:
     het slot vrijgeven weghalen (toets 2 zakt), en de reparatie terugdraaien
     naar de code van voor 24 september (toets 1 zakt). */
  ['verzoekbetaal-race.test.js', ['server/kern/pay/verzoeken.js']],
  /* De eerste require is de zoeker (./lib/tegenvoorbeeld.js), want de toets
     bouwt zijn wereld daarmee; wat hij bewaakt is de divergentie. Met de hand
     gedraaid (zie de kop van de toets): het E1-verbod weghalen, effecten weer als
     ok-antwoorden tellen en `overgeslagen` niet vullen laten hem alle drie zakken. */
  ['divergentie.test.js', ['scripts/lib/divergentie.js']],
  // The document pilot reaches this handler through HTTP, browser or child processes.
  ['document-equivalence.e2e.js', ['server/kern/document-capability.js']],
  ['document-persistence.e2e.js', ['server/kern/document-capability.js']],
  ['document-revocation.test.js', ['server/kern/document-capability.js']],
  ['document-certification.test.js', ['server/kern/document-capability.js']],
  ['document-architecture.test.js', ['scripts/document-fitness.js']],
  ['document-binding.test.js', ['scripts/document-evidence.js']],
  ['document-capability.test.js', ['server/kern/document-capability.js']],
  ['document-capability-storage.test.js', ['server/kern/document-capability.js']],
  ['document-capability.e2e.js', ['server/kern/document-capability.js']],
  // Deze proeven raken respectievelijk de Office-opslag via HTTP en een
  // testproxy via een lokale import. Richt bronmutaties op hun echte gedrag.
  ['office-save-atomic.test.js', ['server/kern/office/docs.js']],
  ['office-classificatie-grens.test.js', ['server/kern/office/rechten.js', 'server/kern/office/gezinsdeling.js', 'server/kern/office/samen.js']],
  ['pg-fault-proxy.test.js', ['test/pg-fault-proxy.js']],
  /* Deze restartproef laadt SQLite uitsluitend in kindprocessen. De statische
     requirezoeker ziet daardoor geen productmodule, terwijl elk kind exact
     server/db/sqlite.js gebruikt. Die expliciete koppeling laat de motor de
     delete-winsgrens in de werkelijk uitgevoerde bron muteren. */
  ['sqlite-tombstone-restart.test.js', ['server/db/sqlite.js']],
  // This test executes the browser language loader in a VM, not through require.
  ['i18n-dictionary.test.js', ['public/shared/i18n.js']],
  // De spraakpresentatie gebruikt een browserfixture, geen API-antwoord.
  // Muteren moet de werkelijk geladen bediening raken, niet de liegpoort.
  ['spraak-ds.e2e.js', ['public/shared/spraak.js']],
  // Rahuls antwoord is hier nagespeeld; wat telt is of de bevestigknop verschijnt en niets doet.
  ['rahul-een-ingang.e2e.js', ['public/shared/rahul-tab/approval.js']],
  // De dialoog krijgt zijn API-functies van de toets, en de lezer draait in een vm-context.
  ['blokkeerdialoog.e2e.js', ['public/shared/blokkeerdialoog.js']],
  ['postlezer.test.js', ['public/shared/postlezer.js']],
  /* De grendel op een openbare Magnaat Test-installatie draait VOOR er ook maar
     een route bestaat: server/config.js weigert de start. Tien van de twaalf
     rijen doen daarom nooit een verzoek, en de twee die wel een proces starten
     kijken naar de EXITCODE en naar /api/health -- de liveness-route, die de
     liegpoort met opzet niet raakt omdat de toetshelper erop wacht. De
     serverheuristiek (de toets laadt ./helper voor de laatste rij) stuurt hem
     dus een liegende API die niets met zijn beweringen te maken heeft. Zijn
     werkelijke onderwerp is de adresbeslissing; een bronmutatie daarin laat hem
     wel zakken, en dat is met de hand nagetrokken op alle drie de assen
     (de middenbak `onbekend`, de harde fout, en de schaduwronde). */
  ['openbare-bouwstand.test.js', ['server/config/openbaar.js']],
  /* De contrastvangst start een server om een PAGINA te krijgen, en laadt
     daarvoor ./helper -- waarmee de serverheuristiek hem de liegpoort geeft.
     Die proef zegt hier niets: de toets bouwt zijn eigen bevinding in de DOM en
     leest wat de keuring erover schrijft; de enige route die hij aanraakt is
     /site/404.html en /shared/rtg-heritage.css, en die zijn geen /api/. Zijn
     werkelijke onderwerp is de keuring zelf, en een bronmutatie DAARIN laat hem
     wel zakken -- met de hand nagetrokken op alle vier de assen (de context
     weglaten, de tokens niet lezen, de grondketen niet opbouwen, en
     contrastContext uit BRON halen). */
  ['contrastcontext.e2e.js', ['scripts/a11ykeuring.js']],
  /* DE SCHIL VAN BEDIENBAAR (27 september 2026). De toets draait bedien() uit
     scripts/appwerkt.js tegen een eigen kleine server zonder /api/, dus de
     liegpoort kan hem niet raken en noemde hem "overleefd". Zijn onderwerp is
     de meter zelf; met de hand nagetrokken op vier assen: de schil meetellen,
     dubbelen meetellen, bedekking nooit melden, half bedekt meetellen. */
  ['appwerkt-schil.e2e.js', ['scripts/appwerkt.js']],
  /* DE GLADDE SCROLL (6 oktober 2026): bedektDoorSchil() uit dezelfde meter
     tegen een eigen pagina zonder /api/, dus ook hier raakt de liegpoort niets.
     Met de hand nagetrokken: zonder behavior 'instant' zakt de toets. */
  ['appwerkt-glad.e2e.js', ['scripts/appwerkt.js']],
  /* De Evidence Engine-toets importeert ook test/helper.js om het gedrag van
     een verbonden browserclient te isoleren. Zonder deze expliciete bron wint
     daardoor de serverheuristiek en krijgt hij een liegende API die niets met
     zijn beweringen te maken heeft. De DAG is zijn centrale beslislaag:
     omgekeerde kanten bepalen welk bewijs een bronwijziging ongeldig maakt.
     Deze koppeling telt pas als bewijs nadat de gerichte mutatieronde hieronder
     haar werkelijk rood heeft gekregen. */
  ['evidence-engine.test.js', ['scripts/lib/evidence-dag.js']],
  // De openbare demonstratie leest haar scenario's lokaal. Een liegende API
  // verandert die niet; deze schermtoets moet de echte browserbron beproeven.
  ['experience-rtg.e2e.js', ['public/site/start/experience-core.js',
    'public/site/start/experience.js', 'public/shared/experience-handoff.js']],
  /* DE VERSHEIDSPOORT wordt als SUBPROCES gestart en niet gerequired: de toets
     meet juist wat er door een PIJP naar buiten komt, en daar hoort geen
     require bij. Zonder deze regel meldt de motor "geen module gevonden" en
     blijft de toets buiten de mutatiemeting -- en dan is toetsenNietGemeten een
     meter die het SCHRIJVEN van deze toets bestraft, precies de fout die de
     schermtoetsen hieronder al een keer opleverde.

     Bevestigd door de motor, en dat is hier de voorwaarde: een geraden module
     geeft de toets de schuld van wat deze lijst fout heeft. */
  ['versheid-uitvoer.test.js', ['scripts/versheid.js']],
  /* DE WEKDEKKING laadt zijn meter via een PADVARIABELE (de toets vervangt het
     besluitregister op schijf en moet daarna vers laden, dus de require staat
     achter `require(METER)`). Statisch ziet de motor daardoor alleen
     scripts/lib/wekbesluit.js -- en dat is een REGISTER: tekst, geen logica, en
     dus geen bruikbare mutatiepositie. Dan blijft de toets buiten de meting en
     bestraft toetsenNietGemeten precies het schrijven van deze toets.

     Bevestigd door de motor, en dat is hier de voorwaarde: met deze regel
     muteert hij scripts/wekdekking.js en zakt de toets erop. */
  ['wekdekking.test.js', ['scripts/wekdekking.js']],
  /* DE ZWARE STAP op het scherm is een browserscript dat zich aan `window`
     hangt; de toets laadt hem als TEKST in een eigen venster-object en requiret
     hem niet. Statisch ziet de motor dan geen module, en toetsenNietGemeten zou
     het schrijven van deze toets bestraffen. */
  ['zwaarstap.test.js', ['public/shared/zwaarstap.js']],
  /* DE ARTEFACTTOETS draait IN het gepubliceerde image en laadt zijn modules via
     een PADVARIABELE (APP is /app in het image, de werkboom erbuiten), dus
     statisch ziet de motor geen module. Bevestigd door de motor, en dat is hier
     de voorwaarde: met deze regel muteert hij de ketenmodule en zakt de toets. */
  ['artefact-image.test.js', ['scripts/lib/artefactketen.js']],
  /* DE LEESWEERGAVE VAN RAHUL IN HET GENOOTSCHAP: de toets requiret ook
     scripts/lib/bron.js (om commentaar te strippen), en zonder deze regel
     muteerde de motor dat hulpje in plaats van de code onder toets. Het bewijs
     hoort te gaan over de weergave en de AI-laag zelf. */
  ['genootschap-ai-leesweergave.test.js', ['server/kern/genootschap/leesweergave.js', 'server/kern/genootschap/ai.js']],
  /* DE DEURVERKOOP laadt zijn route via een PADVARIABELE (require(ROUTE)) met
     een nagemaakte kern, zodat twee kopers door elkaar kunnen lopen. Statisch
     ziet de motor dan geen module. De bron is de route zelf: de vasthouding
     na de await zetten laat toets 1 zakken. */
  ['deurverkoop-race.test.js', ['server/routes/supplier/tickets-verkoop.js']],
  /* DE MOMENTPROEF wordt door zijn toets als TEKST gelezen (fs.readFileSync) en
     niet gerequired: de toets bewaakt de VORM van het instrument -- zakt het op
     een open schakel, draagt elke bevinding een reden, staan B en D er allebei --
     en dat zijn beweringen over de bron zelf. Statisch ziet de motor daardoor
     geen module, en dan blijft de toets buiten de meting en bestraft
     toetsenNietGemeten precies het schrijven ervan.

     Bevestigd door de motor, en dat is hier de voorwaarde: met deze regel
     muteert hij scripts/momentproef.js en zakt de toets erop. */
  ['momentproef.test.js', ['scripts/momentproef.js']],
  /* Zelfde vorm voor de CIVILIS-keten voorraad-ontvangst: de toets leest het
     instrument via fs, dus hier staat welke bron hij bewaakt. */
  ['voorraadproef.test.js', ['scripts/voorraadproef.js']],
  /* DE BUDGETTERUGNAME toetst de GRENS van registratieTerug (alleen terugnemen
     wat aantoonbaar leeg is) en de poort van MAX_PER_LID -- maar requiret
     kern/waarde als geheel, dus de motor mikte op index.js: de compositiewortel,
     22 muteerbare posities die allemaal bedrading zijn. Alle 22 overleefd in de
     diepe ronde van 10 september 2026, en geen ervan ligt op het onderwerp. Het
     onderwerp woont in ./terugname.js (`!== 0` op de saldo-aantoning is letterlijk
     de belofte uit de kop van de toets) en ./uitgifte.js (MAX_PER_LID), en index.js
     componeert die twee. Daarom hier de twee modules die de toets ECHT op de proef
     stelt -- bevestigd door de motor, dezelfde voorwaarde als bij de regels hierboven. */
  ['budgetterugname.test.js', ['server/kern/waarde/terugname.js', 'server/kern/waarde/uitgifte.js']],
  /* Beide Edge-toetsen voeren browsercode in een VM uit of lezen het kleine
     basisfragment rechtstreeks. Daardoor ziet modulesVan() geen require,
     terwijl dit wel hun echte bron is. Nageproefd: een verkeerde Edge-CSS-URL
     laat edge-boot zakken en actie:null terugzetten op een gok laat edge-uitrol
     zakken. */
  ['rtg-edge-boot.test.js', ['public/shared/randen.js',
    'public/shared/rtg-edge-2-loader.js']],
  ['rtg-edge-uitrol.test.js', ['public/shared/basis/basis-01ac-edge.js',
    'public/shared/randen.js']],
  /* De Workspace-platformtoets laadt browsermodules bewust in een VM en heeft
     daardoor geen statische require die modulesVan() kan vinden. Dit is wel
     degelijk zijn bron: de SDK-validatie omkeren laat de eerste en tweede
     bewering zakken. De expliciete koppeling voorkomt dat een echte VM-toets
     als "geen module gevonden" buiten de mutatiemeting blijft. */
  ['workspace-platform.test.js', ['public/shared/interface/module-sdk.js']],
  ['workspace-session-continuity.test.js', ['public/shared/interface/workspace-session.js']],
  /* De werkruimtecontext (Edge ronde 2, stap 23) is browsercode die de toets in
     een VM uitvoert, dus zonder require. Met de hand nagetrokken: de herkomst
     overschrijven, een cache terugzetten, terugvallen op RTGAdaptief en bij een
     weigering de oude kopie teruggeven laten elk een bewering zakken. */
  ['workspace-context.test.js', ['public/shared/interface/workspace-context.js']],
  /* DE TENANTLAAG: twee toetsen die de server als kindproces starten en dus
     geen require van hun module dragen. Beide regels zijn met een mutatie
     nagetrokken en niet gegokt.

     tenant.test.js -> kern/tenant/index.js: de merkcontrole eruit halen
     (`if (t.merk) return t.merk`) laat toets 4 zakken, en de groepsafbeelding
     zonder tenant toestaan laat toets 5 zakken. -> kern/tenant/bootstrap.js:
     een lege `quotas: {}` in het antwoord zetten laat toets 6 zakken.

     werkmerk.e2e.js -> public/apps/werk/merk.js: de herkomstregel uit de voet
     laten laat hem zakken. De grenscontrole zelf (de kleur die buiten de
     merkbalk lekt) zit in de CSS en niet in een module -- die mutatie is met
     de hand gedaan en staat in TENANT.md, niet hier. */
  ['tenant.test.js', ['server/kern/tenant/index.js', 'server/kern/tenant/bootstrap.js']],
  ['werkmerk.e2e.js', ['public/apps/werk/merk.js']],
  /* tenantuitgang.test.js start de server als kindproces. Nagetrokken: de
     GEHEIM-lijst leegmaken laat toets 1 zakken, de invoer over een bestaande
     werkruimte laten schrijven laat toets 3 zakken, en de bewaringsplicht
     negeren laat toets 6 zakken. */
  ['tenantuitgang.test.js', ['server/kern/tenant/uitgang.js', 'server/kern/tenant/levensloop.js']],
  /* tenantcontract.test.js start de server EN draait daarnaast de teller los.
     Nagetrokken: de grens op het aantal werkruimtes weghalen laat toets 1
     zakken, en de teller niet laten bijten laat toets 5 zakken. */
  ['tenantcontract.test.js', ['server/kern/tenant/contract.js']],
  /* tenantbewijs.test.js: nagetrokken met drie mutaties -- de SLA zonder zijn
     voorwaarden op ja, het auditspoor als vast vinkje, en een bron die blijft
     staan als de bewering vervalt. Alle drie raak. */
  ['tenantbewijs.test.js', ['server/kern/tenant/bewijs.js']],
  /* scimgroepen.test.js praat SCIM tegen de kindserver. Nagetrokken: de
     nesting-weigering weghalen laat toets 2 zakken, en de org-grens in
     groepen.js weghalen laat toets 3 zakken. */
  ['scimgroepen.test.js', ['server/scim/groepen.js']],
  /* werkcommandbalk.e2e.js draait in een browser tegen de kindserver.
     Nagetrokken: de rechtenscheiding in public/apps/werk/kern.js weghalen (elke
     403 weer als "uw sleutel deugt niet" lezen) laat hem zakken. */
  ['werkcommandbalk.e2e.js', ['public/apps/werk/kern.js', 'public/apps/werk/command.js']],
  /* werkhandeling.test.js: nagetrokken met drie mutaties -- de
     bevestigingscontrole weghalen, het recht niet opnieuw rekenen bij de
     uitvoering, en een plan van een ander uitvoerbaar maken. Alle drie raak. */
  ['werkhandeling.test.js', ['server/bedrijf/handeling.js']],
  // eigen-instelling.e2e.js -> de inlogkant op het scherm; de poort zelf zit in eigen-instelling.test.js
  ['eigen-instelling.e2e.js', ['public/apps/werk/instelling.js']],
  /* werkgevolg.test.js: nagetrokken met vijf mutaties, alle vijf raak -- de
     wachtende taken van anderen weglaten (toets 2), het rechtenhek op de
     servicekant weghalen (toets 3), een bijwerking in de simulatie zetten
     (toets 1, en dan vallen er vijf om), de taken BUITEN een gestopt project
     niet meer tellen (toets 4), en nietGerekend leegmaken (toets 5). */
  ['werkgevolg.test.js', ['server/bedrijf/gevolg.js']],
  /* DE SAML-DEUR. Dertien mutaties met de hand geprobeerd, dertien raak -- en
     een veertiende die NIET raak was omdat hij niet muteerde: de zin
     `if (!X.isNazaatVan(assertie, gecontroleerd))` staat ook in de KOP van
     antwoord.js, dus de eerste vervanging trof het commentaar en de code bleef
     staan. Dat zag eruit als een overlevende toets terwijl er niets was
     veranderd. Vandaar dat deze motor op de code-regel muteert en niet op een
     losse zin, en vandaar dat het hier staat: een mutatie die je niet hebt zien
     landen, is geen mutatie.

     samlxsw -> antwoord.js: de isNazaatVan-regel eruit (toets 3), het publiek
     niet controleren (8), het verlopen niet controleren (7), meer dan een
     assertie toestaan (2). -> handtekening.js: de ouder-koppeling eruit (4),
     dubbele IDs toestaan (10), de digestvergelijking altijd goed (6), sha1
     alsnog toestaan (11).
     samlc14n -> c14n.js: de attributen niet sorteren, de naamruimten niet
     sorteren. Beide zakken tegen libxml2 en niet tegen onszelf.
     samlpoort -> sso/saml/index.js: een verzoek niet verwijderen bij gebruik,
     de org-controle op een verzoek eruit, een assertie zonder ID toelaten. */
  ['samlxsw.test.js', ['server/sso/saml/antwoord.js', 'server/sso/saml/handtekening.js']],
  ['samlc14n.test.js', ['server/sso/saml/c14n.js', 'server/sso/saml/xml.js']],
  ['samlpoort.test.js', ['server/sso/saml/index.js']],
  /* saml-signedinfo-prefix -> handtekening.js: de PrefixList van SignedInfo.
     Zonder deze regel koos de motor xml.js, waar de eerste mutant de parser
     laat vastlopen ('te langzaam') en dus niets over deze toets zegt. */
  ['saml-signedinfo-prefix.test.js', ['server/sso/saml/handtekening.js']],
  /* DE MERKKERN als enige bron. Zes mutaties, zes raak -- maar niet allemaal
     tegen dezelfde toets, en dat is met opzet. merkkern.test.js kent de
     WAARDEREGELS en de STRUCTUUR (de drie consumenten lezen de definitie en
     dragen er geen kopie meer van); dat de drie er ook echt doorheen LOPEN, is
     alleen te zien aan hun eigen servertoetsen. De rechtencontrole van webmerk
     uitzetten laat merkkern.test.js dus groen -- en webplatform.test.js zakken.
     Zo hoort het: een structuurtoets die runtime-gedrag claimt, claimt te veel.

     merkkern -> tenant/merkkern.js: de hexcontrole eruit, de themalijst eruit,
     `huidig` muteren in plaats van kopieren. Alle drie raak.
     webplatform -> kern/webmerk.js, huisstijl -> kern/theater/huisstijl.js,
     journalistiek-redactie -> kern/journalistiek.js: elk de weigering
     overslaan, en elk raak. */
  ['merkkern.test.js', ['server/kern/tenant/merkkern.js']],
  /* DE ORGANISATIESTAND OP HET SCHERM. Vijf mutaties, vijf raak: alleen de
     groene vinkjes tonen (dan is het weer een badgemuur), de rechtencontrole
     op /api/tenant/status weghalen, een beschikbaarheidscijfer in het
     platformblok zetten, de extra weergaven niet sluiten bij een tabwissel, en
     Ververs weer laten gokken welk scherm er open staat. */
  ['werkstatus.e2e.js', ['public/apps/werk/status.js', 'public/apps/werk/app.js']],
  /* DE LUSSEN VAN DE WERKTAFEL op een telefoon: wereld open, erin, terug, Home.
     De module die hij het hardst beproeft is de wachtpost en het wereldlabel;
     met de hand nagetrokken (wachtpost uit -> de pagina verlaat app.html,
     kopwereld vast op living -> het label klopt niet) en door de motor
     bevestigd. */
  ['werktafel-lussen.e2e.js', ['public/shared/command/bladstand.js']],
  // De kleurproef bezoekt echte apps; muteer hun wereldtoewijzing, niet hun API-antwoorden.
  ['living-experience.test.js', ['scripts/lib/experience/compiler.js']],
  ['experience-intent.test.js', ['public/shared/experience-intent.js']],
  ['experience-dinner.test.js', ['server/kern/reservering/capaciteit.js']],
  ['experience-dinner.e2e.js', ['public/apps/foodcourt-intent.js']],
  ['reisprogramma.test.js', ['server/kern/reisuitnodiging/programma.js']],
  ['reisprogramma.e2e.js', ['public/apps/reisprogramma-editor.js']],
  ['experience-travel.test.js', ['server/kern/reisbureau.js']],
  ['travel-request-controller.test.js', ['public/shared/travel-request-controller.js']],
  ['experience-travel.e2e.js', ['public/apps/reisbureau-experience.js', 'public/shared/travel-request-controller.js']],
  ['workspace-travel-request.e2e.js', ['public/shared/interface/workspace-runtime.js', 'public/shared/interface/second-screen.js',
    'public/shared/interface/modules/travel.js', 'public/shared/interface/modules/travel-view.js']],
  ['world-palette.e2e.js', ['public/shared/rtg-world-identity.js']],
  /* KNOPPEN DIE NIET KUNNEN, ZEGGEN WAAROM. Zes plekken in een toets. De
     gedeelde kantoor-inlog lag voor de hand, maar daar overleefde de toets de
     vier mutaties: de eerste plek per operator zit in dat bestand in code die
     deze toets niet raakt. Bevestigd door de motor is de kring van Veilig
     (return-weg: dan verschijnt de reden bij een lege codenaam niet). */
  ['stilleknoppen.e2e.js', ['public/shared/veiligheid.js']],
  /* HET EDGE BLIKVELD (EDGE.md, ronde 0). De browserproef met de hand
     nagetrokken op vier plekken (de loader laadt het blikveld niet, de brug laat
     het object vallen, de controls lezen weer zelf, de agenda wijst geen
     hoofdactie aan) -- alle vier raak. De module die hij het hardst beproeft is
     het blikveld zelf. De contexttoets leest register.js als tekst in een
     nagemaakt venster, dus de motor vindt zijn module niet via require. */
  ['edgeblikveld.e2e.js', ['public/shared/edge/blikveld.js', 'public/shared/edge/blikveld-hoofdactie.js']],
  ['edgecontext.test.js', ['public/shared/adaptief/register.js']],
  /* DE METING PER CAPABILITY. Vier mutaties, vier raak: de vloer eruit (dan
     krijgt drie verzoeken een geruststellende 0,0%), routes zonder functie
     weglaten (dan klopt het totaal terwijl er iets ontbreekt), een 4xx als
     storing meetellen (dan telt elke verkeerde inlog als downtime), en een
     gooiende functiekaart laten doorslaan (dan is een fout in de CATALOGUS een
     storing in de METING). */
  ['metingcapaciteit.test.js', ['server/meting-capaciteit.js']],
  /* DE HERSTELPROEF. Vijf mutaties, vijf raak -- maar DRIE ervan overleefden
     eerst, en dat was terecht: ze gaan over dingen die via de API niet waar te
     nemen zijn. De tijdelijke werkruimte laten staan is onzichtbaar zolang er
     geen leespad naar de werkruimtebak is; `gelukt: true` hardcoderen valt niet
     op zolang elke echte proef slaagt; en een proef die nooit verloopt merk je
     pas over een halfjaar. Met een nagemaakte uitgang (toets 8, 9 en 10) zijn
     ze alle drie wel te zien. Een toets die alleen kijkt waar het licht is,
     dekt niet wat hij lijkt te dekken. Vijfde: een mislukte proef alsnog als
     bewijs tellen. */
  ['tenantherstelproef.test.js', ['server/kern/tenant/herstelproef.js', 'server/kern/tenant/bewijs-sla.js']],
  /* DE BACK-UPSTAND. Vijf mutaties, vijf raak: alles compleet noemen (dat IS de
     oude toestand -- de bewering hing aan een mapnaam), de leegtecontrole eruit,
     db.json niet openen, een leeg -wal toch als fout tellen (het valse alarm dat
     de meter waardeloos maakt), en de oudste in plaats van de nieuwste back-up
     pakken. */
  ['backupstand.test.js', ['server/backupstand.js']],
  /* Nagemeten: RTG_DOMAINS negeren laat hem zakken op de 404 van supplier, en
     nul domeinen ophangen laat hem zakken op de 401 van member. Beide in deze
     module, en beide gezakt. */
  ['domeinalleen.test.js', ['server/opzet/routes.js']],
  /* VIER TOETSEN DIE DE LIEGPOORT OVERLEEFDEN OMDAT HIJ ZE NIET RAAKT, en dat
     is precies waar de uitleg hierboven over gaat: het overleven zei niets over
     de toets en alles over de verkeerde proef. Alle vier bevatten een require
     van de helper (dus vielen ze in het servervak), maar geen van vieren leest
     iets van /api/ -- ze beproeven een module die ze zelf binnenhalen. */
  ['strenge-poort.test.js', ['test/helper.js']],
  /* DE TWEE SCHERMEN VAN RTG LINK. Ze stonden in BEWIJS.md als "overleefd", en
     dat was net als hierboven een uitspraak over de PROEF en niet over de toets:
     allebei laden ze een BROWSERmodule uit public/shared/ met een require, en de
     modulezoeker hieronder kijkt alleen naar server-paden. Er is dus nooit een
     mutatie op geschoten. Nu wel. */
  ['linkkaart.test.js', ['public/shared/linkkaart.js']],
  ['linkkoppelingenui.test.js', ['public/shared/linkkoppelingen.js']],
  /* DE TEKSTBAAN EN DE HERKENNER ERONDER (TAKEN.md 4.31). Zelfde vorm als de
     twee hierboven: ze laden een BROWSERmodule met readFileSync in plaats van
     met een require, dus de modulezoeker vindt hem niet en er schiet nooit een
     mutatie op. Zonder deze twee regels tellen ze als "niet gemeten" terwijl er
     wel een toets op staat -- en dat is precies de meter die het goede zou
     bestraffen. */
  ['meelezen.test.js', ['public/shared/meelezen.js']],
  ['spraaktekst.test.js', ['public/shared/spraaktekst.js']],
  /* De omzetting van inline stijlen (TAKEN.md 4.51). Deze toets START het script
     als kindproces -- dat is de enige manier om te toetsen wat het met een echt
     bestand doet -- en draagt dus geen require die modulesVan() kan vinden. */
  ['inlinestijl.test.js', ['scripts/inlinestijl-omzet.js']],
  /* De twee meters die op 3 september uit een met de hand getypt getal zijn
     gehaald (TAKEN.md 4.72 en 4.71). Beide toetsen starten hun script als
     kindproces -- de enige manier om de exitcode te toetsen -- en dragen dus
     geen require die modulesVan() kan vinden. */
  ['actorvormen.test.js', ['scripts/actorvormen.js']],
  ['envelopvelden.test.js', ['scripts/envelopvelden.js']],
  ['loghygiene.test.js', ['server/log.js']],
  /* storeschema-wedloop.test.js start kindprocessen die server/db/sqlite.js
     laden; de module staat daarom niet als require in de toets zelf. */
  ['storeschema-wedloop.test.js', ['server/db/sqlite.js']],
  /* Ook de paginacachetoets laadt de opslag alleen in kindprocessen; zijn
     onderwerp is de pragma in sqliteInit van server/db/sqlite.js. */
  ['sqlite-paginacache.test.js', ['server/db/sqlite.js']],
  ['genreregister.test.js', ['server/seed/genres.js']],
  ['genretoegang.test.js', ['server/kern/aanmeldingen/bedrijf.js', 'server/seed/genres.js']],
  /* VIER TOETSEN DIE OP server/db/index.js MIKTEN, en dat is 23,9 kB met de hele
     opslaglaag erin. Elk van de vier beproeft een SMALLER stuk dat die module
     alleen doorgeeft: het afkappen en de index van de transactiecollecties
     (server/db/tx/index.js) en de drieweg-samenvoeging (server/db/merge.js).
     Eenendertig schoten op de grote module raakten telkens code die deze toetsen
     niet aanroepen -- dezelfde misser als hierboven, alleen subtieler omdat het
     getal hoog is. */
  ['txkap.test.js', ['server/db/tx/index.js', 'server/db/tx/staart.js']],
  ['txindex.test.js', ['server/db/tx/index.js', 'server/db/tx/staart.js']],
  ['txgeld.test.js', ['server/db/tx/index.js', 'server/db/tx/collecties.js']],
  ['merge3.property.test.js', ['server/db/merge.js']],
  /* Elke app als eigen proces achter de poortwachter. */
  ['vloot.test.js', ['server/vloot.js']],
  /* Productiestand: demo dicht, geen dev-lekken, registreren werkt. */
  ['golive.test.js', ['server/routes/auth/account.js', 'server/server.js']],
  /* De voorcheck van de SQLite-opslag; de toets noemt de module in zijn kop. */
  ['opslag-voorcheck.test.js', ['server/db/sqlite.js']],
  /* DE TRANSACTIE- EN SAMENVOEGTOETSEN, en waarom ze "overleefden".

     Deze vier stonden als overlever in MUTATIES.json, en dat is het zwaarste
     verwijt dat deze motor kan maken: de toets legt het gedrag niet vast. Hier
     was dat niet waar. Ze laden alle vier `require('../server/db')` -- de
     ORKESTRATOR -- terwijl hun onderwerp een laag dieper woont: het afkappen en
     archiveren in db/tx/index.js, de index in db/tx/ledger.js, en de
     driewegsamenvoeging in db/merge.js. De motor muteerde dus achtentwintig keer
     een bestand waar deze toetsen niets over beweren, en noteerde vervolgens dat
     ZIJ tekortschoten.

     Dat is exact de fout die vier regels hierboven al eens is gemaakt en
     opgeschreven ("dat is de toets de schuld geven van iets wat hij niet heeft
     gedaan"). Een overlever is pas een bevinding als de mutatie het juiste
     bestand raakte; anders is het een bevinding over de toewijzing.

     Nagemeten na deze verhuizing: alle vier zakken op een echte bronmutatie in
     hun eigen module. */
  ['txkap.test.js', ['server/db/tx/index.js', 'server/db/tx/staart.js']],
  ['txindex.test.js', ['server/db/tx/index.js', 'server/db/tx/staart.js']],
  ['txgeld.test.js', ['server/db/tx/index.js', 'server/db/tx/collecties.js']],
  ['merge3.property.test.js', ['server/db/merge.js']],
  /* Zelfde soort misgreep: server/db/gidsen.js is een samenvoeglaag van
     zevenendertig regels die twee registers tot een API smeedt. Wat deze toets
     bewaakt -- de synchrone omgekeerde cache (ledenRev) die een net actief lid
     meteen op codenaam vindbaar maakt, ook voordat de INSERT geland is -- woont
     in ./ledengids.js. */
  ['ledengids-race.test.js', ['server/db/ledengids.js']],
  /* Zelfde vorm nog eens: server/kern/concern/index.js is de orkestrator van
     negentien bestanden en 2522 regels. De drie beweringen van concern.test.js
     wonen elders -- de bronplicht bij een juridisch gegeven in ./bron.js, de
     tijdmachine (een feit wordt nooit overschreven) in ./tijd.js, en de
     bestuurderswissel in ./verandering.js en ./entiteit.js. */
  ['concern.test.js', ['server/kern/concern/bron.js', 'server/kern/concern/tijd.js',
    'server/kern/concern/verandering.js', 'server/kern/concern/entiteit.js']],
  /* En nog eens: server/kern/comm/index.js voegt negentien bestanden samen.
     comm-deelnemer.test.js gaat over het correctievenster, over wie er aan een
     bericht mag komen en over intrekken -- dat woont in ./deelnemer.js en
     ./bericht.js. */
  ['comm-deelnemer.test.js', ['server/kern/comm/deelnemer.js', 'server/kern/comm/bericht.js']],
  /* DE PLAATSLAAG. plaatsdoelhek.test.js laadt server/kern/plaats/index.js, en
     dat is een samensteller zonder eigen gedrag. De regel die de toets bewaakt
     (alleen het doelhek wordt bewaard, NAVIGATIE.md N12) woont in ./waarnemen.js,
     de eis dat een nadering haar hek noemt in ./venster.js. */
  ['plaatsdoelhek.test.js', ['server/kern/plaats/waarnemen.js', 'server/kern/plaats/venster.js']],
  /* DE GELDMOTOR. Deze twee toetsen laden server/kern/pay/motorklant.js, en dat
     is sinds de samenvoeging een schil van dertig regels: twee paden, twee
     namen, klaar. De motor vond daar terecht "geen bruikbare mutatie" -- niet
     omdat de toetsen niets vastleggen, maar omdat het gedrag een laag dieper
     woont. Dat is precies waar dit register voor is.

     Nagemeten met de hand, en alle tien raak: bij motorzekering.test.js slaan de
     verwisselde storingsdrempel (elke niet-2xx als storing), een zekering die
     nooit opent, een half-open die de hele wachtrij doorlaat, een ontbrekend dak
     op de antwoordgrootte en een ontbrekende gelijktijdigheidsgrens allemaal
     aan; bij motorverbinding.test.js de verwisselde grootboekpaden, het niet
     afronden van centen, een weigering die als geslaagd telt, en het weghalen
     van de fail-closed op een ontbrekende URL. */
  ['motorzekering.test.js', ['server/kern/motorzekering.js']],
  ['motorverbinding.test.js', ['server/kern/motorverbinding.js', 'server/kern/motorzekering.js']],
  /* DE ROLLENVRAAG, vier bestanden. Deze toetsen zijn servertoetsen -- ze zetten
     twee echte partijen op en laten de een bij de ander proberen -- en de
     liegpoort kan er dus niets over zeggen. De module waar hun bewering woont is
     per bestand een andere:

       geld-rollen-school.test.js  de schoolpoort (het token wordt tegen de
                                   GEVONDEN school gehouden, niet andersom) en de
                                   twee financiele lagen die alles door g.sch
                                   opzoeken;
       geld-rollen-zaken.test.js   de horeca-rekening, waar de zaak uit de sessie
                                   komt (H(req.supplier.code)) en het rekening-id
                                   uit de body;
       geld-rollen-buiten-bank.test.js  de rechterhand, waar de scope req.session.key
                                   is en het meegestuurde id BINNEN dat dossier
                                   wordt gezocht.

     Met de hand nagemeten, alle drie raak: `if (beheer)` in plaats van
     `if (beheer && sch.token === beheer)` laat school B met de code van A binnen
     (toets 2 zakt); de factuur- en leerlingopzoeking over ALLE scholen heen laat
     B op de factuur van A boeken en die op 'voldaan' zetten (toets 3 zakt); en
     rekVan over alle zaken heen laat zaak B bij de omzet van A (toets 2 zakt). */
  ['geld-rollen-school.test.js', ['server/school/rollen.js', 'server/school/financien.js', 'server/school/financien-beheer.js']],
  ['geld-rollen-zaken.test.js', ['server/routes/supplier/horeca/rekening.js', 'server/routes/supplier/horeca/betalen.js']],
  ['geld-rollen-buiten-bank.test.js', ['server/routes/member/rechterhand.js']],
  ['geld-rollen-werkruimte.test.js', ['server/bedrijf/index.js', 'server/bedrijf/it.js']],
  /* De noodrem. De toets zet echte inlogpogingen op een echte server, dus de
     liegpoort kan er niets over zeggen; het gedrag woont in de teller van
     server/beveiliging.js en in de bron die server/server.js meegeeft.
     Met de hand nagemeten, beide raak: `.map(m => m.sleutel)` terugzetten laat
     toets 2 zakken (een aanvaller sluit het huis weer), en de drempel
     onbereikbaar hoog zetten laat toets 3 zakken (dan is de noodrem weg). */
  ['noodrem-bron.test.js', ['server/beveiliging.js', 'server/server.js']],
  /* De zesde rollenvraag. De grendel is profielVan() -- een token wordt BINNEN
     het gezin gezocht -- en de rem tegen het raden van een gezinscode staat in
     foundation/basis.js. Met de hand nagemeten en raak: profielVan over alle
     gezinnen heen laten zoeken laat toets 2 zakken. */
  ['geld-rollen-gezin.test.js', ['server/foundation/gezinshulp.js', 'server/foundation/basis.js']],
  /* De dekkingsmeter start als KINDPROCES (hij is een CLI, geen module), dus zijn
     toets noemt hem nergens in een require en de motor meldde "geen module
     gevonden". Dat is dezelfde grens als bij de schermtoetsen hieronder. */
  ['dekking.test.js', ['scripts/dekking.js']],
  /* TLS aan of uit, in de hele server en in de poortwachter. Drie mutaties met
     de hand nagetrokken en alle drie raak: het schema in de opstartmelding
     (luister.js), het maken van de TLS-server (web/index.js) en de schakelaar van
     de poortwachter (trio.js). web/index.js staat vooraan omdat die de zwaarste
     bewering draagt -- praat hij echt https. */
  ['tls-boot.test.js', ['server/web/index.js', 'server/opzet/luister.js', 'server/trio.js']],
  /* DE GEVEL-OVERLEVERS. Deze toetsen laden een index.js die alleen delen aan
     elkaar knoopt of her-exporteert; de logica die ze vastleggen woont in de
     delen ernaast, en die zag de motor dus nooit. Per toets staat hier de
     module die hij echt op de proef stelt, in de volgorde van de zwaarste
     bewering -- en elke regel is daarna door de motor BEVESTIGD (gezakt), naar
     de afspraak hierboven: een geraden module geeft de toets de schuld van de
     lijst. */
  ['concern.test.js', ['server/kern/concern/tijd.js', 'server/kern/concern/graaf.js', 'server/kern/concern/scope.js', 'server/kern/concern/readiness.js', 'server/kern/concern/uitnodiging.js', 'server/kern/concern/index.js']],
  ['comm-deelnemer.test.js', ['server/kern/comm/deelnemer.js', 'server/kern/comm/index.js']],
  ['scriptbundel.test.js', ['server/middleware/scriptbundel-rij.js', 'server/middleware/scriptbundel.js']],
  /* Vier servertoetsen die de liegpoort overleefden omdat hun bewering niet
     over API-antwoorden gaat: het genre-register en de toegangsstand (een
     waarheid in seed/kern), de loghygiene (wat er in het LOG staat) en de
     strenge poort (de bewaker in test/helper.js zelf). Een eigen module wint
     van de liegpoort -- zie de kop van isServerToets. */
  ['genreregister.test.js', ['server/seed/genres.js']],
  ['genretoegang.test.js', ['server/kern/aanmeldingen/bedrijf.js', 'server/seed/genres.js']],
  ['loghygiene.test.js', ['server/log.js', 'server/routelog.js']],
  ['ledengids-race.test.js', ['server/db/ledengids.js', 'server/db/gidsen.js']],
  /* Twee servertoetsen uit de samenvoeging van 6 september 2026 die de
     liegpoort overleefden omdat ze geen /api/-antwoord lezen: de foutmelder-
     dekking haalt SCHERMEN op en kijkt of de injectie erin zit (de bewering
     woont in kopinjectie.js), en paginaroutes toetst of de routes BUITEN /api/
     aan de app hangen (bureaublad() in voordeur.js en de bundelroutes in
     poortwachters.js). Beide met de hand zien zakken: de foutmelder-tag uit de
     injectie halen -> beide beweringen rood; dat is de mutatie die de motor
     hieronder herhaalt. */
  ['foutmelder-dekking.test.js', ['server/middleware/kopinjectie.js']],
  ['paginaroutes.test.js', ['server/middleware/voordeur.js', 'server/opzet/poortwachters.js']],
  /* SCHERMTOETSEN, en dat is nieuw. De motor haalde altijd alleen *.test.js op,
     dus de 85 *.e2e.js-bestanden waren structureel onmeetbaar -- en dat maakte
     toetsenNietGemeten een meter die het SCHRIJVEN van een schermtoets bestrafte.
     Er is geen motorwijziging voor nodig: een los meegegeven bestand wordt al
     aangenomen (zie de regel bij `losse` verderop), het ontbrak alleen aan een
     module om te muteren -- een e2e-toets requiret zijn pagina niet, hij opent
     hem als URL.

     Wat hier staat is per toets de browsermodule die hij echt op de proef stelt,
     en alleen de regels die ik ook door de motor heb laten BEVESTIGEN. Een
     geraden module levert een 'overleefd' en dan krijgt de toets de schuld van
     wat de lijst fout heeft; dat is bij de servertoetsen al een keer gebeurd.

     Het is geen standaardronde: een browsertoets kost minuten per operator, dus
     alle 85 meten is een kwestie van looptijd en niet van ontbrekend gereedschap.
     De weg staat open, per bestand, met de bevestiging als voorwaarde. */
  /* camerascherm toetst wat de PAGINA doet met de camera, niet wat de server
     antwoordt -- hij overleefde de liegpoort, en dat zei niets over de toets. Met
     deze regel gaat hij door de bronmutatie op de mediapoort. Bevestigd.

     deur.e2e.js staat hier BEWUST NIET: die leest echt van /api/ en zakt gewoon op
     de liegpoort (gemeten). Een regel toevoegen die niets toevoegt, zou de lijst
     onbetrouwbaar maken -- elke regel hier hoort een uitspraak te zijn die de
     standaardweg niet al doet. */
  ['camerascherm.e2e.js', ['public/shared/media.js']],
  /* Deze toets leest de policy in het echte HTML-document en controleert de
     browserherkenner; hij leest geen API-antwoord. De liegpoort raakt dus niet
     zijn bewering. Muteer de serverpolicy die voor het appscript wordt geladen. */
  ['browser-ai-vrij-spraak.e2e.js', ['server/middleware/ai-browser-beleid.js']],
  /* De zoekindex van de Toestelkluis leeft helemaal in de BROWSER (OPFS) en
     raakt /api/ nooit: de liegpoort kan hem niet raken, dus die "overleefde" zei
     niets over de toets. De bronmutatie op kluisindex.js wel. Bevestigd. */
  ['toestel-kluisindex.e2e.js', ['public/shared/toestel/kluisindex.js']],
  /* De Studio Pro bewerkt een echte foto en video in de BROWSER: canvas,
     ongedaan/opnieuw, keyframes en de master-export lopen door RTGMediaEditor
     en raken /api/ niet, dus de liegpoort zei niets over deze toets. De motor
     in studio-pro-engine.js wel. Bevestigd: ===->!==#0 laat hem zakken. */
  ['media-studio-pro.e2e.js', ['public/apps/media/studio-pro-engine.js']],
  /* `rtg dev` draait zijn eigen gastheer op een eigen poort, dus de liegpoort
     van de RTG-server zat naast zijn onderwerp. Wat hij beproeft is de
     gastheer in scripts/rtg-dev.js (de cel, de brug, de weigering met velden).
     Bevestigd: ===->!==#0 (het bestand van de app opzoeken) laat hem zakken. */
  ['rtg-dev.e2e.js', ['scripts/rtg-dev.js']],
  /* De schermranden meten de UITKOMST in de browser (overloop, de Adaptive
     Edge en zijn wereldpaneel); er gaat geen antwoord van /api/ in om dat de
     liegpoort kan raken. De Edge start alleen op zijn kern: zonder
     RTGAdaptiveEdgeCore wordt rtgAdaptiveReady nooit gezet en wacht de toets
     vergeefs. Bevestigd: ===->!==#0 in de exportregel laat hem zakken
     (page.waitForFunction, 30 s), en met de hand nagedaan met dezelfde uitslag. */
  ['website-screen-edges.e2e.js', ['public/shared/rtg-adaptive-edge-core.js']],
  /* De verdiepingsreis opent elf nieuwe schermen en gebruikt op elk scherm de
     eerste betekenisvolle bediening. De intake van de Decision Room is de
     zwaarste eerste schakel: zonder de klikafhandeling komt de dialoog niet in
     beeld en stopt de reis meteen. Bevestigd door de gerichte mutatieronde;
     `!==` omkeren in die afhandeling laat de browsertoets zakken. */
  ['verdiepende-schermen.e2e.js', ['public/apps/decision-room.js']],
  /* De bestemmingsproef draait bezoek() uit scripts/appwerkt.js tegen een
     eigen kleine server zonder /api/, dus de liegpoort raakte hem niet en
     noemde hem "overleefd". Zijn onderwerp is het oordeel op de LANDING:
     alias, andere capability, verkeerd geadresseerd. Bevestigd door de motor:
     `===` omkeren in scripts/lib/bestemming.js laat hem zakken. */
  ['appwerkt-bestemming.e2e.js', ['scripts/lib/bestemming.js', 'scripts/appwerkt.js']],
  /* De leegte-meting zet haar eigen bladen met setContent en raakt /api/
     nooit; de liegpoort zei dus niets. Wat hij beproeft is de meting die in de
     pagina draait, mob.BRON uit scripts/mobielkeuring.js. Bevestigd door de
     motor: `&&` -> `||` daarin laat hem zakken (zevende poging). */
  ['leegtemeting.e2e.js', ['scripts/mobielkeuring.js']],
  /* De wereldverhalen draaien lokaal in de browser en sturen met opzet niets
     naar /api/ (de toets eist nul schrijfverzoeken), dus de liegpoort liet hem
     ongemoeid. Bevestigd door de motor: storyline-world.js kreeg een mutatie en
     overleefde die, `&&` -> `||` in storyline-stage.js laat hem zakken. */
  ['storyline-worlds.e2e.js', ['public/site/storyline-world.js', 'public/site/storyline-stage.js']],
  /* De WerkOS-schil laadt public/shared/werkos.js met addScriptTag in een
     eigen setContent-pagina, zonder server en zonder /api/: de liegpoort kon
     hem niet raken. Bevestigd door de motor: return-weg in werkos.js laat hem
     zakken (zesde poging). */
  ['werkos-schil.e2e.js', ['public/shared/werkos.js']],
  /* DE LIEGPOORT ZIT IN DEZE TOETS ZELF: liegend-scherm start zijn server al
     met RTG_LIEG=/api/, dus de liegpoort van de motor verandert niets aan wat
     hij ziet en "overleefd" zei niets over de toets. Zijn oordeel komt uit
     scripts/lib/schermleugen.js (vindKlachten en vergelijk); een bronmutatie
     daarin laat hem zakken. Bevestigd door de motor. */
  ['liegend-scherm.e2e.js', ['scripts/lib/schermleugen.js']],
  /* De toestelrekenlaag rekent in de BROWSER en raakt /api/ nergens: hij haalt
     alleen /toestel/manifest.json en de artefacten op, dus de liegpoort zat
     naast zijn onderwerp. Wat hij beproeft zijn de poorten (welke kandidaat
     wint, en waarom een externe wordt uitgesloten), de rekenaar (grendel, cel,
     plafond) en de opslag (geen download zonder tik). Bevestigd door de motor:
     `===` omdraaien in poorten.js laat hem zakken (pas na de herkansing met
     --test-force-exit, want de bevroren-klok van de toets wacht 60 s). */
  ['toestel.e2e.js', ['public/shared/toestel/poorten.js', 'public/shared/toestel/rekenaar.js',
    'public/shared/toestel/opslag.js']],
  /* De werkruimte bewaart haar kamers in localStorage en niet op de server:
     bewaarRuimte, sluit en het terughalen draaien in de schil zelf, dus een
     liegende /api/ raakt niet wat hij beweert. Zijn onderwerp is RTGSchil in
     public/shared/rtg-schil.js (de gebundelde vorm die de pagina laadt; de
     delen in rtg-schil/ zijn los geen programma). Bevestigd door de motor. */
  ['werkruimte.e2e.js', ['public/shared/rtg-schil.js']],
  /* DE BROWSERPOORT start geen server en leest geen /api/: hij vraagt alleen
     of de browserzoektocht in test/helper.js een antwoord geeft (en onder
     RTG_E2E_STRICT=1 of die browser ook start). De liegpoort zat dus naast zijn
     onderwerp. Bevestigd door de motor, in de diepe ronde: return-weg in
     laadPlaywright (`return mod` -> undefined) laat hem zakken. */
  ['browserpoort.e2e.js', ['test/helper.js']],
  /* i18n-auto laadt de automatische vertaallaag met vm.runInNewContext en heeft
     daar dus geen require voor. Zonder deze regel mat de motor alleen
     server/lib/ui-bronnen.js -- de module van EEN van de zes beweringen -- en
     noemde de toets daarna 'overleefd', terwijl vier beweringen over de
     browsermodule gaan die hij nooit heeft aangeraakt. Bevestigd door de motor:
     met deze regel zakt hij. Gevonden bij het inhoudelijk nalopen van de
     overlevers (TAKEN.md 4.53). */
  ['i18n-auto.test.js', ['public/shared/i18n/i18n-00.js', 'server/lib/ui-bronnen.js']],
  /* Het grootboek op sqlite. De toets draait een rit-bestand als kindproces,
     en dat requiret server/db -- vandaar dat de scanner niets zag. */
  ['txledger-sqlite.test.js', ['server/db/tx/index.js', 'server/db/index.js']],
  /* De luie payBoekingen-index: het differentieel draait in kindprocessen
     (test/txindex-lui-rit.js). Het onderwerp is het luie pad in
     server/db/tx/index.js en de vlag in server/db/tx/namen.js, niet de
     orkestrator server/db/index.js die de toets ook laadt. */
  ['txindex-lui.test.js', ['server/db/tx/index.js', 'server/db/tx/namen.js']],
  /* Deze toets start twee kindprocessen en raakt daardoor geen module via een
     gewone require. De atomaire revisie en rollback zitten in dit SQLite-slot. */
  ['collectie-transactie-sqlite.test.js', ['server/db/collectie-sqlite.js']],
  /* De toets requiret eerst de mutatietracker (hij vult er een echte data-boom
     mee) en pas daarna de code die hij bewaakt. Zonder deze regel muteerde de
     motor de tracker en zakte de toets daarop -- waar, maar het bewijs hoort te
     gaan over het BEREIK van een duurzame bundel en niet over het hulpmiddel.
     Bevestigd door de motor: met deze regel muteert hij bundelbereik.js. */
  ['bundelbereik.test.js', ['server/db/bundelbereik.js', 'server/db/bijeen.js']],
  /* De slag-unshift. De toets requiret alleen de tracker, die de slag laadt;
     de scanner zag de nieuwe module dus niet. Eerst de slag zelf (zijn
     wachten en de finally), dan de twee haken in de tracker. */
  ['mutatietracker-unshift.test.js', ['server/db/mutatietracker-slag.js', 'server/db/mutatietracker.js']],
  /* De afgeleide collectiegrootte. De toets laadt beide modules met
     require.resolve (hij maakt er een tweede exemplaar van als tweeling), en
     die vorm ziet de scanner niet. Eerst de afleiding zelf (zetVerschil en
     wegVerschil met hun wachten), dan meldNa in de tracker. */
  ['mutatietracker-lengte.test.js', ['server/db/mutatietracker-slag.js', 'server/db/mutatietracker.js']],
  /* Het voorvoegsel van het snelpad. De toets laadt naast het bewijs ook de
     keuring, de opslag, de tracker en de betaalketen, elk als hulpmiddel. Het
     onderwerp zijn de voorwaarden in het bewijs en de aanroep in beslis(). */
  ['collectie-voorvoegsel.test.js', ['server/db/collectie-snelpad-bewijs.js', 'server/db/collectie-snelpad.js']],
  /* De facade componeert de Partnerstudio; het gedrag zit bewust in deze
     deelmodules. Muteren van alleen de dunne facade meet dus niet de workflow. */
  ['magnaat-partnerstudio.test.js', [
    'server/kern/magnaat-partnerstudio-basis.js',
    'server/kern/magnaat-partnerstudio-bedrijf.js',
    'server/kern/magnaat-partnerstudio-training.js',
    'server/kern/magnaat-partnerstudio-publicatie.js',
    'server/kern/magnaat-partnerstudio-relaties.js'
  ]],
  /* De rekenmotor van RTG Office draait in de BROWSER; de toets laadt de
     bestanden los in met een uitgerekend pad, dus zonder require-regel. */
  ['office-blad.test.js', ['public/shared/rekenmotor.js', 'public/shared/rekenfuncties.js']],
  /* Het randenstelsel wordt als browsercode en tekstuele ontwerpcontracten
     geladen. De require-scanner kan die productbronnen daarom niet zelf zien;
     deze drie modules dragen de wereldcatalogus, bediening en functiebibliotheek. */
  ['edge-system.test.js', [
    'public/shared/rtg-edge-worlds.js',
    'public/shared/rtg-edge-system.js',
    'public/shared/rtg-edge-library.js'
  ]],
  /* De appbalktoets leest browsercode via fs; dezelfde bron hoort ook bij
     de mutatieproef, anders blijft deze toets ongemeten. */
  ['beproeving-contract.test.js', ['scripts/verhalen.js']],
  ['navigatieproef.test.js', ['public/shared/plek.js', 'public/apps/navigatie-zoek.js', 'public/apps/navigatie-bediening.js', 'public/apps/navigatie-start.js']],
  /* De moveproef toetst twee dingen die geen require() zijn: het INSTRUMENT
     (scripts/moveproef.js) en het SCHERM. modulesVan() ziet daardoor niets en
     noteerde 'geen module gevonden' -- niet te meten, terwijl de beweringen
     wel degelijk kunnen zakken (vier zijn er met de hand op nagemeten). */
  ['moveproef.test.js', ['public/apps/move.html', 'scripts/moveproef.js']],
  ['rtg-edge-appbar.test.js', ['public/shared/rtg-edge-appbar.js', 'public/shared/rtg-edge-smart-menu.js']],
  /* Deze statische regressietoets leest de gedeelde aanraakmaat en de twee
     concrete mobiele correcties rechtstreeks met fs. Zonder expliciete
     bronkoppeling ziet de require-scanner geen productmodule en zou het nieuwe
     veiligheidsbewijs als ongemeten meetellen. De gerichte mutatieronde moet
     deze koppeling bevestigen voordat de uitslag als bewijs geldt. */
  ['premium-raakdoelen.test.js', [
    'public/ds/componenten/basis.css',
    'public/shared/rtg-editorial-v4.css',
    'public/shared/rtg-experience-2026.css',
    'public/apps/muziek-heritage.css',
    'public/ds/tokens.css',
    'public/apps/life.html'
  ]],
  /* Deze regressietoets raakt drie achtergrondschrijvers via hun facades en
     een directe meter-import. modulesVan() ziet daardoor alleen de dunne
     gevels, terwijl de geteste retry-, pending- en serialisatielogica hier
     woont. De gerichte mutatieronde bevestigt deze koppeling voordat zij als
     meetbewijs geldt. */
  ['achtergrondcollecties.test.js', [
    'server/kern/kosten/meterbatch.js',
    'server/kern/kosten/meter.js',
    'server/kern/rtgai.js',
    'server/kern/zelfzorg/index.js'
  ]],
  /* De mediapoort zoals een browser hem ervaart: op een LAN-adres de reden
     "onveilig", in een kader het allow-recht, een weigering met haar oorzaak.
     Dat is gedrag van RTGMedia en geen /api/-antwoord, dus de liegpoort zei
     niets over hem. Bevestigd door de motor: !== -> === in media.js laat hem
     zakken. */
  ['media.e2e.js', ['public/shared/media.js']],
  /* De blinde vlek zoekt structuurfouten in de PAGINA'S en niet in een module.
     Hij staat er met een kandidaat en niet met een reden, omdat ik niet ga
     beweren dat het onmeetbaar is voordat de motor het heeft geprobeerd:
     routing.js bepaalt welk bestand een URL oplevert, en dat is het dichtste
     bij een module die deze toets echt nodig heeft. Blijft hij overleven, dan
     is dat de uitslag en hoort er een reden te komen in plaats van een gok. */
  ['blindevlek.test.js', ['server/web/routing.js']],
  /* De haakpunten van de auditlaag start EEN keer een server, alleen om te
     zien dat het laden van de hele laag met haken ERBIJ niets raakt; daarvoor
     haalt hij ./helper, en daarmee gaf de serverheuristiek hem de liegpoort.
     Hij leest geen /api/-antwoord, dus die "overleefde" zei niets (CI op
     672c2f28, mutatiedekking.test.js). Zijn bewering woont in ongemoeid() van
     audit-vorm, en daarna in afgeleid() van audit-projectie en het
     stukgeheugen dat erop leunt. */
  ['audit-haakpunten.test.js', ['server/db/audit-vorm.js', 'server/db/audit-projectie.js', 'server/lib/stukgeheugen.js']]
]);

/* TOETSEN WAAR EEN BRONMUTATIE NIETS OVER ZEGT, met de reden en het aantal
   pogingen erbij.

   Deze vier stonden eerst in EIGEN_MODULE met een module die ik erbij had
   bedacht. De motor heeft ze alle vier geprobeerd en ze overleefden -- en dan is
   "overleefd" het verkeerde woord: dat betekent "de toets legt het gedrag niet
   vast", terwijl hier MIJN TOEWIJZING fout was. Ze zo laten staan is de toets de
   schuld geven van iets wat hij niet heeft gedaan, precies waar de kop van
   proefPuur voor waarschuwt.

   Ze krijgen daarom een eigen staat die als NIET GEMETEN telt en niet als
   overlever. Dat houdt toetsenOngevoeligPct eerlijk en laat toetsenNietGemeten
   zeggen wat waar is: deze motor kan hier niets over zeggen.

   Elke reden noemt hoeveel mutaties er zijn geprobeerd, want een reden zonder
   poging is een vermoeden. */
const GEEN_BRONMUTATIE = new Map([
  /* Toetsen die een stuk schermbron als tekst knippen en uitvoeren. De motor
     vindt daar geen bruikbare plek; op 29 december 2026 met de hand gemuteerd in een
     aparte werkboom en teruggezet, en elke wijziging liet de toets zakken. */
  ['widget-comm-bronsignaal.test.js', 'de bron staat in public/apps/comm.html; d.ok === true omkeren laat een toets zakken, /api/comm/wis uit de lijst halen ook'],
  ['widget-notitie-bronsignaal.test.js', 'app-01.js is een deelbestand dat los niet ontleedt; b.ok === true omkeren laat 2 toetsen zakken, de sessiecontrole altijd waar maken 1'],
  ['uitloggen-werksleutels.test.js', 'voert de uitlogfunctie uit het scherm uit tegen een nagemaakte opslag; ' +
    'de bron is een rij sleutelnamen en geen operator raakt die. Met de hand driemaal raak: rtg_pda_token en ' +
    'rtg_werk_sessie in de deelbron laten elk toets 1 zakken, rtg_pda_token in de bundel laat toets 2 zakken. Op 29 december 2026: ' +
    'meldAf uit de uitlogfunctie laat toets 1 zakken, de afmeldregel uit server/opzet/lid-auth.js laat toets 3 zakken'],
  /* Het onderwerp is een shellscript, en de operatoren kennen alleen JavaScript. Op
     27 december 2026 met de hand gemuteerd en teruggezet. */
  ['livebeheer.test.js', 'scripts/docker/live.sh is een shellscript; ieder script toelaten bij `beheer` laat toets 2 zakken, de opdracht stop-app hernoemen laat 3 en 4 zakken'],
  /* Presentatiecontracten lezen vooral letterlijke DOM-, CSS- en eigenaarregels.
     De generieke rekenoperatoren raakten die contracten niet. Op 5 november
     2026 zijn daarom elf gerichte handmutaties uitgevoerd en teruggezet; elke
     genoemde wijziging liet uitsluitend de bijbehorende toets rood worden. */
  ['borden-presentatie.test.js', 'CSS-contract; alle min-block-size: var(--ds-doel) vervangen door 1px laat de toets zakken'],
  ['deelmenu-ds.test.js', 'DOM-contract; ds-deelmenu-knop in de bron hernoemen laat de toets zakken'],
  ['focus-presentatie.test.js', 'CSS-contract; alle :focus-visible-selectors hernoemen laat de toets zakken'],
  ['instellingen-actuele-ds.test.js', 'DOM-contract; ds-instellingen in de bron hernoemen laat de lifecycletoets zakken'],
  ['leverancier-overlays-presentatie.test.js', 'CSS-contract; alle safe-area-inset-bottom-verwijzingen hernoemen laat de toets zakken'],
  ['public-platform-owner.test.js', 'DOM-contract; document.createElement img vervangen door video laat de mediatoets zakken'],
  ['rahulpoort-presentatie.test.js', 'CSS-contract; alle :focus-visible-selectors hernoemen laat de toets zakken'],
  ['scanknop-presentatie.test.js', 'CSS-contract; alle safe-area-inset-top-verwijzingen hernoemen laat de toets zakken'],
  ['teamcall-presentatie.test.js', 'CSS-contract; alle safe-area-inset-bottom-verwijzingen hernoemen laat de toets zakken'],
  ['werkos-presentatie.test.js', 'CSS-contract; alle safe-area-inset-bottom-verwijzingen hernoemen laat de toets zakken'],
  ['zaakcommand-presentatie.test.js', 'CSS-contract; alle :focus-visible-selectors hernoemen laat de toets zakken'],
  /* De generieke operatoren raakten geen van de letterlijke CSS-contracten:
     122 geldige mutaties overleefden op 11 november 2026. Twee gerichte
     handmutaties zijn daarna afzonderlijk uitgevoerd en teruggezet:
     --ds-doel 48px -> 47px en Life min-width 0 -> 1px lieten de toets beide
     rood worden. */
  ['premium-raakdoelen.test.js', 'letterlijke CSS-contracten; 122 generieke mutaties raakten geen assertion, handmutaties --ds-doel 48px -> 47px en Life min-width 0 -> 1px laten de toets zakken'],
  /* Statische scherm- en broncontracten zonder rechtstreeks requirepad. Ook
     deze zijn op 5 november 2026 gericht gemuteerd en na iedere proef hersteld. */
  ['aankomst-chauffeur-voorzijde.test.js', 'HTML-contract; data-ds-schermtype taak hernoemen laat de toets zakken'],
  ['beginscherm.test.js', 'routecontract; wallet.js in geld.html hernoemen laat de toets zakken'],
  ['canvas.test.js', 'browsercontract; var MAX van 3 naar 4 laat de canvastoets zakken'],
  ['clipdeler.test.js', 'exportcontract; RTGClipDeler.start op null zetten laat de toets zakken'],
  ['command-router.test.js', 'routercontract; RTGAppDirectoryCommand hernoemen laat de toets zakken'],
  ['decision-room.test.js', 'HTML-contract; data-dr-paneel agenda hernoemen laat de toets zakken'],
  ['eten-uitgaan-voorzijde.test.js', 'wereldcontract; rtg-night-discover in foodcourt hernoemen laat de toets zakken'],
  ['foundation-geld-later.test.js', 'tekstcontract; de Vandaag-belofte verwijderen laat de toets zakken'],
  ['foundation-gezondheid-welzijn.test.js', 'tekstcontract; de Stap-voor-stap-belofte verwijderen laat de toets zakken'],
  ['foundation-hulp-zorg.test.js', 'tekstcontract; de meebewegende-hulpbelofte verwijderen laat de toets zakken'],
  ['foundation-leren-groei.test.js', 'tekstcontract; Vandaag een stap verder verwijderen laat de toets zakken'],
  ['foundation-meedoen-ontdekken.test.js', 'tekstcontract; de welkom-belofte verwijderen laat de toets zakken'],
  ['foundation-samen-thuis.test.js', 'tekstcontract; Samen begint met overzicht verwijderen laat de toets zakken'],
  /* De crashherkenning van de meetronde (scripts/lib/valom.js) is een regex en
     een `||`; geen van de vier operatoren komt erin voor (0 pogingen, 28
     september 2026). Met de hand gemeten: `fout || ''` -> `fout && ''` laat
     toets 1 zakken, en de oorspronkelijke kapotte auditproef (dubbele
     declaratie van `stempel`) laat toets 2 zakken. Beide daarna teruggezet. */
  ['meetronde.test.js', 'regex plus ||, geen operator van de motor (0 pogingen); handmutatie || -> && laat toets 1 zakken, en de kapotte auditproef laat toets 2 zakken'],
  /* De vluchten van de idem-poort (server/lib/idem-vlucht.js) bestaan uit een
     Map, een belofte en een eenmaal-grens; geen operator van de motor past (0
     pogingen, 18 oktober 2026). Met de hand gemeten en daarna teruggezet: de
     eenmaal-grens `if (afgerond) return;` weg laat toets 2 zakken (een late
     afronder wiste de nieuwe vlucht onder dezelfde sleutel), en
     `inVlucht.delete(id)` weg laat toets 1 en 3 zakken. Eigenaarsbesluit van
     18 oktober 2026: een uitzondering met reden, geen code herschreven voor de
     meter. */
  ['idem-vlucht.test.js', 'Map plus belofte plus eenmaal-grens, geen operator van de motor (0 pogingen); handmutatie zonder eenmaal-grens laat toets 2 zakken, zonder inVlucht.delete toets 1 en 3'],
  /* Deze broncontracten lezen HTML/tekst via fs. TALEN is alleen hun noemer;
     diens migratieversie muteren raakt de tekstbewering niet. Op 20-09-2026
     afzonderlijk gemeten: AI in de paginatitel respectievelijk een ontbrekende
     fragmentkaart laat precies de bijbehorende toets zakken, met groene
     nulmetingen. Beide mutaties zijn daarna teruggezet. */
  ['website-text-style.test.js', 'tekstcontract; handmutatie AI in de paginatitel laat exact de publieke-webteksttoets zakken; vier toetsen in de nulmeting groen'],
  ['website-codeproof.test.js', 'HTML-contract; handmutatie van een fragmentklasse laat exact de zes-kaartenbewering zakken; drie toetsen in de nulmeting groen'],
  /* Deze bedieningstoetsen bewaken letterlijke HTML-contracten. De generieke
     operatoren veranderen geen tekst binnen tekenreeksen: 236 respectievelijk
     93 geldige bronmutaties overleefden daarom zonder het contract te raken.
     Op 29 oktober 2026 zijn de relevante contracten afzonderlijk gemuteerd en
     teruggezet: aria-haspopup="dialog" -> "menu" laat sitemaker-context zakken;
     de klasse js-asintrek verwijderen laat app-main-bediening zakken. */
  ['sitemaker-context.test.js', 'letterlijk HTML-contract; 236 generieke mutaties raakten geen tekenreeks, handmutatie dialog -> menu laat de dialoogbewering zakken'],
  ['app-main-bediening.test.js', 'letterlijke browsercontracten; 93 generieke mutaties raakten geen tekenreeks, handmutatie zonder js-asintrek laat de Assets-bewering zakken'],
  /* DE AFBOUWWET WOONT IN scripts/, EN DAAR KOMT DEZE MOTOR NIET.

     Beide toetsen gaan over scripts/lib/afbouw-afloop.js en scripts/afbouw-slot.js.
     modulesVan() zoekt servermodules; die vindt hij hier niet, en "geen module
     gevonden" is dan een uitspraak over de MOTOR en niet over de toets.

     Met de hand nagetrokken op 13 september 2026, vijf mutaties, alle vijf raak
     -- en dat is geen formaliteit: mutatie 1 en 3 vonden een ECHT gat en zijn de
     reden dat deze twee toetsen bestaan in hun huidige vorm.

       1. de hartslag uit (kring alleen bij een nette afloop)   -> afbouwketen zakt
       2. magStarten() schrijft ABORTED over een dode RUNNING   -> afbouwketen zakt
       3. herstel() mag ook PASSED schrijven                    -> afbouwketen zakt
       4. pak() opent de ronde VOOR het slot binnen is          -> afbouwketen zakt
       5. een zombie telt weer als levend werk                  -> afbouwafloop zakt (2x)

     Mutatie 4 legde bovendien iets bloot dat geen van beide toetsen over zichzelf
     wist: bij een zakkende bewering bleven de gespawnde processen leven, en
     `spawn` houdt de event loop van de ouder open -- dus HING de suite in plaats
     van te zakken. Een toets die bij een defect hangt draagt geen diagnose en
     leest in de CI als een flake. De opruimer in afbouwketen.test.js is daarop
     het antwoord, en is zelf met mutatie 4 nagemeten: zakt wel, laat nul
     processen achter. */
  /* DEZELFDE KLASSE, EEN DAG LATER: deze toets is de RATEL onder
     OMZETPROEF.json. Hij leest een register en raakt geen servermodule, dus
     modulesVan() vindt niets en "geen module gevonden" zou hier een uitspraak
     over de motor zijn in plaats van over de toets.

     De faalklasse is met de hand nagetrokken op 13 september 2026, elf
     mutaties op een kopie van het register, alle elf raak -- inclusief de twee
     die ertoe doen: een BEVINDING stil op `gesloten` zetten (B1) en de vorm van
     een terugstorting stil van `wissen` in iets anders veranderen (B2). Dat is
     precies waar deze tand voor bestaat: een bevinding die verdwijnt zonder dat
     iemand een besluit nam, is de stilste faalvorm van deze laag. */
  ['omzetproef.test.js', 'ratel op een register; elf handmutaties, alle elf raak -- waaronder de twee bevindingen stil wegpoetsen'],
  ['afbouwafloop.test.js', 'de afbouwwet woont in scripts/ en niet in server/; vijf handmutaties, alle vijf raak (zie de kop hierboven)'],
  ['afbouwketen.test.js', 'idem, met echte processen; de vijf handmutaties vonden er twee echte gaten mee (hartslag, PASSED-only)'],
  /* De paginascan is een CENSUS: elke pagina in public/ open, en per pagina
     geen onafgevangen fout, een titel, een taal, inhoud en geen 404 op een
     eigen bestand. Hij staat aan geen enkele module vast, en zijn nulmeting
     duurt langer dan het budget van de motor: met public/shared/basis.js als
     module (de basislaag die op bijna elke pagina laadt) kwam al de nulmeting
     als 'te langzaam' terug (0 mutaties geprobeerd, 4 oktober 2026). Met de
     hand nagetrokken op beide assen, op een groene nulmeting: in basis.js
     document.body.setAttribute -> zetAttribuut laat hem zakken op de
     onafgevangen TypeError, en in apps/app.html src="/shared/meelezen.js" naar
     een bestand dat niet bestaat laat hem zakken op de 404. Beide teruggezet. */
  /* De deelmenuwacht zet /shared/deelmenu.js op een kale pagina die geen /api/
     leest. De motor probeerde drie mutaties in public/shared/deelmenu.js: de
     twee returnwaarden van start() overleefden (die voeden alleen de teller van
     vergeefse pogingen), en `===` -> `!==` in de id-ontdubbeling maakte een
     eindeloze lus IN de pagina, zodat de toets bleef hangen ('te langzaam').
     Wat hij bewaakt is een letterlijke optie, `subtree: true`, en daar komt
     geen operator. Met de hand nagetrokken op 4 oktober 2026: `subtree: false`
     laat toets 1 zakken (de wacht wordt niet wakker, wachtTot loopt af) en
     toets 2 blijft groen. Daarna teruggezet. */
  /* De waarheidstoets leest operationele claims in HTML en letterlijke
     antwoordteksten. De mechanische JS-operatoren raken dat soort leugen niet
     en overleefden 52 irrelevante mutaties. Handmatig een vaste Kyoto-claim
     terugbrengen liet de eerste toets wel direct zakken. */
  ['heritage-truth.test.js', 'inhoudscensus; een teruggebrachte vaste Kyoto-claim liet de waarheidstoets zakken'],
  /* De gewone mutator kent geen browser-DOM en de schermmutator kan de
     route.pad-tabel van deze viervoudige matrix niet statisch volgen. De
     foutklasse is wel echt nageproefd: een tijdelijke 200vw-dashboardbreedte
     liet de 320/390/desktopmatrix zakken (13 toetsen, geen skip of time-out). */
  ['world-dashboard.e2e.js', 'browsermatrix; handmutatie naar 200vw liet de echte wereldviewporttoets zakken'],
  /* De geheimkanarie meet LEKKEN en geen antwoordinhoud (#523): een liegende /api/
     lekt geen kanarie, dus de liegpoort overleeft hem terecht. Met de hand
     nagetrokken op 11 oktober 2026: scan() in scripts/lib/geheimkanarie.js die altijd
     [] teruggeeft, liet de toets zakken op zijn eigen uitslaande meter. Teruggezet. */
  ['geheimkanarie.test.js', 'lekscanner; een blinde scan() liet de toets zakken op de eigen ijking'],
  /* Deze twee toetsen bewaken CSS-contracten. De mutatiemotor kan alleen JS
     syntactisch keuren en zou een CSS-bestand daarom ten onrechte als
     onmeetbaar afwijzen. Met de hand nageproefd: --edge-top van 44px naar 40px
     laat rtg-edge-accessibility zakken; --rtg-radius-content van 2px naar 8px
     laat rtg-heritage zakken. */
  ['rtg-edge-accessibility.test.js', 'CSS-contract; handmutatie 44px naar 40px liet de raakdoeltoets zakken'],
  ['rtg-heritage.test.js', 'CSS-contract; handmutatie inhoudsradius 2px naar 8px liet de geometriepoort zakken'],
  /* Deze twee nieuwe consolidatietoetsen bewaken namen en laadcontracten in
     statische bron. De rekenoperatoren raken die foutklasse niet: de eerste
     kreeg nul bruikbare mutaties, de tweede overleefde 587 mutaties in
     uitvoerlogica die buiten zijn bewering ligt. Op 10 november 2026 daarom de
     eigen foutklasse aangebracht en direct teruggezet. RTGOSThema hernoemen
     naar RTGOSThemaOud liet de eerste thema-eigenaarstoets zakken; het centrale
     presentatierolblad uit Clips verwijderen liet precies de Clips-toets
     zakken. */
  ['app-thema-eigenaar.test.js', 'broncontract over een eigenaarnaam en drie letterlijke themawaarden; 0 bruikbare rekenmutaties. Handmutatie RTGOSThema naar RTGOSThemaOud liet de eigenaarstoets zakken'],
  ['presentatierol-markup.test.js', 'statische HTML- en CSS-eigenaarschapscensus; 587 rekenmutaties in uitvoerlogica raken die foutklasse niet. Handmutatie die presentatierol.css uit Clips verwijderde liet uitsluitend de Clips-toets zakken'],
  ['telefoontegels.e2e.js', 'browsercontract over een CSS-regel; de serverliegpoort raakt geen presentatie. Handmutatie die de tegelregel in rtg-ui.css naar de oude breedte zette liet de toets zakken'],
  ['schermrust.e2e.js', 'browsercontract over berekende CSS en bediening; de serverliegpoort raakt geen presentatie. Handmutatie position fixed naar absolute in schermrust.css liet de venstertoets zakken'],
  /* Deze ratel staat op NUL, en dat is precies wat hem onmeetbaar maakt voor de
     motor: meet() leest de echte testmap, telt daar nul wachten, en elke
     gedragsmatige mutatie in scripts/klokwacht.js laat dat nul. Nul in, nul uit.
     Twee mutaties geprobeerd, allebei overleefd -- en dat is hier geen uitspraak
     over de toets.

     De juiste mutatie zit in de TELLING zelf (het commentaar niet strippen, de
     haak uit het patroon halen), en dat zijn wijzigingen aan een reguliere
     expressie; die operator heeft deze motor niet. Daarom is de telling apart
     gezet als telIn() en met de HAND op beide fouten nagetrokken: het
     commentaar niet strippen laat alle vier de beweringen zakken, de haak
     weghalen laat de vierde zakken. Zonder die twee zou "de schuld staat op nul"
     een bewering zijn over een meter die niemand ooit heeft zien uitslaan. */
  ['klokwacht.test.js', 'overleefde 2 mutaties in scripts/klokwacht.js, en dat kan niet anders: de ratel staat op nul, dus een gedragsmatige mutatie in de teller laat de uitkomst nul. De telling zelf is apart gezet (telIn) en met de hand op twee echte fouten nagetrokken -- commentaar niet strippen, en de haak uit het patroon -- die allebei raak zijn'],
  /* TWEE TOETSEN DIE REGISTERS LEZEN EN GEEN SERVERMODULE.

     Deze motor zoekt bij een toets de bronmodule die hij beschrijft en muteert
     die. Bij deze twee vindt hij er geen ("geen module gevonden", 0 mutaties
     geprobeerd) -- en dat is juist, want hun invoer is geen code maar zijn de
     JSON-registers van dit huis. Een operator omdraaien in server/ raakt niets
     wat zij beweren.

     DE FAALKLASSE IS WEL NAGETROKKEN, en niet met de hand maar in de toetsen
     zelf: allebei draaien ze hun eigen tegenproeven op GEMUTEERDE registers in
     een wegwerpmap. ondernemerbewijs.test.js zet een ACL op `open` en eist dat
     de capability naar GEBLOKKEERD klapt (toets 1), schorst een bewijs en eist
     hetzelfde langs een andere laag (toets 2), haalt een bron weg en eist dat
     het script ZAKT (toets 3), en breekt een ketenproef open (toets 6 en 7).
     autonomiegrens.test.js zet een blind pad in de autonome lijst en eist dat
     de grens hem noemt (toets 3). Dat is precies het bewijs dat deze motor bij
     een bronmutatie zou zoeken -- alleen op de as waar deze toetsen over gaan.

     Ze horen dus niet als `overleefd` te tellen (dat zou zeggen: de toets legt
     het gedrag niet vast, en dat is aantoonbaar onwaar) en niet als niet-gemeten
     (dat zou eerlijk werk bestraffen, zie de kop van deze lijst). */
  ['ondernemerbewijs.test.js', 'leest registers en geen servermodule; 0 mutaties geprobeerd (geen module gevonden). De faalklasse staat in de toets zelf: vier tegenproeven op gemuteerde registers in een wegwerpmap, elk aantoonbaar raak'],
  /* HET REGISTER IN DELEN (Edge ronde 2, stap 19 en 20). Deze toets leest de
     SCRIPTTAGS van zes schermen; de operatoren van de motor zijn gedragsmatig en
     raken geen scripttag (met de HTML als module: "geen bruikbare mutatie"). De
     foutklasse is met de hand nagetrokken, en alle drie zakten ze. */
  ['adaptiefdelen.test.js', 'leest scripttags in HTML en geen module; de operatoren raken geen scripttag. Met de hand nagetrokken: vorm.js weg op reizen-veilig (zakt, en appmenu.e2e.js op de context van reizen-veilig), vorm.js na register.js op app (zakt), de objectpoort na rtg-schil.js in werkruimte (zakt, en werkruimte-objecten.e2e.js)'],
  ['autonomiegrens.test.js', 'leest EXECUTION_MAP.json en ROLPROEF.json en geen servermodule; 0 mutaties geprobeerd (geen module gevonden). Toets 3 is de tegenproef: een blind pad autonoom maken laat de grens uitslaan'],
  /* Ik heb dit bestand eerst in EIGEN_MODULE gezet met public/apps/voertuig.js en
     rit.js erbij -- de twee modules die deze toets echt leest. De motor probeerde
     er 17 en de toets overleefde ze allemaal, en dat is hier GEEN uitspraak over
     de toets. De operatoren zijn gedragsmatig (true->false, een vergelijking
     omdraaien); wat deze toets vastlegt is TEKST en NAMEN: de gesloten deur, dat
     "niet van u" en "bestaat niet" niet uit elkaar gehouden worden, en welke
     opslagsleutel bij welke inlog hoort. Geen enkele bronoperator raakt een
     letterlijke string, dus "overleefd" zou de toets de schuld geven van wat mijn
     toewijzing fout had.
     De foutklasse die hij WEL bewaakt is met de hand nagetrokken en tweemaal
     RAAK: rtg_member_token -> rtg_token laat toets 6 zakken, en de tweede
     leverancierssleutel weghalen laat toets 7 zakken. De passende operator is een
     hernoemer van stringliteralen, en die heeft deze motor niet. */
  ['voertuigscherm.e2e.js', 'overleefde 17 mutaties in public/apps/voertuig.js en rit.js. Deze toets legt tekst en sleutelnamen vast, geen rekenend gedrag; geen enkele bronoperator raakt een letterlijke string. Met de hand nagetrokken op de foutklasse die hij wel bewaakt (een hernoemde opslagsleutel): tweemaal raak'],
  /* DE TWEE SCHERMEN VAN RTG LINK, na drie en een mutaties in EIGEN_MODULE (zie
     daar waarom ze eerst NUL mutaties kregen). Ze overleven, en dat is hier een
     uitspraak over de OPERATOREN: het zijn opbouwmodules die tekst en markup
     samenstellen, en geen enkele bronoperator raakt een letterlijke string of
     een filter dat een lege lijst oplevert.

     De foutklassen die ze WEL bewaken zijn met de hand nagetrokken, en alle
     vier RAAK:
       linkkaart        de knop-zonder-weg-rem weghalen (`i.weg &&` uit de
                        filter) -> toets 3 zakt. `gegevens` stilletjes leeg
                        teruggeven -> toets 1 en 5 zakken.
       linkkoppelingen  `esc` de ruwe tekst laten teruggeven -> toets 7 zakt.
                        Alleen het AANHALINGSTEKEN uit de ontsmetter halen ->
                        toets 7 zakt sinds die toets ook de attribuut-sink
                        (data-trek="...") beproeft; daarvoor bleef hij groen, en
                        dat was een echt gat.
     De passende operator zou een hernoemer van stringliteralen zijn, of een die
     een filterconditie omkeert; die heeft deze motor niet. */
  ['linkkaart.test.js', 'overleefde 3 mutaties in public/shared/linkkaart.js. Een opbouwmodule: geen rekenend gedrag dat een bronoperator raakt. Met de hand nagetrokken op de foutklassen die hij wel bewaakt (de knop-zonder-weg-rem, en "welke gegevens" stilzwijgend leeg): driemaal raak'],
  ['linkkoppelingenui.test.js', 'overleefde 1 mutatie in public/shared/linkkoppelingen.js. Idem: opbouwmodule. Met de hand nagetrokken op het ontsmetten -- ruw teruggeven en alleen het aanhalingsteken weglaten laten hem allebei zakken; dat tweede pas sinds de toets ook de attribuut-sink beproeft'],
  ['boot-smoke.test.js', 'overleefde 45 mutaties in server/server.js, en terecht: deze toets is bewust ONDIEP -- de server komt op, root geeft de publieke vier-wereldenlanding en /apps houdt de OS-poort bereikbaar. De juiste mutatie zit in de voordeurroute of in de pagina, niet in server/server.js'],
  ['poortrace.test.js', 'overleefde 45 mutaties in server/server.js. De bewering gaat over hoe een EADDRINUSE wordt BENOEMD in het log, niet over rekenend gedrag; een operator raakt dat niet'],
  ['eu-naleving.test.js', 'overleefde 5 mutaties. Deze toets vergelijkt beweringen uit EU.md met code die er nog STAAT; een operator verandert wat code doet en niet dat hij bestaat. De juiste mutatie is de code weghalen of het document laten liegen'],
  ['randen.test.js', 'overleefde 42 mutaties in public/shared/randen.js en rahul-mond.js. Hij toetst of PAGINA\'S de bladen laden en dat er geen zwevende knop terugsluipt -- structuur van de markup, niet gedrag van de module'],
  /* Twee keer dezelfde les als hierboven, en allebei met de hand nagetrokken.

     rahul-hart: de motor muteerde server/kern/rahul.js, want daar staat de
     EXPORT van RAHUL_BASIS. De tekst zelf woont in server/kern/rahul-hart.js.
     Ik heb hem eerst in het verkeerde bestand gemuteerd en kreeg groen -- wat
     precies laat zien hoe overtuigend een verkeerde toewijzing liegt. In het
     JUISTE bestand is hij tweemaal raak: 'Frenna' uit de passies halen laat
     toets 1 zakken, en scrypt -> md5 laat toets 2 zakken (het security-verhaal
     dat met de code moet kloppen). Wat hij vastlegt is TEKST; geen enkele
     bronoperator raakt een letterlijke string. */
  ['rahul-hart.test.js', 'de tekst staat in server/kern/rahul-hart.js en niet in de module die de export draagt; wat hij vastlegt zijn woorden in een system prompt, en geen bronoperator raakt een letterlijke string. Met de hand tweemaal raak: een passie weghalen laat toets 1 zakken, scrypt -> md5 laat toets 2 zakken'],
  /* consent-dekking is een CENSUS over de broncode: hij zoekt modules met de
     toestemmingsvorm en eist dat elk in het register staat of een reden heeft.
     Een operator verandert wat code DOET, niet welke bestanden er zijn -- de
     juiste mutatie is een module toevoegen of uit het register halen. En die
     ijkt de toets al zelf: zijn derde bewering is "de scan kan een nieuwe laag
     ook echt vinden", dus hij toont zijn eigen gevoeligheid. */
  ['consent-dekking.test.js', 'een census over de broncode (welke modules bestaan en staan ze in het register), niet over rekenend gedrag; een bronoperator kan daar niet bij. De toets ijkt zichzelf al: zijn derde bewering laat de scan een nieuwe laag vinden'],
  /* bewijsveld is dezelfde vorm als consent-dekking, een laag hoger: een CENSUS
     over de registers (welk bestand draagt welk bewijsveld) tegen een verklaring
     in scripts/lib/bewijsvelden.js, dat louter literalen bevat. Er is geen
     rekenend gedrag om te muteren -- de betekenisvolle mutatie is een register
     uit de verklaring halen of er een verzinnen, en die twee zijn met de hand
     gedaan en zakken allebei. De TWEEDE is bovendien de sabotage van
     techniek-bewijsveld-een-relatie in WETTEN.json, en die is machinaal raak:
     `npm run sabotage techniek-bewijsveld-een-relatie` verklaart CODEWERELD.json
     voor een veld dat het niet draagt en de toets wordt rood. Deze toets heeft
     dus wel degelijk een machinale gevoeligheidsproef, alleen niet van deze
     motor. */
  ['bewijsveld.test.js', 'een census over de registers tegen een verklaring van louter literalen; geen bronoperator raakt dat. De gevoeligheid is machinaal bewezen door de sabotagemotor: techniek-bewijsveld-een-relatie staat op RAAK'],
  /* Nagetrokken: een aanroep verzinnen die niet bestaat (accounts.bestaatNietXX)
     laat toets 1 zakken, en verifyToken uit de users-export halen laat beide
     toetsen zakken. Wat hij vergelijkt is een EXPORTLIJST tegen aanroepen in de
     bron; geen enkele operator (true->false, een vergelijking omdraaien) raakt
     dat. Let op de vorm: de eerste bewering groeit en krimpt mee met de code,
     dus alleen de harde ondergrens in toets 2 vangt een verdwenen export. */
  ['wiring-contract.test.js', 'vergelijkt de accounts-exportlijst met de aanroepen in de bron; geen bronoperator raakt een exportlijst. Met de hand tweemaal raak: een verzonnen aanroep laat toets 1 zakken, verifyToken uit de export halen laat beide toetsen zakken'],
  /* bundeldelen ijkt zichzelf al, en beter dan deze motor kan: zijn tweede
     bewering trekt een ECHT bundelbestand scheef op schijf en eist dat de
     meting uitslaat, met een finally die het terugzet. Een bronoperator op
     scripts/bundel.js raakt de vergelijking niet die hij maakt. */
  ['bundeldelen.test.js', 'ijkt zichzelf: de tweede bewering trekt een echt bundelbestand op schijf scheef en eist dat de meting uitslaat. Een bronoperator op scripts/bundel.js raakt die vergelijking niet'],
  /* rtfcampus leest APPS en CATEGORIEEN, die uit ./rtfappcatalogus-data.js
     komen -- een bestand met louter literalen. De betekenisvolle mutatie is
     "haal een categorie weg", en daar heeft deze motor geen operator voor
     (net als bij voertuigscherm.e2e.js hierboven).

     Die mutatie bracht hier wel een ECHT gat aan het licht, en dat is de reden
     dat deze regel er staat in plaats van een schouderophalen. Toets 2 eiste
     dat elke categorie een Campuswereld heeft, maar niet dat elke wereld een
     BESTAANDE categorie aanwijst. Een categorie weghalen liet dus een wereld
     naar het niets wijzen en bleef groen. De tegenkant staat er nu bij, en
     precies dezelfde handmutatie zakt sindsdien. */
  ['rtfcampus.test.js', 'leest een catalogus van literalen; de betekenisvolle mutatie is een categorie weghalen en daar heeft de motor geen operator voor. Met de hand raak sinds de tegenkant erbij staat: een categorie uit rtfappcatalogus-data.js halen laat toets 2 zakken (daarvoor bleef dat onopgemerkt -- dat was het gat)'],
  /* DRIE SERVERTOETSEN DIE DE LIEGPOORT NIET KAN BEOORDELEN, en om een reden
     die het opschrijven waard is: ze beweren allemaal iets over AFWEZIGHEID.

     De liegpoort laat elk endpoint een geldig maar LEEG antwoord geven, en een
     toets die groen blijft kijkt dus niet naar de inhoud. Dat werkt zolang de
     bewering is "hier hoort iets te staan". Maar "hier hoort GEEN token, GEEN
     stack, GEEN persoonsgegeven te staan" wordt door een leeg antwoord juist
     BEVESTIGD. De mutatie duwt precies de goede kant op, en dan zegt overleven
     niets over de toets.

     Alle drie met de hand nagetrokken op hun eigen foutklasse, alle drie raak. */
  ['loghygiene.test.js', 'beweert AFWEZIGHEID (geen querystring, geen stack, geen persoonsgegeven in het log) en een leeg antwoord bevestigt dat juist; bovendien roept hij de middleware rechtstreeks aan, buiten de poort om. Met de hand raak: req.path vervangen door req.originalUrl in server/log.js zet de querystring met token en e-mailadres in de log en laat toets 1 zakken. Hij heeft ook de positieve tegenhanger, dus hij kan niet leeg slagen: "het pad staat er wel in"'],
  ['strenge-poort.test.js', 'toetst de POORT zelf (test/helper.js), niet een endpoint -- de liegpoort zit een laag lager dan zijn onderwerp. Met de hand raak: de FATAAL-regex onherkenbaar maken laat beide toetsen zakken, want dan telt een crash niet meer mee'],
  ['genretoegang.test.js', 'beweert dat een gesloten genre wordt GEWEIGERD en nooit stil een ander genre wordt; een leeg antwoord is ook geen ander genre, dus de liegpoort bevestigt de bewering in plaats van hem te breken'],
  /* eventloop ijkt zichzelf beter dan deze motor kan, en dat is precies wat
     LAT.md regel 10 van een meter vraagt: hij BLOKKEERT echt 200 ms en eist dat
     de meter dat ziet, met een ondergrens (>=150) en een bovengrens (<1000), en
     met de eis dat de MEDIAAN juist niet meebeweegt -- anders zou een meter die
     alles op de max plakt er ook doorheen komen. Nagetrokken: lusVertraging()
     alles op nul laten melden laat drie van de vier toetsen zakken.
     Dit is bovendien het instrument waarmee de prestatiewinst van deze hele
     ronde is beoordeeld; dat het niet stilletjes nul kan melden is dus geen
     detail maar de bodem onder dat bewijs. */
  ['eventloop.test.js', 'ijkt zichzelf met een echte blokkade van 200 ms, met onder- en bovengrens en de eis dat de mediaan niet meebeweegt. Nagetrokken: lusVertraging() nul laten melden laat drie van de vier toetsen zakken'],
  /* scriptbundel bouwt zijn foutisolatie op als STRING (try/catch per bestand,
     met de bestandsnaam in de melding) en voert die in de toets echt uit. Een
     bronoperator raakt een stringliteraal niet; de betekenisvolle mutatie is de
     omwikkeling weghalen. Nagetrokken en raak: dan sleept een gooiend script
     het volgende wel mee en zakt de kernbelofte. */
  ['scriptbundel.test.js', 'de foutisolatie is een stringliteraal (try/catch per bestand) die de toets echt uitvoert; geen bronoperator raakt dat. Met de hand raak: de omwikkeling weghalen laat toets 1 zakken, en dat is de enige reden dat samenvoegen daar mag'],
  /* wereldtaal toetst DATA: dertig kernwoorden in elke registertaal, compact
     opgeslagen als |-gescheiden regels in wereld1..wereld8. De motor muteert
     wereld.js -- de uitpakker -- waar niets te halen valt. De betekenisvolle
     mutatie is een woord uit een taalregel halen, en daar bestaat geen operator
     voor. Nagetrokken en raak: een regel van veertien woorden naar dertien
     brengen laat toets 1 zakken op "het kernwoord ontbreekt". */
  ['wereldtaal.test.js', 'toetst dertig kernwoorden per taal, opgeslagen als |-gescheiden regels in wereld1..8; de motor muteert de uitpakker en niet de data. Met de hand raak: een woord uit een taalregel halen laat toets 1 zakken'],
  /* i18n-auto STOND HIER, en die regel was voor het grootste deel van de toets
     onwaar (weggehaald op 3 september 2026, TAKEN.md 4.53). Hij noemde hem een
     paginascan -- dat is bewering 3 -- terwijl vier van de zes beweringen over
     REKENEND gedrag gaan: kandidaat() dat een adres van een zin onderscheidt, en
     apply() dat de schriftrichting zet. Die code woont in
     public/shared/i18n/i18n-00.js en wordt met vm.runInNewContext geladen, dus
     modulesVan() vond hem niet -- de motor mat alleen ui-bronnen.js en de reden
     dekte dat gat af. Hij staat nu in EIGEN_MODULE hierboven en zakt gewoon.

     De les erachter is groter dan deze ene regel: een uitleg in deze lijst kan
     een gat MASKEREN in plaats van verklaren, en dan is hij erger dan een
     'overleefd'. Wie hier iets bijzet, schrijft de reden per BEWERING en niet
     per bestand. */
  /* genreregister is dezelfde soort census, nu over de genre-definities: niemand
     definieert een genre buiten het register, elk genre heeft een bestaande
     sector. Een liegpoort die antwoorden leegmaakt raakt een registervergelijking
     niet. */
  ['genreregister.test.js', 'een census over de genre-definities (staat elk genre in het register, heeft elke sector genres); een leeggemaakt antwoord raakt een registervergelijking niet'],
  /* DE SAMENVOEGING VAN 27-28 SEPTEMBER 2026 (PR #412): vijf toetsen die de
     motor voor het eerst mat en die hij niet kon laten zakken. Elk is met de
     hand beproefd; de regel noemt wat er raak was. */
  ['modelkeuze.test.js', 'bewaakt bestandsinhoud (welke modelnaam in welk server-bestand) en de prijstabel in ai-prijzen.js, niet ai-meter.js dat PRIJZEN alleen doorgeeft; geen operator verandert een tekenreeks; 3 handmutaties raak: kern/bijles.js naar claude-haiku-4-5 laat toets 1 zakken, kern/agenda.js naar claude-opus-4-8 toets 4, de haiku-rij uit ai-prijzen.js toets 5'],
  ['signatureroutes.test.js', 'datamodule met twee voorvoegsels, een VANAF-set en een rolnaam; de motor vond maar 2 operatorplekken (dun) en raakt geen set-lid, tekenreeks of padgrens; 3 handmutaties raak: startsWith in plaats van dekt() laat toets 2 zakken (/api/vonkelend), member-zakelijk in VANAF toets 4, rol member-account in plaats van member-signature toets 3'],
  ['rtfos-context.test.js', 'toetst kern/rtfos/basis.js, dat via require(path.join(MAP, \'basis\')) laadt en dus buiten het zicht van de motor valt (die koos server/kluis.js, dat alleen als passagier op ctx gaat); 3 handmutaties raak: euro deelt door 10 laat toets 2 zakken, een negatief bedrag doorlaten in naarCenten toets 2, euro uit het teruggegeven object halen toets 1 en 2'],
  ['livinglab-observatorium.test.js', 'motor muteerde de bedrading in livinglab/index.js; 4 handmutaties in observatorium(seinen).js, alle vier raak: zwaarste() omgedraaid laat toets 2, 3 en 4 zakken, klachtfilter !== open toets 3, geldbron-grendel weg toets 4, stilgelegd/klachten nooit storing toets 2 en 3'],
  ['travel-bearer-productiepoort.test.js', 'sinds de migratie van #403 is PER_ROUTE leeg: de poort houdt niets tegen, dus een mutatie in de methode- of NODE_ENV-grendel verandert niets waarneembaars (isProductie omgedraaid: 8/8 groen, terecht); wat er wel te zien is, is bewaakt: een route terug aan de grendel (/api/arrival/request) laat toets 1, 2, 6 en 8 zakken'],
  ['toestel-routes.test.js', 'raakt geen enkel /api/-pad (alleen /toestel/cel, /cel.js, /manifest.json en /artefact/:sha, zonder authpoort), dus de liegpoort zit naast zijn onderwerp; 3 handmutaties in server/routes/toestel.js raak: connect-src self in de cel-CSP laat toets 1 zakken, de sha-formaatcontrole weg en immutable weg allebei toets 5'],
  /* VIJF SCHERMTOETSEN DIE DE LIEGPOORT OVERLEEFDEN (4 oktober 2026). Elk eerst
     in EIGEN_MODULE gezet en door de motor gehaald; geen kreeg daar een eerlijk
     'gezakt', en per regel staat waarom niet en wat met de hand WEL raak was.
     Allemaal daarna teruggezet. */
  /* laatstedrie: de camerakant loopt via RTGMedia.vraag, maar de motor vond in
     media.js 34 plekken en geen raakte de weg van een geslaagde stroom. De
     poorten van RTG Eye en het tweede scherm zijn TEKST in de HTML en inline
     script, en een .html haalt node --check niet. */
  /* a11y-hermeet: de motor raakt in scripts/a11y-hermeet.js alleen de
     wachttijden en de playState-vergelijking van de wacht, en een langere of
     kortere wacht verandert de uitkomst niet. Wat de toets vastlegt is OF er een
     tweede meting komt en wat die teruggeeft. */
  /* deelmenuronde: de toets levert de aaneengeplakte DELEN uit
     public/shared/deelmenu/, niet het bundelbestand. Deel 01 en 03 zijn losse
     fragmenten die node --check niet halen, dus de motor kan ze niet muteren;
     deel 02 wel, maar zijn eerste === -> !== maakt een eindeloze lus en dan is
     de uitslag 'te langzaam'. De operatoren van de motor zelf, met de hand op
     deel 03 gezet, zijn wel raak. */
  /* rtg-edge-2: dertig browserproeven over acht routes en twee schermmaten;
     alleen al de nulmeting duurt 251 s (gemeten, los gedraaid) en de motor geeft
     er 240, dus hij komt nooit aan een mutatie toe. Wat hij bewaakt is de vorm
     van de rand (een top-, zij- en onderrand, geen tweede in een kader). */
  /* wereldbreedte: de beweringen zijn GEOMETRIE (scrollWidth tegen 390px, de
     rail binnen het venster, een paneel van minstens 120px per knop). De motor
     meldde in living-os.js na 23 pogingen een 'gezakt' op getal+1#4, maar dat is
     een meervoudsvorm die bij nul brongebeurtenissen niets verandert; met de hand
     herhaald bleef hij een keer groen en zakte hij een keer op de railpositie --
     een flake en geen bevestiging, dus die telt hier niet. */
  /* TWEE SCHERMTOETSEN DIE DE LIEGPOORT OVERLEEFDEN EN WAAR OOK EEN EIGEN MODULE
     NIETS ZEGT (4 oktober 2026). Beide met de motor geprobeerd en daarna met de
     hand beproefd; de regel noemt wat er raak was.

     rtfrust: rust.html stuurt niets naar de server, dus de liegpoort zat naast
     zijn onderwerp. De ademteller en het stiltemoment staan in een INLINE script
     in de pagina zelf; met rust.html als module maakte de motor 0 pogingen
     (node --check weigert een .html), en de losse scripts van de pagina
     (tekenen.js, sessie.js) dragen die logica niet.

     identiteitschermen: wat hij vastlegt is TEKST -- beloften die op rtgid.html,
     passkeys.html en in de Balans-stand (public/apps/geld/balansb.js) staan,
     en de AFWEZIGHEID van een reeksteller. Met balansb.js als module overleefde
     hij 13 mutaties, en terecht: geen bronoperator raakt een letterlijke string. */
  /* TWEE SCHERMTOETSEN DIE DE LIEGPOORT OVERLEEFDEN (4 oktober 2026), en
     terecht: geen van beide leest een /api/-antwoord.

     csp.e2e.js leest de CSP-KOP en luistert naar securitypolicyviolation. Een
     poging in EIGEN_MODULE met server/middleware/voordeur.js overleefde (1
     mutatie, ===->!==#0 in opPagina) -- en meer krijgt hij niet: de toets
     duurt ruim drie minuten, boven het mutatiebudget van 90 s, dus de motor
     neemt na de eerste trage poging de uitslag en stopt. De beleidsregel zelf
     (CSP() en STIJLSTEMPEL in csp.js) is een tekenreeks, en daar komt geen
     operator in. Met de hand nagetrokken, tweemaal raak: 'unsafe-inline' in
     script-src laat de kopbewering op / zakken, en de stempelaar uitzetten
     (`if(!n)return;` -> `return;`) laat de browser 352 keer een eigen
     stijlblok blokkeren.

     juridischeschermen.e2e.js leest de TEKST van vier statische HTML-pagina's;
     er is geen module die die tekst maakt. Met de hand nagetrokken, tweemaal
     raak: "Autoriteit Persoonsgegevens" weg uit privacy.html laat de
     klachtrechteis zakken, en "Marriott" in voorwaarden.html de merkregel. */
]);

/* Welke SERVERMODULE toetst dit bestand? Uit zijn eigen requires: een pure toets
   noemt de module die hij onderzoekt. Meerdere kandidaten: we nemen ze allemaal
   en muteren in die volgorde -- de eerste die de toets laat zakken is genoeg. */
function modulesVan(bestand) {
  const eigen = EIGEN_MODULE.get(path.basename(bestand));
  if (eigen) return eigen.filter(p => fs.existsSync(path.join(WORTEL, p)));
  const bron = fs.readFileSync(bestand, 'utf8');
  const uit = [];
  for (const m of bron.matchAll(/require\('(\.\.\/(?:server|scripts|public)\/[^']+)'\)/g)) {
    let p = path.join(TEST, m[1]);
    if (!/\.[a-z]+$/.test(p)) p += '.js';
    if (!fs.existsSync(p)) { const idx = p.replace(/\.js$/, '/index.js'); if (fs.existsSync(idx)) p = idx; else continue; }
    const rel = path.relative(WORTEL, p).replace(/\\/g, '/');
    if (!uit.includes(rel)) uit.push(rel);
  }
  // VM- en bronproeven lezen hun onderwerp als bestand. Dat is slechts een
  // kandidaat: alleen een groene nulproef gevolgd door een rode mutatie telt.
  if (/\breadFileSync\s*\(/.test(bron)) {
    for (const m of bron.matchAll(/['"](?:\.\.\/)?((?:public|server|scripts)\/[^'"\s]+\.js)['"]/g)) {
      if (!m[1].split('/').includes('..') && fs.existsSync(path.join(WORTEL, m[1])) && !uit.includes(m[1])) uit.push(m[1]);
    }
  }
  return uit;
}

/* EEN OVERLEVER MET EEN SCHOT IS GEEN OVERLEVER MET DERTIG (TAKEN.md 4.53).

   Het getal 'overleefd' telde twee dingen bij elkaar op. Een toets die twintig
   mutaties heeft doorstaan zegt iets over die toets; een die er EEN kreeg omdat
   zijn module bijna geen muteerbaar construct draagt, zegt iets over de MOTOR.
   Zo stond ledengids-race.test.js met een enkele poging naast consent-dekking
   met drieentwintig, en het cijfer maakte er geen verschil tussen -- terwijl de
   eerste geen beschuldiging verdient en de tweede wel een onderzoek.

   De drempel staat op acht en dat is een keuze, geen meting: onder de acht
   pogingen is elk van de vier operatoren hooguit een paar keer aan bod geweest,
   en dan is "niets kreeg hem rood" een uitspraak over het aanbod. Hij is bewust
   GEEN grens die iets wegfiltert -- een dunne overlever blijft een overlever en
   verdwijnt niet uit de telling; hij staat er alleen apart, met zijn aantal
   erbij, zodat niemand hem voor het andere soort aanziet. */
const DUN_ONDER = 8;
const dekkingVan = (geprobeerd) => (geprobeerd < DUN_ONDER ? 'dun' : 'beproefd');

/* De telling die zowel de samenvatting hieronder als scripts/bewijs.js gebruikt.
   Een eigen functie en geen twee lussen: dat is precies hoe het cijfer op het
   scherm en het cijfer in BEWIJS.md uit elkaar zouden lopen.

   Een oud verdict zonder `dekking` wordt uit `geprobeerd` afgeleid en niet als
   beproefd gerekend -- een ontbrekend veld hoort de strengere kant op te vallen,
   anders poetst een verouderd register de bevinding weg. */
function overleverTelling(uitslag) {
  const over = Object.values(uitslag || {}).filter(x => x && x.staat === 'overleefd');
  const dun = over.filter(x => (x.dekking || dekkingVan(x.geprobeerd || 0)) === 'dun');
  return { totaal: over.length, dun: dun.length, beproefd: over.length - dun.length };
}

/* EEN PURE TOETS. Groen zonder mutatie is een voorwaarde: staat hij al rood, dan
   bewijst "hij zakt" niets (LAT.md regel 3 -- een meter zonder invoer meet niet). */
function proefPuur(naam, posities, forceer) {
  if (NIET_MUTEREN.has(naam)) return { soort: 'puur', staat: 'muteert zelf', reden: NIET_MUTEREN.get(naam) };
  if (GEEN_BRONMUTATIE.has(naam)) return { soort: 'puur', staat: 'geen bronmutatie mogelijk', reden: GEEN_BRONMUTATIE.get(naam) };
  const diep = posities || 1;
  const bestand = path.join(TEST, naam);
  const nul = draaiToets(bestand, null, null, forceer);
  /* Eerst de nulmeting, en een die niet AFKOMT is een eigen uitslag. Zonder deze
     regel zou de motor negen keer vier minuten wachten op een toets die toch niet
     te meten is, en dan draait niemand hem ooit af. */
  if (nul.tijdout) return { soort: 'puur', staat: 'te langzaam' };
  if (nul.gezakt > 0) return { soort: 'puur', staat: 'al rood', gezakteZonderMutatie: nul.gezakt };
  if (!nul.toetsen) return { soort: 'puur', staat: 'geen toetsen gedraaid' };
  if (nul.alGeslagen) return { soort: 'puur', staat: 'slaat zichzelf over', overgeslagen: nul.overgeslagen };
  const modules = modulesVan(bestand);
  if (!modules.length) return { soort: 'puur', staat: 'geen module gevonden' };

  let geprobeerd = 0;
  for (const rel of modules) {
    const p = path.join(WORTEL, rel);
    const origineel = fs.readFileSync(p, 'utf8');
    const voor = bronStand(p);           // na de nulmeting: wat die schreef, telt niet als bijwerking
    for (let i = 0; i < diep; i++) {
      for (const op of OPERATOREN) {
        const html = rel.endsWith('.html');
        const nieuw = html ? require('./lib/mutatie-html').muteerHtml(origineel, op, i, muteer) : muteer(origineel, op, i);
        if (!nieuw || nieuw === origineel) continue;
        /* Alles wat met de mutatie op schijf te maken heeft, gaat door metMutatie:
           aanmelden, spoor schrijven, terugzetten. Eén plek, dus geen lus die er
           een van vergeet. */
        const uit = metMutatie(p, nieuw, () => {
          const geldig = html ? require('./lib/mutatie-html').geldigeScripts(nieuw)
            : spawnSync('node', ['--check', p], { cwd: WORTEL, encoding: 'utf8' }).status === 0;
          if (!geldig) return null;    // mutatie brak de syntaxis: telt niet
          geprobeerd++;
          const na = draaiToets(bestand, null, wachtVoorMutatie(nul), forceer);
          const schade = bijwerkingVan(voor, bronStand(p));
          if (schade.length) {
            herstelBron(voor, schade);
            return { soort: 'puur', staat: 'bijwerking', module: rel, operator: op.naam + '#' + i, geprobeerd,
              aantal: schade.length, paden: schade.slice(0, 5),
              reden: 'met deze mutatie schreef de toets buiten ' + rel + ' in de bron; teruggezet, en de uitslag telt niet' };
          }
          /* EEN VASTLOPER IS GEEN ZAKKER EN GEEN OVERLEVER. De toets was zonder
             mutatie binnen de tijd groen; komt hij er nu niet uit, dan heeft de
             mutatie het gedrag echt veranderd -- maar de toets heeft niets GEMELD,
             en dat is geen bewijs dat een assertie het zag. Hij krijgt zijn eigen
             uitslag en telt bij "niet gemeten", niet bij gezakt. */
          /* NA EEN TIME-OUT NOG EEN KEER MET --test-force-exit, want "hij komt er
             niet uit" en "geen assertie zag het" zijn twee verschillende dingen en
             de eerste mag de tweede niet verbergen. Zie tijdoutMaarMeetbaar(). */
          if (na.tijdout) return Object.assign(
            tijdoutMaarMeetbaar(bestand, null, 'puur'),
            { module: rel, operator: op.naam + '#' + i, geprobeerd });
          return na.gezakt > 0 ? { soort: 'puur', staat: 'gezakt', module: rel,
            operator: op.naam + '#' + i, gezakt: na.gezakt, geprobeerd } : null;
        });
        if (uit) return uit;
      }
    }
  }
  /* NUL POGINGEN IS GEEN OVERLEVER. Vijf bestanden kwamen uit de diepe ronde als
     "overleefd (0 mutaties geprobeerd)": functies, kern-events, normprestatie,
     stijlbundel en vuurplan. Er was voor hun module geen enkele bruikbare mutatie
     te maken -- geen operator die past, of elke poging brak de syntaxis en viel
     af bij node --check. Zo'n toets is NIET ongevoelig gebleken; hij is nooit
     uitgedaagd. Dat als overlever noteren beschuldigt hem van iets wat de motor
     niet heeft geprobeerd, en dat is precies de fout die deze motor moet
     voorkomen in plaats van maken. Hij telt nu bij niet-gemeten. */
  if (!geprobeerd) return { soort: 'puur', staat: 'geen bruikbare mutatie', modules, posities: diep };
  return { soort: 'puur', staat: 'overleefd', modules, geprobeerd, posities: diep,
    dekking: dekkingVan(geprobeerd) };
}

function isServerToets(naam) {
  /* EEN EIGEN MODULE WINT VAN DE LIEGPOORT, en dat is gemeten en geen smaak.

     Een schermtoets start ook een server (hij heeft er een nodig om de pagina te
     serveren), dus viel hij hier in het servervak en werd hij met de liegpoort
     beproefd. Voor test/deur.e2e.js is dat precies goed -- die leest echt van
     /api/ en zakt netjes. Voor test/camerascherm.e2e.js is het zinloos: die toetst
     wat de pagina DOET met de camera, niet wat de server antwoordt, en overleefde
     de liegpoort dan ook. Overleven zegt daar niets over de toets en alles over de
     verkeerde proef.

     Staat er in EIGEN_MODULE een module bij deze toets, dan is dat een expliciete
     uitspraak over wat hij op de proef stelt, en die hoort voor te gaan op het
     vermoeden dat een require van de helper oplevert. */
  if (EIGEN_MODULE.has(path.basename(naam))) return false;
  /* En om precies dezelfde reden wint GEEN_BRONMUTATIE. Daar staat een
     UITGEMETEN uitspraak dat een bronmutatie over deze toets niets zegt; hem
     daarna alsnog de liegpoort in sturen levert een tweede verkeerde proef en
     dus weer een 'overleefd' dat de toets de schuld geeft. Dit raakte pas iets
     toen er een e2e-toets bijkwam die de helper WEL gebruikt (voertuigscherm):
     de drie oudere regels doen dat geen van drieen, dus die liepen hier nooit
     langs en hun uitslag verandert hier niet van. */
  if (GEEN_BRONMUTATIE.has(path.basename(naam))) return false;
  /* De zoekterm opgeknipt, precies zoals de patronen in regel 36 van
     scripts/check.js: voluit gespeld leest een andere keuringsregel dit als een
     require van scripts/helper.js, die niet bestaat.

     EN MET EN ZONDER EXTENSIE, want dat is dezelfde require en het verschil
     kostte een stille misklassering. Drie toetsbestanden schrijven hem als
     `require('./helper.js')` tegenover 973 zonder; die drie vielen hier uit het
     servervak en werden met een BRONMUTATIE beproefd in plaats van met de
     liegpoort. Voor test/rahul-mens.test.js liep dat al zo sinds hij bestaat,
     en het viel niemand op omdat hij toevallig ook een servermodule requiret en
     dus gewoon een uitslag kreeg -- een uitslag van de verkeerde proef.

     Dat is de faalvorm waar dit bestand zelf voor is gebouwd: niet een toets
     die zakt, maar een meter die een getal geeft. */
  const bron = fs.readFileSync(path.join(TEST, naam), 'utf8');
  const teken = "require('./" + "helper";
  return bron.includes(teken + "')") || bron.includes(teken + ".js')");
}

/* DE SERVERTOETSEN in EEN ronde: de liegpoort aan voor alle /api/-paden. Per
   bestand kijken we of hij dan omvalt. Dat is honderdvijfenveertig keer een
   server starten in plaats van honderdvijfenveertig ronden van de hele suite. */
/* DE DEUREN DIE IN DE SCHERPE RONDE OPEN BLIJVEN. Uit de toetsen zelf geteld:
   /api/auth/register (246 keer), /api/supplier/login (245), /api/login (88),
   /api/office/login (78), /api/auth/login (70). Dat zijn de paden waarlangs een
   toets binnenkomt; laat je die ook liegen, dan struikelt hij bij de voorbereiding
   en meet je niet of hij naar de INHOUD kijkt. Met de hand en niet afgeleid: een
   lijst die meeschuift met de code verandert stilletjes wat het getal betekent. */
const DEUREN = ['/api/auth/', '/api/login', '/api/supplier/login',
  '/api/supplier/mijn/login', '/api/office/login', '/api/webauthn/'].join(',');

/* DE SCHERPE RONDE (fase C). Zelfde liegpoort, maar de deuren blijven open. Een
   toets die HIER zakt, zakt omdat zijn eigen domein loog en niet omdat hij niet
   meer binnenkwam. Dat is het sterkere bewijs; fase B is de ondergrens.

   Alleen zinvol voor toetsen die in fase B zijn gezakt: wie daar al overleefde,
   overleeft dit ook. */
/* EEN TIME-OUT IS TWEE FEITEN, EN 'vastgelopen' VERSTOPTE ZE IN EEN WOORD.

   Zeven toetsen kwamen hier terug als `vastgelopen`. Bij zes daarvan bleek na
   handmatig kijken dat de ASSERTIES hun werk deden -- er stonden twee, drie, vijf,
   acht, negen roden in de uitvoer -- en dat alleen het AFSLUITEN niet lukte: een
   server die niet gestopt werd, een socket die openbleef, een nepserver die in zijn
   verzoekbehandelaar omviel. Die zes zijn gerepareerd, en dat was de goede weg:
   een toets die hangt is erger dan een toets die zakt, want een time-out kost een
   schouderophalen en niemand leest daarna nog welke bewering het was.

   Maar de uitslag `vastgelopen` zei niets over de gevoeligheid, en dat is precies
   wat deze motor moet meten. Node heeft daar gereedschap voor: met
   --test-force-exit stopt de draaier zodra de toetsen klaar zijn, ook met een
   openstaande handle. Na een time-out draaien we dus EEN keer opnieuw met die vlag
   en noteren we beide feiten: wat de asserties zeiden EN dat er iets lekt.

   Het is bewust geen standaardvlag. Zou hij altijd meedraaien, dan waren die zes
   lekken nooit gevonden -- de motor was juist de enige die ze zag. Hij hoort dus
   alleen te helpen NADAT een time-out is vastgesteld, en het lek blijft als feit
   in de uitslag staan in plaats van te verdwijnen. */
function tijdoutMaarMeetbaar(bestand, env, soort) {
  /* RUIM DE TIJD, want deze ronde is een DIAGNOSE en geen meting op tempo. De
     eerste versie gaf hem hetzelfde budget als de gewone ronde, en toen kwam
     zaakdoos terug als "ook met force-exit niet af" -- terwijl hij het met de hand
     in ruim vier minuten wel haalt. Dat was dus geen vastloper maar een te LANGZAME
     toets, en die twee door elkaar halen is precies waar deze functie voor is
     gemaakt. Vier keer het gewone budget: het draait een keer per vastloper. */
  const RUIM = WACHT_MUTATIE * 4;

  /* EERST ZONDER DE VLAG, want TRAAG en LEK zijn niet hetzelfde en het etiket
     `lekt` mag niet op een toets die alleen meer tijd nodig had.

     Dat is geen theorie: test/zaakdoos.test.js lekte een cloud-kindproces EN
     duurt onder de liegpoort ruim vier minuten. Toen het lek was gerepareerd,
     bleef hij door het budget van 90s heen gaan -- en met alleen de force-exit-weg
     zou hij voor altijd als lekkend genoteerd staan terwijl er niets meer lekt.
     Een uitslag die een opgelost gebrek blijft melden, is net zo fout als een die
     een bestaand gebrek verzwijgt.

     Dus: eerst nog eens draaien met RUIM budget en ZONDER vlag. Komt hij er dan
     uit, dan was het traagheid en niets anders. */
  const ruimZonder = draaiToets(bestand, env, RUIM);
  if (!ruimZonder.tijdout) {
    if (ruimZonder.alGeslagen) return { soort, staat: 'slaat zichzelf over', traag: true };
    return { soort, staat: ruimZonder.gezakt > 0 ? 'gezakt' : 'overleefd', gezakt: ruimZonder.gezakt, traag: true,
      reden: 'kwam er niet uit binnen het gewone budget van ' + Math.round(WACHT_MUTATIE / 1000) +
        's maar wel binnen ' + Math.round(RUIM / 1000) + 's: deze toets is TRAAG, hij lekt niets' };
  }

  const na = draaiToets(bestand, env, RUIM, true);
  if (na.tijdout) return { soort, staat: 'te langzaam', lekt: true,
    reden: 'ook met --test-force-exit niet af binnen ' + Math.round(RUIM / 1000) + 's; ' +
      'de toetsen zelf komen niet klaar, dus dit is traagheid en niet alleen een handle' };
  if (na.alGeslagen) return { soort, staat: 'slaat zichzelf over', lekt: true };
  return { soort, staat: na.gezakt > 0 ? 'gezakt' : 'overleefd', gezakt: na.gezakt, lekt: true,
    reden: 'de asserties deden hun werk, maar het proces sloot niet af: deze toets LEKT een handle. ' +
      'Uitslag gemeten met --test-force-exit; het lek is een eigen gebrek en hoort gerepareerd.' };
}

function proefServerScherp(naam) {
  const bestand = path.join(TEST, naam);
  const na = draaiToets(bestand, { RTG_LIEG: '/api/', RTG_LIEG_NIET: DEUREN }, WACHT_MUTATIE);
  if (na.tijdout) { const t = tijdoutMaarMeetbaar(bestand, { RTG_LIEG: '/api/', RTG_LIEG_NIET: DEUREN }, 'server');
    return { staat: t.staat, lekt: true, reden: t.reden }; }
  if (na.alGeslagen) return { staat: 'slaat zichzelf over' };
  return { staat: na.gezakt > 0 ? 'gezakt' : 'overleefd', gezakt: na.gezakt };
}

function proefServer(naam, forceer) {
  if (NIET_MUTEREN.has(naam)) return { soort: 'server', staat: 'muteert zelf', reden: NIET_MUTEREN.get(naam) };
  const bestand = path.join(TEST, naam);
  const nul = draaiToets(bestand, null, null, forceer);
  if (nul.tijdout) return { soort: 'server', staat: 'te langzaam' };
  if (nul.gezakt > 0) return { soort: 'server', staat: 'al rood', gezakteZonderMutatie: nul.gezakt };
  if (!nul.toetsen) return { soort: 'server', staat: 'geen toetsen gedraaid' };
  if (nul.alGeslagen) return { soort: 'server', staat: 'slaat zichzelf over', overgeslagen: nul.overgeslagen };
  const na = draaiToets(bestand, { RTG_LIEG: '/api/' }, WACHT_MUTATIE, forceer);
  if (na.tijdout) return Object.assign(tijdoutMaarMeetbaar(bestand, { RTG_LIEG: '/api/' }, 'server'),
    { operator: 'liegpoort /api/' });
  return na.gezakt > 0
    ? { soort: 'server', staat: 'gezakt', operator: 'liegpoort /api/', gezakt: na.gezakt }
    : { soort: 'server', staat: 'overleefd', operator: 'liegpoort /api/' };
}

/* GERICHTE BRONMUTATIES gebruiken dezelfde draaier, herstelwacht en schrijver.
   De declaratie bevat alleen exacte bytes, hashes en de verwachte foutmelding;
   geen meegeleverd commando of gefingeerde uitslag. Een nieuwe kandidaat moet
   opnieuw worden gemeten. Voorbeeld: --gericht=/absolute/cases.json. */
const sha256 = bytes => require('crypto').createHash('sha256').update(bytes).digest('hex');
function gerichteBron(proef, wortel = WORTEL) {
  wortel = fs.realpathSync(wortel);
  if (!proef || typeof proef !== 'object' ||
      !/^test\/[a-zA-Z0-9_.-]+\.(?:test|e2e)\.js$/.test(proef.test || '') ||
      !/^(?:server|scripts|public)\/[a-zA-Z0-9_./-]+\.(?:js|html|css)$/.test(proef.module || '') ||
      proef.module.split('/').includes('..')) throw Error('Ongeldig gericht bron- of toetspad.');
  for (const [pad, verwacht] of [[proef.test, proef.testSha256], [proef.module, proef.sourceSha256]]) {
    const absoluut = path.join(wortel, pad);
    if (fs.realpathSync(absoluut) !== absoluut || !/^[a-f0-9]{64}$/.test(verwacht || '') ||
        sha256(fs.readFileSync(absoluut)) !== verwacht) throw Error('Gerichte bronbinding klopt niet: ' + pad);
  }
  const bron = fs.readFileSync(path.join(wortel, proef.module), 'utf8');
  if (typeof proef.find !== 'string' || !proef.find || typeof proef.replace !== 'string' ||
      proef.find === proef.replace || bron.split(proef.find).length !== 2 ||
      typeof proef.expectedFailure !== 'string' || !proef.expectedFailure.trim() ||
      typeof proef.rationale !== 'string' || !proef.rationale.trim())
    throw Error('Een gerichte mutant vereist één exacte vervanging, foutclaim en reden.');
  return { bron, mutant: bron.replace(proef.find, () => proef.replace) };
}
function laadGericht(bestand) {
  if (['.env', 'local.env', 'server/.env', 'deploy/live.env'].some(p => fs.existsSync(path.join(WORTEL, p))) ||
      ['DATABASE_URL', 'PG_URL', 'REDIS_URL', 'RTG_DATA_DIR', 'RTG_LIEG', 'RTG_METEN_OP_VUILE_BOOM'].some(k => process.env[k]))
    throw Error('Gerichte mutaties vereisen een geïsoleerde checkout zonder externe doelen.');
  const schoon = require('./lib/stempel').eisSchoneBoom('gerichte mutatiemeting');
  if (!schoon.ok) throw Error(schoon.reden);
  const spec = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  const git = args => require('child_process').execFileSync('git', args, { cwd: WORTEL, encoding: 'utf8' }).trim();
  if (spec.schema !== 'RTG_DIRECTED_MUTATIONS/v1' || !/^[a-f0-9]{40}$/.test(spec.commit || '') ||
      spec.commit !== git(['rev-parse', 'HEAD']) || !Array.isArray(spec.cases) || !spec.cases.length)
    throw Error('Gerichte mutaties vereisen de exacte huidige kandidaat en een niet-lege casuslijst.');
  const seen = new Set();
  for (const proef of spec.cases) {
    gerichteBron(proef);
    if (seen.has(proef.test)) throw Error('Dubbele gerichte toets: ' + proef.test);
    seen.add(proef.test);
  }
  if (typeof spec.evidenceDirectory !== 'string' || !path.isAbsolute(spec.evidenceDirectory))
    throw Error('Een absolute bewijsmap buiten de checkout is vereist.');
  fs.mkdirSync(spec.evidenceDirectory, { recursive: true });
  const bewijs = fs.realpathSync(spec.evidenceDirectory);
  if (bewijs === WORTEL || bewijs.startsWith(WORTEL + path.sep)) throw Error('Bewijsmap moet buiten de checkout staan.');
  const binding = { commit: spec.commit, tree: git(['rev-parse', 'HEAD^{tree}']), node: process.version,
    runtimeSha256: sha256(fs.readFileSync(process.execPath)), instrumentSha256: sha256(fs.readFileSync(__filename)),
    declarationSha256: sha256(fs.readFileSync(bestand)) };
  return { ...spec, evidenceDirectory: bewijs, binding };
}
const gerichteAssertie = require('./lib/tap-assertie');
function proefGericht(proef, spec) {
  const { bron, mutant } = gerichteBron(proef), absoluut = path.join(WORTEL, proef.module);
  const prefix = path.join(spec.evidenceDirectory, path.basename(proef.test));
  const complete = r => !r.tijdout && !r.error && !r.signal && r.toetsen > 0 && r.overgeslagen === 0;
  const groen = r => complete(r) && r.status === 0 && r.gezakt === 0;
  const voorBaseline = bronStand(null);
  const nul = draaiToets(path.join(WORTEL, proef.test), null, WACHT_NUL, false, prefix + '.baseline');
  const baselineSchade = bijwerkingVan(voorBaseline, bronStand(null));
  if (baselineSchade.length) { herstelBron(voorBaseline, baselineSchade); throw Error('Baseline wijzigt bron: ' + baselineSchade.join(', ')); }
  const evidence = { ...spec.binding, test: proef.test, module: proef.module,
    testSha256: proef.testSha256, sourceSha256: proef.sourceSha256,
    mutantSha256: sha256(mutant), rationale: proef.rationale, find: proef.find, replace: proef.replace,
    expectedFailure: proef.expectedFailure, baseline: nul, op: new Date().toISOString() };
  let staat = 'al rood', mutantRun, herstel;
  if (groen(nul)) {
    const voor = bronStand(absoluut);
    mutantRun = metMutatie(absoluut, mutant, () => draaiToets(path.join(WORTEL, proef.test), null,
      wachtVoorMutatie(nul), false, prefix + '.mutant'));
    const schade = bijwerkingVan(voor, bronStand(absoluut));
    if (schade.length) { herstelBron(voor, schade); staat = 'bijwerking'; evidence.bijwerking = schade; }
    else if (fs.readFileSync(absoluut, 'utf8') !== bron) throw Error('Mutatiebron niet hersteld: ' + proef.module);
    else {
      herstel = draaiToets(path.join(WORTEL, proef.test), null, WACHT_NUL, false, prefix + '.restored');
      const herstelSchade = bijwerkingVan(voorBaseline, bronStand(null));
      if (herstelSchade.length) { herstelBron(voorBaseline, herstelSchade); throw Error('Herproef wijzigt bron: ' + herstelSchade.join(', ')); }
      const assertie = gerichteAssertie(fs.readFileSync(prefix + '.mutant.tap', 'utf8'), proef.expectedFailure);
      staat = complete(mutantRun) && mutantRun.status === 1 && mutantRun.gezakt > 0 && assertie && groen(herstel)
        ? 'gezakt' : groen(mutantRun) && groen(herstel) ? 'overleefd' : 'onvolledig gericht bewijs';
    }
  }
  evidence.mutant = mutantRun || null; evidence.restored = herstel || null; evidence.staat = staat;
  const bewijsbestand = prefix + '.evidence.json';
  fs.writeFileSync(bewijsbestand, JSON.stringify(evidence, null, 2) + '\n');
  return { soort: 'gericht', staat, module: proef.module, operator: 'expliciete bronmutatie',
    gezakt: mutantRun ? mutantRun.gezakt : 0, geprobeerd: mutantRun ? 1 : 0,
    bewijs: { bestand: bewijsbestand, sha256: sha256(fs.readFileSync(bewijsbestand)), commit: spec.commit,
      sourceSha256: proef.sourceSha256, testSha256: proef.testSha256 } };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const losse = args.filter(a => !a.startsWith('--'));
  const alleen = args.includes('--puur') ? 'puur' : args.includes('--server') ? 'server' : null;
  const forceer = args.includes('--force-exit');
  const gerichtArg = args.find(a => a.startsWith('--gericht='));
  const gericht = gerichtArg ? laadGericht(gerichtArg.slice(10)) : null;

  /* HET AFBOUWSLOT, EN WAAROM HET HIER ONTBRAK.

     Dit is het meest bronmuterende script in huis: het verandert echte
     bestanden in server/ en zet ze in een finally terug. Precies waar
     scripts/afbouw-slot.js voor bedoeld is ("een tijdelijk ijkbestand mag nooit
     een geldige scan vervuilen") -- maar het slot werd alleen gepakt door
     test-runner.js, release-gate.js en staging-repetitie.js. Draaide iemand
     `npm run mutatie` naast `npm test`, dan las de suite gemuteerde bron en
     zakten er toetsen op code die niemand had geschreven.

     Twee dingen die dit voorkomt, en de tweede is de ergste:
       1. een andere lezer ziet halverwege een gemuteerd bestand;
       2. ruimEerderOp() hieronder zet de LEVENDE mutaties van een tweede
          mutatieronde terug -- die denkt dan dat hij zijn eigen bron muteert
          terwijl er al iets anders in staat, en de uitslag is onzin.

     Daarom vóór ruimEerderOp(), en binnen require.main: test/mutatiewacht.test.js
     IMPORTEERT deze module, en een slot dat bij het laden dichtklapt zou die
     toets het slot laten grijpen zonder ooit iets te muteren. */
  const geefAfbouwSlotVrij = require('./afbouw-slot').pak('mutatiemotor');
  void geefAfbouwSlotVrij; // pak() hangt zichzelf al aan exit/SIGINT/SIGTERM

  /* EERST OPRUIMEN WAT EEN VORIGE RONDE HEEFT LATEN STAAN, en het HARDOP zeggen.
     Een stille opruiming laat niemand weten dat er iets was blijven liggen, en dan
     mist iedereen het patroon dat de motor wordt afgebroken op een manier die zijn
     handlers niet halen (kill -9, of een SIGTERM tijdens spawnSync). */
  const opgeruimd = ruimEerderOp();
  if (opgeruimd.length) {
    console.log('  LET OP: een vorige ronde is afgebroken met een mutatie open. Teruggezet:');
    for (const p of opgeruimd) console.log('    ' + path.relative(WORTEL, p));
    console.log('');
  }
  if (args.includes('--opruimen')) { console.log(opgeruimd.length ? '' : '  niets om op te ruimen\n'); process.exit(0); }

  let namen = fs.readdirSync(TEST).filter(n => n.endsWith('.test.js')).sort();
  if (losse.length) namen = losse.map(a => path.basename(a));
  if (gericht) namen = gericht.cases.map(p => path.basename(p.test));

  const puur = namen.filter(n => !isServerToets(n));
  const server = namen.filter(n => isServerToets(n));
  console.log('\nDE MUTATIEMOTOR -- ' + puur.length + ' pure toetsen (bronmutatie), ' +
    server.length + ' servertoetsen (liegpoort)\n');

  /* De vastgelegde uitslag EN de voortgang van een afgebroken ronde. De tweede
     wint bij een botsing: die is later. */
  const laad = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')).toetsen || {}; } catch (e) { return {}; } };
  /* Een gerichte herproef mag geen half afgemaakte VOLLEDIGE ronde uit de
     voortgangscache mee vastleggen. Bij losse bestanden is MUTATIES.json daarom
     de basis; de uitkomst van die losse proef ververst daarna de cache vanzelf. */
  const uitslag = Object.assign(laad(UITSLAG), losse.length || gericht ? {} : laad(VOORTGANG));
  const opnieuw = !!gericht || args.includes('--opnieuw');
  /* Na ELK bestand wegschrijven, en overslaan wat er al in staat. Het serverdeel
     duurt uren; een motor die alleen aan het eind wegschrijft verliest bij een
     ctrl-C alles, en dan draait niemand hem ooit af. */
  /* Op naam gesorteerd wegschrijven, en NIET met de replacer-array van
     JSON.stringify: die filtert ook de sleutels van de geneste objecten weg, dus
     dan staat er wel een nette lijst met bestandsnamen en geen enkele uitslag
     erachter. Een gesorteerde kopie bouwen is de saaie en juiste manier. */
  const schrijf = (doel) => {
    const op = {};
    for (const k of Object.keys(uitslag).sort()) op[k] = uitslag[k];
    fs.mkdirSync(path.dirname(doel), { recursive: true });
    fs.writeFileSync(doel, JSON.stringify({ stempel: stempel(),
      uitleg: 'Per toetsbestand: kan hij zakken? Pure toetsen krijgen een bronmutatie in de ' +
        'module die ze laden; servertoetsen krijgen de liegpoort (RTG_LIEG). scherp = de deuren ' +
        'bleven open, dus hij zakte op de INHOUD en niet op de inlog.',
      grens: 'een toets die zakt is bewezen GEVOELIG, niet bewezen GOED -- hij kan op de ' +
        'verkeerde reden zakken. Een toets die groen blijft is niet bewezen waardeloos: de ' +
        'operatoren zijn mechanisch en er zijn fouten die ze niet maken.',
      toetsen: op }, null, 2) + '\n');
  };
  const bewaar = () => schrijf(VOORTGANG);      // na elk bestand: buiten de repo
  const vastleggen = () => schrijf(UITSLAG);    // na een fase: in de repo
  const gedaan = (naam) => !opnieuw && uitslag[naam] && uitslag[naam].staat !== 'geen toetsen gedraaid';

  /* OM DE VIJFENTWINTIG OOK IN DE REPO, en die regel kostte honderdtachtig
     metingen om te leren. De voortgang stond buiten de repo (server/data/, in
     .gitignore) zodat de werkboom niet uren openstond. Toen werd de container
     opnieuw opgebouwd: /tmp weg, de worktree weg, server/data/ weg. Wat er
     overbleef was wat er GECOMMIT stond -- 141 van de 320 metingen.

     Duurzaamheid komt hier dus niet van een bestand op schijf maar van pushen.
     Een fase van 399 bestanden is te lang om als eenheid te bewaren, dus legt de
     motor nu elke 25 bestanden tussentijds vast. Dat is een open werkboom van
     een paar minuten in ruil voor werk dat een herstart overleeft. */
  const OM_DE = 25;
  let sindsVastleggen = 0;

  const doe = (lijst, proef) => {
    let n = 0;
    for (const naam of lijst) {
      n++;
      if (gedaan(naam)) { continue; }
      const r = proef(naam);
      uitslag[naam] = r;
      bewaar();
      if (++sindsVastleggen >= OM_DE) { vastleggen(); sindsVastleggen = 0; console.log('        (tussenstand vastgelegd in MUTATIES.json)'); }
      console.log('  ' + String(n).padStart(4) + '/' + lijst.length + '  ' + naam.padEnd(42) +
        r.staat + (r.operator ? '  [' + r.operator + (r.module ? ' in ' + r.module : '') + ']' : ''));
    }
  };

  if (gericht) {
    doe(namen, n => proefGericht(gericht.cases.find(p => path.basename(p.test) === n), gericht));
    vastleggen();
    process.exit(namen.every(n => uitslag[n].staat === 'gezakt') ? 0 : 1);
  }

  if (alleen !== 'server') {
    console.log('  --- A: pure toetsen, bronmutatie (eerste plek per operator) ---');
    doe(puur, (n) => proefPuur(n, 1, forceer));
    vastleggen();
    /* DE DIEPE RONDE, alleen over de overlevers. Een overlever kan twee dingen
       betekenen -- de toets legt het gedrag niet vast, of de motor heeft geen code
       geraakt die deze toets aanroept -- en die twee mag je niet op een hoop
       gooien. Meer plekken per operator, en alleen voor de minderheid die het
       nodig heeft; anders kost de eerste ronde al uren. */
    const overlevers = puur.filter(n => uitslag[n] && uitslag[n].staat === 'overleefd');
    if (overlevers.length) {
      /* ALLE plekken, niet acht. De acht was een tijdsbesparing, en hij
         produceerde valse beschuldigingen: in server/db/ledengids.js woont de
         geteste logica voorbij de achtste ===, dus de motor stopte met meten
         precies voordat hij raak kon schieten -- en noteerde 'overleefd' alsof
         de TOETS niets vastlegde. Een pure toets kost seconden; de eerlijke
         meting is er dus gewoon te betalen. */
      console.log('\n  --- A-diep: ' + overlevers.length + ' overlevers, elke plek per operator ---');
      for (const naam of overlevers) {
        const r = proefPuur(naam, 1000, forceer);
        uitslag[naam] = r;
        bewaar();
        console.log('        ' + naam.padEnd(42) + r.staat +
          (r.operator ? '  [' + r.operator + ' in ' + r.module + ']' : '  (' + (r.geprobeerd || 0) + ' mutaties geprobeerd)'));
      }
      vastleggen();
    }
  }
  if (alleen !== 'puur') {
    console.log('  --- B: servertoetsen, liegpoort ---');
    doe(server, n => proefServer(n, forceer));
    vastleggen();

    /* FASE C, DE SCHERPE RONDE. Fase B laat ALLES liegen, ook de deur waardoor
       een toets binnenkomt -- dan struikelt hij bij de voorbereiding en zakt de
       rest vanzelf. Dat telt als afhankelijkheid van echt gedrag, maar bij "399
       van de 399 gezakt" weet je niet meer of het de INHOUD was of de inlog.

       Hier blijven de deuren open (RTG_LIEG_NIET) en liegt alleen het domein
       zelf. Zakt hij dan nog, dan kijkt er echt iemand naar de inhoud. Alleen
       zinvol voor wie in fase B zakte: een overlever daar overleeft dit ook.

       De uitslag komt ERBIJ als `scherp` en vervangt de staat NIET. Zou hij de
       staat overschrijven, dan verdwijnt het onderscheid tussen "hangt niet af
       van echte antwoorden" en "hangt er wel van af, maar niet van zijn eigen
       domein" -- en dat onderscheid is precies waar deze ronde voor is. */
    const scherpKandidaten = server.filter(n => uitslag[n] && uitslag[n].staat === 'gezakt' && !uitslag[n].scherp);
    if (scherpKandidaten.length && !args.includes('--geen-scherp')) {
      console.log('\n  --- C: scherpe ronde, ' + scherpKandidaten.length + ' toetsen, deuren blijven open ---');
      let m = 0;
      for (const naam of scherpKandidaten) {
        const r = proefServerScherp(naam);
        uitslag[naam] = Object.assign({}, uitslag[naam], { scherp: r.staat });
        bewaar();
        if (++m % OM_DE === 0) vastleggen();
        console.log('  ' + String(m).padStart(4) + '/' + scherpKandidaten.length + '  ' +
          naam.padEnd(42) + 'scherp: ' + r.staat);
      }
      vastleggen();
    }
  }

  const per = (s) => Object.values(uitslag).filter(x => x.staat === s).length;
  const perScherp = (s) => Object.values(uitslag).filter(x => x.scherp === s).length;
  console.log('\n  gezakt (bewezen gevoelig)  ' + per('gezakt'));
  /* GESPLITST, want een overlever met een schot en een met dertig zijn niet
     hetzelfde soort bevinding. Zie DUN_ONDER hierboven. */
  const over = overleverTelling(uitslag);
  console.log('  overleefd                  ' + over.totaal +
    (over.totaal ? '  (' + over.beproefd + ' beproefd, ' + over.dun +
      ' met minder dan ' + DUN_ONDER + ' pogingen -- die zeggen iets over de motor)' : ''));
  console.log('  niet te meten              ' + (Object.keys(uitslag).length - per('gezakt') - per('overleefd')));
  const scherpGemeten = perScherp('gezakt') + perScherp('overleefd');
  if (scherpGemeten) {
    console.log('\n  SCHERP (alleen het eigen domein loog, de deuren bleven open)');
    console.log('    zakt op de inhoud        ' + perScherp('gezakt'));
    console.log('    zakte alleen op de inlog ' + perScherp('overleefd'));
  }
  console.log('\n  Uitslag in MUTATIES.json; npm run bewijs zet hem in BEWIJS.md.\n');
}

module.exports = { wachtVoorMutatie, gerichteAssertie, gerichteBron, laadGericht, proefGericht, OPERATOREN, muteer, codemasker, modulesVan, UITSLAG, VOORTGANG, NIET_MUTEREN,
  DUN_ONDER, dekkingVan, overleverTelling,
  SPOOR, ruimEerderOp, schrijfSpoor, metMutatie, DEUREN,
  /* draaiToets naar buiten, zodat scripts/outputproef.js hem kan gebruiken in
     plaats van namaken. Hij weet dingen die je niet twee keer wilt leren: de
     reporter moet op TAP staan (anders leest niemand de uitslag op Node 24), en
     een time-out krijgt SIGKILL en geen SIGTERM (anders blijven er wezen achter
     die poorten vasthouden en latere metingen vervuilen). */
  draaiToets,
  /* De bijwerkingswacht, zodat test/mutatiebijwerking.test.js hem in een eigen
     repo kan beproeven in plaats van in deze werkboom. */
  bronStand, bijwerkingVan, herstelBron,
  /* De opruimwacht naar buiten, want een wacht die je niet kunt AANROEPEN kun je
     ook niet toetsen -- en dan is hij een belofte. test/mutatiewacht.test.js
     meldt een bestand aan, muteert het, stuurt SIGTERM en kijkt of het terugstaat. */
  aanmelden: (pad, bron) => open.set(pad, bron),
  afmelden: (pad) => open.delete(pad),
  zetTerug };
