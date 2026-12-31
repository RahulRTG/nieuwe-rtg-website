/* KOPEN IN DE MALL, ZAKELIJK INKOPEN EN VERBLIJF: de routes die een halve lus rond maken.
   Geen ervan bewaart een antwoord: de stand van de rij zelf vangt de tweede tik op. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/mall/bestelling/annuleer': stand('een bestelling die al is geannuleerd geeft herhaald; de voorraad komt een keer terug'),
  'POST /api/supplier/boerderij/bestellingen': { leest: true },
  'POST /api/supplier/boerderij/bestelling': stand('de stap leest eerst de stand van de bestelling; een tweede tik verandert niets'),
  'POST /api/office/mall/bestellingen': { leest: true },
  'POST /api/office/mall/bestelling': stand('de stap leest eerst de stand van de bestelling; een tweede tik verandert niets'),
  'POST /api/commerce/retour/bestellingen': { leest: true },
  'POST /api/office/mall/retour': stand('de stap leest eerst de stand van het retour; voorraad en creditnota een keer'),
  'POST /api/supplier/verblijf/annuleer': stand('een verblijf dat al is geannuleerd geeft dezelfde stand terug, zonder tweede melding'),
  'POST /api/thuis/host/annuleer': stand('een boeking die al is geannuleerd geeft dezelfde stand terug, zonder tweede melding'),
  'POST /api/thuis/host/rondaf': stand('een verblijf dat al is afgerond verandert niet nog eens'),
  'POST /api/supplier/thuis/annuleer': stand('een boeking die al is geannuleerd geeft dezelfde stand terug, zonder tweede melding'),
  'POST /api/supplier/thuis/rondaf': stand('een verblijf dat al is afgerond verandert niet nog eens'),
  'POST /api/supplier/inkoop/keur': stand('over een levering wordt een keer gekeurd; daarna herhaald'),
  'POST /api/supplier/inkoop/grens': stand('de grens is een waarde: twee keer dezelfde zetten geeft dezelfde grens'),
  'POST /api/supplier/inkoop/akkoord': stand('over een bestelling wordt een keer besloten; daarna herhaald of 409'),
  'POST /api/supplier/groothandel/keuring': stand('er is een antwoord per afkeuring; hetzelfde antwoord geeft herhaald, een ander 409'),
  'POST /api/supplier/handel/afkeuren': stand('over een levering wordt een keer gekeurd; daarna herhaald'),
  'POST /api/supplier/handel/erkennen': stand('er is een antwoord per afkeuring; de creditnota ontstaat een keer'),
  'POST /api/supplier/handel/betwisten': stand('er is een antwoord per afkeuring; daarna herhaald')
};
module.exports = { SLEUTELS };
