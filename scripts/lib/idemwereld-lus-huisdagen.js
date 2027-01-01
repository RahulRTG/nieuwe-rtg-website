/* De dagen van het proefhuis: verjaardagen, het ochtendritme en de gezondheidskaart.
   Zie ./idemhuis.js. */
'use strict';
const { eens, moet, dag } = require('./idemlus');

module.exports = (versSleutel) => {
  const { uit, thuis, als, zet, naam, lees, nieuw } = require('./idemhuis')(versSleutel);

  /* ---- verjaardagen: de jarige ziet niet wie iets claimde ---- */
  const V = 'verjaardag/', JARIG = { dag: 12, maand: 4, jaar: 1955 };
  const opa = c => nieuw(c, 'mij', V + 'persoon', 'naam', JARIG);
  const wens = async c => nieuw(c, 'mij', V + 'wens', 'tekst', { voorId: await opa(c) });
  zet(V + 'persoon', c => als(c, 'mij', { naam: naam('Opa'), ...JARIG }));
  zet(V + 'persoon/verwijder', async c => als(c, 'mij', { persoonId: await opa(c) }));
  zet(V + 'wens', async c => als(c, 'mij', { voorId: await opa(c), tekst: 'Een nieuwe hengel' }));
  zet(V + 'wens/claim', async c => als(c, 'ouder2', { wensId: await wens(c) }));
  zet(V + 'wens/verwijder', async c => als(c, 'mij', { wensId: await wens(c) }));
  zet(V + 'potje/doel', async c => als(c, 'mij', { persoonId: await opa(c), doel: 100 }));
  zet(V + 'potje/bijdrage', async (c) => {
    const persoonId = await opa(c);
    await thuis(c, V + 'potje/doel', await als(c, 'mij', { persoonId, doel: 100 }));
    return als(c, 'mij', { persoonId, bedrag: 30 });
  });

  /* ---- ochtendritme: twintig stappen is het maximum, dus een vaste stap ---- */
  const stap = async (c, tekst) => { await thuis(c, 'ochtend/stap', await als(c, 'kind', { tekst })); return lees(c, 'kind', 'ochtend', tekst); };
  zet('ochtend/vink', async c => als(c, 'kind', { stapId: await stap(c, 'Tanden poetsen'), aan: true }));
  zet('ochtend/stap/verwijder', async c => als(c, 'kind', { stapId: await stap(c, naam('Stap')) }));

  /* ---- gezondheid: pas na een uitdrukkelijk ja (art. 9 AVG) ---- */
  const Z = 'gezondheid/';
  const metJa = c => eens(c.w, 'proefhuis-gezondheid', async () => { await thuis(c, 'toestemming/gezondheid', await als(c, 'mij', { aan: true })); return true; });
  const kaart = (pad, veld, lijf) => async (c) => { await metJa(c); return nieuw(c, 'mij', Z + pad, veld, lijf, 'gezondheid'); };
  const pil = kaart('medicijn', 'naam', { dosis: '1 per dag' }), dokter = kaart('afspraak', 'wat', { datum: dag(9), waar: 'de praktijk' });
  zet(Z + 'medicijn/gegeven', async c => als(c, 'mij', { medId: await pil(c), gegeven: true }));
  zet(Z + 'afspraak', async c => { await metJa(c); return als(c, 'mij', { wat: 'Controle', datum: dag(9) }); });
  zet(Z + 'afspraak/verwijder', async c => als(c, 'mij', { afspraakId: await dokter(c) }));
  zet(Z + 'meting', async c => { await metJa(c); return als(c, 'mij', { gewicht: 78, lengte: 181 }); });
  zet(Z + 'meting/verwijder', async (c) => {
    await metJa(c);
    const gewicht = 60 + (Date.now() % 300) / 10;
    await thuis(c, Z + 'meting', await als(c, 'mij', { gewicht, lengte: 181 }));
    return als(c, 'mij', { metingId: await lees(c, 'mij', 'gezondheid', gewicht) });
  });
  return uit;
};
