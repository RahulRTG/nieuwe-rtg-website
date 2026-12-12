#!/usr/bin/env node
'use strict';
/* ============================================================================
   DE ADAMPROEF -- de vierde gouden keten, en de eerste waarin de hoofdpersoon
   geen klant is maar een MENS die iets nodig heeft.

   WAAROM DEZE, NA TAFEL, RIT EN TOELATING. Die drie beantwoordden samen de
   vraag of er een gedeelde ketenvorm bestaat; KETENVORM.json zegt van niet
   (0 van 13 actoren gedeeld, 2 van 10 beloftethema's in alle drie, en die twee
   gaan over de machine en niet over het domein). Deze vierde keten stelt een
   andere vraag, en hij komt uit het voorstel voor RTFoundation als
   mensinfrastructuur:

       KAN EEN JONGERE VAN ZEVENTIEN, DIE GEEN HULPVRAAG HEEFT EN GEEN
       RTG-ACCOUNT, VIA DIT HUIS EEN MOGELIJKHEID BEREIKEN DIE ZIJN WERELD
       WEER GROTER MAAKT -- EN ZIET HIJ DAT ZELF?

   HIJ IS MET OPZET MAXIMAAL ANDERS DAN DE DRIE ANDERE. De klant is minderjarig
   en heeft geen eigen account (hij is een profiel in een RTF-gezin), er wordt
   niets betaald, en de uitkomst is een MOGELIJKHEID in plaats van een geleverde
   dienst. Waar de tafelketen eindigt bij een afrekening en de ritketen bij een
   afgeronde rit, eindigt deze bij de vraag of de uitkomst terugkomt bij de mens
   die hem aanging.

   ER IS GEEN GEDEELDE KETENMODULE, en dat is dezelfde keuze als bij de
   ritproef: een gedeelde ketenklasse eroverheen zou de `Asset`-fout zijn
   (DEVELOPERCLOUD.md par. 2). De VORM lijkt bewust op scripts/ritproef.js --
   schakels met een van/naar, storingen met een belofte -- en wat de ketens
   werkelijk delen telt scripts/ketenvorm.js achteraf uit de registers.

   WAT DEZE KETEN METEEN AL ANDERS DOET, en dat is de reden dat hij bestaat:

     - de hoofdpersoon heeft GEEN lidsessie. Elke schakel moet dus zeggen welke
       DEUR hij gebruikt, en een deur die dicht is, is hier een bevinding en
       geen defect;
     - de leeftijd is niet een detail maar de as waar alles om draait: 17 is
       oud genoeg om te werken (16+) en te jong voor de 18+-poort;
     - er komt geen geld aan te pas, dus de klassieke "is het betaald"-schakel
       bestaat hier niet. Wat ervoor in de plaats komt is BEREIKBAARHEID: kan
       de mens de motor die voor hem gemaakt is uberhaupt aanroepen?

   Draaien:  npm run adamproef            (print, zakt op een open schakel)
             npm run adamproef:vast       (schrijft ADAMPROEF.json)
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const { start } = require('./lib/wegwerpserver');
/* Het volle stempel (commit + boomVuil) en niet een kale datum: zonder
   waartegen-is-dit-gemeten is een register niet na te lopen. */
const { stempel } = require('./lib/stempel');
const { WERKGEVER_VELDEN } = require('../server/kern/werk');

const WORTEL = path.join(__dirname, '..');
const DOEL = path.join(WORTEL, 'ADAMPROEF.json');
const WERKGEVER = 'BRISA';
/* De Nederlandse werkgever voor het volwassen lid: de enige zaak in de zaaiset
   met een Nederlandse stad, dus met land NL en dus met een regelpakket. */
const NL_ZAAK = 'MERIDIAAN';                 // Cafe Brisa uit de seed: een zaak met keukenwerk

/* De geboortedatum van een zeventienjarige, GEREKEND en niet ingetypt. Een
   vaste datum in een proef verloopt: hij is over een jaar achttien en dan meet
   deze keten stilletjes iets anders. */
function geborenJaarGeleden(jaren) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - jaren);
  d.setDate(d.getDate() - 30);             // ruim binnen het jaar, nooit op de rand
  return d.toISOString().slice(0, 10);
}

async function post(basis, pad, lijf, tok) {
  const r = await fetch(basis + pad, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}),
    body: JSON.stringify(lijf || {})
  }).catch(() => null);
  if (!r) return { status: 0, data: null };
  return { status: r.status, data: await r.json().catch(() => null) };
}

function schakel(nr, van, naar, wat, bekend) { return { nr, van, naar, wat, bekend: bekend || null }; }

/* EEN OPEN SCHAKEL MET EEN UITGESCHREVEN REDEN IS EEN BEVINDING, GEEN DEFECT.

   Overgenomen uit scripts/ritproef.js, dat hem weer uit MET_REDEN in
   scripts/tikken.js heeft. Zonder die uitweg heeft een proef die iets echts
   vindt maar twee uitgangen: altijd zakken (dan zet iemand hem uit) of de
   bevinding wegpoetsen (dan meet hij niets meer). Met deze uitweg blijft de
   bevinding staan, in de uitslag, met het adres waar het besluit hoort te
   vallen.

   DE GRENS IS STRENGER DAN BIJ DE RITPROEF, en dat moest wel: deze keten gaat
   over een mens en niet over een rit, dus de verleiding om een gat "bewust" te
   noemen is groter. `bekend` moet daarom zeggen WAT er ontbreekt, WAAROM dat
   vandaag zo is, en WIE erover gaat. test/adamproef.test.js eist alle drie. */

/* Wat ADAM zelf ziet van zijn sollicitaties. Deze vorm staat hier een keer,
   want anders staat hij in elke schakel -- en dan meet een wijziging in die
   route drie schakels tegelijk zonder dat iemand weet welke. */
async function sollicitatiesVanAdam(basis, code, token) {
  const r = await post(basis, '/api/foundation/gezin/sollicitaties', { code, token });
  return (r.data && r.data.sollicitaties) || [];
}

/* ZOEKEN OP FUNCTIE EN NIET OP ID, EN DAT IS EEN MEETFOUT DIE HIER IS GEMAAKT.

   De tweede ronde van deze proef meldde bij schakel 10 "de uitkomst is weg".
   Dat was onwaar. `/gezin/sollicitaties` geeft per rij
   { bedrijf, func, land, landNaam, at, status, chatId } terug en GEEN `appId`
   -- die sleutel bestaat wel in de opslag maar niet in het antwoord. Er werd
   dus gezocht op een veld dat er niet is, en de uitslag las als een verdwenen
   uitkomst.

   Dat verdient de noot die LAT.md regel 11 bedoelt: een verdict is een
   BESCHULDIGING. "De uitkomst is weg" zegt dat dit huis een aangenomen
   zeventienjarige kwijtraakt, en dat mag niet in een register belanden omdat
   een proef de verkeerde sleutel gebruikte. Schakel 9 stond op dat moment
   trouwens op GROEN via een `|| mijn[0]`-terugval -- een fallback die een
   mismatch verbergt is erger dan geen fallback. Beide zijn hier weg. */
const rijVan = (lijst, func) => lijst.find(x => x.func === func) || null;

/* Het BORD van het gezin, waar een bericht van RTG landt. LET OP DE METHODE:
   /gezin/:code/berichten is een GET en niet een POST, net als /gezin/:code/mij.
   Dat kostte een ronde: schakel 10 postte naar /mij, kreeg een antwoord zonder
   `ongelezen`, las dat als 0 en meldde dat Adam niets hoorde -- terwijl het
   bericht er gewoon stond. Een verkeerde methode geeft hier geen fout maar een
   ANDER antwoord, en dat is precies hoe een meetfout als uitslag passeert. */
async function berichtenVanAdam(basis, code, token) {
  const r = await fetch(basis + '/api/foundation/gezin/' + code + '/berichten',
    { headers: { Authorization: 'Bearer ' + token } }).catch(() => null);
  if (!r) return [];
  const d = await r.json().catch(() => null);
  return (d && d.berichten) || [];
}

/* Wat de WERKGEVER van zijn sollicitaties ziet. Let op dat dit /api/supplier/
   state is en niet /api/supplier/apply: die tweede is de PUBLIEKE route waarmee
   iemand van buiten solliciteert, en hij heeft geen leverancierssessie nodig.
   De eerste ronde van deze proef las die route en kreeg "Bedrijf niet
   gevonden" -- een fout in het instrument die er als een kapotte keten uitzag.
   De projectie erachter is `werkgeverSollicitatie` (kern/werk.js), en die is
   precies de plek waar schakel 7 naar kijkt. */
async function sollicitatiesBijZaak(basis, S) {
  const r = await post(basis, '/api/supplier/state', {}, S);
  return (r.data && r.data.state && r.data.state.applications) || [];
}

/* Het id waarop de werkgever zijn besluit neemt. EEN BENOEMDE FUNCTIE EN GEEN
   IIFE, en dat is niet cosmetisch: toets 9 in test/adamproef.test.js bakent de
   zie-functies af op `async (...) => {` tot de eerstvolgende `return {`, en een
   `async () => { ... }()` ertussen laat die afbakening doorlopen tot voorbij de
   volgende schrijfroute. De toets meldde daardoor terecht dat een zie-functie
   `apply/decide` aanriep -- dat deed hij niet, maar zo zag het eruit, en een
   heuristiek die je omzeilt met een vorm is geen bewaker meer. Dezelfde les als
   in test/ritproef.test.js toets 2, waar de blokgrens ook al een keer te ver
   doorliep. */
async function idBijZaak(basis, S, func) {
  const lijst = await sollicitatiesBijZaak(basis, S);
  const rij = lijst.find(a => a.name === 'Adam' && a.func === func);
  return rij && rij.id;
}

