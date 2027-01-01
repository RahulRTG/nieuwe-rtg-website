#!/usr/bin/env node
'use strict';
/* ============================================================================
   DE VOLTOOIPROEF -- bewijs 3, 5 en 7 uit BETROUWBAARHEID.md, per onderdeel
   uit MAPPEN, in de gecontroleerde testwereld.

   WAAROM DIT BESTAAT. APPWERKT.json had voor bijna elke rij drie bewijzen op
   GEEN_FIXTURE: voltooibaar (kan de hele bedoeling worden afgemaakt),
   persistent (staat de uitkomst er na een herstart en in een nieuwe sessie
   nog, en staat hij in de OPSLAG) en herstelbaar (overleeft het dubbelklik, een
   herhaald verzoek, een afgebroken verzoek en een crash). De ketenproeven
   leveren alleen het eerste, en met opzet (scripts/lib/appcontract.js, kop):
   ze herstarten niets en laten niets crashen. Deze proef doet dat wel, en mag
   daarom alle drie leveren. Menselijk krijgt hieronder een afzonderlijk contract.

   DE TESTWERELD (BETROUWBAARHEID.md par. 4) is hier een wegwerpserver met:
     - een eigen datamap (wegwerpdata),
     - de postvanger voor mail en de sms-sandbox (server/post-vanger.js,
       server/sms-sandbox.js): de proef WEIGERT te meten als er in haar
       omgeving post naar buiten kan (scripts/lib/postvanger.js),
     - een nette herstart (SIGTERM) en een crash (SIGKILL) op dezelfde map,
     - en een lezer van de opslag die buiten de server om leest.
   Geen vlag in een poort: de server draait de gewone code. De adapters
   vervangen een rail, nooit een poort (MAGNAATLAB.md par. 3).

   PER ONDERDEEL EEN SCENARIO in scripts/lib/voltooi/<naam>.js. Daarin staan de
   routes letterlijk, en daarop rust de koppeling die scripts/lib/bewijsbron.js
   meet: het scenario moet routes raken die de ingang zelf aanroept. Een
   scenario dat elders landt, levert niets.

   WAT EEN STAP IS: handelt het lid (of zijn tweede toestel), en ziet de
   ontvanger daarna de verandering? `gesloten` als het klopt, `open` als de
   handeling lukte maar de uitkomst niet klopt, `stuk` als het werk zelf al niet
   lukte. Dezelfde woorden als de ketenregisters, want dezelfde lezer leest ze.

   BEWIJS 8 (MENSELIJK) BIJ API-SCENARIO'S (18 oktober 2026).
   scripts/appwerkt.js ziet op het scherm of een kale fout de gebruiker bereikt
   en zei bij elke rij: "of een foutMELDING bruikbaar is, vraagt de storingen
   uit bewijs 7". Die storingen staan hier. Daarom leidt deze proef per
   onderdeel uit ALLE antwoorden die het lid kreeg (ook tijdens de dubbeltik,
   het afgebroken verzoek en na de crash) drie schakels af: geen kale 5xx of
   weggevallen verbinding, geen antwoord zonder leesbaar lijf, en elke
   weigering draagt een melding in woorden en geen stacktrace. Een scenario
   dat geen enkele weigering uitlokte, heeft dat laatste niet laten zien: dan
   draagt menselijk GEEN schakels en `nietBeproefd` met de reden, en APPWERKT
   leest dat als NIET_GETEST en nooit als bewezen. Een scenario kan dit bewijs
   niet zelf schrijven. Expliciete browser-scenario's toetsen daarentegen echte
   zichtbare feedback en bediening met afzonderlijke menselijk-stappen. De
   browserbinding eist de geobserveerde ingang, toestand en bestemmingen en
   weigert paginafouten. Dit is geen menselijke EXPERIENCEWERKT-beoordeling.

   BEWIJS 6 (BEVOEGD) KAN EXPLICIET WORDEN AANGELEVERD AAN DE BEVOEGDRONDE.
   Een scenario markeert daarvoor een daadwerkelijk uitgevoerde vreemde-actor-
   stap met `stap('bevoegd', ...)`. De stap blijft tevens onderdeel van de
   kernworkflow. Alleen een volledig gesloten kernworkflow plus minstens één
   gesloten gemarkeerde tegenproef vormt appbewijs; tekst of een losse 401
   wordt nooit automatisch opgewaardeerd. BEVOEGD.json blijft de enige bron die
   APPWERKT voor bewijs 6 leest en laat concrete IDOR/rollekken altijd winnen.

   WAT DEZE PROEF NIET IS, en dat staat per onderdeel onder `grens`:
     - API-scenario's lezen routes; expliciete browser-scenario's lezen echte
       schermtaken. Hun bronbinding en versheid omvatten ook de UI-bronnen;
     - geen Redis en geen PostgreSQL: herstelbaar is hier een proces dat sterft
       op SQLite, niet een gedeelde opslag die wegvalt;
     - geen bezorging: de postvanger bewijst wat het huis wilde versturen en dat
       het nergens heen ging, niet dat het aankwam.

   Draaien:  npm run voltooiproef             (print, zakt op een open schakel)
             npm run voltooiproef:vast        (schrijft VOLTOOIPROEF.json; eist
                                               een schone boom)
             node scripts/voltooiproef.js --alleen=sessies
   ============================================================================ */
