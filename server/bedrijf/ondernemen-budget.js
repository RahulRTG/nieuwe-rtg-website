'use strict';
const crypto = require('node:crypto'), V = require('./praktijk-vorm');
// Een projectbudget blijft op het project. Dit is een lezer, geen kostenboek.
module.exports = (p, g) => {
  const kostenBron = crypto.createHash('sha256').update(JSON.stringify({ leveranciers: g.leveranciers,
    uitgaven: g.uitgaven, gedekt: g.gedekteLeveranciers })).digest('hex');
  const eur = g.valuta === 'EUR' && g.decimalen === 2;
  const som = rows => rows.reduce((n, r) => n + r.bedragMinor, 0);
  const uitgaven = g.uitgaven.filter(u => u.bedragMinor !== null);
  const verplicht = g.leveranciers.filter(l => l.vast && l.bedragMinor !== null && !g.gedekteLeveranciers.includes(l.id));
  const onduidelijk = g.onbekend.some(o => o.soort !== 'kostendekking');
  const verwachting = p.budgetVerwachting || null;
  const actueel = !!verwachting && verwachting.kostenBron === kostenBron;
  const basis = g.bekendeKostenMinor;
  const totaal = actueel && basis !== null && !onduidelijk ? basis + verwachting.resterendMinor : null;
  const budget = eur && V.prijs(p.budgetCenten) && (p.budgetHistorie?.length || p.budgetCenten > 0) ? p.budgetCenten : null;
  return { kostenBron, bedragMinor: budget, valuta: 'EUR', ondersteund: eur,
    goedgekeurdeUitgavenMinor: som(uitgaven.filter(u => u.stand !== 'wacht op goedkeuring')),
    wachtendeUitgavenMinor: som(uitgaven.filter(u => u.stand === 'wacht op goedkeuring')),
    ongedekteVerplichtingenMinor: som(verplicht), bekendeBasisMinor: basis,
    verwachting, verwachtingActueel: actueel, totaalVerwachtMinor: totaal,
    ruimteMinor: budget !== null && totaal !== null ? budget - totaal : null,
    historie: p.budgetHistorie || [],
    let: 'Geregistreerde uitgaven, inclusief wachtende goedkeuringen, en nog niet gedekte leveranciersafspraken. Geen volledige werkelijke kostprijs. De aanvullende verwachting komt van u; gewijzigde kosten vragen herbeoordeling.' };
};
