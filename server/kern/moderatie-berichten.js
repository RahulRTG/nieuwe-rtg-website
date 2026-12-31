/* DE BERICHTEN VAN DE SALON EN PULSE, zoals ./moderatie.js ze leest: welke meldingen nog open
   staan, en wat er van een schrijver is weggehaald. Beide bewaren melding en besluit op het
   bericht zelf; dit bestand leest alleen. */
'use strict';

module.exports = ({ salonPosts, pulsePosts }) => {
  /* Welke meldingen staan open: die van NA het laatste besluit. Niet op tijd
     vergeleken (twee meldingen in dezelfde milliseconde als het besluit vielen
     dan weg), maar op wat de beoordelaar toen voor zich had: bij De Salon het
     aantal in de lijst, bij Pulse de melders op sleutel. */
  const salonOpen = p => (Array.isArray(p.meldingen) ? p.meldingen : []).slice((p.moderatie && p.moderatie.gezien) || 0);
  const pulseOpen = p => Object.entries(p.melders || {})
    .filter(([k, m]) => !p.moderatie || !(p.moderatie.gezienKeys || []).includes(k) || String(m.at || '') > String(p.moderatie.at || ''))
    .map(([, m]) => m);

  /* Wat er van een schrijver is weggehaald: De Salon en Pulse bewaren het bericht zelf. */
  const eigenDossiers = () => [].concat(
    salonPosts().filter(p => p.moderatie).map(p => ({ soort: 'salon', naam: 'De Salon', id: p.id, key: p.authorKey || p.key, codenaam: p.author,
      tekst: p.text, d: p.moderatie, scherm: '/apps/salon.html', terug: () => { p.weg = false; return true; }, definitief() {} })),
    pulsePosts().filter(p => p.moderatie).map(p => ({ soort: 'pulse', naam: 'Pulse', id: p.id, key: p.key, codenaam: p.codenaam,
      tekst: p.tekst, d: p.moderatie, scherm: '/apps/pulse.html', terug: () => { p.weg = false; p.verborgen = false; return true; }, definitief() {} })));
  return { salonOpen, pulseOpen, eigenDossiers };
};
