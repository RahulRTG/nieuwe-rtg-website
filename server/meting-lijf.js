/* De meting, deel "lijf": dezelfde tekst als BYTES, en boven een zekere omvang
   in plakken.

   WAAROM DIT ER IS. De scrape van /api/metrics is een antwoord van megabytes:
   elke geraakte route geeft negentien histogramregels, en De Beproeving raakt
   ze alle 5644. Aan het eind van de storm is dat 10,6 MB tekst per scrape, en
   het harnas haalt hem elke drie seconden op. Dat ging als EEN string naar
   res.end, en daar deed node:http er drie dingen mee, alle drie in een adem op
   de lus: de string platslaan en zijn lengte in bytes tellen (Content-Length),
   hem achter de koppen plakken en opnieuw platslaan, en hem naar UTF-8
   omzetten. In het profiel van de storm (17 december 2026) stond dat als 45 tot
   62 ms per scrape, en als grootste post in 19 tot 22 late lusrondes per storm:
   de meter hield zelf de lus op die hij meet.

   WAT ER NU GEBEURT. De stukken van het plan (./meting-tekst.js) worden in twee
   gangen een Buffer: eerst wordt elk stuk afgemaakt en worden de lengtes in
   bytes opgeteld, dan worden ze achter elkaar in een Buffer van precies die
   lengte geschreven. Beide gangen stoppen na een vaste hoeveelheid werk en gaan
   in een volgende lusronde verder (setImmediate), zodat er nooit meer dan een
   paar milliseconden aaneen staat. Een Buffer gaat bij res.end zonder omzetting de
   socket in; de koppen en de bytes op de draad zijn dezelfde als bij de string.

   WAT ER TUSSEN TWEE PLAKKEN MAG GEBEUREN: alles. Het plan heeft elke teller al
   gelezen voordat de eerste plak begint, en een stuk dat nog gebouwd moet worden
   draagt zijn eigen kopie van de getallen. Hier wordt dus niets meer uit de
   levende staat gelezen; tellen, wissen en een tweede scrape tussendoor raken
   dit antwoord niet.

   EEN KLEINE STAND BLIJFT SYNCHROON, en dat is met opzet een grens op OMVANG en
   niet op tijd: past alles in de eerste plak, dan is `klaar` al aangeroepen
   voordat lijf() terugkeert. Een grens op de klok zou hetzelfde verzoek op een
   trage machine anders laten lopen dan op een snelle. */
'use strict';
const { AsyncLocalStorage } = require('async_hooks');
const { losVanVerzoek } = require('./lib/losvanverzoek');

/* Hoeveel werk in een lusronde, in eenheden: een stuk doorgeven is er een, een
   stuk bouwen (negentien regels samenstellen) weegt als BOUWEN, en schrijven
   kost een eenheid per PER_BYTES. De maat is gekozen op de stand van het
   stormeinde: een ronde blijft daar rond de milliseconde.

   HET PLAN TELT MEE IN DE EERSTE RONDE: het is in dezelfde adem gemaakt als de
   aanroep hier, een eenheid per stuk. Een groot plan heeft zijn ronde daarmee
   al gevuld en begint pas in de volgende met bouwen; een klein plan houdt
   genoeg over om in een keer af te zijn. */
const PLAK = 4096;
const BOUWEN = 16;
const PER_BYTES = 512;

/* DE PLAK IS VAN DE LUSRONDE, NIET VAN DE SCRAPE. Eerst had elke aanroep zijn
   eigen ronde met een eigen plak: twee scrapes door elkaar (het harnas, en een
   werker die de route zelf raakt) deden dan samen twee plakken in dezelfde
   lusronde, en met de limiet van 120 per minuut konden dat er meer worden. De
   lopende lijven staan daarom in EEN rij met EEN geplande ronde: de oudste
   eerst, en wat hij van de plak overlaat is voor de volgende. Per lusronde is
   het dus hooguit een plak, hoeveel scrapes er ook lopen; alleen het plan van
   een scrape die net binnenkomt staat daar nog naast, in zijn eigen verzoek.

   ELK LIJF IN ZIJN EIGEN VERZOEK, DE RONDE IN GEEN ENKEL. Een timer erft de
   context van de plek waar hij gezet wordt, en de gedeelde ronde werd gezet
   door het verzoek dat de rij leeg aantrof. Elk later lijf bouwde dan, vroeg
   `nog` en kreeg zijn `klaar` (dus res.send en elke laag aan res.end) in de
   context van dat EERSTE verzoek, ook als dat al was afgelopen: het gebrek I4
   uit ./lib/losvanverzoek.js, bij overlappende scrapes 24 keer geteld in de
   herkeuring. Nu legt een lijf bij het in de rij gaan zijn eigen context vast
   (AsyncLocalStorage.snapshot, alle winkels tegelijk), loopt zijn werk en zijn
   `klaar` daarin, en wordt de ronde zelf in de nulcontext gepland. */
