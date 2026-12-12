/* Een afgewerkte conceptbrief uit expliciet opgegeven feiten. Geen verzonnen
   toezeggingen, datum, ontvanger of afzender; geen opslag naast Office. */
'use strict';
function bouwBrief(invoer) {
  if (!invoer || typeof invoer !== 'object' || Array.isArray(invoer))
    return { status: 400, error: 'Vul de briefgegevens in.' };
  const grenzen = { ontvanger: 120, onderwerp: 160, feiten: 2500, vervolg: 500, afzender: 120 };
  if (Object.keys(invoer).some(k => !Object.hasOwn(grenzen, k)))
    return { status: 400, error: 'Onbekend briefveld.' };
  const v = {};
  for (const [k, max] of Object.entries(grenzen)) {
    if (typeof invoer[k] !== 'string' || !invoer[k].trim() || invoer[k].length > max ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(invoer[k]))
      return { status: 400, error: 'Vul ' + k + ' in (maximaal ' + max + ' tekens).' };
    if (k !== 'feiten' && /[\r\n]/.test(invoer[k]))
      return { status: 400, error: 'Gebruik één regel voor ' + k + '.' };
    v[k] = invoer[k].trim();
  }
  return { status: 200, opdracht: 'brief', stand: 'lokaal', ai: false,
    bron: 'office-briefregels-v1', concept: true,
    voorstel: 'Betreft: ' + v.onderwerp + '\n\nBeste ' + v.ontvanger + ',\n\n' +
      v.feiten + '\n\n' + v.vervolg + '\n\nMet vriendelijke groet,\n' + v.afzender,
    onderbouwing: { velden: Object.keys(grenzen), feitenGecontroleerd: false,
      toelichting: 'Uw feiten zijn letterlijk overgenomen, niet onafhankelijk gecontroleerd. De brief is niet verzonden.' } };
}
module.exports = { bouwBrief };