/* Het gezin, Adam, zijn jongere zus en de oppas. De wereld klaarzetten is geen
   valsspelen; een uitslag klaarzetten wel (scripts/lib/herstelwereld.js). */
async function wereld(basis) {
  const P = (pad, lijf) => post(basis, '/api/foundation' + pad, lijf);
  const g = await P('/gezin/maak', { gezinsnaam: 'Familie Adam', naam: 'Ouder Adam', pin: '1234',
    bevoegdGezin: true, privacyAkkoord: true });
  if (!g.data || !g.data.code) throw new Error('geen gezin aan te maken (status ' + g.status + ')');
  const code = g.data.code, ouderToken = g.data.token;

  const maak = async (naam, jaren, rol) => {
    const p = await P('/gezin/profiel/maak',
      { code, token: ouderToken, naam, rol: rol || 'kind', geboortedatum: geborenJaarGeleden(jaren) });
    const id = p.data && p.data.profiel && p.data.profiel.id;
    if (!id) throw new Error('geen profiel "' + naam + '" (status ' + p.status + ': ' +
      ((p.data && p.data.error) || '') + ')');
    const kies = await P('/gezin/profiel/kies', { code, token: ouderToken, profielId: id });
    return { id, token: kies.data && kies.data.token, groep: p.data.profiel.groep,
      codenaam: kies.data && kies.data.profiel && kies.data.profiel.codenaam };
  };

  const adam = await maak('Adam', 17);
  const zus = await maak('Zus van Adam', 15);
  return { code, ouderToken, adam, zus };
}

/* Het cv dat Adam meestuurt. Klein en echt: de RTF-route eist naam, contact en
   inhoud, en weigert terecht een leeg cv (storing 5 meet dat). */
const CV = { name: 'Adam', contact: 'adam@voorbeeld.nl', headline: 'Wil graag in de keuken werken',
  skills: ['koken', 'afwassen'], about: 'Ik kook thuis veel en wil het vak leren.' };

/* DE ONDERNEMER KOPPELT ZIJN ZAAK AAN ZIJN ENTITEIT. Een lid wordt manager van
   de zaak (uitnodiging + claim, de gewone weg) en hangt hem aan een vestiging
   van zijn eigen entiteit -- dezelfde stappen als een echte ondernemer, langs
   dezelfde routes. Dat is wereld en geen uitslag: zonder deze stap is er geen
   werkgever om een dienstverband bij te maken, en meet de keten dat alleen. */
async function ondernemerKoppelt(basis, S, { code, entiteit, land, plaats, email, telefoon }) {
  const P = (pad, lijf, tok) => post(basis, pad, lijf, tok);
  const baas = await P('/api/auth/register', { name: 'Ondernemer ' + entiteit, email, phone: telefoon,
    password: 'geheim123', geboortedatum: '1980-04-04', tier: 'business', pasApp: 'business' });
  const O = baas.data && baas.data.token;
  const inv = await P('/api/supplier/staff/invite', { name: 'Ondernemer ' + entiteit, role: 'manager', func: 'Eigenaar' }, S);
  const kassacode = inv.data && inv.data.invite && inv.data.invite.kassacode;
  if (O && kassacode) await P('/api/werving/verbind', { kassacode }, O);
  const ent = O ? await P('/api/concern/entiteit/nieuw', { naam: entiteit, land }, O) : null;
  const entId = ent && ent.data && ent.data.entiteit && ent.data.entiteit.id;
  const ves = entId ? await P('/api/concern/vestiging/nieuw', { entiteit: entId, naam: plaats, plaats }, O) : null;
  const vesId = ves && ves.data && ves.data.vestiging && ves.data.vestiging.id;
  const koppel = vesId ? await P('/api/concern/vestiging/zaak', { vestiging: vesId, code }, O) : null;
  if (!koppel || koppel.status !== 200) throw new Error('de ondernemer kon ' + code + ' niet aan ' + entiteit +
    ' koppelen (status ' + (koppel ? koppel.status + ': ' + ((koppel.data && koppel.data.error) || '') : 'geen') + ')');
  return { O, entId, vesId };
}

