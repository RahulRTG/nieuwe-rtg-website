/* Sleutelwoorden: inloggen door een gesprek met Rahul, in plaats van een
   wachtwoord in te tikken. Het lid onthoudt VIER woorden (in volgorde); per
   inlog gebruikt Rahul er DRIE, telkens een andere combinatie. Je verweeft je
   eerste twee gevraagde woorden losjes in een zin, Rahul bedankt en vraagt het
   derde, en pas daarna zegt hij of het klopte. Zo staat er nergens een vast
   wachtwoord op de lijn en geeft een keer meekijken nooit alle vier de woorden
   prijs.

   Veiligheid, bewust:
   - Elk woord gaat als scrypt-hash met een eigen zout de opslag in, met een
     zegel eromheen waarvan de sleutel daar niet bij staat
     (./sleutelwoorden-kluis.js); de woorden zelf worden nooit bewaard of gelogd,
     en vergelijken gaat timingvast (timingSafeEqual).
   - Roterende deelverzameling: elke inlog kiest de server willekeurig drie van
     de vier posities en hun volgorde. Een afgeluisterde sessie onthult hooguit
     drie woorden, en nooit welke opstelling de volgende keer geldt (replay valt
     dood).
   - Onderweg bevestigt Rahul niets: na de eerste twee woorden is zijn antwoord
     hetzelfde, of ze nu klopten, niet klopten of bij niemand horen.
   - Een slot per account: vijf pogingen zonder geslaagde inlog = een minuut
     wachten, en een poging telt vanaf de eerste twee woorden. De uitdaging zelf
     verloopt na drie minuten en na zes beurten.
   - Bestaat een account niet (of heeft het nog geen sleutelwoorden), dan geeft
     de server toch een uitdaging die aan het eind gewoon faalt: zo verklapt de
     poort niet welke e-mailadressen bekend zijn (geen account-enumeratie).

   Eerlijk over de grens: Rahul zei hier vroeger een van je woorden terug. Dat was
   een herkenningsmoment en geen bewijs tegen phishing, en het bevestigde twee
   woorden aan iemand die het derde nog niet kende (N24 van de V1-audit). Het is
   weg. Tegen iemand die zich als Rahul voordoet helpt dit gesprek dus niet; de
   kracht zit in de roterende deelverzameling, het zegel, scrypt en het slot.

   maakSleutelwoorden(state) volgt het vaste kern-patroon. */
'use strict';

/* Hoogstens zoveel woorden in een zin. Dit is de hefboom op de rekening: elk
   woord kost een scrypt en de open-beurt weegt twee posities, en die rekening
   levert de AANVALLER aan terwijl de server betaalt. Stond op 16, toen op 8, en
   ging naar 6 toen een woord de kosten van een wachtwoord kreeg (het dubbele; zie
   de meting hieronder). Woorden van een of twee letters tellen niet mee en kosten
   niets: een sleutelwoord is er minstens drie lang. Een langere zin werd hier stil
   afgekapt; met een grens van zes kost dat een lid zijn poging zonder dat hij weet
   waarom, dus vraagt Rahul nu om een kortere, voordat er geteld of gerekend is. */
const MAX_TOKENS = 6;
const MIN_LETTERS = 3;
/* Hier stonden SLOT_NA = 5 en SLOT_MS = 60000. Ze werden nergens gelezen: sinds
   de vier losse tellers zijn samengevoegd komt de grens uit server/pinslot.js.
   Twee constanten die een instelling beloven die ze niet bepalen -- wie ze zou
   wijzigen, verandert niets en denkt van wel. Weg, en de waarheid staat op de
   ene plek waar hij hoort (LAT.md regel 4 en 6). */

const { maakUitdaging } = require('./sleutelwoorden-uitdaging');
const maakWoordkluis = require('./sleutelwoorden-kluis');
const { AANTAL } = maakWoordkluis;

