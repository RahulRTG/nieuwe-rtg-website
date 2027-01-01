/* DE DOORGANG VAN HET VERGETEN (AVG art. 17): langs hier komt een vergeetfunctie bij de
   collecties waar iets van het lid in staat.

   Wat er van hem is en wat er van een ander blijft, weet het domein; dat staat in zijn eigen
   vergeetbestand. Hoe je bij de opslag komt hoeft geen dertig bestanden te weten.

   DE LIJST ZEGT WAT EEN WISSING KAN RAKEN. Een naam die er niet op staat is een fout: een
   tikfout gaf anders een lege bak, en dan was er stil niets gewist.

   EEN COLLECTIE DIE ER NIET IS, ONTSTAAT HIER NIET: dan is het antwoord `undefined`.

   VRAAG HEM ELKE KEER OPNIEUW EN BEWAAR HEM NIET. Met PostgreSQL is het de werkkopie van dit
   verzoek (db/verzoekcontext.js); een onthouden verwijzing wijst bij het volgende verzoek
   naar een oude.

   Wie hier een naam bijzet heeft nog niets gewist. test/vergeten-eigen.test.js kijkt daarom
   niet naar deze lijst, maar naar de bestanden die ermee werken. */
'use strict';

const COLLECTIES = new Set([
  'aandacht', 'algPinHerstel', 'assetWachtlijst', 'balieKlachten', 'berichtVlaggen', 'betaalIdem',
  'betaalWaarheid', 'bezichtigingen', 'biedingen', 'boekingen', 'campagnes', 'careBoekingen', 'carriereDelen',
  'carriereLedger', 'charterLocaties', 'codekoppelingen', 'connect', 'connectionBlocks',
  'connectionCommunication', 'connectionProfileMedia', 'groothandelOrders', 'herstel2fa', 'huurLocaties',
  'leren', 'lifestyle', 'locatieDelen', 'modeBezorg', 'muziek', 'muziekBestanden', 'muziekUitgaven', 'notifications',
  'officeAntwoorden', 'officeDocs', 'onboarding', 'orders', 'paskamerVerzoeken', 'payIdem', 'payIdemAfdruk',
  'posts', 'pulse', 'pushSubs', 'pushSubsUser', 'rendezvous', 'reserveringen', 'residentie', 'retailApart',
  'rides', 'rtgid', 'salon', 'serviceZaken', 'sleutelwoorden', 'splitsen', 'stylingVoorstellen',
  'supplierNotifications', 'suppliers', 'synergieKopen', 'thuisBoekingen', 'thuisHuizen', 'thuisReviews',
  'thuisWens', 'tickets', 'vakReviews', 'vastgoedAanbod', 'verkoopDeals', 'contracten', 'vonk', 'webauthn', 'webauthnSpoor',
  'winkelBestellingen', 'zakelijk', 'zorgInzageStil', 'zorgpolis'
]);

module.exports = (db) => function tak(naam) {
  if (!COLLECTIES.has(naam)) {
    throw new Error('vergeten/doorgang: "' + naam + '" staat niet op de lijst van wat een wissing raakt');
  }
  return db.data[naam];
};
module.exports.COLLECTIES = COLLECTIES;
