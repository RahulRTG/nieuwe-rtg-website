/* EEN GEMISTE OPROEP WORDT EEN BEWAARDE MELDING. Het belsignaal bestaat alleen zolang de app
   openstaat; wie hem dicht had, wist nooit dat er gebeld was.

   Dat er iemand belt staat op de verbinding zelf (`bel`), niet in het geheugen: ophangen kan
   langs een andere server binnenkomen, en met de verbinding verdwijnt het ook. Alleen wie
   belde, wanneer, en niets over het gesprek.

   GEMIST is: de beller hangt op voor er is opgenomen, of de ander zat in gesprek. Weigeren is
   een antwoord en dus niet gemist. Sluit de beller zijn app zonder op te hangen, dan blijkt
   dat bij het lezen (`gemisteOproepen`), zonder klok op de achtergrond. Belt dezelfde persoon
   binnen tien minuten nog eens, dan komt er geen tweede melding. */
'use strict';
const klok = require('../../lib/klok');
const LANG_MS = 2 * 60000, RUST_MS = 10 * 60000;

module.exports = ({ opslag, save, connectieTussen, codenaamVan }) => {
  function gemistBericht(c, beller) {
    const nu = klok.nu(), eerder = (c.gemist || {})[beller];
    c.bel = null;
    if (eerder && nu - Date.parse(eerder) < RUST_MS) return null;
    c.gemist = Object.assign({}, c.gemist, { [beller]: new Date(nu).toISOString() });
    const naam = codenaamVan(beller);
    return { icon: 'berichten', title: 'Gemiste oproep', body: naam + ' heeft je gebeld.', scope: 'bellen',
      link: '/apps/comm.html?met=' + encodeURIComponent(naam) };
  }

  /* Elk belsignaal komt hierlangs. Geeft { naar, note } als er iemand een oproep miste. */
  function belSpoor(van, naar, kind) {
    const c = connectieTussen(van, naar);
    if (!c || !['ring', 'accept', 'decline', 'busy', 'hangup'].includes(kind)) return null;
    if (kind === 'ring') { c.bel = { van, at: new Date(klok.nu()).toISOString() }; save(); return null; }
    if (!c.bel) return null;
    const beller = c.bel.van;
    // ophangen door de beller, of "in gesprek" van de gebelde; al het andere is een antwoord
    const gemist = (kind === 'hangup' && van === beller) || (kind === 'busy' && van !== beller);
    const note = gemist ? gemistBericht(c, beller) : null;
    c.bel = null;
    save();
    // een gezinsprofiel heeft geen lijst met meldingen; er is daar nog geen scherm voor
    return note && !String(van === beller ? naar : van).startsWith('rtf:') ? { naar: van === beller ? naar : van, note } : null;
  }

  // oproepen aan `mij` die nooit zijn afgemaakt
  function gemisteOproepen(mij) {
    const open = opslag.lijst('connections').filter(c => c.bel && (c.a === mij || c.b === mij) && c.bel.van !== mij
      && klok.nu() - Date.parse(c.bel.at) > LANG_MS);
    if (!open.length) return [];
    const uit = open.map(c => gemistBericht(c, c.bel.van)).filter(Boolean);
    save();
    return uit;
  }
  return { belSpoor, gemisteOproepen };
};
