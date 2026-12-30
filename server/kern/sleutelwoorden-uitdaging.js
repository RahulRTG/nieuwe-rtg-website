/* De INLOG-UITDAGING van de sleutelwoorden (het instellen en het normaliseren
   staan in ./sleutelwoorden.js, het bewaren en wegen in
   ./sleutelwoorden-kluis.js).

   Afgesplitst omdat het een ander onderwerp is dan het bewaren van vier woorden
   -- en omdat het hoofdbestand door de meting van taak 17 over de 9,4 kB van de
   omvangsmeter heen ging. Korter schrijven was de verleiding; opknippen is wat
   de regel vraagt, en dit was de natuurlijke naad.

   Wat hier zit is de kern van de veiligheid:

   - ROTERENDE DEELVERZAMELING. Elke inlog kiest willekeurig drie van de vier
     posities en hun volgorde. Wie meekijkt ziet hooguit drie woorden en nooit
     welke opstelling de volgende keer geldt, dus replay valt dood. De loting
     komt van crypto.randomInt: Math.random is na een reeks uitkomsten vooruit te
     rekenen, en dan weet een meekijker welke opstelling hij moet afwachten.
   - NIETS ONDERWEG BEVESTIGD. Na de eerste twee woorden is het antwoord altijd
     hetzelfde: het derde graag. Hier stond een echo die alleen kwam als beide
     woorden klopten, dus wie gokte wist dat hij er twee had voordat hij het
     derde kende (N24 van de V1-audit).
   - ELKE POGING TELT, EN ZE TELT BIJ DE OPENING. Alleen een misser aan het eind
     telde; wie na de opening afhaakte, gokte gratis. Nu telt de opening zelf, een
     keer per uitdaging, en VOORDAT er gerekend wordt: anders gaat een golf
     tegelijk langs het slot (de les van N39, ./identiteit/lopend.js). Een goede
     opening telt ook. Telde alleen een foute, dan vertelde het slot na vijf keer
     alsnog welke opening goed was. Een geslaagde inlog zet de teller op nul, dus
     een lid dat zich een keer vergist merkt er niets van.
   - DE LOKVINK. Een onbekend account (of een account zonder sleutelwoorden)
     krijgt toch een uitdaging, met hetzelfde rekenwerk, hetzelfde antwoord en
     hetzelfde slot, die aan het eind gewoon faalt. Zo verklapt de poort niet
     welke e-mailadressen bekend zijn. Dat het even zwaar is, is dus geen
     verspilling maar de bedoeling.
   - HET SLOT. Vijf pogingen zonder geslaagde inlog zetten de inlognaam een minuut
     vast, bij deze deur; het wachtwoord blijft werken. Wie dan nog een slotwoord
     te goed heeft van een poging die al telde, mag die afmaken. De uitdaging
     verloopt na drie minuten en na zes beurten.

   Alles komt binnen via de fabriek, zodat dit deel niets zelf hoeft te weten
   over de opslag of de kluis. */
'use strict';

const { accountSleutel } = require('./identiteit/wachtwoordrem');
const { houdRij } = require('../db/terugdraaien');

const PER_KEER = 3;             // per inlog gebruik je er drie van de vier
const UITDAAG_TTL = 3 * 60000;  // een uitdaging leeft drie minuten
const MAX_BEURTEN = 6;          // en hooguit zes beurten
const MAX_OPEN = 500;           // zoveel lopende uitdagingen houden we bij
const TE_VAAK = { status: 429, error: 'Even te vaak geprobeerd; wacht een minuutje en begin opnieuw.' };

