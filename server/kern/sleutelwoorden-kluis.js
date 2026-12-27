/* Sleutelwoorden, deel "kluis": HOE EEN WOORD BEWAARD EN GEWOGEN WORDT.

   EEN WOORD IS TE RADEN. Vier woorden uit iemands hoofd zijn geen sleutel, en
   wie de opslag in handen krijgt (een kopie, een back-up, een dump) heeft geen
   slot meer tegenover zich: die rekent thuis. Scrypt maakt elke gok duur, maar
   een woordenlijst is kort. Daarom ligt er om elke scrypt-uitkomst een zegel met
   een sleutel die NIET in de opslag staat:

       HMAC-SHA-256( accounts.sleutelVoor('sleutelwoorden-v1'), scrypt(woord, zout) )

   Met alleen de opslag is geen enkel woord na te rekenen. Met RTG_SECRET_KEY
   erbij wel, en dan is de scrypt-prijs wat er nog tussen staat.

   DE KOSTEN STAAN IN DE RIJ, om dezelfde reden als bij het wachtwoord
   (../accounts/wachtwoord.js): zonder die cijfers is er geen weg omhoog. Nieuwe
   woorden krijgen de kosten van het wachtwoord. `recept` zegt hoe de rij gemaakt
   is; een recept dat hier niet bekend is, opent niets.

   OUDE RIJEN droegen de kale scrypt-uitkomst (N=16384) en geen recept. Zij
   krijgen hun zegel bij de start, voor het eerste verkeer (../opzet/
   toegangsmigraties.js), en het lid hoeft daar niets voor te doen: het zegel
   gaat om de uitkomst heen, het woord zelf is er niet voor nodig. De kosten
   daarbinnen blijven die van toen. Hoger kan pas als het lid zijn woorden
   opnieuw instelt, want alleen dan komt het woord langs. De velden heten nog
   `zout` en `hash`: een vorige versie die na een terugzetting op deze rijen
   draait, weigert dan gewoon in plaats van om te vallen.

   MET EEN ANDERE RTG_SECRET_KEY OPENT ZO'N RIJ NIET MEER. Dat hoort bij een
   zegel, en het mag niet op "fout woord" lijken. Daarom draagt de rij een
   merkteken van de sleutel waarmee zij gezegeld is (`sleutel`). Klopt dat niet,
   dan telt de rij als niet ingesteld: het lid logt in met zijn wachtwoord en
   stelt zijn woorden opnieuw in. De start meldt hoeveel het er zijn.

   DE LOKVINK IS EEN GEWONE RIJ DIE BIJ NIEMAND HOORT: dezelfde weg door de code
   en een zegel dat nooit past. Een onbekend account en een account zonder woorden
   worden daarop gewogen, zodat de rekentijd niet verklapt welke van de drie het
   was. Een oude rij heeft lagere kosten, en dan zou juist de snelheid zeggen dat
   iemand hier al lang lid is. Daarom gaat ELK woord langs ALLE kosten die in de
   opslag voorkomen, steeds in dezelfde volgorde; alleen de uitkomst op de kosten
   van de rij zelf kan passen. Bijrekenen tot hetzelfde gewicht was niet genoeg:
   twee keer N=16384 bleek een tiende tot een zesde sneller klaar dan een keer
   32768 (gemeten op 22 december 2026). De prijs is dat een poging duurder blijft
   zolang er nog oude rijen zijn; de meting staat in ./sleutelwoorden.js. */
'use strict';

const AANTAL = 4;                                      // zoveel woorden onthoudt een lid
const RECEPT = 'sleutelwoorden-v1';                    // tevens het doel van de zegelsleutel
const LENGTE = 32;
const TOEN = { N: 16384, r: 8, p: 1 };                 // een rij zonder recept

