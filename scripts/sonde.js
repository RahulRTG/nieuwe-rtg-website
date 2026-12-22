/* DE SONDE VAN BUITENAF -- de enige meting hier die niet van de app zelf komt.

   SLO.md noemt dit als het eerste gat onder "Wat hier NOG NIET staat, en eerlijk
   gezegd moet": alles wordt door de app zelf geteld, dus ligt de app plat dan
   telt er niets en ziet de grafiek er prima uit. Dit script is de kant die dat
   wel ziet, en het draait daarom op een ANDERE machine dan de server.

   Draaien:
     node scripts/sonde.js https://rtg.example.com
     node scripts/sonde.js https://rtg.example.com --melden --token=$RTG_METRICS_TOKEN

   Zonder --melden print hij de uitslag en gaat hij weg (exitcode 1 als er een
   reis mislukte, zodat cron of een pipeline er iets mee kan). Met --melden zet
   hij de monsters ook terug in de app, achter dezelfde poort als /api/metrics.

   WAT DIT WEL EN NIET BEWIJST. Vanaf een andere machine zitten TLS, DNS, de
   reverse proxy en het netwerk in de meting. Dat is precies wat er ontbreekt
   aan een sonde die in het serverproces zelf draait. Wat er nog steeds niet in
   zit: het netwerk van de klant en de browser van de klant. Een sonde is een
   ondergrens voor de storing, geen bovengrens voor de kwaliteit.

   De reizen komen uit SLO.json, hetzelfde bestand dat de doelen draagt. Dit
   script kent er dus geen enkele van zichzelf. */
'use strict';

const fs = require('fs');
const path = require('path');
const beleid = require('../server/lib/tls-beleid');
const { extern } = require('../server/lib/haal');
const { meetHybride } = require('./lib/hybride-handdruk');

const args = process.argv.slice(2);
const BASIS = (args.find(a => /^https?:\/\//.test(a)) || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const MELDEN = args.includes('--melden');
const TOKEN = (args.find(a => a.startsWith('--token=')) || '').slice(8) || process.env.RTG_METRICS_TOKEN || '';
const NAAR = (args.find(a => a.startsWith('--naar=')) || '').slice(7) || BASIS;
/* --json=pad: de monsters ook als bestand afgeven, zodat scripts/triage.js er
   een duiding op kan doen (welke laag is stuk, helpt terugrollen). De tekst
   hierboven blijft de uitvoer voor mensen; dit is de uitvoer voor de triage. */
const JSON_UIT = (args.find(a => a.startsWith('--json=')) || '').slice(7);
/* Elk verzoek krijgt een einde. Een server die de verbinding aanneemt en nooit
   antwoordt, liet deze sonde eeuwig wachten -- en dan valt precies de wachter
   stil die er is om stilte van buitenaf te zien. Geen antwoord binnen de tijd
   is een mislukte reis, met die reden erbij. */
const WACHT_MS = Number((args.find(a => a.startsWith('--wacht=')) || '').slice(8)) || 10000;
const metEinde = (opties) => Object.assign({ signal: AbortSignal.timeout(WACHT_MS) }, opties);

const norm = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'SLO.json'), 'utf8'));
const REIZEN = Array.isArray(norm.reizen) ? norm.reizen : [];

async function loop(reis) {
  const begin = Date.now();
  const opties = { method: reis.methode || 'GET', redirect: 'manual', headers: { 'x-rtg-sonde': '1' } };
  if (reis.body) {
    opties.headers['content-type'] = 'application/json';
    opties.body = JSON.stringify(reis.body);
  }
  let status = 0, reden = null;
  try {
    const r = await extern(BASIS + reis.pad, metEinde(opties));
    status = r.status;
    await r.arrayBuffer();
  } catch (e) {
    reden = String((e && e.message) || e).slice(0, 120);
  }
  const ms = Date.now() - begin;
  const verwacht = Array.isArray(reis.verwacht) ? reis.verwacht : [200];
  const gelukt = verwacht.includes(status);
  return {
    at: new Date().toISOString(), reis: reis.id, status, ms, gelukt,
    traag: gelukt && ms > (reis.maxMs || 2000),
    reden: reden || (gelukt ? null : 'status ' + status + ' terwijl ' + verwacht.join('/') + ' werd verwacht')
  };
}