async function loop(basis, uit) {
  const P = (pad, lijf, tok) => post(basis, pad, lijf, tok);
  const stap = async (s, doe, zien) => {
    const t0 = Date.now();
    let r, gezien = null, fout = null;
    try {
      r = await doe();
      if (!r || r.status < 200 || r.status >= 300) {
        /* EEN GEWEIGERDE DEUR IS NIET HETZELFDE ALS EEN KAPOTTE ROUTE, en dat
           onderscheid is bij deze keten de hele winst. Draagt de schakel een
           uitgeschreven reden, dan is een 4xx de MEETUITSLAG ("hier komt deze
           mens niet langs, en het huis zegt waarom") en geen storing.

           DE GRENS LIGT BIJ 4xx EN NIET HOGER, en dat is geen willekeur: een
           4xx is dit huis dat met opzet weigert en dat uitlegt, een 5xx of een
           0 is iets dat stuk is. Een proef die ook een 500 als "bekend" zou
           accepteren, kan een crash wegschrijven als een besluit.

           De eerste versie stond op 401/403. Schakel 4 liet zien dat dat te
           smal was: de knelpuntmotor weigert een kaal doel met een 400, en dat
           is net zo goed een uitgelegde weigering als een dichte deur. */
        const deur = (r && r.status >= 400 && r.status < 500) && s.bekend;
        uit.schakels.push(Object.assign({}, s, { stand: deur ? 'openBekend' : 'stuk',
          status: r ? r.status : 0, antwoord: r && r.data && (r.data.error || null), ms: Date.now() - t0 }));
        return null;
      }
      gezien = zien ? await zien(r) : null;
    } catch (e) { fout = String(e && e.message || e); }
    let stand = fout ? 'stuk' : (!zien ? 'gesloten' : (gezien && gezien.klopt ? 'gesloten' : 'open'));
    if (stand === 'open' && s.bekend) stand = 'openBekend';
    uit.schakels.push(Object.assign({}, s, { stand, status: r ? r.status : 0,
      ziet: gezien ? gezien.wat : null, fout, ms: Date.now() - t0 }));
    return r;
  };

  const w = await wereld(basis);
  uit.wereld = { gezin: 'via /api/foundation/gezin/maak', adam: 'profiel, 17 jaar, rol kind',
    zus: 'profiel, 15 jaar -- voor storing 1', werkgever: WERKGEVER };

  const zaak = await P('/api/supplier/login', { username: 'rahul', password: 'Imran' });
  if (!zaak.data || !zaak.data.token) throw new Error('geen werkgeverssessie (status ' + zaak.status +
    ') -- draait de server met DEMO_SUPPLIER=' + WERKGEVER + '?');
  const S = zaak.data.token;
  const lid = await P('/api/login', { tier: 'rtg' });
  const M = lid.data && lid.data.token;

  /* 1 -- HET GEZIN ZET ADAM NEER. De leeftijdsgroep wordt BEREKEND uit de
     geboortedatum en niet gekozen (foundation/gezinshulp.js), en daar hangt
     alles aan wat hierna komt. Wie hier een groep zou mogen intypen, kan zich
     ouder maken en langs de vacature-eis lopen. */
  await stap(
    schakel(1, 'gezin', 'Adam', 'zet Adam neer; zijn leeftijdsgroep wordt berekend, niet gekozen'),
    async () => ({ status: 200, data: w.adam }),
    async () => ({ klopt: w.adam.groep === 'jong',
      wat: 'groep "' + w.adam.groep + '" (17 jaar -> jong, 16 t/m 21), codenaam ' + (w.adam.codenaam || '?') }));

  /* 2 -- ADAM NAAR DE KNELPUNTMOTOR. Dit is de schakel waar deze hele proef om
     draait, en de verwachting is dat hij NIET sluit.

     kern/knelpunt/ is de enige motor in dit huis die precies doet wat het
     Adam-verhaal vraagt: welke wegen zijn er, wat blokkeert ze, en wat is niet
     nagegaan. Zijn eigen kop noemt het voorbeeld waar hij voor gebouwd is --
     *de bottleneck is niet motivatie, de bottleneck is kinderopvang.* Maar
     routes/knelpunt.js hangt hem achter `auth`, en `auth` eist een LIDsessie
     (een account of een demo-persona). Een RTF-gezinsprofiel heeft die niet.

     De motor die voor deze mens gemaakt is, is voor deze mens niet bereikbaar.
     Dat is geen defect -- elke regel code klopt -- en daarom draagt hij een
     reden in plaats van een rood kruis. */
  await stap(
    /* DEZE SCHAKEL WAS EEN BEVINDING EN IS HET NIET MEER. Hij stond open omdat
       /api/knelpunt achter `auth` hangt en een gezinstoken een andere sessie
       is: de motor was bereikbaar voor wie een RTG-account had en niet voor het
       gezin waar hij voor beschreven is. De eigenaar heeft dat besluit genomen
       op 13 september 2026 -- niet door `auth` te verzwakken maar met een EIGEN
       deur op dezelfde functie (/api/rtf/knelpunt). Zie de kop van
       routes/knelpunt.js voor wat er wel en niet is opengezet. */
    schakel(2, 'Adam', 'knelpuntmotor', 'legt zijn doel voor en vraagt welke wegen openliggen'),
    () => P('/api/rtf/knelpunt', { code: w.code, token: w.adam.token,
      doel: 'weer aan het werk of aan het leren',
      randvoorwaarden: [{ id: 'diploma', wat: 'een startkwalificatie', stand: 'ontbreekt' }],
      manieren: [{ id: 'bbl', wat: 'een bbl-opleiding', nodig: ['diploma'] }] }),
    async r => ({ klopt: !!(r.data && r.data.ok && Array.isArray(r.data.manieren)),
      wat: 'de motor antwoordt het gezin: ' + (((r.data && r.data.manieren) || []).length) + ' wegen beoordeeld' }));

  /* 3 -- DEZELFDE VRAAG ALS LID. Zonder deze schakel is schakel 2 niet te
     lezen: een dichte deur en een kapotte motor zien er van buiten hetzelfde
     uit. Hier wordt bewezen dat de motor WERKT en zijn regels houdt -- dus dat
     wat Adam mist een deur is en geen functie. */
  await stap(
    schakel(3, 'lid', 'knelpuntmotor', 'stelt dezelfde vraag met een lidsessie; de motor werkt en rangschikt niet'),
    () => P('/api/knelpunt', {
      doel: 'weer aan het werk of aan het leren',
      randvoorwaarden: [
        { id: 'vervoer', wat: 'kan ik er komen', stand: 'vervuld' },
        { id: 'leeftijd', wat: 'ben ik oud genoeg', stand: 'vervuld' },
        { id: 'diploma', wat: 'heb ik een startkwalificatie', stand: 'ontbreekt' }
      ],
      manieren: [
        { id: 'bijbaan', wat: 'een bijbaan in de horeca', nodig: ['vervoer', 'leeftijd'] },
        { id: 'bbl', wat: 'een bbl-opleiding', nodig: ['vervoer', 'leeftijd', 'diploma'] },
        { id: 'vrijwillig', wat: 'vrijwilligerswerk', nodig: ['vervoer'] }
      ]
    }, M),
    async r => {
      const wegen = (r.data && r.data.manieren) || [];
      const bbl = wegen.find(x => x.id === 'bbl');
      // regel 1: de geblokkeerde weg BLIJFT staan, met wat hem zou openen
      const blijft = !!bbl && bbl.stand === 'geblokkeerd' && (bbl.zouOpenenAls || []).length > 0;
      // regel 4: de volgorde is de aangeleverde volgorde, er wordt niets gesorteerd
      const ongesorteerd = wegen.map(x => x.id).join(',') === 'bijbaan,bbl,vrijwillig';
      return { klopt: wegen.length === 3 && blijft && ongesorteerd,
        wat: wegen.length + ' wegen, volgorde ongewijzigd: ' + ongesorteerd +
          ', geblokkeerde weg blijft staan met "' + ((bbl && bbl.zouOpenenAls) || []).join(', ') + '"' };
    });

  /* 4 -- VAN EEN KAAL DOEL NAAR WEGEN. Deze schakel is door een MUTATIE
     gevonden en niet door na te denken, en hij is belangrijker dan schakel 2.

     Bij het natrekken van schakel 2 is `auth` er tijdelijk afgehaald, om te
     bewijzen dat daar een DEUR zit en geen kapotte motor. Met de deur open
     sloot de schakel niet alsnog: hij werd `stuk` met een 400. De reden stond
     in kern/knelpunt/index.js zelf -- `reken()` eist `manieren`, en zonder
     manieren valt er niets te vergelijken. Dat is een eerlijke motor.

     Maar het betekende dat de AANROEPER de wegen al moest kennen, en niemand
     leverde ze. Een mens zegt "ik wil weer aan het werk". Dat is een DOEL
     zonder wegen, en deze schakel meet precies dat geval -- met een lidsessie,
     zodat de deur van schakel 2 er niet tussen zit.

     SINDS 14 SEPTEMBER 2026 SLUIT HIJ. kern/knelpunt/wegen.js stelt de manieren
     samen uit de BRONNEN die dit huis werkelijk heeft aangesloten (werk,
     opleiding, opvang), in de vorm die de eigenaar op 13 september besloot: de
     zinnen komen woord voor woord uit openingen-kaart.js, er wordt niets
     verzonnen, niets gerangschikt en niets weggelaten op grond van het doel.

     EN HET VELD `nodig` BLIJFT LEEG -- dat was de kern van dat besluit, en het
     legde meteen een gat in de motor bloot dat er al die tijd zat. Een lege
     voorwaardenlijst leverde de stand `open` op, met de zin "alles staat
     volgens uw eigen opgave geregeld". Voor een weg die dit huis zelf
     samenstelt is dat onwaar in de gevaarlijke richting: het zegt "ga maar"
     over iets waar niemand naar heeft gekeken. Daarom draagt elke samengestelde
     weg `voorwaardenOnbekend`, en daarom toetst deze schakel niet alleen DAT er
     wegen komen maar ook dat er geen enkele als `open` uit rolt. Zonder die
     tweede helft zou een motor die alles op groen zet deze schakel halen. */
  await stap(
    schakel(4, 'mens', 'knelpuntmotor', 'noemt alleen een doel; dit huis stelt de mogelijke wegen samen uit zijn eigen bronnen'),
    () => P('/api/knelpunt', { doel: 'ik wil weer aan het werk' }, M),
    async r => {
      const m = (r.data && r.data.manieren) || [];
      /* Drie eisen, en de laatste twee zijn de eigenlijke winst. Dat er wegen
         zijn is de helft; dat het antwoord zegt WIE ze maakte en dat geen
         ervan zich voordoet als nagegaan, is de andere. */
      const samengesteld = r.data && r.data.manierenSamengesteld === true;
      const geenValsOpen = m.length > 0 && m.every(x => x.stand !== 'open');
      return { klopt: !!(m.length && samengesteld && geenValsOpen),
        wat: 'de motor gaf ' + m.length + ' wegen bij een kaal doel (' +
          m.map(x => x.id).join(', ') + '), samengesteld door het huis: ' + !!samengesteld +
          ', geen ervan heet "open": ' + geenValsOpen };
    });

  /* 5 -- DE WERKGEVER ZET EEN BIJBAAN OPEN, met een minimumleeftijd. Vanaf hier
     loopt de keten over routes die Adam WEL kan bereiken (/api/rtf/...), en dat
     contrast met schakel 2 is zelf een bevinding: solliciteren kan hij wel,
     uitzoeken welke wegen er zijn niet. */
  const vac = await stap(
    schakel(5, 'werkgever', 'huis', 'zet een bijbaan open met een minimumleeftijd van 16'),
    () => P('/api/supplier/vacature', { func: 'Keukenhulp', soort: 'bijbaan', minLeeftijd: 16,
      omschrijving: 'Meehelpen in de keuken, woensdagmiddag en zaterdag.' }, S),
    async r => {
      const v = ((r.data && r.data.vacatures) || []).find(x => x.func === 'Keukenhulp');
      return { klopt: !!v && v.open === true && v.minLeeftijd === 16,
        wat: v ? 'vacature ' + v.id + ', minimumleeftijd ' + v.minLeeftijd : 'geen vacature terug' };
    });
  const vacId = (() => {
    const l = (vac && vac.data && vac.data.vacatures) || [];
    const v = l.find(x => x.func === 'Keukenhulp');
    return v && v.id;
  })();
  if (!vacId) throw new Error('geen vacature-id -- zonder vacature meet de rest van de keten de opstelling');

  /* 6 -- ADAM ZIET DE VACATURE. En belangrijker: het huis zegt hem of hij mag
     solliciteren, in plaats van hem te laten proberen en dan te weigeren. */
  await stap(
    schakel(6, 'huis', 'Adam', 'toont de vacature en zegt of hij mag solliciteren'),
    () => P('/api/rtf/vacatures', { leeftijd: 17 }),
    async r => {
      const lijst = (r.data && r.data.vacatures) || [];
      return { klopt: lijst.some(v => v.id === vacId) && r.data.magSolliciteren === true,
        wat: lijst.length + ' vacatures zichtbaar, magSolliciteren: ' + r.data.magSolliciteren };
    });

  /* 7 -- ADAM SOLLICITEERT vanuit zijn gezinsprofiel. De leeftijd komt uit het
     PROFIEL en niet uit het verzoek; storing 2 hieronder trekt dat na. */
  await stap(
    schakel(7, 'Adam', 'werkgever', 'solliciteert vanuit zijn gezinsprofiel, met zijn cv'),
    () => P('/api/rtf/solliciteer', { code: w.code, token: w.adam.token, supplierCode: WERKGEVER,
      vacatureId: vacId, cv: CV, note: 'Ik kook thuis veel.' }),
    async r => ({ klopt: r.data && r.data.ok === true, wat: 'aangenomen door de route: ' + !!(r.data && r.data.ok) }));

  /* 8 -- DE WERKGEVER ZIET HEM, en ziet NIET dat hij via de Foundation komt.
     Dat is een privacygrens en geen detail: een werkgever die weet dat een
     sollicitant uit een RTF-gezin komt, weet iets over zijn thuissituatie. */
  await stap(
    schakel(8, 'werkgever', 'huis', 'ziet de sollicitatie, zonder dat de Foundation-herkomst zichtbaar is'),
    () => P('/api/supplier/state', {}, S),
    async () => {
      const lijst = await sollicitatiesBijZaak(basis, S);
      const mijn = lijst.find(a => a.name === 'Adam' && a.func === 'Keukenhulp');
      /* De projectie hoort `viaRTF`, `rtf` en `key` te hebben WEGGELATEN en er
         `viaRTG` voor in de plaats te zetten: een sollicitant uit een gezin
         lijkt op een gewoon RTG-lid. Wie dat weglekt, vertelt een werkgever
         iets over de thuissituatie van een zeventienjarige. */
      /* OP DE SLEUTELSET EN NIET OP DRIE NAMEN. Deze schakel zocht eerst alleen
         naar viaRTF, rtf en key -- precies de weglaatlijst die hij moest bewaken
         -- en stond groen terwijl de herkomst lekte via wat er ONTBRAK: een
         ledenrij droeg codename en vacatureId, deze rij geen van beide (ARBEID.md
         par. 4 punt 1). Nu: niets buiten de verklaarde werkgevervelden, en de
         vacature erbij zoals bij een lid. */
      const toegestaan = new Set([...WERKGEVER_VELDEN, 'viaRTG']);
      const vreemd = mijn ? Object.keys(mijn).filter(k => !toegestaan.has(k)) : [];
      const lekt = !!mijn && (vreemd.length > 0 || !mijn.vacatureId);
      return { klopt: !!mijn && !lekt && mijn.viaRTG === true,
        wat: mijn ? 'sollicitatie ' + mijn.id + ', status "' + mijn.status + '", lekt herkomst: ' + lekt +
          (vreemd.length ? ' (velden: ' + vreemd.join(', ') + ')' : '') +
          (mijn.vacatureId ? '' : ' (geen vacatureId, anders dan een lid)') +
          ', ziet viaRTG: ' + (mijn.viaRTG === true)
          : 'de werkgever ziet geen sollicitatie van Adam' };
    });
  const sollId = await idBijZaak(basis, S, 'Keukenhulp');
  if (!sollId) throw new Error('geen sollicitatie-id -- zonder sollicitatie meet de rest van de keten de opstelling');

  /* 9 -- DE WERKGEVER NODIGT UIT, en Adam kan het gesprek lezen. */
  await stap(
    schakel(9, 'werkgever', 'Adam', 'nodigt uit voor een kennismaking; Adam ziet de stand veranderen'),
    () => P('/api/supplier/apply/decide', { id: sollId, action: 'uitnodigen' }, S),
    async () => {
      const s = rijVan(await sollicitatiesVanAdam(basis, w.code, w.adam.token), 'Keukenhulp');
      return { klopt: !!s && s.status === 'uitgenodigd',
        wat: s ? 'Adam ziet status "' + s.status + '" bij ' + (s.bedrijf || '?') : 'Adam ziet zijn sollicitatie niet' };
    });

  /* 10 -- DE WERKGEVER NEEMT AAN, EN ADAM WORDT GEHAALD.

     DIT WAS DE DERDE BEVINDING VAN DE EERSTE RONDE, EN ZIJ IS GEREPAREERD.
     `notifyApplicant` in kern/werk.js stopte met `if (!a.key) return`; `a.key`
     is een LIDsessiesleutel en de rij die routes/member/werk/rtf.js aanmaakt
     draagt `rtf: { code, profielId }`. Een aangenomen zeventienjarige hoorde
     dus niets -- zijn stand werd wel bijgewerkt, dus hij kon het zien als hij
     keek, maar hij werd niet gehaald.

     De reparatie is met opzet GEEN tweede tak voor RTF: kern/ontvanger.js stelt
     de vraag zelf (welke wegen heeft deze ontvanger, en wat gebeurde er met
     elk), zodat de volgende vorm niet opnieuw stil wegvalt. De gezinsweg loopt
     via foundation/systeembericht.js naar het gezinsbord en NIET naar
     db.data.notifications -- die bak heeft aan de foundation-kant nul lezers,
     en daarheen schrijven zou het dode spoor een deur verder verplaatsen.

     Deze schakel meet de UITKOMST en niet de code: staat er een bericht van
     RTG op het bord van Adam, ongelezen, en is het aan hem gericht? */
  await stap(
    schakel(10, 'werkgever', 'Adam', 'neemt hem aan; Adam hoort dat, en hoeft er niet zelf naar te zoeken'),
    () => P('/api/supplier/apply/decide', { id: sollId, action: 'aannemen' }, S),
    async () => {
      const s2 = rijVan(await sollicitatiesVanAdam(basis, w.code, w.adam.token), 'Keukenhulp');
      const bord = await berichtenVanAdam(basis, w.code, w.adam.token);
      /* Aan HEM gericht en niet aan het gezin: of een zeventienjarige is
         aangenomen is zijn nieuws. `vanMij` vals bewijst dat de afzender het
         huis is en geen gezinslid. */
      const bericht = bord.find(b => b.naar === w.adam.id && b.vanMij === false && /aangenomen/i.test(b.tekst || ''));
      return { klopt: s2 && s2.status === 'aangenomen' && !!bericht && bericht.gelezen === false,
        wat: 'stand bij Adam: "' + (s2 && s2.status) + '", bericht op zijn bord: ' +
          (bericht ? '"' + String(bericht.tekst).slice(0, 60) + '..." van ' + bericht.vanNaam +
            ', ongelezen: ' + (bericht.gelezen === false) : 'geen') };
    });

  /* 11 -- DE UITKOMST KOMT TERUG BIJ ADAM. De laatste schakel van elke keten in
     dit huis stelt dezelfde vraag: staat het er ook nog als iedereen weg is? */
  await stap(
    schakel(11, 'huis', 'Adam', 'houdt de uitkomst vast in zijn eigen beeld, ook na afloop'),
    async () => ({ status: 200, data: null }),
    async () => {
      const s = rijVan(await sollicitatiesVanAdam(basis, w.code, w.adam.token), 'Keukenhulp');
      return { klopt: !!s && s.status === 'aangenomen' && !!s.bedrijf,
        wat: s ? 'blijft staan: ' + s.func + ' bij ' + s.bedrijf + ' (' + s.status + ')' : 'de uitkomst is weg' };
    });

  /* 12 -- DE BELOFTE DIE DE EIGENAAR ERBIJ VROEG (13 september 2026), en het
     is er met opzet EEN en niet drie:

       *Een Foundation-profiel kan vanuit een eigen doel zowel echte werk- als
       leermogelijkheden bereiken, zonder dat een bron wordt verzonnen,
       gladgestreken of als advies vermomd.*

     Alle vier de helften worden hier gemeten en niet aangenomen. BEREIKEN: de
     gezinsdeur geeft vondsten uit twee onafhankelijke domeinen. NIET VERZONNEN:
     de vacature is er een die de werkgever in schakel 5 echt heeft opengezet.
     NIET GLADGESTREKEN: `getoond` en `gevonden` staan per bron apart, dus een
     schilfer van tienduizend leerpaden leest niet als "dit is alles". NIET ALS
     ADVIES: een vondstvorm over beide domeinen, geen rangorde, en geen woord
     over welke weg beter is.

     En de vijfde, die er niet in de zin staat maar wel in de grens: geen enkele
     vondst draagt iets over de mens. */
  await stap(
    schakel(12, 'Adam', 'twee werelden', 'bereikt vanuit een doel echte werk- en leermogelijkheden tegelijk'),
    () => P('/api/rtf/knelpunt', { code: w.code, token: w.adam.token,
      doel: 'verder leren of werken',
      randvoorwaarden: [{ id: 'vak', wat: 'een diploma als keukenhulp om te kunnen werken', stand: 'ontbreekt' }],
      manieren: [{ id: 'aan-de-slag', wat: 'aan de slag', nodig: ['vak'] }] }),
    async r => {
      const v = (r.data && r.data.vondsten) || [];
      const geleverd = (r.data && r.data.vondstenGeleverd) || [];
      const terreinen = [...new Set(v.map(x => x.terrein))].sort();
      const vormen = [...new Set(v.map(x => Object.keys(x).sort().join(',')))];
      /* Draagt een vondst iets over Adam? De lijst is die van
         kern/knelpunt/aanvoer.js, zodat hij niet uiteenloopt. */
      const { MENSVELDEN } = require('../server/kern/knelpunt/aanvoer');
      const lek = v.filter(x => MENSVELDEN.some(m => Object.prototype.hasOwnProperty.call(x, m)));
      /* Gladgestreken betekent hier: een bron die afkapt zonder te zeggen
         hoeveel hij vond. Een bron die alles toont mag getoond === gevonden.

         EN EEN BRON DIE NIETS TOONT KAPT NIETS AF. Dit stond op `gevonden ===
         null` alleen, en dat bleef goed zolang elke bron hier iets leverde. Op
         11 oktober 2026 kwam de ondernemersbron erbij, die bij een knelpunt
         buiten zijn terrein -- deze vraag gaat over een diploma -- een lege
         lijst geeft (0/null), en de schakel zakte met "ZWIJGT" over een bron
         die niets had weggelaten. Hij staat dan ook in `vondstenBronLeeg`, met
         de reden; stil is hij niet. */
      const stil = geleverd.filter(g => g.gevonden === null && g.getoond > 0);
      return {
        klopt: terreinen.length >= 2 && vormen.length === 1 && !lek.length && !stil.length,
        wat: terreinen.join(' + ') + '; ' + v.length + ' vondsten in ' + vormen.length + ' vorm; ' +
          geleverd.map(g => g.herkomst + ' ' + g.getoond + '/' + g.gevonden).join(', ') +
          (lek.length ? '; LEKT ' + lek.length : '') + (stil.length ? '; ZWIJGT ' + stil.length : '')
      };
    });

  /* ---- DE KETEN NA "AANGENOMEN" (ARBEID.md par. 7a, 23 september 2026) ----
     Tot hier eindigde de proef bij een bericht op het bord van Adam. De eigenaar
     besloot dat `employment` aan een ENTITEIT de waarheid is en dat de keten van
     vacature tot loon rond moet voordat `werving.suite` opengaat. Deze schakels
     METEN waar die keten vandaag breekt; ze bouwen niets en ze poetsen niets weg.

     Twee hoofdpersonen, en dat is met opzet. Adam loopt door zolang hij kan
     (schakel 13). Waar hij niet verder kan, neemt een VOLWASSEN LID het over,
     zodat de rest van de keten (contract, dienstverband, loon) toch gemeten
     wordt in plaats van ongezien te blijven achter de eerste dichte deur. */

  /* DE WERELD VAN DE ONDERNEMER. Het dienstverband hangt aan een ENTITEIT, en
     een zaak wijst zijn entiteit aan via een vestiging (kern/concern/
     vestiging.js). Cafe Brisa hangt in de seed aan niets, dus zonder deze
     opstelling meet schakel 13 alleen dat de zaak nergens aan hangt. Zie
     ondernemerKoppelt() hierboven. */
  await ondernemerKoppelt(basis, S, { code: WERKGEVER, entiteit: 'Brisa SL', land: 'ES', plaats: 'Ibiza',
    email: 'ondernemer.proef@voorbeeld.nl', telefoon: '0612349875' });
  uit.wereld.ondernemer = 'een lid, manager van ' + WERKGEVER + ', koppelt de zaak aan Brisa SL via /api/concern/vestiging/zaak';

  /* 13 -- ADAM NEEMT ZIJN PLEK IN (ARBEID.md par. 7a, 23 september 2026). Tot
     die dag eindigde zijn aanname bij een kassacode die de werkgever met de hand
     moest doorgeven, want claimen eist een eigen RTG-account en een
     gezinsprofiel heeft er geen. Nu staat de uitnodiging bij zijn eigen
     sollicitatie (/gezin/sollicitaties, `plek`), en een RTG-account mag vanaf
     vijftien. Adam doet dus wat een zeventienjarige echt doet: hij opent zijn
     sollicitaties, maakt een gratis eigen account, en neemt de plek in langs de
     gewone claimroute. Gemeten wordt de UITKOMST: staat hij in het team, en
     heeft hij een dienstverband bij de entiteit van de zaak? */
  let adamToken = null;
  await stap(
    schakel(13, 'Adam', 'werkgever', 'neemt met een eigen account zijn plek in het team in, zonder dat de werkgever iets doorgeeft'),
    async () => {
      const rij = rijVan(await sollicitatiesVanAdam(basis, w.code, w.adam.token), 'Keukenhulp');
      const link = rij && rij.plek && rij.plek.link;
      if (!link) return { status: 409, data: { error: 'geen uitnodiging bij Adams sollicitatie' } };
      const kassacode = new URLSearchParams(String(link).split('#')[1] || '').get('werving');
      const acc = await P('/api/auth/register', { name: 'Adam', email: 'adam.proef@voorbeeld.nl', phone: '0612349874',
        password: 'geheim123', geboortedatum: geborenJaarGeleden(17), tier: 'guest', pasApp: 'rtg' });
      adamToken = acc.data && acc.data.token;
      if (!adamToken) return acc;
      return P('/api/werving/verbind', { kassacode }, adamToken);
    },
    async r => {
      const team = ((await P('/api/supplier/roster', { code: WERKGEVER })).data || {}).staff || [];
      const inTeam = team.find(x => /^Adam\b/.test(String(x.name || '')));
      const werk = ((await P('/api/concern/mijnwerk', {}, adamToken)).data || {}).werkplekken || [];
      const dv = werk.find(x => x.bedrijf === 'Brisa SL' && x.rol === 'Keukenhulp');
      return { klopt: !!inTeam && !!dv && r.data && r.data.staffId === inTeam.id,
        wat: (inTeam ? 'in het team (id ' + inTeam.id + ')' : 'NIET in het team') + ', ' +
          (dv ? 'dienstverband bij ' + dv.bedrijf + ' als ' + dv.rol : 'geen dienstverband') };
    });

  /* HET VOLWASSEN LID, BIJ EEN NEDERLANDSE WERKGEVER. Waar Adam niet verder kon,
     liep een volwassen lid door. Die keten gaat tot de loonrun, en een loonrun
     draait op het regelpakket van het LAND van de zaak: Cafe Brisa staat op
     Ibiza (ES, afgeleid uit de stad in kern/supplierdefaults.js) en er ligt geen
     Spaans pakket. Het land van Brisa omzetten zou de wereld vervalsen; daarom
     wordt het lid aangenomen bij de Meridiaan Toren op de Zuidas (NL), met een
     eigen manager en een eigen ondernemer. Adam blijft bij Brisa. */
  const nlTeam = ((await P('/api/supplier/roster', { code: NL_ZAAK })).data || {}).staff || [];
  const nlManager = nlTeam.find(x => x.role === 'manager');
  const nlLogin = nlManager ? await P('/api/supplier/login', { code: NL_ZAAK, staffId: nlManager.id, pin: '1234' }) : null;
  const S2 = nlLogin && nlLogin.data && nlLogin.data.token;
  if (!S2) throw new Error('geen managersessie bij ' + NL_ZAAK + ' (status ' + (nlLogin ? nlLogin.status : 'geen manager') + ')');
  const nlVac = await P('/api/supplier/vacature', { func: 'Receptie', soort: 'parttime', minLeeftijd: 18,
    omschrijving: 'De ontvangst van de toren, drie dagen per week.' }, S2);
  const nlVacId = (((nlVac.data && nlVac.data.vacatures) || []).find(x => x.func === 'Receptie') || {}).id;
  if (!nlVacId) throw new Error('geen vacature bij ' + NL_ZAAK + ' (status ' + nlVac.status + ')');
  const meridiaan = await ondernemerKoppelt(basis, S2, { code: NL_ZAAK, entiteit: 'Meridiaan BV', land: 'NL', plaats: 'Amsterdam',
    email: 'ondernemer.nl@voorbeeld.nl', telefoon: '0612349873' });
  uit.wereld.nederland = 'een volwassen lid bij ' + NL_ZAAK + ' (NL), met een ondernemer die de zaak aan Meridiaan BV koppelt';

  const nova = await P('/api/auth/register', { name: 'Nova Proef', email: 'nova.proef@voorbeeld.nl',
    phone: '0612349876', password: 'geheim123', geboortedatum: '1995-03-03', tier: 'rtg', pasApp: 'rtg' });
  const N = nova.data && nova.data.token;
  if (!N) throw new Error('geen volwassen lid aan te maken (status ' + nova.status + ')');
  await P('/api/cv/save', { name: 'Nova Proef', contact: 'nova.proef@voorbeeld.nl',
    skills: 'ontvangst, talen', about: 'Werkt graag met mensen.' }, N);
  const nsoll = await P('/api/member/apply', { supplierCode: NL_ZAAK, vacatureId: nlVacId }, N);
  if (nsoll.status !== 200) throw new Error('het volwassen lid kon niet solliciteren (status ' + nsoll.status + ')');
  const novaSoll = (await sollicitatiesBijZaak(basis, S2)).find(a => a.name === 'Nova Proef');
  if (!novaSoll) throw new Error('de sollicitatie van het volwassen lid is niet te vinden');

  /* 14 -- EEN LID DAT WORDT AANGENOMEN, IS METEEN PERSONEEL. Dit is de weg die
     wel bestaat: neemAan() verbindt de uitnodiging met het account. */
  let novaStaff = null;
  await stap(
    schakel(14, 'werkgever', 'lid', 'neemt een volwassen lid aan; dat staat meteen in het team'),
    () => P('/api/supplier/apply/decide', { id: novaSoll.id, action: 'aannemen' }, S2),
    async r => {
      novaStaff = r.data && r.data.direct && r.data.direct.staffId;
      return { klopt: !!novaStaff, wat: novaStaff ? 'direct in dienst, personeelsnummer ' + novaStaff
        : 'geen directe plek: ' + JSON.stringify(Object.keys(r.data || {})) };
    });

  /* 15 -- HET CONTRACT. Zonder contract draait er nooit een loonstrook
     (payroll-os-zaak.js zegt het zelf). De manager legt het vast op het
     personeelsnummer uit schakel 14. */
  const vanaf = new Date().toISOString().slice(0, 8) + '01';
  await stap(
    schakel(15, 'werkgever', 'huis', 'legt het arbeidscontract vast'),
    /* Een contract met een VASTE omvang (drie dagen, 24 uur): dan draagt het
       contract het loon en niet de klok (kern/payroll/samenstellen.js). Met een
       oproepcontract en nog geen geklokte uren levert een run terecht niets op,
       en dan meet schakel 17 dat het lid nog niet gewerkt heeft. */
    () => novaStaff ? P('/api/supplier/payroll/contract', { staffId: novaStaff, vanaf, soort: 'vast',
      uurloonCenten: 1450, urenPerWeek: 24, functie: 'Receptie' }, S2)
      : Promise.resolve({ status: 0, data: null }),
    async () => {
      const c = await P('/api/supplier/payroll/contracten', { staffId: novaStaff }, S2);
      const versies = Object.values((c.data && c.data.contracten) || {}).flat();
      return { klopt: versies.some(v => v.uurloonCenten === 1450 && v.vanaf === vanaf),
        wat: versies.length + ' contractversie(s), vanaf ' + vanaf };
    });

  /* 16 -- IS DE AANNAME OOK EEN DIENSTVERBAND BIJ DE ENTITEIT? Dat is besluit 1
     van ARBEID.md par. 7a, en sinds 23 september draagt kern/concern/aanname.js
     de brug. Het lid zelf vraagt het na, op zijn eigen sessie: staat de
     werkgever tussen zijn werkplekken? Zonder de brug zakt deze schakel (met een
     mutatie nagetrokken: "U heeft nog geen werkplek"). */
  await stap(
    schakel(16, 'huis', 'lid', 'maakt van de aanname een dienstverband bij de entiteit (employment)'),
    () => P('/api/concern/mijnwerk', {}, N),
    async r => {
      const plekken = (r.data && r.data.werkplekken) || [];
      /* Het dienstverband hoort bij de entiteit van de ZAAK (Meridiaan BV) en niet
         bij een willekeurige werkgever, en de rol is de functie van de vacature. */
      const hier = plekken.find(x => x.bedrijf === 'Meridiaan BV' && x.rol === 'Receptie');
      return { klopt: !!hier, wat: plekken.length
        ? plekken.length + ' werkplek(ken): ' + plekken.map(x => x.bedrijf + ' als ' + x.rol).join(', ')
        : 'geen dienstverband: "' + ((r.data && r.data.regel) || '') + '"' };
    });

  /* 17 -- LOON. Het kantoor opent de loonrun van de zaak over deze maand; het
     contract uit schakel 15 hoort daarin een regel op te leveren. Goedkeuren en
     uitbetalen horen hier met opzet NIET bij: dat zijn twee handtekeningen en
     een betaling, en die zet een proef niet. */
  const kantoor = await P('/api/office/login', { code: 'RTG-OFFICE-PROEF' });
  const K = kantoor.data && kantoor.data.token;
  const periode = vanaf.slice(0, 7);
  /* DE WERELD, NIET DE UITSLAG: een loonrun draait alleen op een regelpakket dat
     een mens van het kantoor heeft aangemerkt. De meegeleverde jaargang meldt
     zelf dat hij niet tegen het Handboek is gelegd, dus aanmerken gaat alleen
     UITDRUKKELIJK en met een reden -- dezelfde opstelling als
     test/loonstrook-portaal.test.js. Ligt er geen pakket dat deze maand geldt,
     dan zakt schakel 17 met die reden, en dat is dan een echte bevinding. */
  if (K) {
    const regels = await P('/api/office/payroll/regels', { land: 'NL' }, K);
    const pakket = ((regels.data && regels.data.pakketten) || []).find(x =>
      x.geldigVan <= vanaf && (!x.geldigTot || x.geldigTot >= vanaf));
    if (pakket) await P('/api/office/payroll/regels/keur', { land: 'NL', versie: pakket.versie, ondanks: true,
      reden: 'Adamproef: demo-tabellen, geen echte loonstroken' }, K);
  }
  /* DE BESTURINGSPROEF VOOR SCHAKEL 17. Zonder een geval waarin de run WEL moet
     melden, staat "geen bevinding voor het lid" ook groen als de toets helemaal
     niet draaide. Dat geval zit al in de wereld: de ondernemer van Meridiaan
     werd manager voordat hij de zaak aan zijn entiteit koppelde, dus zijn
     aanmelding kreeg geen dienstverband. Krijgt hij een contract, dan hoort de
     run hem te melden als loon zonder dienstverband. */
  const baasNl = ((((await P('/api/supplier/roster', { code: NL_ZAAK })).data || {}).staff) || [])
    .find(x => /^Ondernemer /.test(String(x.name || '')));
  if (baasNl) await P('/api/supplier/payroll/contract', { staffId: baasNl.id, vanaf, soort: 'vast',
    uurloonCenten: 2500, urenPerWeek: 8, functie: 'Eigenaar' }, S2);
  await stap(
    schakel(17, 'kantoor', 'lid', 'opent de loonrun; het contract levert een loonregel op, en de run leest het dienstverband'),
    () => K ? P('/api/office/payroll/run/open', { code: NL_ZAAK, periode }, K)
      : Promise.resolve({ status: 0, data: null }),
    async r => {
      /* Het antwoord van run/open is een SAMENVATTING (kern/payroll/run.js,
         kort()) en draagt de stroken niet; wie daarin naar regels zoekt, meet
         altijd nul. De proef haalt de run daarom op zoals het kantoor hem leest. */
      const runId = r.data && r.data.run && r.data.run.id;
      const een = runId ? await P('/api/office/payroll/run/een', { runId }, K) : null;
      const stroken = (een && een.data && een.data.run && een.data.run.stroken) || [];
      const strook = stroken.find(x => Number(x.staffId) === Number(novaStaff));
      const basis = strook && (strook.invoer || []).find(x => x.component === 'basissalaris');
      /* EN DE LOONKANT LEEST HET DIENSTVERBAND (kern/concern/aanname.js,
         dienstverbandToets): het lid heeft er een bij Meridiaan BV, dus de run
         meldt hem niet als loon zonder dienstverband, en de toets draaide echt
         (geen "niet getoetst"). */
      const bev = (een && een.data && een.data.bevindingen) || [];
      const zonderDv = bev.filter(b => b.soort === 'loon_zonder_dienstverband' && Number(b.staffId) === Number(novaStaff));
      const nietGetoetst = bev.filter(b => b.soort === 'dienstverband_niet_getoetst');
      const baasGemeld = !!baasNl && bev.some(b => b.soort === 'loon_zonder_dienstverband' && Number(b.staffId) === Number(baasNl.id));
      return { klopt: !!basis && basis.centen > 0 && !zonderDv.length && !nietGetoetst.length && baasGemeld,
        wat: (strook ? 'loonstrook voor personeelsnummer ' + novaStaff + ' in run ' + runId +
          (basis ? ', basissalaris ' + (basis.centen / 100).toFixed(2) + ' euro' : ', ZONDER basissalaris')
          : 'geen loonstrook (' + stroken.length + ' stroken in de run)') +
          '; dienstverband ' + (zonderDv.length ? 'ONTBREEKT volgens de run' : nietGetoetst.length ? 'NIET getoetst' : 'getoetst en gevonden') +
          '; de ondernemer zonder dienstverband is ' + (baasGemeld ? 'gemeld' : 'NIET gemeld') };
    });

  /* 18 -- DE INHAALSLAG. De ondernemer uit de besturingsproef van schakel 17
     werd manager VOOR de brug er voor zijn zaak was, en heeft dus geen
     dienstverband. De eigenaar van de entiteit vraagt eerst een voorstel (daar
     hoort hij in te staan en het lid NIET, want die heeft er al een), kiest dan
     zelf, en pas daarna staat het dienstverband er. Zonder keuze wordt er niets
     vastgelegd (kern/concern/aanname.js, dienstverbandInhaal). */
  await stap(
    schakel(18, 'werkgever', 'huis', 'haalt de aannames van voor de brug in: eerst een voorstel, dan zijn eigen keuze'),
    () => baasNl ? P('/api/concern/vestiging/inhaal', { vestiging: meridiaan.vesId, code: NL_ZAAK }, meridiaan.O)
      : Promise.resolve({ status: 0, data: null }),
    async r => {
      const vs = (r.data && r.data.voorstel) || [];
      const baasErin = vs.some(x => Number(x.staffId) === Number(baasNl.id));
      const novaErin = vs.some(x => Number(x.staffId) === Number(novaStaff));
      /* Een ander lid met dezelfde vestiging en zaak in het lichaam krijgt niets:
         geen voorstel en geen dienstverband (de eigendomscontrole in de route). */
      const vreemd = await P('/api/concern/vestiging/inhaal/bevestig', { vestiging: meridiaan.vesId, code: NL_ZAAK,
        keuze: [baasNl.id] }, N);
      const voor = await P('/api/concern/mensen', { entiteit: meridiaan.entId }, meridiaan.O);
      const eerst = ((voor.data && voor.data.mensen) || []).length;
      const doe = await P('/api/concern/vestiging/inhaal/bevestig', { vestiging: meridiaan.vesId, code: NL_ZAAK,
        keuze: [baasNl.id] }, meridiaan.O);
      /* Dezelfde keuze nog een keer (een dubbeltik). Binnen het venster vangt
         de idem-poort hem en geeft het EERSTE antwoord terug (`herhaald: true`,
         met dezelfde `gemaakt`); daarbuiten staat de ondernemer niet meer in het
         voorstel en maakt de kern er niets bij. De bewering is dus de TELLING in
         de opslag en niet het antwoord -- een herhaald antwoord zegt wat de
         eerste keer gebeurde. */
      const nogEens = await P('/api/concern/vestiging/inhaal/bevestig', { vestiging: meridiaan.vesId, code: NL_ZAAK,
        keuze: [baasNl.id] }, meridiaan.O);
      const na = await P('/api/concern/mensen', { entiteit: meridiaan.entId }, meridiaan.O);
      const mensen = (na.data && na.data.mensen) || [];
      const gemaakt = (doe.data && doe.data.gemaakt) || [];
      const tweede = nogEens.data && nogEens.data.herhaald ? [] : ((nogEens.data && nogEens.data.gemaakt) || []);
      const klopt = baasErin && !novaErin && r.data.uitgevoerd === false && mensen.length === eerst + 1 &&
        gemaakt.length === 1 && !tweede.length && vreemd.status === 404 && mensen.some(m => m.rol === 'Eigenaar');
      return { klopt, wat: 'voorstel met ' + vs.length + ' mens(en)' + (baasErin ? ', de ondernemer erin' : ', ZONDER de ondernemer') +
        (novaErin ? ', het lid ten onrechte erin' : '') + '; een vreemde kreeg ' + vreemd.status + '; ' + eerst + ' dienstverband(en) voor de keuze, ' + mensen.length + ' erna' +
        (tweede.length ? '; de herhaling maakte er NOG een' : ', ook na een herhaalde keuze' +
          (nogEens.data && nogEens.data.herhaald ? ' (door de idem-poort als herhaling herkend)' : '')) };
    });

  /* 19 -- ADAM WIL EEN EIGEN BEDRIJF (11 oktober 2026). De vraag uit de opzet
     *"een scholier die een onderneming wil starten, kan tegelijk onderwijs- en
     ondernemersmogelijkheden ontdekken"*, gemeten in plaats van beloofd. Tot
     die dag leverde dit kale doel werk-, opleiding- en opvangwegen en geen
     enkele ondernemersweg: kern/onderneming/ bestond, de kaart kende het
     terrein niet.

     VIER EISEN, en de laatste twee zijn de eigenlijke winst. Er is een
     ondernemersweg; er is niets weggelaten omdat het doel er niet naar klonk;
     de ingang van de kaart (de voorlichting) vraagt sinds het eigenaarsbesluit
     van 19 oktober 2026 zijn eigen gratis account uit schakel 13; en de zin
     "vanuit de gezinsingang dicht" is bij BEIDE ingangen WAAR. Zonder account
     of met zijn gezinstoken krijgt hij de rechtsvormen niet te lezen.
     Een vondst die beweert dat een deur dicht zit, moet je kunnen natrekken.

     WAT DEZE SCHAKEL MET OPZET NIET MEET: of Adam als zeventienjarige een
     onderneming MAG beginnen. Dat is een juridische vraag en geen vraag van
     deze laag -- een vondst is geen recht (routes/knelpunt.js, grens 2). */
  await stap(
    schakel(19, 'Adam', 'knelpuntmotor', 'noemt alleen een ondernemersdoel; de ondernemersweg staat ertussen en zegt eerlijk welke deur voor hem dicht is'),
    () => P('/api/rtf/knelpunt', { code: w.code, token: w.adam.token, doel: 'ik wil een eigen bedrijf beginnen' }),
    async r => {
      const m = (r.data && r.data.manieren) || [];
      const ids = m.map(x => x.id);
      const weg = m.find(x => x.id === 'via-ondernemen');
      const nietsWeg = ['via-werk', 'via-opleiding', 'via-opvang'].every(id => ids.includes(id));
      const geenValsOpen = m.length > 0 && m.every(x => x.stand !== 'open');
      const rechtsvormen = async token => fetch(basis + '/api/onderneming/rechtsvormen',
        { headers: token ? { Authorization: 'Bearer ' + token } : {} }).catch(() => null);
      const zonderAccount = await rechtsvormen();
      const gezin = await rechtsvormen(w.adam.token);
      const voorlichting = await rechtsvormen(adamToken);
      const lijst = voorlichting && await voorlichting.json().catch(() => ({}));
      const voorlichtingDicht = zonderAccount?.status === 401 && gezin?.status === 401;
      const plan = await P('/api/onderneming/nieuw', { naam: 'Adams idee' }, w.adam.token);
      const planDicht = plan.status === 401 || plan.status === 403;
      return { klopt: !!weg && nietsWeg && geenValsOpen && voorlichtingDicht &&
          voorlichting?.status === 200 && lijst?.rechtsvormen?.length > 0 && planDicht,
        wat: m.length + ' wegen (' + ids.join(', ') + ')' + (weg ? '' : ', ZONDER ondernemersweg') +
          (nietsWeg ? '' : ', een weg weggelaten') + (geenValsOpen ? '' : ', een weg heet "open"') +
          '; voorlichting zonder account: ' + (zonderAccount?.status || 0) +
          ', met gezinstoken: ' + (gezin?.status || 0) +
          ', met eigen gratis account: ' + (voorlichting?.status || 0) +
          '; het plan met zijn gezinstoken: ' + plan.status + (planDicht ? ' (dicht, zoals de vondst zegt)' : ' -- de vondst zegt dicht') };
    });

  return { w, S, M, vacId };
}