module.exports = function maakWoordkluis({ crypto, accounts, bewerkCollectie, veeg, log }) {
  if (!accounts || typeof accounts.sleutelVoor !== 'function')
    throw new Error('sleutelwoorden: zonder accounts.sleutelVoor is er geen sleutel voor het zegel, en kaal bewaren we ze niet.');
  // dezelfde scrypt en dezelfde kosten als het wachtwoord, langs de gevel van de kluis
  const { nu: NU, geldig: kostenGeldig, scrypt } = accounts.geheimkosten;

  function zegelsleutel() {
    const sleutel = accounts.sleutelVoor(RECEPT), vinger = accounts.sleutelVoor(RECEPT + '|kid');
    if (!sleutel || !vinger) throw new Error('sleutelwoorden: de zegelsleutel ontbreekt (RTG_SECRET_KEY), en kaal bewaren we ze niet.');
    return { sleutel, merk: 's-' + vinger.toString('hex').slice(0, 8) };
  }
  const zegel = (sleutel, uitkomst) => crypto.createHmac('sha256', sleutel).update(uitkomst).digest();
  const kosten = new Map();                            // wat er voorkomt; die van nu altijd
  const ken = ({ N, r, p }) => { const naam = [N, r, p].join(); if (!kosten.has(naam)) kosten.set(naam, { N, r, p }); };
  ken(NU);
  const heel = w => !!w && typeof w.zout === 'string' && typeof w.hash === 'string' &&
    Buffer.from(w.hash, 'base64').length === LENGTE;

  // 'goed', 'oud', 'andere-sleutel' of 'stuk'; alleen de eerste twee openen iets
  function soort(rij) {
    const w = rij && rij.woorden;
    if (!Array.isArray(w) || w.length !== AANTAL || !w.every(heel)) return 'stuk';
    if (rij.recept === undefined) return 'oud';
    if (rij.recept !== RECEPT || !w.every(x => kostenGeldig(x.N, x.r, x.p))) return 'stuk';
    return rij.sleutel === zegelsleutel().merk ? 'goed' : 'andere-sleutel';
  }

  // hoeveel leden hun woorden opnieuw moeten instellen na een andere RTG_SECRET_KEY (scripts/sessiesleutel.js)
  const vervallen = kaart => Object.values(kaart || {}).filter(rij => soort(rij) === 'andere-sleutel').length;

  function omhul(rij) {
    const { sleutel, merk } = zegelsleutel();
    return { recept: RECEPT, sleutel: merk, at: rij.at, woorden: rij.woorden.map(w => ({
      ...TOEN, zout: w.zout, hash: zegel(sleutel, Buffer.from(w.hash, 'base64')).toString('base64') })) };
  }

  /* De rij waarop gewogen mag worden, of null. Een oude rij die na de start nog
     binnenkomt (een server van de vorige versie die even meedraait) krijgt haar
     zegel hier in het geheugen; de volgende start schrijft het op. */
  function lees(rij) {
    const s = soort(rij);
    return s === 'goed' ? rij : s === 'oud' ? omhul(rij) : null;
  }

  async function maak(woorden) {
    const { sleutel, merk } = zegelsleutel(), uit = [];
    for (const woord of woorden) {
      const zout = crypto.randomBytes(16);
      uit.push({ ...NU, zout: zout.toString('base64'),
        hash: zegel(sleutel, await scrypt(woord, zout, LENGTE, NU)).toString('base64') });
    }
    return { recept: RECEPT, sleutel: merk, at: new Date().toISOString(), woorden: uit };
  }

  const LOKVINK = { ...NU, zout: crypto.randomBytes(16).toString('base64'), hash: crypto.randomBytes(LENGTE).toString('base64') };

  /* Staat het woord van deze positie tussen de aangeboden woorden? Alle woorden
     worden gewogen, ook na een treffer: wie het goede woord vooraan zet zou
     anders sneller antwoord krijgen, en dat verschil is te meten. */
  async function weeg(rij, positie, woorden) {
    const w = rij ? rij.woorden[positie] : LOKVINK, { sleutel } = zegelsleutel();
    const zout = Buffer.from(w.zout, 'base64'), hoort = Buffer.from(w.hash, 'base64');
    ken(w);
    const langs = [...kosten.values()];
    let raak = false;
    for (const woord of woorden) for (const k of langs)
      if (crypto.timingSafeEqual(zegel(sleutel, await scrypt(woord, zout, LENGTE, k)), hoort)) raak = true;
    return raak;
  }

  /* DE OVERGANG VAN DE OUDE RIJEN: een collectietransactie, synchroon op een
     lokale opslag en een Promise op PostgreSQL, net als de andere stappen voor
     het verkeer. Een tweede ronde vindt niets meer en schrijft dus niets, maar ze
     onthoudt wel welke kosten er voorkomen. Een beschadigde rij blijft liggen en
     telt mee in de melding: om een lid met een kapotte rij hoort het huis niet
     dicht te blijven. `veeg` haalt de oude waarden ook uit de vrije ruimte van het
     opslagbestand (../db/sqlite-checkpoint.js). De reservekopieen die er al zijn,
     dragen ze nog, en dat zegt de melding. */
  function migreer() {
    if (typeof bewerkCollectie !== 'function') throw new Error('sleutelwoorden: de overgang mist de collectietransactie.');
    const uit = bewerkCollectie('sleutelwoorden', kaart => {
      const tel = { omhuld: 0, andereSleutel: 0, stuk: 0 };
      for (const id of Object.keys(kaart)) {
        const s = soort(kaart[id]);
        if (s === 'oud') { kaart[id] = omhul(kaart[id]); tel.omhuld++; }
        if (s === 'oud' || s === 'goed') kaart[id].woorden.forEach(ken);
        else if (s === 'andere-sleutel') tel.andereSleutel++;
        else tel.stuk++;
      }
      return tel;
    });
    return uit && typeof uit.then === 'function' ? uit.then(meld) : meld(uit);
  }
  function meld(tel) {
    const uit = log || require('../log').log;
    if (tel.omhuld) {
      uit.info('[sleutelwoorden] oude rijen onder het zegel gebracht; reservekopieen tot en met deze start dragen de oude waarden nog', { rijen: tel.omhuld });
      if (typeof veeg === 'function' && !veeg())
        uit.warn('[sleutelwoorden] de vrije ruimte van store.db is niet geveegd; de oude waarden kunnen daar nog in staan');
    }
    if (tel.andereSleutel || tel.stuk)
      uit.warn('[sleutelwoorden] rijen die niets meer openen; die leden loggen in met hun wachtwoord en stellen hun woorden opnieuw in',
        { andereSleutel: tel.andereSleutel, beschadigd: tel.stuk });
    return tel;
  }

  return { lees, maak, weeg, migreer, vervallen };
};
module.exports.AANTAL = AANTAL;
