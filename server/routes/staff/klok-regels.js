/* Staff (deelmodule): DE REGELS BIJ EEN VERGETEN UITKLOKTIJD, los van de deuren
   (./klok-herstel.js) zodat voorstel, oordeel en correctie dezelfde grens houden.

   EIGEN UREN. Een manager stelt zijn eigen uren niet vast; dat doet een andere manager.
   Is hij de enige, dan mag het wel en draagt de regel `eigen`. Zijn loonrun wordt dan al
   door een ander getekend (kern/payroll/vervangtekenaar.js), en die leest het daar als
   bevinding (kern/payroll/uren.js). */
'use strict';
const klok = require('../../lib/klok');

const DAG = 86400000;
const MAAND = 31 * DAG;

module.exports = ({ accounts, dienst, payrollOS }) => {
  /* Een eindtijd bij een begin: na het begin, hooguit een etmaal, niet in de toekomst, en binnen 31 dagen.
     Die termijn telt tot de dag dat de medewerker zijn eindtijd doorgaf. Een dienst met een `keur` is
     dus op tijd gemeld: wijst de manager hem pas na dag 31 af, dan kunnen de medewerker en de manager
     hem nog steeds herstellen. Anders kreeg iemand uren niet betaald omdat een ander te laat keek. */
  function eindFout(inn, uit, dienstregel) {
    if (isNaN(inn) || isNaN(uit) || uit <= inn) return 'Geef een geldige begin- en eindtijd.';
    if (uit.getTime() > klok.nu()) return 'De eindtijd ligt nog in de toekomst.';
    if (uit - inn > DAG) return 'Een correctie beslaat hooguit een etmaal.';
    if (inn.getTime() > klok.nu() || (klok.nu() - inn.getTime() > MAAND && !(dienstregel && dienstregel.keur))) return 'Een correctie kan alleen binnen de afgelopen 31 dagen.';
    return null;
  }
  /* Twee diensten over elkaar tellen in de loonrun geen van beide; dezelfde
     correctie een tweede keer insturen (een dubbele klik) loopt hier ook op vast. */
  const overlapt = (code, staffId, inn, uit, behalve) => dienst.klok(code).some(e => e && e.id !== behalve &&
    String(e.staffId) === String(staffId) && e.out && new Date(e.in) < uit && new Date(e.out) > inn);
  /* Is de maand al uitbetaald, dan verandert deze boeking de strook niet vanzelf. */
  function maandLet(code, inn) {
    const periode = inn.toISOString().slice(0, 7);
    const dicht = payrollOS && payrollOS.run && payrollOS.run.lijst(code).some(r => r.periode === periode && r.stand === 'definitief');
    return dicht ? 'De loonrun van ' + periode + ' is al definitief. Vraag het loonkantoor om een correctierun.' : null;
  }
  /* Niemand stelt zijn eigen uren vast zolang er een andere manager is. */
  const eigen = (req, staffId) => req.actor.staffId != null && String(staffId) === String(req.actor.staffId);
  const eigenNee = (req, staffId) => eigen(req, staffId) && accounts.listStaff(req.supplier.code)
    .some(m => m.role === 'manager' && String(m.id) !== String(staffId));
  const EIGEN = 'Uw eigen uren kijkt een andere manager na.';
  return { EIGEN, eindFout, overlapt, maandLet, eigen, eigenNee };
};
module.exports.MAAND = MAAND;
