'use strict';

/* Persoonsinhoud binnen een app: delen, private media en de eigen uitgang.
   Deze diensten delen de actuele winkeltoegang. De uitgevers- en versiekant
   blijft bij de hoofdmotor; bestandsontvangsten blijven bij media-inhoud. */
function koppelAppInhoud({ appstore, winkel, media, antivirus, bewerkCollectie, store }) {
  const toegang = (key, sleutel) => winkel.open(key, sleutel, false);
  appstore.samen = require('./samen').maakSamen(appstore, toegang);
  appstore.appMedia = require('./media-inhoud').maakAppMedia({ kern: appstore, media, antivirus, bewerkCollectie, store, toegang });
  appstore.gegevens = require('./gegevens').maakGegevens(appstore);
}

module.exports = { koppelAppInhoud };