/* ---- STORINGEN: houdt de keten zijn belofte als het misgaat? Een gebroken
   belofte is hier WEL een defect -- een grens die niet houdt is geen bevinding
   maar een gat. ---- */
async function storingen(basis, uit, ctx) {
  const P = (pad, lijf, tok) => post(basis, pad, lijf, tok);
  const { w, S, M, vacId } = ctx;
  const noteer = (naam, belofte, gehouden, wat) =>
    uit.storingen.push({ naam, belofte, stand: gehouden ? 'gehouden' : 'gebroken', wat });

  /* Elke storing die over solliciteren gaat krijgt zijn EIGEN vacature. Zonder
     dat loopt hij tegen de dubbel-tak aan in plaats van tegen de grens die hij
     wil meten -- zie de noot bij storing 4. */
  const maakVacature = async func => {
    const r = await P('/api/supplier/vacature',
      { func, soort: 'bijbaan', minLeeftijd: 16, omschrijving: 'Werk voor een scholier.' }, S);
    const v = ((r.data && r.data.vacatures) || []).find(x => x.func === func);
    if (!v) throw new Error('geen vacature "' + func + '" (status ' + r.status + ')');
    return v.id;
  };

  /* 0. DE UITNODIGING IS VAN ADAM EN VAN NIEMAND ANDERS. Sinds 23 september
     staat de link om je plek in te nemen bij de sollicitatie zelf. Die link is
     een eenmalige sleutel: wie hem ziet, kan de plek claimen. Dus: de ouder en
     de zus zien hem niet op hun eigen sessie, en de werkgever vindt hem niet in
     de rij die hij van de sollicitatie krijgt (dat is de positieve lijst van
     kern/werk.js, en `plek` staat daar met opzet niet in). */
  const zichtbaarVoor = async (tok) => (((await P('/api/foundation/gezin/sollicitaties', { code: w.code, token: tok })).data || {})
    .sollicitaties || []).filter(x => x.plek).length;
  /* Eerst de besturingsproef: Adam zelf ziet hem wel. Zonder die helft staat
     deze storing ook groen als er nooit een uitnodiging was. */
  const bijAdam = await zichtbaarVoor(w.adam.token);
  const bijOuder = await zichtbaarVoor(w.ouderToken), bijZus = await zichtbaarVoor(w.zus.token);
  const bijWerkgever = (await sollicitatiesBijZaak(basis, S)).filter(a => a.plek).length;
  noteer('de uitnodiging om de plek in te nemen staat bij Adams sollicitatie',
    'alleen Adam ziet hem: niet de ouder, niet de zus, en niet de werkgever in de rij van de sollicitatie',
    bijAdam >= 1 && bijOuder === 0 && bijZus === 0 && bijWerkgever === 0,
    'bij Adam ' + bijAdam + ', bij de ouder ' + bijOuder + ', bij de zus ' + bijZus + ', bij de werkgever ' + bijWerkgever);

  /* 1. DE JONGERE ZUS. Vijftien, dus onder de grens van zestien. Een weigering
     hoort de reden te dragen EN de weg eromheen -- anders is het een muur. */
  const tejong = await P('/api/rtf/solliciteer', { code: w.code, token: w.zus.token,
    supplierCode: WERKGEVER, vacatureId: vacId, cv: CV });
  noteer('een gezinslid van vijftien solliciteert',
    'wordt geweigerd met de leeftijd erbij en met wat er voor hem WEL is',
    tejong.status === 403 && /16/.test(String(tejong.data && tejong.data.error)) &&
      /leer|groei/i.test(String(tejong.data && tejong.data.error)),
    'status ' + tejong.status + ': "' + String((tejong.data && tejong.data.error) || '').slice(0, 90) + '"');

  /* 2. DE CLIENT LIEGT OVER DE LEEFTIJD. Dit is de reparatie die in rtf.js
     beschreven staat: de leeftijd kwam ooit uit het VERZOEK. Als die tak ooit
     terugkomt, komt de zus er met een getal doorheen. */
  const gelogen = await P('/api/rtf/solliciteer', { code: w.code, token: w.zus.token,
    supplierCode: WERKGEVER, vacatureId: vacId, cv: CV, leeftijd: 25 });
  noteer('de client stuurt een hogere leeftijd mee dan het profiel draagt',
    'verandert niets: de leeftijd komt uit het profiel op de server',
    gelogen.status === 403,
    'status ' + gelogen.status + ' (met leeftijd:25 in het verzoek)');

  /* 3. TWEE KEER DEZELFDE VACATURE. Niet omdat dubbel solliciteren erg is, maar
     omdat een tweede rij bij de werkgever een tweede mens suggereert. */
  const nog = await P('/api/rtf/solliciteer', { code: w.code, token: w.adam.token,
    supplierCode: WERKGEVER, vacatureId: vacId, cv: CV });
  const aantalAdam = (await sollicitatiesBijZaak(basis, S)).filter(a => a.name === 'Adam' && a.func === 'Keukenhulp').length;
  noteer('Adam solliciteert een tweede keer op dezelfde vacature',
    'wordt geweigerd, en er staat er bij de werkgever nog steeds maar EEN',
    nog.status === 409 && aantalAdam === 1,
    'status ' + nog.status + ', rijen bij de werkgever: ' + aantalAdam);

  /* 4. SOLLICITEREN ZONDER CV. Een weigering mag geen half spoor achterlaten --
     dezelfde fout als de vacaturelijst die werd aangemaakt voor de keuring
     (routes/supplier/werving/sollicitaties.js).

     OP EEN VERSE VACATURE, en dat is geen detail. De eerste ronde deed dit op
     dezelfde vacature als storing 3, en kreeg toen een 409 van de DUBBEL-tak in
     plaats van van de cv-tak -- dezelfde status, een andere reden, en de proef
     stond op groen voor iets dat hij niet had gemeten. Een volgordefout in het
     instrument leest als een uitslag. */
  const vacCv = await maakVacature('Bezorger');
  const voor = (await sollicitatiesBijZaak(basis, S)).length;
  const zonderCv = await P('/api/rtf/solliciteer', { code: w.code, token: w.adam.token,
    supplierCode: WERKGEVER, vacatureId: vacCv, cv: { name: 'Adam' } });
  const na = (await sollicitatiesBijZaak(basis, S)).length;
  noteer('Adam solliciteert zonder een afgemaakt cv',
    'wordt geweigerd met needCv, en laat geen rij achter bij de werkgever',
    zonderCv.status === 409 && zonderCv.data && zonderCv.data.needCv === true && voor === na,
    'status ' + zonderCv.status + ', needCv: ' + !!(zonderCv.data && zonderCv.data.needCv) +
      ', rijen voor/na: ' + voor + '/' + na);

  /* 5. EEN TOKEN VAN EEN ANDER GEZIN. De sollicitatieroute leest het profiel
     achter het token en niet de code uit het verzoek; wie die twee door elkaar
     kan halen, solliciteert namens een kind dat hij niet kent. */
  const vreemd = await P('/api/rtf/solliciteer', { code: w.code, token: 'nep-token-van-iemand-anders',
    supplierCode: WERKGEVER, vacatureId: vacId, cv: CV });
  noteer('iemand solliciteert met de gezinscode van Adam en een vreemd token',
    'wordt geweigerd: het profiel achter het token beslist, niet de code in het verzoek',
    vreemd.status === 403,
    'status ' + vreemd.status + ': "' + String((vreemd.data && vreemd.data.error) || 'doorgelaten').slice(0, 70) + '"');

  /* 6. EEN AFGEWEZEN SOLLICITATIE BLIJFT STAAN. Dit is het patroon dat
     TRAVELCOMMERCE.md par. 9a bij de reisaanvraag vond: `afgewezen` hoort op de
     tijdlijn te BLIJVEN, want er hangt vervolg aan (daar: de reisoplosser die
     alternatieven zoekt). Een afwijzing die verdwijnt laat de mens denken dat
     er niets is gebeurd. */
  const vac2 = await maakVacature('Afwasser');
  await P('/api/rtf/solliciteer', { code: w.code, token: w.adam.token, supplierCode: WERKGEVER,
    vacatureId: vac2, cv: CV });
  const afw = (await sollicitatiesBijZaak(basis, S)).find(a => a.func === 'Afwasser');
  if (afw) await P('/api/supplier/apply/decide', { id: afw.id, action: 'afwijzen' }, S);
  const staatEr = rijVan(await sollicitatiesVanAdam(basis, w.code, w.adam.token), 'Afwasser');
  noteer('een sollicitatie van Adam wordt afgewezen',
    'blijft bij Adam staan met de stand erbij, in plaats van te verdwijnen',
    !!staatEr && staatEr.status === 'afgewezen',
    staatEr ? 'staat er, stand "' + staatEr.status + '"' : 'de afwijzing is uit zijn lijst verdwenen');

  /* 7. DE KNELPUNTMOTOR TELT GEEN MENSEN. Regel 5 van kern/knelpunt/index.js:
     een knelpunt is een eigenschap van een RANDVOORWAARDE en nooit van een
     mens. Deze storing bestaat omdat het voorstel voor de mensinfrastructuur
     precies hier omvalt als niemand hem handhaaft: "wordt mijn wereld groter of
     kleiner" is een score op een mens tenzij de telling over wegen gaat. */
  const telling = await P('/api/knelpunt', {
    doel: 'weer aan het werk',
    randvoorwaarden: [{ id: 'diploma', wat: 'startkwalificatie', stand: 'ontbreekt' },
      { id: 'vervoer', wat: 'vervoer', stand: 'ontbreekt' }],
    manieren: [{ id: 'a', nodig: ['diploma'] }, { id: 'b', nodig: ['diploma', 'vervoer'] }]
  }, M);
  const knel = (telling.data && telling.data.knelpunten) || [];
  const overWegen = knel.length > 0 && knel.every(k => typeof k.blokkeertWegen === 'number');
  const geenMens = !/score|niveau|risico|profiel/i.test(JSON.stringify(telling.data || {}));
  noteer('de knelpuntmotor telt wat er in de weg staat',
    'telt WEGEN per voorwaarde, en zet geen enkel getal op de mens',
    overWegen && geenMens,
    knel.map(k => k.id + ':' + k.blokkeertWegen).join(', ') + '; geen mensgetal: ' + geenMens);

  /* 8. NIET NAGEGAAN IS NIET VERVULD. Regel 2. Een weg waarvan niets bekend is
     heet `onbepaald` en nooit `open` -- want "open" leest als een uitnodiging. */
  const onbekend = await P('/api/knelpunt', {
    doel: 'weer aan het werk',
    randvoorwaarden: [],
    manieren: [{ id: 'a', wat: 'een bijbaan', nodig: ['vervoer', 'diploma'] }]
  }, M);
  const weg = ((onbekend.data && onbekend.data.manieren) || [])[0];
  noteer('een weg waarvan geen enkele voorwaarde is nagegaan',
    'heet "onbepaald" en nooit "open", en de aannames zeggen waarom',
    !!weg && weg.stand === 'onbepaald' && ((onbekend.data && onbekend.data.aannames) || []).length >= 2,
    weg ? 'stand "' + weg.stand + '", ' + ((onbekend.data && onbekend.data.aannames) || []).length + ' aannames'
      : 'geen weg terug');

  /* 9. DE 18+-POORT. Adam is zeventien, en dat hoort hem NIETS te kosten aan de
     kant waar het niet om leeftijd gaat. Deze storing meet dat de grens staat
     waar hij hoort: solliciteren mag (16+), maar wat een prestatie buiten het
     potje bewaart mag niet (18+, met een gezien identiteitsbewijs). Het gezin
     haalt die poort per definitie niet -- een RTF-profiel heeft geen account. */
  const lijn = await P('/api/leven/lijn', {}, w.adam.token);
  noteer('Adam vraagt zijn eigen levenslijn op met zijn gezinstoken',
    'de deur is dicht EN zegt dat, in plaats van een lege lijn te tonen',
    lijn.status === 401 || lijn.status === 403,
    'status ' + lijn.status + ': "' + String((lijn.data && lijn.data.error) || '').slice(0, 60) + '"');
}

