'use strict';

/* Controle van geregistreerde planningsvelden, nooit van de zaakinhoud. */
module.exports = function rolcontrole(rol) {
  if (rol.error) return rol;
  const plekken = new Map();
  const regels = rol.rol.map(z => {
    const s = z.zitting || {}, controles = [];
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(s.tijd || ''))) controles.push('Ongeldig geregistreerd tijdstip');
    if (!rol.zalen.includes(s.zaal)) controles.push('Zaal niet in het zaalregister');
    if (s.klaargezet !== true) controles.push('Klaarzetten niet bevestigd');
    const sleutel = JSON.stringify([s.zaal, s.tijd]);
    plekken.set(sleutel, (plekken.get(sleutel) || 0) + 1);
    return { ref: z.ref, tijd: s.tijd, zaal: s.zaal, klaargezet: s.klaargezet === true, controles };
  });
  for (const r of regels) if (plekken.get(JSON.stringify([r.zaal, r.tijd])) > 1)
    r.controles.push('Meer dan één registratie op hetzelfde tijdstip in dezelfde zaal');
  const tellingen = { zittingen: regels.length, klaarzettenNietBevestigd: regels.filter(r => !r.klaargezet).length,
    metControlepunt: regels.filter(r => r.controles.length).length };
  return { ok: true, ai: false, handmatig: false, modus: 'regels', bron: 'geregistreerde-zittingsrol-v1',
    opdracht: 'rolcontrole', werkkaart: null, datum: rol.datum, tellingen, regels,
    antwoord: 'Automatische rolcontrole voor ' + rol.datum + ': ' + tellingen.zittingen + ' geplande registraties, ' +
      tellingen.klaarzettenNietBevestigd + ' zonder bevestigd klaarzetten en ' + tellingen.metControlepunt + ' met een controlepunt. ' +
      'Alleen de geregistreerde datum, tijd, zaal en klaarzetstatus zijn gecontroleerd. Zonder zittingsduur kan overlap niet worden vastgesteld; geen controlepunt is geen garantie dat de planning klopt. ' +
      'Geen zaakinhoud, juridische analyse of prioritering. Er is niets gepland of gewijzigd. De griffie controleert de bron en de rechter beslist.' };
};
