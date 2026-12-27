/* DE ENE TRANSACTIE VAN DE PR-KLOK (routes/supplier/prplus-klok.js): de posts van De Salon
   en de campagnes van de zaken, samen of niet. Stonden ze in twee keer vast, dan plaatste
   een tweede server -- of dezelfde na een storing -- een post nog eens.

   Via kern.salonZaak krijgt de klok deze ene handeling, over precies deze twee bakken; hoe
   zo'n handeling werkt staat in ../eigenslot.js. */
'use strict';
const BAKKEN = Object.freeze({ campagnes: 'kaart', posts: 'lijst' });

/* De regel in de bel als zo'n post niet geplaatst wordt, alleen voor de managers. Van de klok,
   en van ./vergeten.js als er een naam uit de tekst moest. */
const nietGeplaatst = (c, reden) => ({ icon: 'megafoon', title: 'Een geplande post staat niet op De Salon',
  body: '"' + String(c.titel || c.tekst || '').slice(0, 60) + '": ' + String(reden).replace(/\.$/, '') + '.', alleenVoor: { staffId: null } });

module.exports = Object.assign(({ db, bewerkCollectie }) => require('../eigenslot')({ db, bewerkCollectie, bakken: BAKKEN }), { nietGeplaatst });
