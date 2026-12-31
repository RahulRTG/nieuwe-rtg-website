/* RTG Eten (kern): MAG DEZE BESTELLING NOG STOPPEN, en zo niet, waarom niet. Alleen de vraag;
   het stoppen zelf en het geld staan in ./stoppen.js, met de regels die hier gelden in de kop. */
'use strict';

const { OPEN_KANALEN } = require('./orderbeeld-basis');
const rijen = l => (Array.isArray(l) ? l : []);
const gerechten = rek => rijen(rek.regels).filter(r => !r.bezorgkosten);
const keukenBegon = rek => gerechten(rek).some(r => r.stand && r.stand !== 'besteld');
const overHand = b => !b.waarheidId && !(b.bonId && b.bonRef);
const nee = (error, code, meer) => Object.assign({ status: 409, error, code }, meer);

// `ELDERS`: de betaalwijzen die niet hier terug kunnen (../horeca/teruggave.js)
const maakMagStoppen = ELDERS => function magStoppen(rek, door) {
  if (!OPEN_KANALEN.includes(rek.kanaal)) return nee('Dit is geen bestelling van RTG Eten.', 'kanaal');
  if (!['open', 'betaald', 'wacht-akkoord'].includes(rek.status)) return nee('Deze bestelling is al afgesloten.', 'afgesloten');
  if (rek.stopt) return null; // een begonnen stop mag altijd worden afgemaakt
  const f = (rek.fulfillment && rek.fulfillment.status) || null;
  if (door !== 'niet-thuis' && ['overgedragen', 'onderweg', 'geleverd', 'opgehaald', 'niet-thuis', 'retour'].includes(f))
    return nee('Deze bestelling is al uit handen gegeven. Gaat er iets mis, meld of behandel het dan als klacht.', 'al-weg');
  if (['gast', 'bedrijf'].includes(door) && keukenBegon(rek))
    return nee('De keuken is al begonnen. Annuleren kan niet meer; bel de zaak als er iets niet klopt.', 'keuken-begonnen');
  if (door === 'gast' && rijen(rek.betalingen).some(overHand))
    return nee('Je hebt bij de zaak zelf betaald. Vraag de zaak om te annuleren; zij geeft het geld terug.', 'bij-zaak-betaald');
  const elders = rijen(rek.betalingen).find(b => overHand(b) && ELDERS[b.wijze]);
  if (elders) return nee('Deze betaling gaat niet hier terug.', 'elders', { hoe: ELDERS[elders.wijze] });
  return null;
};

module.exports = { keukenBegon, nee, maakMagStoppen };
