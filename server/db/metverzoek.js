/* EEN TUSSENSTAP DIE MET HET VERZOEK MEEGAAT: `bewerkCollectie(vorm, werk, { metVerzoek: true })`.

   Een collectietransactie legt op PostgreSQL midden in een verzoek vast, los van wat het verzoek daarna nog doet. Dat
   is nodig als er intussen geld beweegt of iemand buiten het huis wordt gebeld, en voor een teller die een weigering
   moet overleven. Vaak komt er alleen nog werk van het verzoek zelf achteraan: de afhaalcode is gebruikt, en daarna gaat
   de bestelling op uitgegeven. Ging dat laatste niet door, dan was de code op en de bestelling niet uitgegeven. Van een
   cadeaubon was het bedrag af, terwijl de rekening nog open stond.

   Met `metVerzoek` werkt de stap op de werkkopie van het verzoek, en ligt zij in DEZELFDE vastlegging als de rest: alles
   of niets. Een weigering laat dus niets na, en een botsing ook niet, zodat de server het verzoek zelf opnieuw kan
   beginnen (./herkans.js).

   WAT HET SLOT DEED, DOET HIER DE VERGELIJKING AAN HET EIND. De stap leest eerst bij en ziet wat er nu in de database
   staat. Komt een ander daarna aan dezelfde rij, dan botst het, ook als beide er precies hetzelfde van maakten
   (`strikt`, dubbelBeslist in ../pg/verzoektelling.js): een code die twee balies tegelijk scannen, is een keer gebruikt.

   WAT ER NIET MEE MAG:
   - een claim waarna geld beweegt met een eigen vastlegging. Twee verzoeken zien de code dan allebei vrij, en het geld
     gaat twee keer. Zo'n stap houdt zijn eigen vastlegging, met een sleutel (./vroegestap.js);
   - een teller van foute pogingen: die moet juist na een weigering staan (./blijvend.js).

   EEN NIEUWE RIJ ZET ZELF NIEMAND IN DE WEG. Kijkt de stap eerst of iets er al is (een open uitnodiging, een plafond) en
   zet hij er dan een rij bij, dan zegt `metVerzoek: { plek: rij => ... }` welke plek zo'n rij inneemt. Twee verzoeken die
   tegelijk dezelfde plek nemen, botsen dan ook.

   Buiten een verzoek, in een open stroom en op de andere opslagen verandert er niets: daar legt de stap zelf vast. */
'use strict';

const context = require('./verzoekcontext');
const { versVak } = require('./verzoekwijziging');
const contractVan = require('./collectie-contract');
const { poging } = require('./collectie-afwijzing');

/* Legt het verzoek al vast (een stap die niet werd afgewacht), dan ging wat hier nog bij komt niet meer mee. */
const kan = () => { const ctx = context.huidige(); return !!(ctx && ctx.open && !ctx.stroom && !ctx.legtVast); };

/* Elke laag van de werkkopie, zoals zij nu is. Gooit de bewerker halverwege, dan gaat alles terug op zijn plek. De
   objecten zelf blijven dezelfde: de route houdt er misschien al een rij uit vast. */
function foto(v, lagen = []) {
  if (!v || typeof v !== 'object') return lagen;
  lagen.push([v, Array.isArray(v) ? v.slice() : { ...v }]);
  for (const x of Object.values(v)) foto(x, lagen);
  return lagen;
}
function zetTerug(lagen) {
  for (const [v, was] of lagen) {
    if (Array.isArray(v)) v.splice(0, v.length, ...was);
    else { for (const k of Object.keys(v)) delete v[k]; Object.assign(v, was); }
  }
}

module.exports = ({ ververs, db, vroeg }) => async function metVerzoek(sleutel, werk, opties) {
  const contract = contractVan(sleutel, werk, opties);
  if (contract.isVast && contract.sleutels.some(contract.isVast)) throw new Error('Een vaste collectie kan niet met het verzoek mee.');
  const { plek } = opties.metVerzoek;
  await ververs();
  if (!kan()) return vroeg(sleutel, werk, opties);   // het verzoek was intussen al klaar
  void db.data;   // legt de basis van het verzoek vast, ook als de route nog niets las
  const ctx = context.huidige();
  return poging(beurt => {
    const waarden = Object.create(null);
    const standen = contract.sleutels.map(k => {
      const vak = versVak(ctx, k);
      waarden[k] = vak.bestaat && vak.waarde != null ? vak.waarde : contract.leeg(k);
      contract.controleer(k, waarden[k]);
      return { k, vak, bestond: vak.bestaat, voor: JSON.stringify(waarden[k]), lagen: foto(waarden[k]) };
    });
    let uit;
    try {
      uit = beurt.bewerk(() => (contract.getypeerd
        ? werk(waarden, contract.context(standen.map(s => [s.k, s.bestond]))) : werk(waarden[contract.sleutels[0]])));
      if (uit && typeof uit.then === 'function') throw new Error('De bewerker van een collectietransactie mag niet asynchroon zijn.');
      contract.controleerMap(waarden);
    } catch (e) {
      for (const s of standen) zetTerug(s.lagen);
      beurt.terug(e);
      throw e;
    }
    for (const { k, vak, voor } of standen) {
      if (JSON.stringify(waarden[k]) === voor) continue;   // niets gedaan: dan ligt er ook niets klaar
      Object.assign(vak, { waarde: waarden[k], bestaat: true, strikt: (vak.strikt || []).concat(plek || []) });
      context.noteerSave();
    }
    return uit;
  });
};
module.exports.kan = kan;
