/* Harde catalogusgrenzen vóór de voorkeursscore. Geen vrije tekst raden en
   geen voorraad of ontbrekende kosten verzinnen. Budget is in EUR voor het
   hele gezelschap, uitsluitend voor de gepubliceerde catalogusprijs. */
'use strict';
function begrens(lijst, invoer = {}) {
  if (!invoer || typeof invoer !== 'object' || Array.isArray(invoer))
    return { status: 400, error: 'Gebruik geldige reisvoorwaarden.' };
  if (Object.keys(invoer).some(k => !['personen', 'budget'].includes(k)))
    return { status: 400, error: 'Alleen aantal reizigers en catalogusbudget worden hier getoetst.' };
  const personen = invoer.personen === undefined ? 1 : invoer.personen;
  const budget = invoer.budget === undefined ? null : invoer.budget;
  if (!Number.isInteger(personen) || personen < 1 || personen > 20)
    return { status: 400, error: 'Kies 1 tot en met 20 reizigers.' };
  if (budget !== null && (typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0 ||
      budget > 10000000 || Math.abs(budget * 100 - Math.round(budget * 100)) > 0.000001))
    return { status: 400, error: 'Vul een positief budget in euro in, met hoogstens twee decimalen.' };
  const grens = budget === null ? null : Math.round(budget * 100);
  const passend = [], uitgesloten = [];
  for (const reis of lijst) {
    const cent = Math.round(reis.prijs * 100);
    if (typeof reis.prijs !== 'number' || !Number.isFinite(reis.prijs) || cent <= 0 ||
        !Number.isSafeInteger(cent * personen)) {
      uitgesloten.push({ id: reis.id, reden: 'Geen controleerbare positieve catalogusprijs.' });
      continue;
    }
    const totaal = cent * personen;
    if (grens !== null && totaal > grens) {
      uitgesloten.push({ id: reis.id, reden: 'Boven het catalogusbudget.', totaal: totaal / 100 });
      continue;
    }
    passend.push({ reis, totaal: totaal / 100 });
  }
  return { passend, uitgesloten, voorwaarden: { personen, budget, valuta: 'EUR',
    reikwijdte: 'Gepubliceerde prijs maal reizigers; bijkomende kosten en beschikbaarheid zijn niet getoetst.' } };
}
module.exports = { begrens };