const fs = require('fs');
const path = require('path');
const { stempel: huisStempel, eisSchoneBoom } = require('./lib/stempel');
const { maakWereld } = require('./lib/voltooiwereld');

const WORTEL = path.join(__dirname, '..');
const DOEL = path.join(WORTEL, 'VOLTOOIPROEF.json');
const MAP = path.join(__dirname, 'lib', 'voltooi');
const BEWIJZEN = ['voltooibaar', 'persistent', 'herstelbaar'];
/* API: afgeleid uit antwoorden. Browser: afzonderlijke zichtbare proeven. */
const AFGELEID = 'menselijk';
/* Een scenario mag een stap die een vreemde actor werkelijk uitvoert expliciet
   als `bevoegd` aanmerken. Die stap blijft onderdeel van `voltooibaar`; voor
   bevoegdheid vormt hij samen met de volledig gesloten kernworkflow een
   afzonderlijke positieve + negatieve kruisproef. Losse 401-antwoorden of
   woorden in een stapnaam worden nooit automatisch als bevoegdheidsbewijs
   geïnterpreteerd. */
const BEVOEGD = 'bevoegd';

/* DE SCENARIO'S STAAN HIER LETTERLIJK, en niet als een require over een
   mapinhoud. De versheid van VOLTOOIPROEF.json rekent alleen wijzigingen mee in
   wat dit instrument via een LETTERLIJKE require bereikt (sluiting() in
   ./lib/stempel.js); een berekende require ziet die niet. Met readdirSync +
   require(path.join(...)) bleef het register daardoor "vers" -- en de rij
   BEWEZEN -- terwijl het scenario dat het bewijs leverde was veranderd. Een
   bestand in de map dat hier niet staat, laat de proef weigeren in plaats van
   stil niet mee te tellen. */
