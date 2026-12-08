/* Leesbeelden van de contractbibliotheek. Geen opslagaanmaak, autorisatie of
   statuswijziging. De aanroeper levert de bestaande gedeelde contractklok;
   overzicht en startteller houden hun eigen bestaande selectie. */
'use strict';
module.exports = klok => {
  function lijst(contracten, soort) {
    const rijen = Object.values(contracten || {})
      .filter(c => !soort || c.soort === String(soort))
      .map(c => Object.assign({ id: c.id, titel: c.titel, wederpartij: c.wederpartij, soort: c.soort,
        status: c.status, eindigt: c.eindigt, waardeCenten: c.waardeCenten }, klok(c), require('./contract-tekenen').beeld(c)))
      .sort((a, b) => (a.dagenTotOpzegdag == null ? 99999 : a.dagenTotOpzegdag) - (b.dagenTotOpzegdag == null ? 99999 : b.dagenTotOpzegdag));
    return { ok: true, aantal: rijen.length, contracten: rijen,
      binnenkortOpzeggen: rijen.filter(c => c.dagenTotOpzegdag != null && c.dagenTotOpzegdag >= 0 && c.dagenTotOpzegdag <= 30),
      opzegdagVoorbij: rijen.filter(c => c.status === 'actief' && c.dagenTotOpzegdag != null && c.dagenTotOpzegdag < 0 && c.dagenTotEinde >= 0),
      zonderEinddatum: rijen.filter(c => !c.eindigt).length,
      let: 'Wat verlopen is blijft staan: bij een geschil is juist de oude tekst het bewijs.' };
  }
  function start(contracten) {
    const rijen = Object.values(contracten || {}).map(c => klok(c));
    return { binnenkortOpzeggen: rijen.filter(c => c.dagenTotOpzegdag != null && c.dagenTotOpzegdag >= 0 && c.dagenTotOpzegdag <= 30).length,
      opzegdagVoorbij: rijen.filter(c => c.dagenTotOpzegdag != null && c.dagenTotOpzegdag < 0 && c.dagenTotEinde >= 0).length };
  }
  return { lijst, start };
};