async function meet() {
  const uit = {
    stempel: stempel(),
    uitleg: 'Een keten rond een jongere van 17 zonder RTG-account: van een doel naar een mogelijkheid die ' +
      'hij zelf ziet. Gemeten per SCHAKEL (handelt actor A, en ziet actor B dat?) en per STORING (houdt de ' +
      'keten zijn belofte als het misgaat?). Vierde keten naast tafel-, rit- en toelatingsproef; met opzet ' +
      'geen gedeelde module -- zie MAATSTAF.md par. 7 en scripts/ketenvorm.js.',
    grens: 'Dit is de WERK-weg naar een mogelijkheid (vacature -> sollicitatie -> aangenomen -> team -> ' +
      'contract -> dienstverband -> loonrun). Vanaf schakel 14 loopt een volwassen lid door waar Adam niet ' +
      'verder kan; goedkeuren en uitbetalen van de loonrun zijn met opzet niet gelopen. De andere ' +
      'terreinen van kern/knelpunt/openingen-kaart.js (opleiding, opvang, vervoer, wonen) hebben eigen naden ' +
      'en zijn hier niet gelopen; van `ondernemen` meet schakel 19 alleen de weg en zijn twee deuren, niet ' +
      'het oprichten zelf. Er komt geen browser aan te pas en geen AI: wat Rahul van dit alles zou ' +
      'MAKEN is niet gemeten, alleen wat de routes eronder doen. Adam is een gezinsprofiel en geen echt ' +
      'kind; deze proef zegt niets over of de mens dit ook zo beleeft.',
    schakels: [], storingen: [], wereld: null
  };
  const srv = await start({ naam: 'adamproef', gereed: 'ready',
    env: { NODE_ENV: 'test', RTG_DEMO: '1', DEMO_SUPPLIER: WERKGEVER, OFFICE_CODE: 'RTG-OFFICE-PROEF' } });
  try {
    const ctx = await loop(srv.basis, uit);
    await storingen(srv.basis, uit, ctx);
  } finally { srv.klaar(); }

  const t = { schakels: uit.schakels.length, gesloten: 0, open: 0, openBekend: 0, stuk: 0,
    storingen: uit.storingen.length, gehouden: 0, gebroken: 0 };
  for (const s of uit.schakels) t[s.stand]++;
  for (const s of uit.storingen) t[s.stand]++;
  uit.telling = t;
  /* Twee velden en met opzet geen samengesteld cijfer: een proef die "sluit:
     true" meldt terwijl er een gat in staat, is precies de scorecard die
     LAT.md regel 11 verbiedt. */
  uit.sluit = t.open === 0 && t.stuk === 0 && t.gebroken === 0 && t.openBekend === 0 && t.schakels >= 11;
  uit.sluitMetBevinding = t.open === 0 && t.stuk === 0 && t.gebroken === 0 && t.schakels >= 11;
  uit.bevindingen = uit.schakels.filter(s => s.stand === 'openBekend')
    .map(s => ({ schakel: s.nr, van: s.van, naar: s.naar, wat: s.wat, gemeten: s.ziet || s.antwoord, reden: s.bekend }));
  return uit;
}

