/* PODIUM, THEATER, GROEPEN EN VRIENDEN: de schrijfroutes die een halve lus rond maken.
   De stand op de rij zelf weigert of herkent de tweede keer; er wordt geen antwoord bewaard. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/podium/nodig/af': stand('wie niet meer is uitgenodigd krijgt 404; er gaat geen tweede bericht uit'),
  'POST /api/podium/evenement/zet': stand('zet hetzelfde evenement op dezelfde waarden; zijn er kaartjes verkocht, dan 409'),
  'POST /api/podium/evenement/af': stand('elke verkoop draagt een eigen betaalsleutel voor zijn teruggave; is alles terug, dan 409'),
  'POST /api/podium/kaartje/terug': stand('de betaalsleutel hangt aan het kaartje; een kaartje dat terug is geeft 409'),
  'POST /api/supplier/salon/weg': stand('een post die al weg is geeft 404; er gaat geen tweede bericht uit'),
  'POST /api/genootschap/weiger': stand('zonder open uitnodiging is het 404; de beheerders horen het een keer'),
  'POST /api/comm/verlaat': stand('wie er niet meer in zit krijgt een fout; er verandert niets'),
  'POST /api/member/connect/beeindig': stand('wie niet meer verbonden is krijgt 404; er gaat geen bericht uit'),
  'POST /api/zakelijk/kans/sluit': stand('een gesloten kans is 409; wie wachtte hoort het een keer')
};
module.exports = { SLEUTELS };
