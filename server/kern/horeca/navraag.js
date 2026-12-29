/* WAT EEN RESTAURANT NOG MOET NAVRAGEN NADAT EEN GAST ZIJN GEGEVENS LIET WISSEN.

   Roep dit aan VOOR het wissen; de functie die je terugkrijgt vergelijkt daarna. Ging er iets weg
   bij een gerecht dat nog uit de keuken moet, dan komt er een regel per rekening terug, voor het
   bericht aan de zaak (kern/vergeten/bestellingen.js). Of er nog gekookt moet worden staat op de
   regel en niet op de rekening: een afhaalbestelling is vaak al betaald voordat de keuken begint. */
'use strict';

module.exports = (supplierCode, rek, loopt) => {
  const teDoen = loopt ? Object.values(rek.regels || {}).filter((g) => g && g.stand !== 'uitgegeven') : [];
  const tijd = rek.afhaal || rek.bezorg || {};
  const beeld = () => JSON.stringify([teDoen.map((g) => [g.allergie || null, g.notitie || null]), (teDoen.length && tijd.opmerking) || null]);
  const voor = beeld();
  return () => (beeld() === voor ? [] : [{ supplierCode, status: 'open', datum: tijd.datum || String(rek.at || '').slice(0, 10) || null,
    wat: 'de rekening' + (rek.tafel ? ' van tafel ' + rek.tafel : tijd.code ? ' met afhaalcode ' + tijd.code : ' ' + rek.id) }]);
};