/* Het certificaat van de basis-URL bekijken zonder er een verzoek overheen te
   sturen: een kale TLS-handdruk, de einddatum lezen, weer weg. Levert null
   als er niets te meten valt (http, of de handdruk faalt -- een kapotte
   handdruk valt al op de reizen zelf en hoort daar thuis).

   Het protocol en de sleuteluitwisseling staan erbij als MELDING en niet als reis:
   een klassieke rand is geen storing. Wie erop wil zakken heeft de vrijgaveproef
   (scripts/publieke-tls-proef.js), die in dezelfde bewaking meeloopt. */
function certMonster(basisUrl) {
  if (!/^https:/.test(basisUrl)) return Promise.resolve(null);
  const { hostname, port } = new URL(basisUrl);
  return new Promise(resolve => {
    const tls = require('tls');
    let klaar = false;
    const af = uit => { if (!klaar) { klaar = true; try { s.destroy(); } catch {} resolve(uit); } };
    const doel = { host: hostname, port: Number(port) || 443, servername: hostname };
    const s = tls.connect({ ...beleid.extern({}), ...doel, timeout: 10000 }, async () => {
      const c = s.getPeerCertificate(), gewoon = beleid.uitkomst(s);
      const dagen = Math.floor((new Date(c.valid_to).getTime() - Date.now()) / 86400000);
      s.destroy();       // gelezen is gelezen: wat deze lijn hierna nog doet, telt niet mee
      const m = await meetHybride({ ...doel, timeoutMs: 10000 });
      const koosKlassiek = m.kan && gewoon.hybride === false;     // kan het wel, geeft het niet
      af({
        protocol: gewoon.protocol, hybride: koosKlassiek ? false : m.kan,
        sleutels: koosKlassiek ? 'koos ' + gewoon.groep + ' voor een gewone client' : m.reden || m.groep || 'groep niet te noemen op deze Node',
        at: new Date().toISOString(), reis: 'tls-geldigheid', status: 0, ms: 0, dagen,
        gelukt: dagen >= 14, traag: false,
        reden: dagen >= 14 ? null : 'certificaat verloopt over ' + dagen + ' dagen -- de vernieuwing hoort rond dag 30 te draaien'
      });
    });
    s.on('error', () => af(null));
    s.on('timeout', () => af(null));
  });
}

/* DE BEWAKING VAN BUITENAF (WEERBAARHEID.md par. 9a stap 2). Een proces kan
   zijn eigen uitval niet zien: als het alarm stopt, meldt niemand binnen het
   huis dat. Deze sonde draait op een andere machine en leest achter de
   meetpoort of de sensoren nog stempelen, het alarm zelf incluis. Alleen met
   een token (of --bewaking vanaf een intern adres): zonder poort is er niets
   te lezen, en dan staat dat er in plaats van een groen vinkje. Stil, niet te
   lezen of geen antwoord is allemaal NIET gelukt -- onbekend is geen groen. */
async function bewakingMonster(basisUrl) {
  if (!TOKEN && !args.includes('--bewaking')) return null;
  const begin = Date.now();
  const m = { at: new Date().toISOString(), reis: 'bewaking', status: 0, ms: 0, gelukt: false, traag: false, reden: null };
  try {
    const r = await extern(basisUrl + '/api/metrics/kort', metEinde({ headers: Object.assign({ 'x-rtg-sonde': '1' },
      TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}) }));
    m.status = r.status;
    const d = await r.json().catch(() => null);
    const b = d && d.bewaking;
    if (!r.ok || !b || !Array.isArray(b.stil)) m.reden = 'de bewaking is niet te lezen (status ' + r.status + ')';
    else if (b.stil.length) m.reden = 'stil: ' + b.stil.join(', ');
    /* "Uit" is bewust niet gestart, en dat is een uitspraak en geen stilte --
       maar het is ook geen bewaking. Een sonde die daar groen op geeft, laat
       iemand die de tikkers uitzet een groen vinkje van buitenaf oogsten. */
    else if (Array.isArray(b.uit) && b.uit.length) m.reden = 'bewust uit, dus niet bewaakt: ' + b.uit.join(', ');
    else m.gelukt = true;
  } catch (e) { m.reden = 'geen antwoord: ' + String((e && e.message) || e).slice(0, 120); }
  m.ms = Date.now() - begin;
  return m;
}

