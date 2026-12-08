/* Ondernemersintake: normaliseren en de bestaande genrepoort raadplegen.
   Geen account-, betaal- of provisioningtoegang; een toegestane aanvraag is
   geen actieve zaak. Onbekende en gesloten genres blijven expliciet geweigerd. */
'use strict';
const register = require('../../seed/genres');
module.exports = ({ kap }) => {
  // Eén normalisatie voor de aanvraagbouwer én zijn inhoudsafdruk.
  function normaliseer(data) {
    if (!data || typeof data !== 'object') return null;
    const naam = kap(data.naam, 60);
    if (!naam) return null;
    return { naam, type: typeof data.type === 'string' ? data.type.trim() : '',
      plaats: kap(data.plaats, 60), behoeften: (Array.isArray(data.behoeften) ? data.behoeften : [])
        .slice(0, 8).map(b => kap(b, 120)).filter(Boolean) };
  }

  /* De behoeften-intake: wat de ondernemer invult (of aan Rahul vertelt)
     komt netjes geklemd op de aanmelding te staan.

     EEN GENRE DAT NIET OPENSTAAT WORDT NIET IETS ANDERS. Deze functie zette
     hier `: 'zzp'` en dat is de stille fallback die het register komt
     opruimen. Nu geeft zij de weigering terug en schrijft zij niets: de
     aanvrager hoort te lezen dat zijn genre nog niet open is, en waarom.

     Geeft { ok: true } terug, of een fout met een code die de aanroeper kan
     doorgeven. Geen bedrijf meegestuurd is geen fout -- niet elke aanmelding
     gaat over een zaak. */
  function zetBedrijf(a, data, opties) {
    const inhoud = normaliseer(data);
    if (!inhoud) return { ok: true, bedrijf: false };
    const { type } = inhoud;
    if (!type) {
      return { status: 400, error: 'In welke branche werkt dit bedrijf?',
        uitleg: 'Zonder branche weten we niet welke tools de zaak nodig heeft. Eerder werd dit stil een zzp-zaak; dat doen we niet meer.' };
    }
    const poort = register.genreToegang(type, opties);
    if (!poort.ok) {
      return { status: poort.reden === 'onbekend' ? 400 : 409,
        error: poort.reden === 'onbekend'
          ? 'Deze branche kennen we niet.'
          : 'De branche "' + ((register.GENRES[type] || {}).label || type) + '" staat nog niet open voor aanvragen.',
        genre: type, stand: poort.reden, uitleg: poort.uitleg };
    }

    a.bedrijf = inhoud;
    if (poort.bewijsNodig) a.bedrijf.bewijsNodig = true;
    return { ok: true, bedrijf: true };
  }

  return { normaliseer, zetBedrijf };
};