const SCENARIOS = {
  'camera.js': require('./lib/voltooi/camera'),
  'videobellen.js': require('./lib/voltooi/videobellen'),
  'juridisch.js': require('./lib/voltooi/juridisch'),
  'rtfoundation-keuze.js': require('./lib/voltooi/rtfoundation-keuze'),
  'aankomst.js': require('./lib/voltooi/aankomst'),
  'appdossier.js': require('./lib/voltooi/appdossier'),
  'attenties.js': require('./lib/voltooi/attenties'),
  'berichten.js': require('./lib/voltooi/berichten'),
  'bescherming.js': require('./lib/voltooi/bescherming'),
  'browser.js': require('./lib/voltooi/browser'),
  'bank.js': require('./lib/voltooi/bank'),
  'buurtruil.js': require('./lib/voltooi/buurtruil'),
  'cellier.js': require('./lib/voltooi/cellier'),
  'cercle.js': require('./lib/voltooi/cercle'),
  'clips.js': require('./lib/voltooi/clips'),
  'commerce.js': require('./lib/voltooi/commerce'),
  'connect.js': require('./lib/voltooi/connect'),
  'decisionroom.js': require('./lib/voltooi/decisionroom'),
  'entourage.js': require('./lib/voltooi/entourage'),
  'flits.js': require('./lib/voltooi/flits'),
  'foodcourt.js': require('./lib/voltooi/foodcourt'),
  'foundationzorg.js': require('./lib/voltooi/foundationzorg'),
  'garderobe.js': require('./lib/voltooi/garderobe'),
  'geven.js': require('./lib/voltooi/geven'),
  'gegevens.js': require('./lib/voltooi/gegevens'),
  'geldcommand.js': require('./lib/voltooi/geldcommand'),
  'balans.js': require('./lib/voltooi/balans'),
  'hangar.js': require('./lib/voltooi/hangar'),
  'horeca.js': require('./lib/voltooi/horeca'),
  'huis.js': require('./lib/voltooi/huis'),
  'ik.js': require('./lib/voltooi/ik'),
  'krant.js': require('./lib/voltooi/krant'),
  'klimaat.js': require('./lib/voltooi/klimaat'),
  'kwesties.js': require('./lib/voltooi/kwesties'),
  'library.js': require('./lib/voltooi/library'),
  'labfonds.js': require('./lib/voltooi/labfonds'),
  'leven.js': require('./lib/voltooi/leven'),
  'gezin.js': require('./lib/voltooi/gezin'),
  'betalen.js': require('./lib/voltooi/betalen'),
  'bestellen.js': require('./lib/voltooi/bestellen'),
  'assets.js': require('./lib/voltooi/assets'),
  'bellen.js': require('./lib/voltooi/bellen'),
  'logboek.js': require('./lib/voltooi/logboek'),
  'loonstrook.js': require('./lib/voltooi/loonstrook'),
  'loopbaan.js': require('./lib/voltooi/loopbaan'),
  'maison.js': require('./lib/voltooi/maison'),
  'magnaat.js': require('./lib/voltooi/magnaat'),
  'mall.js': require('./lib/voltooi/mall'),
  'mecenaat.js': require('./lib/voltooi/mecenaat'),
  'mediaos.js': require('./lib/voltooi/mediaos'),
  'mijnmall.js': require('./lib/voltooi/mijnmall'),
  'move.js': require('./lib/voltooi/move'),
  'muziek.js': require('./lib/voltooi/muziek'),
  'nalatenschap.js': require('./lib/voltooi/nalatenschap'),
  'navigatie.js': require('./lib/voltooi/navigatie'),
  'neigingen.js': require('./lib/voltooi/neigingen'),
  'nieuws.js': require('./lib/voltooi/nieuws'),
  'ontdek.js': require('./lib/voltooi/ontdek'),
  'passkeys.js': require('./lib/voltooi/passkeys'),
  'ov.js': require('./lib/voltooi/ov'),
  'ovroutes.js': require('./lib/voltooi/ovroutes'),
  'onderneming.js': require('./lib/voltooi/onderneming'),
  'office.js': require('./lib/voltooi/office'),
  'partnernetwerk.js': require('./lib/voltooi/partnernetwerk'),
  'pay.js': require('./lib/voltooi/pay'),
  'podium.js': require('./lib/voltooi/podium'),
  'post.js': require('./lib/voltooi/post'),
  'projectroom.js': require('./lib/voltooi/projectroom'),
  'pulse.js': require('./lib/voltooi/pulse'),
  'rechterhand.js': require('./lib/voltooi/rechterhand'),
  'reisboek.js': require('./lib/voltooi/reisboek'),
  'rendezvous.js': require('./lib/voltooi/rendezvous'),
  'reizen.js': require('./lib/voltooi/reizen'),
  'rtfbord.js': require('./lib/voltooi/rtfbord'),
  'rtfbuurt.js': require('./lib/voltooi/rtfbuurt'),
  'rtfportaal.js': require('./lib/voltooi/rtfportaal'),
  'rtfschrift.js': require('./lib/voltooi/rtfschrift'),
  'relaties.js': require('./lib/voltooi/relaties'),
  'rtgone.js': require('./lib/voltooi/rtgone'),
  'residentie.js': require('./lib/voltooi/residentie'),
  'routedossier.js': require('./lib/voltooi/routedossier'),
  'rtmail.js': require('./lib/voltooi/rtmail'),
  'salon.js': require('./lib/voltooi/salon'),
  'school.js': require('./lib/voltooi/school'),
  'rtgcode.js': require('./lib/voltooi/rtgcode'),
  'sessies.js': require('./lib/voltooi/sessies'),
  'sitemaker.js': require('./lib/voltooi/sitemaker'),
  'snaps.js': require('./lib/voltooi/snaps'),
  'sociaal.js': require('./lib/voltooi/sociaal'),
  'spelen.js': require('./lib/voltooi/spelen'),
  'sport.js': require('./lib/voltooi/sport'),
  'stad.js': require('./lib/voltooi/stad'),
  'spelavond.js': require('./lib/voltooi/spelavond'),
  'tabzorg.js': require('./lib/voltooi/tabzorg'),
  'reistab.js': require('./lib/voltooi/reistab'),
  'terplaatse.js': require('./lib/voltooi/terplaatse'),
  'table.js': require('./lib/voltooi/table'),
  'theater.js': require('./lib/voltooi/theater'),
  'tweedescherm.js': require('./lib/voltooi/tweedescherm'),
  'uitgaan.js': require('./lib/voltooi/uitgaan'),
  'vandaag.js': require('./lib/voltooi/vandaag'),
  'veilig.js': require('./lib/voltooi/veilig'),
  'vertegenwoordiging.js': require('./lib/voltooi/vertegenwoordiging'),
  'verificatie.js': require('./lib/voltooi/verificatie'),
  'vrienden.js': require('./lib/voltooi/vrienden'),
  'wallet.js': require('./lib/voltooi/wallet'),
  'wereldlaag.js': require('./lib/voltooi/wereldlaag'),
  'wonen.js': require('./lib/voltooi/wonen'),
  'vonk.js': require('./lib/voltooi/vonk'),
  'wbw.js': require('./lib/voltooi/wbw'),
  'werk.js': require('./lib/voltooi/werk'),
  'werkos.js': require('./lib/voltooi/werkos'),
  'vluchten.js': require('./lib/voltooi/vluchten'),
  'vooruitzicht.js': require('./lib/voltooi/vooruitzicht')
};

