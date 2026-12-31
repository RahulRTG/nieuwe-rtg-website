'use strict';
/* HET EINDE ALS NIEMAND REAGEERT (deelmodule van ./leverlus.js): een bestelling of akkoord dat
   blijft liggen vervalt, en een afkeuring zonder antwoord krijgt een herinnering. */
const huisklok = require('../../lib/klok').nu;
const DAG = 86400000, REACTIE_DAGEN = 14, HERINNER_DAGEN = 7;

module.exports = ({ orders, nu, save, seinVerkoper, seinKoper, telBij, notifKlant }) => {
  return function loopAf() {
    const oud = (at, dagen) => huisklok() - Date.parse(at) > dagen * DAG;
    let n = 0;
    for (const o of orders()) {
      const k = o.keuring;
      if (k && k.status === 'gemeld' && !k.herinnerd && oud(k.at, HERINNER_DAGEN)) {
        k.herinnerd = nu(); n++;
        seinVerkoper(o, 'Afkeuring wacht op uw reactie', o.klant.naam + ' keurde een levering af (€ ' + k.bedrag + ').');
        seinKoper(o, 'De groothandel reageerde nog niet op uw afkeuring. Wij hebben ze herinnerd; bel ze gerust zelf.');
      }
      if (!['aangevraagd', 'wacht-akkoord'].includes(o.status) || !oud(o.stappen[o.stappen.length - 1].at, REACTIE_DAGEN)) continue;
      const lag = o.status === 'aangevraagd';
      o.status = 'vervallen'; o.stappen.push({ status: 'vervallen', at: nu() }); n++;
      if (lag) { telBij(o, o.regels, 1); seinVerkoper(o, 'Bestelling vervallen', 'U reageerde niet op de bestelling van ' + o.klant.naam + ' (€ ' + o.subtotaal + '). De voorraad is weer vrij.'); }
      notifKlant(o, lag ? 'De groothandel reageerde niet; uw bestelling is vervallen.' : 'Niemand gaf akkoord; de bestelling is vervallen.');
    }
    if (n) save();
    return n;
  };
};
