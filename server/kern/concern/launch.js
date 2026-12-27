/* De inhoudelijke voorwaarden voor de mogelijkheden van een zaak. De
   blokkade raakt een mogelijkheid; het concernbeeld combineert de uitkomst. */
'use strict';
module.exports = ({ vestigingAlleVanEntiteit, vestigingZaken, findSupplier, capsVan }) => {
  /* ---- LAUNCH BLOCKING ----

     Per capability: mag hij aan? De blokkade zit hier en niet op het bedrijf.
     De regels lezen de zaak zelf, want dat is waar de inhoud staat. */
  const EISEN = [
    { cap: 'orders', label: 'Online bestellen', eis: (s) => (s.menu || []).length > 0,
      wat: 'Er staat geen menu.', doe: 'Voeg gerechten toe voordat u online bestellen aanzet.' },
    { cap: 'bookings', label: 'Reserveren', eis: (s) => (s.rooms || []).length > 0 || (s.settings && s.settings.reservationsOpen !== false),
      wat: 'Er zijn geen kamers of tafels ingericht.', doe: 'Richt de voorraad in.' },
    { cap: 'retail', label: 'Winkel', eis: (s) => (s.collecties || []).length > 0,
      wat: 'Er is geen collectie.', doe: 'Voeg een collectie toe.' },
    { cap: 'rides', label: 'Ritten', eis: (s) => (s.fleet || []).length > 0,
      wat: 'Er staat geen voertuig in de vloot.', doe: 'Voeg een voertuig toe.' }
  ];

  function launch(e) {
    const uit = [];
    for (const v of vestigingAlleVanEntiteit(e.id).filter(x => !x.gesloten)) {
      for (const code of vestigingZaken(v)) {
        const s = findSupplier(code);
        if (!s) continue;
        const caps = capsVan(s);
        for (const eis of EISEN) {
          if (!caps.includes(eis.cap)) continue;
          const ok = !!eis.eis(s);
          uit.push({ vestiging: v.naam, zaak: s.code, capability: eis.cap, label: eis.label,
            ernst: ok ? 'info' : 'blokkerend',
            mag: ok, wat: ok ? null : eis.wat, doe: ok ? null : eis.doe });
        }
      }
    }
    return { capabilities: uit,
      geblokkeerd: uit.filter(x => !x.mag),
      uitleg: 'Een blokkade geldt voor die ene capability en niet voor het bedrijf: de rest kan gewoon live.' };
  }

  return { launch };
};