function scenarios(alleen) {
  const inMap = fs.readdirSync(MAP).filter((n) => n.endsWith('.js')).sort();
  const vergeten = inMap.filter((n) => !SCENARIOS[n]);
  if (vergeten.length) throw new Error('scenario(s) in scripts/lib/voltooi/ die niet in SCENARIOS staan: ' + vergeten.join(', ') +
    ' -- zet ze er met een letterlijke require bij, anders ziet de versheid een wijziging erin niet');
  return Object.keys(SCENARIOS).sort()
    .filter((n) => !alleen || n === alleen + '.js')
    .map((n) => Object.assign({ bestand: 'scripts/lib/voltooi/' + n }, SCENARIOS[n]));
}

function bevoegdUit(kern, tegenproeven, afgebroken) {
  if (!tegenproeven.length) {
    return { schakels: [], storingen: [], telling: { schakels: 0, gesloten: 0, open: 0, stuk: 0 },
      sluit: false, nietBeproefd: 'het scenario markeerde geen uitgevoerde kruisproef met een vreemde actor' };
  }
  const eigen = { nr: 1, soort: 'bevoegde-workflow',
    wat: 'de bevoegde actor voltooit de volledige kernworkflow',
    stand: kern.sluit ? 'gesloten' : 'open',
    ziet: kern.telling.gesloten + ' van de ' + kern.telling.schakels + ' kernschakels gesloten' };
  const schakels = [eigen, ...tegenproeven];
  const telling = { schakels: schakels.length, gesloten: 0, open: 0, stuk: 0 };
  for (const s of schakels) telling[s.stand]++;
  return { schakels, storingen: [], telling,
    sluit: telling.gesloten === telling.schakels && !afgebroken };
}

function sluitDeel(bewijs, schakels, herstarts, afgebroken, browser = false) {
  const telling = { schakels: schakels.length, gesloten: 0, open: 0, stuk: 0 };
  for (const s of schakels) {
    if (!['gesloten', 'open', 'stuk'].includes(s.stand)) throw new Error('onbekende schakelstand');
    telling[s.stand]++;
  }
  const ontbreekt = [];
  if (schakels.length < 3) ontbreekt.push('minder dan drie uitgevoerde schakels');
  if (bewijs === 'persistent' && !(herstarts?.netjes >= 1)) ontbreekt.push('geen uitgevoerde nette herstart');
  if (bewijs === 'herstelbaar' && !(herstarts?.crash >= 1)) ontbreekt.push('geen uitgevoerde crash');
  if (browser) {
    const fout = require('./lib/browservoltooicontract').browserHerstartKoppeling(bewijs, schakels, herstarts);
    if (fout) ontbreekt.push(fout);
  }
  return { schakels, storingen: [], telling,
    sluit: !ontbreekt.length && telling.open === 0 && telling.stuk === 0 && !afgebroken,
    ...(ontbreekt.length ? { ontbreekt } : {}) };
}