function maakSleutelwoorden({ db, save, crypto, accounts, slot, bewerkCollectie, veeg }) {
  const eigen = require('./eigencollectie')({ db, domein: 'kern/sleutelwoorden', bezit: { sleutelwoorden: 'kaart' } });
  const rijen = () => eigen.bak('sleutelwoorden');
  /* Het slot is gedeeld (server/pinslot.js); hier stond een eigen kopie van
     dezelfde teller zonder opruimronde. Zie de kop van dat bestand. */
  if (!slot || typeof slot.dicht !== 'function')
    throw new Error('sleutelwoorden: het gedeelde slot ontbreekt; zonder rem zijn vier woorden af te lopen.');
  const kluis = maakWoordkluis({ crypto, accounts, bewerkCollectie, veeg });

  // woorden normaliseren: kleine letters, accenten en leestekens eraf, zodat
  // "Café!" en "cafe" hetzelfde matchen, ook los in een zin
  const norm = w => String(w || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function woordenUit(tekst) {
    const zien = new Set(); const uit = [];
    for (const ruw of String(tekst || '').split(/[^A-Za-zÀ-ÿ0-9]+/)) {
      const t = norm(ruw);
      if (t.length >= MIN_LETTERS && !zien.has(t)) { zien.add(t); uit.push(t); }
    }
    return uit;
  }
  /* SCRYPT HOORT NIET OP DE EVENT-LOOP. Dit was crypto.scryptSync, en een enkel
     inlogbericht zette de HELE server 1,3 seconde stil: een hartslag (GET
     /api/health) die in rust 2 ms duurt, duurde er 1301. Acht tegelijk liepen
     keurig achter elkaar op tot 10,9 s, want synchroon rekenwerk kent geen
     gelijktijdigheid. En dit pad ligt VOOR de inlog: een lokvink (onbekend
     account) kost exact evenveel, want dat is juist de bedoeling.

     GEMETEN op 22 december 2026 met deze module: rekentijd van de processor
     (process.cpuUsage), Node 26.15, vier gedeelde kernen, de duurste zin die mag:

       een opening   (2 posities x 6 woorden)      12 stuks = 0,95 s
       een slotwoord (1 positie x 6 woorden)        6 stuks = 0,47 s
       allebei zolang er nog oude rijen zijn       36 stuks = 2,4 s

     Dat is bij iedereen hetzelfde: goed, fout, zonder woorden en onbekend. Wie
     alleen de gevraagde woorden typt, kost vier en een stuks: samen 0,4 s. Hiervoor
     was het 16 en 8 stuks van 40 ms, samen 0,96 s; de prijs per woord is verdubbeld
     en de zin is korter. De lus stond in de hele meting hooguit 29 ms stil (p99
     6 ms).

     De asynchrone variant rekent in de threadpool naast de lus: even zwaar --
     dat is de bescherming en die blijft -- maar de server blijft antwoorden.
     BEWUST NIET met Promise.all: dan claimt een enkel inlogverzoek de hele
     threadpool (vier threads) en staan andere verzoeken die crypto of bestanden
     nodig hebben alsnog te wachten. Op volgorde is per verzoek even snel en veel
     eerlijker tegenover de rest. */
  const herken = (userId, positie, tekst) =>
    kluis.weeg(userId == null ? null : kluis.lees(rijen()[userId]), positie, woordenUit(tekst).slice(0, MAX_TOKENS));
  const teLang = tekst => woordenUit(tekst).length > MAX_TOKENS
    && 'Dat is me te lang. Houd het bij een korte zin, hooguit ' + MAX_TOKENS + ' woorden.';

  /* ---- instellen (achter de leden-inlog): precies vier verschillende woorden ---- */
  function swInfo(userId) { return { gezet: !!kluis.lees(rijen()[userId]) }; }
  async function swZet(userId, woorden) {
    const schoon = (Array.isArray(woorden) ? woorden : []).map(w => String(w || '').trim());
    const genorm = schoon.map(norm);
    if (genorm.length !== AANTAL || genorm.some(w => !w)) return { status: 400, error: 'Kies precies vier sleutelwoorden.' };
    if (genorm.some(w => w.length < MIN_LETTERS)) return { status: 400, error: 'Elk sleutelwoord is minstens drie letters.' };
    if (new Set(genorm).size !== AANTAL) return { status: 400, error: 'Kies vier verschillende woorden.' };
    const rij = await kluis.maak(genorm);
    rijen()[userId] = rij;   // pas na het rekenen opzoeken: de collectie kan intussen vervangen zijn
    save();
    return { ok: true, gezet: true };
  }
  function swWeg(userId) { if (rijen()[userId]) { delete rijen()[userId]; save(); } return { ok: true, gezet: false }; }

  /* De inlog-uitdaging zelf staat in ./sleutelwoorden-uitdaging.js: het roteren
     van de posities, de lokvink, het slot en het opruimen van lopende pogingen.
     Dit deel levert alleen wat die nodig heeft en weet verder niets van
     uitdagingen. */
  const { swStart, swZeg } = maakUitdaging({ crypto, accounts, herken, teLang, slot });

  return { swInfo, swZet, swWeg, swStart, swZeg, swMigreer: kluis.migreer };
}

module.exports = { maakSleutelwoorden, MAX_TOKENS };