const rij = [];
let gepland = false;

const ONGELIJK = 'meting-lijf: een stuk is niet zo lang als zijn opgegeven aantal bytes';

/* Een plak werk aan een lijf, met de ruimte die er nog is; geeft terug wat er
   van die ruimte over is. `t.af` zegt daarna of het lijf klaar is. */
function plak(t, ruimte) {
  const stukken = t.stukken, n = stukken.length;
  if (t.uit === null) {
    for (; t.i < n && ruimte > 0; t.i++, ruimte--) {
      const s = stukken[t.i];
      if (s.blok === null) { t.maakAf(s); ruimte -= BOUWEN; }
      t.totaal += s.bytes + 1;
    }
    if (t.i < n) return ruimte;
    t.uit = Buffer.allocUnsafe(t.totaal); t.i = 0;
  }
  for (; t.i < n && ruimte > 0; t.i++) {
    const s = stukken[t.i], b = s.bytes;
    /* Even lang in bytes als in tekens betekent: alleen ASCII. Dan is latin1
       dezelfde byte per teken en veel goedkoper; anders echte UTF-8.

       ELKE BYTE VAN DE BUFFER MOET HIER GESCHREVEN ZIJN. Hij is niet gewist
       (allocUnsafe: tien megabyte nullen schrijven om ze meteen te
       overschrijven is werk voor niets), dus een stuk dat korter uitvalt dan
       zijn `bytes` zou een stuk oud geheugen van dit proces naar de scraper
       sturen. Dat mag nooit een antwoord worden: dan liever geen antwoord. */
    if (t.uit.write(s.blok, t.pos, b, b === s.blok.length ? 'latin1' : 'utf8') !== b) throw new Error(ONGELIJK);
    t.pos += b; t.uit[t.pos++] = 10;
    ruimte -= 1 + b / PER_BYTES;
  }
  if (t.i >= n) {
    if (t.pos !== t.totaal) throw new Error(ONGELIJK);
    t.af = true;
  }
  return ruimte;
}

/* De ronde van deze lusronde. Een lijf verlaat de rij VOORDAT zijn `klaar`
   wordt aangeroepen, en de volgende ronde wordt in een finally gepland: gooit
   een `klaar` (dat is van de aanroeper), dan staan de andere lijven niet voor
   altijd stil achter hem. */
function ronde() {
  gepland = false;
  let ruimte = PLAK;
  try {
    while (rij.length > 0 && ruimte > 0) {
      const t = rij[0];
      let fout = null, weg = false;
      try {
        t.ctx(() => { if (t.nog !== null && !t.nog()) weg = true; else ruimte = plak(t, ruimte); });
      } catch (e) { fout = e; }
      if (fout !== null) { rij.shift(); t.ctx(t.klaar, fout); }
      else if (weg) { rij.shift(); t.ctx(t.klaar, null, null); }
      else if (t.af) { rij.shift(); t.ctx(t.klaar, null, t.uit); }
    }
  } finally {
    if (rij.length > 0 && !gepland) { gepland = true; losVanVerzoek(setImmediate, ronde); }
  }
}

/* `stukken` is het plan: per stuk `blok` (de tekst, of null als hij nog gebouwd
   moet worden) en `bytes`; `maakAf(stuk)` vult die twee. `klaar(fout, buffer)`:
   een fout in het bouwen komt als eerste argument terug en nooit als gegooide
   fout in een lusronde waar geen route meer omheen staat. Wat `klaar` zelf
   gooit is van de aanroeper.

   `nog()` is er voor een lijf dat over lusrondes loopt: het wordt voor elke
   latere plak gevraagd, en zegt het nee (de vrager heeft opgehangen), dan
   stopt het werk en komt `klaar(null, null)`. Een scrape die het harnas al
   heeft opgegeven kostte anders nog al zijn plakken en een Buffer van tien
   megabyte, juist op het moment dat de lus het drukst is. */
function lijf(stukken, maakAf, klaar, nog) {
  const t = { stukken, maakAf, klaar, nog: typeof nog === 'function' ? nog : null,
    i: 0, totaal: 0, uit: null, pos: 0, af: false, ctx: null };
  try { plak(t, PLAK - stukken.length); } catch (e) { return klaar(e); }
  if (t.af) return klaar(null, t.uit);
  /* Pas hier, en nog in de adem van de aanroep: wat af is gaat zonder rij en
     zonder vastgelegde context terug. */
  t.ctx = AsyncLocalStorage.snapshot();
  rij.push(t);
  if (!gepland) { gepland = true; losVanVerzoek(setImmediate, ronde); }
}

module.exports = { lijf, PLAK, BOUWEN, PER_BYTES };
