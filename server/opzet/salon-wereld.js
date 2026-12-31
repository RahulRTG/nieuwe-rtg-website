/* Bouwt de sociale wereld uit haar eigen bronnen. Salon-zichtrechten blijven
   bij Salon; de wereldfeed krijgt alleen de toegestane lezers. De mediahaken
   blijven laat gebonden en de opbouwvolgorde blijft gelijk. */
'use strict';
module.exports = (kern, hulp) => {
  const { db, save, accounts, crypto, schoon, liveCodename, notify, findSupplier,
    media, broadcastSync, anthropic, keyVanCodenaam } = hulp;
// De wauw-laag: stemming, verjaardagsglans en De Terugblik over alle socials
Object.assign(kern, require('../kern/wauw')({ db, save, accounts, socialConnecties: kern.sociaalInzage.socialConnecties }));
// RTG Pulse: het eigen 9+-microblog (chronologisch, zonder verslavende trucs)
Object.assign(kern, require('../kern/pulse')({ db, save, crypto, liveCodename, notify,
  stemmingVan: kern.stemmingVan, jarigVan: kern.jarigVan }));
/* De leeslaag wordt hier samengesteld. De HTTP-router krijgt één wereldfeed,
   geen toegang tot de losse Pulse- en Salon-domeinen. Hun privacyregels blijven
   bij de bron; er wordt geen tweede opslag of selectiebeleid gemaakt. */
const salonZicht = require('../kern/salon/zichtbaarheid')({ db, findSupplier, zijnVrienden: kern.sociaalRelaties.zijnVrienden });
kern.wereldFeed = require('../kern/wereld/feed')({ db, codenaamVan: kern.codenaamVan,
  zijnVrienden: kern.sociaalRelaties.zijnVrienden, salonToegang: salonZicht.magLezen,
  pulseLezen: key => ((kern.pulseFeed(key, 'volgend') || {}).feed || []) }).feed;
const wereldOpslag = require('../kern/wereld/opslag')({ db });
kern.wereldFeed.saloon = require('../kern/wereld/saloon')({ kern, sociaal: kern.wereldFeed,
  voorkeurOpslag: {
    haal: key => (wereldOpslag.peil('saloon') || {})[key],
    schrijf: (key, keuze) => { wereldOpslag.tak('saloon')[key] = keuze; save(); }
  }
});
// De Salon bewaart zijn eigen posts en publicatierechten.
kern.salon = require('../kern/salon')({ db, save, media, liveCodename, codenaamVan: kern.codenaamVan,
  crypto, broadcastSync, spraaktekst: kern.spraaktekst, magLezen: salonZicht.magLezen,
  productenVan: code => kern.mall.zaakProducten(code) });
kern.salonProfiel = require('../kern/salon/profiel')({ db, save, codenaamVan: kern.codenaamVan,
  keyVanCodenaam: kern.keyVanCodenaam, liveCodename, salon: kern.salon });
kern.salonReacties = require('../kern/salon/reacties')({ db, save, liveCodename, codenaamVan: kern.codenaamVan,
  keyVanCodenaam: kern.keyVanCodenaam, zijnVrienden: kern.sociaalRelaties.zijnVrienden, salon: kern.salon, notify,
  meldZaak: (code, n) => { if (kern.notifySupplier) kern.notifySupplier(code, n); } }); // laat gebonden
kern.salon.ai = require('../kern/salon/ai')({ anthropic, salon: kern.salon });
kern.salonInzicht = require('../kern/salon/inzicht')({ db, save, salon: kern.salon });
/* UITLICHTEN is een redactiehandeling en geen vinkje (kern/salon/uitlichten.js).
   De twee haken naar de Media OS zijn LAAT GEBONDEN: die laag wordt pas in
   opzet/mediaos.js samengesteld, en zonder haak licht de redactie gewoon uit --
   er gaat dan alleen geen melding uit. Zelfde patroon als `nieuwWerk`. */
kern.salonUitlichten = require('../kern/salon/uitlichten')({
  db, save, schoon, codenaamVan: kern.codenaamVan,
  nieuwMoment: (id, soort, titel) => (kern.mediaNieuwMoment ? kern.mediaNieuwMoment(id, soort, titel) : null),
  aanwezigZorg: (soort, code, naam) => (kern.aanwezigZorg ? kern.aanwezigZorg(soort, code, naam) : null)
});

};