function controleerBrowserResultaat(sc, uit) {
  const { CONTRACT } = require('./lib/appcontract');
  const { browserKoppeling } = require('./lib/browservoltooicontract');
  const c = CONTRACT[sc.functie];
  if (!c) return 'browser-scenario heeft geen appcontract';
  const reg = JSON.stringify({ stempel: { instrument: 'scripts/voltooiproef.js' }, apps: { [sc.functie]: uit } });
  const lees = rel => rel === 'VOLTOOIPROEF.json' ? reg : fs.readFileSync(path.join(WORTEL, rel), 'utf8');
  for (const b of BEWIJZEN.concat(AFGELEID)) {
    if (!c[b] || c[b].kanaal !== 'browser') return 'geen browsercontract voor ' + b;
    const koppeling = browserKoppeling(sc.functie, sc.ingang, c, c[b], lees, b);
    if (koppeling.fout) return koppeling.fout;
    if (koppeling.defect) return 'browser- of documentfouten tijdens de taak';
  }
  return null;
}

async function meetScenario(sc) {
  if (sc.kanaal && sc.kanaal !== 'browser') throw new Error('onbekend scenario-kanaal: ' + sc.kanaal);
  const dimensies = sc.kanaal === 'browser' ? BEWIJZEN.concat(AFGELEID) : BEWIJZEN;
  const boek = Object.fromEntries(dimensies.map((b) => [b, []]));
  const tegenproeven = [];
  let w;
  /* Een stap faalt nooit stil: een uitzondering wordt `stuk` met de fout erbij,
     en API-scenario's kunnen onafhankelijke vervolgstappen blijven meten.
     Browserketens breken via toets() af na een ongeldige schermtoestand; de
     fout blijft vastgelegd en alle dimensies blijven dan niet-groen. */
  const stap = async (bewijs, wat, fn) => {
    const doel = bewijs === BEVOEGD ? 'voltooibaar' : bewijs;
    if (!boek[doel]) throw new Error('onbekend bewijs ' + bewijs + ' in ' + sc.bestand);
    const t0 = Date.now();
    const nr = boek[doel].length + 1;
    const herstartsVoor = sc.kanaal === 'browser'
      ? { netjes: w.herstarts.netjes, crash: w.herstarts.crash }
      : null;
    try {
      const r = await fn();
      const regel = { nr, wat, stand: r && r.klopt ? 'gesloten' : 'open', ziet: r && r.ziet || null, ms: Date.now() - t0,
        ...(herstartsVoor ? { herstartsVoor } : {}) };
      boek[doel].push(regel);
      if (bewijs === BEVOEGD) tegenproeven.push({ ...regel, nr: tegenproeven.length + 2, soort: 'tegenproef' });
    } catch (e) {
      const regel = { nr, wat, stand: 'stuk', fout: String(e && e.message || e).slice(0, 300), ms: Date.now() - t0,
        ...(herstartsVoor ? { herstartsVoor } : {}) };
      boek[doel].push(regel);
      if (bewijs === BEVOEGD) tegenproeven.push({ ...regel, nr: tegenproeven.length + 2, soort: 'tegenproef' });
    }
  };
  /* `omgeving`: een scenario dat een herleidbaar mens van het kantoor nodig
     heeft, draait in de kantoorwereld (KANTOORWERELD in ./lib/voltooiwereld.js).
     De postvanger-grendel geldt daar net zo. */
  w = await maakWereld(path.basename(sc.bestand, '.js'), sc.omgeving, { behoudAdres: sc.kanaal === 'browser' });
  let afgebroken = null;
  try { await sc.loop(w, stap); }
  catch (e) { afgebroken = String(e && e.message || e).slice(0, 300); }
  const post = w.berichten();
  w.klaar();
  const uit = { scenario: sc.bestand, ingang: sc.ingang, persona: sc.persona, belofte: sc.belofte, grens: sc.grens,
    herstarts: w.herstarts, afgebroken,
    /* Wat de postvanger ving. Geen inhoud en geen adres: de soort, het onderwerp
       en hoeveel. Dat er iets ligt, bewijst dat het huis het wilde versturen;
       dat het nergens heen ging, bewijst de grendel. */
    post: { gevangen: post.length, naarBuiten: 0,
      onderwerpen: post.map((b) => b.soort + ': ' + (b.onderwerp || '(geen onderwerp)')) } };
  if (sc.kanaal === 'browser') {
    uit.kanaal = 'browser';
    uit.browser = w.browser || null;
  } else uit[AFGELEID] = menselijkUit(w.antwoorden(), afgebroken);
  for (const b of dimensies) {
    /* Een bewijs zonder stappen sluit NIET: niets gemeten is geen groen. En een
       scenario dat halverwege afbrak, sluit ook niet -- ook als de stappen die
       wel liepen allemaal dicht waren. */
    uit[b] = sluitDeel(b, boek[b], w.herstarts, afgebroken, sc.kanaal === 'browser');
  }
  if (sc.kanaal === 'browser') {
    uit[AFGELEID].kanaal = 'browser';
    const fout = controleerBrowserResultaat(sc, uit);
    if (fout) {
      uit.afgebroken = uit.afgebroken || fout;
      for (const b of dimensies) uit[b].sluit = false;
    }
  }
  uit[BEVOEGD] = bevoegdUit(uit.voltooibaar, tegenproeven, uit.afgebroken);
  return uit;
}

