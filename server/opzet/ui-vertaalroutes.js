/* Opstarteigenaar: ui-vertaalroutes. Ontvangt uitsluitend de hieronder genoemde
   afhankelijkheden; de aanroep in server.js bewaart de registratievolgorde. */
'use strict';
module.exports = ({ app, talen, i18n, PUBLIC_DIR, DATA_DIR, path }) => {
/* Het UI-woordenboek van een pagina in een keer naar een ACTIEVE wereldtaal:
   zo draait de hele app (elke pagina, elk scherm) in elke taal die de
   boardroom aan laat staan. De route is publiek omdat ook de voordeur vóór
   inloggen in de toesteltaal moet staan. Twee remmen begrenzen modelkosten:
   per IP én installatiebreed. De vertaallaag groepeert de regels bovendien in
   echte batches in plaats van één modelaanroep per knop te doen. */
const uiVertaalPerIp = require('../rem')({ windowMs: 60000, limit: 30 });
const uiVertaalGlobaal = require('../rem')({ windowMs: 60000, limit: 180, key: () => 'alle-ui' });
const uiBronnen = require('../lib/ui-bronnen').maakUiBronnen(PUBLIC_DIR, [path.join(PUBLIC_DIR, '..', 'index.html')]);
/* De vertaalkast: interface-tekst die een herstart overleeft. Dit is de ENIGE
   plek die hem vult, want dit is de enige route waar `uiBronnen` al bewijst dat
   een regel werkelijk uit de code van dit huis komt. Wat een lid typt gaat langs
   /api/vertaal en komt dus nooit op schijf te staan. Zie lib/vertaalkast.js. */
const vertaalkast = require('../lib/vertaalkast').maakVertaalkast({ dir: DATA_DIR });
i18n.setVertaalkast(vertaalkast);
app.post('/api/vertaal/ui', uiVertaalPerIp, uiVertaalGlobaal,
  require('../lib/ui-vertaling')({ talen, i18n, uiBronnen }));
};