function maakUitdaging({ crypto, accounts, herken, teLang, slot }) {
  const uitdagingen = new Map();   // id -> { lid, doel, volgorde, stap, at, n, openOk }

  function kiesDrie() {
    const p = [0, 1, 2, 3];
    for (let i = p.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [p[i], p[j]] = [p[j], p[i]]; }
    return p.slice(0, PER_KEER);
  }

  /* Verlopen uitdagingen weg, en anders de oudste. Zonder deze ronde groeit de
     Map met elke inlogpoging die nooit is afgemaakt -- inclusief die van een
     aanvaller, en dat is dan een geheugenlek met een open deur ervoor. */
  function opruim() {
    if (uitdagingen.size < MAX_OPEN) return;
    const nu = Date.now();
    for (const [id, c] of uitdagingen) if (nu - c.at > UITDAAG_TTL) uitdagingen.delete(id);
    while (uitdagingen.size >= MAX_OPEN) uitdagingen.delete(uitdagingen.keys().next().value);
  }

  /* Begint een uitdaging voor deze inlognaam; geeft altijd een id + de gevraagde
     posities terug. OF het account sleutelwoorden heeft wordt hier nog niet
     opgezocht: deze stap rekent niets, dus elk verschil zou in de duur te zien
     zijn. Dat gebeurt pas bij de opening, waar het in het rekenwerk wegvalt.
     Een naam die niemand kent krijgt een eigen slot onder de vingerafdruk van de
     wachtwoordrem: het slot meldt zijn naam aan het beveiligingsbord, en daar
     hoort geen ingetikt e-mailadres in te staan. */
  function swStart(login) {
    opruim();
    let user = null;
    try { user = accounts.findByLogin(login); } catch (e) { user = null; }
    const naam = accountSleutel(login, null), lid = user ? user.id : null;
    const doel = 'sleutelwoord:' + (user ? lid : 'onbekend:' + naam);
    if (slot.dicht(doel)) return { ...TE_VAAK };
    const id = 'sw' + crypto.randomBytes(9).toString('hex');
    const volgorde = kiesDrie();
    uitdagingen.set(id, { lid, doel, volgorde, stap: 'open', at: Date.now(), n: 0, openOk: false });
    return { id, posA: volgorde[0], posB: volgorde[1] };
  }

  /* Een beurt in de uitdaging. Stap 'open' verwacht de eerste twee woorden in een
     zin; stap 'sluit' het derde. Succes geeft { ok, userId }; met `nogmaals` is er
     niets geteld of gewogen en blijft de stap staan.

     `noteer(deel, lid)` is het inlogspoor (../routes/aanmeldgesprek.js), en dat
     schrijft bij ELKE opening een regel en bij ELK verkeerd slot, nooit alleen als
     de opening fout was. Een regel schrijven duurt op PostgreSQL een kwart seconde
     als het spoor vol is (gemeten op 27 december 2026), en het antwoord wacht
     daarop. Alleen de goede opening schreef niets, en was zo aan een enkel
     antwoord te herkennen. */
  async function swZeg(id, tekst, noteer = () => {}) {
    houdRij(uitdagingen, id);
    const c = uitdagingen.get(id);
    if (!c) return { status: 410, error: 'Deze inlogpoging ken ik niet meer; begin gerust opnieuw.' };
    if (Date.now() - c.at > UITDAAG_TTL) { uitdagingen.delete(id); return { status: 410, error: 'De inlogpoging verliep; begin opnieuw.' }; }
    if (++c.n > MAX_BEURTEN) { uitdagingen.delete(id); return { status: 429, error: 'Te veel heen en weer; begin even opnieuw.' }; }
    if (c.stap === 'weegt') return { status: 409, nogmaals: true, error: 'Een tel, ik luister nog naar je vorige zin.' };
    const lang = teLang(tekst);
    if (lang) return { status: 400, nogmaals: true, error: lang };
    if (c.stap === 'open') {
      if (slot.dicht(c.doel)) { uitdagingen.delete(id); return { ...TE_VAAK }; }
      c.stap = 'weegt';
      slot.fout(c.doel, c.lid == null ? 'de sleutelwoorden van een onbekende inlognaam' : 'de sleutelwoorden van ' + c.lid);
      const a = await herken(c.lid, c.volgorde[0], tekst);
      const b = await herken(c.lid, c.volgorde[1], tekst);
      c.openOk = c.lid != null && a && b;
      c.stap = 'sluit';
      noteer('opening', c.lid);
      return { stap: 'sluit', posSluit: c.volgorde[2] };
    }
    // stap 'sluit': een keer, dus de uitdaging gaat weg voor het rekenen
    uitdagingen.delete(id);
    const derde = await herken(c.lid, c.volgorde[2], tekst);
    if (c.openOk && derde) { slot.goed(c.doel); return { ok: true, userId: c.lid }; }
    noteer('geweigerd', c.lid);   // ook na een foute opening: anders zegt de duur welke goed was
    return { status: 401, error: 'Dat klopte net niet helemaal.' };
  }

  return { swStart, swZeg };
}

module.exports = { maakUitdaging, PER_KEER, UITDAAG_TTL, MAX_BEURTEN };