/* De grens tussen een melding in woorden en een kale fout, zoals een lid hem
   ziet: een zin van ten minste acht tekens met letters erin, zonder stacktrace
   en zonder de naam van een JavaScript-fout. Alleen de `error`-tekst telt: dat
   is het veld dat elk scherm van dit huis aan de gebruiker toont. */
const KAAL = /TypeError|ReferenceError|SyntaxError|RangeError|Cannot read propert|is not a function|is not defined|\n\s+at\s|^Error:/;
function inWoorden(melding) {
  return typeof melding === 'string' && melding.trim().length >= 8 && /[A-Za-z]/.test(melding) && !KAAL.test(melding);
}

function menselijkUit(antwoorden, afgebroken) {
  const n = antwoorden.length;
  /* BETROUWBAARHEID par. 3: een expliciete configuratieweigering is geen
     kale serverfout. Dit bewijst alleen de melding; de route blijft 503 en
     haar functionele/configuratiebewijs wordt hier niet opgewaardeerd. */
  const configuratie = (a) => a.status === 503 && a.lijf && inWoorden(a.melding) && inWoorden(a.hoe);
  const kaal = antwoorden.filter((a) => a.status === 0 || (a.status >= 500 && !configuratie(a)));
  const leeg = antwoorden.filter((a) => a.status > 0 && !a.lijf);
  const weigeringen = antwoorden.filter((a) => a.status >= 400);
  const zonder = weigeringen.filter((a) => !inWoorden(a.melding));
  const samenvat = (lijst) => [...new Set(lijst.map((a) => a.status + ' ' + a.pad))].slice(0, 5).join(', ');
  if (!n || (!weigeringen.length && !kaal.length && !leeg.length)) {
    return { schakels: [], storingen: [], telling: { schakels: 0, gesloten: 0, open: 0, stuk: 0 }, sluit: false,
      antwoorden: n, weigeringen: 0,
      nietBeproefd: n ? 'het scenario lokte geen enkele weigering uit, dus of een melding in woorden de gebruiker bereikt is hier niet gezien'
        : 'het scenario kreeg geen enkel antwoord' };
  }
  const schakels = [
    { nr: 1, wat: 'geen kale 5xx en geen weggevallen verbinding in de ' + n + ' antwoorden, de dubbeltik, het afgebroken verzoek en de crash inbegrepen',
      stand: kaal.length ? 'open' : 'gesloten', ziet: kaal.length ? kaal.length + ' kaal: ' + samenvat(kaal) : n + ' antwoorden, geen enkele kaal' },
    { nr: 2, wat: 'geen antwoord zonder leesbaar lijf (de lege pagina van een route)',
      stand: leeg.length ? 'open' : 'gesloten', ziet: leeg.length ? leeg.length + ' leeg: ' + samenvat(leeg) : 'elk antwoord droeg een lijf' },
    { nr: 3, wat: 'elke weigering (' + weigeringen.length + ') draagt een melding in woorden en geen stacktrace of foutnaam',
      stand: zonder.length ? 'open' : 'gesloten', ziet: zonder.length ? zonder.length + ' zonder melding: ' + samenvat(zonder)
        : weigeringen.length ? weigeringen.length + ' weigering(en), bijvoorbeeld "' + String(weigeringen[0].melding).slice(0, 90) + '"'
          : 'geen ontvangen weigering; verbinding of antwoord ontbreekt' }
  ];
  const t = { schakels: schakels.length, gesloten: 0, open: 0, stuk: 0 };
  for (const s of schakels) t[s.stand]++;
  return { schakels, storingen: [], telling: t, antwoorden: n, weigeringen: weigeringen.length,
    sluit: t.open === 0 && t.stuk === 0 && !afgebroken };
}

