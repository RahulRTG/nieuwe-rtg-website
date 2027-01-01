/* De verblijf-laag (toren hotel): van kamercatalogus naar echte verblijven.

   Een verblijf heeft een aankomst- en vertrekdatum, een kamer en een prijs
   (nachten maal kamerprijs) en loopt de keten aangevraagd -> bevestigd ->
   ingecheckt -> uitgecheckt (of geweigerd, geannuleerd, no-show; zie ./verblijf/afzeggen.js). De regels:

   - OVERLAP: een kamer kan maar een gast tegelijk hebben; een aanvraag die
     overlapt met een bevestigd of ingecheckt verblijf op dezelfde kamer
     ketst af met de eerstvolgende vrije datum erbij.
   - CHECK-IN: de kamer gaat op "bezet" voor housekeeping en de logies gaan
     automatisch als kamerlast op de rekening (posSale, method 'kamer').
     Daarmee int de bestaande kassa-check-out ALLES in een keer: logies,
     minibar en roomservice, via RTG Pay of contant.
   - CHECK-OUT (verblijf): sluit het verblijf en zet de kamer op "vuil";
     het geld loopt via de kassa (pos/checkout), niet hier.
   - RECEPTIE: het bord van vandaag: aanvragen, aankomsten, vertrekken,
     wie er in huis is en de bezetting. */

const hoogstens = require('../db/hoogstens');

module.exports = ({ db, save, crypto, schoon, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer }) => {
  const id = () => crypto.randomBytes(4).toString('hex');
  const nu = () => require('../lib/klok').datum().toISOString();
  // de kalenderdag van de zaak (zonder zaak: het huis), niet die van de UTC-container
  const vandaag = (s) => require('./tijdzone').datumIn(null, require('./tijdzone').zaakZoneOfHuis(s));
  const isDatum = x => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ''));
  const eigen = require('./eigencollectie')({ db, domein: 'kern/verblijf', bezit: { verblijven: 'lijst' } });
  /* Opzoeken maakt niets aan; alleen boeken legt de lijst aan (eigencollectie.js). */
  const lijst = () => eigen.kijk('verblijven'), bak = () => eigen.bak('verblijven');
  const nachtenTussen = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);

  const ACTIEF = ['aangevraagd', 'bevestigd', 'ingecheckt'];
  const inKamer = (supplierCode, roomId, aankomst, vertrek, negeerId) => v =>
    v.supplierCode === supplierCode && v.roomId === roomId && v.id !== negeerId &&
    ['bevestigd', 'ingecheckt'].includes(v.status) && v.aankomst < vertrek && aankomst < v.vertrek;
  const overlapt = (...waar) => lijst().find(inKamer(...waar));
  /* Bevestigen twee mensen aan de balie tegelijk, dan krijgt een van beide gasten de kamer (../db/hoogstens.js). */
  const houdKamer = v => hoogstens('verblijven', inKamer(v.supplierCode, v.roomId, v.aankomst, v.vertrek, v.vervangt), 1);

  /* De gast- en receptielaag draaien als submodules op een gedeelde
     context, een keer opgebouwd bij het opstarten. */
  const ctx = { db, save, crypto, schoon, findSupplier, notify, notifySupplier, sseToSupplier, sseToCustomer,
    id, nu, vandaag, isDatum, lijst, bak, nachtenTussen, ACTIEF, overlapt, houdKamer };
  /* Een kamer op rekening van een bedrijf (./verblijf/zakelijk.js). */
  const zakelijk = require('./verblijf/zakelijk')(ctx);
  ctx.zakelijk = zakelijk;
  const { boek, mijnVerblijven, annuleer } = require('./verblijf/gast')(ctx);
  ctx.annuleer = annuleer;
  /* Verschuift de reis, dan zoekt RTG zelf een andere kamer (./verblijf/vervang). */
  const { verblijfHerstel, verblijfVrij, naBesluit, naIncheck } = require('./verblijf/vervang')(ctx, { boek, annuleer });
  Object.assign(ctx, { naBesluit, naIncheck });
  const { beslis: besluit, checkIn, checkOut, noShow, gastDeur, kamerplanning, receptie } = require('./verblijf/receptie')(ctx);
  // het hotel zegt af, een no-show, en de aanvraag waar niemand op reageert
  const { huisAnnuleert, metNoShow, verloopVerblijven } = require('./verblijf/afzeggen')(ctx, { noShow });
  const beslis = (supplier, vid, actie, reden) => (actie === 'annuleer' ? huisAnnuleert(supplier, vid, reden) : besluit(supplier, vid, actie));

  /* Vergeten (./vergeten/bestellingen.js): de persoon eruit, het verblijf blijft bij het
     huis. Geeft terug bij welke kamers er een zorgprofiel of notitie stond. */
  function verblijfVergeet(key) {
    return (key ? lijst().filter(x => x.customerKey === key) : []).map(v => {
      const stond = !!(v.zorg || v.notitie);
      v.customerKey = null; v.codenaam = '(verwijderd)'; v.notitie = ''; delete v.zorg; zakelijk.vergeet(v);
      return { supplierCode: v.supplierCode, ref: v.ref, aankomst: v.aankomst, vertrek: v.vertrek, status: v.status, stond };
    });
  }

  return { verblijfVergeet, verblijfLijst: lijst, verblijfHerstel, verblijfVrij, verblijfBoek: (sess, codenaam, body) => boek(sess, codenaam, body), mijnVerblijven, verblijfAnnuleer: annuleer, verblijfBeslis: beslis, verblijfCheckin: checkIn, verblijfCheckout: (s, vid, balie) => zakelijk.uitchecken(s, vid, checkOut, balie), verblijfZakelijk: zakelijk.koppel, verblijfNoShow: metNoShow, verblijfVerloop: verloopVerblijven, receptie, kamerplanning, gastDeur };
};
