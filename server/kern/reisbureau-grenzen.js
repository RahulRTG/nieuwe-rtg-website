/* Harde catalogusgrenzen vóór de voorkeursscore. Geen vrije tekst raden en
   geen voorraad of ontbrekende kosten verzinnen. Budget is in EUR voor het
   hele gezelschap, uitsluitend voor de gepubliceerde catalogusprijs. */
'use strict';
function begrens(lijst, invoer = {}) {
  if (!invoer || typeof invoer !== 'object' || Array.isArray(invoer))
    return { status: 400, error: 'Gebruik geldige reisvoorwaarden.' };
  if (Object.keys(invoer).some(k => !['personen', 'budget', 'bestemming'].includes(k)))
    return { status: 400, error: 'Alleen bestemming, aantal reizigers en catalogusbudget worden hier getoetst.' };
  const personen = invoer.personen === undefined ? 1 : invoer.personen;
  const budget = invoer.budget === undefined ? null : invoer.budget;
  if (invoer.bestemming !== undefined && (typeof invoer.bestemming !== 'string' ||
      !invoer.bestemming.trim() || invoer.bestemming.length > 60 || /[<>\x00-\x1f\x7f]/.test(invoer.bestemming)))
    return { status: 400, error: 'Vul een bestemming in van hoogstens 60 tekens.' };
  const bestemming = invoer.bestemming === undefined ? null : invoer.bestemming.trim().normalize('NFC');
  const vergelijk = waarde => String(waarde || '').trim().normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
  if (!Number.isInteger(personen) || personen < 1 || personen > 20)
    return { status: 400, error: 'Kies 1 tot en met 20 reizigers.' };
  if (budget !== null && (typeof budget !== 'number' || !Number.isFinite(budget) || budget <= 0 ||
      budget > 10000000 || Math.abs(budget * 100 - Math.round(budget * 100)) > 0.000001))
    return { status: 400, error: 'Vul een positief budget in euro in, met hoogstens twee decimalen.' };
  const grens = budget === null ? null : Math.round(budget * 100);
  const passend = [], uitgesloten = [];
  for (const reis of lijst) {
    // Alleen de bestemmingsbron telt: een naam in titel of beschrijving is
    // geen bewijs dat de reis daarheen gaat. Geen stadsaliassen raden.
    if (bestemming !== null && vergelijk(reis.bestemming) !== vergelijk(bestemming)) {
      uitgesloten.push({ id: reis.id, reden: 'Niet de opgegeven bestemming.' });
      continue;
    }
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
  return { passend, uitgesloten, voorwaarden: { personen, budget, bestemming, valuta: 'EUR',
    reikwijdte: 'Gepubliceerde prijs maal reizigers; bijkomende kosten en beschikbaarheid zijn niet getoetst.' } };
}
module.exports = { begrens };