async function meet(opties) {
  const o = opties || {};
  const reg = {
    stempel: huisStempel(),
    uitleg: 'Bewijs 3 (voltooibaar), 5 (persistent) en 7 (herstelbaar) uit BETROUWBAARHEID.md, per onderdeel uit MAPPEN, in de gecontroleerde testwereld: wegwerpdata, postvanger en sms-sandbox, een nette herstart en een crash op dezelfde datamap, en een lezer van de opslag buiten de server om. Bewijs 8 (menselijk) wordt per onderdeel AFGELEID uit alle antwoorden die het lid daarbij kreeg: geen kale 5xx, geen leeg antwoord, en elke weigering met een melding in woorden; zonder uitgelokte weigering is het niet beproefd. Expliciete browser-scenario' +
      's meten menselijk met zichtbare schermstappen; de bronbinding vereist waargenomen ingangen, toestanden en bestemmingen zonder browserfouten. Dit vervangt geen menselijke Experience-beoordeling.',
    grens: 'Gemeten in de gecontroleerde testwereld (wegwerpdata, postvanger, sms-sandbox), niet op productie: een onderdeel dat hier voltooibaar, persistent en herstelbaar is, kan dat buiten die wereld nog niet zijn. Een geslaagd scenario geldt voor DAT scenario en die invoer, niet voor elke variant van het onderdeel.',
    hoe: 'npm run voltooiproef:vast',
    testwereld: {
      mail: 'postvanger (server/post-vanger.js): alleen met RTG_POSTVANGER=1, nooit in productie, nooit naast SMTP_URL of MAIL_DIRECT',
      sms: 'sms-sandbox (server/sms-sandbox.js): alleen met SMS_SANDBOX=1, nooit in productie; beide choke points (sendSms en send("sms:...")) lopen erdoor',
      betalen: 'betaalscenario\'s gebruiken de simulatiebank (server/betaal/synthetisch.js), geen echte betaalrail; de grens staat per scenario',
      lidmaatschap: 'nieuwLid maakt een bestaande RTG-pas met de betaalde fixture in de eigen tijdelijke SQLite-database; guest blijft gratis. Dit bewijst geen abonnementbetaling of productie-toelating.',
      opslag: 'eigen RTG_DATA_DIR per scenario, gelezen met node:sqlite readOnly',
      storing: 'SIGTERM (deploy) en SIGKILL (stroomstoring) op dezelfde datamap; een afgebroken verzoek met AbortController'
    },
    apps: {}
  };
  const lijst = scenarios(o.alleen);
  for (const sc of lijst) {
    reg.apps[sc.functie] = await meetScenario(sc);
    if (o.voortgang) console.log('Voltooiproef: ' + Object.keys(reg.apps).length + '/' + lijst.length + ' gemeten (' + sc.functie + ').');
  }
  /* De telling en `sluit` gaan over de drie geschreven bewijzen. Menselijk
     telt apart (`menselijkGesloten`, `menselijkNietBeproefd`): een scenario dat
     geen weigering uitlokte is niet gezakt, het heeft dat stuk niet gemeten. */
  const t = { apps: 0, bewijzenGesloten: 0, bewijzenOpen: 0, menselijkGesloten: 0, menselijkOpen: 0,
    menselijkNietBeproefd: 0, bevoegdGesloten: 0, bevoegdOpen: 0, bevoegdNietBeproefd: 0 };
  for (const a of Object.values(reg.apps)) {
    t.apps++;
    for (const b of BEWIJZEN) (a[b].sluit ? t.bewijzenGesloten++ : t.bewijzenOpen++);
    const m = a[AFGELEID];
    if (m.nietBeproefd) t.menselijkNietBeproefd++; else if (m.sluit) t.menselijkGesloten++; else t.menselijkOpen++;
    const b = a[BEVOEGD];
    if (b.nietBeproefd) t.bevoegdNietBeproefd++; else if (b.sluit) t.bevoegdGesloten++; else t.bevoegdOpen++;
  }
  reg.telling = t;
  reg.sluit = t.apps > 0 && t.bewijzenOpen === 0 &&
    Object.values(reg.apps).every(a => a.kanaal !== 'browser' || a[AFGELEID].sluit);
  return reg;
}

