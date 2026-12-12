/* Vertrek en sluiting van Samen-kamers. Gastheeroverdracht trekt de oude
   toegang in; meldingen blijven achter dezelfde collectietransactie. */
'use strict';
module.exports = ({ handel, kamer, lidVan, antwoord, nu, toegang, seinen, actiefVoor, codenaamVan }) => {
  function weg(key, id) {
    return handel(kamers => {
      const k = kamer(kamers, id);
      if (!k || k.gesloten_at) return antwoord({ status: 200, ok: true });
      const lid = lidVan(k, key);
      if (!lid) return antwoord({ status: 200, ok: true });
      k.leden = k.leden.filter(l => l.key !== key);
      if (!k.leden.length) {
        k.gesloten_at = nu();
        toegang.intrekken(k, lid.codenaam, 'laatste lid vertrok');
        return antwoord({ status: 200, ok: true });
      }
      if (k.gastheerKey === key) {
        k.gastheerKey = k.leden[0].key;
        k.gastheer = k.leden[0].codenaam;
        toegang.intrekken(k, lid.codenaam, 'gastheer droeg kamer over');
      }
      k.at = Date.now();
      return antwoord({ status: 200, ok: true },
        seinen(k, 'weg', { codenaam: lid.codenaam }));
    });
  }

  function sluit(key, id) {
    return handel(kamers => {
      const k = actiefVoor(kamers, id, key);
      if (!k) return antwoord({ status: 404, error: 'Deze kamer bestaat niet (meer).' });
      if (k.gastheerKey !== key)
        return antwoord({ status: 403, error: 'Alleen de gastheer sluit de kamer.' });
      k.gesloten_at = nu();
      toegang.intrekken(k, codenaamVan(k, key), 'kamer gesloten');
      return antwoord({ status: 200, ok: true }, seinen(k, 'gesloten', {}, key));
    });
  }

  return { weg, sluit };
};
