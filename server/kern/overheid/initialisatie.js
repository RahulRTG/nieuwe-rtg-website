/* Initialisatie van overheidscollecties en uitsluitend in demostand
   de fictieve instelling en voorbeeldverkiezing. */
'use strict';
module.exports = ({ db, save, demoAan, id, nu, jaar }) => {
  function seed() {
    if (!Array.isArray(db.data.suppliers)) return;
    require('../../seed/genres').zetGenre(db, 'rijk');
    for (const k of ['rijkBerichten', 'rijkAanslagen', 'rijkToeslagen', 'rijkVoertuigen', 'rijkRijbewijzen',
      'rijkKvk', 'rijkUitkeringen', 'rijkBezwaren', 'rijkStemmen', 'rijkBekend',
      'rijkSubsidies', 'waterAanslagen', 'waterMeldingen', 'rijkZaken'])
      if (!Array.isArray(db.data[k])) db.data[k] = [];
    if (db.data._overheidSeed) return;
    db.data._overheidSeed = true;
    // verzonnen instelling: alleen in demostand aanmaken (kern/demostand.js)
    if (!demoAan()) return;
    if (!db.data.suppliers.find(s => s.code === 'RIJK')) {
      db.data.suppliers.push({
        code: 'RIJK', name: 'Rijksoverheid', type: 'rijk', city: 'Den Haag',
        // geseed: opruimbaar op een database die ooit mét demo begon (kern/demostand.js)
        geseed: true,
        loc: { lat: 52.080, lng: 4.313, label: 'Rijksoverheid' }, rate: 0, menu: [], photos: [], rijk: {}
      });
    }
    // een lopend referendum zodat "stemmen" meteen werkt
    if (!db.data.rijkVerkiezing) {
      db.data.rijkVerkiezing = {
        id: id(), titel: 'Raadgevend referendum: een extra snelle veerverbinding naar het vasteland?',
        toelichting: 'Het rijk overweegt mee te investeren in een snellere veerdienst. Wat vind jij?',
        opties: [
          { id: 'voor', label: 'Voor', stemmen: 0 },
          { id: 'tegen', label: 'Tegen', stemmen: 0 },
          { id: 'blanco', label: 'Blanco', stemmen: 0 }
        ], open: true, geopend: nu(), gesloten: null
      };
    }
    db.data.rijkBekend.unshift(
      { id: id(), titel: 'Kennisgeving: peiljaar ' + jaar() + ' vastgesteld', tekst: 'De tarieven inkomstenbelasting en toeslagen voor ' + jaar() + ' zijn bekend. Doe tijdig aangifte via MijnOverheid.', soort: 'belasting', at: nu() },
      { id: id(), titel: 'Digitale identiteit', tekst: 'Inloggen bij de overheid gaat voortaan met je RTG-account en passkey. Je gegevens blijven in de beveiligde kluis.', soort: 'algemeen', at: nu() }
    );
    save();
  }
  return { seed };
};
