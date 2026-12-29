/* Een lijstpositie is alleen dezelfde taak zolang de gelezen revisie klopt.
   De bestaande opslagbundel beslist; toegang en record worden daarin herlezen.
   Oude API-clients zonder revisie blijven compatibel, zonder conflictgarantie. */
'use strict';
module.exports = ({ vind, vastleggen, nu }) => async function vink(key, id, index, af, revisie) {
  // null, false en lege tekst mogen niet ongemerkt de eerste taak betekenen.
  const i = (typeof index === 'number' || (typeof index === 'string' && index.trim() !== '')) ? Number(index) : NaN;
  if (!Number.isInteger(i) || i < 0) return { status: 400, error: 'Welk punt bedoelt u?' };
  let geweigerd, antwoord;
  const mis = await vastleggen(() => {
    const { n } = vind(key, id);
    if (!n) { geweigerd = { status: 404, error: 'Lijst niet gevonden.' }; return; }
    if (revisie !== undefined && (!Number.isSafeInteger(revisie) || revisie < 0 || revisie !== (n.revisie || 0))) {
      geweigerd = { status: 409, error: 'Deze lijst is elders gewijzigd. Open de actuele lijst en controleer de taak opnieuw.' }; return;
    }
    const item = (n.items || [])[i];
    if (!item) { geweigerd = { status: 404, error: 'Dit punt staat niet (meer) op de lijst.' }; return; }
    item.af = af !== false; n.revisie = (n.revisie || 0) + 1; n.gewijzigd = nu();
    antwoord = { status: 200, ok: true, revisie: n.revisie };
  });
  return geweigerd || mis || antwoord;
};
