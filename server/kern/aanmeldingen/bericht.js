/* WAT DE AANVRAGER HOORT als het kantoor iets met zijn aanmelding doet: het besluit, de
   keuring van zijn bewijsstuk, een verlenging en een zaak die klaarstaat. Tot nu toe
   veranderde alleen de stand, en moest hij zelf gaan kijken.

   Het bericht gaat naar zijn eigen account, bewaard in zijn bel. Wie zonder account
   aanvroeg heeft er geen: het antwoord aan het kantoor zegt dat dan (`bericht: false`),
   zodat een mens hem belt of mailt. De notitie bij een besluit is van het kantoor en
   gaat niet mee. Het bericht komt NA het besluit en kan dat nooit laten mislukken. */
'use strict';
module.exports = ({ vind, PASSEN, meldLid }) => {
  const dag = (iso) => String(iso || '').slice(0, 10).split('-').reverse().join('-');
  function stuur(a, title, tekst) {
    if (!a || a.accountId == null) return false;
    const def = PASSEN[a.pas] || {};
    try { meldLid('user-' + a.accountId, { icon: 'pas', title, body: tekst(def.stem === 'u', def.naam || 'pas') }); return true; }
    catch (e) { console.error('[aanmeldingen] bericht niet bezorgd'); return false; }
  }
  const met = (werk, bericht) => (id, ...rest) => {
    const r = werk(id, ...rest);
    if (!r || r.error || !r.ok) return r;
    const b = bericht(r, vind(id));
    return b == null ? r : Object.assign(r, { bericht: b });
  };
  const besluit = (r, a) => a.status === 'geaccepteerd'
    ? stuur(a, 'Aanmelding geaccepteerd', (u, naam) => (u ? 'Uw' : 'Je') + ' aanmelding voor de ' + naam + ' is geaccepteerd. ' +
      (r.volgende || (u ? 'Bekijk uw afspraak bij Lidmaatschap.' : 'Bekijk je afspraak bij Lidmaatschap.')))
    : stuur(a, 'Aanmelding niet doorgegaan', (u, naam) => (u ? 'Uw' : 'Je') + ' aanmelding voor de ' + naam +
      ' is niet geaccepteerd. ' + (u ? 'Heeft u' : 'Heb je') + ' vragen? Neem contact op met de ledenbalie.');
  const verlengd = (r, a) => stuur(a, 'Lidmaatschap verlengd', (u) => (u ? 'Uw' : 'Je') + ' lidmaatschap is verlengd tot ' +
    dag(r.einde) + '.' + (r.prijsNu ? ' Het maandbedrag wordt ' + r.prijsNu + '.' : '') + ' De termijnen staan bij Lidmaatschap.');
  const zaakKlaar = (r, a) => r.zaak && r.zaak.code ? stuur(a, 'De zaak staat klaar', (u) =>
    (u ? 'Uw' : 'Je') + ' eerste termijn is ontvangen en de zaak staat klaar.') : null;
  const gezien = (r, a) => stuur(a, 'Bewijsstuk gezien', (u) => (u ? 'Uw' : 'Je') + ' bewijsstuk is gezien en afgetekend.');
  const geweigerd = (r, a) => stuur(a, 'Bewijsstuk niet goed', () => r.reden + ' Dien het opnieuw in bij Lidmaatschap.');
  return { met, besluit, verlengd, zaakKlaar, gezien, geweigerd };
};