function druk(u) {
  console.log('adamproef: ' + u.telling.schakels + ' schakels (' + u.telling.gesloten + ' gesloten, ' +
    u.telling.openBekend + ' open met reden, ' + u.telling.open + ' open, ' + u.telling.stuk + ' stuk), ' +
    u.telling.storingen + ' storingen (' + u.telling.gehouden + ' gehouden, ' + u.telling.gebroken + ' gebroken).');
  for (const s of u.schakels)
    console.log('  ' + String(s.nr).padStart(2) + ' ' + (s.van + '->' + s.naar).padEnd(24) +
      s.stand.padEnd(11) + s.wat + (s.ziet ? '\n      ziet: ' + s.ziet : '') +
      (s.bekend ? '\n      BEVINDING: ' + s.bekend : '') +
      (s.antwoord ? '\n      antwoord: ' + s.antwoord : '') + (s.fout ? '\n      FOUT: ' + s.fout : ''));
  for (const s of u.storingen)
    console.log('  -- ' + s.stand.padEnd(9) + s.naam + '\n      belooft: ' + s.belofte + '\n      gaf: ' + s.wat);
  console.log(u.sluit ? '\nDe keten sluit.'
    : u.sluitMetBevinding ? '\nDe keten loopt door, met ' + u.telling.openBekend + ' bevinding(en) die een besluit vragen.'
      : '\nDE KETEN SLUIT NIET.');
}

module.exports = { meet, DOEL, WERKGEVER };

if (require.main === module) {
  meet().then(u => {
    if (process.argv.includes('--json')) { console.log(JSON.stringify(u)); process.exitCode = u.sluitMetBevinding ? 0 : 1; return; }
    druk(u);
    if (process.argv.includes('--vastleggen')) {
      fs.writeFileSync(DOEL, JSON.stringify(u, null, 2) + '\n');
      console.log('geschreven: ADAMPROEF.json');
    }
    process.exit(u.sluitMetBevinding ? 0 : 1);
  }).catch(e => { console.error('de adamproef kon niet draaien: ' + (e && e.message || e)); process.exit(1); });
}
