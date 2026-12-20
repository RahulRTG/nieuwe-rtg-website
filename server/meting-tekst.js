/* De meting, deel "tekst": het Prometheus-formaat.

   Apart van ./meting.js omdat het een andere zaak is -- daar wordt GETELD, hier
   wordt het uitgeschreven -- en omdat meting.js anders tegen de omvangsgrens van
   de keuring aan groeit. Deze module houdt zelf niets bij; hij krijgt de staat
   mee en levert tekst.

   Handgeschreven, want een pakket hiervoor binnenhalen zou de enige dependency
   van het hele project zijn voor iets van dertig regels. */
'use strict';
const { lusVertraging } = require('./meting-lus');
const { beurtStand } = require('./lib/beurt');
/* De tijd komt uit lib/klok.js en niet rechtstreeks van het besturingssysteem:
   dan kan een toets hem verzetten, en telt deze module niet mee in de klokschuld
   (scripts/klok.js ratelt daarop). */
const rtgKlok = require('./lib/klok');

const { ontsnap, duurStukken, maakAf, vast } = require('./meting-stukken');

/* De tellerregels gaan per groep in een stuk: los zijn het er twee tot drie per
   route van tachtig bytes, en dan kost het doorgeven meer dan de regel zelf.
   Zestien regels samenstellen kost ongeveer wat een duurreeks kost. */
const GROEP = 16;

/* HET PLAN: de scrape als lijst stukken, in de volgorde van de uitvoer; elk
   stuk is een of meer hele regels, en achter elk stuk hoort een regeleinde.
   Alles wat van het moment afhangt (looptijd, open verzoeken, lusvertraging,
   geheugen, elke teller) wordt HIER gelezen, in een adem; wat daarna nog moet
   gebeuren is alleen tekst maken van wat al vastligt (maakAf). */
function plan(staat, EMMERS) {
  const stukken = [], regel = (tekst) => stukken.push(vast(tekst));
  regel('# HELP rtg_up 1 zolang dit proces antwoordt.');
  regel('# TYPE rtg_up gauge');
  regel('rtg_up 1');
  regel('# HELP rtg_uptime_seconds Seconden sinds de start van dit proces.');
  regel('# TYPE rtg_uptime_seconds gauge');
  regel('rtg_uptime_seconds ' + ((rtgKlok.nu() - staat.gestart) / 1000).toFixed(0));
  regel('# HELP rtg_verzoeken_open Verzoeken die nu in behandeling zijn.');
  regel('# TYPE rtg_verzoeken_open gauge');
  regel('rtg_verzoeken_open ' + staat.open);
  /* De event-loop-vertraging. Staat hier BEWUST als aparte reeks en niet
     verstopt in de duur-histogrammen: een route die traag lijkt omdat de lus
     vaststaat, is een heel ander probleem dan een route die zelf traag is, en
     op het bord horen die uit elkaar te blijven. Ontbreekt de meter, dan staat
     er niets -- geen nul, want nul zou een meetwaarde zijn. */
  const lv = lusVertraging();
  if (lv) {
    regel('# HELP rtg_eventloop_vertraging_seconden Hoeveel later de event-loop draaide dan afgesproken.');
    regel('# TYPE rtg_eventloop_vertraging_seconden gauge');
    for (const [naam, waarde] of [['gemiddeld', lv.gemiddeld], ['p50', lv.p50], ['p99', lv.p99], ['max', lv.max]])
      regel('rtg_eventloop_vertraging_seconden{soort="' + naam + '"} ' + (waarde / 1000).toFixed(6));
  }

  /* De beurt (lib/beurt.js): wat er op zijn start wacht en hoe lang. Apart,
     want de duur hieronder begint pas NA de beurt en ziet die wacht niet. */
  const b = beurtStand();
  regel('# HELP rtg_beurt_wachtrij Verzoeken die binnen zijn en nog niet begonnen: nu, en het meeste ooit.');
  regel('# TYPE rtg_beurt_wachtrij gauge');
  regel('rtg_beurt_wachtrij{soort="nu"} ' + b.wachtend);
  regel('rtg_beurt_wachtrij{soort="max"} ' + b.maxWachtend);
  regel('# HELP rtg_beurt_totaal Verzoeken per uitkomst van hun beurt; doorgestart is ook gestart of overgeslagen.');
  regel('# TYPE rtg_beurt_totaal counter');
  for (const k of ['gestart', 'overgeslagen', 'doorgestart']) regel('rtg_beurt_totaal{soort="' + k + '"} ' + b[k]);
  regel('# HELP rtg_beurt_wacht_seconden_totaal Opgetelde wacht van binnenkomst tot start of overslaan.');
  regel('# TYPE rtg_beurt_wacht_seconden_totaal counter');
  regel('rtg_beurt_wacht_seconden_totaal ' + (b.wachtSomMs / 1000).toFixed(6));
  regel('# HELP rtg_beurt_wacht_langste_seconden De langste wacht van binnenkomst tot start of overslaan.');
  regel('# TYPE rtg_beurt_wacht_langste_seconden gauge');
  regel('rtg_beurt_wacht_langste_seconden ' + (b.wachtMaxMs / 1000).toFixed(6));

  regel('# HELP rtg_verzoeken_totaal Afgehandelde verzoeken per route en statusklasse.');
  regel('# TYPE rtg_verzoeken_totaal counter');
  let g = null;
  for (const [k, n] of staat.verzoeken) {
    if (g === null || g.sleutels.length === GROEP)
      stukken.push(g = { blok: null, bytes: 0, sleutels: [], getallen: [] });
    g.sleutels.push(k); g.getallen.push(n);
  }

  regel('# HELP rtg_duur_seconden Verwerkingsduur per route.');
  regel('# TYPE rtg_duur_seconden histogram');
  duurStukken(staat, EMMERS, stukken);

  regel('# HELP rtg_fouten_totaal Onverwachte fouten (500) per soort.');
  regel('# TYPE rtg_fouten_totaal counter');
  for (const [soort, n] of staat.fouten)
    regel('rtg_fouten_totaal{soort="' + ontsnap(soort) + '"} ' + n);

  const mem = process.memoryUsage();
  regel('# HELP rtg_geheugen_bytes Geheugengebruik van dit proces.');
  regel('# TYPE rtg_geheugen_bytes gauge');
  regel('rtg_geheugen_bytes{soort="heap_gebruikt"} ' + mem.heapUsed);
  regel('rtg_geheugen_bytes{soort="rss"} ' + mem.rss);
  return stukken;
}

/* De hele tekst in een keer: voor wie hem als string wil (toetsen, een kleine
   stand). De route zelf gaat langs ./meting-lijf.js; die schrijft DEZELFDE
   stukken uit, dus er is een bron en er zijn twee vormen. */
function tekst(staat, EMMERS, statusKlasse) {
  return plan(staat, EMMERS).map(s => maakAf(s).blok).join('\n') + '\n';
}

/* Voor tests en het techniekbord: dezelfde cijfers als object. */

module.exports = { tekst, plan, maakAf, ontsnap };
