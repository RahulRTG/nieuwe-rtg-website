/* RTG Eten (kern): DE MELDINGEN VAN EEN BESTELLING, aan de gast en aan de zaak. Wanneer er
   iets te melden valt beslist ./lus.js; hier staat hoe het aankomt en wat de gast bij elke stand leest. */
'use strict';

const STAND = {
  geaccepteerd: ['Bestelling aangenomen', 'De zaak heeft je bestelling aangenomen.'],
  'in-bereiding': ['In de keuken', 'De keuken is met je bestelling begonnen.'],
  klaar: ['Bestelling klaar', 'Je bestelling is klaar.'],
  onderweg: ['Onderweg', 'Je bestelling is onderweg naar je toe.'],
  geleverd: ['Bezorgd', 'Je bestelling is bezorgd. Eet smakelijk.'],
  opgehaald: ['Opgehaald', 'Je bestelling is opgehaald. Eet smakelijk.']
};

module.exports = (kern) => {
  const { findSupplier } = kern;

  /* Een melding mag de handeling nooit laten mislukken: de stand staat er al. */
  async function meldGast(zaakcode, rek, title, body) {
    try {
      const lid = await kern.keyVanCodenaam(rek.gastId);
      if (!lid || !lid.key) return false;
      const s = findSupplier(zaakcode);
      kern.notify(lid.key, { icon: 'horeca', title: (s ? s.name : 'RTG Eten') + ': ' + title, body, scope: 'eten' });
      return true;
    } catch (e) { return false; }
  }
  function meldZaak(zaakcode, title, body) {
    try { kern.notifySupplier(zaakcode, { icon: 'horeca', title, body, scope: 'eten' }); return true; } catch (e) { return false; }
  }
  function standGewijzigd(zaakcode, rek, naar) {
    const sleutel = naar === 'overgedragen' ? (rek.kanaal === 'afhaal' ? 'opgehaald' : null) : naar;
    const t = STAND[sleutel];
    if (!t || rek.gemeldeStand === sleutel) return Promise.resolve(false);
    rek.gemeldeStand = sleutel;
    return meldGast(zaakcode, rek, t[0], sleutel === 'klaar' && rek.kanaal === 'afhaal' ? 'Je bestelling is klaar om op te halen.' : t[1]);
  }
  return { meldGast, meldZaak, standGewijzigd };
};