function druk(reg) {
  for (const [f, a] of Object.entries(reg.apps)) {
    console.log(f + '  (' + a.ingang + ', ' + a.scenario + ')' + (a.afgebroken ? '\n  AFGEBROKEN: ' + a.afgebroken : ''));
    for (const b of BEWIJZEN) {
      console.log('  ' + b + ': ' + (a[b].sluit ? 'sluit' : 'SLUIT NIET') + ' (' + a[b].telling.gesloten + '/' + a[b].telling.schakels + ')');
      for (const s of a[b].schakels) console.log('    ' + String(s.nr).padStart(2) + ' ' + s.stand.padEnd(9) + s.wat +
        (s.ziet ? '\n         ziet: ' + s.ziet : '') + (s.fout ? '\n         FOUT: ' + s.fout : ''));
    }
    const m = a[AFGELEID];
    console.log('  ' + AFGELEID + (a.kanaal === 'browser' ? ' (schermstappen): ' : ' (afgeleid): ') + (m.nietBeproefd ? 'NIET BEPROEFD -- ' + m.nietBeproefd : (m.sluit ? 'sluit' : 'SLUIT NIET') + ' (' + m.telling.gesloten + '/' + m.telling.schakels + ')'));
    for (const s of m.schakels) console.log('    ' + String(s.nr).padStart(2) + ' ' + s.stand.padEnd(9) + s.wat + (s.ziet ? '\n         ziet: ' + s.ziet : ''));
    const q = a[BEVOEGD];
    console.log('  ' + BEVOEGD + ' (expliciet): ' + (q.nietBeproefd ? 'NIET BEPROEFD -- ' + q.nietBeproefd : (q.sluit ? 'sluit' : 'SLUIT NIET') + ' (' + q.telling.gesloten + '/' + q.telling.schakels + ')'));
    for (const s of q.schakels) console.log('    ' + String(s.nr).padStart(2) + ' ' + s.stand.padEnd(9) + s.wat + (s.ziet ? '\n         ziet: ' + s.ziet : ''));
    console.log('  post: ' + a.post.gevangen + ' gevangen, ' + a.post.naarBuiten + ' naar buiten');
  }
  console.log(reg.sluit ? '\nAlle bewijzen sluiten.' : '\nNIET ALLE BEWIJZEN SLUITEN (' + reg.telling.bewijzenOpen + ' open).');
  console.log('menselijk (antwoordafleiding of expliciete schermstappen): ' + reg.telling.menselijkGesloten + ' gesloten, ' + reg.telling.menselijkOpen + ' open, ' + reg.telling.menselijkNietBeproefd + ' niet beproefd.');
  console.log('bevoegd (expliciet): ' + reg.telling.bevoegdGesloten + ' gesloten, ' + reg.telling.bevoegdOpen + ' open, ' + reg.telling.bevoegdNietBeproefd + ' niet beproefd.');
}

module.exports = { meet, scenarios, DOEL, BEWIJZEN, AFGELEID, BEVOEGD, bevoegdUit, menselijkUit, inWoorden, sluitDeel, controleerBrowserResultaat };

if (require.main === module) {
  const vast = process.argv.includes('--vastleggen');
  const alleen = (process.argv.find((a) => a.startsWith('--alleen=')) || '').slice(9) || null;
  if (vast && alleen) {
    console.error('--vastleggen en --alleen gaan niet samen: een gedeeltelijk register zou de andere onderdelen stil laten verdwijnen.');
    process.exit(2);
  }
  if (vast) {
    const schoon = eisSchoneBoom('de voltooiproef');
    if (!schoon.ok) { console.error('NIET GEMETEN: ' + schoon.reden); process.exit(2); }
  }
  meet({ alleen, voortgang: true }).then((reg) => {
    druk(reg);
    if (vast) { fs.writeFileSync(DOEL, JSON.stringify(reg, null, 2) + '\n'); console.log('geschreven: VOLTOOIPROEF.json'); }
    process.exit(reg.sluit ? 0 : 1);
  }).catch((e) => { console.error('de voltooiproef kon niet draaien: ' + (e && e.message || e)); process.exit(1); });
}
