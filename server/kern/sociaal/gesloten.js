/* EEN BEËINDIGD GRATIS ACCOUNT: WAT ER NOG OPEN IS (besluit van de eigenaar, 31 december 2026).
   Twee medewerkers kunnen een gratis account beëindigen (../moderatie-maatregel.js). Dan begint
   er niets nieuws meer, maar wat van het lid is blijft van het lid:

   - zijn rechten: het besluit lezen, bezwaar maken, zijn gegevens ophalen, zijn account wissen;
   - zijn geld: RTG Pay en de bank, opnemen en overmaken, en zijn facturen;
   - wat al loopt: bestellingen, boekingen en reizen zien, betalen, annuleren en terugsturen;
   - hulp, RTG Veilig, zijn zorg, zijn werk en zijn gezin.

   Er wordt niets gewist en er vervalt geen tegoed. De lijst zegt wat OPEN is: een nieuwe route is
   dus dicht tot iemand hem hier bewust bij zet. Een woord aan het eind van een pad (`/mijn`,
   `/annuleer`, `/betaal`) gaat overal over iets wat het lid al heeft. */
'use strict';
const STAM = ['auth', 'account', 'mijn', 'privacy', 'bezwaar', 'service', 'notifications', 'meldingen', 'push', 'state', 'logout',
  'pay', 'bank', 'betaal', 'facturen', 'rekening', 'veiligheid', 'zorgprofiel', 'medicatie', 'metingen', 'rtf', 'overheid', 'vertaal',
  'member/taal', 'member/loonstroken', 'member/loonrun', 'member/berichten', 'member/vluchten/orders', 'member/vluchten/incheck', 'member/vluchten/pass', 'member/sport/tickets',
  'orders', 'bookings', 'order/afhaalcode', 'mall/bestelling', 'mall/bestellingen', 'mode/bezorg/code', 'mode/bezorg/ontvangst', 'commerce/retour', 'gast/bezorg/rekening', 'gast/bezorg/betaling', 'gast/eten/probleem',
  'thuis/bericht', 'thuis/berichten', 'thuis/beslis', 'thuis/host', 'thuis/checkin', 'thuis/checkuit', 'verblijf/deur', 'reisbureau/keten', 'reisbureau/wijzig', 'care/vastleggen'];
const TOCH_DICHT = new Set(['/api/pay/oplaad', '/api/pay/tegoed/koop', '/api/bank/rekening/open', '/api/bank/krediet/aanvraag', '/api/bank/pas/uitgeven', '/api/reisbureau/keten/start']);
const WOORD = new Set(['mijn', 'mine', 'annuleer', 'afzeggen', 'betaal', 'pay', 'intrek', 'intrekken', 'stop', 'weg', 'wis', 'af', 'terug', 'sluit', 'verlaat', 'ontkoppel', 'sos', 'hulp']);

const open = pad => {
  const p = String(pad || '').toLowerCase().replace(/\/+$/, '');
  if (TOCH_DICHT.has(p)) return false;
  return STAM.some(s => p === '/api/' + s || p.startsWith('/api/' + s + '/')) || WOORD.has(p.slice(p.lastIndexOf('/') + 1));
};
const geldt = m => m.soort === 'beeindigen' && !!m.account && !!m.uitgevoerd && m.besluit === 'maatregel';
const TEKST = 'RTG heeft uw account beëindigd. Uw geld, facturen en lopende bestellingen blijven bereikbaar. In uw meldingen staat waarom, en hoe u bezwaar maakt.';
module.exports = { open, geldt, TEKST };