(async () => {
  if (!REIZEN.length) {
    console.error('SLO.json draagt geen reizen. Zonder reizen is er niets te lopen.');
    process.exit(2);
  }
  console.log('Sonde tegen ' + BASIS + ', ' + REIZEN.length + ' reizen.\n');

  const monsters = [];
  for (const reis of REIZEN) {
    /* Achter elkaar en niet tegelijk: vijf verzoeken op hetzelfde moment meten
       vooral elkaar. */
    const m = await loop(reis);
    monsters.push(m);
    console.log((m.gelukt ? (m.traag ? '⚠' : '✓') : '✗') + ' ' + reis.naam.padEnd(30) +
      String(m.status).padStart(4) + '  ' + String(m.ms).padStart(5) + ' ms' +
      (m.reden ? '  ' + m.reden : (m.traag ? '  trager dan de afgesproken ' + reis.maxMs + ' ms' : '')));
  }

  /* De vooruitkijkende TLS-meting. De reizen hierboven zien een verlopen
     certificaat pas als het al stuk is; het certificaat zelf kondigt dat
     weken eerder aan. Veertien dagen is de drempel omdat gangbare
     vernieuwing (Let's Encrypt) rond dertig dagen voor het einde draait:
     wie op veertien zit heeft geen krap certificaat maar een kapotte
     vernieuwing, en dat is een incident dat alleen nog niet pijn doet. */
  const cert = await certMonster(BASIS);
  if (cert) {
    monsters.push(cert);
    console.log((cert.gelukt ? '\u2713' : '\u2717') + ' ' + 'tls-geldigheid'.padEnd(30) + '   -' +
      '      - ms  ' + (cert.reden || ('certificaat nog ' + cert.dagen + ' dagen geldig')) +
      '; ' + cert.protocol + ', hybride sleuteluitwisseling: ' +
      (cert.hybride === null ? 'niet gemeten' : cert.hybride ? 'ja' : 'NEE') + ' (' + cert.sleutels + ')');
  }

  const bewaking = await bewakingMonster(BASIS);
  if (bewaking) {
    monsters.push(bewaking);
    console.log((bewaking.gelukt ? '\u2713' : '\u2717') + ' ' + 'bewaking'.padEnd(30) +
      String(bewaking.status).padStart(4) + '  ' + String(bewaking.ms).padStart(5) + ' ms' +
      (bewaking.reden ? '  ' + bewaking.reden : '  alle sensoren stempelen'));
  }

  if (JSON_UIT) fs.writeFileSync(JSON_UIT, JSON.stringify({ basis: BASIS, monsters }, null, 2) + '\n');

  const mislukt = monsters.filter(m => !m.gelukt).length;
  console.log('\n' + (monsters.length - mislukt) + ' van ' + monsters.length + ' reizen gelukt.');

  if (MELDEN) {
    try {
      const r = await extern(NAAR + '/api/sonde/melding', metEinde({
        method: 'POST',
        headers: Object.assign({ 'content-type': 'application/json' },
          TOKEN ? { authorization: 'Bearer ' + TOKEN } : {}),
        body: JSON.stringify({ monsters })
      }));
      const d = await r.json().catch(() => ({}));
      /* Een 404 hier is de poort en niet een verdwaald pad: server/meetpoort.js
         antwoordt met 404 in plaats van 403 om niet te bevestigen dat het
         endpoint bestaat. Dat staat er daarom bij, anders zoekt de volgende
         persoon een half uur naar een route die er gewoon is. */
      console.log(r.ok ? 'Gemeld: ' + JSON.stringify(d)
        : 'Melden mislukt (' + r.status + ')' + (r.status === 404
          ? ': dat is meestal de poort en niet het pad -- zet --token of meld vanaf een intern adres.' : ''));
      if (!r.ok) process.exit(1);
    } catch (e) {
      console.log('Melden mislukt: ' + e.message);
      process.exit(1);
    }
  }

  process.exit(mislukt ? 1 : 0);
})();
