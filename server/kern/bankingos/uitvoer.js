/* BankingOS, de uitvoer: genoeg om elke uitkomst zonder RTG na te rekenen.

   JSON draagt alles: voorwaarden, elke versie, elk bewijsstuk, elk besluit en het journaal.
   CSV is dezelfde berekening per post, om in een rekenblad na te lopen. */
'use strict';
const { csv } = require('../factuur');
const { verifieer } = require('../../lib/keten');
const FORMULE = {
  referentie: 'centen x [ (1 - variabel) x maanden/nulmaanden + variabel x volume/nulvolume ] x (1 + index), afgerond op hele centen',
  netto: 'som(referentie) - som(werkelijk) - som(aftrek)',
  recht: 'naar beneden afgerond: max(0, som van alle vastgestelde nettobedragen) x percentage, tot het afgesproken maximum',
  afrekening: 'recht - eerder gefactureerd; negatief wordt een creditnota'
};
function json(o, beeld) {
  return { vorm: 'rtg-bankingos/1', formule: FORMULE, overeenkomst: JSON.parse(JSON.stringify(o)), stand: beeld, journaalSluit: verifieer(o.journaal).ok === true };
}
function rekenblad(o) {
  const rijen = [['project', 'van', 'tot', 'nulmeting', 'stand', 'regel', 'bewijsstuk', 'referentie_centen', 'werkelijk_centen', 'effect_centen', 'vastgesteld_centen']];
  for (const p of Object.values(o.projecten)) for (const q of p.perioden) {
    const m = q.meting, kop = [p.naam, q.van, q.tot, q.nulmeting, q.geschil ? 'DISPUTED' : m.stand];
    for (const r of m.uitkomst.posten) rijen.push([...kop, r.naam, m.werkelijk.find(w => w.post === r.post).bron, r.referentieCenten, r.werkelijkCenten, r.verschilCenten, '']);
    for (const a of m.aftrek) rijen.push([...kop, a.soort + ': ' + a.omschrijving, a.bron, '', '', -a.centen, '']);
    rijen.push([...kop, 'NETTO', '', m.uitkomst.referentieCenten, m.uitkomst.werkelijkCenten, m.uitkomst.nettoCenten, q.besluit ? q.besluit.centen : '']);
  }
  return csv(rijen);
}
module.exports = { json, rekenblad, FORMULE };
