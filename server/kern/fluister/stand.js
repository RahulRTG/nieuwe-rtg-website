/* Alleen-lezen samenvatting voor het persoonlijke antwoord van Rahul. */
'use strict';
module.exports = ({ bronnenVoor, ordersVanKlant }) => {
  // de actuele stand van dit lid, kort: dat maakt de antwoorden persoonlijk
  function standVan(key) {
    const delen = [];
    const orders = ordersVanKlant(key).filter(o => !['geserveerd', 'geweigerd', 'terugbetaald', 'retour', 'bezorgd', 'opgehaald'].includes(o.status));
    if (orders.length) delen.push(orders.length + ' lopende bestelling(en)');
    const bron = bronnenVoor(key);
    const res = bron.res.filter(r => ['aangevraagd', 'bevestigd'].includes(r.status));
    if (res.length) delen.push('eerstvolgende reservering ' + res[0].datum + ' ' + res[0].tijd + ' bij ' + res[0].supplierName);
    const vb = bron.vb.filter(v => ['bevestigd', 'ingecheckt'].includes(v.status));
    if (vb.length) delen.push('verblijf: ' + vb[0].roomName + ' (' + vb[0].status + ')');
    const tickets = bron.tickets.filter(t => t.status === 'actief');
    if (tickets.length) delen.push(tickets.length + ' Shared Asset-ticket(s)');
    return delen;
  }
  return standVan;
};
