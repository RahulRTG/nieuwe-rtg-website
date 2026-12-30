/* HET PERSONEELSBUDGET: een maandbedrag dat de ondernemer zelf kiest, en wat er al op is.

   HET BEDRAG IS EEN KEUZE en komt dus nooit van ons. Zonder bedrag staat er alleen wat er
   gebruikt is, en geen percentage.

   WAT ER OP IS, IS EEN BEREKENING EN GEEN LOONRUN: geklokte uren van deze maand maal het
   uurloon van de zaak, plus werkgeverslasten en vakantiegeld. Dezelfde som als in de
   boekhouding van de zaak (../fiscaal/index.js, personeelskosten); hier wordt niets
   nagerekend. Wie niet klokt, telt niet mee, en dat staat erbij. Zonder een enkel geklokt
   uur is er niets gemeten: dat is iets anders dan nul euro. */
'use strict';

const MAX = 100000000;
const rond = (n) => Math.round(n * 100) / 100;

module.exports = ({ save, zaakVan, personeelskosten }) => {
  function personeelsbudgetZet(o, bedrag, nuMs) {
    const n = bedrag === '' || bedrag === null || typeof bedrag === 'boolean' ? NaN : Number(bedrag);
    if (!Number.isFinite(n) || n < 0 || n > MAX) return { status: 400, error: 'Vul een maandbedrag in, of 0 om het budget weg te halen.' };
    if (n === 0) delete o.personeelsbudget;
    else o.personeelsbudget = { bedrag: rond(n), at: new Date(Number.isFinite(nuMs) ? nuMs : Date.now()).toISOString() };
    save();
    return { ok: true, budget: n === 0 ? null : o.personeelsbudget };
  }

  function personeelsbudget(o) {
    const zaak = zaakVan(o);
    if (!zaak) return null;
    const budget = o.personeelsbudget && Number.isFinite(o.personeelsbudget.bedrag) ? o.personeelsbudget.bedrag : null;
    const k = typeof personeelskosten === 'function' ? personeelskosten(zaak) : null;
    if (!k || !(k.uren > 0)) return { gemeten: false, budget, reden: 'Deze maand zijn nog geen uren geklokt.' };
    if (!k.uurloon) return { gemeten: false, budget, uren: k.uren, reden: 'U koos nog geen uurloon, dus personeelskosten kan ik niet noemen. Er zijn deze maand ' + String(k.uren).replace('.', ',') + ' uren geklokt.' };
    return { gemeten: true, budget, gebruikt: k.totaal, uren: k.uren, uurloon: k.uurloon,
      procent: budget ? Math.round(k.totaal / budget * 1000) / 10 : null,
      over: budget ? rond(budget - k.totaal) : null,
      grondslag: 'Berekend: ' + String(k.uren).replace('.', ',') + ' geklokte uren maal € ' + String(k.uurloon).replace('.', ',') +
        ', plus werkgeverslasten en vakantiegeld. Geen loonadministratie; wie niet klokt, telt niet mee.' +
        (k.uurloonGezet ? '' : ' U koos nog geen uurloon, dus dit rekent met het voorbeeld van Magnaat Test.') };
  }

  return { personeelsbudget, personeelsbudgetZet };
};
